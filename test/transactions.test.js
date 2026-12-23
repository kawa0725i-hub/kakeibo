import { deepEqual, equal, notEqual } from 'node:assert/strict';
import { test } from 'node:test';
import { addExpense, category, del, get, loginAs, payment, post, prepare, put, value } from './helper.js';

prepare();

const DECEMBER = '/api/transactions?from=2026-12-01&to=2026-12-31';
const expense = async (date, amount, userId = 'taro', name = '食費') =>
  ({ date, type: 'EXPENSE', amount, categoryId: await category(userId, name), shop: '見本' });

test('登録した明細が、その月の一覧に新しい日付の順で出る', async () => {
  await addExpense('2026-12-01', 500, '食費', 'コンビニ');
  await addExpense('2026-12-31', 1200, '食費', 'スーパー');
  await addExpense('2027-01-01', 300, '食費', '来月の分');
  deepEqual((await get(DECEMBER)).data.map((t) => t.shop), ['スーパー', 'コンビニ']);
  equal((await get('/api/transactions/count?from=2026-12-01&to=2026-12-31')).data.count, 2);
});

test('内容を変えられる。日付を別の月に変えたら、その月に移る', async () => {
  const id = await addExpense('2026-12-10', 500, '食費', 'コンビニ');
  equal((await put(`/api/transactions/2026-12-10/${id}`, await expense('2026-11-30', 650))).status, 200);
  deepEqual((await get(DECEMBER)).data, []);
  const [moved] = (await get('/api/transactions?from=2026-11-01&to=2026-11-30')).data;
  equal(moved.amount, 650);
  equal(moved.source, 'MANUAL');
});

test('削除すると一覧から消えるが、データには印をつけて残る', async () => {
  const id = await addExpense('2026-12-10', 500, '食費', 'コンビニ');
  equal((await del(`/api/transactions/2026-12-10/${id}`)).status, 204);
  deepEqual((await get(DECEMBER)).data, []);
  equal((await del(`/api/transactions/2026-12-10/${id}`)).status, 404);
  notEqual(await value('select deleted_at from transactions where id = ?', id), null);
});

test('ほかの人の明細は、見ることも変えることも消すこともできない', async () => {
  const uri = `/api/transactions/2026-12-10/${await addExpense('2026-12-10', 500, '食費', 'コンビニ')}`;
  loginAs('hanako');
  deepEqual((await get(DECEMBER)).data, []);
  equal((await put(uri, await expense('2026-12-10', 1, 'hanako'))).status, 404);
  equal((await del(uri)).status, 404);
  loginAs('taro');
  equal((await get(DECEMBER)).data[0].amount, 500);
});

test('ほかの人のカテゴリや支払い方法、収入と支出が合わないカテゴリは使えない', async () => {
  const fields = async (input) => {
    const { status, data } = await post('/api/transactions', input);
    equal(status, 400);
    return data.fields;
  };
  deepEqual(await fields(await expense('2026-12-10', 500, 'hanako')), { categoryId: 'カテゴリを選び直してください' });
  deepEqual(await fields(await expense('2026-12-10', 500, 'taro', '給与')),
    { categoryId: '収入と支出に合ったカテゴリを選んでください' });
  deepEqual(await fields({ ...await expense('2026-12-10', 500), paymentMethodId: await payment('hanako', '現金') }),
    { paymentMethodId: '支払い方法を選び直してください' });
});

test('0円、小数、文字の金額、ない日付、長すぎる店名、形のちがうものは登録できない', async () => {
  const ok = await expense('2026-12-10', 500);
  const wrong = [
    { ...ok, amount: 0 }, { ...ok, amount: 12.5 }, { ...ok, amount: '500' }, { ...ok, amount: null },
    { ...ok, amount: 1_000_000_000 }, { ...ok, date: '2026-02-30' }, { ...ok, date: undefined },
    { ...ok, type: 'OTHER' }, { ...ok, shop: 'あ'.repeat(101) }, { ...ok, shop: 1 }, [], 'こわれた文字', null,
  ];
  for (const input of wrong) equal((await post('/api/transactions', input)).status, 400, JSON.stringify(input));
  deepEqual((await post('/api/transactions', { ...ok, amount: 0, type: null })).data, {
    message: '入力を確認してください',
    fields: { type: '収入か支出かを選んでください', amount: '金額は1円以上にしてください' },
  });
  equal(await value('select count(*) from transactions'), 0);
});

