import { deepEqual, equal, match, notEqual, ok } from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { db, del, get, later, loginAs, nightly, post, prepare, setToday, value, values } from './helper.js';

prepare();

const APPLE = 'https://web.push.apple.com/mihon-taro';
const GOOGLE = 'https://fcm.googleapis.com/fcm/send/mihon-hanako';
let sent; // 送ったもの { url, headers, body }
let answers; // 送り先ごとの返事の番号

beforeEach(() => {
  mock.restoreAll();
  [sent, answers] = [[], {}];
  mock.method(globalThis, 'fetch', async (url, { headers, body }) => {
    sent.push({ url, headers, body });
    if (answers[url] === 'つながらない') throw new Error('つながらない');
    return new Response(answers[url] >= 400 ? '見本の理由' : null, { status: answers[url] ?? 201 });
  });
});

/** 2人とも通知をオンにする。 */
async function turnOnBoth() {
  const { data } = await get('/api/push');
  equal((await post('/api/push', { endpoint: APPLE })).status, 204);
  loginAs('hanako');
  equal((await post('/api/push', { endpoint: GOOGLE })).status, 204);
  loginAs('taro');
  return data.publicKey;
}
const bytes = (text) => Buffer.from(text, 'base64url');
const targets = () => values('select endpoint from push_targets order by endpoint');

test('夜になると、通知をオンにした機械の全部に、中身のない合図を送る', async () => {
  await nightly();
  equal(sent.length, 0);
  equal((await get('/api/me')).data.push, false);
  await turnOnBoth();
  equal((await get('/api/me')).data.push, true);
  await nightly();
  deepEqual(sent.map((x) => x.url).sort(), [GOOGLE, APPLE].sort());
  for (const { headers, body } of sent) {
    equal(body, undefined);
    deepEqual([headers.TTL, headers.Topic, headers.Urgency], ['10800', 'nightly', 'high']);
  }
});

test('送り主の印は、決まりどおりの形で、鍵で確かめられる。鍵は1回だけ作る', async () => {
  const publicKey = await turnOnBoth();
  equal((await get('/api/push')).data.publicKey, publicKey);
  equal(bytes(publicKey).length, 65);
  await nightly();
  const key = await crypto.subtle.importKey('raw', bytes(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  for (const { url, headers } of sent) {
    const [, token, sender] = headers.Authorization.match(/^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/);
    equal(sender, publicKey);
    const [head, content, signature] = token.split('.');
    ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(signature), Buffer.from(`${head}.${content}`)));
    deepEqual(JSON.parse(bytes(head)), { typ: 'JWT', alg: 'ES256' });
    const { aud, exp, sub } = JSON.parse(bytes(content));
    deepEqual([aud, sub], [new URL(url).origin, 'https://kakeibo.example']);
    equal(exp, Math.floor(Date.now() / 1000) + 12 * 60 * 60);
  }
  const { data } = await get('/api/push');
  ok(!JSON.stringify(data).includes(JSON.parse(await value('select private_key from push_key')).d), '秘密の鍵は返さない');
});

test('アプリを消した機械は、送り先から外す。ほかの失敗では外さず、ほかの人にも届く', async (t) => {
  t.mock.method(console, 'error', () => {});
  await turnOnBoth();
  answers = { [APPLE]: 500 };
  await nightly();
  answers = { [APPLE]: 'つながらない' };
  await nightly();
  equal(sent.length, 4);
  deepEqual(await targets(), [GOOGLE, APPLE].sort());
  ok(!JSON.stringify(console.error.mock.calls.map((c) => c.arguments)).includes('mihon-taro'), '送り先はログに残さない');
  answers = { [APPLE]: 410, [GOOGLE]: 404 };
  await nightly();
  deepEqual(await targets(), []);
});

test('ためしに送るのは、その機械だけ', async () => {
  equal((await post('/api/push/test', { seconds: 0 })).status, 204);
  await turnOnBoth();
  later.length = 0;
  equal((await post('/api/push/test', { seconds: 0 })).status, 204);
  await Promise.all(later);
  deepEqual(sent.map((x) => x.url), [APPLE]);
  for (const seconds of [-1, 21, 1.5, '1', undefined]) equal((await post('/api/push/test', { seconds })).status, 400);
});

test('通知を止める、ログアウトする、使えなくする、期限が切れると、もう送らない', async () => {
  await turnOnBoth();
  equal((await del('/api/push')).status, 204);
  equal((await get('/api/me')).data.push, false);
  deepEqual(await targets(), [GOOGLE]);
  equal((await post('/api/admin/users/hanako/stop')).status, 204);
  deepEqual(await targets(), []);
  await post('/api/push', { endpoint: APPLE });
  await db.prepare("update sessions set expires_at = '2026-12-23T00:00:00.000Z' where user_id = 'taro'").run();
  setToday('2026-12-24');
  await nightly();
  equal(sent.length, 0);
  deepEqual(await targets(), []);
});

test('同じ機械を別の人が使い始めたら、前の人の分は送らない。送り先が変わったら、新しいほうだけにする', async () => {
  await turnOnBoth();
  await post('/api/push', { endpoint: GOOGLE });
  deepEqual(await targets(), [GOOGLE]);
  loginAs('hanako');
  equal((await get('/api/me')).data.push, false);
});

test('ブラウザの会社ではない場所には送らせない。ログインしていない人は使えない', async () => {
  const wrong = [
    'http://web.push.apple.com/x', 'https://evil.example/x', 'https://push.apple.com.evil.example/x', 'https://evilpush.apple.com/x',
    'https://web.push.apple.com:8443/x', 'https://web.push.apple.com@evil.example/x', `https://web.push.apple.com/${'x'.repeat(1000)}`, 'x', '', null, 1,
  ];
  for (const endpoint of wrong) equal((await post('/api/push', { endpoint })).status, 400, String(endpoint));
  equal((await post('/api/push', null)).status, 400);
  deepEqual(await targets(), []);
  loginAs(null);
  notEqual((await get('/api/push')).status, 200);
  equal((await post('/api/push', { endpoint: APPLE })).status, 401);
  match((await get('/api/push')).data.message, /ログイン/);
});
