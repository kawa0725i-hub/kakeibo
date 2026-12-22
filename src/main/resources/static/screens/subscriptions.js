import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { addDays, fullDate, monthDay, parseAmount, yen } from '../format.js';
import { back, categoriesOf, go, load, store, toast } from '../store.js';

const CYCLES = [['MONTHLY', '月払い'], ['YEARLY', '年払い']];
const isYearly = (x) => x.cycle === 'YEARLY';

/** サービスの頭文字を、絵の代わりに出す。 */
export const Letter = {
  props: { name: String },
  template: `<span class="pic letter" :class="'t' + [1, 3, 4, 5, 6][name.length % 5]" aria-hidden="true">{{ [...name][0] }}</span>`,
};

export const Subscriptions = {
  components: { Letter },
  setup: () => ({ CYCLES, go, yen, isYearly, form: useForm(), loader: useLoad(() => null, api.subscriptions.list) }),
  data: () => ({ editing: null }),
  computed: {
    total() {
      return Math.round(this.loader.data.reduce((sum, s) => sum + (isYearly(s) ? s.price / 12 : s.price), 0));
    },
  },
  methods: {
    when(s) {
      if (s.nextDate === store.today) return '今日';
      if (s.nextDate === addDays(store.today, 1)) return '明日';
      return isYearly(s) ? fullDate(s.nextDate) : monthDay(s.nextDate);
    },
    open(subscription) {
      this.form.reset();
      this.editing = { ...subscription, price: subscription.price.toLocaleString('ja-JP') };
    },
    save() {
      const { id, name, plan, cycle, nextDate, categoryId, paymentMethodId } = this.editing;
      const input = {
        name, plan, cycle, categoryId, paymentMethodId, price: parseAmount(this.editing.price), nextDate: nextDate || null,
      };
      this.change(() => api.subscriptions.update(id, input), '保存しました');
    },
    end() {
      this.change(() => api.subscriptions.remove(this.editing.id), '解約にしました');
    },
    async change(work, message) {
      if (!(await this.form.run(work))) return;
      this.editing = null;
      toast(message);
      this.loader.reload();
      load();
    },
  },
  template: `
    <page-head title="サブスク" back="settings"/>
    <load-error :loader="loader"/>
    <template v-if="loader.data">
      <section class="card total">
        <span class="muted">毎月の合計</span><strong class="big">{{ yen(total) }}</strong>
        <p v-if="loader.data.some(isYearly)" class="muted">年払いは、12で割って入れています</p>
      </section>
      <ul v-if="loader.data.length" class="card list">
        <li v-for="s in loader.data" :key="s.id">
          <button class="row" @click="open(s)">
            <letter :name="s.name"/>
            <span class="row-text"><b>{{ s.name }}</b><small>{{ s.plan ? s.plan + '・' : '' }}次の更新は{{ when(s) }}</small></span>
            <span class="row-amount">{{ yen(s.price) }}<small>{{ isYearly(s) ? '年' : '月' }}</small></span>
          </button>
        </li>
      </ul>
      <div v-else class="empty"><purse/><p>サブスクは、まだないよ</p></div>
      <button class="primary" @click="go('subscriptions-add')">サブスクを追加する</button>
      <button class="secondary small" @click="go('services')">サービスと料金の一覧を直す<icon name="right"/></button>
    </template>

    <sheet v-if="editing" :title="editing.name" :form="form" @close="editing = null" @save="save">
      <field label="プラン" :error="form.errors.plan"><input v-model="editing.plan" maxlength="50" autocomplete="off"></field>
      <field label="料金" :error="form.errors.price"><money-input v-model="editing.price"/></field>
      <field label="払い方" group><segments label="払い方" :options="CYCLES" v-model="editing.cycle"/></field>
      <field label="次の更新日" :error="form.errors.nextDate" note="更新日に、自動で記録します。"><input type="date" v-model="editing.nextDate"></field>
      <choice-fields :input="editing" :errors="form.errors"/>
      <confirm-button label="解約した" question="これから先の記録を止めます。前の記録は残ります。" yes="止める" :busy="form.busy" @yes="end"/>
    </sheet>`,
};

