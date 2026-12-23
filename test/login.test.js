import { deepEqual, equal, match, notEqual, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { newPhrase, readPhrase } from '../public/book/phrase.js';
import { WORDS } from '../public/book/words.js';
import {
  ADMIN_CODE, addExpense, call, db, del, env, errorOf, get, loginAs, newBook, newPhone, nightly, post, prepare, recorded, send,
  setToday, value, values,
} from './helper.js';

prepare();

const PASSWORD = 'mihon-no-password';
const invite = async (name = '次郎') => (await post('/api/admin/users', { name })).data;
const findUser = async (name) => (await get('/api/admin/users')).data.find((u) => u.name === name);

/** 招待コードで始めた人。 */
async function newFriend(id = 'jiro') {
  const { code } = await invite();
  const phone = newPhone();
  await phone.join({ code, id, password: PASSWORD });
  equal(await phone.open(), 'new');
  await phone.phraseKept();
  return { phone, code };
}
/** パスワードを忘れた人に、もう一度コードを出す。 */
async function inviteAgain() {
  loginAs('taro');
  return (await post(`/api/admin/users/${(await findUser('次郎')).id}/code`)).data.code;
}

test('招待コードでIDとパスワードを決めると、自分の家計簿が使える。別のスマホからも続きが使える', async () => {
  const { name, code, days } = await invite(' 次郎 ');
  deepEqual([name, days], ['次郎', 3]);
  match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  equal((await findUser('次郎')).joined, false);

  const phone = newPhone();
  deepEqual(await phone.checkInvite(code), { name: '次郎', account: null });
  await phone.join({ code, id: 'Jiro', password: PASSWORD });
  equal(await phone.open(), 'new');
  deepEqual(await phone.me(), { name: '次郎', admin: false, loginId: 'jiro', push: false });
  equal((await findUser('次郎')).joined, true);
  await phone.phraseKept();
  await addExpense(phone, '2026-12-01', 500, '食費', '見本');

  const other = newPhone();
  await other.login({ id: ' ＪＩＲＯ', password: PASSWORD });
  equal(await other.open(), 'ready');
  deepEqual(await recorded(other), ['2026-12-01 見本']);
  equal(await other.phrase(), await phone.phrase());
  equal((await errorOf(other.users.list())).status, 403);
});

test('パスワードも合言葉も鍵も、サーバーには届かない', async () => {
  const sent = [];
  const { default: worker } = await import('../server/index.js');
  const { fetch } = worker;
  worker.fetch = async (request, ...rest) => {
    sent.push(await request.clone().text());
    return fetch(request, ...rest);
  };
  const { phone } = await newFriend();
  const code = await inviteAgain();
  const phrase = await phone.phrase();
  const { account } = await phone.checkInvite(code);
  await phone.recover({ code, account, phrase, password: `${PASSWORD}2` });
  await phone.login({ id: 'jiro', password: `${PASSWORD}2` });
  worker.fetch = fetch;
  const all = JSON.stringify([sent, (await db.prepare('select * from accounts').all()).results, (await db.prepare('select * from sessions').all()).results]);
  ok(sent.length >= 7);
  for (const word of [PASSWORD, ...phrase.split(' ')]) ok(!all.includes(word), word);
  ok(!JSON.stringify((await db.prepare('select * from accounts').all()).results).includes(JSON.parse(sent.at(-1)).proof), '印も、計算した値だけを残す');
});

test('Cookie は、ほかのサイトやプログラムから使えない形にする', async () => {
  await newFriend();
  loginAs(null);
  const response = await send('/api/logout', { method: 'POST', headers: { Origin: 'https://kakeibo.example' } });
  match(response.headers.get('Set-Cookie'), /^__Host-session=; Path=\/; Max-Age=0; Secure; HttpOnly; SameSite=Lax$/);
});

test('ちがうパスワード、ないIDでは入れない。10回続けてまちがえると、15分待つ', async () => {
  const { phone } = await newFriend();
  const other = newPhone();
  const tryLogin = async (id, password) => errorOf(other.login({ id, password }));
  equal((await tryLogin('jiro', '')).fields.password, 'パスワードを入れてください');
  equal((await tryLogin('', PASSWORD)).fields.id, 'IDを入れてください');
  equal((await tryLogin('nai', PASSWORD)).fields.password, 'IDかパスワードがちがいます');
  equal((await tryLogin('jiro', 'chigau-password')).fields.password, 'IDかパスワードがちがいます');
  loginAs(null);
  for (let i = 0; i < 9; i++) equal((await post('/api/login', { id: 'jiro', proof: 'x' })).status, 400);
  equal((await tryLogin('jiro', PASSWORD)).status, 429);
  equal(await phone.open(), 'ready', 'もう入っている機械は、そのまま使える');
  setToday('2026-12-23');
  await other.login({ id: 'jiro', password: PASSWORD });
  equal(await other.open(), 'ready');
  for (const input of [null, {}, { id: 1, proof: 'x' }, { id: 'jiro' }]) equal((await post('/api/login', input)).status, 400);
});

test('短いパスワードや、当てられやすいパスワード、ほかの人のIDは使えない', async () => {
  await newFriend();
  const { code } = await invite('三郎');
  const phone = newPhone();
  const fields = async (input) => (await errorOf(phone.join({ code, id: 'saburo', password: PASSWORD, ...input }))).fields;
  equal((await fields({ password: 'mijikai99' })).password, '10文字以上にしてください');
  match((await fields({ password: '1234567890' })).password, /当てられやすい/);
  match((await fields({ password: 'aaaaaaaaaaaa' })).password, /当てられやすい/);
  equal((await fields({ password: '' })).password, 'パスワードを決めてください');
  equal((await fields({ id: ' ' })).id, 'IDを入れてください');
  equal((await fields({ id: 'JIRO' })).id, 'このIDは、ほかの人が使っています。別のIDにしてください');
  await phone.join({ code, id: '三郎', password: PASSWORD });
  equal((await phone.me()).loginId, '三郎');
});

test('コードは、小文字や全角、線なしでも通る。3日で切れ、使い終わると使えない', async () => {
  const { code } = await invite();
  const check = (text) => newPhone().checkInvite(text);
  equal((await check(code.toLowerCase().replaceAll('-', ''))).name, '次郎');
  equal((await check(` ${code.replace(/[A-Z0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).replaceAll('-', 'ー')} `)).name, '次郎');
  equal((await errorOf(check('AAAA-AAAA-AAAA'))).fields.code, 'コードがちがうか、期限が切れています');
  equal((await errorOf(check(' '))).fields.code, 'コードを入れてください');
  for (const wrong of ['---', undefined, 1]) equal((await errorOf(check(wrong))).status, 400);
  setToday('2026-12-26');
  equal((await errorOf(check(code))).status, 400);
  await nightly();
  equal(await value('select count(*) from invites'), 0, '期限切れは夜に片づける');

  const again = await inviteAgain();
  await newPhone().join({ code: again, id: 'jiro', password: PASSWORD });
  equal((await errorOf(check(again))).status, 400);
});

test('コードを出し直すと、前のコードは使えなくなる', async () => {
  const { code: old } = await invite();
  const code = await inviteAgain();
  equal((await errorOf(newPhone().checkInvite(old))).status, 400);
  equal((await newPhone().checkInvite(code)).name, '次郎');
});

test('パスワードを忘れても、合言葉があれば記録ごと戻る。前からログインしていた機械は、ログインし直す', async () => {
  const { phone } = await newFriend();
  await addExpense(phone, '2026-12-01', 500, '食費', '見本');
  const phrase = await phone.phrase();
  const code = await inviteAgain();
  const other = newPhone();
  const { account } = await other.checkInvite(code);
  equal(account.id, 'jiro');
  const fields = async (input) => (await errorOf(other.recover({ code, account, phrase, password: 'atarashii-password', ...input }))).fields;
  equal((await fields({ phrase: '桜 林檎' })).phrase, 'ひらがなの言葉を4つ、順番どおりに入れてください');
  equal((await fields({ phrase: phrase.split(' ').slice(0, 3).join(' ') })).phrase, 'ひらがなの言葉を4つ、順番どおりに入れてください');
  equal((await fields({ phrase: 'さくら さくら さくら さくら' })).phrase, '合言葉がちがいます');
  equal((await fields({ password: 'mijikai' })).password, '10文字以上にしてください');
  const katakana = phrase.replace(/[ぁ-ん]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60)).replaceAll(' ', '、');
  await other.recover({ code, account, phrase: katakana, password: 'atarashii-password' });
  equal(await other.open(), 'ready');
  deepEqual(await recorded(other), ['2026-12-01 見本']);
  equal(await other.phrase(), phrase);

  equal((await errorOf(phone.open())).status, 401);
  equal((await errorOf(phone.login({ id: 'jiro', password: PASSWORD }))).status, 400);
  await phone.login({ id: 'jiro', password: 'atarashii-password' });
  equal(await phone.open(), 'ready');
});

