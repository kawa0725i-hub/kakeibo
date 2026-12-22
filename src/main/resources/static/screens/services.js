import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { parseAmount, yen } from '../format.js';
import { toast } from '../store.js';
import { Letter } from './subscriptions.js';

const newPlan = () => ({ name: '', price: '', cycle: 'MONTHLY' });

export const Services = {
  components: { Letter },
  setup: () => ({ yen, form: useForm(), loader: useLoad(() => null, api.services.list) }),
  data: () => ({ editing: null }),
  methods: {
    open(service) {
      this.form.reset();
      this.editing = service
        ? { ...service, plans: service.plans.map((p) => ({ ...p, price: p.price.toLocaleString('ja-JP') })) }
        : { name: '', plans: [newPlan()] };
    },
    addPlan() {
      this.editing.plans.push(newPlan());
    },
    save() {
      const { id, name, plans } = this.editing;
      const input = { name, plans: plans.map((p) => ({ ...p, price: parseAmount(p.price) })) };
      this.change(() => (id ? api.services.update(id, input) : api.services.add(input)), '保存しました');
    },
    remove() {
      this.change(() => api.services.remove(this.editing.id), '削除しました');
    },
    async change(work, message) {
      if (!(await this.form.run(work))) return;
      this.editing = null;
      toast(message);
      this.loader.reload();
    },
    error(index, field) {
      return this.form.errors[`plans[${index}].${field}`];
    },
  },
  template: `
    <page-head title="サービス一覧の編集" back="subscriptions"/>
    <p class="muted">サブスクを追加するときに出る一覧です。ここを直しても、登録ずみの料金は変わりません。</p>
    <load-error :loader="loader"/>
    <template v-if="loader.data">
      <ul class="card list">
        <li v-for="s in loader.data" :key="s.id"><button class="row" @click="open(s)">
          <letter :name="s.name"/>
          <span class="row-text"><b>{{ s.name }}</b><small>{{ s.plans.map((p) => p.name + ' ' + yen(p.price)).join('、') }}</small></span><icon name="right"/>
        </button></li>
      </ul>
      <button class="secondary" @click="open()">サービスを追加する</button>
      <p class="muted center">最初の料金は、2026年12月に調べたものです。変わったら直してください。</p>
    </template>

    <sheet v-if="editing" :title="editing.id ? 'サービスを直す' : 'サービスを追加する'" :form="form" @close="editing = null" @save="save">
      <field label="サービスの名前" :error="form.errors.name"><input v-model="editing.name" maxlength="50" autocomplete="off"></field>
      <section v-for="(p, i) in editing.plans" :key="i" class="card pad form">
        <field label="プラン" :error="error(i, 'name')"><input v-model="p.name" maxlength="50" autocomplete="off"></field>
        <field label="料金" :error="error(i, 'price')"><money-input v-model="p.price"/></field>
        <segments label="払い方" :options="[['MONTHLY', '月払い'], ['YEARLY', '年払い']]" v-model="p.cycle"/>
        <button v-if="editing.plans.length > 1" type="button" class="text-button danger" @click="editing.plans.splice(i, 1)">このプランを消す</button>
      </section>
      <button type="button" class="secondary" @click="addPlan">プランを足す</button>
      <confirm-button v-if="editing.id" label="このサービスを削除" question="一覧から消しますか？登録ずみのサブスクは残ります。" yes="削除する" :busy="form.busy" @yes="remove"/>
    </sheet>`,
};
