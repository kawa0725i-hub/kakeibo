// 固定費とサブスク。日が来たら、自動で明細に記録する
import { addMonths, dateIn, monthOf, today } from './dates.js';
import { invalid, notFound } from './errors.js';
import { checkChoices, insertTransaction } from './transactions.js';
import { date, id, list, money, oneOf, optionalId, text, validate } from './validate.js';

const FIXED = `id, name, amount, day, category_id as categoryId, payment_method_id as paymentMethodId,
  last_month as lastMonth`;
const SUBSCRIPTION = `id, name, plan, price, cycle, next_date as nextDate, renewal_day as renewalDay,
  category_id as categoryId, payment_method_id as paymentMethodId`;

const choices = { categoryId: id('カテゴリを選んでください'), paymentMethodId: optionalId };

const fixedCostRules = {
  name: text(50, { required: '名前を入れてください' }),
  amount: money(),
  day: (value) => {
    if (!Number.isInteger(value) || value < 1 || value > 31) throw invalid({ '': '日を選んでください' });
    return value;
  },
  ...choices,
};

const subscriptionRules = {
  name: text(50, { required: '名前を入れてください' }),
  plan: text(50, { name: 'プラン' }),
  price: money('料金'),
  cycle: oneOf(['MONTHLY', 'YEARLY'], '払い方を選んでください'),
  nextDate: (value) => {
    const next = date('次の更新日を入れてください')(value);
    const now = today();
    if (next < now || next > dateIn(addMonths(monthOf(now), 24), Number(now.slice(8)))) {
      throw invalid({ '': '次の更新日は、今日から2年以内の日にしてください' });
    }
    return next;
  },
  ...choices,
};

/**
 * 今日までの分を明細に足すSQL。抜けた分があれば、それも全部足す。
 * 「どこまで記録したか」が読んだときと同じときだけ足すので、同時に2回動いても二重にならない。
 */
function recordFixedCost(db, userId, fixedCost, until) {
  const { id: fixedCostId, name, amount, day, categoryId, paymentMethodId, lastMonth } = fixedCost;
  const statements = [];
  let recorded = lastMonth;
  for (let month = addMonths(recorded, 1); dateIn(month, day) <= until; month = addMonths(month, 1)) {
    statements.push(insertTransaction(db, userId, {
      id: crypto.randomUUID(), date: dateIn(month, day), type: 'EXPENSE', amount, categoryId, paymentMethodId,
      shop: name, memo: '',
    }, 'FIXED_COST', `exists (select 1 from fixed_costs
        where user_id = ? and id = ? and last_month = ? and deleted_at is null)`, userId, fixedCostId, lastMonth));
    recorded = month;
  }
  if (!statements.length) return [];
  return [...statements, db.prepare(`
    update fixed_costs set last_month = ? where user_id = ? and id = ? and last_month = ? and deleted_at is null`)
    .bind(recorded, userId, fixedCostId, lastMonth)];
}

function recordSubscription(db, userId, subscription, until) {
  const { id: subscriptionId, name, plan, price, cycle, nextDate, renewalDay, categoryId, paymentMethodId } = subscription;
  const statements = [];
  let next = nextDate;
  while (next <= until) {
    statements.push(insertTransaction(db, userId, {
      id: crypto.randomUUID(), date: next, type: 'EXPENSE', amount: price, categoryId, paymentMethodId,
      shop: name, memo: plan,
    }, 'SUBSCRIPTION', `exists (select 1 from subscriptions
        where user_id = ? and id = ? and next_date = ? and ended_on is null)`, userId, subscriptionId, nextDate));
    // 31日の契約は、2月28日の次が3月31日になる
    next = dateIn(addMonths(monthOf(next), cycle === 'YEARLY' ? 12 : 1), renewalDay);
  }
  if (!statements.length) return [];
  return [...statements, db.prepare(`
    update subscriptions set next_date = ? where user_id = ? and id = ? and next_date = ? and ended_on is null`)
    .bind(next, userId, subscriptionId, nextDate)];
}

/** 1人分の、日が来た固定費とサブスクを全部記録する。 */
export async function recordDue(db, userId, until) {
  const context = { db, userId };
  const [fixedCosts, subscriptions] = await Promise.all([listFixedCosts(context), listSubscriptions(context)]);
  const statements = [
    ...fixedCosts.flatMap((fixedCost) => recordFixedCost(db, userId, fixedCost, until)),
    ...subscriptions.flatMap((subscription) => recordSubscription(db, userId, subscription, until)),
  ];
  if (statements.length) await db.batch(statements);
}

async function listFixedCosts({ db, userId }) {
  const { results } = await db.prepare(`
    select ${FIXED} from fixed_costs where user_id = ? and deleted_at is null order by day, name, id`).bind(userId).all();
  return results;
}

