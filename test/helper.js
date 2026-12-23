// テストの土台。毎回、空のデータベースに太郎と花子の2人を用意し、管理者の太郎で始める
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, beforeEach, mock } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker from '../server/index.js';
import { createApi } from '../public/api.js';
import { newSecret } from '../public/book/code.js';
import { AppError } from '../public/book/errors.js';
import { keyFrom } from '../public/book/key.js';

const ORIGIN = 'https://kakeibo.example';
export const ADMIN_CODE = 'test-admin-code-1234567890';
const MIGRATIONS = new URL('../migrations/', import.meta.url);

export let db;
export let env;
let cookie;

/** テストのファイルの最初に1回呼ぶ。 */
export function prepare() {
  let cloudflare;
  before(async () => {
    // Cloudflare と同じデータベースを、このPCの中に一時的に作る
    cloudflare = await getPlatformProxy({ persist: false });
    db = cloudflare.env.DB;
    for (const file of readdirSync(MIGRATIONS).sort()) {
      const sql = readFileSync(new URL(file, MIGRATIONS), 'utf8').replace(/--.*$/gm, '');
      await db.batch(sql.split(';').filter((x) => x.trim()).map((x) => db.prepare(x)));
    }
  });
  after(() => cloudflare.dispose());

  beforeEach(async () => {
    await db.prepare('delete from users').run(); // ほかの表の分も、一緒に消える
    await db.prepare('delete from suggestions').run(); // 使う人とつながっていないので、別に消す
    env = { DB: db, ADMIN_CODE };
    setToday('2026-12-22');
    for (const [id, name] of [['taro', '太郎'], ['hanako', '花子']]) {
      await db.batch([
        db.prepare("insert into users values (?, ?, 'ACTIVE', ?, '2026-01-01')").bind(id, name, id === 'taro' ? 1 : 0),
        db.prepare("insert into accounts values (?, ?, 'x', 'x', 'x', 'x', 0, null)").bind(id, id),
        db.prepare("insert into sessions values (?, ?, '9999-01-01')").bind(await sha256(id), id),
      ]);
    }
    loginAs('taro');
  });
}

async function sha256(text) {
  return Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toString('hex');
}

/** 日本の、その日の昼にする。 */
export function setToday(date) {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: new Date(`${date}T12:00:00+09:00`) });
}

export function loginAs(userId) {
  cookie = userId && `__Host-session=${userId}`;
}

export const send = (path, init = {}) => worker.fetch(new Request(ORIGIN + path, { redirect: 'manual', ...init }), env, { waitUntil: (work) => void later.push(work) });

/** 返事をした後に続ける処理。 */
export const later = [];

export const nightly = () => worker.scheduled({}, env);

/** APIを呼ぶ。返りは { status, data }。 */
export async function call(method, path, body, headers = {}) {
  const response = await send(path, {
    method,
    headers: { Origin: ORIGIN, ...(cookie && { Cookie: cookie }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, data: response.headers.get('Content-Type')?.includes('json') ? JSON.parse(text) : text };
}
export const get = (path) => call('GET', path);
export const post = (path, body) => call('POST', path, body);
export const put = (path, body) => call('PUT', path, body);
export const del = (path) => call('DELETE', path);

export const value = (sql, ...values) => db.prepare(sql).bind(...values).raw().then((rows) => rows[0]?.[0] ?? null);
export const values = (sql, ...params) => db.prepare(sql).bind(...params).raw().then((rows) => rows.map((row) => row[0]));

/** スマホ1台分。本物のサーバーのプログラムに、暗号にして保存する。kept は、その機械に残した鍵。session はログインの印。 */
export function newPhone(session) {
  const kept = new Map();
  const request = async (method, path, body) => {
    const response = await send(`/api${path}`, {
      method, body: body && JSON.stringify(body), headers: { Origin: ORIGIN, ...(session && { Cookie: `__Host-session=${session}` }) },
    });
    const [cookie] = response.headers.getSetCookie();
    if (cookie) session = cookie.split(';')[0].split('=')[1];
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (!response.ok) throw new AppError(response.status, data.message, data.fields);
    return data;
  };
  const keep = {
    get: async (name) => kept.get(name),
    set: async (name, value) => void kept.set(name, value),
    clear: async () => kept.clear(),
  };
  return Object.assign(createApi(request, keep), { kept });
}

/** 太郎か花子の、新しく始めた家計簿。時間がかかるので、パスワードを決めるところは省く。 */
export async function newBook(userId = 'taro') {
  const phone = newPhone(userId);
  phone.kept.set('key', await keyFrom(newSecret()));
  await phone.open();
  await phone.phraseKept();
  return phone;
}

/** 同じ人の、別の機械。 */
export async function otherPhone(phone, userId = 'taro') {
  const other = newPhone(userId);
  other.kept.set('key', phone.kept.get('key'));
  await other.open();
  return other;
}

/** 失敗するはずの処理のエラー。 */
export const errorOf = (work) => work.then(() => { throw new Error('失敗しませんでした'); }, (e) => {
  if (!(e instanceof AppError)) throw e;
  return e;
});

export const category = async (api, name) => (await api.categories.list()).find((c) => c.name === name)?.id;
export const payment = async (api, name) => (await api.payments.list()).find((p) => p.name === name)?.id;
export const DECEMBER = ['2026-12-01', '2026-12-31'];

export const addExpense = async (api, date, amount, categoryName, shop = '', memo = '') =>
  api.add({ date, type: 'EXPENSE', amount, categoryId: await category(api, categoryName), shop, memo });

/** 記録した明細の「日付 店名」。 */
export const recorded = async (api) => (await api.transactions('0001-01-01', '9999-12-31')).map((t) => `${t.date} ${t.shop}`).sort();
