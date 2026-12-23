// 会社までの交通費。会社があった日に、決めておいた金額を明細に記録する
import { isDate, monthOf } from './dates.js';
import { invalid, unreadable } from './errors.js';
import { checkChoices, insertTransaction } from './transactions.js';
import { id, money, optionalId, validate } from './validate.js';

export const commuteRules = {
  fare: money('金額', 999_999), // 1日分（行きと帰り）
  categoryId: id('カテゴリを選んでください'),
  paymentMethodId: optionalId,
};

const recorded = (book, date) =>
  book.month(monthOf(date)).filter((t) => t.date === date && t.source === 'COMMUTE' && !t.deletedAt);

export const commute = {
  /** まだ決めていなければ null。 */
  get: ({ settings }) => settings.commute,

  /** 金額を変えても、前に記録した分は変えない。 */
  save(book, value) {
    const input = validate(commuteRules, value);
    checkChoices(book, 'EXPENSE', input);
    book.settings.commute = input;
  },

  /** 使うのをやめる。前に記録した分は残る。 */
  remove({ settings }) {
    settings.commute = null;
  },

  /** その日を会社の日にする。もう記録してあれば、何もしない。 */
  addDay(book, date) {
    if (!isDate(date)) throw unreadable();
    if (!book.settings.commute) throw invalid({ fare: '先に、設定で交通費を決めてください' });
    if (recorded(book, date).length) return;
    const { fare, categoryId, paymentMethodId } = book.settings.commute;
    insertTransaction(book,
      { date, type: 'EXPENSE', amount: fare, categoryId, paymentMethodId, shop: '会社までの交通費', memo: '' }, 'COMMUTE');
  },

  /** 会社の日を取り消す。自分で入れた交通費は消えない。 */
  removeDay(book, date) {
    for (const t of recorded(book, date)) t.deletedAt = new Date().toISOString();
  },
};
