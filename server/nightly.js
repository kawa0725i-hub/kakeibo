// 毎晩22時の処理。記録は暗号で読めないので、固定費の記録や通知の文は、合図を受け取ったスマホが作る
import { sendToAll } from './push.js';

export async function runNightly(db) {
  // 期限が切れたログインの印と招待コードを片づける。通知の送り先も一緒に消える
  const now = new Date().toISOString();
  await db.batch(['sessions', 'invites'].map((table) => db.prepare(`delete from ${table} where expires_at <= ?`).bind(now)));
  await sendToAll(db);
}
