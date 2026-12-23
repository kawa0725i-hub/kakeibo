// ログイン中の印。ブラウザの Cookie と、データベースの計算した値を比べる
import { newSecret } from '../public/book/code.js';
import { hash } from './secrets.js';

const COOKIE = '__Host-session';
const DAY = 24 * 60 * 60;
const SESSION_DAYS = 365;
const RENEW_DAYS = 30; // 使っていれば、1か月ごとに期限をのばす

const daysLater = (days) => new Date(Date.now() + days * DAY * 1000).toISOString();

/** 空の文字を渡すと、Cookie を消す。 */
export const setCookie = (token) =>
  `${COOKIE}=${token}; Path=/; Max-Age=${token ? SESSION_DAYS * DAY : 0}; Secure; HttpOnly; SameSite=Lax`;

export const readCookie = (request) =>
  (request.headers.get('Cookie') ?? '').split('; ').find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

export async function newSession(db, userId) {
  const token = newSecret();
  const statement = db.prepare('insert into sessions (token_hash, user_id, expires_at) values (?, ?, ?)')
    .bind(await hash(token), userId, daysLater(SESSION_DAYS));
  return { token, statement };
}

/** 今使っている人。ログインしていなければ null。 */
export async function findCurrentUser({ request, db }) {
  const token = readCookie(request);
  if (!token) return null;
  const user = await db.prepare(`
    select u.id, u.name, u.admin, a.login_id as loginId, s.expires_at as expiresAt, s.token_hash as tokenHash,
      exists (select 1 from push_targets p where p.token_hash = s.token_hash) as push
    from sessions s join users u on u.id = s.user_id join accounts a on a.user_id = u.id
    where s.token_hash = ? and s.expires_at > ? and u.status = 'ACTIVE'`)
    .bind(await hash(token), new Date().toISOString()).first();
  return user && { ...user, admin: Boolean(user.admin), push: Boolean(user.push) };
}

/** アプリを開くたびに呼ばれる。使い続けている間は、ログインし直さなくてよいように期限をのばす。 */
export async function renewSession({ request, db }, { name, admin, loginId, push, expiresAt }) {
  const headers = { 'Cache-Control': 'no-store' };
  if (expiresAt < daysLater(SESSION_DAYS - RENEW_DAYS)) {
    const token = readCookie(request);
    await db.prepare('update sessions set expires_at = ? where token_hash = ?')
      .bind(daysLater(SESSION_DAYS), await hash(token)).run();
    headers['Set-Cookie'] = setCookie(token);
  }
  return Response.json({ name, admin, loginId, push }, { headers });
}
