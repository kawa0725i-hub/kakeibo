import { deepEqual, equal, notEqual } from 'node:assert/strict';
import { test } from 'node:test';
import { TABLES } from '../server/tables.js';
import { addExpense, category, db, del, get, payment, post, prepare, put, value, values } from './helper.js';

prepare();

test('CSVは古い順。カンマや改行は囲み、計算式になりそうな文字は動かないようにする', async () => {
  await addExpense('2026-12-02', 1200, '食費', '見本,"スーパー"', '1行目\n2行目');
  await addExpense('2026-12-01', 500, '食費', '=1+1');
  await addExpense('2026-11-30', 300, '食費', '前の月');
  const { data } = await get('/api/export/transactions.csv?from=2026-12-01&to=2026-12-31');
  // 受け取るときに、先頭の印（BOM）は取り除かれる
  equal(data, '日付,種別,金額,カテゴリ,店名,支払い方法,メモ\r\n'
    + '2026-12-01,支出,500,"食費","\'=1+1","",""\r\n'
    + '2026-12-02,支出,1200,"食費","見本,""スーパー""","","1行目\n2行目"\r\n');
});

/** 全部の表に、1件以上入れる。 */
async function fillAll() {
  await addExpense('2026-12-01', 500, '食費', '残る分');
  await del(`/api/transactions/2026-12-02/${await addExpense('2026-12-02', 1, '食費', '消した分')}`);
  await put('/api/budgets/2026-12', { amount: 80000 });
  await post('/api/fixed-costs', { name: '家賃', amount: 1, day: 31, categoryId: await category('taro', '住居費') });
  await post('/api/subscriptions', { items: [{ name: '見本動画', plan: '', price: 700, cycle: 'MONTHLY',
    nextDate: '2027-01-05', categoryId: await category('taro', 'サブスク'), paymentMethodId: await payment('taro', 'カード') }] });
  await put('/api/commute', { fare: 440, categoryId: await category('taro', '交通費') });
}

test('バックアップから元に戻すと、保存したときと同じになる。ほかの人の分は変わらない', async () => {
  await fillAll();
  equal((await get('/api/backup/last')).data.savedOn, null);
  const { data: backup } = await get('/api/backup');
  equal((await get('/api/backup/last')).data.savedOn, '2026-12-22');
  for (const [table, rows] of Object.entries(backup.tables)) notEqual(rows.length, 0, table);

  await del(`/api/categories/${await category('taro', '保険')}`);
  await put('/api/budgets/2026-12', { amount: 1 });
  await del('/api/commute');
  await addExpense('2026-12-02', 900, '食費', '後から入れた分');
  const hanako = await values("select id from categories where user_id = 'hanako'");

  equal((await post('/api/backup/restore', backup)).status, 204);
  deepEqual((await get('/api/backup')).data, backup);
  deepEqual((await get('/api/transactions?from=2026-12-01&to=2026-12-31')).data.map((t) => t.shop), ['残る分']);
  deepEqual(await values("select id from categories where user_id = 'hanako'"), hanako);
});

test('明細が1000件より多くても、元に戻せる', async () => {
  await fillAll();
  const { data: backup } = await get('/api/backup');
  const [first] = backup.tables.transactions;
  backup.tables.transactions = Array.from({ length: 2500 }, (_, i) => ({ ...first, id: `id-${i}` }));
  equal((await post('/api/backup/restore', backup)).status, 204);
  equal(await value("select count(*) from transactions where user_id = 'taro'"), 2500);
});

test('おかしなファイルを選んでも、今の記録は変わらない', async () => {
  await fillAll();
  const { data } = await get('/api/backup');
  const backup = JSON.stringify(data);
  const wrong = [
    '{}',
    'null',
    '{"app":"ほかのアプリ","version":1,"tables":{"categories":[]}}',
    '{"app":"kakeibo","version":1,"tables":{"categories":{}}}',
    backup.replace('"version":1', '"version":2'),
    backup.replace('"amount":500', '"amount":"500"'),
    backup.replace('"amount":500', '"amount":-500'),
    backup.replace('"2026-12-01"', '"2026-13-01"'),
    backup.replace('"shop":', '"shop) values (1); --":'),
    backup.replace('"budgets":', '"users":'),
    backup.replace(data.tables.transactions[0].category_id, 'ないカテゴリ'),
    backup.replace('"transactions":[', '"transactions":[null,'),
  ];
  for (const file of wrong) {
    notEqual(file, backup);
    const { status, data: { fields } } = await post('/api/backup/restore', file);
    equal(status, 400, file.slice(0, 80));
    equal(typeof fields.file, 'string');
  }
  equal((await post('/api/backup/restore', 'こわれたファイル')).status, 400);
  deepEqual((await get('/api/backup')).data, data);
});

test('バックアップする項目は、本当の表の項目と同じ', async () => {
  const tables = await values(`select m.name from sqlite_master m join pragma_table_info(m.name) c
    where m.type = 'table' and c.name = 'user_id' and m.name not in ('settings', 'sessions', 'invites')`);
  deepEqual(Object.keys(TABLES).sort(), tables.sort());
  for (const table of tables) {
    const { results } = await db.prepare(`pragma table_info(${table})`).all();
    deepEqual(Object.keys(TABLES[table]).sort(), results.map((c) => c.name).filter((x) => x !== 'user_id').sort(), table);
    for (const column of results.filter((c) => c.name !== 'user_id')) {
      equal(Boolean(TABLES[table][column.name].optional), column.notnull === 0, `${table}.${column.name}`);
      equal(TABLES[table][column.name].type === 'integer', column.type.toLowerCase() === 'integer');
    }
  }
});
