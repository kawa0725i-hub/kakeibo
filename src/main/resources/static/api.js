// サーバーとのやりとり

/** サーバーがエラーを返したとき。fields は「項目の名前 → メッセージ」。 */
export class ApiError extends Error {
  constructor(message, fields = {}) {
    super(message);
    this.fields = fields;
  }
}

async function request(method, path, body) {
  let response;
  try {
    response = await fetch('/api' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('サーバーにつながりません。少し待ってから、もう一度試してください');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(data?.message ?? 'うまくいきませんでした。もう一度試してください', data?.fields);
  }
  return data;
}

const path = (t) => `/transactions/${t.date}/${encodeURIComponent(t.id)}`;

export const api = {
  categories: () => request('GET', '/categories'),
  paymentMethods: () => request('GET', '/payment-methods'),
  transactions: (from, to) => request('GET', `/transactions?from=${from}&to=${to}`),
  add: (input) => request('POST', '/transactions', input),
  /** まだ決めていなければ null。 */
  budget: async (month) => (await request('GET', `/budgets/${month}`)).amount,
  /** その月からの予算を決める。前の月の予算は変わらない。 */
  saveBudget: (month, amount) => request('PUT', `/budgets/${month}`, { amount }),
  /** before は変更する前の明細。日付を変えるときも、元の日付で探す。 */
  update: (before, input) => request('PUT', path(before), input),
  remove: (transaction) => request('DELETE', path(transaction)),
};
