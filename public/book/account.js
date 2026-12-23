// IDとパスワード。記録の鍵は、スマホがでたらめに作った文字（secret）からできる。
// サーバーには、secret をパスワードの鍵と合言葉の鍵でそれぞれ暗号にしたものを置く。
// どちらか1つがあれば、記録を開ける。パスワードも合言葉も、そのままではサーバーに送らない
import { newSecret, plainId } from './code.js';
import { invalid } from './errors.js';
import { keyFrom, lock, slowKeyFrom, unlock } from './key.js';
import { newPhrase, readPhrase } from './phrase.js';
import { text, validate } from './validate.js';

const PASSWORD_LENGTH = 10;
const PASSWORD_TIMES = 600_000;
const PHRASE_TIMES = 2_000_000;

const plainPassword = (password) => password.normalize('NFKC');
const passwordKey = (id, password) => slowKeyFrom(plainPassword(password), `password ${plainId(id)}`, PASSWORD_TIMES);
const phraseKey = (id, phrase) => slowKeyFrom(readPhrase(phrase), `phrase ${plainId(id)}`, PHRASE_TIMES);

const id = text(50, { required: 'IDを入れてください', name: 'ID' });

function newPassword(value) {
  const password = text(100, { required: 'パスワードを決めてください', name: 'パスワード' })(value);
  const plain = plainPassword(password);
  if (plain.length < PASSWORD_LENGTH) throw invalid({ '': `${PASSWORD_LENGTH}文字以上にしてください` });
  if (/^\d+$/.test(plain) || new Set(plain).size < 5) throw invalid({ '': '当てられやすいので、ちがう文字も混ぜてください' });
  return password;
}

/** ここから下は、どれも send でサーバーに送り、記録の鍵を返す。 */
export async function login(send, value) {
  const input = validate({ id, password: text(100, { required: 'パスワードを入れてください', name: 'パスワード' }) }, value);
  const mine = await passwordKey(input.id, input.password);
  const { key } = await send('POST', '/login', { id: plainId(input.id), proof: mine.id });
  return keyFrom(await unlock(mine, 'key', key));
}

/** 新しく始める。startOver なら、前の記録を全部消して始め直す。 */
export async function join(send, { code, startOver, ...value }) {
  const input = validate({ id, password: newPassword }, value);
  const [secret, phrase] = [newSecret(), newPhrase()];
  return save(send, code, input, secret, {
    keyByPhrase: await lock(await phraseKey(input.id, phrase), 'key', secret),
    phrase: await lock(await keyFrom(secret), 'phrase', phrase),
    startOver,
  });
}

/** 合言葉で記録の鍵を開け、パスワードを決め直す。account は、招待コードを送って受け取ったもの。 */
export async function recover(send, { code, account, ...value }) {
  const input = validate({
    phrase: (words) => {
      if (!readPhrase(words ?? '')) throw invalid({ '': 'ひらがなの言葉を4つ、順番どおりに入れてください' });
      return words;
    },
    password: newPassword,
  }, value);
  const secret = await unlock(await phraseKey(account.id, input.phrase), 'key', account.keyByPhrase).catch(() => {
    throw invalid({ phrase: '合言葉がちがいます' });
  });
  return save(send, code, { id: account.id, password: input.password }, secret, account);
}

async function save(send, code, input, secret, { keyByPhrase, phrase, startOver = false }) {
  const mine = await passwordKey(input.id, input.password);
  await send('POST', '/account', {
    code, id: plainId(input.id), proof: mine.id, keyByPassword: await lock(mine, 'key', secret), keyByPhrase, phrase, startOver,
  });
  return keyFrom(secret);
}
