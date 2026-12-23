import { deepEqual, equal, match, notEqual, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { ADMIN_CODE, addExpense, call, category, db, del, env, get, loginAs, nightly, post, prepare, send, setToday, value, values } from './helper.js';

prepare();

/** コードを入れてログインし、返事と、ブラウザが覚える文字を返す。 */
async function enter(code) {
  const response = await send('/api/login',
    { method: 'POST', headers: { Origin: 'https://kakeibo.example' }, body: JSON.stringify({ code }) });
  const [cookie] = response.headers.getSetCookie();
  return { status: response.status, cookie, token: cookie?.split(';')[0].split('=')[1] };
}

const invite = async (name = '次郎') => (await post('/api/admin/users', { name })).data;
const findUser = async (name) => (await get('/api/admin/users')).data.find((u) => u.name === name);

test('管理者が出した招待コードでログインすると、自分の家計簿が使える', async () => {
  const { name, code, days } = await invite(' 次郎 ');
  deepEqual([name, days], ['次郎', 3]);
  match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  equal((await findUser('次郎')).loggedIn, false);

  const { status, cookie, token } = await enter(code);
  equal(status, 204);
  match(cookie, /^__Host-session=[0-9a-f]{64}; Path=\/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax$/);
  equal((await findUser('次郎')).loggedIn, true);
  loginAs(token);
  deepEqual((await get('/api/me')).data, { name: '次郎', admin: false });
  equal((await get('/api/categories')).data.length, 20);
  equal((await get('/api/services')).data.length, 9);
  equal((await get('/api/admin/users')).status, 403);

  const saved = JSON.stringify([await values('select code_hash from invites'), await values('select token_hash from sessions')]);
  ok(!saved.includes(token) && !saved.includes(code) && !saved.includes(code.replaceAll('-', '')), 'もとの文字は保存しない');
});

test('コードは、小文字や全角、線なしでも通り、3日間は何度でも使える', async () => {
  const { code } = await invite();
  equal((await enter(code.toLowerCase().replaceAll('-', ''))).status, 204);
  equal((await enter(` ${code.replace(/[A-Z0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).replaceAll('-', 'ー')} `)).status, 204);
  setToday('2026-12-24');
  equal((await enter(code)).status, 204);
  setToday('2026-12-26');
  equal((await enter(code)).status, 400);
  equal(await value("select count(*) from users where name = '次郎'"), 1);
  await nightly();
  equal(await value('select count(*) from invites'), 0, '期限切れは夜に片づける');
});

test('ちがうコード、空のコードでは入れない', async () => {
  await invite();
  equal((await post('/api/login', { code: 'AAAA-AAAA-AAAA' })).data.fields.code, 'コードがちがうか、期限が切れています');
  equal((await post('/api/login', { code: ' ' })).data.fields.code, 'コードを入れてください');
  equal((await post('/api/login', { code: '---' })).status, 400);
  equal((await post('/api/login', {})).status, 400);
  equal((await post('/api/login', { code: 1 })).status, 400);
  equal(await value('select count(*) from sessions'), 2);
});

test('コードを出し直すと、前のコードは使えなくなる。ログイン中の人はそのまま使える', async () => {
  const { code: old } = await invite();
  const { token } = await enter(old);
  const { data } = await post(`/api/admin/users/${(await findUser('次郎')).id}/code`);
  equal(data.name, '次郎');
  equal((await enter(old)).status, 400);
  equal((await enter(data.code)).status, 204);
  loginAs(token);
  equal((await get('/api/me')).status, 200);
});

test('止めると、すぐに使えなくなり、コードも使えない。もう一度コードを出すと、前の記録のまま使える', async () => {
  const { code } = await invite();
  const { token } = await enter(code);
  loginAs(token);
  equal((await get('/api/categories')).status, 200);
  loginAs('taro');
  const { id } = await findUser('次郎');
  equal((await post(`/api/admin/users/${id}/stop`)).status, 204);
  equal((await findUser('次郎')).status, 'STOPPED');
  equal((await enter(code)).status, 400);
  loginAs(token);
  equal((await get('/api/categories')).status, 401);

  loginAs('taro');
  const { data } = await post(`/api/admin/users/${id}/code`);
  loginAs(token);
  equal((await get('/api/me')).status, 401, '前に入っていた機械は、コードを入れ直す');
  loginAs((await enter(data.code)).token);
  equal((await get('/api/categories')).data.length, 20, 'カテゴリは増えない');
});

test('管理者は、設定に入れたコードで入る。初めてのときに登録され、2回目は増えない', async () => {
  loginAs((await enter(ADMIN_CODE.toUpperCase())).token);
  deepEqual((await get('/api/me')).data, { name: '太郎', admin: true });

  await db.batch(['commutes', 'service_plans', 'services', 'payment_methods', 'categories', 'users'].map((t) => db.prepare(`delete from ${t}`)));
  for (let i = 0; i < 2; i++) {
    loginAs((await enter(ADMIN_CODE)).token);
    deepEqual((await get('/api/me')).data, { name: '管理者', admin: true });
  }
  equal(await value('select count(*) from users'), 1);
  equal((await get('/api/categories')).data.length, 20);
});

test('管理者のコードがないときや、短すぎるときは、管理者として入れない', async (t) => {
  t.mock.method(console, 'error', () => {});
  env.ADMIN_CODE = 'mijikai';
  equal((await enter('mijikai')).status, 400);
  equal(console.error.mock.callCount(), 1);
  env.ADMIN_CODE = 'にほんごだけのとてもながいあんしょうばんごうです';
  equal((await enter(env.ADMIN_CODE)).status, 400);
  env.ADMIN_CODE = undefined;
  equal((await enter('undefined')).status, 400);
  env.ADMIN_CODE = '';
  equal((await enter('x')).status, 400);
});

test('使っている間は期限がのび、1年使わないと切れる', async () => {
  const { token } = await enter(ADMIN_CODE);
  loginAs(token);
  const me = () => send('/api/me', { headers: { Cookie: `__Host-session=${token}` } });
  equal((await me()).headers.get('Set-Cookie'), null, '毎回は書きかえない');
  setToday('2027-11-01');
  match((await me()).headers.get('Set-Cookie'), new RegExp(`^__Host-session=${token}; .*Max-Age=31536000`));
  setToday('2028-10-30');
  equal((await me()).status, 200);
  setToday('2029-10-31');
  equal((await me()).status, 401);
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
  equal((await post('/api/admin/users/taro/stop')).status, 404);
  equal((await post('/api/admin/users/taro/code')).status, 404);
  equal((await del('/api/admin/users/taro')).status, 404);
  equal((await post('/api/admin/users/nai/code')).status, 404);
  equal((await post('/api/admin/users', { name: ' ' })).data.fields.name, '名前を入れてください');
  loginAs('hanako');
  equal((await post('/api/admin/users', { name: 'x' })).status, 403);
  equal((await post('/api/admin/users/taro/code')).status, 403);
  equal((await post('/api/admin/users/taro/stop')).status, 403);
  equal((await del('/api/admin/users/taro')).status, 403);
  equal(await value('select count(*) from invites'), 0);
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
  deepEqual(await (await local()).json(), { name: '練習用', admin: true });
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
