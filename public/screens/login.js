import { api } from '../api.js';
import { useForm } from '../composables.js';
import { findSaved, isFilled, saveAndOpen, stopAutoLogin } from '../passwords.js';
import { go } from '../store.js';

export const Login = {
  setup: () => ({ go, form: useForm() }),
  data: () => ({ id: '', password: '', touched: false }),
  async mounted() {
    const saved = await findSaved();
    if (!saved || this.touched) return;
    Object.assign(this, { id: saved.id, password: saved.password });
    await this.login();
    if (this.form.errors.password) await stopAutoLogin(); // 古いパスワードで、何度も試さないようにする
  },
  methods: {
    login() {
      const { id, password } = this;
      return this.form.run(async () => {
        await api.login({ id, password });
        await saveAndOpen(id, password);
      });
    },
    /** 保存してあるものを選んだら、ボタンを押さなくてもログインする。欄にさわる前に入ったときは、何もしない。 */
    changed({ currentTarget: form }) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.touched && isFilled(form) && this.login(), 300);
    },
  },
  template: `
    <main class="gate">
      <h1>家計簿</h1>
      <purse/>
      <form class="form" method="post" @submit.prevent="login" @focusin="touched = true" @input="changed" novalidate>
        <field label="ID" :error="form.errors.id"><input name="username" v-model="id" maxlength="50"
          autocomplete="username" autocapitalize="none" spellcheck="false"></field>
        <field label="パスワード" :error="form.errors.password"><password-input v-model="password"/></field>
        <p v-if="form.message && !Object.keys(form.errors).length" class="form-message" role="alert">{{ form.message }}</p>
        <button class="primary" :disabled="form.busy">{{ form.busy ? '開いています…' : 'ログイン' }}</button>
      </form>
      <button class="text-button" @click="go('invite')">招待コードを持っている人</button>
      <p class="muted center">はじめての人や、パスワードを忘れた人は、このアプリを教えてくれた人から招待コードをもらってください。</p>
    </main>`,
};
