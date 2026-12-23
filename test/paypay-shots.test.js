import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { readPaypay } from '../public/book/paypay.js';
import { rowsFromShots } from '../public/book/paypay-shots.js';
import { cutShot, pieceOf } from '../public/receipt/shot.js';
import { addExpense, category, DECEMBER, newBook, prepare } from './helper.js';

prepare();

const TODAY = '2026-12-22';
const sure = (text) => ({ text, trust: 95 });

/** 画面から読んだ文字1件。at は「20日12時34分」の形。 */
const seen = (title, at, amount, { branch = '', color = 'black', trust = 95, ...others } = {}) => ({
  color, title: { text: title, trust }, branch: sure(branch), date: [`2026年12月${at}`, `2026年12月${at}`], amount: [amount, amount], ...others,
});
const green = { color: 'green' };
const rowsOf = (...shots) => rowsFromShots(shots, TODAY).rows;
const brief = (rows) => rows.map((r) => [r.kind, r.type, r.amount, `${r.date} ${r.time}`, r.shop]);

test('画面の文字を、取引にする。店名はCSVと同じ「店 - 支店」の形にする', () => {
  deepEqual(brief(rowsOf([
    seen('見本マート', '20日21時05分', '1,280円', { branch: '桜台 店' }),
    seen('Mihon  One', '20日9時05分', '660円'),
    seen('PayPay ポイント', '20日9時05分', '3pt', green),
    seen('はなこさんから受け取る', '19日8時00分', '4円', green),
    seen('さんに送る', '18日8時00分', '500円'),
    seen('花*子さんに送る', '17日8時00分', '500円', { trust: 60 }),
    seen('見本銀行からのチャージ', '16日0時41分', '1,000円', green),
    seen('見本マート', '15日8時00分', '989', { color: 'gray' }),
    seen('見本マート', '14日8時00分', '300円', green),
    seen('見本銀行への出金', '13日8時00分', '2,000円'),
  ])), [
    ['PAY', 'EXPENSE', 1280, '2026-12-20 21:05', '見本マート - 桜台店'],
    ['PAY', 'EXPENSE', 660, '2026-12-20 09:05', 'Mihon One'],
    ['RECEIVED', 'INCOME', 4, '2026-12-19 08:00', 'はなこ'],
    ['SENT', 'EXPENSE', 500, '2026-12-18 08:00', ''],
    ['SENT', 'EXPENSE', 500, '2026-12-17 08:00', ''],
    ['CHARGE', 'INCOME', 1000, '2026-12-16 00:41', '見本銀行からのチャージ'],
    ['FAILED', 'EXPENSE', null, '2026-12-15 08:00', '見本マート'],
    ['OTHER', 'INCOME', 300, '2026-12-14 08:00', '見本マート'],
    ['OTHER', 'EXPENSE', 2000, '2026-12-13 08:00', '見本銀行への出金'],
  ]);
});

test('2回読んで違ったものと、順番に合わない日時には、印をつける。読めないものは入れない', () => {
  const rows = rowsOf([
    seen('見本A', '20日10時00分', '', { amount: ['11536円', '1,536円'] }),
    seen('見本B', '', '100円', { date: ['2026年12月19日10時00分', '2026年12月19日10時0分'] }),
    seen('見本C', '18日10時00分', '100円'),
    seen('見本D', '21日10時00分', '100円'),
    seen('見本E', '17日10時00分', '100円'),
    seen('見本F', '35日10時00分', '100円'),
    seen('見本G', '', '100円', { date: ['2027年12月1日10時00分', '2027年12月1日10時00分'] }),
    seen('見本H', '16日10時00分', '百円'),
    seen('見本I', '1', '100円', { last: true }),
  ]);
  deepEqual(Object.fromEntries(rows.map((r) => [r.shop.at(-1), r.kind === 'PAY' ? r.unsure : r.kind])),
    { A: true, B: true, C: false, D: true, E: false, F: 'UNREADABLE', G: 'UNREADABLE', H: 'UNREADABLE' });
});

test('重なって写っているものは1つにする。1つの画面に2つあれば、2つある', () => {
  const twice = seen('見本の自動販売機', '19日10時50分', '140円');
  const [a, b, c] = [seen('見本A', '20日10時00分', '100円'), seen('見本B', '18日10時00分', '100円'), seen('見本C', '17日10時00分', '100円')];
  const { rows, gaps } = rowsFromShots([[{ cut: true }, twice, b, c], [a, twice, twice, { cut: true }]], TODAY);
  deepEqual(rows.map((r) => r.shop), ['見本A', '見本の自動販売機', '見本の自動販売機', '見本B', '見本C']);
  equal(new Set(rows.map((r) => r.key)).size, 5);
  deepEqual(gaps, []);
});