test('カテゴリ、支払い方法、文字で絞れる。全角と半角、大文字と小文字は区別しない', async () => {
  await addExpense('2026-12-01', 500, '食費', 'ＡＢＣマート');
  await addExpense('2026-12-02', 600, '食費', '見本スーパー', '夕飯 abc');
  await addExpense('2026-12-03', 700, '日用品', '見本ドラッグ');
  const search = async (query) => (await get(`${DECEMBER}&${query}`)).data.map((t) => t.amount);
  deepEqual(await search('q=Abc'), [600, 500]);
  deepEqual(await search(`q=${encodeURIComponent('見本')}&categoryId=${await category('taro', '食費')}`), [600]);
  deepEqual(await search('type=INCOME'), []);
  deepEqual(await search(`paymentMethodId=${await payment('taro', '現金')}`), []);
  deepEqual(await search('q=100%25'), []);
  equal((await get('/api/transactions?from=2026-12-01')).status, 400);
  equal((await get('/api/transactions?from=2026-12-02&to=2026-12-01')).status, 400);
});

test('予算は決めた月から先に使われ、変えても前の月は変わらない。決め直せて、ほかの人には見えない', async () => {
  const budget = async (month) => (await get(`/api/budgets/${month}`)).data.amount;
  await put('/api/budgets/2026-10', { amount: 100000 });
  await put('/api/budgets/2026-12', { amount: 70000 });
  await put('/api/budgets/2026-12', { amount: 80000 });
  deepEqual(await Promise.all(['2026-09', '2026-10', '2026-11', '2026-12', '2027-03'].map(budget)),
    [null, 100000, 100000, 80000, 80000]);
  loginAs('hanako');
  equal(await budget('2026-12'), null);
});

test('予算に、0円、空、ない月は使えない', async () => {
  equal((await put('/api/budgets/2026-12', { amount: 0 })).data.fields.amount, '金額は1円以上にしてください');
  equal((await put('/api/budgets/2026-12', { amount: null })).status, 400);
  equal((await put('/api/budgets/2026-13', { amount: 80000 })).status, 400);
  equal((await get('/api/budgets/2026-13')).status, 400);
  equal(await value('select count(*) from budgets'), 0);
});

test('1年分を月ごとに合計し、平均は記録がある月だけで割る', async () => {
  await addExpense('2025-12-31', 9999, '食費', '前の年');
  await addExpense('2026-01-01', 1000, '食費', '');
  await addExpense('2026-01-31', 500, '日用品', '');
  await addExpense('2026-12-31', 2000, '食費', '');
  await del(`/api/transactions/2026-12-30/${await addExpense('2026-12-30', 7777, '食費', '消した分')}`);
  const { data } = await get('/api/summaries/years/2026');
  equal(data.months.length, 12);
  deepEqual(data.months[0], { month: '2026-01', income: 0, expense: 1500 });
  deepEqual(data.months[11], { month: '2026-12', income: 0, expense: 2000 });
  deepEqual(data.expense, { amount: 1750, months: 2 });
  deepEqual(data.income, { amount: 0, months: 0 });
});

test('カテゴリ別の合計を多い順に出し、先月だけ使ったカテゴリも出す', async () => {
  await addExpense('2026-12-01', 1000, '食費', '');
  await addExpense('2026-12-02', 3000, '交際費', '');
  await addExpense('2026-11-02', 400, '食費', '');
  await addExpense('2026-11-03', 800, '日用品', '');
  await addExpense('2026-10-31', 5000, '食費', '先々月');
  deepEqual((await get('/api/summaries/months/2026-12')).data, {
    expense: 4000, previousExpense: 1200, categories: [
      { categoryId: await category('taro', '交際費'), expense: 3000, previousExpense: 0 },
      { categoryId: await category('taro', '食費'), expense: 1000, previousExpense: 400 },
      { categoryId: await category('taro', '日用品'), expense: 0, previousExpense: 800 },
    ],
  });
});
