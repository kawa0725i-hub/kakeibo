import { api } from '../api.js';
import { useLoad } from '../composables.js';
import { monthOf, yen } from '../format.js';
import { go, store } from '../store.js';

export const Settings = {
  /** 右側に出す金額や件数。読み込めなくても、画面は使える。 */
  setup: () => ({
    go,
    loader: useLoad(() => null, () =>
      Promise.all([api.budget(monthOf(store.today)), api.fixedCosts.list(), api.subscriptions.list()])),
  }),
  computed: {
    groups() {
      const [budget, fixedCosts, subscriptions] = this.loader.data ?? [];
      return [
        { name: 'お金', links: [
          { screen: 'budget', name: '予算', note: budget && yen(budget), pic: 'coin', tone: 4 },
          { screen: 'fixed-costs', name: '固定費', note: fixedCosts && `${fixedCosts.length}件`, pic: 'calendar', tone: 3 },
          { screen: 'subscriptions', name: 'サブスク', note: subscriptions && `${subscriptions.length}件`, pic: 'play', tone: 5 },
        ] },
        { name: '選ぶもの', links: [
          { screen: 'categories', name: 'カテゴリ', pic: 'tag', tone: 1 },
          { screen: 'payments', name: '支払い方法', pic: 'card', tone: 4 },
        ] },
        { name: 'アプリ', links: [{ screen: 'backup', name: '書き出しとバックアップ', pic: 'box', tone: 3 }] },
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
    </section>`,
};