/** 今月の日がもう過ぎていれば、来月から記録する。 */
async function addFixedCost(context) {
  const { db, userId } = context;
  const input = validate(fixedCostRules, await context.body());
  await checkChoices(context, 'EXPENSE', input.categoryId, input.paymentMethodId);
  const month = monthOf(today());
  const lastMonth = dateIn(month, input.day) < today() ? month : addMonths(month, -1);
  const fixedCost = { id: crypto.randomUUID(), ...input, lastMonth };
  await db.batch([
    db.prepare(`
      insert into fixed_costs (user_id, id, name, amount, day, category_id, payment_method_id, last_month)
      values (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(userId, fixedCost.id, input.name, input.amount, input.day, input.categoryId, input.paymentMethodId, lastMonth),
    ...recordFixedCost(db, userId, fixedCost, today()),
  ]);
}

async function updateFixedCost(context) {
  const { db, userId, params } = context;
  const input = validate(fixedCostRules, await context.body());
  await checkChoices(context, 'EXPENSE', input.categoryId, input.paymentMethodId);
  const lastMonth = await db.prepare(
    'select last_month from fixed_costs where user_id = ? and id = ? and deleted_at is null')
    .bind(userId, params.id).first('last_month');
  if (!lastMonth) throw missing('固定費');
  await db.batch([
    db.prepare(`
      update fixed_costs set name = ?, amount = ?, day = ?, category_id = ?, payment_method_id = ?
      where user_id = ? and id = ? and deleted_at is null`)
      .bind(input.name, input.amount, input.day, input.categoryId, input.paymentMethodId, userId, params.id),
    ...recordFixedCost(db, userId, { ...input, id: params.id, lastMonth }, today()),
  ]);
}

async function endFixedCost({ db, userId, params }) {
  const { meta } = await db.prepare(
    'update fixed_costs set deleted_at = ? where user_id = ? and id = ? and deleted_at is null')
    .bind(new Date().toISOString(), userId, params.id).run();
  if (!meta.changes) throw missing('固定費');
}

async function listSubscriptions({ db, userId }) {
  const { results } = await db.prepare(`
    select ${SUBSCRIPTION} from subscriptions where user_id = ? and ended_on is null order by next_date, name, id`)
    .bind(userId).all();
  return results;
}

/** まとめて追加する。1つでも正しくなければ、どれも追加しない。 */
async function addSubscriptions(context) {
  const { db, userId } = context;
  const { items } = validate({
    items: list(subscriptionRules, { required: 'サービスを選んでください', max: 30, tooMany: '1回に追加できるのは30件までです' }),
  }, await context.body());
  for (const item of items) await checkChoices(context, 'EXPENSE', item.categoryId, item.paymentMethodId);
  await db.batch(items.flatMap((input) => {
    const subscription = { id: crypto.randomUUID(), ...input, renewalDay: Number(input.nextDate.slice(8)) };
    return [
      db.prepare(`
        insert into subscriptions
          (user_id, id, name, plan, price, cycle, next_date, renewal_day, category_id, payment_method_id)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(userId, subscription.id, input.name, input.plan, input.price, input.cycle, input.nextDate,
          subscription.renewalDay, input.categoryId, input.paymentMethodId),
      ...recordSubscription(db, userId, subscription, today()),
    ];
  }));
}

async function updateSubscription(context) {
  const { db, userId, params } = context;
  const input = validate(subscriptionRules, await context.body());
  await checkChoices(context, 'EXPENSE', input.categoryId, input.paymentMethodId);
  const current = (await listSubscriptions(context)).find((s) => s.id === params.id);
  if (!current) throw missing('サブスク');
  // 日付を変えていなければ、もともとの「31日」などを忘れない
  const renewalDay = input.nextDate === current.nextDate ? current.renewalDay : Number(input.nextDate.slice(8));
  await db.batch([
    db.prepare(`
      update subscriptions set name = ?, plan = ?, price = ?, cycle = ?, next_date = ?, renewal_day = ?,
        category_id = ?, payment_method_id = ?
      where user_id = ? and id = ? and ended_on is null`)
      .bind(input.name, input.plan, input.price, input.cycle, input.nextDate, renewalDay, input.categoryId,
        input.paymentMethodId, userId, params.id),
    ...recordSubscription(db, userId, { ...input, id: params.id, renewalDay }, today()),
  ]);
}

/** 解約した。これから先は記録しない。 */
async function endSubscription({ db, userId, params }) {
  const { meta } = await db.prepare(
    'update subscriptions set ended_on = ? where user_id = ? and id = ? and ended_on is null')
    .bind(today(), userId, params.id).run();
  if (!meta.changes) throw missing('サブスク');
}

const missing = (kind) => notFound(`この${kind}は見つかりません。もうやめたものかもしれません`);

export const recurringRoutes = [
  ['GET', '/api/fixed-costs', listFixedCosts],
  ['POST', '/api/fixed-costs', addFixedCost],
  ['PUT', '/api/fixed-costs/:id', updateFixedCost],
  ['DELETE', '/api/fixed-costs/:id', endFixedCost],
  ['GET', '/api/subscriptions', listSubscriptions],
  ['POST', '/api/subscriptions', addSubscriptions],
  ['PUT', '/api/subscriptions/:id', updateSubscription],
  ['DELETE', '/api/subscriptions/:id', endSubscription],
];
