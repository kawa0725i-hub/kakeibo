import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { category, errorOf, newBook, otherPhone, prepare, recorded, setToday } from './helper.js';

prepare();

const fixedCost = async (api, name, day) => ({ name, amount: 48000, day, categoryId: await category(api, '住居費') });
const subscription = async (api, cycle, nextDate) =>
  ({ name: '見本動画', plan: '見本', price: 700, cycle, nextDate, categoryId: await category(api, 'サブスク') });
const addSubscription = async (api, ...values) => api.subscriptions.add({ items: [await subscription(api, ...values)] });
const nextDate = async (api) => (await api.subscriptions.list())[0].nextDate;
/** その日にアプリを開く。 */
async function openOn(api, date) {
  setToday(date);
  equal(await api.open(), 'ready');
}

test('月の最後の日の固定費は、2月は28日に記録する。何回開いても1件だけで、抜けた分も記録する', async () => {
  const api = await newBook();
  await api.fixedCosts.add(await fixedCost(api, '家賃', 31));
  deepEqual(await recorded(api), []);
  await openOn(api, '2027-02-28');
  await Promise.all([api.open(), api.open()]);
  deepEqual(await recorded(api), ['2026-12-31 家賃', '2027-01-31 家賃', '2027-02-28 家賃']);
});

test('日が過ぎた固定費は来月から、今日の固定費はすぐに記録する', async () => {
  const api = await newBook();
  await api.fixedCosts.add(await fixedCost(api, '過ぎた分', 21));
  await api.fixedCosts.add(await fixedCost(api, '今日の分', 22));
  deepEqual(await recorded(api), ['2026-12-22 今日の分']);
  await openOn(api, '2027-01-21');
  deepEqual(await recorded(api), ['2026-12-22 今日の分', '2027-01-21 過ぎた分']);
});

test('2台で同時に開いても、二重に記録しない', async () => {
  const api = await newBook();
  await api.fixedCosts.add(await fixedCost(api, '家賃', 25));
  await addSubscription(api, 'MONTHLY', '2026-12-25');
  const other = await otherPhone(api);
  setToday('2026-12-25');
  await Promise.all([api.open(), other.open(), api.open(), other.open()]);
  for (const each of [api, other]) {
    await each.open();
    deepEqual(await recorded(each), ['2026-12-25 家賃', '2026-12-25 見本動画']);
  }
});

test('固定費の記録ずみの月は、日を変えても二重に記録しない', async () => {
  const api = await newBook();
  await api.fixedCosts.add(await fixedCost(api, '家賃', 22));
  setToday('2026-12-25');
  const [{ id }] = await api.fixedCosts.list();
  await api.fixedCosts.update(id, await fixedCost(api, '家賃', 25));
  deepEqual(await recorded(api), ['2026-12-22 家賃']);
});

test('やめた固定費は、記録が止まり、前の記録は残る', async () => {
  const api = await newBook();
  await api.fixedCosts.add(await fixedCost(api, '家賃', 22));
  const [{ id }] = await api.fixedCosts.list();
  await api.fixedCosts.remove(id);
  await openOn(api, '2027-03-31');
  deepEqual(await recorded(api), ['2026-12-22 家賃']);
  deepEqual(await api.fixedCosts.list(), []);
  equal((await errorOf(api.fixedCosts.remove(id))).status, 404);
});

test('31日の月払いは、2月の後にまた31日に戻る', async () => {
  const api = await newBook();
  await addSubscription(api, 'MONTHLY', '2026-12-31');
  await openOn(api, '2027-03-31');
  deepEqual(await recorded(api), ['2026-12-31 見本動画', '2027-01-31 見本動画', '2027-02-28 見本動画', '2027-03-31 見本動画']);
  equal(await nextDate(api), '2027-04-30');
});

test('年払いは1年に1回だけ。うるう日の契約も続く', async () => {
  const api = await newBook();
  setToday('2028-02-01');
  await addSubscription(api, 'YEARLY', '2028-02-29');
  await openOn(api, '2028-12-31');
  deepEqual(await recorded(api), ['2028-02-29 見本動画']);
  equal(await nextDate(api), '2029-02-28');
  await openOn(api, '2032-02-29');
  equal(await nextDate(api), '2033-02-28');
  equal((await recorded(api)).at(-1), '2032-02-29 見本動画');
});

test('名前だけ直したサブスクは、もとの更新日の31日を忘れない', async () => {
  const api = await newBook();
  await addSubscription(api, 'MONTHLY', '2027-01-31');
  await openOn(api, '2027-01-31');
  const [{ id }] = await api.subscriptions.list();
  await api.subscriptions.update(id, { ...await subscription(api, 'MONTHLY', '2027-02-28'), name: '見本映画' });
  await openOn(api, '2027-02-28');
  equal(await nextDate(api), '2027-03-31');
});

test('解約したサブスクは記録しない。過ぎた日や、2年より先の日を更新日にはできない', async () => {
  const api = await newBook();
  equal((await errorOf(addSubscription(api, 'MONTHLY', '2026-12-21'))).fields['items[0].nextDate'],
    '次の更新日は、今日から2年以内の日にしてください');
  equal((await errorOf(addSubscription(api, 'MONTHLY', '2028-12-23'))).status, 400);
  await addSubscription(api, 'MONTHLY', '2026-12-23');
  await api.subscriptions.remove((await api.subscriptions.list())[0].id);
  await openOn(api, '2027-02-01');
  deepEqual(await recorded(api), []);
});

test('まとめて追加して1つでもおかしければ、どれも追加しない', async () => {
  const api = await newBook();
  const ok = await subscription(api, 'MONTHLY', '2027-01-05');
  deepEqual((await errorOf(api.subscriptions.add({ items: [ok, { ...ok, price: 0 }] }))).fields,
    { 'items[1].price': '料金は1円以上にしてください' });
  equal((await errorOf(api.subscriptions.add({ items: [ok, { ...ok, categoryId: 'ない' }] }))).status, 400);
  equal((await errorOf(api.subscriptions.add({ items: [] }))).status, 400);
  deepEqual(await api.subscriptions.list(), []);
});

test('サービス一覧は最初から用意してあり、足す、直す、消すができる', async () => {
  const api = await newBook();
  const names = async () => (await api.services.list()).map((s) => s.name);
  equal((await names())[0], 'Netflix');
  const plan = { name: '月払い', price: 700, cycle: 'MONTHLY' };
  await api.services.add({ name: '見本動画', plans: [plan] });
  equal((await errorOf(api.services.add({ name: '見本動画', plans: [plan] }))).fields.name, '同じ名前のサービスがあります');
  const { id } = (await api.services.list()).at(-1);
  await api.services.update(id, { name: '見本映画', plans: [plan, plan] });
  deepEqual((await api.services.list()).at(-1), { id, name: '見本映画', plans: [plan, plan] });
  equal((await errorOf(api.services.add({ name: 'プランなし', plans: [] }))).status, 400);
  equal((await errorOf(api.services.add({ name: 'x', plans: [{ ...plan, price: 0 }] }))).fields['plans[0].price'],
    '料金は1円以上にしてください');
  await api.services.remove(id);
  equal((await names()).length, 9);
  equal((await errorOf(api.services.remove(id))).status, 404);
});