test('合言葉もわからないときは、全部消して始め直せる。まちがって上書きはできない', async () => {
  const { phone } = await newFriend();
  await addExpense(phone, '2026-12-01', 500, '食費', '前の分');
  const code = await inviteAgain();
  const other = newPhone();
  equal((await errorOf(other.join({ code, id: 'jiro', password: PASSWORD }))).status, 409);
  equal(await phone.open(), 'ready');
  await other.join({ code, id: 'jiro2', password: PASSWORD, startOver: true });
  equal(await other.open(), 'new');
  deepEqual(await recorded(other), []);
  equal((await errorOf(phone.open())).status, 401);
  equal(await value("select count(*) from accounts where login_id like 'jiro%'"), 1);
});

test('止めると、すぐに使えなくなる。また使えるようにすると、同じIDとパスワードで続きが使える', async () => {
  const { phone } = await newFriend();
  const code = await inviteAgain();
  const { id } = await findUser('次郎');
  equal((await post(`/api/admin/users/${id}/stop`)).status, 204);
  equal((await findUser('次郎')).status, 'STOPPED');
  equal((await errorOf(phone.open())).status, 401);
  equal((await errorOf(phone.login({ id: 'jiro', password: PASSWORD }))).status, 400);
  equal((await errorOf(phone.checkInvite(code))).status, 400);
  equal((await post(`/api/admin/users/${id}/resume`)).status, 204);
  await phone.login({ id: 'jiro', password: PASSWORD });
  equal(await phone.open(), 'ready');
});

