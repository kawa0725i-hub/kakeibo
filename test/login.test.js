import { deepEqual, equal, match, notEqual, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { addExpense, call, category, db, del, env, get, loginAs, nightly, post, prepare, put, send, value, values } from './helper.js';

prepare();

const cookies = (response) => response.headers.getSetCookie();
const cookieValue = (response, name) =>
  cookies(response).find((x) => x.startsWith(`${name}=`))?.split(';')[0].slice(name.length + 1);

/** Discord の代わり。呼ばれた内容を calls に残す。 */
function fakeDiscord(t, profile, { ok: accepted = true } = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init });
    if (!accepted) return new Response('{}', { status: 401 });
    return Response.json(url.endsWith('/token') ? { access_token: 'discord-token' } : profile);
  });
  return calls;
}

/** ログインを最初から最後まで行い、最後の返事を返す。 */
async function login({ code = 'code', state } = {}) {
  const start = await send('/login/discord');
  const saved = cookieValue(start, '__Host-login');
  return send(`/login/discord/callback?code=${code}&state=${state ?? saved}`, { headers: { Cookie: `__Host-login=${saved}` } });
}

test('初めての人は許可待ちになり、管理者が許可すると使える', async (t) => {
  const calls = fakeDiscord(t, { id: 'discord-jiro', username: 'jiro', global_name: '次郎' });
  const start = await send('/login/discord');
  const to = new URL(start.headers.get('Location'));
  equal(to.origin, 'https://discord.com');
  equal(to.searchParams.get('scope'), 'identify');
  equal(to.searchParams.get('redirect_uri'), 'https://kakeibo.example/login/discord/callback');

  const done = await login();
  equal(done.headers.get('Location'), '/');
  equal(new URLSearchParams(calls[0].init.body).get('client_secret'), 'secret');
  match(cookies(done).find((x) => x.startsWith('__Host-session=')), /; Secure; HttpOnly; SameSite=Lax$/);
  const jiro = cookieValue(done, '__Host-session');
  equal(await value('select count(*) from sessions where token_hash = ?', jiro), 0, 'もとの文字は保存しない');

  loginAs(jiro);
  deepEqual((await get('/api/me')).data, { name: '次郎', status: 'PENDING', admin: false });
  equal((await get('/api/categories')).status, 403);
  equal((await get('/api/admin/users')).status, 403);

  loginAs('taro');
  const { data: [first] } = await get('/api/admin/users');
  deepEqual([first.name, first.status, first.admin, 'discordId' in first], ['次郎', 'PENDING', false, false]);
  equal((await put(`/api/admin/users/${first.id}`, { status: 'ACTIVE' })).status, 204);

  loginAs(jiro);
  equal((await get('/api/categories')).data.length, 20);
  equal((await get('/api/services')).data.length, 9);
});

test('2回目のログインでは人を増やさず、名前だけ新しくする。止められた人は使えないまま', async (t) => {
  fakeDiscord(t, { id: 'discord-hanako', username: 'hanako', global_name: null });
  equal((await put('/api/admin/users/hanako', { status: 'STOPPED' })).status, 204);
  loginAs(cookieValue(await login(), '__Host-session'));
  deepEqual((await get('/api/me')).data, { name: 'hanako', status: 'STOPPED', admin: false });
  equal((await get('/api/categories')).status, 403);
  equal(await value('select count(*) from users'), 2);

  loginAs('taro');
  await put('/api/admin/users/hanako', { status: 'ACTIVE' });
  equal(await value("select count(*) from categories where user_id = 'hanako'"), 20, '再開しても、カテゴリは増えない');
});

test('管理者は、初めてのログインからすぐ使える', async (t) => {
  env.ADMIN_DISCORD_ID = 'discord-saburo';
  fakeDiscord(t, { id: 'discord-saburo', username: 'saburo' });
  loginAs(cookieValue(await login(), '__Host-session'));
  deepEqual((await get('/api/me')).data, { name: 'saburo', status: 'ACTIVE', admin: true });
  equal((await get('/api/categories')).data.length, 20);
});

test('管理者を決める前にログインして許可待ちになっても、決めた後にログインし直せば使える', async (t) => {
  env.ADMIN_DISCORD_ID = undefined;
  fakeDiscord(t, { id: 'discord-saburo', username: 'saburo' });
  loginAs(cookieValue(await login(), '__Host-session'));
  equal((await get('/api/me')).data.status, 'PENDING');
  env.ADMIN_DISCORD_ID = 'discord-saburo';
  loginAs(cookieValue(await login(), '__Host-session'));
  deepEqual((await get('/api/me')).data, { name: 'saburo', status: 'ACTIVE', admin: true });
  equal((await get('/api/categories')).data.length, 20);
});

