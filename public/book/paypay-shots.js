// PayPayの取引履歴の画面から読んだ文字を、取引1件ずつにする
import { isDate } from './dates.js';
import { isMisread } from './receipts.js';

const SURE = 85; // 友達の名前は絵文字などで読めないことが多い。これより自信がなければ入れない
const SURE_SHOP = 90; // 店名がこれより低ければ、前に記録した店や、ほかの行の店の名前にそろえてよい

// 題名の終わりの言葉で見分ける。ふつうの支払いは、店の名前だけ
const KINDS = [
  [/チャージ$/, 'CHARGE', 'チャージ'],
  [/(さん)?から受け?取る$/, 'RECEIVED', '受け取った金額'],
  [/(さん)?に送る$/, 'SENT', '送った金額'],
  [/出金|運用|送金/, 'OTHER', ''],
];

/**
 * shots は画面ごとの、上から順の取引の並び。1件は { color, title, branch, date, amount, last } で、切れているものは { cut }。
 * title と branch は { text, trust }、date と amount は2回読んだ文字。color は金額の色で、緑は入ったお金、灰色は失敗。last は画面の一番下のもの。
 * 返りの rows は、readPaypay と同じ形（取引番号はない）を新しい順にしたもの。unsure は、金額か日時が怪しいもの。
 * blurry は、店名が怪しいもの。
 * gaps は、画面と画面がつながっていないところ [新しいほうの最後, 古いほうの最初]。
 */
export function rowsFromShots(shots, today) {
  const read = shots.map((shot) => checkOrder(shot.filter((x) => !x.cut).map((x) => rowOf(x, today)).filter(Boolean)));
  const rows = sameNames(merge(read)).filter((row) => row.kind !== 'POINT')
    .sort((a, b) => (atOf(a) < atOf(b) ? 1 : atOf(a) > atOf(b) ? -1 : 0));
  return { rows: rows.map((row, i) => ({ ...row, key: `shot${i}` })), gaps: gapsOf(read) };
}

/** 2026-12-20 12:34。読めなかったものは、一番下に並べる。 */
const atOf = ({ date, time }) => (date ? `${date} ${time}` : '');

/** 一番下にあって日時が読めないものは、日時が切れているので、null。 */
function rowOf({ color, title, branch, date, amount, last }, today) {
  const name = clean(title.text);
  const [at, sureAt] = agreed(date, (text) => dateOf(text, today));
  if (!at && last) return null;
  const [money, sureMoney] = agreed(amount, moneyOf);
  const row = {
    type: color === 'green' ? 'INCOME' : 'EXPENSE', amount: money, date: at?.slice(0, 10) ?? null, time: at?.slice(11) ?? null,
    shop: '', unsure: !sureAt || !sureMoney,
  };
  if (amount.some((text) => /p|t/.test(text)) || (color === 'green' && /^PayPayポイント/i.test(name))) return { ...row, kind: 'POINT' };
  if (color === 'gray') return { ...row, kind: 'FAILED', label: '失敗か取り消し', amount: null, unsure: false, shop: name };
  const [ending, kind, label] = KINDS.find(([pattern]) => pattern.test(name)) ?? (color === 'green' ? [null, 'OTHER', 'そのほかの入金'] : [null, 'PAY', '支払い']);
  const known = { ...row, kind: at && money ? kind : 'UNREADABLE', label: label || name };
  if (kind === 'CHARGE') return { ...known, shop: name };
  if (['RECEIVED', 'SENT'].includes(kind)) return { ...known, shop: title.trust < SURE ? '' : name.replace(ending, '') };
  const blurry = Math.min(title.trust, branch.text ? branch.trust : 100) < SURE_SHOP;
  return { ...known, blurry, shop: [name, clean(branch.text)].filter(Boolean).join(' - ').slice(0, 100) }; // CSVと同じ形
}

/** 2回読んだものが同じなら、その値と true。片方しか読めないときや、違うときは false。 */
function agreed(texts, valueOf) {
  const values = texts.map(valueOf);
  return [values.find(Boolean) ?? null, Boolean(values[0]) && values.every((x) => x === values[0])];
}

function dateOf(text, today) {
  const [, year, ...others] = text.replace(/\s/g, '').match(/^(\d{4})年(\d{1,2})月(\d{1,2})日(\d{1,2})時(\d{2})分$/) ?? [];
  if (!year) return null;
  const [month, day, hour, minute] = others.map((x) => x.padStart(2, '0'));
  const date = `${year}-${month}-${day}`;
  return isDate(date) && date <= today && hour < '24' && minute < '60' ? `${date} ${hour}:${minute}` : null;
}

function moneyOf(text) {
  const [, digits] = text.replace(/\s/g, '').match(/^(\d[\d,]*)円?$/) ?? [];
  return Number(digits?.replaceAll(',', '')) || null;
}

/** 英語の単語の間のほかは、空白を取る。 */
const clean = (text) => text.trim().replace(/\s+/g, ' ').replace(/(?<![!-~]) | (?![!-~])/g, '');

/** 履歴は新しい順に並ぶ。順番に合わない日時は、読みまちがいかもしれない。 */
function checkOrder(rows) {
  const dated = rows.filter((row) => row.date);
  // 一番長く順番どおりに続く並びを探し、入らなかったものに印をつける
  const best = [];
  dated.forEach((row, i) => {
    const before = best.filter((x) => atOf(x.at(-1)) >= atOf(row)).sort((a, b) => b.length - a.length)[0] ?? [];
    best[i] = [...before, row];
  });
  const right = new Set(best.sort((a, b) => b.length - a.length)[0]);
  return rows.map((row) => (row.date && !right.has(row) && row.kind !== 'FAILED' ? { ...row, unsure: true } : row));
}

const idOf = (row) => [atOf(row), row.kind, row.type, row.amount].join('|');

/** 重なって写っているものを1つにする。1つの画面に同じものが2つあれば、本当に2つある。 */
function merge(shots) {
  const [found, counts] = [[], new Map()];
  for (const rows of shots) {
    const here = new Map();
    for (const row of rows) {
      const id = idOf(row);
      here.set(id, (here.get(id) ?? 0) + 1);
      if (here.get(id) <= (counts.get(id) ?? 0)) continue;
      counts.set(id, here.get(id));
      found.push(row);
    }
  }
  return found;
}

/** 店名が怪しいものは、はっきり読めた、ほとんど同じ名前にそろえる。 */
function sameNames(rows) {
  const names = [...new Set(rows.filter((row) => row.kind === 'PAY' && !row.blurry).map((row) => row.shop))];
  return rows.map((row) => {
    const name = row.blurry && names.find((x) => isMisread(x, row.shop));
    return name ? { ...row, shop: name, blurry: false } : row;
  });
}

/** 1件も重なっていない画面のあいだ。 */
function gapsOf(shots) {
  const gaps = [];
  const pages = shots.map((rows) => rows.filter((row) => row.date)).filter((rows) => rows.length)
    .sort((a, b) => (atOf(a[0]) < atOf(b[0]) ? 1 : -1));
  let last = null; // ここまでで一番古いもの
  const seen = new Set();
  for (const rows of pages) {
    if (last && !rows.some((row) => seen.has(idOf(row)))) gaps.push([last, rows[0]].map(({ date, time }) => ({ date, time })));
    for (const row of rows) seen.add(idOf(row));
    if (!last || atOf(rows.at(-1)) < atOf(last)) last = rows.at(-1);
  }
  return gaps;
}
