// 家計簿の箱をあずかる。中身は使う人のスマホで暗号にしてあり、ここでは読めない
import { AppError, unreadable } from '../public/book/errors.js';

const MAX_SIZE = 1_500_000; // 1回に保存できる文字の数。明細にすると1万件ぐらい

/** after より後に保存された箱だけを返す。まだ始めていなければ、id は null。 */
async function get({ db, userId, query }) {
  const after = Number(query.get('after'));
  if (!isCount(after)) throw unreadable();
  const [{ results: [book] }, { results: boxes }] = await db.batch([
    db.prepare('select id, rev from books where user_id = ?').bind(userId),
    db.prepare('select name, data from boxes where user_id = ? and rev > ?').bind(userId, after),
  ]);
  return { id: book?.id ?? null, rev: book?.rev ?? 0, boxes };
}

/** after のあとに、ほかの機械が保存していたら断る。送った側は、それを受け取ってからやり直す。 */
async function save({ db, userId, body }) {
  const { id, after, boxes } = await body() ?? {};
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id) || !isCount(after) || !Array.isArray(boxes) || !boxes.every(isBox)) {
    throw unreadable();
  }
  const content = JSON.stringify(boxes);
  if (content.length > MAX_SIZE) throw new AppError(413, '1回に保存できる量を超えています');
  const same = 'user_id = ?1 and id = ?2 and rev = ?3';
  const results = await db.batch([
    ...(after === 0 ? [db.prepare('insert into books values (?, ?, 0) on conflict do nothing').bind(userId, id)] : []),
    db.prepare(`
      insert into boxes (user_id, name, data, rev)
      select ?1, value ->> 'name', value ->> 'data', ?3 + 1 from json_each(?4)
      where exists (select 1 from books where ${same})
      on conflict (user_id, name) do update set data = excluded.data, rev = excluded.rev`)
      .bind(userId, id, after, content),
    db.prepare(`update books set rev = rev + 1 where ${same}`).bind(userId, id, after),
  ]);
  if (!results.at(-1).meta.changes) throw new AppError(409, 'ほかの機械で変わっています');
  return { rev: after + 1 };
}

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

const isBox = (box) => /^(settings|\d{4}-\d{2})$/.test(box?.name) && typeof box.data === 'string' && /^[\w+/]+=*$/.test(box.data);

export const bookRoutes = [
  ['GET', '/api/book', get],
  ['PUT', '/api/book', save],
];
