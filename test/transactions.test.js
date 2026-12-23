import { deepEqual, equal, notEqual } from 'node:assert/strict';
import { test } from 'node:test';
import { addExpense, category, DECEMBER, errorOf, newBook, payment, prepare } from './helper.js';

prepare();

const expense = async (api, date, amount, name = '食費') =>
  ({ date, type: 'EXPENSE', amount, categoryId: await category(api, name), shop: '見本' });

test('登録した明細が、その月の一覧に新しい日付の順で出る', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-01', 500, '食費', 'コンビニ');
  await addExpense(api, '2026-12-31', 1200, '食費', 'スーパー');
  await addExpense(api, '2027-01-01', 300, '食費', '来月の分');
  deepEqual((await api.transactions(...DECEMBER)).map((t) => t.shop), ['スーパー', 'コンビニ']);
  equal(await api.countTransactions(...DECEMBER), 2);
});

test('内容を変えられる。日付を別の月に変えたら、その月に移る', async () => {
  const api = await newBook();
  const before = await addExpense(api, '2026-12-10', 500, '食費', 'コンビニ');
  equal((await api.update(before, await expense(api, '2026-12-11', 600))).id, before.id);
  await api.update({ ...before, date: '2026-12-11' }, await expense(api, '2026-11-30', 650));
  deepEqual(await api.transactions(...DECEMBER), []);
  const [moved, ...others] = await api.transactions('2026-11-01', '2026-11-30');
  deepEqual([moved.amount, moved.source, moved.id, others.length], [650, 'MANUAL', before.id, 0]);
});

test('削除すると一覧から消えるが、データには印をつけて残る', async () => {
  const api = await newBook();
  const added = await addExpense(api, '2026-12-10', 500, '食費', 'コンビニ');
  await api.remove(added);
  deepEqual(await api.transactions(...DECEMBER), []);
  equal((await errorOf(api.remove(added))).status, 404);
  equal((await errorOf(api.update(added, await expense(api, '2026-12-10', 1)))).status, 404);
  notEqual((await api.backup()).transactions[0].deletedAt, null);
});

test('ないカテゴリや支払い方法、収入と支出が合わないカテゴリは使えない', async () => {
  const api = await newBook();
  const ok = await expense(api, '2026-12-10', 500);
  const fields = async (input) => (await errorOf(api.add(input))).fields;
  deepEqual(await fields({ ...ok, categoryId: 'ない' }), { categoryId: 'カテゴリを選び直してください' });
  deepEqual(await fields({ ...ok, categoryId: '' }), { categoryId: 'カテゴリを選んでください' });
  deepEqual(await fields(await expense(api, '2026-12-10', 500, '給与')), { categoryId: '収入と支出に合ったカテゴリを選んでください' });
  deepEqual(await fields({ ...ok, paymentMethodId: 'ない' }), { paymentMethodId: '支払い方法を選び直してください' });
});

test('0円、小数、文字の金額、ない日付、長すぎる店名、形のちがうものは登録できない', async () => {
  const api = await newBook();
  const ok = await expense(api, '2026-12-10', 500);
  const wrong = [
    { ...ok, amount: 0 }, { ...ok, amount: 12.5 }, { ...ok, amount: '500' }, { ...ok, amount: null },
    { ...ok, amount: 1_000_000_000 }, { ...ok, date: '2026-02-30' }, { ...ok, date: undefined },
    { ...ok, type: 'OTHER' }, { ...ok, shop: 'あ'.repeat(101) }, { ...ok, shop: 1 }, [], 'こわれた文字', null,
  ];
  for (const input of wrong) equal((await errorOf(api.add(input))).status, 400, JSON.stringify(input));
  const { message, fields } = await errorOf(api.add({ ...ok, amount: 0, type: null }));
  equal(message, '入力を確認してください');
  deepEqual(fields, { type: '収入か支出かを選んでください', amount: '金額は1円以上にしてください' });
  equal(await api.countTransactions('0001-01-01', '9999-12-31'), 0);
});

test('カテゴリ、支払い方法、文字で絞れる。全角と半角、大文字と小文字は区別しない', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-01', 500, '食費', 'ＡＢＣマート');
  await addExpense(api, '2026-12-02', 600, '食費', '見本スーパー', '夕飯 abc');
  await addExpense(api, '2026-12-03', 700, '日用品', '見本ドラッグ');
  const search = async (conditions) => (await api.search(...DECEMBER, conditions)).map((t) => t.amount);
  deepEqual(await search({ q: ' Abc ' }), [600, 500]);
  deepEqual(await search({ q: '見本', categoryId: await category(api, '食費'), paymentMethodId: '' }), [600]);
  deepEqual(await search({ type: 'INCOME' }), []);
  deepEqual(await search({ paymentMethodId: await payment(api, '現金') }), []);
  deepEqual(await search({ q: '100%' }), []);
  equal((await errorOf(api.search('2026-12-01', null, {}))).status, 400);
  equal((await errorOf(api.search('2026-12-02', '2026-12-01', {}))).status, 400);
});

