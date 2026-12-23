import { createApp } from './vendor/vue-3.5.48.js';
import { AddMenu } from './add-menu.js';
import { art } from './art.js';
import { EntryForm } from './entry-form.js';
import { isAndroid, isIphone } from './device-kind.js';
import { lastDay, monthOf } from './format.js';
import { parts } from './parts.js';
import { pushState } from './push.js';
import { Backup } from './screens/backup.js';
import { Budget } from './screens/budget.js';
import { Categories, Payments } from './screens/choices.js';
import { Commute } from './screens/commute.js';
import { FixedCosts } from './screens/fixed-costs.js';
import { CategoryGraph, YearGraph } from './screens/graphs.js';
import { Guide } from './screens/guide.js';
import { Home } from './screens/home.js';
import { Join } from './screens/join.js';
import { Login } from './screens/login.js';
import { Month } from './screens/month.js';
import { News, NewsPopup } from './screens/news.js';
import { Notice } from './screens/notice.js';
import { Paypay } from './screens/paypay.js';
import { NewPhrase, ShowPhrase } from './screens/phrase.js';
import { Search } from './screens/search.js';
import { Services } from './screens/services.js';
import { Settings } from './screens/settings.js';
import { Suggestions } from './screens/suggestions.js';
import { AddSubscriptions, Subscriptions } from './screens/subscriptions.js';
import { Users } from './screens/users.js';
import { go, load, markSeen, open, openScreen, readNews, store, toast } from './store.js';
import { needsInstall, Tour } from './tour.js';

// アドレスの # の後ろが画面の名前。スマホの「戻る」でも前の画面に戻れる。tab は下のメニューで光らせるもの
const screens = {
  home: { view: Home, tab: 'home' },
  month: { view: Month, tab: 'home' },
  graph: { view: YearGraph, tab: 'graph' },
  'category-graph': { view: CategoryGraph, tab: 'graph' },
  search: { view: Search, tab: 'search' },
  settings: { view: Settings, tab: 'settings' },
  budget: { view: Budget, tab: 'settings' },
  'fixed-costs': { view: FixedCosts, tab: 'settings' },
  commute: { view: Commute, tab: 'settings' },
  subscriptions: { view: Subscriptions, tab: 'settings' },
  'subscriptions-add': { view: AddSubscriptions, tab: 'settings' },
  services: { view: Services, tab: 'settings' },
  categories: { view: Categories, tab: 'settings' },
  payments: { view: Payments, tab: 'settings' },
  backup: { view: Backup, tab: 'settings' },
  news: { view: News, tab: 'settings' },
  notice: { view: Notice, tab: 'settings' },
  phrase: { view: ShowPhrase, tab: 'settings' },
  suggestions: { view: Suggestions, tab: 'settings' },
  users: { view: Users, tab: 'settings' },
  guide: { view: Guide, tab: 'settings' },
  paypay: { view: Paypay, tab: 'home' },
};

