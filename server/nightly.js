// 毎晩22時の処理
import { today } from './dates.js';
import { recordDue } from './recurring.js';

export async function runNightly(db) {
  const { results: users } = await db.prepare("select id from users where status = 'ACTIVE' order by created_at, id").all();
  for (const { id } of users) {
    try {
      await recordDue(db, id, today());
    } catch (e) {
      // 1人分が失敗しても、ほかの人の分は続ける。抜けた分は、次の夜にもう一度行う
      console.error('固定費とサブスクを記録できませんでした', id, e);
    }
  }
  await db.prepare('delete from sessions where expires_at <= ?').bind(new Date().toISOString()).run();
}