test('画面のあいだがつながっていなければ、知らせる', () => {
  const at = (day) => seen('見本', `${day}日10時00分`, '100円');
  const { gaps } = rowsFromShots([[at(12), at(11)], [at(20), at(19), at(18)], [at(18), at(17)], [at(19)]], TODAY);
  deepEqual(gaps, [[{ date: '2026-12-17', time: '10:00' }, { date: '2026-12-12', time: '10:00' }]]);
});

test('読みにくかった店名は、はっきり読めた同じ店にそろえる。数字が違う店や、はっきり読めた店はそのまま', async () => {
  const at = (day, title, branch, trust = 95) => seen(title, `${day}日10時00分`, '100円', { branch, trust });
  const rows = rowsOf([
    at(20, '見本マート', '桜坂駅前店'), at(19, '見本マート', '桜板駅前店', 60), at(18, '見本マート', '桜川駅前店'),
    at(17, '見本マート', '北1条店'), at(16, '見本マート', '北2条店', 60), at(15, '見本ドラッ7', '', 60),
  ]);
  deepEqual(rows.map((r) => [r.shop, r.blurry]), [
    ['見本マート - 桜坂駅前店', false], ['見本マート - 桜坂駅前店', false], ['見本マート - 桜川駅前店', false],
    ['見本マート - 北1条店', false], ['見本マート - 北2条店', true], ['見本ドラッ7', true],
  ]);
  const api = await newBook();
  await addExpense(api, '2026-11-01', 100, '医療費', '見本ドラッグ店');
  const [plan] = await api.paypay.plan(rowsOf([at(15, '見本ドラッ夕店', '', 60)]));
  deepEqual([plan.shop, plan.blurry, plan.categoryId, plan.first], ['見本ドラッグ店', false, await category(api, '医療費'), false]);
});

const HEADER = '取引日,出金金額（円）,入金金額（円）,取引内容,取引先,取引番号\r\n';
const csvOf = (...rows) => readPaypay(new TextEncoder().encode(HEADER + rows.map((row) => row.join(',')).join('\r\n')));
const vending = (number, second = '10') => [`2026/12/19 10:50:${second}`, 140, '-', '支払い', '見本の自動販売機', number];
const shotOf = (count) => rowsOf(Array.from({ length: count }, () => seen('見本の自動販売機', '19日10時50分', '140円')));
const states = async (api, rows) => (await api.paypay.plan(rows)).map((r) => r.state);
const put = async (api, rows, choice = 'add') => api.paypay.add((await api.paypay.plan(rows)).map((r) => ({ ...r, choice: r.choice || choice })));
const count = async (api) => (await api.transactions(...DECEMBER)).length;

test('スクショを2回入れても、後からCSVを入れても、増えない', async () => {
  const api = await newBook();
  equal((await put(api, shotOf(1))).added, 1);
  equal((await api.transactions(...DECEMBER))[0].source, 'PAYPAY_SHOT');
  deepEqual(await states(api, shotOf(2)), ['done', 'new']);
  deepEqual(await states(api, csvOf(vending('01'), vending('02', '40'))), ['done', 'new']);
  equal((await put(api, csvOf(vending('01'), vending('02', '40')))).added, 1);
  for (const rows of [shotOf(2), csvOf(vending('01'), vending('02', '40')), csvOf(vending('02', '40'), vending('01'))]) {
    deepEqual(await states(api, rows), ['done', 'done']);
    equal((await put(api, rows)).added, 0);
  }
  equal(await count(api), 2);
  deepEqual(await states(api, shotOf(3)), ['done', 'done', 'new']);
});

test('CSVを入れた後のスクショも増えない。金額や日付を直した後でも、つながったまま', async () => {
  const api = await newBook();
  await put(api, csvOf(vending('01')));
  const [t] = await api.transactions(...DECEMBER);
  await api.update(t, { ...t, amount: 130, date: '2026-12-01' });
  deepEqual(await states(api, shotOf(1)), ['done']);
  const [again] = await api.transactions(...DECEMBER);
  await api.remove(again);
  deepEqual((await api.paypay.plan(shotOf(1))).map((r) => [r.state, r.before]), [['off', true]], '入れた後に消したもの');
});

test('CSVで入れないと決めたものは、スクショでも聞かない。逆も同じ。後から入れることもできる', async () => {
  const api = await newBook();
  const csv = csvOf(['2026/12/18 08:00:30', '-', 500, '受け取った金額', '友達A', '09']);
  const shot = rowsOf([seen('さんから受け取る', '18日8時00分', '500円', green)]);
  await put(api, csv, 'skip');
  deepEqual((await api.paypay.plan(shot)).map((r) => [r.state, r.before]), [['off', true]]);
  await api.paypay.add((await api.paypay.plan(shot)).map((r) => ({ ...r, choice: 'add' })));
  deepEqual([await states(api, csv), await count(api)], [['done'], 1]);

  const other = await newBook('hanako');
  await put(other, shot, 'skip');
  deepEqual(await states(other, csv), ['off']);
});

