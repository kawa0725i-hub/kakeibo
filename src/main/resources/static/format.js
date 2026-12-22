// 日付と金額の表し方。日付は「2026-12-22」、月は「2026-12」の文字で扱う

const pad = (n) => String(n).padStart(2, '0');

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const monthOf = (date) => date.slice(0, 7);

export function addMonths(month, count) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + count, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function lastDay(month) {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${pad(new Date(y, m, 0).getDate())}`;
}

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

export function addDays(date, count) {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(y, m - 1, d + count);
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
}

/** 12月22日 */
export const monthDay = (date) => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;

/** 2026年12月22日 */
export const fullDate = (date) => `${Number(date.slice(0, 4))}年${monthDay(date)}`;
