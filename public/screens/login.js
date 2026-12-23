import { api } from '../api.js';
import { useForm } from '../composables.js';
import { load } from '../store.js';

export const Login = {
  setup: () => ({ form: useForm() }),
  data: () => ({ code: '' }),
  methods: {
    async login() {
      if (await this.form.run(() => api.login(this.code))) await load();
    },
  },
  template: `
    <main class="gate">
      <h1>家計簿</h1>
      <purse/>
      <form class="form" @submit.prevent="login" novalidate>
        <field label="招待コード" :error="form.errors.code ?? form.message"><input class="code" v-model="code" maxlength="100"
          placeholder="ABCD-EFGH-JKLM" autocomplete="off" autocapitalize="characters" spellcheck="false"></field>
        <button class="primary" :disabled="form.busy">はじめる</button>
      </form>
      <p class="muted center">コードは、このアプリを教えてくれた人からもらってください。記録は1人ずつ別々で、友達どうしでは見えません。</p>
    </main>`,
};