test('前の版で入れたものとも、二重にならない', async () => {
  const api = await newBook();
  await put(api, csvOf(vending('01')));
  const backup = await api.backup();
  backup.transactions[0].paypay = '01|支払い|EXPENSE|140'; // 前の版の印には、日時がない
  backup.settings.paypay.skipped = ['02|支払い|EXPENSE|140'];
  await api.restore(backup);
  deepEqual(await states(api, csvOf(vending('01'), vending('02', '40'))), ['done', 'off']);
  deepEqual(await states(api, shotOf(1)), ['done']);
});

test('怪しいものは、選ぶまで入れない。チャージと失敗は、選んでも入れない', async () => {
  const api = await newBook();
  const rows = await api.paypay.plan(rowsOf([
    seen('見本A', '20日10時00分', '', { amount: ['100円', '160円'] }),
    seen('見本銀行からのチャージ', '19日10時00分', '1,000円', green),
    seen('見本B', '18日10時00分', '100円', { color: 'gray' }),
  ]));
  deepEqual(rows.map((r) => [r.state, r.choice]), [['ask', ''], ['off', 'skip'], ['off', 'skip']]);
  equal((await api.paypay.add(rows.map((r) => ({ ...r, choice: 'add' })))).added, 1);
});

// 絵の切り分け。文字の代わりに、四角を置く
const [WIDTH, WHITE, GRAY] = [400, [255, 255, 255], [247, 247, 247]];
const [BLACK, TEXT, GREEN, RED, OFF] = [[30, 30, 30], [100, 100, 100], [34, 193, 115], [250, 0, 50], [150, 150, 150]];

function draw(height, ...boxes) {
  const data = new Uint8ClampedArray(WIDTH * height * 4).fill(255);
  for (const [color, left, top, width, tall] of boxes) {
    for (let y = top; y < top + tall; y++) for (let x = left; x < left + width; x++) data.set(color, (y * WIDTH + x) * 4);
  }
  return { width: WIDTH, height, data };
}
/** 取引1件。文字は、細い四角を並べたもの。 */
const letters = (color, left, top, count, tall = 14) => Array.from({ length: count }, (_, i) => [color, left + i * 8, top, 3, tall]);
const card = (top, { branch, color = BLACK } = {}) => [
  ...letters(BLACK, 78, top + 20, 12), ...letters(color, 350, top + 20, 4),
  ...(branch ? letters(TEXT, 78, top + 46, 8, 12) : []),
  ...letters(TEXT, 78, top + (branch ? 70 : 46), 20, 12),
  [RED, 78, top + (branch ? 92 : 68), 14, 14], ...letters(TEXT, 98, top + (branch ? 92 : 68), 5, 12),
  [GREEN, 78, top + (branch ? 116 : 92), 60, 20],
];
const band = (top) => [GRAY, 0, top, WIDTH, 8];

test('画面を、灰色の帯で1件ずつに切り分ける', () => {
  const [head, first, second, tail] = cutShot(draw(600,
    ...letters(BLACK, 180, 20, 6), [[221, 221, 221], 0, 60, WIDTH, 1], [GRAY, 0, 100, WIDTH, 40],
    ...card(140, { branch: true }), band(290), ...card(298, { color: GREEN }), band(430), ...card(500).slice(0, 16)));
  deepEqual([head, tail], [{ cut: true }, { cut: true }]);
  deepEqual([first.color, first.title, first.branch.length, first.date.top, first.last], ['black', [{ left: 78, top: 160, right: 169, bottom: 174 }], 1, 210, false]);
  deepEqual([second.color, second.branch.length, second.date.top, second.amount], ['green', 0, 344, { left: 350, top: 318, right: 377, bottom: 332 }]);
});

test('失敗した取引は、金額の灰色で見分ける。色のついた絵文字は、読む前に消す', () => {
  const image = draw(200, ...card(0, { color: OFF }), [[250, 200, 40], 78, 20, 14, 14]);
  const [entry] = cutShot(image);
  equal(entry.color, 'gray');
  const inked = ({ data }) => data.filter((v) => v < 100).length;
  const [plain, whole] = [pieceOf(image, entry.title[0], { plain: true }), pieceOf(image, entry.title[0])];
  equal(inked(plain) < inked(whole), true);
  equal(plain.data.slice(0, 13).every((v) => v === 255), true);
});
