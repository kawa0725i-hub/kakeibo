// 鍵を作り、中身を暗号にしたり元に戻したりする
import { toHex } from './code.js';

const IV_LENGTH = 12;

const bytesOf = (text) => new TextEncoder().encode(text);

/**
 * 当てられない文字から、鍵を作る。同じ文字からは、いつも同じ鍵ができる。
 * id は、正しい鍵かどうかを確かめるための印で、サーバーにも送る。ここから鍵や、もとの文字はわからない。
 */
export async function keyFrom(secret) {
  const source = await crypto.subtle.importKey('raw', bytesOf(secret), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const way = (use) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: bytesOf(`kakeibo ${use}`) });
  const [id, box] = await Promise.all([
    crypto.subtle.deriveBits(way('id'), source, 128),
    crypto.subtle.deriveKey(way('box'), source, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  ]);
  return { id: toHex(new Uint8Array(id)), box };
}

/**
 * パスワードや合言葉のような、当てられるかもしれない文字から鍵を作る。
 * わざと計算を times 回くり返して、次々に試して当てることをむずかしくする。salt を混ぜるので、人ごとにちがう鍵になる。
 */
export async function slowKeyFrom(text, salt, times) {
  const source = await crypto.subtle.importKey('raw', bytesOf(text), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytesOf(`kakeibo ${salt}`), iterations: times }, source, 256);
  return keyFrom(toHex(new Uint8Array(bits)));
}

/** 縮めてから暗号にする。name を混ぜるので、別の箱と入れ替えられても気づける。 */
export async function lock(key, name, value) {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const small = await pass(bytesOf(JSON.stringify(value)), new CompressionStream('deflate-raw'));
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytesOf(name) }, key.box, small);
  return toBase64(new Uint8Array([...iv, ...new Uint8Array(locked)]));
}

export async function unlock(key, name, data) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const small = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.subarray(0, IV_LENGTH), additionalData: bytesOf(name) }, key.box, bytes.subarray(IV_LENGTH));
  return JSON.parse(new TextDecoder().decode(await pass(small, new DecompressionStream('deflate-raw'))));
}

const pass = (bytes, stream) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();

function toBase64(bytes) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
