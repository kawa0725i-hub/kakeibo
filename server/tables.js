// 1人ずつ別々のデータの表と、その項目。バックアップと、使う人を消すときに使う。
// 並びは入れる順番で、前の表を後の表が使っている

const text = { type: 'text' };
const optional = { type: 'text', optional: true };
const integer = { type: 'integer' };
const date = { type: 'date' };
const month = { type: 'month' };

export const TABLES = {
  categories: { id: text, type: text, name: text, icon: text, sort_order: integer, hidden: integer },
  payment_methods: { id: text, kind: text, name: text, sort_order: integer, hidden: integer },
  transactions: {
    id: text, date, type: text, amount: integer, category_id: text, payment_method_id: optional, shop: text,
    memo: text, search_text: text, source: text, created_at: text, updated_at: text, deleted_at: optional,
  },
  budgets: { month, amount: integer },
  fixed_costs: {
    id: text, name: text, amount: integer, day: integer, category_id: text, payment_method_id: optional,
    last_month: month, deleted_at: optional,
  },
  services: { id: text, name: text, sort_order: integer },
  service_plans: { service_id: text, sort_order: integer, name: text, price: integer, cycle: text },
  subscriptions: {
    id: text, name: text, plan: text, price: integer, cycle: text, next_date: date, renewal_day: integer,
    category_id: text, payment_method_id: optional, ended_on: optional,
  },
  commutes: { fare: integer, category_id: text, payment_method_id: optional },
};
