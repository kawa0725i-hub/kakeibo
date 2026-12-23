// 人に見せない文字を、元に戻せない値に変える
import { toHex } from '../public/book/code.js';

export async function hash(value) {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}
