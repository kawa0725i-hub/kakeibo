// がまぐちの表情と言葉を決める。画面のことは知らない
import { lastDay, monthOf, yen } from './format.js';

const WORRY = 0.8; // 毎晩の通知の「80%」と同じ
const GAUNT = 1.2;
const BIG_BUY = 0.1; // 1件で予算の10%以上なら、大きい買い物
const EVENING = 18; // 「今日はノーマネー！」を言い始める時刻
const SILENT_DAYS = 3;

const dayOf = (date) => Number(date.slice(8));

/**
 * mood は fat / happy / worry / angry / gaunt。rate は予算を使った割合で、体の太さに使う。
 * rows は表示中の月の明細、hour は今の時刻（0〜23）。
 */
export function purseTalk({ month, today, hour, rows, budget }) {
  if (!budget) {
    return { mood: 'happy', rate: 0.6, title: '予算、決めよ？', text: '決めると、あといくら使えるか教えるよ' };
  }
  const now = monthOf(today);
  const spent = rows.reduce((total, t) => total + (t.type === 'EXPENSE' ? t.amount : 0), 0);
  const rate = spent / budget;
  const left = budget - spent;
  const over = rate >= GAUNT ? 'gaunt' : 'angry';

  if (month > now) {
    return { mood: 'fat', rate: 0.2, title: 'これからの月だよ', text: '予定の支払いも、先に入れておけるよ' };
  }
  if (month < now) {
    if (left < 0) {
      return { mood: over, rate, title: '反省会しよっか', text: `${yen(-left)}オーバー。何に使ったか、いっしょに見てみよう` };
    }
    return left / budget >= 0.2
      ? { mood: 'fat', rate: 0.25, title: '天才じゃん！', text: `${yen(left)}のこったよ。たくさん余って、まんまる！` }
      : { mood: 'happy', rate, title: '天才じゃん！', text: `${yen(left)}のこったよ。予算の中におさまったね` };
  }

  if (rate >= GAUNT) {
    return { mood: over, rate, title: '中身、空気だけ…', text: `${yen(-left)}オーバー。今月はもう休ませて` };
  }
  if (rate >= 1) {
    return { mood: over, rate, title: '話が違うじゃん！', text: left < 0 ? `${yen(-left)}オーバー！` : 'ちょうど使いきったよ！' };
  }
  const days = dayOf(lastDay(month)) - dayOf(today) + 1;
  const text = `あと${days}日、1日${yen(Math.floor(left / days))}までなら大丈夫`;
  if (rate >= WORRY) return { mood: 'worry', rate, title: 'それ、ほんとにいる？', text };

  const title = specialTitle({ today, hour, rows, budget });
  return rate >= 0.5
    ? { mood: 'happy', rate, title: title ?? 'いい感じじゃん！', text }
    : { mood: 'fat', rate, title: title ?? 'この重み、しあわせ', text };
}

/** その日だけの特別な言葉。なければ undefined。上にあるものほど優先する。 */
function specialTitle({ today, hour, rows, budget }) {
  const day = dayOf(today);
  const todays = rows.filter((t) => t.date === today);
  const expenses = todays.filter((t) => t.type === 'EXPENSE');

  if (todays.some((t) => t.type === 'INCOME')) return day % 2 ? 'ごちそうだ〜！' : 'おかえり、お金！';
  if (expenses.some((t) => t.amount >= budget * BIG_BUY)) return 'おおっ、いったね！？';
  if (day <= 3) return '新しい月だ！';

  // 先の日付で入れた予定は数えない。今月の記録がなければ、月の初めから数える
  const lastRecorded = Math.max(0, ...rows.filter((t) => t.date <= today).map((t) => dayOf(t.date)));
  if (day - lastRecorded >= SILENT_DAYS) return 'わすれてない？';
  if (hour >= EVENING && !expenses.length) return '今日はノーマネー！';
}
