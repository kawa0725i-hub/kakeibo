// 合言葉の画面。パスワードを忘れたときのために、本人にメモしてもらう
import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { open, store, toast } from '../store.js';

/** 言葉を4つ、順番の数字をつけて並べる。 */
const Phrase = {
  props: { loader: Object },
  methods: {
    async copy() {
      try {
        await navigator.clipboard.writeText(`家計簿の合言葉：${this.loader.data}`);
        toast('コピーしました');
      } catch {
        toast('コピーできませんでした。メモしてください');
      }
    },
  },
  template: `
    <load-error :loader="loader"/>
    <template v-if="loader.data">
      <ol class="words" aria-label="合言葉"><li v-for="(word, i) in loader.data.split(' ')" :key="i"><small>{{ i + 1 }}</small>{{ word }}</li></ol>
      <button type="button" class="secondary" @click="copy">コピーする</button>
    </template>`,
};

/** 初めて使うとき。 */
export const NewPhrase = {
  components: { Phrase },
  setup: () => ({ form: useForm(), loader: useLoad(() => null, api.phrase) }),
  methods: {
    start() {
      this.form.run(async () => {
        await api.phraseKept();
        await open();
      });
    },
  },
  template: `
    <main class="gate">
      <h1>あなたの合言葉</h1>
      <purse/>
      <section class="card pad form">
        <phrase :loader="loader"/>
        <p class="center"><b>パスワードを忘れたときに使います。</b></p>
        <p class="muted center">紙に書くか、この画面を写真に撮って、とっておいてください。ほかの人には見せないでね。</p>
      </section>
      <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>
      <button class="primary" :disabled="!loader.data || form.busy" @click="start">メモした。はじめる</button>
    </main>`,
};

/** 設定から見るとき。 */
export const ShowPhrase = {
  components: { Phrase },
  setup: () => ({ store, loader: useLoad(() => null, api.phrase) }),
  data: () => ({ shown: false }),
  template: `
    <page-head title="合言葉" back="settings"/>
    <section class="card pad form">
      <p class="center">あなたのID：<b>{{ store.me.loginId }}</b></p>
      <phrase v-if="shown" :loader="loader"/>
      <button v-else class="primary" @click="shown = true">合言葉を見る</button>
      <p class="muted center">パスワードを忘れたときに使います。両方わからなくなると、記録はだれにも元に戻せません。ほかの人には見せないでください。</p>
    </section>`,
};
