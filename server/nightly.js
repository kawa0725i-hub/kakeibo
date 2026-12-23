// 毎晩22時の処理。固定費とサブスクは暗号で読めないので、使う人のスマホが、アプリを開いたときに記録する

/** 期限が切れたログインの印と招待コードを片づける。 */
export async function runNightly(db) {
  const now = new Date().toISOString();
  await db.batch(['sessions', 'invites'].map((table) => db.prepare(`delete from ${table} where expires_at <= ?`).bind(now)));
}
