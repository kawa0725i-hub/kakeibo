// 1人分の家計簿。サーバーから暗号の箱を受け取り、スマホの中で開けて使う。
// 箱は、設定の 'settings' と、月ごとの明細 '2026-12'
import { AppError } from './errors.js';
import { firstSettings } from './first-data.js';
import { lock, unlock } from './key.js';
import { recordDue } from './recurring.js';

const TRIES = 5;

/**
 * 処理に渡す、箱の出し入れ口。months() は、明細がある月の並び。
 * copy なら写しを渡すので、処理が途中で失敗しても元の中身は変わらない。opened は、その写し。
 */
function openBoxes(boxes, copy) {
  const opened = new Map();
  const box = (name, empty) => {
    if (!copy) return boxes.get(name) ?? empty;
    if (!opened.has(name)) opened.set(name, structuredClone(boxes.get(name) ?? empty));
    return opened.get(name);
  };
  return {
    opened,
    months: () => [...boxes.keys()].filter((name) => name !== 'settings').sort(),
    month: (month) => box(month, []),
    get settings() {
      return box('settings');
    },
    /** 箱の中身を丸ごと入れ替える。 */
    replace: (name, value) => opened.set(name, value),
  };
}

export class Book {
  #request;
  #keep;
  #key = null;
  #boxes = new Map();
  #rev = 0; // どこまで受け取ったか。だれかが保存するたびに、サーバーで1ずつ増える
  #waiting = Promise.resolve();

  /** request はサーバーとのやりとり、keep は鍵をこの機械に残すもの。 */
  constructor(request, keep) {
    this.#request = request;
    this.#keep = keep;
  }

  /**
   * サーバーから新しくなった箱を受け取り、日が来た固定費とサブスクを記録する。初めてなら、最初の中身を作る。
   * 返りは ready、new（まだ合言葉をメモしていない）、locked（この機械に鍵がないので、ログインし直す）。
   */
  open() {
    return this.#inOrder(async () => {
      const state = await this.#receive();
      if (state === 'locked') return state;
      await this.#change(recordDue);
      return this.#boxes.get('settings').phraseKept ? 'ready' : 'new';
    });
  }

  /** ログインする。work は、渡された send でサーバーに送り、記録の鍵を返す。 */
  enter(work) {
    return this.#inOrder(async () => {
      const key = await work(async (...values) => {
        await this.leave(); // 途中で止まっても、前の人の鍵が次の人に使われないようにする
        return this.#request(...values);
      });
      await this.#keep.set('key', key);
      this.#key = key;
    });
  }

  /** この機械から鍵を消す。 */
  async leave() {
    this.#forget();
    await this.#keep.clear();
  }

  /** 合言葉は、記録の鍵で暗号にしてサーバーに置いてある。 */
  async phrase() {
    const { phrase } = await this.#request('GET', '/account');
    return unlock(this.#key, 'phrase', phrase);
  }

  async read(work, input) {
    return structuredClone(work(openBoxes(this.#boxes), input));
  }

  /** 中身を変えて、サーバーに保存する。ほかの機械が先に保存していたら、それを受け取ってからやり直す。 */
  change(work, input) {
    return this.#inOrder(() => this.#change(work, input));
  }

  /** 同時に頼まれても、1つずつ順番に行う。 */
  #inOrder(work) {
    const result = this.#waiting.then(work);
    this.#waiting = result.catch(() => {});
    return result;
  }

  #forget() {
    this.#key = null;
    this.#boxes = new Map();
    this.#rev = 0;
  }

  async #receive() {
    this.#key ??= await this.#keep.get('key');
    if (!this.#key) return 'locked';
    const { id, rev, boxes } = await this.#request('GET', `/book?after=${this.#rev}`);
    if (!id) return this.#start();
    if (id !== this.#key.id) {
      this.#forget();
      return 'locked';
    }
    const values = await Promise.all(boxes.map(({ name, data }) => unlock(this.#key, name, data))).catch((e) => {
      console.error(e);
      throw new AppError(500, '記録を開けませんでした。もう一度試してください');
    });
    boxes.forEach(({ name }, i) => this.#boxes.set(name, values[i]));
    this.#rev = rev;
    return 'ready';
  }

  async #start() {
    try {
      await this.#send(new Map([['settings', firstSettings()]]));
      return 'ready';
    } catch (e) {
      if (e.status !== 409) throw e;
      return this.#receive(); // ほかの機械で、先に始めていた
    }
  }

  async #change(work, input) {
    for (let i = 0; i < TRIES; i++) {
      const book = openBoxes(this.#boxes, true);
      const result = work(book, input);
      const changed = new Map([...book.opened].filter(([name, value]) =>
        JSON.stringify(value) !== JSON.stringify(this.#boxes.get(name) ?? [])));
      if (!changed.size) return structuredClone(result);
      try {
        await this.#send(changed);
        return structuredClone(result);
      } catch (e) {
        if (e.status !== 409) throw e;
      }
      if ((await this.#receive()) === 'locked') break;
    }
    throw new AppError(409, 'ほかの機械で変わったので、保存できませんでした。開き直してください');
  }

  async #send(changed) {
    const boxes = await Promise.all([...changed].map(async ([name, value]) => ({ name, data: await lock(this.#key, name, value) })));
    const { rev } = await this.#request('PUT', '/book', { id: this.#key.id, after: this.#rev, boxes });
    this.#rev = rev;
    for (const [name, value] of changed) this.#boxes.set(name, value);
  }
}
