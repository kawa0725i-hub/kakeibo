import { deepEqual, equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { findPaper, readable } from '../public/receipt/paper.js';
import { parseReceipt } from '../public/receipt/text.js';
import { addExpense, category, newBook, payment, prepare } from './helper.js';

prepare();
const TODAY = '2026-12-22';

/** 読み取った行。中身は全部作り物。[文字, 右側を数字だけとして読んだもの, 読み直したもの] */
const read = (...rows) => parseReceipt({
  lines: rows.map(([text, , again], i) => ({ text, top: i * 50, bottom: i * 50 + (i ? 40 : 60), trust: 90, again })),
  numbers: rows.flatMap(([, number], i) => (number ? [{ text: number, top: i * 50, bottom: i * 50 + 40, trust: 0 }] : [])),
}, TODAY);

test('スーパーのレシートから、店名、日付、合計、支払い方法、品目を抜き出す', () => {
  deepEqual(read(
    ['みほんマート'], ['さくら台店'], ['TEL 03-0000-0000'], ['登録番号 T0000000000000'],
    ['2026年12月20日(日)     18:45', '18.45'], ['牛乳 1L *      \\238', '238'], ['鶏もも肉 *     \\1, 698', '1,698'], ['洗剤つめかえ ※ y780', '780'],
    ['小計         \\2, 716', '2,716'], ['外税8%      \\154', '154'], ['外税10%      \\78', '78'],
    ['合計        半2, 948', '2,948', ['2,948', '2,948']], ['現金        \\3, 000', '3,000'], ['お釣り        \\52', '52'],
  ), {
    amount: 2948, date: '2026-12-20', shop: 'みほんマート', payment: { kind: 'CASH' },
    items: '牛乳 1L 238円\n鶏もも肉 1,698円\n洗剤つめかえ 780円', doubts: [],
  });
});

test('「¥5」を漢字と読みまちがえても、ほかの行と合う金額を選ぶ', () => {
  const { amount, doubts, payment: how } = read(
    ['見本衣料'], ['2026-11-28 16:31'], ['セーター   \\3,990', '3,990'], ['ソックス   \\2,000', '2,000'],
    ['合計     客, 990', '', ['5,000', ',990']], ['(10%対象    鐘, 990)', '5,990'], ['クレジットカード   補, 990', '5,990'],
  );
  deepEqual([amount, doubts.includes('amount'), how], [5990, false, { kind: 'CARD' }]);
});

test('手がかりが足りない金額は、あやしいと伝える。何もなければ、読めなかったことにする', () => {
  const alone = read(['みほん屋'], ['合計 480']);
  deepEqual([alone.amount, alone.doubts], [480, ['amount']]);
  deepEqual(read(['みほん屋'], ['お弁当 ¥650'], ['お茶 ¥120']).doubts, ['amount']);
  deepEqual(read(['。'], ['|| :']), { amount: null, date: null, shop: null, payment: null, items: '', doubts: [] });
  deepEqual(read(), { amount: null, date: null, shop: null, payment: null, items: '', doubts: [] });
});

test('小計、対象額、点数、ポイント、預かりを、合計とまちがえない', () => {
  equal(read(['みほん薬局'], ['小計 2,888', '2,888'], ['合計点数 473点'], ['ポイント対象額 2,980', '2,980'], ['合計 3,278', '3,278'],
    ['お預り合計 5,000', '5,000'], ['お釣り 1,722', '1,722'], ['今回ポイント 29P']).amount, 3278);
});

test('いろいろな日付の形を読む', () => {
  const dateOf = (...texts) => read(['みほん屋'], [texts[0], '', texts.slice(1)]).date;
  for (const text of ['2026年12月 5日', '2026/12/05 19:03 No.4821', "'26.12.05  14:20", '令和 8年12月 5日', 'R8.12.5', '12月5日 10:02', '2O26-12-O5']) {
    equal(dateOf(text), '2026-12-05', text);
  }
  equal(dateOf('お届け予定日 2026年12月10日'), null);
  equal(dateOf('2026年13月45日'), null);
  equal(dateOf('電話 03-0000-0000'), null);
});

test('日付は、読み直したものと曜日で確かめる。まだ来ていない日にはしない', () => {
  const read3 = (...texts) => {
    const { date, doubts } = read(['みほん屋'], [texts[0], '', texts.slice(1)]);
    return [date, doubts.includes('date')];
  };
  deepEqual(read3('2026年12月16日(日) 18:45', '2026年12月2日(日)', '2026年12月20日(日)'), ['2026-12-20', false], '12月20日が日曜日');
  deepEqual(read3('2026年12月16日(日) 18:45'), ['2026-12-16', true]);
  deepEqual(read3('2026/12/15', '2026/12/15', '2026/12/16'), ['2026-12-15', false]);
  deepEqual(read3('2026年12月26日'), ['2025-12-26', true]);
  deepEqual(read3('2076年12月15日'), ['2026-12-15', true]);
});

test('上に「領収書」などがあっても店名を選ぶ。病院は、下にある名前を使う', () => {
  equal(read(['領収証'], ['喫茶 みほん'], ['026-000-0000'], ['2026/12/13'], ['合計 1,650']).shop, '喫茶みほん');
  equal(read(['診療費請求書兼領収書'], ['氏名 見本 太郎 様'], ['診療日 2026年12月8日'], ['請求金額 1,420円'], ['みほん内科クリニック']).shop, 'みほん内科クリニック');
});

test('支払い方法を見分ける', () => {
  const how = (text) => read(['みほん屋'], ['合計 500'], [text]).payment;
  deepEqual(how('PayPay支払 500'), { name: 'PayPay' });
  deepEqual(how('Suica支払 500'), { name: 'Suica' });
  deepEqual(how('VISA ****0000'), { kind: 'CARD' });
  deepEqual(how('現金 1,000'), { kind: 'CASH' });
  equal(how('ポイントカード会員 0000'), null);
});

test('前と同じ店なら、店名の読みまちがいを直し、カテゴリを前回と同じにする', async () => {
  const api = await newBook();
  await addExpense(api, '2026-11-01', 100, '日用品', 'ひゃくえん屋');
  await addExpense(api, '2026-12-01', 100, '食費', 'ひゃくえん屋');
  const [food, cash, paypay, card] = [await category(api, '食費'), await payment(api, '現金'), await payment(api, 'PayPay'), await payment(api, 'カード')];
  deepEqual(await api.receipts.hint({ shop: 'ひびゃくえん屋', payment: { kind: 'CASH' } }), { shop: 'ひゃくえん屋', categoryId: food, paymentMethodId: cash, known: true });
  deepEqual(await api.receipts.hint({ shop: '見本書店', payment: { name: 'paypay' } }), { shop: '見本書店', categoryId: null, paymentMethodId: paypay, known: false });
  deepEqual(await api.receipts.hint({ shop: null, payment: null }), { shop: null, categoryId: null, paymentMethodId: null, known: false });
  equal((await api.receipts.hint({ shop: null, payment: { name: 'Suica' } })).paymentMethodId, null);
  await api.payments.remove(card);
  equal((await api.receipts.hint({ shop: null, payment: { kind: 'CARD' } })).paymentMethodId, null);
});

test('同じ支払いかもしれない明細を探す。固定費は前後3日まで', async () => {
  const api = await newBook();
  await addExpense(api, '2026-12-20', 1280, '食費', 'スーパー');
  await api.fixedCosts.add({ name: '電気', amount: 6000, day: 22, categoryId: await category(api, '水道・光熱費') });
  const twins = async (amount, date) => (await api.receipts.twins({ amount, date })).map((t) => t.shop);
  deepEqual(await twins(1280, '2026-12-20'), ['スーパー']);
  deepEqual(await twins(1280, '2026-12-21'), []);
  deepEqual(await twins(1281, '2026-12-20'), []);
  deepEqual(await twins(6000, '2026-12-19'), ['電気']);
  deepEqual(await twins(6000, '2026-12-18'), []);
});

test('レシートから登録したことが残り、バックアップからも戻せる', async () => {
  const api = await newBook();
  await api.receipts.add({ date: '2026-12-20', type: 'EXPENSE', amount: 500, categoryId: await category(api, '食費'), shop: '見本', memo: '牛乳 500円' });
  await api.restore(await api.backup());
  deepEqual((await api.transactions('2026-12-01', '2026-12-31')).map((t) => [t.source, t.memo]), [['RECEIPT', '牛乳 500円']]);
});

/** 暗い机の上に、少しかたむいた白い紙がある写真。文字の代わりに黒い線を引く。 */
function photo({ desk = 90, paper = 230, corners = [[120, 60], [470, 90], [440, 740], [90, 710]], width = 600, height = 800 } = {}) {
  const inside = (x, y) => corners.every(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % 4];
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
  });
  const data = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const shadow = 1 - (x / width) * 0.4;
      const ink = y % 40 < 5 && x > 180 && x < 380;
      data[y * width + x] = (inside(x, y) ? (ink ? 60 : paper) : desk) * shadow;
    }
  }
  return { width, height, data };
}

