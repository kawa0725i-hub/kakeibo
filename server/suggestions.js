// 目安箱。残すのは、書いた内容と日付だけ。だれが書いたかは、表にもログにも残さない
import { today } from '../public/book/dates.js';
import { AppError, notFound } from '../public/book/errors.js';
import { text, validate } from '../public/book/validate.js';

const MAX_A_DAY = 30; // いたずらでいっぱいにならないように。だれが何回書いたかはわからないので、全員を合わせて数える

async function send({ db, body }) {
  const { message } = validate({ message: text(500, { required: '内容を書いてください', name: '内容' }) }, await body());
  const { meta } = await db.prepare(`
    insert into suggestions (id, day, message)
    select ?1, ?2, ?3 where (select count(*) from suggestions where day = ?2) < ?4`)
    .bind(crypto.randomUUID(), today(), message, MAX_A_DAY).run();
  if (!meta.changes) throw new AppError(429, '今日はもういっぱいです。明日、もう一度送ってください');
}

/** 新しい日から並べる。同じ日の中の順番は、書いた順ではない。 */
async function list({ db }) {
  const { results } = await db.prepare('select id, day, message from suggestions order by day desc, id').all();
  return results;
}

async function remove({ db, params }) {
  const { meta } = await db.prepare('delete from suggestions where id = ?').bind(params.id).run();
  if (!meta.changes) throw notFound('この意見は見つかりません');
}

export const suggestionRoutes = [
  ['POST', '/api/suggestions', send],
];

/** 読めるのは管理者だけ。 */
export const suggestionAdminRoutes = [
  ['GET', '/api/admin/suggestions', list],
  ['DELETE', '/api/admin/suggestions/:id', remove],
];