test('管理者は、設定に入れたコードで始める。初めてのときに登録され、2回目は増えない', async () => {
  await db.prepare('delete from users').run();
  const phone = newPhone();
  deepEqual(await phone.checkInvite(ADMIN_CODE.toUpperCase()), { name: '管理者', account: null });
  await phone.join({ code: ADMIN_CODE, id: 'watashi', password: PASSWORD });
  deepEqual(await phone.me(), { name: '管理者', admin: true, loginId: 'watashi', push: false });
  equal((await phone.users.list()).length, 1);
  const { account } = await newPhone().checkInvite(ADMIN_CODE);
  equal(account.id, 'watashi');
  equal(await value('select count(*) from users'), 1);
});

test('管理者のコードがないときや、短すぎるときは、管理者として入れない', async (t) => {
  t.mock.method(console, 'error', () => {});
  const check = async (code) => (await errorOf(newPhone().checkInvite(code))).status;
  env.ADMIN_CODE = 'mijikai';
  equal(await check('mijikai'), 400);
  equal(console.error.mock.callCount(), 1);
  env.ADMIN_CODE = 'にほんごだけのとてもながいあんしょうばんごうです';
  equal(await check(env.ADMIN_CODE), 400);
  env.ADMIN_CODE = undefined;
  equal(await check('undefined'), 400);
  env.ADMIN_CODE = '';
  equal(await check('x'), 400);
});

test('使っている間は期限がのび、1年使わないと切れる', async () => {
  await db.prepare("update sessions set expires_at = '2027-12-22T03:00:00.000Z' where user_id = 'taro'").run();
  const me = () => send('/api/me', { headers: { Cookie: '__Host-session=taro' } });
  equal((await me()).headers.get('Set-Cookie'), null, '毎回は書きかえない');
  setToday('2027-11-01');
  match((await me()).headers.get('Set-Cookie'), /^__Host-session=taro; .*Max-Age=31536000; Secure; HttpOnly; SameSite=Lax$/);
  setToday('2028-10-30');
  equal((await me()).status, 200);
  setToday('2029-10-31');
  equal((await me()).status, 401);
});

test('ログインしていない人、期限が切れた人、ログアウトした人は使えない', async () => {
  for (const session of [null, 'detarame']) {
    loginAs(session);
    for (const path of ['/api/me', '/api/book?after=0', '/api/account', '/api/admin/users']) equal((await get(path)).status, 401, path);
  }
  loginAs('hanako');
  await db.prepare("update sessions set expires_at = '2026-12-22T00:00:00.000Z' where user_id = 'hanako'").run();
  equal((await get('/api/me')).status, 401);
  await nightly();
  deepEqual(await values('select user_id from sessions'), ['taro'], '期限切れは夜に片づける');

  loginAs('taro');
  equal((await post('/api/logout')).status, 204);
  equal((await get('/api/me')).status, 401);
});

