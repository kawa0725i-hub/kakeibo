// 使う人。初めての人は許可待ちになり、管理者が許可すると使えるようになる
import { notFound } from './errors.js';
import { firstDataStatements } from './first-data.js';
import { findSessionUser } from './login.js';
import { TABLES } from './tables.js';
import { oneOf, validate } from './validate.js';

const MAX_PENDING = 20; // 知らない人のログインで、データベースがいっぱいにならないようにする
const PRACTICE = { id: 'practice', discordId: 'practice', name: '練習用', status: 'ACTIVE' };

const isAdmin = (env, discordId) => Boolean(env.ADMIN_DISCORD_ID) && env.ADMIN_DISCORD_ID === discordId;

/** 今使っている人。ログインしていなければ null。 */
export async function findCurrentUser(context) {
  const { db, env, url } = context;
  // 練習用はログインなしで使えてしまうので、自分のPCの中で、練習用の設定で動かしたときだけ
  if (env.PRACTICE === 'yes' && url.hostname === 'localhost') {
    const known = await db.prepare('select 1 from users where id = ?').bind(PRACTICE.id).first();
    if (!known) await db.batch(createUser(db, PRACTICE));
    return { ...PRACTICE, admin: true };
  }
  const user = await findSessionUser(context);
  return user && { ...user, admin: isAdmin(env, user.discordId) };
}

function createUser(db, { id, discordId, name, status }) {
  return [
    db.prepare('insert into users (id, discord_id, name, status, created_at) values (?, ?, ?, ?, ?)')
      .bind(id, discordId, name, status, new Date().toISOString()),
    ...(status === 'ACTIVE' ? firstDataStatements(db, id) : []),
  ];
}

/** ログインした人のIDを返す。初めてなら登録する。許可待ちの人が多すぎるときは null。 */
export async function rememberUser(db, env, { discordId, name }) {
  const admin = isAdmin(env, discordId);
  const known = await db.prepare('select id, status from users where discord_id = ?').bind(discordId).first();
  if (known) {
    // 管理者を決める前にログインしていたら許可待ちのままなので、ここで使えるようにする
    if (admin && known.status !== 'ACTIVE') await activate(db, known);
    await db.prepare('update users set name = ? where id = ?').bind(name, known.id).run();
    return known.id;
  }
  const pending = await db.prepare("select count(*) as count from users where status = 'PENDING'").first('count');
  if (!admin && pending >= MAX_PENDING) return null;
  const id = crypto.randomUUID();
  await db.batch(createUser(db, { id, discordId, name, status: admin ? 'ACTIVE' : 'PENDING' }));
  return id;
}

/** 使えるようにする。初めて許可するときは、最初のカテゴリなども用意する。 */
const activate = (db, { id, status }) => db.batch([
  db.prepare("update users set status = 'ACTIVE' where id = ?").bind(id),
  ...(status === 'PENDING' ? firstDataStatements(db, id) : []),
]);

/** 許可待ちの人を先に出す。 */
async function list({ db, env }) {
  const { results } = await db.prepare(`
    select id, discord_id as discordId, name, status, created_at as createdAt from users
    order by status = 'PENDING' desc, created_at, id`).all();
  return results.map(({ discordId, ...user }) => ({ ...user, admin: isAdmin(env, discordId) }));
}

/** 許可、停止、再開。 */
async function changeStatus(context) {
  const { db, params } = context;
  const { status } = validate({ status: oneOf(['ACTIVE', 'STOPPED'], '状態を選んでください') }, await context.body());
  const user = await findOther(context);
  if (status === 'ACTIVE') await activate(db, user);
  else await db.prepare('update users set status = ? where id = ?').bind(status, params.id).run();
}

/** データごと全部消す。元に戻せない。 */
async function remove(context) {
  const { db, params } = context;
  await findOther(context);
  await db.batch([
    ...['settings', ...Object.keys(TABLES).reverse()].map((table) =>
      db.prepare(`delete from ${table} where user_id = ?`).bind(params.id)),
    db.prepare('delete from users where id = ?').bind(params.id),
  ]);
}

/** 自分を止めたり消したりすると、誰も許可できなくなる。 */
async function findOther({ db, params, userId }) {
  const user = await db.prepare('select id, status from users where id = ?').bind(params.id).first();
  if (!user || params.id === userId) throw notFound('この人は見つかりません');
  return user;
}

export const adminRoutes = [
  ['GET', '/api/admin/users', list],
  ['PUT', '/api/admin/users/:id', changeStatus],
  ['DELETE', '/api/admin/users/:id', remove],
];