const App = {
  components: { AddMenu, EntryForm, Join, Login, NewPhrase, NewsPopup, Tour },
  setup: () => ({ store, go, open }),

  computed: {
    screen() {
      return Object.hasOwn(screens, store.screen) ? screens[store.screen] : screens.home;
    },
    /** ほかの月を見ているときに新しく登録するなら、その月の中で今日に近い日を入れておく。 */
    defaultDate() {
      const now = monthOf(store.today);
      if (store.month === now) return store.today;
      return store.month < now ? lastDay(store.month) : `${store.month}-01`;
    },
  },

  watch: {
    /** 初めての人に、使い方の説明、ホーム画面への追加、通知のしかたを、1回ずつ見せる。その後は、新しいニュースがあれば出す。 */
    async 'store.status'(status) {
      if (status !== 'ready' || this.guided) return;
      this.guided = true;
      if (!store.seen.includes('tour')) store.touring = this.isFree();
      else if (needsInstall()) this.showGuide('home');
      else if ((isAndroid || isIphone) && !store.seen.includes('notice') && await pushState(store.me) === 'off') this.showGuide('notice');
      else if (store.unreadNews.length) store.newsOpen = this.isFree();
    },
    // 入力の画面より上に出すため、出すたびに開き直す
    'store.toast'(text) {
      const box = this.$refs.toast;
      if (box.matches(':popover-open')) box.hidePopover();
      if (text) box.showPopover();
    },
  },

  methods: {
    /** ホームを開いていて、何も始めていないか。 */
    isFree: () => store.screen === 'home' && !store.adding && !store.form,
    showGuide(name) {
      if (this.isFree()) go('guide', { name, then: name });
    },
    closeNews(screen) {
      store.newsOpen = false;
      readNews();
      if (screen) go(screen);
    },
    /** 通知のしかたは、続けて出すと長いので、次に開いたときに見せる。 */
    endTour() {
      store.touring = false;
      markSeen('tour');
      scrollTo(0, 0);
      if (needsInstall()) this.showGuide('home');
    },
    async saved(transaction) {
      store.form = null;
      toast('保存しました');
      // 検索から直したときは、見ていた月のままにする
      await load(store.screen === 'search' ? store.month : monthOf(transaction.date));
    },
    async deleted() {
      store.form = null;
      toast('削除しました');
      await load();
    },
  },

  template: `
    <join v-if="store.screen === 'invite'" :key="store.params.code"></join>
    <login v-else-if="store.status === 'login'"></login>
    <new-phrase v-else-if="store.status === 'new'"></new-phrase>
    <template v-else>
    <p v-if="store.status === 'error'" class="error" role="alert">{{ store.message }}
      <button class="secondary small" @click="open()">もう一度読み込む</button></p>
    <main v-if="store.categories.length && store.status !== 'loading'"><component :is="screen.view" :key="store.screen"/></main>
    <p v-else-if="store.status === 'loading'" class="notice">読み込んでいます…</p>

    <nav class="tabs" aria-label="メニュー">
      <button :aria-current="screen.tab === 'home' ? 'page' : null" @click="go('home')"><span><icon name="home"/></span>ホーム</button>
      <button :aria-current="screen.tab === 'graph' ? 'page' : null" @click="go('graph')"><span><icon name="graph"/></span>グラフ</button>
      <button class="plus" :disabled="!store.categories.length" @click="store.adding = true"><span><icon name="add"/></span>登録</button>
      <button :aria-current="screen.tab === 'search' ? 'page' : null" @click="go('search')"><span><icon name="search"/></span>検索</button>
      <button :aria-current="screen.tab === 'settings' ? 'page' : null" @click="go('settings')"><span><icon name="settings"/></span>設定</button>
    </nav>

    <add-menu v-if="store.adding"></add-menu>
    <entry-form v-if="store.form" :transaction="store.form.transaction" :draft="store.form.draft" :default-date="defaultDate"
      @saved="saved" @deleted="deleted" @close="store.form = null"></entry-form>
    <tour v-if="store.touring && store.status === 'ready' && store.screen === 'home'" @end="endTour"></tour>
    <news-popup v-if="store.newsOpen && store.status === 'ready' && store.screen === 'home'" @close="closeNews()" @all="closeNews('news')"></news-popup>
    </template>

    <div ref="toast" class="toast" role="status" popover="manual"><span v-if="store.toast">{{ store.toast }}</span></div>`,
};

addEventListener('popstate', openScreen);
// アプリを開いたまま通知を押したとき。入力の途中なら、そのままにする
navigator.serviceWorker?.addEventListener('message', ({ data }) => {
  if (data.open !== 'home' && Object.hasOwn(screens, data.open) && !store.form) go(data.open);
});
navigator.serviceWorker?.startMessages();
// しばらく置いてから開き直したとき、日付や明細を新しくする
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') open();
});

const app = createApp(App);
for (const [name, part] of Object.entries({ ...art, ...parts })) app.component(name, part);
openScreen();
app.mount('#app');
open();
