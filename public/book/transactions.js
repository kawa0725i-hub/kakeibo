// 明細（収支）。月ごとの箱に入れる。削除したものは、deletedAt に日時を入れて残す
import { isDate, monthOf } from './dates.js';
import { invalid, notFound, unreadable } from './errors.js';
import { date, id, money, oneOf, optionalId, text, validate } from './validate.js';

export const transactionRules = {
  date: date('日付を入れてください'),
  type: oneOf(['INCOME', 'EXPENSE'], '収入か支出かを選んでください'),
  amount: money(),
  categoryId: id('カテゴリを選んでください'),
  paymentMethodId: optionalId,
  shop: text(100, { name: '店名' }),
  memo: text(500, { name: 'メモ' }),
};

/** 文字を探すときに、全角と半角、大文字と小文字の違いをなくす。 */
const normalize = (value) => value.normalize('NFKC').toLowerCase().trim();

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** 日付の古い順。同じ日の中は、登録した順。まとめて登録したものは、時刻の順。 */
export const byDate = (a, b) => compare(a.date, b.date) || compare(a.createdAt, b.createdAt) || compare(a.time ?? '', b.time ?? '') || compare(a.id, b.id);

/** 選んだカテゴリと支払い方法が、本当にあるか確かめる。paymentMethodId は、決めていないとき null。 */
export function checkChoices({ settings }, type, { categoryId, paymentMethodId }) {
  const category = settings.categories.find((c) => c.id === categoryId);
  if (!category) throw invalid({ categoryId: 'カテゴリを選び直してください' });
  if (category.type !== type) throw invalid({ categoryId: '収入と支出に合ったカテゴリを選んでください' });
  if (paymentMethodId !== null && !settings.payments.some((p) => p.id === paymentMethodId)) {
    throw invalid({ paymentMethodId: '支払い方法を選び直してください' });
  }
}

/** source は登録元。 */
export function insertTransaction(book, input, source) {
  const transaction = { id: crypto.randomUUID(), ...input, source, createdAt: new Date().toISOString(), deletedAt: null };
  book.month(monthOf(input.date)).push(transaction);
  return transaction;
}

/** 期間の明細を、古い順に全部。両方の日を含む。 */
export function transactionsIn(book, { from, to }) {
  if (!isDate(from) || !isDate(to)) throw unreadable();
  if (from > to) throw invalid({ from: '始まりの日は、終わりの日より前にしてください' });
  return book.months().filter((month) => month >= monthOf(from) && month <= monthOf(to))
    .flatMap((month) => book.month(month))
    .filter((t) => !t.deletedAt && t.date >= from && t.date <= to)
    .sort(byDate);
}

/** 新しい順。条件は、決めたものだけを使う。 */
export function listTransactions(book, { from, to, type, categoryId, paymentMethodId, q }) {
  const word = normalize(q ?? '');
  return transactionsIn(book, { from, to }).reverse().filter((t) =>
    (!type || t.type === type) &&
    (!categoryId || t.categoryId === categoryId) &&
    (!paymentMethodId || t.paymentMethodId === paymentMethodId) &&
    (!word || normalize(t.shop).includes(word) || normalize(t.memo).includes(word)));
}

export function addTransaction(book, value, source = 'MANUAL') {
  const input = validate(transactionRules, value);
  checkChoices(book, input.type, input);
  return insertTransaction(book, input, source);
}

/** before は変更する前の明細。登録元は変えない。 */
export function updateTransaction(book, { before, input: value }) {
  const input = validate(transactionRules, value);
  checkChoices(book, input.type, input);
  const rows = book.month(monthOf(before.date));
  const current = find(rows, before);
  const next = { ...current, ...input };
  if (monthOf(before.date) === monthOf(input.date)) {
    rows[rows.indexOf(current)] = next;
  } else {
    rows.splice(rows.indexOf(current), 1);
    book.month(monthOf(input.date)).push(next);
  }
  return next;
}

export function removeTransaction(book, before) {
  find(book.month(monthOf(before.date)), before).deletedAt = new Date().toISOString();
}

function find(rows, { id: wanted }) {
  const found = rows.find((t) => t.id === wanted && !t.deletedAt);
  if (!found) throw notFound('この明細は見つかりません。削除されたかもしれません');
  return found;
}
