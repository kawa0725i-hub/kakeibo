// 予算と、グラフの集計。合計は保存せず、明細から毎回計算する。合計と明細がずれる心配がない
import { addMonths, isMonth, lastDay, monthOf } from './dates.js';
import { unreadable } from './errors.js';
import { transactionsIn } from './transactions.js';
import { money, validate } from './validate.js';

const add = (rows) => rows.reduce((total, t) => total + t.amount, 0);

/** その月だけの予算。なければ、その月か、それより前から続いているもの。一度も決めていなければ null。 */
export function budgetOf({ settings }, month) {
  if (!isMonth(month)) throw unreadable();
  const latest = Object.keys(settings.budgets).filter((m) => m <= month).sort().at(-1);
  return settings.oneTimeBudgets?.[month] ?? (latest ? settings.budgets[latest] : null);
}

/** from から count か月分の予算。kind は、その月だけなら once、その月から変わるなら from、前の月と同じなら null。 */
export function budgetPlan(book, { from, count }) {
  const { budgets, oneTimeBudgets } = book.settings;
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(from, i);
    return { month, amount: budgetOf(book, month), kind: oneTimeBudgets?.[month] ? 'once' : budgets[month] ? 'from' : null };
  });
}

/** その月からの予算か、once ならその月だけの予算を決める。前の月と、もう決めてある先の月は変わらない。 */
export function saveBudget({ settings }, { month, amount: value, once }) {
  if (!isMonth(month)) throw unreadable();
  const { amount } = validate({ amount: money() }, { amount: value });
  const oneTime = (settings.oneTimeBudgets ??= {}); // 前から使っている人の設定には、ない
  if (once) {
    oneTime[month] = amount;
  } else {
    settings.budgets[month] = amount;
    delete oneTime[month];
  }
}

/** その月に決めたことをやめて、前の月からの続きに戻す。 */
export function removeBudget({ settings }, month) {
  if (settings.oneTimeBudgets?.[month]) delete settings.oneTimeBudgets[month];
  else delete settings.budgets[month];
}

export function yearSummary(book, year) {
  if (!isMonth(`${year}-01`)) throw unreadable();
  const rows = transactionsIn(book, { from: `${year}-01-01`, to: `${year}-12-31` });
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = addMonths(`${year}-01`, i);
    const inMonth = rows.filter((t) => monthOf(t.date) === month);
    return {
      month,
      income: add(inMonth.filter((t) => t.type === 'INCOME')),
      expense: add(inMonth.filter((t) => t.type === 'EXPENSE')),
    };
  });
  return {
    months,
    income: average(months.map((m) => m.income)),
    expense: average(months.map((m) => m.expense)),
  };
}

/** 記録がある月だけで割った平均。months は、その月の数。 */
function average(amounts) {
  const recorded = amounts.filter((amount) => amount > 0);
  const total = recorded.reduce((sum, amount) => sum + amount, 0);
  return { amount: recorded.length ? Math.round(total / recorded.length) : 0, months: recorded.length };
}

/** カテゴリ別の支出と、先月の額。どちらかの月で使ったカテゴリを、金額の大きい順に全部出す。 */
export function monthSummary(book, month) {
  if (!isMonth(month)) throw unreadable();
  const spent = (m) => transactionsIn(book, { from: `${m}-01`, to: lastDay(m) }).filter((t) => t.type === 'EXPENSE');
  const [now, previous] = [spent(month), spent(addMonths(month, -1))];
  const categories = [...new Set([...now, ...previous].map((t) => t.categoryId))].map((categoryId) => ({
    categoryId,
    expense: add(now.filter((t) => t.categoryId === categoryId)),
    previousExpense: add(previous.filter((t) => t.categoryId === categoryId)),
  })).sort((a, b) => b.expense - a.expense || b.previousExpense - a.previousExpense);
  return { expense: add(now), previousExpense: add(previous), categories };
}
