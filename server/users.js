// 使う人の管理。管理者が人を足して、出てきた招待コードを本人に送る
import { notFound } from './errors.js';
import { firstDataStatements } from './first-data.js';
import { hash, newCode } from './secrets.js';
import { TABLES } from './tables.js';
import { text, validate } from './validate.js';

const INVITE_DAYS = 3;

export const createUser = (db, { id, name, admin }) => [
  db.prepare("insert into users (id, name, status, admin, created_at) values (?, ?, 'ACTIVE', ?, ?)")
    .bind(id, name, admin ? 1 : 0, new Date().toISOString()),
  ...firstDataStatements(db, id),
];

/** loggedIn は、ログインしている機械が1台でもあるか。 */
async function list({ db }) {
  const { results } = await db.prepare(`
    select id, name, status, admin, exists (select 1 from sessions where user_id = users.id) as loggedIn
    from users order by admin desc, created_at, id`).all();
  return results.map((user) => ({ ...user, admin: Boolean(user.admin), loggedIn: Boolean(user.loggedIn) }));
}

async function add(context) {
  const { db } = context;
  const { name } = validate({ name: text(20, { required: '名前を入れてください' }) }, await context.body());
  const id = crypto.randomUUID();
  const { code, statement } = await issueCode(db, id);
  await db.batch([...createUser(db, { id, name }), statement]);
  return { name, code, days: INVITE_DAYS };
}

/** コードを出し直す。止めていた人は、また使えるようになる。 */
async function renewCode({ db, params, userId }) {
  const { name } = await findOther(db, params.id, userId);
  const { code, statement } = await issueCode(db, params.id);
  await db.batch([db.prepare("update users set status = 'ACTIVE' where id = ?").bind(params.id), statement]);
  return { name, code, days: INVITE_DAYS };
}

/** もとのコードを見られるのは、出したときだけ。 */
async function issueCode(db, userId) {
  const code = newCode();
  const expires = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const statement = db.prepare(`
    insert into invites (user_id, code_hash, expires_at) values (?, ?, ?)
    on conflict (user_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at`)
    .bind(userId, await hash(code.replaceAll('-', '')), expires);
  return { code, statement };
}

/** 使えないようにする。ログイン中の機械からも、すぐ追い出す。記録は残る。 */
async function stop({ db, params, userId }) {
  await findOther(db, params.id, userId);
  await db.batch([
    db.prepare("update users set status = 'STOPPED' where id = ?").bind(params.id),
    db.prepare('delete from sessions where user_id = ?').bind(params.id),
    db.prepare('delete from invites where user_id = ?').bind(params.id),
  ]);
}

/** データごと全部消す。元に戻せない。 */
async function remove({ db, params, userId }) {
  await findOther(db, params.id, userId);
  await db.batch([
    ...['settings', ...Object.keys(TABLES).reverse()].map((table) =>
      db.prepare(`delete from ${table} where user_id = ?`).bind(params.id)),
    db.prepare('delete from users where id = ?').bind(params.id),
  ]);
}

/** 自分を止めたり消したりはできない。 */
async function findOther(db, id, myId) {
  const user = await db.prepare('select name from users where id = ?').bind(id).first();
  if (!user || id === myId) throw notFound('この人は見つかりません');
  return user;
}

export const adminRoutes = [
  ['GET', '/api/admin/users', list],
  ['POST', '/api/admin/users', add],
  ['POST', '/api/admin/users/:id/code', renewCode],
  ['POST', '/api/admin/users/:id/stop', stop],
  ['DELETE', '/api/admin/users/:id', remove],
];
