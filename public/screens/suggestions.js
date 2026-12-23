import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { fullDate } from '../format.js';
import { store, toast } from '../store.js';

/** 目安箱。だれでも匿名で書ける。届いたものは、管理者にだけ出す。 */
export const Suggestions = {
  setup: () => ({
    fullDate,
    store,
    form: useForm(),
    removing: useForm(),
    arrived: useLoad(() => null, async () => (store.me.admin ? api.suggestions.list() : null)),
  }),
  data: () => ({ message: '' }),
  methods: {
    async send() {
      if (!(await this.form.run(() => api.suggestions.send(this.message)))) return;
      this.message = '';
      toast('届けました。ありがとう！');
      this.arrived.reload();
    },
    async remove(id) {
      if (await this.removing.run(() => api.suggestions.remove(id))) toast('消しました');
      this.arrived.reload();
    },
  },
  template: `
    <page-head title="目安箱" back="settings"/>
    <form class="card pad form" novalidate @submit.prevent="send">
      <p>使いにくいところや、ほしいものを、なんでも書いてください。</p>
      <field label="内容" :error="form.errors.message">
        <textarea v-model="message" rows="5" maxlength="500" placeholder="例：検索のボタンを、もっと大きくしてほしい"></textarea></field>
      <p v-if="form.message && !form.errors.message" class="form-message" role="alert">{{ form.message }}</p>
      <button class="primary" :disabled="form.busy">{{ form.busy ? '送っています…' : '匿名で送る' }}</button>
      <p class="muted">だれが書いたかは残りません。残るのは、内容と日付だけです。{{ store.me.admin ? '' : '読めるのは、管理者だけです。' }}名前や金額は書かないでください。</p>
    </form>

    <section v-if="store.me.admin" class="group"><h3>届いた意見</h3>
      <load-error :loader="arrived"/>
      <p v-if="removing.message" class="form-message" role="alert">{{ removing.message }}</p>
      <p v-if="arrived.data && !arrived.data.length" class="card pad muted center">まだ届いていません</p>
      <article v-for="x in arrived.data" :key="x.id" class="card pad suggestion">
        <small class="muted">{{ fullDate(x.day) }}</small>
        <p>{{ x.message }}</p>
        <confirm-button label="消す" question="この意見を消しますか？元に戻せません。" yes="消す" :busy="removing.busy" @yes="remove(x.id)"/>
      </article>
    </section>`,
};
