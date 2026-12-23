// 明細を、表計算ソフトで開ける CSV で書き出す
import { readPeriod } from './transactions.js';

const HEADER = '日付,種別,金額,カテゴリ,店名,支払い方法,メモ';
const BOM = '\uFEFF'; // これがないと、Excel で文字化けする

async function exportCsv({ db, userId, query }) {
  const { results } = await db.prepare(`
    select t.date, t.type, t.amount, c.name as category, t.shop, p.name as payment, t.memo
    from transactions t
    join categories c on c.user_id = t.user_id and c.id = t.category_id
    left join payment_methods p on p.user_id = t.user_id and p.id = t.payment_method_id
    where t.user_id = ? and t.deleted_at is null and t.date between ? and ? order by t.date, t.created_at, t.id`)
    .bind(userId, ...readPeriod(query)).all();
  const lines = results.map((t) => [
    t.date, t.type === 'INCOME' ? '収入' : '支出', t.amount, text(t.category), text(t.shop), text(t.payment ?? ''),
    text(t.memo),
  ].join(','));
  return new Response(`${BOM}${[HEADER, ...lines].join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="kakeibo.csv"',
      'Cache-Control': 'no-store',
    },
  });
}

/** = や + で始まる文字は、開いたときに計算式として動かないように ' をつける。 */
const text = (value) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;

export const csvRoutes = [['GET', '/api/export/transactions.csv', exportCsv]];
