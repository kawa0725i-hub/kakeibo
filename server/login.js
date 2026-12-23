// 招待コードでログインする
import { invalid } from './errors.js';
import { hash, newToken } from './secrets.js';
import { createUser } from './users.js';
import { text, validate } from './validate.js';

const COOKIE = '__Host-session';
const DAY = 24 * 60 * 60;
const SESSION_DAYS = 365;
const RENEW_DAYS = 30; // 使っていれば、1か月ごとに期限をのばす
const ADMIN_CODE_LENGTH = 20;
const PRACTICE = { id: 'practice', name: '練習用', admin: true };

const cookie = (value, seconds) => `${COOKIE}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Lax`;

const readCookie = (request) =>
  (request.headers.get('Cookie') ?? '').split('; ').find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

const daysLater = (days) => new Date(Date.now() + days * DAY * 1000).toISOString();

export async function login(context) {
  const { db, env } = context;
  const input = validate({ code: text(100, { required: 'コードを入れてください', name: 'コード' }) }, await context.body());
  const code = plain(input.code);
  const userId = await findAdmin(db, env, code) ?? await findInvited(db, code);
  if (!userId) throw invalid({ code: 'コードがちがうか、期限が切れています' });
  const token = newToken();
  await db.prepare('insert into sessions (token_hash, user_id, expires_at) values (?, ?, ?)')
    .bind(await hash(token), userId, daysLater(SESSION_DAYS)).run();
  return new Response(null, { status: 204, headers: { 'Set-Cookie': cookie(token, SESSION_DAYS * DAY) } });
}

/** 大文字と小文字、全角と半角、線や空白の違いをなくす。スマホで入れると、自動で変わることがあるため。 */
const plain = (code) => code.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** 管理者のコードは、Cloudflare の設定に自分で入れたもの。初めて使ったときに、管理者を登録する。 */
async function findAdmin(db, env, code) {
  if (!env.ADMIN_CODE) return null;
  const adminCode = plain(env.ADMIN_CODE);
  if (adminCode.length < ADMIN_CODE_LENGTH) {
    console.error(`ADMIN_CODE が短すぎるので使えません。英数字で${ADMIN_CODE_LENGTH}文字以上にしてください`);
    return null;
  }
  if (await hash(code) !== await hash(adminCode)) return null;
  const known = await db.prepare('select id from users where admin = 1').first('id');
  if (known) return known;
  const id = crypto.randomUUID();
  await db.batch(createUser(db, { id, name: '管理者', admin: true }));
  return id;
}

/** 期限までは何度でも使える。iPhone では、Safari とホーム画面のアプリで別々にログインすることがあるため。 */
async function findInvited(db, code) {
  return db.prepare('select user_id from invites where code_hash = ? and expires_at > ?')
    .bind(await hash(code), new Date().toISOString()).first('user_id');
}

/** 今使っている人。ログインしていなければ null。 */
export async function findCurrentUser({ request, db, env, url }) {
  // 練習用はログインなしで使えてしまうので、自分のPCの中で、練習用の設定で動かしたときだけ
  if (env.PRACTICE === 'yes' && url.hostname === 'localhost') {
    const known = await db.prepare('select 1 from users where id = ?').bind(PRACTICE.id).first();
    if (!known) await db.batch(createUser(db, { ...PRACTICE, admin: false }));
    return PRACTICE;
  }
  const token = readCookie(request);
  if (!token) return null;
  const user = await db.prepare(`
    select u.id, u.name, u.admin, s.expires_at as expiresAt from sessions s join users u on u.id = s.user_id
    where s.token_hash = ? and s.expires_at > ? and u.status = 'ACTIVE'`)
    .bind(await hash(token), new Date().toISOString()).first();
  return user && { ...user, admin: Boolean(user.admin) };
}

/** アプリを開くたびに呼ばれる。使い続けている間は、コードを入れ直さなくてよいように期限をのばす。 */
export async function renewSession({ request, db }, { name, admin, expiresAt }) {
  const headers = { 'Cache-Control': 'no-store' };
  if (expiresAt && expiresAt < daysLater(SESSION_DAYS - RENEW_DAYS)) {
    const token = readCookie(request);
    await db.prepare('update sessions set expires_at = ? where token_hash = ?')
      .bind(daysLater(SESSION_DAYS), await hash(token)).run();
    headers['Set-Cookie'] = cookie(token, SESSION_DAYS * DAY);
  }
  return Response.json({ name, admin }, { headers });
}

export async function logout({ request, db }) {
  const token = readCookie(request);
  if (token) await db.prepare('delete from sessions where token_hash = ?').bind(await hash(token)).run();
  return new Response(null, { status: 204, headers: { 'Set-Cookie': cookie('', 0) } });
}
