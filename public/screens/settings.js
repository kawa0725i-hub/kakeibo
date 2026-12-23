import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { monthOf, yen } from '../format.js';
import { stopAutoLogin } from '../passwords.js';
import { forgetTarget } from '../push.js';
import { go, store } from '../store.js';

export const Settings = {
  /** 右側に出す金額や件数。読み込めなくても、画面は使える。 */
  setup: () => ({
    go,
    store,
    form: useForm(),
    loader: useLoad(() => null, () => Promise.all([
      api.budget(monthOf(store.today)), api.fixedCosts.list(), api.subscriptions.list(),
      store.me.admin ? api.suggestions.list() : [],
    ])),
  }),
  methods: {
    logout() {
      this.form.run(async () => {
        await api.logout();
        await forgetTarget();
        await stopAutoLogin();
        location.replace('/');
      });
    },
  },
  computed: {
    groups() {
      const [budget, fixedCosts, subscriptions, suggestions] = this.loader.data ?? [];
      return [
        { name: 'お金', links: [
          { screen: 'budget', name: '予算', note: budget && yen(budget), pic: 'coin', tone: 4 },
          { screen: 'fixed-costs', name: '固定費', note: fixedCosts && `${fixedCosts.length}件`, pic: 'calendar', tone: 3 },
          { screen: 'commute', name: '会社までの交通費', note: store.commute && yen(store.commute.fare), pic: 'train', tone: 1 },
          { screen: 'subscriptions', name: 'サブスク', note: subscriptions && `${subscriptions.length}件`, pic: 'play', tone: 5 },
        ] },
        { name: '選ぶもの', links: [
          { screen: 'categories', name: 'カテゴリ', pic: 'tag', tone: 1 },
          { screen: 'payments', name: '支払い方法', pic: 'card', tone: 4 },
        ] },
        { name: 'アプリ', links: [
          { screen: 'news', name: 'ニュース', note: store.unreadNews.length ? '新しい' : '', isNew: store.unreadNews.length > 0, pic: 'news', tone: 6 },
          { screen: 'notice', name: '通知', note: store.me.push ? 'オン' : 'オフ', pic: 'bell', tone: 1 },
          { screen: 'phrase', name: '合言葉', pic: 'letter', tone: 4 },
          { screen: 'backup', name: '書き出しとバックアップ', pic: 'box', tone: 3 },
          { screen: 'guide', name: '使い方の案内', pic: 'book', tone: 6 },
          { screen: 'suggestions', name: '目安箱', note: suggestions?.length ? `${suggestions.length}件` : '', pic: 'message-box', tone: 4 },
          ...(store.me.admin ? [{ screen: 'users', name: '使う人の管理', pic: 'heart', tone: 5 }] : []),
        ] },
      ];
    },
  },
  template: `
    <page-head title="設定"><purse/></page-head>
    <section v-for="g in groups" :key="g.name" class="group"><h3>{{ g.name }}</h3>
      <ul class="card links">
        <li v-for="x in g.links" :key="x.screen"><button @click="go(x.screen)">
          <pic :name="x.pic" :tone="x.tone"/><span>{{ x.name }}</span><small :class="{ new: x.isNew }">{{ x.note }}</small><icon name="right"/>
        </button></li>
      </ul>
    </section>
    <section class="center">
      <p class="muted">{{ store.me.admin ? '管理者として' : store.me.name + 'さんで' }}ログイン中</p>
      <confirm-button label="ログアウト" question="ログアウトしますか？もう一度使うときは、IDとパスワードを入れます。" yes="ログアウトする" :busy="form.busy" @yes="logout"/>
      <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>
    </section>`,
};
