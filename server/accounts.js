// 招待コードを使って、IDとパスワードを決める。忘れたときに決め直すのも、ここで行う
import { plainCode, plainId } from '../public/book/code.js';
import { AppError, invalid, unreadable } from '../public/book/errors.js';
import { text, validate } from '../public/book/validate.js';
import { hash } from './secrets.js';
import { newSession, setCookie } from './sessions.js';
import { createUser } from './users.js';

const ADMIN_CODE_LENGTH = 20;

/** 招待コードが使えるか確かめて、誰のものかを返す。もう始めている人なら、合言葉がないと開けない記録の鍵も返す。 */
async function check(context) {
  const { userId, name } = await findByCode(context, (await context.body())?.code);
  return { name, account: await findAccount(context.db, userId) };
}

/** IDとパスワードを保存して、ログインする。前からログインしていた機械は、ログインし直しになる。 */
async function save(context) {
  const { db } = context;
  const input = await context.body() ?? {};
  const { userId } = await findByCode(context, input.code);
  if (!isAccount(input)) throw unreadable();
  const known = await findAccount(db, userId);
  // 前の鍵を知らないまま上書きすると、記録を開けなくなる
  if (known && !input.startOver && (known.id !== input.id || known.keyByPhrase !== input.keyByPhrase)) {
    throw new AppError(409, 'もう始めています。招待コードを、もう一度入れ直してください');
  }
  const owner = await db.prepare('select user_id from accounts where login_id = ?').bind(input.id).first('user_id');
  if (owner && owner !== userId) throw invalid({ id: 'このIDは、ほかの人が使っています。別のIDにしてください' });

  const { token, statement } = await newSession(db, userId);
  await db.batch([
    db.prepare(`
      insert into accounts (user_id, login_id, proof_hash, key_by_password, key_by_phrase, phrase) values (?, ?, ?, ?, ?, ?)
      on conflict (user_id) do update set login_id = excluded.login_id, proof_hash = excluded.proof_hash,
        key_by_password = excluded.key_by_password, key_by_phrase = excluded.key_by_phrase, phrase = excluded.phrase,
        misses = 0, wait_until = null`)
      .bind(userId, input.id, await hash(input.proof), input.keyByPassword, input.keyByPhrase, input.phrase),
    ...(input.startOver ? [db.prepare('delete from books where user_id = ?').bind(userId)] : []), // 箱も一緒に消える
    ...['invites', 'sessions'].map((table) => db.prepare(`delete from ${table} where user_id = ?`).bind(userId)),
    statement,
  ]);
  return new Response(null, { status: 204, headers: { 'Set-Cookie': setCookie(token) } });
}

/** 合言葉を見る画面のため。記録の鍵がないと開けない。 */
const getPhrase = async ({ db, userId }) => ({ phrase: (await findAccount(db, userId)).phrase });

const findAccount = (db, userId) => db.prepare(
  'select login_id as id, key_by_phrase as keyByPhrase, phrase from accounts where user_id = ?').bind(userId).first();

async function findByCode({ db, env }, value) {
  const input = validate({ code: text(100, { required: 'コードを入れてください', name: 'コード' }) }, { code: value });
  const code = plainCode(input.code);
  const found = await findAdmin(db, env, code) ?? await db.prepare(`
    select u.id as userId, u.name from invites i join users u on u.id = i.user_id where i.code_hash = ? and i.expires_at > ?`)
    .bind(await hash(code), new Date().toISOString()).first();
  if (!found) throw invalid({ code: 'コードがちがうか、期限が切れています' });
  return found;
}

/** 管理者のコードは、Cloudflare の設定に自分で入れたもの。何度でも使える。初めて使ったときに、管理者を登録する。 */
async function findAdmin(db, env, code) {
  if (!env.ADMIN_CODE) return null;
  const adminCode = plainCode(env.ADMIN_CODE);
  if (adminCode.length < ADMIN_CODE_LENGTH) {
    console.error(`ADMIN_CODE が短すぎるので使えません。英数字で${ADMIN_CODE_LENGTH}文字以上にしてください`);
    return null;
  }
  if (await hash(code) !== await hash(adminCode)) return null;
  const known = await db.prepare('select id as userId, name from users where admin = 1').first();
  if (known) return known;
  const user = { id: crypto.randomUUID(), name: '管理者', admin: true };
  await createUser(db, user).run();
  return { userId: user.id, name: user.name };
}

const isAccount = ({ id, proof, keyByPassword, keyByPhrase, phrase }) =>
  typeof id === 'string' && id && id.length <= 50 && id === plainId(id) && /^[0-9a-f]{32}$/.test(proof)
  && [keyByPassword, keyByPhrase, phrase].every((x) => typeof x === 'string' && /^[\w+/]{1,1000}=*$/.test(x));

/** ログインしていなくても使える。 */
export const joinRoutes = [
  ['POST', '/api/invite', check],
  ['POST', '/api/account', save],
];

export const accountRoutes = [['GET', '/api/account', getPhrase]];
