import { deepEqual, equal, match, throws } from 'node:assert/strict';
import { test } from 'node:test';
import { readPaypay } from '../public/book/paypay.js';
import { addExpense, category, DECEMBER, errorOf, newBook, otherPhone, payment, prepare, setToday } from './helper.js';

prepare();

const HEADER = '取引日,出金金額（円）,入金金額（円）,海外出金金額,通貨,変換レート（円）,利用国,取引内容,取引先,取引方法,支払い区分,利用者,取引番号';

/** 作り物のファイル。[日時, 出金, 入金, 取引内容, 取引先, 取引番号] の並び。 */
const file = (...rows) => new TextEncoder().encode(['\uFEFF' + HEADER, ...rows.map(([at, out, income, label, shop, number]) =>
  `${at},${out},${income},-,-,-,-,${label},${shop},"PayPayポイント (10円), PayPay残高 (1,190円)",-,-,${number}`)].join('\r\n') + '\r\n');
const pay = (day, amount, shop, number) => [`2026/12/${day} 12:34:56`, amount, '-', '支払い', shop, number];
const plan = (api, ...rows) => api.paypay.plan(readPaypay(file(...rows)));
const choose = (rows, choice) => rows.map((row) => ({ ...row, choice: row.choice || choice }));
const inDecember = async (api) => (await api.transactions(...DECEMBER)).map((t) => `${t.date} ${t.type === 'INCOME' ? '+' : ''}${t.amount} ${t.shop}`);

test('ファイルを、1件ずつに読む', () => {
  const rows = readPaypay(file(
    ['2026/12/05 12:00:00', '"1,200"', '-', '支払い', '"見本,""商店"""', '00000000000000000001'],
    ['2026/12/04 09:05:00', '-', '"3,000"', 'チャージ', '見本銀行', '00000000000000000002'],
    ['2026/12/03 09:00:00', '-', '-', '支払い', '海外の店', '00000000000000000003'],
    ['2026/12/02 09:00:00', '-', '50', '返金', '-', '00000000000000000001'],
  ));
  deepEqual(rows[0], {
    number: '00000000000000000001', key: '00000000000000000001|支払い|EXPENSE|1200', kind: 'PAY', label: '支払い', type: 'EXPENSE', amount: 1200, date: '2026-12-05', time: '12:00', shop: '見本,"商店"',
  });
  deepEqual(rows.map((r) => [r.kind, r.type, r.amount]), [['PAY', 'EXPENSE', 1200], ['CHARGE', 'INCOME', 3000], ['UNREADABLE', 'INCOME', null], ['OTHER', 'INCOME', 50]]);
  equal(rows[3].shop, '');
});

test('列の順番が変わっても読める。違うファイルは、わかる言葉で断る', () => {
  const text = (value) => new TextEncoder().encode(value);
  equal(readPaypay(text('取引番号,取引先,取引内容,入金金額（円）,出金金額（円）,取引日\nA1,見本,支払い,-,5,2026/12/01 00:00:00'))[0].amount, 5);
  throws(() => readPaypay(text('日付,金額\n2026/12/01,5')), { message: 'PayPayの取引履歴のファイルではないようです' });
  throws(() => readPaypay(text('')), { message: 'PayPayの取引履歴のファイルではないようです' });
  throws(() => readPaypay(file()), { message: 'このファイルには、取引が入っていません' });
  throws(() => readPaypay(file(pay('01', 5, '見本', '1.23E+19'))), (e) => match(e.message, /^Excelなどで/) ?? true);
  throws(() => readPaypay(Uint8Array.of(0x8e, 0xe6, 0x88, 0xf8)), (e) => match(e.message, /^ファイルを読めませんでした/) ?? true);
});