test('写真の中から紙を探し、影を消して、まっすぐに切り出す', () => {
  const corners = [[120, 60], [470, 90], [440, 740], [90, 710]];
  const found = findPaper(photo({ corners }));
  corners.forEach(([x, y], i) => ok(Math.hypot(found[i][0] - x, found[i][1] - y) < 14, `すみ${i}: ${found[i]}`));
  const { width, height, data } = readable(photo({ corners }));
  ok(Math.abs(height / width - 650 / 351) < 0.12);
  const at = (x, y) => data[Math.round(y * height) * width + Math.round(x * width)];
  for (const x of [0.1, 0.9]) for (const y of [0.1, 0.5, 0.9]) ok(at(x, y) > 235, `紙は白い ${x} ${y}`);
  ok(data.filter((v) => v < 80).length > data.length * 0.04, '文字は黒い');
});

test('画面の写しは切り出さない。暗い画面は、白い紙に黒い字と同じ形にする', () => {
  const screen = (back, ink) => ({ width: 400, height: 800, data: Uint8ClampedArray.from({ length: 320000 }, (_, i) => (Math.floor(i / 400) % 40 < 4 && i % 400 < 300 ? ink : back)) });
  equal(findPaper(screen(255, 30)), null);
  for (const image of [screen(255, 30), screen(17, 235)]) {
    const { data } = readable(image);
    ok(data.filter((v) => v > 235).length > data.length * 0.8);
  }
});
