// IDとパスワードでログインする
import { plainId } from '../public/book/code.js';
import { AppError, invalid, unreadable } from '../public/book/errors.js';
import { hash } from './secrets.js';
import { newSession, readCookie, setCookie } from './sessions.js';

const MISSES = 10; // 続けてこの回数まちがえたら、しばらく待ってもらう
const WAIT_MINUTES = 15;

/** proof は、パスワードからスマホが計算した印。返りの key は、パスワードがないと開けない記録の鍵。 */
export async function login(context) {
  const { db } = context;
  const { id, proof } = await context.body() ?? {};
  if (typeof id !== 'string' || typeof proof !== 'string') throw unreadable();
  const now = new Date();
  const account = await db.prepare(`
    select a.user_id as userId, a.proof_hash as proofHash, a.key_by_password as keyByPassword, a.wait_until as waitUntil
    from accounts a join users u on u.id = a.user_id where a.login_id = ? and u.status = 'ACTIVE'`)
    .bind(plainId(id)).first();
  if (account?.waitUntil > now.toISOString()) {
    throw new AppError(429, `何回もまちがえたので、${WAIT_MINUTES}分ぐらい待ってから、もう一度試してください`);
  }
  if (!account || account.proofHash !== await hash(proof)) {
    if (account) await countMiss(db, account.userId, now);
    throw invalid({ password: 'IDかパスワードがちがいます' });
  }
  const { token, statement } = await newSession(db, account.userId);
  await db.batch([
    db.prepare('update accounts set misses = 0, wait_until = null where user_id = ?').bind(account.userId),
    statement,
  ]);
  return Response.json({ key: account.keyByPassword }, { headers: { 'Cache-Control': 'no-store', 'Set-Cookie': setCookie(token) } });
}

const countMiss = (db, userId, now) => db.prepare(`
  update accounts set misses = (misses + 1) % ?1, wait_until = iif(misses + 1 >= ?1, ?2, null) where user_id = ?3`)
  .bind(MISSES, new Date(now.getTime() + WAIT_MINUTES * 60 * 1000).toISOString(), userId).run();

export async function logout({ request, db }) {
  const token = readCookie(request);
  if (token) await db.prepare('delete from sessions where token_hash = ?').bind(await hash(token)).run();
  return new Response(null, { status: 204, headers: { 'Set-Cookie': setCookie('') } });
}
