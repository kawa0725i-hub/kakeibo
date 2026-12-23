import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { category, db, del, get, loginAs, nightly, post, prepare, put, setToday, value, values } from './helper.js';

prepare();

const recorded = () => values("select date || ' ' || shop from transactions order by date, shop");
const fixedCost = async (name, day) => ({ name, amount: 48000, day, categoryId: await category('taro', '住居費') });
const subscription = async (cycle, nextDate) =>
  ({ name: '見本動画', plan: '見本', price: 700, cycle, nextDate, categoryId: await category('taro', 'サブスク') });
const addSubscription = async (...values) => post('/api/subscriptions', { items: [await subscription(...values)] });
const nextDate = async () => (await get('/api/subscriptions')).data[0].nextDate;
async function nightOf(date) {
  setToday(date);
  await nightly();
}

test('月の最後の日の固定費は、2月は28日に記録する。何回動いても1件だけで、抜けた分も記録する', async () => {
  await post('/api/fixed-costs', await fixedCost('家賃', 31));
  deepEqual(await recorded(), []);
  await nightOf('2027-02-28');
  await Promise.all([nightly(), nightly()]);
  deepEqual(await recorded(), ['2026-12-31 家賃', '2027-01-31 家賃', '2027-02-28 家賃']);
});

test('日が過ぎた固定費は来月から、今日の固定費はすぐに記録する', async () => {
  await post('/api/fixed-costs', await fixedCost('過ぎた分', 21));
  await post('/api/fixed-costs', await fixedCost('今日の分', 22));
  deepEqual(await recorded(), ['2026-12-22 今日の分']);
  await nightOf('2027-01-21');
  deepEqual(await recorded(), ['2026-12-22 今日の分', '2027-01-21 過ぎた分']);
});

test('同時に2回動いても、二重に記録しない', async () => {
  await post('/api/fixed-costs', await fixedCost('家賃', 25));
  await addSubscription('MONTHLY', '2026-12-25');
  setToday('2026-12-25');
  await Promise.all([nightly(), nightly(), nightly()]);
  deepEqual(await recorded(), ['2026-12-25 家賃', '2026-12-25 見本動画']);
});

test('固定費の記録ずみの月は、日を変えても二重に記録しない', async () => {
  await post('/api/fixed-costs', await fixedCost('家賃', 22));
  setToday('2026-12-25');
  const id = await value('select id from fixed_costs');
  equal((await put(`/api/fixed-costs/${id}`, await fixedCost('家賃', 25))).status, 204);
  deepEqual(await recorded(), ['2026-12-22 家賃']);
});

test('やめた固定費は、記録が止まり、前の記録は残る', async () => {
  await post('/api/fixed-costs', await fixedCost('家賃', 22));
  equal((await del(`/api/fixed-costs/${await value('select id from fixed_costs')}`)).status, 204);
  await nightOf('2027-03-31');
  deepEqual(await recorded(), ['2026-12-22 家賃']);
  deepEqual((await get('/api/fixed-costs')).data, []);
});

test('31日の月払いは、2月の後にまた31日に戻る', async () => {
  await addSubscription('MONTHLY', '2026-12-31');
  await nightOf('2027-03-31');
  deepEqual(await recorded(), ['2026-12-31 見本動画', '2027-01-31 見本動画', '2027-02-28 見本動画', '2027-03-31 見本動画']);
  equal(await nextDate(), '2027-04-30');
});

test('年払いは1年に1回だけ。うるう日の契約も続く', async () => {
  setToday('2028-02-01');
  await addSubscription('YEARLY', '2028-02-29');
  await nightOf('2028-12-31');
  deepEqual(await recorded(), ['2028-02-29 見本動画']);
  equal(await nextDate(), '2029-02-28');
  await nightOf('2032-02-29');
  equal(await nextDate(), '2033-02-28');
  equal((await recorded()).at(-1), '2032-02-29 見本動画');
});

