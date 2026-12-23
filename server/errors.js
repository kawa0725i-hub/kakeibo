// 画面に知らせるエラー。message は画面にそのまま出す

export class HttpError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    Object.assign(this, { status, fields });
  }
}

/** 入力の内容が正しくないとき。fields は「項目の名前 → メッセージ」。 */
export const invalid = (fields) => new HttpError(400, '入力を確認してください', fields);

/** 探しているものがないとき。ほかの人のものを開こうとしたときも、同じ扱いにする。 */
export const notFound = (message) => new HttpError(404, message);

export const unreadable = () => new HttpError(400, '送られた内容を読み取れませんでした');
