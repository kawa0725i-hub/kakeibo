// でたらめな文字を作ったり、入れられた文字の違いをそろえたりする

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 見まちがえやすい I O 0 1 は使わない

/** 招待コードのような、書き写せる文字。4文字ずつ区切る。1文字につき32通りある。 */
export const newCode = (length) =>
  [...crypto.getRandomValues(new Uint8Array(length))].map((byte) => LETTERS[byte % LETTERS.length]).join('')
    .replace(/(.{4})(?=.)/g, '$1-');

/** 大文字と小文字、全角と半角、線や空白の違いをなくす。スマホで入れると、自動で変わることがあるため。 */
export const plainCode = (code) => code.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** ログインに使うID。「Yui」と「ｙｕｉ」を同じにする。 */
export const plainId = (id) => id.normalize('NFKC').toLowerCase().replace(/\s/g, '');

export const toHex = (bytes) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** 人は使わない、当てられない文字。 */
export const newSecret = () => toHex(crypto.getRandomValues(new Uint8Array(32)));