test('名前だけ直したサブスクは、もとの更新日の31日を忘れない', async () => {
  await addSubscription('MONTHLY', '2027-01-31');
  await nightOf('2027-01-31');
  const id = await value('select id from subscriptions');
  await put(`/api/subscriptions/${id}`, { ...await subscription('MONTHLY', '2027-02-28'), name: '見本映画' });
  await nightOf('2027-02-28');
  equal(await nextDate(), '2027-03-31');
});

test('解約したサブスクは記録しない。過ぎた日や、2年より先の日を更新日にはできない', async () => {
  equal((await addSubscription('MONTHLY', '2026-12-21')).data.fields['items[0].nextDate'],
    '次の更新日は、今日から2年以内の日にしてください');
  equal((await addSubscription('MONTHLY', '2028-12-23')).status, 400);
  await addSubscription('MONTHLY', '2026-12-23');
  equal((await del(`/api/subscriptions/${await value('select id from subscriptions')}`)).status, 204);
  await nightOf('2027-02-01');
  deepEqual(await recorded(), []);
});

test('まとめて追加して1つでもおかしければ、どれも追加しない', async () => {
  const ok = await subscription('MONTHLY', '2027-01-05');
  const { status, data } = await post('/api/subscriptions', { items: [ok, { ...ok, price: 0 }] });
  equal(status, 400);
  deepEqual(data.fields, { 'items[1].price': '料金は1円以上にしてください' });
  equal((await post('/api/subscriptions', { items: [ok, { ...ok, categoryId: await category('hanako', '食費') }] })).status, 400);
  equal((await post('/api/subscriptions', { items: [] })).status, 400);
  deepEqual((await get('/api/subscriptions')).data, []);
});

test('1人分の記録が失敗しても、ほかの人の分は記録する。止められている人の分は記録しない', async (t) => {
  t.mock.method(console, 'error', () => {});
  await addSubscription('MONTHLY', '2026-12-23');
  loginAs('hanako');
  await post('/api/subscriptions', { items: [{ ...await subscription('MONTHLY', '2026-12-23'), name: '花子の分', categoryId: await category('hanako', '食費') }] });
  // 太郎の分だけ失敗するようにする
  await db.prepare(`create trigger broken before insert on transactions when new.user_id = 'taro'
    begin select raise(abort, 'テスト用の失敗'); end`).run();
  await nightOf('2026-12-23');
  await db.prepare('drop trigger broken').run();
  deepEqual(await recorded(), ['2026-12-23 花子の分']);
  equal(console.error.mock.callCount(), 1);

  await db.prepare("update users set status = 'STOPPED' where id = 'hanako'").run();
  await nightOf('2027-01-23');
  deepEqual(await recorded(), ['2026-12-23 花子の分', '2026-12-23 見本動画', '2027-01-23 見本動画']);
});

test('サービス一覧は最初から用意してあり、足す、直す、消すができる', async () => {
  const names = async () => (await get('/api/services')).data.map((s) => s.name);
  equal((await names())[0], 'Netflix');
  equal((await names()).length, 9);
  const plan = { name: '月払い', price: 700, cycle: 'MONTHLY' };
  equal((await post('/api/services', { name: '見本動画', plans: [plan] })).status, 204);
  equal((await post('/api/services', { name: '見本動画', plans: [plan] })).data.fields.name, '同じ名前のサービスがあります');
  const id = await value("select id from services where name = '見本動画'");
  equal((await put(`/api/services/${id}`, { name: '見本映画', plans: [plan, plan] })).status, 204);
  deepEqual((await get('/api/services')).data.at(-1), { id, name: '見本映画', plans: [plan, plan] });
  equal((await post('/api/services', { name: 'プランなし', plans: [] })).status, 400);
  equal((await post('/api/services', { name: 'x', plans: [{ ...plan, price: 0 }] })).data.fields['plans[0].price'],
    '料金は1円以上にしてください');
  equal((await del(`/api/services/${id}`)).status, 204);
  equal((await names()).length, 9);

  loginAs('hanako');
  equal((await del(`/api/services/${await value("select id from services where user_id = 'taro'")}`)).status, 404);
});
