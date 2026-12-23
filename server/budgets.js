// 月の予算
import { isMonth } from './dates.js';
import { unreadable } from './errors.js';
import { money, validate } from './validate.js';

/** その月に決めていなければ、それより前で一番新しいもの。一度も決めていなければ null。 */
async function findBudget(db, userId, month) {
  return db.prepare('select amount from budgets where user_id = ? and month <= ? order by month desc limit 1')
    .bind(userId, month).first('amount');
}

async function get({ db, userId, params }) {
  if (!isMonth(params.month)) throw unreadable();
  return { amount: await findBudget(db, userId, params.month) };
}

/** その月からの予算を決める。前の月の予算は変わらない。 */
async function save({ db, userId, params, body }) {
  if (!isMonth(params.month)) throw unreadable();
  const { amount } = validate({ amount: money() }, await body());
  await db.prepare(`
    insert into budgets (user_id, month, amount) values (?, ?, ?)
    on conflict (user_id, month) do update set amount = excluded.amount`).bind(userId, params.month, amount).run();
  return { amount };
}

export const budgetRoutes = [
  ['GET', '/api/budgets/:month', get],
  ['PUT', '/api/budgets/:month', save],
];
