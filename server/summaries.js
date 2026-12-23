// グラフの集計。合計は保存せず、明細から毎回計算する。合計と明細がずれる心配がない
import { addMonths, isMonth } from './dates.js';
import { unreadable } from './errors.js';

async function year({ db, userId, params }) {
  if (!isMonth(`${params.year}-01`)) throw unreadable();
  const { results } = await db.prepare(`
    select substr(date, 1, 7) as month, type, sum(amount) as amount from transactions
    where user_id = ? and deleted_at is null and date between ? and ? group by 1, 2`)
    .bind(userId, `${params.year}-01-01`, `${params.year}-12-31`).all();
  const total = (month, type) => results.find((x) => x.month === month && x.type === type)?.amount ?? 0;
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = addMonths(`${params.year}-01`, i);
    return { month, income: total(month, 'INCOME'), expense: total(month, 'EXPENSE') };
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
async function month({ db, userId, params }) {
  if (!isMonth(params.month)) throw unreadable();
  const { results: categories } = await db.prepare(`
    select category_id as categoryId,
      sum(iif(date >= ?2, amount, 0)) as expense, sum(iif(date < ?2, amount, 0)) as previousExpense
    from transactions
    where user_id = ?1 and deleted_at is null and type = 'EXPENSE' and date >= ?3 and date < ?4
    group by 1 order by 2 desc, 3 desc, 1`)
    .bind(userId, `${params.month}-01`, `${addMonths(params.month, -1)}-01`, `${addMonths(params.month, 1)}-01`).all();
  const sum = (name) => categories.reduce((total, c) => total + c[name], 0);
  return { expense: sum('expense'), previousExpense: sum('previousExpense'), categories };
}

export const summaryRoutes = [
  ['GET', '/api/summaries/years/:year', year],
  ['GET', '/api/summaries/months/:month', month],
];
