// 通知の合図を、スマホに送る。中身は送らない。金額などは、受け取ったスマホが自分で計算して出す（public/sw.js）
import { unreadable } from '../public/book/errors.js';

// ほかの場所に送らせないよう、ブラウザの会社の送り先だけにする
const HOSTS = /^([\w-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
const HOUR = 60 * 60;
const KEEP_HOURS = 3; // 電源が切れていたら、この時間だけ待ってもらう
const MAX_WAIT = 20; // Cloudflare は、返事をした後30秒までしか動けない
const CURVE = { name: 'ECDSA', namedCurve: 'P-256' };

const encode = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const encodeText = (value) => encode(new TextEncoder().encode(JSON.stringify(value)));
const decode = (text) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

const findKey = (db) => db.prepare('select private_key as privateKey, contact from push_key').first();

/** スマホに渡す、送り主の鍵の公開してよいほう。 */
const publicKeyOf = ({ x, y }) => encode([4, ...decode(x), ...decode(y)]);

/** 通知をオンにするときに使う。まだ鍵がなければ作る。 */
async function get({ db, url }) {
  if (!(await findKey(db))) {
    const { privateKey } = await crypto.subtle.generateKey(CURVE, true, ['sign', 'verify']);
    await db.prepare('insert into push_key values (1, ?, ?) on conflict do nothing')
      .bind(JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey)), url.origin).run();
  }
  return { publicKey: publicKeyOf(JSON.parse((await findKey(db)).privateKey)) };
}

async function turnOn({ db, tokenHash, body }) {
  const { endpoint } = await body() ?? {};
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !URL.canParse(endpoint)) throw unreadable();
  const { protocol, hostname, port } = new URL(endpoint);
  if (protocol !== 'https:' || port || !HOSTS.test(hostname)) throw unreadable();
  await db.batch([
    db.prepare('delete from push_targets where endpoint = ?').bind(endpoint),
    db.prepare(`
      insert into push_targets (token_hash, endpoint) values (?, ?)
      on conflict (token_hash) do update set endpoint = excluded.endpoint`).bind(tokenHash, endpoint),
  ]);
}

async function turnOff({ db, tokenHash }) {
  await db.prepare('delete from push_targets where token_hash = ?').bind(tokenHash).run();
}

/** この機械だけに、ためしに送る。アプリを閉じる時間がいるので、少し待ってから送れる。 */
async function test({ db, tokenHash, body, later }) {
  const { seconds } = await body() ?? {};
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MAX_WAIT) throw unreadable();
  const { results } = await db.prepare('select endpoint from push_targets where token_hash = ?').bind(tokenHash).all();
  later(new Promise((done) => setTimeout(done, seconds * 1000)).then(() => sendTo(db, results)));
}

/** 通知をオンにしている機械の、全部に送る。 */
export async function sendToAll(db) {
  const { results } = await db.prepare('select endpoint from push_targets').all();
  await sendTo(db, results);
}

async function sendTo(db, targets) {
  const key = targets.length && await findKey(db);
  if (!key) return;
  const sign = await signer(key);
  const gone = [];
  await Promise.all(targets.map(async ({ endpoint }) => {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: await sign(new URL(endpoint).origin), TTL: String(KEEP_HOURS * HOUR), Topic: 'nightly', Urgency: 'high' },
      });
      const answer = await response.text();
      if (response.status === 404 || response.status === 410) gone.push(endpoint); // アプリを消したか、通知を切った
      else if (!response.ok) console.error('通知を送れませんでした', response.status, answer.slice(0, 200));
    } catch (e) {
      console.error('通知を送れませんでした', e.message);
    }
  }));
  if (gone.length) await db.batch(gone.map((x) => db.prepare('delete from push_targets where endpoint = ?').bind(x)));
}

/** 送り主を示す印（VAPID）を作る。同じ会社あてなら、1回作ったものを使う。 */
async function signer({ privateKey, contact }) {
  const jwk = JSON.parse(privateKey);
  const key = await crypto.subtle.importKey('jwk', jwk, CURVE, false, ['sign']);
  const made = new Map();
  const make = async (audience) => {
    const expires = Math.floor(Date.now() / 1000) + 12 * HOUR;
    const content = `${encodeText({ typ: 'JWT', alg: 'ES256' })}.${encodeText({ aud: audience, exp: expires, sub: contact })}`;
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(content));
    return `vapid t=${content}.${encode(signature)}, k=${publicKeyOf(jwk)}`;
  };
  return (audience) => {
    if (!made.has(audience)) made.set(audience, make(audience));
    return made.get(audience);
  };
}

export const pushRoutes = [
  ['GET', '/api/push', get],
  ['POST', '/api/push', turnOn],
  ['DELETE', '/api/push', turnOff],
  ['POST', '/api/push/test', test],
];