test('支払いは支出にする。チャージは入れず、送ったお金や受け取ったお金、返金は選んでもらう', async () => {
  const api = await newBook();
  const rows = await plan(api,
    pay('20', 1200, '見本商店', '01'),
    ['2026/12/19 10:00:00', '-', '"5,000"', 'チャージ', '見本銀行', '02'],
    ['2026/12/18 10:00:00', '"1,500"', '-', '送った金額', '友達A', '03'],
    ['2026/12/17 10:00:00', '-', '"2,000"', '受け取った金額', '友達B', '04'],
    ['2026/12/16 10:00:00', '-', '300', '返金', '見本商店', '01'],
  );
  deepEqual(rows.map((r) => [r.state, r.choice]), [['new', 'add'], ['off', 'skip'], ['ask', ''], ['ask', ''], ['ask', '']]);
  equal((await errorOf(api.paypay.add(rows))).status, 400);
  deepEqual(await inDecember(api), [], '選び終わるまで、何も入れない');
  deepEqual(await api.paypay.add(choose(rows, 'add')), { added: 4, date: '2026-12-20' });
  deepEqual(await inDecember(api), ['2026-12-20 1200 見本商店', '2026-12-18 1500 友達A', '2026-12-17 +2000 友達B', '2026-12-16 +300 見本商店']);
  const [first] = await api.transactions(...DECEMBER);
  deepEqual([first.source, first.paymentMethodId, first.categoryId, first.time],
    ['PAYPAY_CSV', await payment(api, 'PayPay'), await category(api, 'その他'), '12:34']);
});

test('同じファイルを2回入れても増えない。番号が違えば、同じ日に同じ店と金額でも別にする', async () => {
  const api = await newBook();
  const same = [pay('20', 160, '見本の自動販売機', '01'), pay('20', 160, '見本の自動販売機', '02')];
  await api.paypay.add(await plan(api, ...same, same[0]));
  equal((await inDecember(api)).length, 2);
  const again = await plan(api, ...same, pay('21', 160, '見本の自動販売機', '03'));
  deepEqual(again.map((r) => r.state), ['done', 'done', 'new']);
  deepEqual(await api.paypay.add(again), { added: 1, date: '2026-12-21' });
  equal((await inDecember(api)).length, 3);
});

test('カテゴリは、同じ店の前回と同じにする。初めての店は「その他」', async () => {
  const api = await newBook();
  await addExpense(api, '2026-11-01', 100, '日用品', '見本ﾄﾞﾗｯｸﾞ');
  await addExpense(api, '2026-11-20', 100, '医療費', '見本ドラッグ');
  await addExpense(api, '2026-11-20', 100, '保険', '見本商店');
  await api.categories.remove(await category(api, '保険'));
  const rows = await plan(api, pay('20', 500, '見本ドラッグ', '01'), pay('20', 500, '見本商店', '02'), pay('20', 500, '見本書店', '03'));
  const other = await category(api, 'その他');
  deepEqual(rows.map((r) => [r.categoryId, r.first]), [[await category(api, '医療費'), false], [other, true], [other, true]]);
});

test('もう記録した支払いかもしれないときは聞く。「同じ」にすると増えず、次からは聞かない', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-20', 1280, '食費', 'レシートの店', '牛乳 238円');
  await api.fixedCosts.add({ name: '見本動画', amount: 700, day: 22, categoryId: await category(api, 'サブスク'), paymentMethodId: await payment(api, 'カード') });
  const file1 = [pay('20', 1280, 'みほん本店', '01'), pay('20', 1280, 'みほん本店', '02'), pay('20', 700, '見本動画', '03')];
  const rows = await plan(api, ...file1);
  deepEqual(rows.map((r) => [r.state, r.twin?.shop]), [['ask', 'レシートの店'], ['new', undefined], ['ask', '見本動画']], '1つの明細を、2回は使わない');
  equal((await api.paypay.add(choose(rows, 'same'))).added, 1);
  const all = await api.transactions(...DECEMBER);
  equal(all.length, 3);
  const linked = all.find((t) => t.shop === 'レシートの店');
  deepEqual([linked.memo, linked.source, linked.paymentMethodId], ['牛乳 238円', 'MANUAL', await payment(api, 'PayPay')], '決めていなかった支払い方法だけ入れる');
  equal(all.find((t) => t.shop === '見本動画').paymentMethodId, await payment(api, 'カード'));
  deepEqual((await plan(api, ...file1)).map((r) => r.state), ['done', 'done', 'done']);
  // 後から直しても、つながったまま
  await api.update(linked, { ...linked, amount: 1300, date: '2026-11-30' });
  equal((await plan(api, file1[0]))[0].state, 'done');
});

