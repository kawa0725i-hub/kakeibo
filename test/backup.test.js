import { deepEqual, equal, notEqual } from 'node:assert/strict';
import { test } from 'node:test';
import { addExpense, category, DECEMBER, errorOf, newBook, otherPhone, payment, prepare, recorded } from './helper.js';

prepare();

test('CSVは古い順。カンマや改行は囲み、計算式になりそうな文字は動かないようにする', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-02', 1200, '食費', '見本,"スーパー"', '1行目\n2行目');
  await addExpense(api, '2026-12-01', 500, '食費', '=1+1');
  await addExpense(api, '2026-11-30', 300, '食費', '前の月');
  const csv = Buffer.from(await (await api.csv(...DECEMBER)).arrayBuffer()).toString();
  equal(csv, '\uFEFF日付,種別,金額,カテゴリ,店名,支払い方法,メモ\r\n'
    + '2026-12-01,支出,500,"食費","\'=1+1","",""\r\n'
    + '2026-12-02,支出,1200,"食費","見本,""スーパー""","","1行目\n2行目"\r\n');
});

/** 全部の種類を、1件以上入れる。 */
async function fillAll() {
  const api = await newBook();
  await addExpense(api, '2026-12-01', 500, '食費', '残る分');
  await api.remove(await addExpense(api, '2026-12-02', 1, '食費', '消した分'));
  await addExpense(api, '2026-11-02', 700, '食費', '前の月');
  await api.saveBudget('2026-12', 80000);
  await api.saveBudget('2027-01', 120000, true);
  await api.fixedCosts.add({ name: '家賃', amount: 1, day: 31, categoryId: await category(api, '住居費') });
  await api.subscriptions.add({ items: [{ name: '見本動画', plan: '', price: 700, cycle: 'MONTHLY',
    nextDate: '2027-01-05', categoryId: await category(api, 'サブスク'), paymentMethodId: await payment(api, 'カード') }] });
  await api.commute.save({ fare: 440, categoryId: await category(api, '交通費') });
  return api;
}

test('バックアップから元に戻すと、保存したときと同じになる。新しく始めた家計簿にも戻せる', async () => {
  const api = await fillAll();
  equal(await api.lastBackup(), null);
  const backup = await api.backup();
  equal(await api.lastBackup(), '2026-12-22');
  for (const [name, value] of Object.entries(backup.settings)) notEqual(Object.keys(value).length, 0, name);

  await api.categories.remove(await category(api, '保険'));
  await api.saveBudget('2026-12', 1);
  await api.removeBudget('2027-01');
  await api.commute.remove();
  await addExpense(api, '2026-10-02', 900, '食費', '後から入れた分');
  await api.restore(backup);
  deepEqual(await api.backup(), backup);
  deepEqual(await recorded(await otherPhone(api)), ['2026-11-02 前の月', '2026-12-01 残る分']);

  const fresh = await newBook('hanako');
  await fresh.restore(backup);
  deepEqual(await fresh.backup(), backup);
  equal(await fresh.open(), 'ready');
});

test('10年分の明細があっても、元に戻せて、受け取れる', async () => {
  const api = await fillAll();
  const backup = await api.backup();
  const [first] = backup.transactions;
  backup.transactions = Array.from({ length: 12000 }, (_, i) => ({
    ...first, id: crypto.randomUUID(), date: `${2017 + Math.floor(i / 1200)}-${String(Math.floor(i / 100) % 12 + 1).padStart(2, '0')}-10`,
  }));
  await api.restore(backup);
  equal(await (await otherPhone(api)).countTransactions('0001-01-01', '9999-12-31'), 12000);
});

test('おかしなファイルを選んでも、今の記録は変わらない', async () => {
  const api = await fillAll();
  await api.backup();
  const data = await api.backup();
  const backup = JSON.stringify(data);
  const wrong = [
    '{}',
    'null',
    '{"app":"ほかのアプリ","version":2}',
    '{"app":"kakeibo","version":2}',
    '{"app":"kakeibo","version":2,"settings":null,"transactions":[]}',
    backup.replace('"version":2', '"version":3'),
    backup.replace('"version":2', '"version":1'),
    backup.replace('"amount":500', '"amount":"500"'),
    backup.replace('"amount":500', '"amount":-500'),
    backup.replace('"2026-12-01"', '"2026-13-01"'),
    backup.replace('"2026-12":80000', '"2026-13":80000'),
    backup.replace('"2026-12":80000', '"2026-12":0'),
    backup.replace('"categories":', '"category":'),
    backup.replace(`"categoryId":"${data.transactions[0].categoryId}"`, '"categoryId":"ない"'),
    backup.replace(data.settings.categories[1].id, data.settings.categories[0].id),
    backup.replace('"transactions":[', '"transactions":[null,'),
    backup.replace('"createdAt":', '"created":'),
    backup.replace('"hidden":false', '"hidden":0'),
  ];
  for (const file of wrong) {
    notEqual(file, backup);
    const { status, fields } = await errorOf(api.restore(JSON.parse(file)));
    equal(status, 400, file.slice(0, 80));
    equal(typeof fields.file, 'string', file.slice(0, 80));
  }
  deepEqual(await api.backup(), data);
});
