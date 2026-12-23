// 画面どうしで一緒に使うデータと、画面の移動
import { reactive } from './vendor/vue-3.5.48.js';
import { api } from './api.js';
import { lastDay, monthOf, today } from './format.js';

export const store = reactive({
  me: null, // ログインしている人
  screen: 'home',
  params: {}, // 画面に渡す値。#month?category=… の後ろの部分
  today: today(),
  hour: new Date().getHours(),
  month: monthOf(today()), // 表示中の月。次の3つは、いつもこの月のもの
  rows: [],
  budget: null,
  categories: [],
  payments: [],
  commute: null, // 会社までの交通費。使わない人は null
  status: 'loading', // loading / ready / error / login（ログインの前）/ waiting（許可待ちか停止中）
  message: '',
  form: null, // 登録・編集を開いているとき { transaction }
  toast: '',
});

let wanted = store.month;

/** カテゴリ、支払い方法、会社までの交通費を読み込む。使わなくなったものも、過去の明細に名前を出すために入っている。 */
export async function loadChoices() {
  const [categories, payments, commute] = await Promise.all([api.categories.list(), api.payments.list(), api.commute.get()]);
  Object.assign(store, { categories, payments, commute });
}

/** 選べるもの。今選んでいるもの（currentId）は、使わなくなったものでも残す。 */
export const selectable = (list, currentId) => list.filter((x) => !x.hidden || x.id === currentId);

export const categoriesOf = (type, currentId) =>
  selectable(store.categories, currentId).filter((c) => c.type === type);

/**
 * 月の明細と予算を読み込む。そろってから切り替えるので、途中で前の月の数字が混ざらない。
 * 続けて呼ばれたときは、最後に頼まれた月だけを使う。
 */
export async function load(month = store.month) {
  wanted = month;
  try {
    if (store.me?.status !== 'ACTIVE') store.me = await api.me();
    if (store.me.status !== 'ACTIVE') {
      store.status = 'waiting';
      return;
    }
    if (!store.categories.length) await loadChoices();
    const [rows, budget] = await Promise.all([
      api.transactions(`${month}-01`, lastDay(month)),
      api.budget(month),
    ]);
    if (month !== wanted) return;
    Object.assign(store, { month, rows, budget, today: today(), hour: new Date().getHours(), status: 'ready' });
  } catch (e) {
    if (e.status === 401) {
      Object.assign(store, { me: null, status: 'login', form: null });
    } else if (e.status === 403 && store.me) {
      // 使っている間に止められた
      store.me = null;
      await load(month);
    } else if (month === wanted) {
      Object.assign(store, { status: 'error', message: e.message });
    }
  }
}

/** まだ読み込み中の月があれば、そこから数える。矢印を続けて押したときのため。 */
export const wantedMonth = () => wanted;

export const sum = (rows, type) =>
  rows.filter((t) => t.type === type).reduce((total, t) => total + t.amount, 0);

export const categoryName = (id) => store.categories.find((c) => c.id === id)?.name ?? '';
export const categoryIcon = (id) => store.categories.find((c) => c.id === id)?.icon;
export const paymentName = (id) => store.payments.find((p) => p.id === id)?.name ?? '';

/** アドレスの # の後ろに合わせて、画面を開く。 */
export function openScreen() {
  const [name, query] = location.hash.slice(1).split('?');
  Object.assign(store, { screen: name || 'home', params: Object.fromEntries(new URLSearchParams(query)), form: null });
}

const depth = () => history.state?.depth ?? 0;

export function go(screen, params) {
  const hash = '#' + screen + (params ? '?' + new URLSearchParams(params) : '');
  if (hash !== location.hash) history.pushState({ depth: depth() + 1 }, '', hash);
  openScreen();
  scrollTo(0, 0);
}

/** 前の画面に戻る。リンクから直接開いたときは前の画面がないので、fallback を開く。 */
export function back(fallback) {
  if (depth()) history.back();
  else go(fallback);
}

let timer;
export function toast(text) {
  store.toast = text;
  clearTimeout(timer);
  timer = setTimeout(() => (store.toast = ''), 2600);
}