test('予算は決めた月から先に使われ、変えても前の月は変わらない。決め直せる', async () => {
  const api = await newBook();
  await api.saveBudget('2026-10', 100000);
  await api.saveBudget('2026-12', 70000);
  await api.saveBudget('2026-12', 80000);
  deepEqual(await Promise.all(['2026-09', '2026-10', '2026-11', '2026-12', '2027-03'].map(api.budget)),
    [null, 100000, 100000, 80000, 80000]);
});

test('その月だけの予算は、次の月に元へ戻る。後から「ずっと」を変えても、先に決めた月は残る', async () => {
  const api = await newBook();
  const plan = async () => (await api.budgetPlan('2026-12', 5)).map((x) => [x.amount, x.kind]);
  await api.saveBudget('2027-01', 100000, true);
  deepEqual(await plan(), [[null, null], [100000, 'once'], [null, null], [null, null], [null, null]]);
  await api.saveBudget('2026-12', 60000);
  await api.saveBudget('2027-03', 80000);
  deepEqual(await plan(), [[60000, 'from'], [100000, 'once'], [60000, null], [80000, 'from'], [80000, null]]);
  await api.saveBudget('2026-12', 70000, true);
  equal(await api.budget('2026-12'), 70000);
  equal(await api.budget('2027-02'), 60000);
  await api.saveBudget('2026-12', 65000);
  deepEqual(await plan(), [[65000, 'from'], [100000, 'once'], [65000, null], [80000, 'from'], [80000, null]], '「ずっと」を選んだら、「その月だけ」はやめる');
  equal((await errorOf(api.saveBudget('2027-01', 0, true))).fields.amount, '金額は1円以上にしてください');
  equal(await api.budget('2027-01'), 100000);
});

test('決めた月の予算をやめると、前の月からの続きに戻る', async () => {
  const api = await newBook();
  await api.saveBudget('2026-12', 60000);
  await api.saveBudget('2027-01', 80000);
  await api.saveBudget('2027-01', 100000, true);
  await api.removeBudget('2027-01');
  equal(await api.budget('2027-01'), 80000);
  await api.removeBudget('2027-01');
  deepEqual([await api.budget('2027-01'), await api.budget('2027-02')], [60000, 60000]);
});

test('予算に、0円、空、ない月は使えない', async () => {
  const api = await newBook();
  equal((await errorOf(api.saveBudget('2026-12', 0))).fields.amount, '金額は1円以上にしてください');
  equal((await errorOf(api.saveBudget('2026-12', null))).status, 400);
  equal((await errorOf(api.saveBudget('2026-13', 80000))).status, 400);
  equal((await errorOf(api.budget('2026-13'))).status, 400);
  equal(await api.budget('2026-12'), null);
});

test('1年分を月ごとに合計し、平均は記録がある月だけで割る', async () => {
  const api = await newBook();
  await addExpense(api, '2025-12-31', 9999, '食費', '前の年');
  await addExpense(api, '2026-01-01', 1000, '食費');
  await addExpense(api, '2026-01-31', 500, '日用品');
  await addExpense(api, '2026-12-31', 2000, '食費');
  await api.remove(await addExpense(api, '2026-12-30', 7777, '食費', '消した分'));
  const summary = await api.yearSummary(2026);
  equal(summary.months.length, 12);
  deepEqual(summary.months[0], { month: '2026-01', income: 0, expense: 1500 });
  deepEqual(summary.months[11], { month: '2026-12', income: 0, expense: 2000 });
  deepEqual(summary.expense, { amount: 1750, months: 2 });
  deepEqual(summary.income, { amount: 0, months: 0 });
});

test('カテゴリ別の合計を多い順に出し、先月だけ使ったカテゴリも出す', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-01', 1000, '食費');
  await addExpense(api, '2026-12-02', 3000, '交際費');
  await addExpense(api, '2026-11-02', 400, '食費');
  await addExpense(api, '2026-11-03', 800, '日用品');
  await addExpense(api, '2026-10-31', 5000, '食費', '先々月');
  deepEqual(await api.monthSummary('2026-12'), {
    expense: 4000, previousExpense: 1200, categories: [
      { categoryId: await category(api, '交際費'), expense: 3000, previousExpense: 0 },
      { categoryId: await category(api, '食費'), expense: 1000, previousExpense: 400 },
      { categoryId: await category(api, '日用品'), expense: 0, previousExpense: 800 },
    ],
  });
});
