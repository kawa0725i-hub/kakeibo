// 日付と金額の表し方
export { addDays, addMonths, lastDay, monthOf, today } from './book/dates.js';

export function dayLabel(date) {
  const [y, m, d] = date.split('-').map(Number);
  return `${d}日（${'日月火水木金土'[new Date(y, m - 1, d).getDay()]}）`;
}

export const yen = (amount) => `${amount.toLocaleString('ja-JP')}円`;

/** 「１，２００円」なども数字にする。数字として読めなければ null。 */
export function parseAmount(text) {
  const plain = text.normalize('NFKC').replace(/[,\s円¥]/g, '');
  return /^\d+$/.test(plain) ? Number(plain) : null;
}

/** 12月22日 */
export const monthDay = (date) => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;

/** 2026年12月22日 */
export const fullDate = (date) => `${Number(date.slice(0, 4))}年${monthDay(date)}`;
