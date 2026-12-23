// 入力された内容を確かめる。決まりは「値を受け取り、整えた値を返す。だめなら invalid を投げる」関数
import { isDate } from './dates.js';
import { AppError, invalid, unreadable } from './errors.js';

const fail = (message) => {
  throw invalid({ '': message });
};

/** rules は「項目の名前 → 決まり」。決まりのない項目と、決まりが undefined を返した項目は捨てる。 */
export function validate(rules, input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) throw unreadable();
  const result = {};
  const fields = {};
  for (const [name, rule] of Object.entries(rules)) {
    try {
      const value = rule(input[name]);
      if (value !== undefined) result[name] = value;
    } catch (e) {
      if (!(e instanceof AppError) || !Object.keys(e.fields).length) throw e;
      for (const [inner, message] of Object.entries(e.fields)) fields[name + inner] = message;
    }
  }
  if (Object.keys(fields).length) throw invalid(fields);
  return result;
}

/** 前後の空白を取った文字。required がなければ、空でもよい。 */
export const text = (max, { required, name = '名前' } = {}) => (value) => {
  if (value != null && typeof value !== 'string') throw unreadable();
  const trimmed = (value ?? '').trim();
  if (required && !trimmed) fail(required);
  if (trimmed.length > max) fail(`${name}は${max}文字までです`);
  return trimmed;
};

export const money = (name = '金額', max = 999_999_999) => (value) => {
  if (value == null) fail(`${name}を入れてください`);
  if (!Number.isInteger(value)) throw unreadable();
  if (value < 1) fail(`${name}は1円以上にしてください`);
  if (value > max) fail(`${name}が大きすぎます`);
  return value;
};

export const oneOf = (values, message) => (value) => (values.includes(value) ? value : fail(message));

export const date = (message) => (value) => {
  if (value == null) fail(message);
  if (!isDate(value)) throw unreadable();
  return value;
};

/** ほかのもののID。 */
export const id = (message) => (value) => (typeof value === 'string' && value ? value : fail(message));
export const optionalId = (value) => (typeof value === 'string' && value ? value : null);

/** 同じ形のものの並び。まちがいは items[0].name のような名前で返す。 */
export const list = (rules, { required, max, tooMany }) => (values) => {
  if (!Array.isArray(values) || !values.length) fail(required);
  if (values.length > max) fail(tooMany);
  const fields = {};
  const result = values.map((value, i) => {
    try {
      return validate(rules, value);
    } catch (e) {
      if (!Object.keys(e.fields ?? {}).length) throw e;
      for (const [name, message] of Object.entries(e.fields)) fields[`[${i}].${name}`] = message;
    }
  });
  if (Object.keys(fields).length) throw invalid(fields);
  return result;
};
