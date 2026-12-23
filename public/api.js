// サーバーとのやりとり

/** サーバーがエラーを返したとき。fields は「項目の名前 → メッセージ」。status は、つながらなかったときはない。 */
export class ApiError extends Error {
  constructor(message, fields = {}, status) {
    super(message);
    Object.assign(this, { fields, status });
  }
}

async function send(method, path, body) {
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
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(data?.message ?? 'うまくいきませんでした。もう一度試してください', data?.fields, response.status);
  }
  return response;
}

async function request(method, path, body) {
  const text = await (await send(method, path, body)).text();
  return text ? JSON.parse(text) : null;
}

/** ファイルとして受け取る。 */
const download = async (path) => (await send('GET', path)).blob();

/** 一覧、追加、変更、削除がそろっているもの。 */
const collection = (path) => ({
  list: () => request('GET', path),
  add: (input) => request('POST', path, input),
  update: (id, input) => request('PUT', `${path}/${encodeURIComponent(id)}`, input),
  remove: (id) => request('DELETE', `${path}/${encodeURIComponent(id)}`),
  reorder: (ids) => request('PUT', `${path}/order`, ids),
});

const path = (t) => `/transactions/${t.date}/${encodeURIComponent(t.id)}`;

export const api = {
  /** ログインしている人の name と admin。 */
  me: () => request('GET', '/me'),
  login: (code) => request('POST', '/login', { code }),
  logout: () => request('POST', '/logout'),
  /** 使う人の管理。管理者だけが使える。 */
  users: {
    list: () => request('GET', '/admin/users'),
    /** 人を足す。招待コードが返る。 */
    add: (name) => request('POST', '/admin/users', { name }),
    newCode: (id) => request('POST', `/admin/users/${id}/code`),
    stop: (id) => request('POST', `/admin/users/${id}/stop`),
    remove: (id) => request('DELETE', `/admin/users/${id}`),
  },
  categories: collection('/categories'),
  payments: collection('/payment-methods'),
  fixedCosts: collection('/fixed-costs'),
  /** 追加だけは { items: [...] } で、まとめて送る。 */
  subscriptions: collection('/subscriptions'),
  services: collection('/services'),
  /** 会社までの交通費。決めていなければ get は null。 */
  commute: {
    get: () => request('GET', '/commute'),
    save: (input) => request('PUT', '/commute', input),
    remove: () => request('DELETE', '/commute'),
    addDay: (date) => request('PUT', `/commute/days/${date}`),
    removeDay: (date) => request('DELETE', `/commute/days/${date}`),
  },
  transactions: (from, to) => request('GET', `/transactions?from=${from}&to=${to}`),
  countTransactions: async (from, to) => (await request('GET', `/transactions/count?from=${from}&to=${to}`)).count,
  add: (input) => request('POST', '/transactions', input),
  /** まだ決めていなければ null。 */
  budget: async (month) => (await request('GET', `/budgets/${month}`)).amount,
  /** その月からの予算を決める。前の月の予算は変わらない。 */
  saveBudget: (month, amount) => request('PUT', `/budgets/${month}`, { amount }),
  /** before は変更する前の明細。日付を変えるときも、元の日付で探す。 */
  update: (before, input) => request('PUT', path(before), input),
  remove: (transaction) => request('DELETE', path(transaction)),
  /** 条件は categoryId、paymentMethodId、q。空のものは送らない。 */
  search: (from, to, conditions) => {
    const used = Object.entries(conditions).filter(([, value]) => value);
    return request('GET', `/transactions?${new URLSearchParams([['from', from], ['to', to], ...used])}`);
  },
  yearSummary: (year) => request('GET', `/summaries/years/${year}`),
  monthSummary: (month) => request('GET', `/summaries/months/${month}`),
  csv: (from, to) => download(`/export/transactions.csv?from=${from}&to=${to}`),
  backup: () => download('/backup'),
  lastBackup: async () => (await request('GET', '/backup/last')).savedOn,
  restore: (backup) => request('POST', '/backup/restore', backup),
};
