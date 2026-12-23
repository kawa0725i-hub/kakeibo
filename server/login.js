// Discord でログインする。Discord からもらうのは、ユーザーIDと名前だけ
import { rememberUser } from './users.js';

const DISCORD = 'https://discord.com';
const SESSION = '__Host-session';
const STATE = '__Host-login';
const SESSION_DAYS = 90;

/** ログインが終わったら戻ってくるアドレス。Discord の画面にも、同じものを登録しておく。 */
const callback = (url) => `${url.origin}/login/discord/callback`;

const cookie = (name, value, seconds) =>
  `${name}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Lax`;

const readCookie = (request, name) =>
  (request.headers.get('Cookie') ?? '').split('; ').find((x) => x.startsWith(`${name}=`))?.slice(name.length + 1);

const toHex = (bytes) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const randomText = () => toHex(crypto.getRandomValues(new Uint8Array(32)));

async function hash(token) {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}

function redirect(location, ...cookies) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, { status: 302, headers });
}

export function startLogin({ url, env }) {
  const state = randomText();
  const query = new URLSearchParams({
    response_type: 'code', client_id: env.DISCORD_CLIENT_ID, scope: 'identify', redirect_uri: callback(url), state,
  });
  return redirect(`${DISCORD}/oauth2/authorize?${query}`, cookie(STATE, state, 600));
}

/** うまくいかなかったときは、/?login=… で画面に理由を知らせる。 */
export async function finishLogin({ request, url, query, env, db }) {
  const clear = cookie(STATE, '', 0);
  const state = readCookie(request, STATE);
  // このブラウザで始めたログインのときだけ続ける。ほかの人のアカウントでログインさせられないようにする
  if (!state || query.get('state') !== state) return redirect('/?login=failed', clear);
  if (!query.get('code')) return redirect('/?login=canceled', clear);

  const profile = await askDiscord(query.get('code'), callback(url), env);
  if (!profile) return redirect('/?login=failed', clear);
  const userId = await rememberUser(db, env, profile);
  if (!userId) return redirect('/?login=full', clear);

  const token = randomText();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await db.prepare('insert into sessions (token_hash, user_id, expires_at) values (?, ?, ?)')
    .bind(await hash(token), userId, expires).run();
  return redirect('/', clear, cookie(SESSION, token, SESSION_DAYS * 24 * 60 * 60));
}

async function askDiscord(code, redirectUri, env) {
  const tokenResponse = await fetch(`${DISCORD}/api/oauth2/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code', code, redirect_uri: redirectUri,
      client_id: env.DISCORD_CLIENT_ID, client_secret: env.DISCORD_CLIENT_SECRET,
    }),
  });
  if (!tokenResponse.ok) {
    console.error('Discord のログインに失敗しました', tokenResponse.status);
    return null;
  }
  const { access_token: accessToken } = await tokenResponse.json();
  const userResponse = await fetch(`${DISCORD}/api/users/@me`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!userResponse.ok) {
    console.error('Discord から名前を受け取れませんでした', userResponse.status);
    return null;
  }
  const { id, username, global_name: globalName } = await userResponse.json();
  return { discordId: id, name: globalName || username };
}

export async function logout({ request, db }) {
  const token = readCookie(request, SESSION);
  if (token) await db.prepare('delete from sessions where token_hash = ?').bind(await hash(token)).run();
  return new Response(null, { status: 204, headers: { 'Set-Cookie': cookie(SESSION, '', 0) } });
}

/** ログインしている人。いなければ null。 */
export async function findSessionUser({ request, db }) {
  const token = readCookie(request, SESSION);
  if (!token) return null;
  return db.prepare(`
    select u.id, u.discord_id as discordId, u.name, u.status from sessions s join users u on u.id = s.user_id
    where s.token_hash = ? and s.expires_at > ?`).bind(await hash(token), new Date().toISOString()).first();
}