test('入れないと決めたものと、入れた後に消したものは、次から聞かずに「入れない」にしておく。後から入れることもできる', async () => {
  const api = await newBook();
  const rows = [pay('20', 100, '見本商店', '01'), ['2026/12/18 10:00:00', '"1,500"', '-', '送った金額', '友達A', '02']];
  await api.paypay.add(choose(await plan(api, ...rows), 'skip'));
  await api.remove((await api.transactions(...DECEMBER))[0]);
  const again = await plan(api, ...rows);
  deepEqual(again.map((r) => [r.state, r.choice, r.before]), [['off', 'skip', true], ['off', 'skip', true]]);
  equal((await api.paypay.add(again)).added, 0);
  equal((await api.paypay.add(again.map((r) => ({ ...r, choice: 'add' })))).added, 2);
  deepEqual((await plan(api, ...rows)).map((r) => r.state), ['done', 'done']);
});

test('2台のスマホで同じファイルを入れても、1回分だけになる', async () => {
  const api = await newBook();
  const other = await otherPhone(api);
  const rows = [pay('20', 100, '見本商店', '01'), pay('21', 200, '見本商店', '02')];
  const [mine, theirs] = [await plan(api, ...rows), await plan(other, ...rows)];
  await api.paypay.add(mine);
  equal((await other.paypay.add(theirs)).added, 0);
  equal((await inDecember(other)).length, 2);
});

test('途中でおかしなものがあれば、どれも入れない', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-20', 100, '食費', '見本商店');
  const rows = choose(await plan(api, pay('21', 200, '見本書店', '02'), pay('20', 100, '見本商店', '01')), 'same');
  await api.remove((await api.transactions(...DECEMBER))[0]);
  equal((await errorOf(api.paypay.add(rows))).status, 404);
  deepEqual(await inDecember(api), []);
});

test('バックアップから戻した後も、取り込み済みとわかる。前の版のバックアップも戻せる', async () => {
  const api = await newBook();
  const rows = [pay('20', 100, '見本商店', '01'), ['2026/12/18 10:00:00', '"1,500"', '-', '送った金額', '友達A', '02']];
  await api.paypay.add(choose(await plan(api, ...rows), 'skip'));
  await api.paypay.saveNotice(false);
  await api.guides.see('home');
  const backup = await api.backup();
  await api.restore(backup);
  deepEqual(await api.backup(), backup);
  deepEqual((await plan(api, ...rows)).map((r) => r.state), ['done', 'off']);
  equal(await api.paypay.notice(), false);
  deepEqual(await api.guides.seen(), ['home']);

  const { paypay, ...settings } = backup.settings;
  await api.restore({ ...backup, settings, transactions: [] });
  equal(await api.paypay.notice(), true);
  equal((await api.paypay.add(await plan(api, rows[0]))).added, 1);
});

test('月の最後の日は、PayPayの取り込みを知らせる。止めることもできる', async () => {
  const api = await newBook();
  const night = async (date) => {
    setToday(date);
    const { lines, screen } = await api.push.make();
    return [lines, screen];
  };
  deepEqual(await night('2026-12-30'), [[], 'home']);
  deepEqual(await night('2026-12-31'), [['・今月も終わり。押して、PayPayを取り込もう'], 'paypay']);
  deepEqual((await night('2027-02-28'))[1], 'paypay');
  await api.paypay.saveNotice(false);
  deepEqual(await night('2027-03-31'), [[], 'home']);
});
