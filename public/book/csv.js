// 明細を、表計算ソフトで開ける CSV にする
import { transactionsIn } from './transactions.js';

const HEADER = '日付,種別,金額,カテゴリ,店名,支払い方法,メモ';
const BOM = '\uFEFF'; // これがないと、Excel で文字化けする

export function csvOf(book, period) {
  const nameOf = (list, id) => list.find((x) => x.id === id)?.name ?? '';
  const { categories, payments } = book.settings;
  const lines = transactionsIn(book, period).map((t) => [
    t.date, t.type === 'INCOME' ? '収入' : '支出', t.amount, text(nameOf(categories, t.categoryId)), text(t.shop),
    text(nameOf(payments, t.paymentMethodId)), text(t.memo),
  ].join(','));
  return `${BOM}${[HEADER, ...lines].join('\r\n')}\r\n`;
}

/** = や + で始まる文字は、開いたときに計算式として動かないように ' をつける。 */
const text = (value) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
