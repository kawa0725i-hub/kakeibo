// サブスクを追加するときに選ぶ、サービスとプランの一覧。1人ずつ直せる。登録ずみのサブスクには影響しない
import { invalid, notFound } from './errors.js';
import { list, money, oneOf, text, validate } from './validate.js';

const rules = {
  name: text(50, { required: 'サービスの名前を入れてください' }),
  plans: list({
    name: text(50, { required: 'プランの名前を入れてください' }),
    price: money('料金'),
    cycle: oneOf(['MONTHLY', 'YEARLY'], '払い方を選んでください'),
  }, { required: 'プランを1つ以上入れてください', max: 20, tooMany: 'プランは20個までです' }),
};

async function listServices({ db, userId }) {
  const { results } = await db.prepare(`
    select s.id, s.name, p.name as plan, p.price, p.cycle
    from services s join service_plans p on p.user_id = s.user_id and p.service_id = s.id
    where s.user_id = ? order by s.sort_order, s.id, p.sort_order`).bind(userId).all();
  const services = new Map();
  for (const { id, name, plan, price, cycle } of results) {
    if (!services.has(id)) services.set(id, { id, name, plans: [] });
    services.get(id).plans.push({ name: plan, price, cycle });
  }
  return [...services.values()];
}

async function add(context) {
  const { db, userId } = context;
  const input = validate(rules, await context.body());
  await checkName(context, input.name);
  const id = crypto.randomUUID();
  await db.batch([
    db.prepare(`
      insert into services (user_id, id, name, sort_order)
      values (?1, ?2, ?3, (select coalesce(max(sort_order), 0) + 1 from services where user_id = ?1))`)
      .bind(userId, id, input.name),
    insertPlans(db, userId, id, input.plans),
  ]);
}

async function update(context) {
  const { db, userId, params: { id } } = context;
  const input = validate(rules, await context.body());
  const services = await checkName(context, input.name, id);
  if (!services.some((s) => s.id === id)) throw missing();
  await db.batch([
    db.prepare('update services set name = ? where user_id = ? and id = ?').bind(input.name, userId, id),
    db.prepare('delete from service_plans where user_id = ? and service_id = ?').bind(userId, id),
    insertPlans(db, userId, id, input.plans),
  ]);
}

async function remove({ db, userId, params }) {
  const { meta } = await db.prepare('delete from services where user_id = ? and id = ?').bind(userId, params.id).run();
  if (!meta.changes) throw missing();
}

async function checkName(context, name, id) {
  const services = await listServices(context);
  if (services.some((s) => s.name === name && s.id !== id)) throw invalid({ name: '同じ名前のサービスがあります' });
  return services;
}

const insertPlans = (db, userId, serviceId, plans) => db.prepare(`
  insert into service_plans (user_id, service_id, sort_order, name, price, cycle)
  select ?, ?, key, value ->> 'name', value ->> 'price', value ->> 'cycle' from json_each(?)`)
  .bind(userId, serviceId, JSON.stringify(plans));

const missing = () => notFound('このサービスは見つかりません。削除されたかもしれません');

export const serviceRoutes = [
  ['GET', '/api/services', listServices],
  ['POST', '/api/services', add],
  ['PUT', '/api/services/:id', update],
  ['DELETE', '/api/services/:id', remove],
];
