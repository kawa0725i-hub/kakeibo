// 画面どうしで一緒に使うデータと、画面の移動
import { reactive } from './vendor/vue-3.5.48.js';
import { api } from './api.js';
import { lastDay, monthOf, today } from './format.js';

export const store = reactive({
  screen: 'home',
  today: today(),
  hour: new Date().getHours(),
  month: monthOf(today()), // 表示中の月。次の3つは、いつもこの月のもの
  rows: [],
  budget: null,
  categories: [],
  payments: [],
  status: 'loading', // loading / ready / error
  message: '',
  form: null, // 登録・編集を開いているとき { transaction }
  toast: '',
});

let wanted = store.month;

/**
 * 月の明細と予算を読み込む。そろってから切り替えるので、途中で前の月の数字が混ざらない。
 * 続けて呼ばれたときは、最後に頼まれた月だけを使う。
 */
export async function load(month = store.month) {
  wanted = month;
  try {
    if (!store.categories.length) {
      const [categories, payments] = await Promise.all([api.categories(), api.paymentMethods()]);
      Object.assign(store, { categories, payments });
    }
    const [rows, budget] = await Promise.all([
      api.transactions(`${month}-01`, lastDay(month)),
      api.budget(month),
    ]);
    if (month !== wanted) return;
    Object.assign(store, { month, rows, budget, today: today(), hour: new Date().getHours(), status: 'ready' });
  } catch (e) {
    if (month !== wanted) return;
    Object.assign(store, { status: 'error', message: e.message });
  }
}

/** まだ読み込み中の月があれば、そこから数える。矢印を続けて押したときのため。 */
export const wantedMonth = () => wanted;

export const sum = (rows, type) =>
  rows.filter((t) => t.type === type).reduce((total, t) => total + t.amount, 0);

export const categoryName = (id) => store.categories.find((c) => c.id === id)?.name ?? '';
export const paymentName = (id) => store.payments.find((p) => p.id === id)?.name ?? '';

export function go(screen) {
  location.hash = screen;
}

let timer;
export function toast(text) {
  store.toast = text;
  clearTimeout(timer);
  timer = setTimeout(() => (store.toast = ''), 2600);
}
