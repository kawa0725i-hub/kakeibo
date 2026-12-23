// 明細（収支）
import { isDate } from './dates.js';
import { invalid, notFound, unreadable } from './errors.js';
import { date, id, money, oneOf, optionalId, text, validate } from './validate.js';

const COLUMNS = `id, date, type, amount, category_id as categoryId, payment_method_id as paymentMethodId,
  shop, memo, source`;

const rules = {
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
export const searchText = ({ shop, memo }) => `${normalize(shop)}\n${normalize(memo)}`;

/** 選んだカテゴリと支払い方法が、本人のものか確かめる。paymentMethodId は、決めていないとき null。 */
export async function checkChoices({ db, userId }, type, categoryId, paymentMethodId) {
  const found = await db.prepare(`
    select (select type from categories where user_id = ?1 and id = ?2) as type,
           (select id from payment_methods where user_id = ?1 and id = ?3) as paymentMethodId`)
    .bind(userId, categoryId, paymentMethodId).first();
  if (!found.type) throw invalid({ categoryId: 'カテゴリを選び直してください' });
  if (found.type !== type) throw invalid({ categoryId: '収入と支出に合ったカテゴリを選んでください' });
  if (found.paymentMethodId !== paymentMethodId) throw invalid({ paymentMethodId: '支払い方法を選び直してください' });
}

/**
 * 明細を足すSQL。condition があれば、それが成り立つときだけ足す。
 * 確かめることと足すことが1つのSQLなので、同時に2回動いても1件だけになる。
 */
export function insertTransaction(db, userId, t, source, condition = 'true', ...values) {
  const now = new Date().toISOString();
  return db.prepare(`
    insert into transactions
      (user_id, id, date, type, amount, category_id, payment_method_id, shop, memo, search_text, source,
       created_at, updated_at)
    select ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? where ${condition}`)
    .bind(userId, t.id, t.date, t.type, t.amount, t.categoryId, t.paymentMethodId, t.shop, t.memo, searchText(t),
      source, now, now, ...values);
}

/** ?from=…&to=… を読む。両方の日を含む。 */
export function readPeriod(query) {
  const [from, to] = [query.get('from'), query.get('to')];
  if (!isDate(from) || !isDate(to)) throw unreadable();
  if (from > to) throw invalid({ from: '始まりの日は、終わりの日より前にしてください' });
  return [from, to];
}

/** 新しい順。条件は、送られたものだけを使う。 */
async function list({ db, userId, query }) {
  const conditions = ['user_id = ?', 'deleted_at is null', 'date between ? and ?'];
  const values = [userId, ...readPeriod(query)];
  for (const [name, column] of [['type', 'type'], ['categoryId', 'category_id'], ['paymentMethodId', 'payment_method_id']]) {
    if (!query.get(name)) continue;
    conditions.push(`${column} = ?`);
    values.push(query.get(name));
  }
  const q = normalize(query.get('q') ?? '');
  if (q) {
    conditions.push('instr(search_text, ?) > 0');
    values.push(q);
  }
  const { results } = await db.prepare(`
    select ${COLUMNS} from transactions where ${conditions.join(' and ')} order by date desc, created_at desc, id`)
    .bind(...values).all();
  return results;
}

async function count({ db, userId, query }) {
  return db.prepare(`
    select count(*) as count from transactions where user_id = ? and deleted_at is null and date between ? and ?`)
    .bind(userId, ...readPeriod(query)).first();
}

async function add(context) {
  const input = validate(rules, await context.body());
  await checkChoices(context, input.type, input.categoryId, input.paymentMethodId);
  const transaction = { id: crypto.randomUUID(), ...input };
  await insertTransaction(context.db, context.userId, transaction, 'MANUAL').run();
  return transaction;
}

/** アドレスの日付は、変更する前のもの。登録元は変えない。 */
async function update(context) {
  const { db, userId, params } = context;
  const input = validate(rules, await context.body());
  await checkChoices(context, input.type, input.categoryId, input.paymentMethodId);
  const { meta } = await db.prepare(`
    update transactions set date = ?, type = ?, amount = ?, category_id = ?, payment_method_id = ?,
      shop = ?, memo = ?, search_text = ?, updated_at = ?
    where user_id = ? and date = ? and id = ? and deleted_at is null`)
    .bind(input.date, input.type, input.amount, input.categoryId, input.paymentMethodId, input.shop, input.memo,
      searchText(input), new Date().toISOString(), userId, params.date, params.id)
    .run();
  if (!meta.changes) throw missing();
  return { id: params.id, ...input };
}

/** 削除の印をつける。データは残る。 */
async function remove({ db, userId, params }) {
  const { meta } = await db.prepare(`
    update transactions set deleted_at = ? where user_id = ? and date = ? and id = ? and deleted_at is null`)
    .bind(new Date().toISOString(), userId, params.date, params.id).run();
  if (!meta.changes) throw missing();
}

const missing = () => notFound('この明細は見つかりません。削除されたかもしれません');

export const transactionRoutes = [
  ['GET', '/api/transactions', list],
  ['GET', '/api/transactions/count', count],
  ['POST', '/api/transactions', add],
  ['PUT', '/api/transactions/:date/:id', update],
  ['DELETE', '/api/transactions/:date/:id', remove],
];
