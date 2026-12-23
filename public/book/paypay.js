// PayPayの取引履歴を、明細に入れる。取引は、CSV（このファイルの readPaypay）か、画面の写し（paypay-shots.js）から受け取る。
// 取引番号があるのはCSVだけなので、写しから入れたものは、日時と金額で見分ける
import { isDate, monthOf } from './dates.js';
import { AppError, invalid, notFound } from './errors.js';
import { findTwins, isMisread, simple } from './receipts.js';
import { byDate, checkChoices, insertTransaction, transactionRules } from './transactions.js';
import { validate } from './validate.js';

const COLUMNS = {
  at: '取引日', out: '出金金額（円）', in: '入金金額（円）', label: '取引内容', shop: '取引先', number: '取引番号',
};
const KINDS = { 支払い: 'PAY', チャージ: 'CHARGE', 送った金額: 'SENT', 受け取った金額: 'RECEIVED' };
const SHOP_MAX = 100;
const NEVER = ['CHARGE', 'FAILED', 'UNREADABLE']; // 入れることを選べないもの

/**
 * ファイルの中身を、1件ずつにする。
 * kind は PAY、CHARGE、SENT、RECEIVED、OTHER（返金など）、UNREADABLE（日付や金額を読めない）。写しには FAILED（失敗）もある。
 * label は、PayPayに出ている言葉。
 */
export function readPaypay(bytes) {
  const [names, ...lines] = cellsOf(decode(bytes));
  const place = Object.fromEntries(Object.entries(COLUMNS).map(([key, name]) => [key, names.indexOf(name)]));
  if (Object.values(place).includes(-1)) throw new AppError(0, 'PayPayの取引履歴のファイルではないようです');
  const rows = lines.filter((line) => line.length > 1).map((line) => rowOf(Object.fromEntries(
    Object.entries(place).map(([key, i]) => [key, (line[i] ?? '').trim()]))));
  if (!rows.length) throw new AppError(0, 'このファイルには、取引が入っていません');
  // Excel は、長い番号を 1.23E+19 のように変えてしまう。番号が変わると、同じものを2回入れてしまう
  if (!rows.every((row) => /^\w+$/.test(row.number))) {
    throw new AppError(0, 'Excelなどで保存し直したファイルは使えません。PayPayから保存したままのファイルを選んでください');
  }
  return rows;
}

function rowOf({ at, out, in: income, label, shop, number }) {
  const [, year, month, day, time] = at.match(/^(\d{4})\/(\d\d)\/(\d\d) (\d\d:\d\d)/) ?? [];
  const date = `${year}-${month}-${day}`;
  const type = moneyOf(out) ? 'EXPENSE' : 'INCOME';
  const amount = moneyOf(out) ?? moneyOf(income);
  const readable = amount && isDate(date);
  return {
    // 返金は、元の支払いと番号が同じことがあるので、番号だけでは見分けない
    number, key: [number, label, type, amount].join('|'), kind: readable ? KINDS[label] ?? 'OTHER' : 'UNREADABLE',
    label, type, amount, date: readable ? date : null, time: time ?? null, shop: shop === '-' ? '' : shop.slice(0, SHOP_MAX),
  };
}

const moneyOf = (text) => (/^[\d,]+$/.test(text) && Number(text.replaceAll(',', ''))) || null;

function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new AppError(0, 'ファイルを読めませんでした。PayPayから保存したままのファイルを選んでください');
  }
}

/** CSVを、行ごとの並びにする。" で囲んだ中には、カンマや改行が入る。 */
function cellsOf(text) {
  const rows = [['']];
  for (const [, quoted, plain, mark] of text.matchAll(/"((?:[^"]|"")*)"|([^",\r\n]+)|(,|\r?\n)/g)) {
    if (mark === ',') rows.at(-1).push('');
    else if (mark) rows.push(['']);
    else rows.at(-1).push(rows.at(-1).pop() + (plain ?? quoted.replaceAll('""', '"')));
  }
  return rows;
}

const everything = (book) => book.months().flatMap((month) => book.month(month)).sort(byDate);

/**
 * 明細と、入れないと決めた取引に残しておく印。取引番号、取引内容、種別、金額と、@ の後ろに日時。
 * 写しから入れたものは、取引番号が空。前の版で入れたものには、日時がない。
 */
const markOf = ({ number = '', label, type, amount, date, time }) => `${[number, label, type, amount].join('|')}@${date} ${time}`;

/** 印を読む。日時がないものは、明細の日時を使う。 */
function readMark(mark, t) {
  const [key, at = t?.time && `${t.date} ${t.time}`] = mark.split('@');
  const [number, , type, amount] = key.split('|');
  return { mark, key, number, moment: at ? [at, type, amount].join('|') : null };
}
const marksOf = (list) => list.filter((t) => t.paypay).map((t) => readMark(t.paypay, t));

/** 印と同じ取引か。両方に番号があれば、番号で見分ける。片方にしかなければ、日時と金額で見分ける。 */
function isSame(mark, row) {
  if (mark.number && row.number) return mark.key === row.key;
  return Boolean(row.date && row.time) && mark.moment === [`${row.date} ${row.time}`, row.type, row.amount].join('|');
}