test('形のちがうものでは、IDとパスワードを保存しない', async () => {
  const { code } = await invite();
  const good = { code, id: 'jiro', proof: '0'.repeat(32), keyByPassword: 'AAAA', keyByPhrase: 'AAAA', phrase: 'AAAA' };
  const wrong = [
    { id: '' }, { id: 'JIRO' }, { id: 'a'.repeat(51) }, { id: 1 }, { proof: 'x' }, { proof: undefined }, { keyByPassword: '見本' },
    { keyByPhrase: 'A'.repeat(1001) }, { phrase: null }, { code: 'x' },
  ];
  for (const change of wrong) equal((await post('/api/account', { ...good, ...change })).status, 400, JSON.stringify(change));
  equal((await post('/api/account', null)).status, 400);
  equal(await value('select count(*) from accounts'), 2);
  equal((await post('/api/account', good)).status, 204);
});

test('ほかのサイトからは書き込めない', async () => {
  await newBook();
  equal((await call('PUT', '/api/book', {}, { Origin: 'https://evil.example' })).status, 403);
  equal((await call('POST', '/api/login', { id: 'taro', proof: 'x' }, { Origin: 'https://evil.example' })).status, 403);
  equal((await call('POST', '/api/logout', undefined, { Origin: 'null' })).status, 403);
  equal((await get('/api/me')).status, 200);
});

test('使う人の管理は、管理者だけができる。自分は止めたり消したりできない', async () => {
  const works = [['POST', 'code'], ['POST', 'stop'], ['POST', 'resume']];
  for (const id of ['taro', 'nai']) {
    for (const [method, path] of works) equal((await call(method, `/api/admin/users/${id}/${path}`)).status, 404, path);
    equal((await del(`/api/admin/users/${id}`)).status, 404);
  }
  equal((await post('/api/admin/users', { name: ' ' })).data.fields.name, '名前を入れてください');
  loginAs('hanako');
  equal((await post('/api/admin/users', { name: 'x' })).status, 403);
  for (const [method, path] of works) equal((await call(method, `/api/admin/users/taro/${path}`)).status, 403, path);
  equal((await del('/api/admin/users/taro')).status, 403);
  equal(await value('select count(*) from invites'), 0);
});

test('使う人を消すと、その人の記録だけが全部消える', async () => {
  const taro = await newBook();
  await addExpense(taro, '2026-12-01', 500, '食費', '太郎の分');
  await addExpense(await newBook('hanako'), '2026-12-01', 1, '食費');
  loginAs('taro');
  equal((await del('/api/admin/users/hanako')).status, 204);
  const tables = await values(`select m.name from sqlite_master m join pragma_table_info(m.name) c
    where m.type = 'table' and c.name = 'user_id'`);
  deepEqual(tables.sort(), ['accounts', 'books', 'boxes', 'invites', 'sessions']);
  for (const table of tables) equal(await value(`select count(*) from ${table} where user_id = 'hanako'`), 0, table);
  await taro.open();
  deepEqual(await recorded(taro), ['2026-12-01 太郎の分']);
  loginAs('hanako');
  equal((await get('/api/me')).status, 401);
});

test('ないアドレスは404、思いがけない失敗は500で、くわしい内容は返さない', async (t) => {
  t.mock.method(console, 'error', () => {});
  equal((await get('/api/nai')).status, 404);
  env.DB = { prepare: () => { throw new Error('秘密の内容'); } };
  const { status, data } = await get('/api/me');
  equal(status, 500);
  notEqual(data.message, '秘密の内容');
});

test('合言葉は、見まちがえにくい1024語から4つ選ぶ', () => {
  equal(new Set(WORDS).size, 1024);
  for (const word of WORDS) match(word, /^[ぁ-んー]{2,7}$/);
  const phrases = Array.from({ length: 300 }, newPhrase);
  equal(new Set(phrases).size, 300);
  for (const phrase of phrases) equal(readPhrase(phrase), phrase.replaceAll(' ', ''));
  equal(readPhrase('サクラ,りんご　でんしゃ・ねこ'), 'さくらりんごでんしゃねこ');
  equal(readPhrase('けーき ちーず かれー こーひー'), readPhrase('ケ-キ チ−ズ カレ― コ〜ヒー'));
  for (const wrong of ['', 'さくら', 'さくら りんご でんしゃ', 'さくら りんご でんしゃ ねこ いぬ', '桜 林檎 電車 猫']) equal(readPhrase(wrong), null, wrong);
});
