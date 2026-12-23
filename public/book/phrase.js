// 合言葉。パスワードを忘れたときに、記録を元に戻すためのもの。ひらがなの言葉を4つ並べる
import { WORDS } from './words.js';

const COUNT = 4; // 約1兆通り。当てにくくするため、鍵を作る計算はパスワードより長くする

export const newPhrase = () =>
  [...crypto.getRandomValues(new Uint16Array(COUNT))].map((n) => WORDS[n % WORDS.length]).join(' ');

/** カタカナはひらがなにし、区切りは取る。4つの言葉として読めなければ null。 */
export function readPhrase(text) {
  const plain = text.normalize('NFKC')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[-‐-―−~〜]/g, 'ー').replace(/[^ぁ-んー]/g, '');
  return isPhrase(plain, COUNT) ? plain : null;
}

const isPhrase = (text, count) =>
  (count === 0 ? text === '' : WORDS.some((word) => text.startsWith(word) && isPhrase(text.slice(word.length), count - 1)));
