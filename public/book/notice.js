// 毎晩の通知の文。金額が入るので、サーバーではなくスマホの中で作る
import { yen } from '../format.js';
import { addDays, addMonths, lastDay, monthOf, today } from './dates.js';
import { paypayNotice } from './paypay.js';
import { recordDue } from './recurring.js';
import { budgetOf, monthSummary } from './totals.js';
import { transactionsIn } from './transactions.js';

const WORRY = 0.8;
const TOP = 3; // 前の月よりふえたカテゴリを、いくつ出すか

/** 今日送る通知 { title, lines, screen }。screen は、押したときに開く画面。 */
export function noticeOf(book) {
  const now = today();
  const month = monthOf(now);
  const rows = transactionsIn(book, { from: `${month}-01`, to: lastDay(month) });
  const { expense } = monthSummary(book, month);
  const recorded = rows.filter((t) => t.date === now && ['FIXED_COST', 'SUBSCRIPTION'].includes(t.source));
  const isPaypayDay = now === lastDay(month) && paypayNotice.get(book);
  const tomorrow = book.settings.subscriptions.filter((s) => s.nextDate === addDays(now, 1));
  return {
    title: `今月の支出 ${yen(expense)}`,
    lines: [
      ...budgetLine(book, month, expense),
      ...(now.endsWith('-01') ? lastMonthLines(book, addMonths(month, -1)) : []),
      ...tomorrow.map((s) => `・明日 ${s.name}更新 ${yen(s.price)}`),
      ...recorded.map((t) => `・今日 ${t.shop} ${yen(t.amount)}を記録しました`),
      ...(isPaypayDay ? ['・今月も終わり。押して、PayPayを取り込もう'] : []),
    ],
    screen: isPaypayDay ? 'paypay' : 'home',
  };
}

/** 日が来た分を記録してから、今日の通知を作る。80%と100%の知らせは、月に1回だけにする。 */
export function makeNotice(book) {
  recordDue(book);
  const month = monthOf(today());
  const level = levelOf(book, month);
  const announced = announcedIn(book, month);
  if (level && !announced[level]) {
    // 一気に100%をこえたら、80%はもう知らせない
    book.settings.announced = { worry: today(), ...announced, month, [level]: today() };
  }
  return noticeOf(book);
}

const announcedIn = ({ settings }, month) => (settings.announced?.month === month ? settings.announced : {});

function levelOf(book, month) {
  const budget = budgetOf(book, month);
  const rate = budget ? monthSummary(book, month).expense / budget : 0;
  return rate >= 1 ? 'over' : rate >= WORRY ? 'worry' : null;
}

function budgetLine(book, month, expense) {
  const budget = budgetOf(book, month);
  if (!budget) return [];
  const left = budget - expense;
  const level = levelOf(book, month);
  // 知らせた日のうちは同じ文にする。スマホを2台使っていても、両方に出る
  const isNew = level && [undefined, today()].includes(announcedIn(book, month)[level]);
  const rest = left < 0 ? `${yen(-left)}オーバー` : `残り ${yen(left)}`;
  if (level === 'over' && isNew) return [`予算に達しました（${rest}）`];
  if (level === 'worry' && isNew) return [`残り予算 ${yen(left)}です。予算の80%をこえました`];
  return [left < 0 ? `予算を${rest}` : `予算の${rest}`];
}

function lastMonthLines(book, month) {
  const { expense, previousExpense, categories } = monthSummary(book, month);
  if (!expense) return [];
  const change = expense - previousExpense;
  const compared = previousExpense && change ? `（その前の月より${yen(Math.abs(change))}${change > 0 ? '多い' : '少ない'}）` : '';
  const name = (id) => book.settings.categories.find((c) => c.id === id)?.name;
  const more = previousExpense ? categories.map((c) => ({ name: name(c.categoryId), amount: c.expense - c.previousExpense }))
    .filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, TOP) : [];
  return [
    `・先月の支出 ${yen(expense)}${compared}`,
    ...(more.length ? [`・ふえたもの：${more.map((c) => `${c.name} +${yen(c.amount)}`).join('、')}`] : []),
  ];
}
