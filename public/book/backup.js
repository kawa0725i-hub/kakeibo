// 自分のデータを、ファイルに保存したり元に戻したりする。ファイルの中身は暗号にしない
import { categoryRules, paymentRules } from './choices.js';
import { commuteRules } from './commute.js';
import { isMonth, monthOf, today } from './dates.js';
import { AppError, invalid } from './errors.js';
import { fixedCostRules, recordDue, subscriptionRules } from './recurring.js';
import { serviceRules } from './services.js';
import { checkChoices, transactionRules } from './transactions.js';
import { id, money, text, validate } from './validate.js';

const APP = 'kakeibo';
const VERSION = 2; // 1 は、サーバーで計算していたころの形

/** ファイルの中身を返し、保存した日を覚えておく。 */
export function makeBackup(book) {
  const { lastBackup, phraseKept, announced, seen, newsRead, ...settings } = book.settings;
  book.settings.lastBackup = today();
  return {
    app: APP, version: VERSION, savedOn: today(), settings,
    transactions: book.months().flatMap((month) => book.month(month)),
  };
}

/** 今のデータを全部消して、ファイルの中身に入れ替える。1つでもおかしければ、何も変えない。 */
export function restore(book, backup) {
  if (backup?.app !== APP || !Number.isInteger(backup.version)) {
    throw invalid({ file: '家計簿のバックアップではないようです' });
  }
  if (backup.version !== VERSION) throw invalid({ file: 'ちがう版の家計簿で保存したファイルなので、戻せません' });
  const { settings, transactions } = check(backup);
  for (const month of [...book.months(), ...transactions.map((t) => monthOf(t.date))]) book.replace(month, []);
  for (const t of transactions) book.month(monthOf(t.date)).push(t);
  const { lastBackup, phraseKept, announced = null, seen = [], newsRead } = book.settings;
  book.replace('settings', { ...settings, lastBackup, phraseKept, announced, seen, newsRead });
  recordDue(book);
}

const flag = (value) => (typeof value === 'boolean' ? value : fail());
const month = (value) => (isMonth(value) ? value : fail());
const optionalTime = (value) => (value == null ? null : text(30)(value));
const nullable = (rules) => (value) => (value === null ? null : validate(rules, value));

/** id が重なっていない並び。 */
const all = (rules) => (values) => {
  if (!Array.isArray(values)) fail();
  const result = values.map((value) => validate({ id: id('IDがありません'), ...rules }, value));
  if (new Set(result.map((x) => x.id)).size !== result.length) fail();
  return result;
};

const budgets = (value) => {
  if (value === null || typeof value !== 'object') fail();
  return Object.fromEntries(Object.entries(value).map(([key, amount]) => [month(key), money()(amount)]));
};

/** 前の版で保存したファイルには、ないもの。 */
const optional = (rule) => (value) => (value == null ? undefined : rule(value));
const texts = (values) => (Array.isArray(values) && values.every((x) => typeof x === 'string') ? values : fail());

const settingsRules = {
  categories: all({ ...categoryRules, hidden: flag }),
  payments: all({ ...paymentRules, hidden: flag }),
  budgets,
  oneTimeBudgets: optional(budgets),
  fixedCosts: all({ ...fixedCostRules, lastMonth: month }),
  subscriptions: all({ ...subscriptionRules, renewalDay: fixedCostRules.day }),
  services: all(serviceRules),
  commute: nullable(commuteRules),
  paypay: optional((value) => validate({ notice: flag, skipped: texts }, value)),
};

const recordRules = {
  ...transactionRules, source: text(20, { required: '登録元がありません' }),
  createdAt: text(30, { required: '登録した日時がありません' }), deletedAt: optionalTime,
  paypay: optional(text(200)), time: optional(text(5)),
};

/** 決まりにないものが混ざっていれば取り除き、整えた中身を返す。 */
function check(backup) {
  try {
    const settings = validate(settingsRules, backup.settings);
    const transactions = all(recordRules)(backup.transactions);
    for (const t of transactions) checkChoices({ settings }, t.type, t);
    for (const x of [...settings.fixedCosts, ...settings.subscriptions, ...(settings.commute ? [settings.commute] : [])]) {
      checkChoices({ settings }, 'EXPENSE', x);
    }
    return { settings, transactions };
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    throw invalid({ file: 'ファイルの中身を読み取れませんでした。今の記録は変わっていません' });
  }
}

function fail() {
  throw invalid({ '': '正しくない値です' });
}
