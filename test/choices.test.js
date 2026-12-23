import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { addExpense, category, db, del, get, loginAs, payment, post, prepare, put, value, values } from './helper.js';

prepare();

test('使ったカテゴリは、消しても隠すだけで明細に名前が残る。同じ名前を足すと元に戻る', async () => {
  await addExpense('2026-12-01', 500, '食費', '');
  const food = await category('taro', '食費');
  equal((await del(`/api/categories/${food}`)).status, 204);
  equal(await value('select hidden from categories where id = ?', food), 1);
  const { data } = await post('/api/categories', { type: 'EXPENSE', name: '食費', icon: 'heart' });
  deepEqual(data, { id: food, type: 'EXPENSE', name: '食費', icon: 'heart', hidden: false });
  equal(await value('select hidden from categories where id = ?', food), 0);
});

test('固定費で使っている支払い方法も、隠すだけにする', async () => {
  const cash = await payment('taro', '現金');
  await post('/api/fixed-costs',
    { name: '家賃', amount: 1, day: 31, categoryId: await category('taro', '住居費'), paymentMethodId: cash });
  equal((await del(`/api/payment-methods/${cash}`)).status, 204);
  equal(await value('select hidden from payment_methods where id = ?', cash), 1);
});

test('使っていないカテゴリと支払い方法は、本当に消える', async () => {
  equal((await del(`/api/categories/${await category('taro', '保険')}`)).status, 204);
  equal((await del(`/api/payment-methods/${await payment('taro', 'カード')}`)).status, 204);
  equal(await category('taro', '保険'), null);
  equal(await payment('taro', 'カード'), null);
});

test('名前を直せる。同じ名前、空の名前、収入と支出の入れ替えはできない', async () => {
  const uri = `/api/categories/${await category('taro', '食費')}`;
  const input = { type: 'EXPENSE', name: ' ごはん ', icon: 'heart' };
  equal((await put(uri, input)).data.name, 'ごはん');
  equal((await put(uri, { ...input, name: '日用品' })).data.fields.name, '同じ名前のカテゴリがあります');
  equal((await put(uri, { ...input, name: ' ' })).data.fields.name, '名前を入れてください');
  equal((await put(uri, { ...input, type: 'INCOME' })).status, 400);
});

test('最初のカテゴリには絵がついていて、選び直せる', async () => {
  const food = await category('taro', '食費');
  equal((await get('/api/categories')).data.length, 20);
  equal((await get('/api/categories')).data.find((c) => c.id === food).icon, 'bowl');
  equal((await put(`/api/categories/${food}`, { type: 'EXPENSE', name: '食費', icon: 'cake' })).data.icon, 'cake');
  equal((await put(`/api/categories/${food}`, { type: 'EXPENSE', name: '食費' })).data.fields.icon, '絵を選んでください');
});

test('並べ替えられる', async () => {
  const ids = await Promise.all(['カード', '現金', 'PayPay'].map((name) => payment('taro', name)));
  equal((await put('/api/payment-methods/order', ids)).status, 204);
  deepEqual((await get('/api/payment-methods')).data.map((p) => p.name), ['カード', '現金', 'PayPay']);
});

test('最後のカテゴリは消せない。登録ができなくなるため', async () => {
  await db.prepare("delete from categories where user_id = 'taro' and type = 'INCOME' and name <> '給与'").run();
  equal((await del(`/api/categories/${await category('taro', '給与')}`)).status, 400);
});

test('ほかの人のカテゴリと支払い方法には、触れない', async () => {
  equal((await del(`/api/categories/${await category('hanako', '食費')}`)).status, 404);
  equal((await put(`/api/payment-methods/${await payment('hanako', '現金')}`, { kind: 'CASH', name: 'x' })).status, 404);
  const before = await values("select id from categories where user_id = 'hanako' order by type, sort_order");
  await put('/api/categories/order', [...before].reverse());
  deepEqual(await values("select id from categories where user_id = 'hanako' order by type, sort_order"), before);
});

const fare = async (amount, userId = 'taro') =>
  ({ fare: amount, categoryId: await category(userId, '交通費'), paymentMethodId: await payment(userId, 'カード') });
const recorded = () => values("select date || ' ' || amount from transactions where deleted_at is null order by date");

test('会社の日にすると交通費を記録する。2回押しても1件だけで、取り消せる', async () => {
  equal((await put('/api/commute', await fare(440))).status, 204);
  await Promise.all([1, 2].map(() => put('/api/commute/days/2026-12-22')));
  const { data: [day, ...others] } = await get('/api/transactions?from=2026-12-22&to=2026-12-22');
  deepEqual([day.amount, day.shop, day.source, others.length], [440, '会社までの交通費', 'COMMUTE', 0]);
  equal((await del('/api/commute/days/2026-12-22')).status, 204);
  deepEqual(await recorded(), []);
  await put('/api/commute/days/2026-12-22');
  deepEqual(await recorded(), ['2026-12-22 440']);
});

test('会社の日を取り消しても、同じ日に自分で入れた交通費は消えない', async () => {
  await addExpense('2026-12-22', 300, '交通費', '見本バス');
  await put('/api/commute', await fare(440));
  await put('/api/commute/days/2026-12-22');
  await del('/api/commute/days/2026-12-22');
  deepEqual(await recorded(), ['2026-12-22 300']);
});

test('交通費の金額を変えても、使うのをやめても、前に記録した分は変わらない', async () => {
  await put('/api/commute', await fare(440));
  await put('/api/commute/days/2026-12-21');
  await put('/api/commute', await fare(500));
  await put('/api/commute/days/2026-12-22');
  equal((await del('/api/commute')).status, 204);
  equal((await get('/api/commute')).status, 204);
  deepEqual(await recorded(), ['2026-12-21 440', '2026-12-22 500']);
  equal((await put('/api/commute/days/2026-12-23')).status, 400);
});

test('交通費に、0円とほかの人のカテゴリは使えない。ほかの人の会社の日には触れない', async () => {
  equal((await put('/api/commute', await fare(0))).data.fields.fare, '金額は1円以上にしてください');
  equal((await put('/api/commute', await fare(440, 'hanako'))).status, 400);
  await put('/api/commute', await fare(440));
  await put('/api/commute/days/2026-12-22');
  loginAs('hanako');
  equal((await get('/api/commute')).status, 204);
  await del('/api/commute/days/2026-12-22');
  deepEqual(await recorded(), ['2026-12-22 440']);
});
