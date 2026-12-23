import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { monthOf, yen } from '../format.js';
import { go, store } from '../store.js';

export const Settings = {
  /** 右側に出す金額や件数。読み込めなくても、画面は使える。 */
  setup: () => ({
    go,
    store,
    form: useForm(),
    loader: useLoad(() => null, () => Promise.all([
      api.budget(monthOf(store.today)), api.fixedCosts.list(), api.subscriptions.list(),
      store.me.admin ? api.users.list() : [],
    ])),
  }),
  methods: {
    logout() {
      this.form.run(async () => {
        await api.logout();
        location.replace('/');
      });
    },
  },
  computed: {
    groups() {
      const [budget, fixedCosts, subscriptions, users = []] = this.loader.data ?? [];
      const pending = users.filter((u) => u.status === 'PENDING').length;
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
          { screen: 'backup', name: '書き出しとバックアップ', pic: 'box', tone: 3 },
          ...(store.me.admin ? [{ screen: 'users', name: '使う人の管理', note: pending ? `許可待ち${pending}人` : '', pic: 'heart', tone: 5 }] : []),
        ] },
      ];
    },
  },
  template: `
    <page-head title="設定"><purse/></page-head>
    <section v-for="g in groups" :key="g.name" class="group"><h3>{{ g.name }}</h3>
      <ul class="card links">
        <li v-for="x in g.links" :key="x.screen"><button @click="go(x.screen)">
          <pic :name="x.pic" :tone="x.tone"/><span>{{ x.name }}</span><small>{{ x.note }}</small><icon name="right"/>
        </button></li>
      </ul>
    </section>
    <section class="center">
      <p class="muted">{{ store.me.name }}さんでログイン中</p>
      <button class="text-button" :disabled="form.busy" @click="logout">ログアウト</button>
      <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>
    </section>`,
};
