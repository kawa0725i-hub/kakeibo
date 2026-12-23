import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { firstSettings } from '../public/book/first-data.js';
import { makeNotice } from '../public/book/notice.js';
import { addExpense, category, newBook, otherPhone, prepare, recorded, setToday } from './helper.js';

prepare();

/** その日の夜に合図が届いて、スマホが出す通知。 */
async function night(api, date) {
  setToday(date);
  await api.open();
  const { title, lines } = await api.push.make();
  return [title, ...lines];
}

test('毎晩、今月の支出と予算の残りを知らせる。予算を決めていなければ、支出だけ', async () => {
  const api = await newBook();
  deepEqual(await night(api, '2026-12-22'), ['今月の支出 0円']);
  await addExpense(api, '2026-12-01', 1200, '食費');
  await addExpense(api, '2026-11-30', 999, '食費');
  await api.add({ date: '2026-12-01', type: 'INCOME', amount: 5000, categoryId: await category(api, '給与'), shop: '', memo: '' });
  deepEqual(await night(api, '2026-12-22'), ['今月の支出 1,200円']);
  await api.saveBudget('2026-12', 10000);
  deepEqual(await night(api, '2026-12-22'), ['今月の支出 1,200円', '予算の残り 8,800円']);
});

test('80%と100%は、月に1回だけ知らせる。その晩は、2台目のスマホにも同じ文が出る', async () => {
  const api = await newBook();
  await api.saveBudget('2026-12', 10000);
  await addExpense(api, '2026-12-20', 7999, '食費');
  deepEqual(await night(api, '2026-12-20'), ['今月の支出 7,999円', '予算の残り 2,001円']);
  await addExpense(api, '2026-12-21', 1, '食費');
  const worry = ['今月の支出 8,000円', '残り予算 2,000円です。予算の80%をこえました'];
  deepEqual(await night(api, '2026-12-21'), worry);
  deepEqual(await night(await otherPhone(api), '2026-12-21'), worry);
  deepEqual(await night(api, '2026-12-22'), ['今月の支出 8,000円', '予算の残り 2,000円']);
  await addExpense(api, '2026-12-23', 2000, '食費');
  deepEqual(await night(api, '2026-12-23'), ['今月の支出 10,000円', '予算に達しました（残り 0円）']);
  deepEqual(await night(api, '2026-12-24'), ['今月の支出 10,000円', '予算の残り 0円']);
  await addExpense(api, '2026-12-24', 500, '食費');
  deepEqual(await night(api, '2026-12-25'), ['今月の支出 10,500円', '予算を500円オーバー']);
  // 次の月は、また知らせる。一気に100%をこえたら、後から80%は知らせない
  await addExpense(api, '2027-01-05', 12000, '食費', '大きい買い物');
  deepEqual(await night(api, '2027-01-05'), ['今月の支出 12,000円', '予算に達しました（2,000円オーバー）']);
  await api.remove((await api.transactions('2027-01-01', '2027-01-31'))[0]);
  await addExpense(api, '2027-01-06', 9000, '食費');
  deepEqual(await night(api, '2027-01-06'), ['今月の支出 9,000円', '予算の残り 1,000円']);
});

test('明日が更新日のサブスクと、今日記録した固定費やサブスクを知らせる', async () => {
  const api = await newBook();
  const categoryId = await category(api, '住居費');
  await api.fixedCosts.add({ name: '家賃', amount: 50000, day: 24, categoryId });
  await api.subscriptions.add({ items: [
    { name: '見本動画', plan: '', price: 1490, cycle: 'MONTHLY', nextDate: '2026-12-25', categoryId },
    { name: '先の分', plan: '', price: 1, cycle: 'MONTHLY', nextDate: '2026-12-26', categoryId },
  ] });
  deepEqual(await night(api, '2026-12-24'),
    ['今月の支出 50,000円', '・明日 見本動画更新 1,490円', '・今日 家賃 50,000円を記録しました']);
  deepEqual(await recorded(api), ['2026-12-24 家賃'], '開いていなくても、記録まで済む');
  deepEqual(await night(api, '2026-12-25'),
    ['今月の支出 51,490円', '・明日 先の分更新 1円', '・今日 見本動画 1,490円を記録しました']);
});

test('毎月1日は、先月のまとめも送る。ふえたカテゴリは、ふえた額が大きい順に3つ', async () => {
  const api = await newBook();
  const spent = { 食費: [1000, 5000], 交通費: [500, 600], 日用品: [100, 900], 医療費: [0, 300], 交際費: [3000, 0] };
  for (const [name, [november, december]] of Object.entries(spent)) {
    if (november) await addExpense(api, '2026-11-10', november, name);
    if (december) await addExpense(api, '2026-12-10', december, name);
  }
  deepEqual(await night(api, '2027-01-01'), [
    '今月の支出 0円', '・先月の支出 6,800円（その前の月より2,200円多い）', '・ふえたもの：食費 +4,000円、日用品 +800円、医療費 +300円',
  ]);
  deepEqual(await night(api, '2027-01-02'), ['今月の支出 0円']);
  deepEqual(await night(api, '2027-02-01'), ['今月の支出 0円']);
});

test('1日のまとめは、比べる月がなければ金額だけにする。へったときは「少ない」と出す', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-10', 3000, '食費');
  deepEqual(await night(api, '2027-01-01'), ['今月の支出 0円', '・先月の支出 3,000円']);
  await addExpense(api, '2027-01-10', 1000, '食費');
  deepEqual(await night(api, '2027-02-01'), ['今月の支出 0円', '・先月の支出 1,000円（その前の月より2,000円少ない）']);
});

test('見本を見るだけでは、知らせたことにしない。バックアップから戻しても、同じ知らせを2回出さない', async () => {
  const api = await newBook();
  await api.saveBudget('2026-12', 1000);
  await addExpense(api, '2026-12-22', 900, '食費');
  const line = '残り予算 100円です。予算の80%をこえました';
  equal((await api.push.sample()).lines[0], line);
  await api.restore(await api.backup());
  equal((await night(api, '2026-12-22'))[1], line);
  await api.restore(await api.backup());
  equal((await night(api, '2026-12-23'))[1], '予算の残り 100円');
});

test('通知ができる前から使っている人の設定でも動く', () => {
  const { announced, ...settings } = firstSettings();
  settings.budgets['2026-12'] = 100;
  const row = { id: 'x', date: '2026-12-22', type: 'EXPENSE', amount: 100, categoryId: settings.categories[0].id, shop: '', memo: '', deletedAt: null };
  const book = { settings, months: () => ['2026-12'], month: (month) => (month === '2026-12' ? [row] : []) };
  equal(makeNotice(book).lines[0], '予算に達しました（残り 0円）');
  deepEqual(settings.announced, { worry: '2026-12-22', month: '2026-12', over: '2026-12-22' });
});
