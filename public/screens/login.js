// ログインする前と、許可を待っている間の画面
import { api } from '../api.js';
import { load, store } from '../store.js';

const REASONS = {
  canceled: 'ログインをやめました。使うには、Discordの画面で許可してください',
  failed: 'ログインできませんでした。もう一度試してください',
  full: '許可を待っている人が多いので、今は登録できません。少し待ってから試してください',
};

export const Login = {
  /** ログインがうまくいかなかったときは、アドレスに ?login=failed のような理由がついて戻ってくる。 */
  data: () => ({ reason: REASONS[new URLSearchParams(location.search).get('login')] }),
  mounted() {
    if (location.search) history.replaceState(history.state, '', location.pathname + location.hash);
  },
  template: `
    <main class="gate">
      <h1>家計簿</h1>
      <purse/>
      <p v-if="reason" class="form-message center" role="alert">{{ reason }}</p>
      <a class="primary" href="/login/discord">Discordでログイン</a>
      <p class="muted center">Discordから受け取るのは、名前と番号だけです。記録は1人ずつ別々で、友達どうしでは見えません。</p>
    </main>`,
};

export const Waiting = {
  setup: () => ({ store, load }),
  methods: {
    async logout() {
      await api.logout().catch(() => {});
      location.replace('/');
    },
  },
  template: `
    <main class="gate">
      <h1>{{ store.me.status === 'PENDING' ? '許可を待っています' : '今は使えません' }}</h1>
      <purse :mood="store.me.status === 'PENDING' ? 'happy' : 'worry'"/>
      <p v-if="store.me.status === 'PENDING'" class="center">{{ store.me.name }}さん、ようこそ。リンクを送ってくれた人に「許可して」と伝えてください。許可されると使えます。</p>
      <p v-else class="center">管理している人が、使えないようにしています。記録は残っています。</p>
      <button class="primary" @click="load()">もう一度確かめる</button>
      <button class="text-button" @click="logout">ログアウト</button>
    </main>`,
};
