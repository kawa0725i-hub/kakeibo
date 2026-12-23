// 初めて使う人に用意する、カテゴリ、支払い方法、サービスの一覧

// [名前, 画面にある絵の名前]
const EXPENSE = [
  ['食費', 'bowl'], ['日用品', 'spray'], ['交通費', 'train'], ['住居費', 'house'], ['水道・光熱費', 'bulb'],
  ['通信費', 'phone'], ['税金・社会保険', 'office'], ['保険', 'umbrella'], ['医療費', 'medicine'],
  ['教育・書籍', 'book'], ['趣味・娯楽', 'game'], ['交際費', 'mug'], ['衣服・美容', 'shirt'], ['サブスク', 'play'],
  ['その他', 'dots'],
];
const INCOME = [
  ['給与', 'bag'], ['アルバイト', 'clock'], ['仕送り', 'letter'], ['臨時収入', 'gift'], ['その他', 'dots'],
];
const PAYMENTS = [['現金', 'CASH'], ['PayPay', 'E_MONEY'], ['カード', 'CARD']];

const monthly = (name, price) => ({ name, price, cycle: 'MONTHLY' });
const yearly = (name, price) => ({ name, price, cycle: 'YEARLY' });

/** 2026年12月22日に、ニュースなどで調べた料金（税込）。 */
const SERVICES = {
  Netflix: [monthly('広告つきスタンダード', 990), monthly('スタンダード', 1790), monthly('プレミアム', 2590)],
  'Amazonプライム': [
    monthly('月払い', 600), yearly('年払い', 5900), monthly('学生 月払い', 300), yearly('学生 年払い', 2950),
  ],
  Spotify: [monthly('Standard', 1080), monthly('Student', 580), monthly('Duo', 1480), monthly('Family', 1880)],
  'Apple Music': [
    monthly('個人', 1180), yearly('個人 年払い', 11800), monthly('学生', 680), monthly('ファミリー', 1980),
  ],
  'YouTube Premium': [monthly('個人', 1280), yearly('個人 年払い', 12800), monthly('ファミリー', 2280)],
  'ディズニープラス': [
    monthly('スタンダード', 1250), monthly('プレミアム', 1670), yearly('スタンダード 年払い', 12500),
    yearly('プレミアム 年払い', 16700),
  ],
  'U-NEXT': [monthly('月額プラン', 2189)],
  'iCloud+': [monthly('50GB', 180), monthly('200GB', 540), monthly('2TB', 1800)],
  'Nintendo Switch Online': [monthly('個人 1か月', 400), yearly('個人 12か月', 3000)],
};

export function firstDataStatements(db, userId) {
  const id = () => crypto.randomUUID();
  const categories = [['EXPENSE', EXPENSE], ['INCOME', INCOME]].flatMap(([type, all]) =>
    all.map(([name, icon], i) => ({ id: id(), type, name, icon, order: i })));
  const payments = PAYMENTS.map(([name, kind], i) => ({ id: id(), kind, name, order: i }));
  const services = Object.entries(SERVICES).map(([name, plans], i) => ({ id: id(), name, plans, order: i }));
  const plans = services.flatMap((service) =>
    service.plans.map((plan, i) => ({ ...plan, service: service.id, order: i })));
  return [
    db.prepare(`
      insert into categories (user_id, id, type, name, icon, sort_order)
      select ?, value ->> 'id', value ->> 'type', value ->> 'name', value ->> 'icon', value ->> 'order'
      from json_each(?)`).bind(userId, JSON.stringify(categories)),
    db.prepare(`
      insert into payment_methods (user_id, id, kind, name, sort_order)
      select ?, value ->> 'id', value ->> 'kind', value ->> 'name', value ->> 'order' from json_each(?)`)
      .bind(userId, JSON.stringify(payments)),
    db.prepare(`
      insert into services (user_id, id, name, sort_order)
      select ?, value ->> 'id', value ->> 'name', value ->> 'order' from json_each(?)`)
      .bind(userId, JSON.stringify(services)),
    db.prepare(`
      insert into service_plans (user_id, service_id, sort_order, name, price, cycle)
      select ?, value ->> 'service', value ->> 'order', value ->> 'name', value ->> 'price', value ->> 'cycle'
      from json_each(?)`).bind(userId, JSON.stringify(plans)),
  ];
}
