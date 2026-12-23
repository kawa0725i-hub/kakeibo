// カテゴリ管理と支払い方法管理。どちらも、並べ替えできる一覧
import { api } from '../api.js';
import { categoryIcons } from '../art.js';
import { useForm } from '../composables.js';
import { loadChoices, selectable, store, toast } from '../store.js';

const KINDS = {
  CASH: { name: '現金', pic: ['coin', 3] },
  CARD: { name: 'カード', pic: ['card', 4] },
  E_MONEY: { name: '電子マネー', pic: ['phone', 5] },
};

/** of は store と api の名前（categories か payments）。type はカテゴリのときだけ。 */
const ChoiceList = {
  props: { of: String, type: String },
  setup: () => ({ KINDS, categoryIcons, form: useForm() }),
  data: () => ({ editing: null, moving: Promise.resolve() }),
  computed: {
    list() {
      return selectable(store[this.of]).filter((x) => !this.type || x.type === this.type);
    },
  },
  methods: {
    open(choice) {
      this.form.reset();
      this.editing = choice ? { ...choice } : { name: '', type: this.type, icon: 'tag', kind: 'CARD' };
    },
    async save() {
      const { id, ...input } = this.editing;
      await this.change(() => (id ? api[this.of].update(id, input) : api[this.of].add(input)), '保存しました');
    },
    async remove() {
      await this.change(() => api[this.of].remove(this.editing.id), '削除しました');
    },
    async change(work, message) {
      if (!(await this.form.run(async () => {
        await work();
        await loadChoices();
      }))) return;
      this.editing = null;
      toast(message);
    },
    /** 先に画面を並べ替え、保存は順番に行う。続けて押しても、最後の並びになる。 */
    move(index, step) {
      const ids = this.list.map((x) => x.id);
      [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
      const others = store[this.of].filter((x) => !ids.includes(x.id));
      store[this.of] = [...ids.map((id) => this.list.find((x) => x.id === id)), ...others];
      this.moving = this.moving.then(() => api[this.of].reorder(ids)).catch((e) => {
        toast(e.message);
        return loadChoices().catch(() => {});
      });
    },
  },
  template: `
    <ul class="card edit-list">
      <li v-for="(x, i) in list" :key="x.id">
        <button class="name" @click="open(x)">
          <pic v-if="type" :name="x.icon"/><pic v-else :name="KINDS[x.kind].pic[0]" :tone="KINDS[x.kind].pic[1]"/>
          <span>{{ x.name }}<small v-if="!type && KINDS[x.kind].name !== x.name">{{ KINDS[x.kind].name }}</small></span>
        </button>
        <button :disabled="i === 0" @click="move(i, -1)" :aria-label="x.name + 'を上へ'"><icon name="up"/></button>
        <button :disabled="i === list.length - 1" @click="move(i, 1)" :aria-label="x.name + 'を下へ'"><icon name="down"/></button>
      </li>
    </ul>
    <button class="secondary" @click="open()">追加する</button>
    <p class="muted center">名前を押すと、{{ type ? '名前や絵' : '名前' }}を直せます。矢印で順番を変えられます。</p>

    <sheet v-if="editing" :title="(type ? 'カテゴリ' : '支払い方法') + (editing.id ? 'を直す' : 'を追加する')" :form="form" small @close="editing = null" @save="save">
      <field label="名前" :error="form.errors.name"><input v-model="editing.name" maxlength="20" autocomplete="off"></field>
      <field v-if="type" label="絵" :error="form.errors.icon" group><div class="icon-choices">
        <label v-for="[icon, , label] in categoryIcons" :key="icon"><input type="radio" name="icon" :value="icon" v-model="editing.icon" :aria-label="label"><pic :name="icon"/></label>
      </div></field>
      <field v-else label="種類" group><segments label="種類" :options="Object.entries(KINDS).map(([kind, { name }]) => [kind, name])" v-model="editing.kind"/></field>
      <confirm-button v-if="editing.id" label="削除" question="削除しますか？前の明細には名前が残ります。" yes="削除する" :busy="form.busy" @yes="remove"/>
    </sheet>`,
};

export const Categories = {
  components: { ChoiceList },
  data: () => ({ type: 'EXPENSE' }),
  template: `
    <page-head title="カテゴリ管理" back="settings"/>
    <segments label="支出か収入か" :options="[['EXPENSE', '支出'], ['INCOME', '収入']]" v-model="type"/>
    <choice-list of="categories" :type="type" :key="type"/>`,
};

export const Payments = {
  components: { ChoiceList },
  template: `
    <page-head title="支払い方法管理" back="settings"/>
    <choice-list of="payments"/>`,
};
