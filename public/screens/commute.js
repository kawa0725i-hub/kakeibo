import { api } from '../api.js';
import { useForm } from '../composables.js';
import { parseAmount } from '../format.js';
import { back, categoriesOf, loadChoices, store, toast } from '../store.js';

/** 会社までの交通費を決める画面。会社の日にするのは、ホームのカレンダーで行う。 */
export const Commute = {
  setup: () => ({ store, form: useForm() }),

  data() {
    if (store.commute) {
      return { input: { ...store.commute, fare: store.commute.fare.toLocaleString('ja-JP') } };
    }
    const categories = categoriesOf('EXPENSE');
    const category = categories.find((c) => c.name === '交通費') ?? categories[0];
    return { input: { fare: '', categoryId: category.id, paymentMethodId: null } };
  },

  methods: {
    save() {
      this.change(() => api.commute.save({ ...this.input, fare: parseAmount(this.input.fare) }), '保存しました');
    },
    remove() {
      this.change(api.commute.remove, 'やめました');
    },
    async change(work, message) {
      if (!(await this.form.run(async () => {
        await work();
        await loadChoices();
      }))) return;
      toast(message);
      back('settings');
    },
  },

  template: `
    <page-head title="会社までの交通費" back="settings"/>
    <form class="form" @submit.prevent="save" novalidate>
      <section class="card pad form">
        <field label="1日の金額（行きと帰り）" :error="form.errors.fare"><money-input v-model="input.fare"/></field>
        <choice-fields :input="input" :errors="form.errors"/>
      </section>
      <p class="muted">決めておくと、ホームのカレンダーで日を選んで「会社の日」を押すだけで記録できます。金額を変えても、前に記録した分は変わりません。</p>
      <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>
      <button class="primary" :disabled="form.busy">{{ form.busy ? '保存しています…' : '保存する' }}</button>
      <confirm-button v-if="store.commute" label="使うのをやめる" question="やめますか？前に記録した分は残ります。" yes="やめる" :busy="form.busy" @yes="remove"/>
    </form>`,
};
