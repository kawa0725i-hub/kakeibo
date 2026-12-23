// 画面どうしで一緒に使うデータと、画面の移動
import { reactive } from './vendor/vue-3.5.48.js';
import { api } from './api.js';
import { lastDay, monthOf, today } from './format.js';
import { keepOn } from './push.js';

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
  seen: [], // 見た案内
  unreadNews: [], // まだ読んでいないニュースの id
  status: 'loading', // loading / ready / error / login（ログインの前） / new（合言葉を見せる）
  message: '',
  touring: false, // 初めての人への説明を出しているとき
  newsOpen: false, // ニュースを自動で出しているとき
  adding: false, // 登録のしかたを選んでいるとき
  form: null, // 登録・編集を開いているとき { transaction, draft }。draft はレシートを読み取った内容
  toast: '',
});

/** カテゴリ、支払い方法、会社までの交通費を読み込む。使わなくなったものも、過去の明細に名前を出すために入っている。 */
export async function loadChoices() {
  const [categories, payments, commute] = await Promise.all([api.categories.list(), api.payments.list(), api.commute.get()]);
  Object.assign(store, { categories, payments, commute });
}

/** 選べるもの。今選んでいるもの（currentId）は、使わなくなったものでも残す。 */
export const selectable = (list, currentId) => list.filter((x) => !x.hidden || x.id === currentId);

export const categoriesOf = (type, currentId) =>
  selectable(store.categories, currentId).filter((c) => c.type === type);

/** サーバーから新しい記録を受け取って、画面に出す。アプリを開いたときと、しばらく置いて戻ったときに呼ぶ。 */
export async function open() {
  try {
    store.me ??= await api.me();
    const state = await api.open();
    if (state === 'ready') await load();
    else if (state === 'new') Object.assign(store, { status: 'new', form: null });
    else return askLogin();
    keepOn(store.me).catch((e) => console.warn('通知をオンにし直せませんでした', e)); // なくても家計簿は使える
  } catch (e) {
    if (e.status === 401) askLogin();
    else Object.assign(store, { status: 'error', message: e.message });
  }
}

const askLogin = () => Object.assign(store, { me: null, status: 'login', form: null, adding: false, touring: false, newsOpen: false });

/** 月の明細と予算などを、受け取ってある記録から出す。そろってから切り替えるので、前の月の数字が混ざらない。 */
export async function load(month = store.month) {
  const [rows, budget, seen, unreadNews] = await Promise.all([
    api.transactions(`${month}-01`, lastDay(month)),
    api.budget(month),
    api.guides.seen(),
    api.news.unread(),
    loadChoices(),
  ]);
  Object.assign(store, { month, rows, budget, seen, unreadNews, today: today(), hour: new Date().getHours(), status: 'ready' });
}

/** 案内を見た印をつける。一度見たものは、もう自動では出さない。 */
export function markSeen(name) {
  if (store.seen.includes(name)) return;
  store.seen.push(name);
  api.guides.see(name).catch((e) => console.warn('見た印を保存できませんでした', e)); // 次も出るだけなので、そのまま続ける
}

/** ニュースを全部読んだことにする。 */
export function readNews() {
  store.unreadNews = [];
  api.news.read().catch((e) => console.warn('ニュースを読んだ印を保存できませんでした', e)); // 次も出るだけなので、そのまま続ける
}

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

/** instead なら、今の画面を戻り先に残さない。 */
export function go(screen, params, instead) {
  const hash = '#' + screen + (params ? '?' + new URLSearchParams(params) : '');
  if (instead) history.replaceState({ depth: depth() }, '', hash);
  else if (hash !== location.hash) history.pushState({ depth: depth() + 1 }, '', hash);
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
