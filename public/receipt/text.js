// 読み取った文字から、店名、日付、合計、支払い方法、品目を抜き出す。
// 文字のまちがいは必ずあるので、いくつかの手がかりが合うかを見て、あやしいものは doubts に入れる
import { isDate } from '../book/dates.js';

const TOTAL = /[合含后舎][計訂]|会計|請求(金?額|書?合計)|領収金?額|買上[げ]?(金額|額|計)|支払い?(金額|額|総額)|総額|^計$/;
const NOT_TOTAL = /小計|[小少]計|対象|ポイント|預|点数|税額|値引|割引|釣|つり|残高|税抜|税別|前回|前月|先月/;
const ASKED = /請求(金?額|書?合計)|領収金?額|支払い?(金額|額|総額)/; // ポイントや割引を引いた後の、本当に払う金額
const PAID = /クレジット|カード支払|カード払|電子マネー|交通系|ペイ支払|pay(支払|払|残高)|現計/i;
const DEPOSIT = /預|^現金/;
const CHANGE = /[釣鈎]|つり|お的/;
const SUBTOTAL = /[小少]計/;
const TAX = /外税|^消費税|税等|^税$/;
const INSIDE = /内税|内消費税|\(内|内訳|対象/; // 合計にもう入っている税
const ITEMS = /^(商品|品名|品目|内容|摘要|項目|明細)/; // 品目の表の見出し
const NUMBERS = /(\s{2,}[¥@]?\d[\d,.]*\s?[円個点本枚%]?\s?[*※]?)+$/; // 行の終わりの、単価や個数や金額の列
const NOT_ITEM = /ポイント|電話|tel|登録番号|レジ|責|担当|no\.|領収|数量|単価|会員|点数|伝票|店$|注文|届け|テーブル|値引|割引|番号|負担|氏名|様$/i;
const NOT_SHOP = /領収|請求書|氏名|様$|診療日|受付|レシート|いらっしゃい|ありがとう|明細|tel|電話|登録番号|http|www|^\W*〒|注文|番号|発行|宛名|住所|支払|届け先|決済|ページ|御中|但し|として|[都道府県].*[市区町村]|\d{2,}[-ー]\d{2,}/i;
const SHOP_LIKE = /クリニック|病院|医院|薬局|会社|店$/;
// ネットの店の領収書は、店の名前がどこにあるか決まっていない。サイトの名前、「販売元」などの項目、会社の名前の順に探す
const SITES = [
  [/amazon\.co\.jp/i, 'Amazon'], [/楽天市場|rakuten\.co\.jp/i, '楽天市場'], [/yahoo!?ショッピング|shopping\.yahoo/i, 'Yahoo!ショッピング'], [/メルカリ|mercari/i, 'メルカリ'],
];
const SHOP_NAME = /^(販売(店|元|者|業者)?|ご?(店舗|ショップ|加盟店|利用店|出店者)名?|発行(者|元)):?$/;
const COMPANY = /(株式|有限|合同)会社|\([株有]\)/;
const NOT_SELLER = /様|御中|カード|銀行|運輸|急便|郵便/;
const FORMAL = /領収|請求|明細|納品|注文/;
const isFormal = (rows) => rows.slice(0, 8).some((row) => FORMAL.test(row.plain));
const NOT_PAID_DAY = /予定|届|期限|期間|有効|まで|迄|生年/;
const PAID_DAY = /(注文|購入|利用|決済|取引|支払い?|乗車|来店|会計)日/;
const PRINTED_DAY = /(発行|印刷|出力|作成|発送|出荷)日/;
const SERVICES = [
  [/paypay|ペイペイ/i, 'PayPay'], [/suica|スイカ/i, 'Suica'], [/pasmo|パスモ/i, 'PASMO'], [/quicpay/i, 'QUICPay'], [/nanaco/i, 'nanaco'],
  [/waon/i, 'WAON'], [/楽天ペイ/, '楽天ペイ'], [/d払い/i, 'd払い'], [/aupay/i, 'au PAY'], [/楽天edy|edy/i, '楽天Edy'],
];
const MEMO = 500;
const BIGGEST = 1_000_000; // 「合計」が見つからないとき、これより大きい数字は電話番号などと考える

/** 「販売元」のような、店名の項目の名前か。 */
export const isShopLabel = (text) => SHOP_NAME.test(tight(text));
export const canBeShop = (text) => letters(text) >= 2 && !isShopLabel(text) && !NOT_SHOP.test(tight(text));

/** 読み直したほうがよい、日付と合計の行。 */
export const looksLikeDate = (text) => /20\d\d|\d月|\d日|\d[/.\-]\d{1,2}[/.\-]\d/.test(tight(text)) && !/tel|電話|番号|\d-\d{4}/i.test(tight(text));
export const looksLikeTotal = (text) => TOTAL.test(tight(text)) && !NOT_TOTAL.test(tight(text));

/**
 * lines と numbers は ocr.js の返り。PDFの文字のデータのように、文字のまちがいがないものは exact を true にする。返りは { amount, date, shop, payment, items, doubts }。
 * payment は { name } か { kind }。わからなかったものは null。doubts は、合っているかあやしいものの名前。
 */
export function parseReceipt({ lines, numbers, exact = false }, today) {
  const rows = lines.map((line) => {
    const text = clean(line.text);
    const middle = (line.top + line.bottom) / 2;
    const same = numbers.filter((n) => n.top < middle && n.bottom > middle);
    const texts = [text, ...same.map((n) => clean(n.text)), ...(looksLikeTotal(text) ? line.again ?? [] : []).map(clean)];
    return { ...line, plain: tight(text), spaced: text, amounts: texts.map(lastAmount).filter(Boolean) };
  }).filter((row) => row.plain);

  const date = findDate(rows, today, exact);
  const items = itemsIn(rows, date.index);
  const total = findTotal(rows, items, exact);
  const shop = (exact && findSeller(rows)) || findShop(rows, exact);
  const doubts = Object.entries({ amount: total, date, shop }).filter(([, x]) => x.value !== null && !x.sure).map(([name]) => name);
  return { amount: total.value, date: date.value, shop: shop.value, payment: findPayment(rows), items: memoOf(items), doubts };
}

/** 全角と半角をそろえ、「2, 340」のような数字の中のすきまをなくす。 */
export const clean = (text) => text.normalize('NFKC').replace(/[\\¥￥]/g, '¥').replace(/\s*([,.])\s*(?=\d)/g, '$1').trim();

const tight = (text) => clean(text).replace(/\s/g, '');

/** 行の最後の金額。「1,48」や「,990」のように区切りの形がおかしいものと、「900mm」のように単位がついたものは読まない。 */
function lastAmount(text) {
  const found = text.match(/[,.]*-?\d[\d,.]*(?![\d,.]*\s?[a-z%点個枚名割時分年月日])/gi)?.map((x) => x.replace(/[,.]+$/, '')) ?? [];
  const good = found.filter((x) => /^(\d{1,7}|\d{1,3}([,.]{1,2}\d{3})+)$/.test(x)).map((x) => Number(x.replace(/[,.]/g, '')));
  return good.at(-1) || null;
}

/** 合計。「合計」の行、払った金額の行、品目や小計と税の足し算、預かりとお釣りの引き算が、同じになるものを選ぶ。 */
function findTotal(rows, items, exact) {
  const votes = new Map(); // 金額 → { points, clues }
  const vote = (amount, points, clue) => {
    if (!(amount > 0)) return;
    const now = votes.get(amount) ?? { points: 0, clues: new Set() };
    now.points += points;
    now.clues.add(clue);
    votes.set(amount, now);
  };
  const of = (test, not) => rows.filter((row) => test.test(row.plain) && !not?.test(row.plain));

  for (const row of of(TOTAL, NOT_TOTAL)) {
    // 金額だけが次の行にあることもある
    const next = rows[rows.indexOf(row) + 1];
    const { amounts } = row.amounts.length || !next || /[ぁ-んァ-ヶ一-龠]/.test(next.plain) ? row : next;
    amounts.forEach((amount, i) => vote(amount, exact ? 9 : 3, `合計${i}`));
  }
  for (const row of of(ASKED, NOT_TOTAL)) for (const amount of new Set(row.amounts)) vote(amount, 2, '払った');
  if (exact) for (const row of of(/^(ご?利用)?金額/)) for (const amount of row.amounts) vote(amount, 3, '金額');
  for (const row of of(PAID, /ポイント/)) for (const amount of new Set(row.amounts)) vote(amount, 2, '払った');
  for (const row of of(/対象/, /ポイント/)) for (const amount of new Set(row.amounts)) vote(amount, 1, '対象');
  for (const paid of of(DEPOSIT)) {
    for (const change of of(CHANGE)) {
      for (const a of new Set(paid.amounts)) for (const b of new Set(change.amounts)) vote(a - b, 2, '引き算');
    }
  }
  const taxes = of(TAX, INSIDE).map((row) => [...new Set(row.amounts)]).filter((x) => x.length);
  for (const row of of(SUBTOTAL)) {
    for (const start of new Set(row.amounts)) for (const sum of sums(start, taxes)) vote(sum, 2, '足し算');
  }

  const start = items.reduce((sum, x) => sum + x.amount, 0);
  if (items.length > 1) for (const sum of [start, ...sums(start, taxes)]) vote(sum, 1, '品目');

  const strength = ([, { points, clues }]) => points + clues.size;
  const [first, second] = [...votes].sort((a, b) => strength(b) - strength(a));
  if (first) return { value: first[0], sure: (exact || first[1].clues.size > 1) && strength(first) >= (second ? strength(second) : 0) + 2 };
  const biggest = Math.max(0, ...rows.filter((row) => /[¥円]/.test(row.plain)).flatMap((row) => row.amounts).filter((x) => x <= BIGGEST));
  return { value: biggest || null, sure: false };
}

/** start に、税をそれぞれ1つずつ足した合計の全部の組み合わせ。 */
const sums = (start, taxes) => taxes.slice(0, 3).reduce((all, tax) => all.flatMap((sum) => tax.map((x) => sum + x)), [start]);

const DATES = [ // [形, 読んだ数字を西暦にする方法]
  [/(20\d\d) ?[年/.\-] ?(\d{1,2}) ?[月/.\-] ?(\d{1,2})/g, (y) => y],
  [/(?:[令信]和|\bR) ?(\d{1,2}) ?[年/.\-] ?(\d{1,2}) ?[月/.\-] ?(\d{1,2})/g, (y) => 2018 + y],
  [/(?<![\d\-])(\d\d) ?[年/.\-] ?(\d{1,2}) ?[月/.\-] ?(\d{1,2})(?![\d\-])/g, (y) => 2000 + y],
  [/()(\d{1,2}) ?月 ?(\d{1,2}) ?日/g, () => null],
];

/** 日付。1つの行を何回か読んでいるので、多いもの、曜日が合うもの、年が近いものを選ぶ。 */
function findDate(rows, today, exact) {
  // 「注文日」などは先に、「発行日」は最後に見る
  const order = ({ plain }) => (PAID_DAY.test(plain) ? 0 : PRINTED_DAY.test(plain) ? 2 : 1);
  const sorted = [...rows.entries()].filter(([, row]) => !NOT_PAID_DAY.test(row.plain)).sort(([, a], [, b]) => order(a) - order(b));
  const only = new Set(sorted.map(([, row]) => readDate(row.text, today)?.value).filter(Boolean)).size === 1;
  for (const [index, row] of sorted) {
    const votes = new Map();
    for (const found of [row.text, ...(row.again ?? [])].map((text) => readDate(text, today)).filter(Boolean)) {
      votes.set(found.value, (votes.get(found.value) ?? 0) + found.points);
    }
    const [first, second] = [...votes].sort(([, a], [, b]) => b - a);
    if (first) return { value: first[0], index, sure: exact ? first[1] >= 2 && (only || order(row) === 0) : first[1] >= 4 && first[1] > (second?.[1] ?? 0) + 1 };
  }
  return { value: null, index: -1 };
}

function readDate(line, today) {
  // 数字の間の O や l は、0 や 1 の読みまちがい
  const text = clean(line).replace(/(?<=[\d年月/.\-])[oO](?=[\d年月日/.\-])/g, '0').replace(/(?<=[\d年月/.\-])[lI|](?=[\d年月日/.\-])/g, '1');
  for (const [pattern, toYear] of DATES) {
    const all = [...text.matchAll(pattern)];
    const dates = all.map((found, i) => toDate(found, toYear, text.slice(found.index, all[i + 1]?.index), today)).filter(Boolean);
    if (dates.length) return dates.reduce((a, b) => (b.points > a.points ? b : a));
  }
  return null;
}

/** text は、その日付から、次の日付の前まで。 */
function toDate(found, toYear, text, today) {
  const thisYear = Number(today.slice(0, 4));
  const day = found.slice(2, 4).map((x) => x.padStart(2, '0')).join('-');
  const read = toYear(Number(found[1]));
  let value = `${read ?? thisYear}-${day}`;
  let points = 2;
  if (value > today || read < thisYear - 1) {
    // 年か日を読みまちがえている。一番近い過去の日にしておく
    value = `${thisYear}-${day}` > today ? `${thisYear - 1}-${day}` : `${thisYear}-${day}`;
    points = 0.5;
  }
  if (!isDate(value)) return null;
  const weekday = text.match(/[(（] ?([日月火水木金土])/)?.[1];
  if (weekday) points += weekday === '日月火水木金土'[new Date(`${value}T00:00:00Z`).getUTCDay()] ? 3 : -1.8;
  return { value, points: Math.max(points, 0.1) };
}

/** 領収書や請求書を出した店。決まった形の書類でなければ null。 */
function findSeller(rows) {
  const site = SITES.find(([test]) => rows.some((row) => test.test(row.plain)));
  if (site) return { value: site[1], sure: true };
  for (const row of rows) {
    const [name, ...value] = row.spaced.split(/\s*:\s*|\s{2,}/);
    if (isShopLabel(name) && canBeShop(value.join(' '))) return { value: nameOf(value.join(' ')), sure: true };
  }
  if (!isFormal(rows)) return null;
  const cells = rows.flatMap((row) => row.spaced.split(/\s{2,}/));
  const company = cells.find((cell) => COMPANY.test(cell) && !NOT_SELLER.test(cell));
  return company ? { value: nameOf(company.replace(/^.*:/, '')), sure: true } : null;
}

/** 店名。日付より上の行のうち、一番大きい字のもの。 */
function findShop(rows, exact) {
  const end = rows.findIndex((row, i) => i > 0 && (looksLikeDate(row.text) || row.amounts.length > 1));
  const top = rows.slice(0, Math.min(6, end < 1 ? 6 : end)).filter((row) => !NOT_SHOP.test(row.plain) && letters(row.plain) >= 2);
  // 病院の領収書のように、下に名前があるもの
  if (!top.length) top.push(...rows.filter((row) => SHOP_LIKE.test(row.plain) && !NOT_SHOP.test(row.plain) && !looksLikeDate(row.text)).slice(0, 1));
  if (!top.length) return { value: null };
  const best = top.reduce((a, b) => (b.bottom - b.top > (a.bottom - a.top) * 1.1 ? b : a));
  return { value: nameOf(best.spaced), sure: best.trust >= 80 && !(exact && isFormal(rows)) };
}
const nameOf = (text) => text.replace(/^[^\p{L}\d(]+|[^\p{L}\d)）]+$/gu, '').replace(/(?<=[^\x00-\x7f]) (?=[^\x00-\x7f])/g, '').replace(/\s+/g, ' ').slice(0, 100);
const letters = (text) => (text.match(/\p{L}/gu) ?? []).length;

function findPayment(rows) {
  const all = rows.map((row) => row.plain).filter((text) => !/ポイント|会員/.test(text) || /支払/.test(text));
  const has = (test) => all.some((text) => test.test(text));
  const service = SERVICES.find(([test]) => has(test));
  if (service) return { name: service[1] };
  if (has(/クレジット|クレシット|カード(支払|払|会社)|visa|mastercard|jcb|amex/i)) return { kind: 'CARD' };
  if (has(/現金|^現計/) || (has(/預/) && has(CHANGE))) return { kind: 'CASH' };
  return null;
}

/** 品目 { name, amount }。表の見出しか日付の行から、小計や合計の行までの、金額がついた行。 */
function itemsIn(rows, dateIndex) {
  const header = rows.findIndex((row) => ITEMS.test(row.plain) && !row.amounts.length);
  const start = header < 0 ? dateIndex + 1 : rows.findIndex((row, i) => i > header && row.amounts.length); // 見出しの「合計」などは飛ばす
  if (start < 0) return [];
  const length = rows.slice(start).findIndex((row) => SUBTOTAL.test(row.plain) || looksLikeTotal(row.text) || TAX.test(row.plain));
  if (length < 1) return [];
  return rows.slice(start, start + length).map((row) => ({
    row, amount: row.amounts.at(-1),
    name: (NUMBERS.test(row.spaced) ? row.spaced.replace(NUMBERS, '') : row.spaced.replace(/[¥*@※]?\s*-?\d[\d,.]*\s*[円※*]?\s*$/, ''))
      .replace(/(\s*[※*]|\s+[yvゞ])+\s*$/i, '').replace(/^[^\p{L}\d]+|[^\p{L}\d)）]+$/gu, '').replace(/\s+/g, ' '),
  })).filter(({ row, amount, name }) => amount && amount <= BIGGEST && letters(name.replace(/[xy×]/gi, '')) >= 2 && !NOT_ITEM.test(row.plain));
}

/** メモに入れる文。長すぎる分は入れない。 */
function memoOf(items) {
  const lines = items.map(({ name, amount }) => `${name} ${amount.toLocaleString('ja-JP')}円`);
  while (lines.join('\n').length > MEMO) lines.pop();
  return lines.join('\n');
}
