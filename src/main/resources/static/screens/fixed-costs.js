import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { parseAmount, yen } from '../format.js';
import { categoriesOf, categoryIcon, categoryName, load, toast } from '../store.js';

const LAST_DAY = 31; // その日がない月は最後の日になるので、31は「毎月最後の日」と同じ

export const FixedCosts = {
  setup: () => ({ LAST_DAY, yen, categoryIcon, categoryName, form: useForm(), loader: useLoad(() => null, api.fixedCosts.list) }),
  data: () => ({ editing: null }),
  computed: {
    total() {
      return this.loader.data.reduce((sum, f) => sum + f.amount, 0);
    },
  },
  methods: {
    open(fixedCost) {
      this.form.reset();
      const categories = categoriesOf('EXPENSE');
      this.editing = fixedCost
        ? { ...fixedCost, amount: fixedCost.amount.toLocaleString('ja-JP') }
        : {
            name: '', amount: '', day: 1, paymentMethodId: null,
            categoryId: (categories.find((c) => c.name === '住居費') ?? categories[0]).id,
          };
    },
    save() {
      const { id, name, day, categoryId, paymentMethodId } = this.editing;
      const input = { name, amount: parseAmount(this.editing.amount), day, categoryId, paymentMethodId };
      this.change(() => (id ? api.fixedCosts.update(id, input) : api.fixedCosts.add(input)), '保存しました');
    },
    remove() {
      this.change(() => api.fixedCosts.remove(this.editing.id), '削除しました');
    },
    async change(work, message) {
      if (!(await this.form.run(work))) return;
      this.editing = null;
      toast(message);
      this.loader.reload();
      load(); // 今日の分は、すぐに明細に入る
    },
  },
  template: `
    <page-head title="固定費" back="settings"/>
    <load-error :loader="loader"/>
    <template v-if="loader.data">
      <section class="card total"><span class="muted">毎月の合計</span><strong class="big">{{ yen(total) }}</strong></section>
      <ul v-if="loader.data.length" class="card list">
        <li v-for="f in loader.data" :key="f.id">
          <button class="row" @click="open(f)">
            <pic :name="categoryIcon(f.categoryId)"/>
            <span class="row-text"><b>{{ f.name }}</b><small>毎月{{ f.day === LAST_DAY ? '最後の日' : f.day + '日' }}・{{ categoryName(f.categoryId) }}</small></span>
            <span class="row-amount">{{ yen(f.amount) }}</span>
          </button>
        </li>
      </ul>
      <div v-else class="empty"><purse/><p>家賃やスマホ代など、毎月決まったお金を入れておこう</p></div>
      <button class="primary" @click="open()">固定費を追加する</button>
      <p class="muted center">決めた日に、自動で記録されます。</p>
    </template>

    <sheet v-if="editing" :title="editing.id ? '固定費を直す' : '固定費を追加する'" :form="form" @close="editing = null" @save="save">
      <field label="名前" :error="form.errors.name"><input v-model="editing.name" maxlength="50" placeholder="例：家賃" autocomplete="off"></field>
      <field label="金額" :error="form.errors.amount"><money-input v-model="editing.amount"/></field>
      <field label="記録する日" :error="form.errors.day" note="その日がない月は、最後の日に記録します。今月の日がもう過ぎていたら、来月から始まります。">
        <select v-model.number="editing.day"><option v-for="d in LAST_DAY - 1" :key="d" :value="d">毎月{{ d }}日</option><option :value="LAST_DAY">毎月最後の日</option></select>
      </field>
      <choice-fields :input="editing" :errors="form.errors"/>
      <confirm-button v-if="editing.id" label="この固定費を削除" question="削除しますか？前の記録は残ります。" yes="削除する" :busy="form.busy" @yes="remove"/>
    </sheet>`,
};
