// 人に見せない文字を作ったり、元に戻せない値に変えたりする

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 見まちがえやすい I O 0 1 は使わない

const toHex = (bytes) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

export const newToken = () => toHex(crypto.getRandomValues(new Uint8Array(32)));

/** ABCD-EFGH-JKLM の形。約100京通りあるので、当てずっぽうでは入れない。 */
export const newCode = () =>
  [...crypto.getRandomValues(new Uint8Array(12))].map((byte) => LETTERS[byte % LETTERS.length]).join('')
    .replace(/(.{4})(?=.)/g, '$1-');

export async function hash(value) {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}
