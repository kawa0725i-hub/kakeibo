// 日付は 2026-12-22、月は 2026-12 の形の文字で扱う

const JAPAN = 9 * 60 * 60 * 1000; // 日本は世界標準時より9時間早い

export const today = () => new Date(Date.now() + JAPAN).toISOString().slice(0, 10);

export const monthOf = (date) => date.slice(0, 7);

export const isDate = (text) => {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  // 2月30日のような日は、3月に直されて元の文字と変わる
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
};

export const isMonth = (text) => typeof text === 'string' && isDate(`${text}-01`);

export function addMonths(month, count) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
}

export function addDays(date, count) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + count)).toISOString().slice(0, 10);
}

/** その月の day 日。その日がない月は、最後の日。 */
export function dateIn(month, day) {
  const [year, number] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

export const lastDay = (month) => dateIn(month, 31);
