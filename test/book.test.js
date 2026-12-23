// 暗号と、2台で使うときの動き
import { deepEqual, equal, notEqual, ok, rejects } from 'node:assert/strict';
import { test } from 'node:test';
import { newSecret } from '../public/book/code.js';
import { keyFrom, lock, unlock } from '../public/book/key.js';
import {
  addExpense, category, DECEMBER, db, errorOf, get, loginAs, newBook, newPhone, otherPhone, prepare, put, recorded, value, values,
} from './helper.js';

prepare();

test('初めて開くと、カテゴリやサービスが用意される。合言葉をメモするまでは new になる', async () => {
  const phone = newPhone('taro');
  equal(await phone.open(), 'locked', '鍵がなければ、ログインし直す');
  phone.kept.set('key', await keyFrom(newSecret()));
  equal(await phone.open(), 'new');
  equal(await phone.open(), 'new');
  await phone.phraseKept();
  equal(await phone.open(), 'ready');
  equal((await phone.categories.list()).length, 20);
  equal((await phone.services.list()).length, 9);
});

test('サーバーには、読めない文字だけが届く', async () => {
  const phone = await newBook();
  await addExpense(phone, '2026-12-01', 98765, '食費', '見本スーパー', '夕飯');
  loginAs('taro');
  const saved = JSON.stringify([(await get('/api/book?after=0')).data, await values('select data from boxes')]);
  const words = ['見本スーパー', '98765', '食費', 'EXPENSE'];
  for (const word of words) ok(!saved.includes(word), word);
  for (const data of await values('select data from boxes')) {
    const bytes = Buffer.from(data, 'base64');
    for (const word of words) ok(!bytes.includes(word), word);
  }
  deepEqual((await values('select name from boxes')).sort(), ['2026-12', 'settings']);
});

test('同じ中身でも毎回ちがう暗号になる。ちがう鍵、ちがう箱、書きかえた文字は開けられない', async () => {
  const key = await keyFrom('AAAA-BBBB');
  const data = await lock(key, '2026-12', ['見本']);
  notEqual(data, await lock(key, '2026-12', ['見本']));
  deepEqual(await unlock(await keyFrom('AAAA-BBBB'), '2026-12', data), ['見本']);
  await rejects(unlock(await keyFrom('AAAA-BBBC'), '2026-12', data));
  await rejects(unlock(key, '2026-11', data));
  await rejects(unlock(key, '2026-12', (data[20] === 'A' ? 'B' : 'A') + data.slice(1)));
});

test('2台で続けて直しても、どちらの分も残る', async () => {
  const phone = await newBook();
  const other = await otherPhone(phone);
  await Promise.all([
    ...['a', 'b', 'c'].map((shop) => addExpense(phone, '2026-12-01', 1, '食費', shop)),
    ...['x', 'y', 'z'].map((shop) => addExpense(other, '2026-12-01', 1, '食費', shop)),
    other.saveBudget('2026-12', 80000),
  ]);
  for (const each of [phone, other]) {
    equal(await each.open(), 'ready');
    deepEqual((await recorded(each)).map((x) => x.at(-1)), ['a', 'b', 'c', 'x', 'y', 'z']);
    equal(await each.budget('2026-12'), 80000);
  }
});

test('新しくなった箱だけを受け取る', async () => {
  const phone = await newBook();
  await addExpense(phone, '2026-11-01', 1, '食費');
  await addExpense(phone, '2026-12-01', 1, '食費');
  loginAs('taro');
  const { data } = await get('/api/book?after=3');
  deepEqual([data.rev, data.boxes.map((b) => b.name)], [4, ['2026-12']]);
});

test('ほかの人の記録は届かない。ちがう鍵の機械では、読めないし上書きもしない', async () => {
  const taro = await newBook();
  await addExpense(taro, '2026-12-01', 500, '食費', '太郎の分');
  deepEqual(await (await newBook('hanako')).transactions(...DECEMBER), []);
  const wrong = newPhone('taro');
  wrong.kept.set('key', await keyFrom(newSecret()));
  equal(await wrong.open(), 'locked');
  equal(await taro.open(), 'ready');
  deepEqual(await recorded(taro), ['2026-12-01 太郎の分']);
});

test('2台で同時に始めても、1つの家計簿になる', async () => {
  const [first, second] = [newPhone('taro'), newPhone('taro')];
  const key = await keyFrom(newSecret());
  for (const phone of [first, second]) phone.kept.set('key', key);
  deepEqual(await Promise.all([first.open(), second.open()]), ['new', 'new']);
  await first.open();
  deepEqual(await first.categories.list(), await second.categories.list());
});

test('ログアウトすると、この機械から鍵が消える', async () => {
  const phone = await newBook();
  await phone.logout();
  equal(phone.kept.size, 0);
});

test('保存に失敗したら、画面の中身も変わらない', async () => {
  const phone = await newBook();
  await db.prepare("create trigger broken before update on books begin select raise(abort, 'テスト用の失敗'); end").run();
  const error = console.error;
  console.error = () => {};
  equal((await errorOf(addExpense(phone, '2026-12-01', 500, '食費', '見本'))).status, 500);
  console.error = error;
  await db.prepare('drop trigger broken').run();
  deepEqual(await recorded(phone), []);
  await addExpense(phone, '2026-12-01', 500, '食費', '見本');
  equal(await phone.open(), 'ready');
  deepEqual(await recorded(phone), ['2026-12-01 見本']);
});

test('形のちがうものは、サーバーが受け取らない', async () => {
  const phone = await newBook();
  loginAs('taro');
  const id = await value('select id from books');
  const good = { id, after: 2, boxes: [{ name: '2026-12', data: 'AAAA' }] };
  const wrong = [
    null, [], 'こわれた文字', { ...good, id: 'x' }, { ...good, id: 1 }, { ...good, after: -1 }, { ...good, after: '1' },
    { ...good, boxes: {} }, { ...good, boxes: [null] }, { ...good, boxes: [{ name: 'x', data: 'AAAA' }] },
    { ...good, boxes: [{ name: '2026-12', data: '見本' }] }, { ...good, boxes: [{ name: '2026-12', data: 1 }] },
  ];
  for (const input of wrong) equal((await put('/api/book', input)).status, 400, JSON.stringify(input));
  equal((await put('/api/book', { ...good, boxes: [{ name: '2026-12', data: 'A'.repeat(1_600_000) }] })).status, 413);
  equal((await put('/api/book', { ...good, id: '0'.repeat(32) })).status, 409);
  equal((await put('/api/book', { ...good, after: 0 })).status, 409);
  equal((await get('/api/book')).status, 200);
  equal((await get('/api/book?after=x')).status, 400);
  equal(await phone.open(), 'ready');
  equal((await phone.categories.list()).length, 20);
  equal(await category(phone, 'ない'), undefined);
});