test('自分のブラウザで始めていないログイン、やめたログイン、Discordが断ったログインは進まない', async (t) => {
  const calls = fakeDiscord(t, {}, { ok: false });
  t.mock.method(console, 'error', () => {});
  equal((await login({ state: 'ほかの人の印' })).headers.get('Location'), '/?login=failed');
  equal((await send('/login/discord/callback?code=x&state=')).headers.get('Location'), '/?login=failed');
  equal((await login({ code: '' })).headers.get('Location'), '/?login=canceled');
  equal(calls.length, 0);
  equal((await login()).headers.get('Location'), '/?login=failed');
  equal(await value('select count(*) from users'), 2);
  equal(await value('select count(*) from sessions'), 2);
});

test('許可待ちは20人まで', async (t) => {
  fakeDiscord(t, { id: 'discord-new', username: 'new' });
  await db.batch(Array.from({ length: 20 }, (_, i) =>
    db.prepare("insert into users values (?, ?, 'x', 'PENDING', '2026-01-01')").bind(`p${i}`, `d${i}`)));
  equal((await login()).headers.get('Location'), '/?login=full');
  equal(await value('select count(*) from users'), 22);
});

test('ログインしていない人、期限が切れた人、ログアウトした人は使えない', async () => {
  loginAs(null);
  equal((await get('/api/me')).status, 401);
  equal((await get('/api/transactions?from=2026-12-01&to=2026-12-31')).status, 401);
  loginAs('detarame');
  equal((await get('/api/me')).status, 401);

  loginAs('hanako');
  await db.prepare("update sessions set expires_at = '2026-12-22T00:00:00.000Z' where user_id = 'hanako'").run();
  equal((await get('/api/me')).status, 401);
  await nightly();
  deepEqual(await values('select user_id from sessions'), ['taro'], '期限切れは夜に片づける');

  loginAs('taro');
  equal((await post('/api/logout')).status, 204);
  equal((await get('/api/me')).status, 401);
});

test('ほかのサイトからは書き込めない', async () => {
  const input = { date: '2026-12-22', type: 'EXPENSE', amount: 1, categoryId: await category('taro', '食費') };
  equal((await call('POST', '/api/transactions', input, { Origin: 'https://evil.example' })).status, 403);
  equal((await call('POST', '/api/logout', undefined, { Origin: 'null' })).status, 403);
  equal(await value('select count(*) from transactions'), 0);
});

test('使う人の管理は、管理者だけができる。自分は止めたり消したりできない', async () => {
  equal((await put('/api/admin/users/taro', { status: 'STOPPED' })).status, 404);
  equal((await del('/api/admin/users/taro')).status, 404);
  equal((await put('/api/admin/users/hanako', { status: 'PENDING' })).status, 400);
  loginAs('hanako');
  equal((await get('/api/admin/users')).status, 403);
  equal((await del('/api/admin/users/taro')).status, 403);
  env.ADMIN_DISCORD_ID = undefined;
  loginAs('taro');
  equal((await get('/api/admin/users')).status, 403, '管理者を決めていなければ、誰も管理できない');
});

test('使う人を消すと、その人の記録だけが全部消える', async () => {
  await addExpense('2026-12-01', 500, '食費', '太郎の分');
  loginAs('hanako');
  await post('/api/transactions', { date: '2026-12-01', type: 'EXPENSE', amount: 1, categoryId: await category('hanako', '食費') });
  await get('/api/backup');
  loginAs('taro');
  equal((await del('/api/admin/users/hanako')).status, 204);
  const tables = await values(`select m.name from sqlite_master m join pragma_table_info(m.name) c
    where m.type = 'table' and c.name = 'user_id'`);
  ok(tables.length > 10);
  for (const table of tables) equal(await value(`select count(*) from ${table} where user_id = 'hanako'`), 0, table);
  equal(await value('select count(*) from transactions'), 1);
  loginAs('hanako');
  equal((await get('/api/me')).status, 401);
});

test('練習用の人は、自分のPCの中で、練習用の設定のときだけ使える', async () => {
  loginAs(null);
  env.PRACTICE = 'yes';
  equal((await get('/api/me')).status, 401, '練習用の設定がまちがって本番に入っても、使えない');
  const { default: worker } = await import('../server/index.js');
  const local = () => worker.fetch(new Request('http://localhost:8787/api/me'), env);
  deepEqual(await (await local()).json(), { name: '練習用', status: 'ACTIVE', admin: true });
  equal((await local()).status, 200);
  equal(await value("select count(*) from categories where user_id = 'practice'"), 20);
  delete env.PRACTICE;
  equal((await local()).status, 401);
});

test('ないアドレスは404、思いがけない失敗は500で、くわしい内容は返さない', async (t) => {
  t.mock.method(console, 'error', () => {});
  equal((await get('/api/nai')).status, 404);
  env.DB = { prepare: () => { throw new Error('秘密の内容'); } };
  const { status, data } = await get('/api/me');
  equal(status, 500);
  notEqual(data.message, '秘密の内容');
});
