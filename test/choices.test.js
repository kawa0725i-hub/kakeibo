import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { addExpense, category, DECEMBER, errorOf, newBook, otherPhone, payment, prepare } from './helper.js';

prepare();

const find = async (list, id) => (await list()).find((x) => x.id === id);

test('使ったカテゴリは、消しても隠すだけで明細に名前が残る。同じ名前を足すと元に戻る', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-01', 500, '食費');
  const food = await category(api, '食費');
  await api.categories.remove(food);
  equal((await find(api.categories.list, food)).hidden, true);
  deepEqual(await api.categories.add({ type: 'EXPENSE', name: '食費', icon: 'heart' }),
    { id: food, type: 'EXPENSE', name: '食費', icon: 'heart', hidden: false });
  equal((await api.categories.list()).length, 20);
});

test('固定費、サブスク、交通費で使っているものも、隠すだけにする', async () => {
  const api = await newBook();
  const [cash, paypay, card] = await Promise.all(['現金', 'PayPay', 'カード'].map((name) => payment(api, name)));
  const rent = await category(api, '住居費');
  await api.fixedCosts.add({ name: '家賃', amount: 1, day: 31, categoryId: rent, paymentMethodId: cash });
  await api.subscriptions.add({ items: [{ name: '見本', plan: '', price: 1, cycle: 'MONTHLY', nextDate: '2027-01-05', categoryId: rent, paymentMethodId: paypay }] });
  await api.commute.save({ fare: 440, categoryId: rent, paymentMethodId: card });
  for (const id of [cash, paypay, card]) await api.payments.remove(id);
  deepEqual((await api.payments.list()).map((p) => p.hidden), [true, true, true]);
});

test('使っていないカテゴリと支払い方法は、本当に消える', async () => {
  const api = await newBook();
  await api.categories.remove(await category(api, '保険'));
  await api.payments.remove(await payment(api, 'カード'));
  equal(await category(api, '保険'), undefined);
  equal(await payment(api, 'カード'), undefined);
  equal((await errorOf(api.payments.remove('ない'))).status, 404);
});

test('名前を直せる。同じ名前、空の名前、収入と支出の入れ替えはできない', async () => {
  const api = await newBook();
  const food = await category(api, '食費');
  const input = { type: 'EXPENSE', name: ' ごはん ', icon: 'heart' };
  const errors = async (change) => (await errorOf(api.categories.update(food, { ...input, ...change }))).fields;
  equal((await api.categories.update(food, input)).name, 'ごはん');
  equal((await errors({ name: '日用品' })).name, '同じ名前のカテゴリがあります');
  equal((await errors({ name: ' ' })).name, '名前を入れてください');
  equal((await errors({ type: 'INCOME' })).type, '収入と支出は入れ替えられません');
  equal((await errors({ icon: undefined })).icon, '絵を選んでください');
  equal((await api.categories.update(food, { ...input, icon: 'cake' })).icon, 'cake');
});

test('並べ替えられる。支出だけを並べ替えても、収入の並びは変わらない', async () => {
  const api = await newBook();
  const ids = await Promise.all(['カード', '現金', 'PayPay'].map((name) => payment(api, name)));
  await api.payments.reorder(ids);
  deepEqual((await api.payments.list()).map((p) => p.name), ['カード', '現金', 'PayPay']);
  const all = await api.categories.list();
  const of = (list, type) => list.filter((c) => c.type === type).map((c) => c.id);
  await api.categories.reorder(of(all, 'EXPENSE').reverse());
  const after = await (await otherPhone(api)).categories.list();
  deepEqual(of(after, 'EXPENSE'), of(all, 'EXPENSE').reverse());
  deepEqual(of(after, 'INCOME'), of(all, 'INCOME'));
});

test('最後のカテゴリは消せない。登録ができなくなるため', async () => {
  const api = await newBook();
  for (const { id, name, type } of await api.categories.list()) {
    if (type === 'INCOME' && name !== '給与') await api.categories.remove(id);
  }
  equal((await errorOf(api.categories.remove(await category(api, '給与')))).status, 400);
});

const fare = async (api, amount) => ({ fare: amount, categoryId: await category(api, '交通費'), paymentMethodId: await payment(api, 'カード') });
const amounts = async (api) => (await api.transactions('0001-01-01', '9999-12-31')).map((t) => `${t.date} ${t.amount}`).sort();

test('会社の日にすると交通費を記録する。2台で同時に押しても1件だけで、取り消せる', async () => {
  const api = await newBook();
  await api.commute.save(await fare(api, 440));
  const other = await otherPhone(api);
  await Promise.all([api, api, other, other].map((x) => x.commute.addDay('2026-12-22')));
  await api.open();
  const [day, ...others] = await api.transactions(...DECEMBER);
  deepEqual([day.amount, day.shop, day.source, others.length], [440, '会社までの交通費', 'COMMUTE', 0]);
  await api.commute.removeDay('2026-12-22');
  deepEqual(await amounts(api), []);
  await api.commute.addDay('2026-12-22');
  deepEqual(await amounts(api), ['2026-12-22 440']);
});

test('会社の日を取り消しても、同じ日に自分で入れた交通費は消えない', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-22', 300, '交通費', '見本バス');
  await api.commute.save(await fare(api, 440));
  await api.commute.addDay('2026-12-22');
  await api.commute.removeDay('2026-12-22');
  deepEqual(await amounts(api), ['2026-12-22 300']);
});

test('交通費の金額を変えても、使うのをやめても、前に記録した分は変わらない', async () => {
  const api = await newBook();
  await api.commute.save(await fare(api, 440));
  await api.commute.addDay('2026-12-21');
  await api.commute.save(await fare(api, 500));
  await api.commute.addDay('2026-12-22');
  await api.commute.remove();
  equal(await api.commute.get(), null);
  deepEqual(await amounts(api), ['2026-12-21 440', '2026-12-22 500']);
  equal((await errorOf(api.commute.addDay('2026-12-23'))).status, 400);
});

test('交通費に、0円とないカテゴリは使えない', async () => {
  const api = await newBook();
  equal((await errorOf(api.commute.save(await fare(api, 0)))).fields.fare, '金額は1円以上にしてください');
  equal((await errorOf(api.commute.save({ fare: 440, categoryId: 'ない' }))).status, 400);
});
