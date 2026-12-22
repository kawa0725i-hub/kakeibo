// がまぐちの表情と言葉を決める。画面のことは知らない
import { lastDay, monthOf, yen } from './format.js';

const WORRY = 0.8; // 毎晩の通知の「80%」と同じ
const GAUNT = 1.2;

/** mood は fat / happy / worry / angry / gaunt。rate は予算を使った割合で、体の太さに使う。 */
export function purseTalk({ month, today, spent, budget }) {
  if (!budget) {
    return { mood: 'happy', rate: 0.6, title: 'はじめまして！', text: '予算を決めると、あといくら使えるか教えるよ' };
  }
  const now = monthOf(today);
  const rate = spent / budget;
  const left = budget - spent;
  const over = rate >= GAUNT ? 'gaunt' : 'angry';

  if (month > now) {
    return { mood: 'fat', rate: 0.2, title: 'これからの月だよ', text: '予定の支払いも、先に入れておけるよ' };
  }
  if (month < now) {
    if (left < 0) {
      return { mood: over, rate, title: `${yen(-left)}オーバー！`, text: '何に使ったか、いっしょに見てみよう' };
    }
    return left / budget >= 0.2
      ? { mood: 'fat', rate: 0.25, title: `${yen(left)}のこったよ`, text: 'たくさん余って、まんまる！' }
      : { mood: 'happy', rate, title: `${yen(left)}のこったよ`, text: '予算の中におさまったね' };
  }

  if (rate >= GAUNT) {
    return { mood: over, rate, title: 'もう、げっそり…', text: `${yen(-left)}オーバー。今月はもう休ませて` };
  }
  if (rate >= 1) {
    return { mood: over, rate, title: 'つかいすぎ！！', text: left < 0 ? `${yen(-left)}オーバーだよ！` : 'ちょうど使いきったよ！' };
  }
  const days = Number(lastDay(month).slice(8)) - Number(today.slice(8)) + 1;
  const text = `あと${days}日、1日${yen(Math.floor(left / days))}までなら大丈夫`;
  if (rate >= WORRY) return { mood: 'worry', rate, title: '残りがへってきたよ', text };
  if (rate >= 0.5) return { mood: 'happy', rate, title: 'いいペース！', text };
  return { mood: 'fat', rate, title: 'おなかいっぱい！', text };
}