/** marks の中に row と同じ取引があるか調べる関数を返す。同じ時刻に同じ金額の取引が2つあることもあるので、1つの印は1回しか使わない。 */
function finder(marks) {
  const left = [...marks];
  const keys = new Set(marks.filter((mark) => mark.number).map((mark) => mark.key));
  return (row) => {
    if (row.number && keys.has(row.key)) return true;
    const i = left.findIndex((mark) => isSame(mark, row));
    if (i >= 0) left.splice(i, 1);
    return i >= 0;
  };
}

const paypayOf = ({ settings }) => (settings.paypay ??= { notice: true, skipped: [] }); // 前から使っている人の設定には、ない

/**
 * 1件ずつ、どうするかの案を作る。row に、次のものを足して返す。
 * state は new（入れる）、ask（選んでもらう）、done（取り込み済み）、off（入れない）。
 * choice は add、same（twin と同じ）、skip、''（まだ選んでいない）。first は、初めての店かどうか。
 */
export function planPaypay(book, rows) {
  const all = everything(book);
  const isRecorded = finder(marksOf(all.filter((t) => !t.deletedAt)));
  // 前に消したものと、入れないと決めたもの
  const isRefused = finder([...marksOf(all.filter((t) => t.deletedAt)), ...(book.settings.paypay?.skipped ?? []).map((mark) => readMark(mark))]);
  const usable = new Set(book.settings.categories.filter((c) => !c.hidden).map((c) => c.id));
  const lastOf = new Map(all.filter((t) => !t.deletedAt && t.shop && usable.has(t.categoryId)).map((t) => [shopKey(t), t.categoryId]));
  const other = (type) => {
    const list = book.settings.categories.filter((c) => c.type === type && !c.hidden);
    return (list.find((c) => c.name === 'その他') ?? list.at(-1))?.id ?? null;
  };
  const [used, keys] = [new Set(), new Set()];
  const shops = [...new Set(all.filter((t) => !t.deletedAt).map((t) => t.shop))];

  return rows.map((found) => {
    // 読みまちがえた店名は、前に記録した店の名前に直す
    const known = found.blurry && shops.find((shop) => isMisread(shop, found.shop));
    const row = known ? { ...found, shop: known, blurry: false } : found;
    if (NEVER.includes(row.kind)) return { ...row, state: 'off', choice: 'skip' };
    // 同じファイルに同じものが2つあっても、1つだけ入れる
    if (isRecorded(row) || keys.has(row.key)) return { ...row, state: 'done', choice: 'skip' };
    keys.add(row.key);
    const before = isRefused(row);
    const twin = before ? null : twinOf(book, row, used);
    if (twin) used.add(twin.id);
    const isNew = row.kind === 'PAY' && !twin && !row.unsure;
    return {
      ...row, twin, before, state: before ? 'off' : isNew ? 'new' : 'ask', choice: before ? 'skip' : isNew ? 'add' : '',
      categoryId: lastOf.get(shopKey(row)) ?? other(row.type), first: !lastOf.has(shopKey(row)),
    };
  });
}

const shopKey = ({ type, shop }) => `${type} ${simple(shop)}`;

/** もう記録してある、同じ支払いかもしれない明細。店名が同じものを先にする。 */
function twinOf(book, row, used) {
  const found = findTwins(book, row).filter((t) => !t.paypay && !used.has(t.id));
  const twin = found.find((t) => simple(t.shop) === simple(row.shop)) ?? found[0];
  return twin ? { id: twin.id, date: twin.date, shop: twin.shop, amount: twin.amount } : null;
}

/** 選んだとおりに入れる。1つでもおかしければ、どれも入れない。返りは、入れた数 added と、入れた中で一番新しい日 date。 */
export function addPaypay(book, rows) {
  if (rows.some((row) => !row.choice)) throw invalid({ '': 'まだ選んでいないものがあります' });
  const isRecorded = finder(marksOf(everything(book).filter((t) => !t.deletedAt)));
  const { payments } = book.settings;
  const isPaypay = (p) => simple(p.name) === 'paypay';
  const paymentMethodId = (payments.find((p) => isPaypay(p) && !p.hidden) ?? payments.find(isPaypay))?.id ?? null;
  const paypay = paypayOf(book);
  const dates = [];

  for (const row of rows) {
    if (NEVER.includes(row.kind) || isRecorded(row) || row.state === 'done') continue; // 待っている間に、ほかの機械で入れたものも
    const before = paypay.skipped.findIndex((mark) => isSame(readMark(mark), row));
    if (before >= 0) paypay.skipped.splice(before, 1);
    if (row.choice === 'skip') {
      paypay.skipped.push(markOf(row));
      continue;
    }
    const mark = { paypay: markOf(row), time: row.time };
    if (row.choice === 'same') {
      const twin = book.month(monthOf(row.twin.date)).find((t) => t.id === row.twin.id && !t.deletedAt);
      if (!twin) throw notFound('明細が変わったようです。もう一度、選び直してください');
      Object.assign(twin, mark, { paymentMethodId: twin.paymentMethodId ?? paymentMethodId });
      continue;
    }
    const input = validate(transactionRules, { ...row, paymentMethodId, memo: '' });
    checkChoices(book, input.type, input);
    insertTransaction(book, { ...input, ...mark }, row.number ? 'PAYPAY_CSV' : 'PAYPAY_SHOT');
    dates.push(input.date);
  }
  return { added: dates.length, date: dates.sort().at(-1) ?? null };
}

/** 月の最後の日に、取り込みを知らせるか。 */
export const paypayNotice = {
  get: ({ settings }) => settings.paypay?.notice ?? true,
  save(book, on) {
    paypayOf(book).notice = on;
  },
};
