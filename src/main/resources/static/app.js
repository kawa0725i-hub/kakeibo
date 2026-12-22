import { createApp } from './vendor/vue-3.5.48.js';
import { art } from './art.js';
import { EntryForm } from './entry-form.js';
import { lastDay, monthOf } from './format.js';
import { parts } from './parts.js';
import { Budget } from './screens/budget.js';
import { Home } from './screens/home.js';
import { Month } from './screens/month.js';
import { Settings } from './screens/settings.js';
import { go, load, store, toast } from './store.js';

// アドレスの # の後ろが画面の名前。スマホの「戻る」でも前の画面に戻れる。tab は下のメニューで光らせるもの
const screens = {
  home: { view: Home, tab: 'home' },
  month: { view: Month, tab: 'home' },
  settings: { view: Settings, tab: 'settings' },
  budget: { view: Budget, tab: 'settings' },
};

const App = {
  components: { EntryForm },
  setup: () => ({ store, go, load }),

  computed: {
    screen() {
      return screens[store.screen];
    },
    /** ほかの月を見ているときに新しく登録するなら、その月の中で今日に近い日を入れておく。 */
    defaultDate() {
      const now = monthOf(store.today);
      if (store.month === now) return store.today;
      return store.month < now ? lastDay(store.month) : `${store.month}-01`;
    },
  },

  watch: {
    // 入力の画面より上に出すため、出すたびに開き直す
    'store.toast'(text) {
      const box = this.$refs.toast;
      if (box.matches(':popover-open')) box.hidePopover();
      if (text) box.showPopover();
    },
  },

  methods: {
    async saved(transaction) {
      store.form = null;
      toast('保存しました');
      await load(monthOf(transaction.date));
    },
    async deleted() {
      store.form = null;
      toast('削除しました');
      await load();
    },
  },

  template: `
    <p v-if="store.status === 'error'" class="error" role="alert">{{ store.message }}
      <button class="secondary small" @click="load()">もう一度読み込む</button></p>
    <main v-if="store.categories.length && store.status !== 'loading'"><component :is="screen.view" :key="store.screen"/></main>
    <p v-else-if="store.status === 'loading'" class="notice">読み込んでいます…</p>

    <nav class="tabs" aria-label="メニュー">
      <button :aria-current="screen.tab === 'home' ? 'page' : null" @click="go('home')"><span><icon name="home"/></span>ホーム</button>
      <button class="plus" :disabled="!store.categories.length" @click="store.form = { transaction: null }"><span><icon name="add"/></span>登録</button>
      <button :aria-current="screen.tab === 'settings' ? 'page' : null" @click="go('settings')"><span><icon name="settings"/></span>設定</button>
    </nav>

    <entry-form v-if="store.form" :transaction="store.form.transaction" :categories="store.categories"
      :payment-methods="store.payments" :default-date="defaultDate"
      @saved="saved" @deleted="deleted" @close="store.form = null"></entry-form>

    <div ref="toast" class="toast" role="status" popover="manual"><span v-if="store.toast">{{ store.toast }}</span></div>`,
};

function openScreen() {
  const name = location.hash.slice(1);
  store.screen = Object.hasOwn(screens, name) ? name : 'home';
  store.form = null;
  scrollTo(0, 0);
}

addEventListener('hashchange', openScreen);
// しばらく置いてから開き直したとき、日付や明細を新しくする
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') load();
});

const app = createApp(App);
for (const [name, part] of Object.entries({ ...art, ...parts })) app.component(name, part);
openScreen();
app.mount('#app');
load();
