// カテゴリと支払い方法。選ぶものとして、同じ決まりで足す、直す、消す
import { invalid, notFound, unreadable } from './errors.js';
import { oneOf, text, validate } from './validate.js';

const name = text(20, { required: '名前を入れてください' });

const categories = {
  table: 'categories',
  label: 'カテゴリ',
  usedAs: 'category_id',
  columns: ['type', 'name', 'icon'],
  group: 'type', // 収入と支出では、同じ名前があってもよい
  rules: {
    type: oneOf(['INCOME', 'EXPENSE'], '収入か支出かを選んでください'),
    name,
    icon: (value) => {
      if (!/^[a-z]{1,20}$/.test(value ?? '')) throw invalid({ '': '絵を選んでください' });
      return value;
    },
  },
};

const payments = {
  table: 'payment_methods',
  label: '支払い方法',
  usedAs: 'payment_method_id',
  columns: ['kind', 'name'],
  group: null,
  rules: { kind: oneOf(['CASH', 'CARD', 'E_MONEY'], '種類を選んでください'), name },
};

const USED_BY = ['transactions', 'fixed_costs', 'subscriptions', 'commutes'];

function choiceRoutes(path, { table, label, usedAs, columns, group, rules }) {
  /** 隠したものも含めて、並び順に返す。 */
  async function list({ db, userId }) {
    const { results } = await db.prepare(`
      select id, ${columns.join(', ')}, hidden from ${table} where user_id = ?
      order by ${group ? `${group}, ` : ''}sort_order, id`).bind(userId).all();
    return results.map((row) => ({ ...row, hidden: Boolean(row.hidden) }));
  }

  /** 前に隠した同じ名前のものがあれば、それを元に戻す。 */
  async function add(context) {
    const { db, userId } = context;
    const input = validate(rules, await context.body());
    const same = findSameName(await list(context), input);
    if (same && !same.hidden) throw sameName();
    if (same) {
      await save(context, same.id, input, false);
      return { id: same.id, ...input, hidden: false };
    }
    const id = crypto.randomUUID();
    await db.prepare(`
      insert into ${table} (user_id, id, ${columns.join(', ')}, sort_order)
      values (?1, ?2, ${columns.map((_, i) => `?${i + 3}`).join(', ')},
        (select coalesce(max(sort_order), 0) + 1 from ${table} where user_id = ?1))`)
      .bind(userId, id, ...columns.map((column) => input[column])).run();
    return { id, ...input, hidden: false };
  }

  async function update(context) {
    const { id } = context.params;
    const input = validate(rules, await context.body());
    const all = await list(context);
    const current = find(all, id);
    if (group && current[group] !== input[group]) throw invalid({ type: '収入と支出は入れ替えられません' });
    if (findSameName(all.filter((x) => x.id !== id), input)) throw sameName();
    await save(context, id, input, current.hidden);
    return { id, ...input, hidden: current.hidden };
  }

  /** 使ったことがあるものは、過去の明細に名前を出すため、消さずに隠す。 */
  async function remove(context) {
    const { db, userId, params: { id } } = context;
    const all = await list(context);
    const current = find(all, id);
    if (group && !all.some((x) => x.id !== id && !x.hidden && x[group] === current[group])) {
      throw invalid({ name: '最後の1つは消せません。先に別のカテゴリを足してください' });
    }
    const used = USED_BY.map((t) => `exists (select 1 from ${t} where user_id = ?1 and ${usedAs} = ?2)`).join(' or ');
    await db.batch([
      db.prepare(`update ${table} set hidden = 1 where user_id = ?1 and id = ?2 and (${used})`).bind(userId, id),
      db.prepare(`delete from ${table} where user_id = ?1 and id = ?2 and not (${used})`).bind(userId, id),
    ]);
  }

  /** 送られたIDの順番に並べる。 */
  async function reorder({ db, userId, body }) {
    const ids = await body();
    if (!Array.isArray(ids)) throw unreadable();
    await db.prepare(`
      update ${table} set sort_order = (select key from json_each(?2) where value = ${table}.id)
      where user_id = ?1 and id in (select value from json_each(?2))`).bind(userId, JSON.stringify(ids)).run();
  }

  const save = ({ db, userId }, id, input, hidden) => db.prepare(`
    update ${table} set ${columns.map((column) => `${column} = ?`).join(', ')}, hidden = ? where user_id = ? and id = ?`)
    .bind(...columns.map((column) => input[column]), hidden ? 1 : 0, userId, id).run();

  const findSameName = (all, input) =>
    all.find((x) => x.name === input.name && (!group || x[group] === input[group]));

  function find(all, id) {
    const found = all.find((x) => x.id === id);
    if (!found) throw notFound(`この${label}は見つかりません。削除されたかもしれません`);
    return found;
  }

  const sameName = () => invalid({ name: `同じ名前の${label}があります` });

  return [
    ['GET', path, list],
    ['POST', path, add],
    ['PUT', `${path}/order`, reorder],
    ['PUT', `${path}/:id`, update],
    ['DELETE', `${path}/:id`, remove],
  ];
}

export const choicesRoutes = [
  ...choiceRoutes('/api/categories', categories),
  ...choiceRoutes('/api/payment-methods', payments),
];
