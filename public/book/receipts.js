// 読み取ったレシートを、前の記録と比べる
import { addDays } from './dates.js';
import { byDate, transactionsIn } from './transactions.js';

const NEAR = 3; // 固定費とサブスクは、引き落としの日がずれるので、前後この日数まで同じ支払いかもしれない

/**
 * 前の記録から、選んでおくものを決める。返りは { shop, categoryId, paymentMethodId, known }。
 * 前と同じ店なら known が true で、店名の読みまちがいを直し、カテゴリを前回と同じにする。
 */
export function hintFor(book, { shop, payment }) {
  const all = book.months().flatMap((month) => book.month(month)).filter((t) => !t.deletedAt && t.type === 'EXPENSE' && t.shop);
  const same = shop && all.sort(byDate).findLast((t) => isSameShop(t.shop, shop));
  const visible = (list, test) => list.find((x) => !x.hidden && test(x))?.id ?? null;
  const { categories, payments } = book.settings;
  return {
    shop: same ? same.shop : shop,
    categoryId: same ? visible(categories, (c) => c.id === same.categoryId) : null,
    paymentMethodId: payment && visible(payments, (p) => (payment.name ? simple(p.name) === simple(payment.name) : p.kind === payment.kind)),
    known: Boolean(same),
  };
}

/** 同じ支払いかもしれない明細。 */
export function findTwins(book, { amount, date, type = 'EXPENSE' }) {
  return transactionsIn(book, { from: addDays(date, -NEAR), to: addDays(date, NEAR) }).filter((t) =>
    t.type === type && t.amount === amount && (t.date === date || ['FIXED_COST', 'SUBSCRIPTION'].includes(t.source)));
}

/** 全角と半角、大文字と小文字、空白の違いをなくす。 */
export const simple = (text) => text.normalize('NFKC').toLowerCase().replace(/\s/g, '');

/** 3文字に1文字までの違いは、読みまちがいと考える。 */
function isSameShop(a, b) {
  [a, b] = [simple(a), simple(b)];
  return a === b || differences(a, b) <= Math.floor(Math.min(a.length, b.length) / 3);
}

/** 画面の写しを読んだ店名が、本当は同じ名前か。数字が違うものと、2文字より多く違うものは、別の支店とみる。 */
export function isMisread(a, b) {
  [a, b] = [simple(a), simple(b)];
  const digits = (text) => text.replace(/\D/g, '');
  return a === b || (digits(a) === digits(b) && differences(a, b) <= Math.min(2, Math.floor(Math.min(a.length, b.length) / 5)));
}

/** a を b にするのに、変える、足す、消す文字の数。 */
function differences(a, b) {
  let row = [...b, ''].map((_, i) => i);
  for (const [i, x] of [...a].entries()) {
    const next = [i + 1];
    for (const [j, y] of [...b].entries()) next.push(Math.min(row[j] + (x === y ? 0 : 1), row[j + 1] + 1, next[j] + 1));
    row = next;
  }
  return row.at(-1);
}
