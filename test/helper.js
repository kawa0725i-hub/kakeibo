// テストの土台。毎回、空のデータベースに太郎と花子の2人を用意し、太郎で始める
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, beforeEach, mock } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker from '../server/index.js';
import { firstDataStatements } from '../server/first-data.js';

const ORIGIN = 'https://kakeibo.example';
const MIGRATIONS = new URL('../migrations/', import.meta.url);

export let db;
export let env;
let cookie;

/** テストのファイルの最初に1回呼ぶ。 */
export function prepare() {
  let cloudflare;
  before(async () => {
    // Cloudflare と同じデータベースを、このPCの中に一時的に作る
    cloudflare = await getPlatformProxy({ persist: false });
    db = cloudflare.env.DB;
    for (const file of readdirSync(MIGRATIONS).sort()) {
      const sql = readFileSync(new URL(file, MIGRATIONS), 'utf8').replace(/--.*$/gm, '');
      await db.batch(sql.split(';').filter((x) => x.trim()).map((x) => db.prepare(x)));
    }
  });
  after(() => cloudflare.dispose());

  beforeEach(async () => {
    await db.batch(['settings', 'commutes', 'subscriptions', 'service_plans', 'services', 'fixed_costs', 'budgets',
      'transactions', 'payment_methods', 'categories', 'sessions', 'users'].map((t) => db.prepare(`delete from ${t}`)));
    env = { DB: db, DISCORD_CLIENT_ID: 'client', DISCORD_CLIENT_SECRET: 'secret', ADMIN_DISCORD_ID: 'discord-taro' };
    setToday('2026-12-22');
    for (const [id, name] of [['taro', '太郎'], ['hanako', '花子']]) {
      await db.batch([
        db.prepare("insert into users values (?, ?, ?, 'ACTIVE', '2026-01-01')").bind(id, `discord-${id}`, name),
        db.prepare("insert into sessions values (?, ?, '9999-01-01')").bind(await sha256(id), id),
        ...firstDataStatements(db, id),
      ]);
    }
    loginAs('taro');
  });
}

async function sha256(text) {
  return Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toString('hex');
}

/** 日本の、その日の昼にする。 */
export function setToday(date) {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: new Date(`${date}T12:00:00+09:00`) });
}

export function loginAs(userId) {
  cookie = userId && `__Host-session=${userId}`;
}

export const send = (path, init = {}) => worker.fetch(new Request(ORIGIN + path, { redirect: 'manual', ...init }), env);

export const nightly = () => worker.scheduled({}, env);

/** APIを呼ぶ。返りは { status, data }。 */
export async function call(method, path, body, headers = {}) {
  const response = await send(path, {
    method,
    headers: { Origin: ORIGIN, ...(cookie && { Cookie: cookie }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, data: response.headers.get('Content-Type')?.includes('json') ? JSON.parse(text) : text };
}
export const get = (path) => call('GET', path);
export const post = (path, body) => call('POST', path, body);
export const put = (path, body) => call('PUT', path, body);
export const del = (path) => call('DELETE', path);

export const value = (sql, ...values) => db.prepare(sql).bind(...values).raw().then((rows) => rows[0]?.[0] ?? null);
export const values = (sql, ...params) => db.prepare(sql).bind(...params).raw().then((rows) => rows.map((row) => row[0]));

/** その人のカテゴリのID。 */
export const category = (userId, name) => value('select id from categories where user_id = ? and name = ?', userId, name);
export const payment = (userId, name) => value('select id from payment_methods where user_id = ? and name = ?', userId, name);

/** 太郎の支出を1件登録して、IDを返す。 */
export async function addExpense(date, amount, categoryName, shop, memo = '') {
  const { status, data } = await post('/api/transactions',
    { date, type: 'EXPENSE', amount, categoryId: await category('taro', categoryName), shop, memo });
  if (status !== 200) throw new Error(JSON.stringify(data));
  return data.id;
}