/** サービスにチェック → プランと更新日を選ぶ → 追加。 */
export const AddSubscriptions = {
  setup: () => ({
    go, yen, isYearly, form: useForm(),
    loader: useLoad(() => null, () => Promise.all([api.services.list(), api.subscriptions.list()])),
  }),
  data: () => ({ picked: [], items: null }),
  computed: {
    services() {
      const [services, subscriptions] = this.loader.data;
      return services.map((s) => ({ ...s, used: subscriptions.some((x) => x.name === s.name) }));
    },
  },
  methods: {
    choosePlans() {
      this.items = this.services.filter((s) => this.picked.includes(s.id))
        .map((service) => ({ service, plan: service.plans[0], price: '', nextDate: '' }));
      this.items.forEach(this.fillPrice);
      this.form.reset();
      scrollTo(0, 0);
    },
    fillPrice(item) {
      item.price = item.plan.price.toLocaleString('ja-JP');
    },
    async save() {
      const categories = categoriesOf('EXPENSE');
      const categoryId = (categories.find((c) => c.name === 'サブスク') ?? categories.at(-1)).id;
      const items = this.items.map((x) => ({
        name: x.service.name, plan: x.plan.name, cycle: x.plan.cycle, price: parseAmount(x.price),
        nextDate: x.nextDate || null, categoryId, paymentMethodId: null,
      }));
      if (!(await this.form.run(() => api.subscriptions.add({ items })))) return;
      toast(`${items.length}件を追加しました`);
      load();
      back('subscriptions');
    },
    error(index, field) {
      return this.form.errors[`items[${index}].${field}`];
    },
  },
  template: `
    <page-head title="サブスク追加" back="subscriptions"/>
    <load-error :loader="loader"/>
    <template v-if="loader.data && !items">
      <p class="muted">使っているサービスにチェックを入れてください。</p>
      <ul class="card checks">
        <li v-for="s in services" :key="s.id"><label>
          <input type="checkbox" :value="s.id" v-model="picked" :disabled="s.used"><i><icon name="check"/></i>
          <span>{{ s.name }}</span><small v-if="s.used">登録ずみ</small></label></li>
      </ul>
      <button class="primary" :disabled="!picked.length" @click="choosePlans">{{ picked.length ? picked.length + '件のプランを選ぶ' : 'サービスを選んでください' }}</button>
      <button class="secondary small" @click="go('services')">一覧にないサービスを足す<icon name="right"/></button>
    </template>
    <form v-if="items" class="form" @submit.prevent="save" novalidate>
      <section v-for="(x, i) in items" :key="x.service.id" class="card pad form">
        <h3>{{ x.service.name }}</h3>
        <field label="プラン" group><div class="chips">
          <label v-for="p in x.service.plans" :key="p.name" class="chip"><input type="radio" :name="x.service.id" :value="p" v-model="x.plan" @change="fillPrice(x)"><span>{{ p.name }}</span></label>
        </div></field>
        <field :label="isYearly(x.plan) ? '料金（1年）' : '料金（1か月）'" :error="error(i, 'price')"><money-input v-model="x.price"/></field>
        <field label="次の更新日" :error="error(i, 'nextDate')"><input type="date" v-model="x.nextDate"></field>
      </section>
      <p class="muted center">料金が違うときは、ここで直せます。</p>
      <p v-if="form.message" class="form-message" role="alert">{{ form.errors.nextDate ?? form.message }}</p>
      <button class="primary" :disabled="form.busy">{{ form.busy ? '保存しています…' : '追加する' }}</button>
      <button type="button" class="text-button" @click="items = null">選び直す</button>
    </form>`,
};
