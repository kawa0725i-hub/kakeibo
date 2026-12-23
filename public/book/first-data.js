// 初めて使う人に用意する、カテゴリ、支払い方法、サービスの一覧
import { latestNews } from './news.js';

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

/** 設定の箱の、最初の中身。明細のほかは、全部ここに入る。 */
export function firstSettings() {
  const id = () => crypto.randomUUID();
  const categories = (type, all) => all.map(([name, icon]) => ({ id: id(), type, name, icon, hidden: false }));
  return {
    categories: [...categories('EXPENSE', EXPENSE), ...categories('INCOME', INCOME)],
    payments: PAYMENTS.map(([name, kind]) => ({ id: id(), kind, name, hidden: false })),
    budgets: {}, // その月から続く予算。月 → 金額で、決めた月だけ
    oneTimeBudgets: {}, // その月だけの予算。月 → 金額
    fixedCosts: [],
    subscriptions: [],
    services: Object.entries(SERVICES).map(([name, plans]) => ({ id: id(), name, plans })),
    commute: null,
    lastBackup: null,
    phraseKept: false, // 合言葉をメモしたか
    paypay: { notice: true, skipped: [] }, // 月末に取り込みを知らせるか、入れないと決めた取引
    seen: [], // 見た案内
    newsRead: latestNews(), // どこまでニュースを読んだか
    announced: null, // 予算の80%と100%を知らせた日 { month, worry, over }
  };
}
