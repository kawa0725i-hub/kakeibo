// 画面に知らせるエラー。message は画面にそのまま出す。サーバーでも、スマホの中でも使う

/** status は、サーバーの返事の番号と同じ意味。つながらなかったときは 0。 */
export class AppError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    Object.assign(this, { status, fields });
  }
}

/** 入力の内容が正しくないとき。fields は「項目の名前 → メッセージ」。 */
export const invalid = (fields) => new AppError(400, '入力を確認してください', fields);

/** 探しているものがないとき。 */
export const notFound = (message) => new AppError(404, message);

export const unreadable = () => new AppError(400, '送られた内容を読み取れませんでした');
