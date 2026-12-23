// 会社までの交通費。会社があった日に、決めておいた金額を明細に記録する
import { isDate } from './dates.js';
import { invalid, unreadable } from './errors.js';
import { checkChoices, insertTransaction } from './transactions.js';
import { id, money, optionalId, validate } from './validate.js';

const rules = {
  fare: money('金額', 999_999), // 1日分（行きと帰り）
  categoryId: id('カテゴリを選んでください'),
  paymentMethodId: optionalId,
};

/** まだ決めていなければ null。 */
const get = ({ db, userId }) => db.prepare(`
  select fare, category_id as categoryId, payment_method_id as paymentMethodId from commutes where user_id = ?`)
  .bind(userId).first();

/** 金額を変えても、前に記録した分は変えない。 */
async function save(context) {
  const { db, userId } = context;
  const input = validate(rules, await context.body());
  await checkChoices(context, 'EXPENSE', input.categoryId, input.paymentMethodId);
  await db.prepare(`
    insert into commutes (user_id, fare, category_id, payment_method_id) values (?, ?, ?, ?)
    on conflict (user_id) do update set fare = excluded.fare, category_id = excluded.category_id,
      payment_method_id = excluded.payment_method_id`)
    .bind(userId, input.fare, input.categoryId, input.paymentMethodId).run();
}

/** 使うのをやめる。前に記録した分は残る。 */
const remove = ({ db, userId }) => db.prepare('delete from commutes where user_id = ?').bind(userId).run().then(() => {});

/** その日を会社の日にする。もう記録してあれば、何もしない。 */
async function addDay(context) {
  const { db, userId, params } = context;
  if (!isDate(params.date)) throw unreadable();
  const commute = await get(context);
  if (!commute) throw invalid({ fare: '先に、設定で交通費を決めてください' });
  await insertTransaction(db, userId, {
    id: crypto.randomUUID(), date: params.date, type: 'EXPENSE', amount: commute.fare,
    categoryId: commute.categoryId, paymentMethodId: commute.paymentMethodId, shop: '会社までの交通費', memo: '',
  }, 'COMMUTE', `not exists (select 1 from transactions
      where user_id = ? and date = ? and source = 'COMMUTE' and deleted_at is null)`, userId, params.date).run();
}

/** 会社の日を取り消す。自分で入れた交通費は消えない。 */
async function removeDay({ db, userId, params }) {
  await db.prepare(`
    update transactions set deleted_at = ?
    where user_id = ? and date = ? and source = 'COMMUTE' and deleted_at is null`)
    .bind(new Date().toISOString(), userId, params.date).run();
}

export const commuteRoutes = [
  ['GET', '/api/commute', get],
  ['PUT', '/api/commute', save],
  ['DELETE', '/api/commute', remove],
  ['PUT', '/api/commute/days/:date', addDay],
  ['DELETE', '/api/commute/days/:date', removeDay],
];
