// 固定費とサブスク。日が来ていたら、アプリを開いたときに明細に記録する
import { addMonths, dateIn, monthOf, today } from './dates.js';
import { invalid, notFound } from './errors.js';
import { checkChoices, insertTransaction } from './transactions.js';
import { date, id, list, money, oneOf, optionalId, text, validate } from './validate.js';

const choices = { categoryId: id('カテゴリを選んでください'), paymentMethodId: optionalId };

export const fixedCostRules = {
  name: text(50, { required: '名前を入れてください' }),
  amount: money(),
  day: (value) => {
    if (!Number.isInteger(value) || value < 1 || value > 31) throw invalid({ '': '日を選んでください' });
    return value;
  },
  ...choices,
};

export const subscriptionRules = {
  name: text(50, { required: '名前を入れてください' }),
  plan: text(50, { name: 'プラン' }),
  price: money('料金'),
  cycle: oneOf(['MONTHLY', 'YEARLY'], '払い方を選んでください'),
  nextDate: date('次の更新日を入れてください'),
  ...choices,
};

/** 自分で入れる更新日は、今日から2年以内。 */
const inputRules = {
  ...subscriptionRules,
  nextDate: (value) => {
    const next = subscriptionRules.nextDate(value);
    const now = today();
    if (next < now || next > dateIn(addMonths(monthOf(now), 24), Number(now.slice(8)))) {
      throw invalid({ '': '次の更新日は、今日から2年以内の日にしてください' });
    }
    return next;
  },
};

/** 今日までの分を記録する。しばらく開いていなくて抜けた分も、全部足す。 */
export function recordDue(book) {
  for (const fixedCost of book.settings.fixedCosts) recordFixedCost(book, fixedCost);
  for (const subscription of book.settings.subscriptions) recordSubscription(book, subscription);
}

function recordFixedCost(book, fixedCost) {
  const { name, amount, day, categoryId, paymentMethodId } = fixedCost;
  for (let month = addMonths(fixedCost.lastMonth, 1); dateIn(month, day) <= today(); month = addMonths(month, 1)) {
    record(book, 'FIXED_COST', { date: dateIn(month, day), amount, categoryId, paymentMethodId, shop: name, memo: '' });
    fixedCost.lastMonth = month;
  }
}

function recordSubscription(book, subscription) {
  const { name, plan, price, cycle, renewalDay, categoryId, paymentMethodId } = subscription;
  while (subscription.nextDate <= today()) {
    record(book, 'SUBSCRIPTION',
      { date: subscription.nextDate, amount: price, categoryId, paymentMethodId, shop: name, memo: plan });
    // 31日の契約は、2月28日の次が3月31日になる
    subscription.nextDate = dateIn(addMonths(monthOf(subscription.nextDate), cycle === 'YEARLY' ? 12 : 1), renewalDay);
  }
}

const record = (book, source, { date: on, ...rest }) =>
  insertTransaction(book, { date: on, type: 'EXPENSE', ...rest }, source);

const sortBy = (...keys) => (a, b) => {
  const key = keys.find((k) => a[k] !== b[k]);
  return key ? (a[key] < b[key] ? -1 : 1) : 0;
};

export const fixedCosts = {
  list: ({ settings }) => [...settings.fixedCosts].sort(sortBy('day', 'name', 'id')),

  /** lastMonth は、最後に記録した月。今月の日がもう過ぎていれば、来月から記録する。 */
  add(book, value) {
    const input = checked(book, fixedCostRules, value);
    const month = monthOf(today());
    const lastMonth = dateIn(month, input.day) < today() ? month : addMonths(month, -1);
    book.settings.fixedCosts.push({ id: crypto.randomUUID(), ...input, lastMonth });
    recordDue(book);
  },

  update(book, { id: wanted, input }) {
    Object.assign(find(book.settings.fixedCosts, wanted, '固定費'), checked(book, fixedCostRules, input));
    recordDue(book);
  },

  /** これから先は記録しない。前に記録した分は残る。 */
  remove: ({ settings }, wanted) => drop(settings.fixedCosts, wanted, '固定費'),
};

export const subscriptions = {
  list: ({ settings }) => [...settings.subscriptions].sort(sortBy('nextDate', 'name', 'id')),

  /** まとめて追加する。1つでも正しくなければ、どれも追加しない。 */
  add(book, value) {
    const { items } = validate({
      items: list(inputRules, { required: 'サービスを選んでください', max: 30, tooMany: '1回に追加できるのは30件までです' }),
    }, value);
    for (const input of items) {
      checkChoices(book, 'EXPENSE', input);
      book.settings.subscriptions.push({ id: crypto.randomUUID(), ...input, renewalDay: Number(input.nextDate.slice(8)) });
    }
    recordDue(book);
  },

  update(book, { id: wanted, input: value }) {
    const input = checked(book, inputRules, value);
    const current = find(book.settings.subscriptions, wanted, 'サブスク');
    // 日付を変えていなければ、もともとの「31日」などを忘れない
    const renewalDay = input.nextDate === current.nextDate ? current.renewalDay : Number(input.nextDate.slice(8));
    Object.assign(current, input, { renewalDay });
    recordDue(book);
  },

  /** 解約した。 */
  remove: ({ settings }, wanted) => drop(settings.subscriptions, wanted, 'サブスク'),
};

function checked(book, rules, value) {
  const input = validate(rules, value);
  checkChoices(book, 'EXPENSE', input);
  return input;
}

function find(all, wanted, kind) {
  const found = all.find((x) => x.id === wanted);
  if (!found) throw notFound(`この${kind}は見つかりません。もうやめたものかもしれません`);
  return found;
}

const drop = (all, wanted, kind) => {
  all.splice(all.indexOf(find(all, wanted, kind)), 1);
};
