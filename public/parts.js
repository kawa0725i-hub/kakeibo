// いろいろな画面で使う部品
import { addMonths, dayLabel, monthOf, yen } from './format.js';
import { back, categoriesOf, categoryIcon, categoryName, load, paymentName, selectable, store, sum } from './store.js';

const icons = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  graph: 'M5 20v-7M12 20V5M19 20v-10',
  add: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  warn: 'M12 4l9 16H3zM12 10v4M12 17v.5',
  help: 'M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3M12 18.5v.1',
};

const Icon = {
  props: { name: String },
  setup: () => ({ icons }),
  template: `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="icons[name]"/></svg>`,
};

const PageHead = {
  props: { title: String, back: String },
  setup: () => ({ goBack: back }),
  template: `
    <header class="page-head">
      <button v-if="back" class="round" @click="goBack(back)" aria-label="戻る"><icon name="left"/></button>
      <h1>{{ title }}</h1>
      <slot/>
    </header>`,
};

const MonthNav = {
  setup: () => ({ store }),
  computed: {
    label() {
      const [year, month] = store.month.split('-').map(Number);
      return { year, month };
    },
    isThisMonth() {
      return store.month === monthOf(store.today);
    },
  },
  methods: {
    move(count) {
      load(addMonths(store.month, count));
    },
    backToNow() {
      load(monthOf(store.today));
    },
  },
  template: `
    <nav class="month-nav" aria-label="月の切り替え">
      <button class="round" @click="move(-1)" aria-label="前の月"><icon name="left"/></button>
      <h2><small>{{ label.year }}年</small>{{ label.month }}月<button v-if="!isThisMonth" class="now" @click="backToNow">今月へ</button></h2>
      <button class="round" @click="move(1)" aria-label="次の月"><icon name="right"/></button>
    </nav>`,
};

/** 明細を日ごとにまとめた一覧。押すと編集を開く。full なら、日付に年と月も出す。 */
const TransactionList = {
  props: { rows: Array, full: Boolean },
  setup: () => ({ store, yen, categoryIcon, categoryName }),
  computed: {
    /** 新しい順に届くので、順番はそのまま使う。 */
    days() {
      const groups = new Map();
      for (const t of this.rows) {
        if (!groups.has(t.date)) groups.set(t.date, []);
        groups.get(t.date).push(t);
      }
      return [...groups].map(([date, items]) => ({ date, items, expense: sum(items, 'EXPENSE') }));
    },
  },
  methods: {
    label(date) {
      const [year, month] = date.split('-').map(Number);
      return (this.full ? `${year}年${month}月` : '') + dayLabel(date);
    },
    detail(t) {
      return [t.shop && categoryName(t.categoryId), t.memo, paymentName(t.paymentMethodId)].filter(Boolean).join('・');
    },
  },
  template: `
    <section v-for="day in days" :key="day.date" class="day">
      <h3>{{ label(day.date) }}<span v-if="day.expense">{{ yen(day.expense) }}</span></h3>
      <ul class="card">
        <li v-for="t in day.items" :key="t.id">
          <button class="row" @click="store.form = { transaction: t }">
            <pic :name="categoryIcon(t.categoryId)"/>
            <span class="row-text"><b>{{ t.shop || categoryName(t.categoryId) }}</b><small>{{ detail(t) }}</small></span>
            <span class="row-amount" :class="{ income: t.type === 'INCOME' }">{{ t.type === 'INCOME' ? '+' : '' }}{{ yen(t.amount) }}</span>
          </button>
        </li>
      </ul>
    </section>`,
};

/** いくつかから1つを選ぶ。options は [値, 名前] の並び。 */
const Segments = {
  props: ['options', 'modelValue', 'label'],
  emits: ['update:modelValue'],
  template: `
    <div class="segments" role="radiogroup" :aria-label="label">
      <button v-for="[value, name] in options" :key="value" type="button" role="radio" :aria-checked="modelValue === value"
        @click="$emit('update:modelValue', value)">{{ name }}</button>
    </div>`,
};

/** 名前とまちがいの知らせがついた入力欄。中にボタンが並ぶときは group にする。 */
const Field = {
  props: { label: String, note: String, error: String, group: Boolean },
  template: `
    <component :is="group ? 'div' : 'label'" class="field" :role="group ? 'group' : null" :aria-label="group ? label : null">
      <span>{{ label }}</span><slot/>
      <small v-if="note" class="below">{{ note }}</small>
      <em v-if="error" role="alert">{{ error }}</em>
    </component>`,
};

/** パスワードの欄。スマホのパスワード保存が使えるように、name と autocomplete をつける。isNew は、新しく決めるとき。 */
const PasswordInput = {
  props: { modelValue: String, isNew: Boolean },
  emits: ['update:modelValue'],
  data: () => ({ shown: false }),
  template: `
    <span class="password"><input name="password" :type="shown ? 'text' : 'password'" :value="modelValue" maxlength="100"
        :autocomplete="isNew ? 'new-password' : 'current-password'" :passwordrules="isNew ? 'minlength: 10;' : null"
        autocapitalize="none" spellcheck="false" @input="$emit('update:modelValue', $event.target.value)">
      <button type="button" class="text-button" @click="shown = !shown">{{ shown ? '隠す' : '見る' }}</button></span>`,
};

const MoneyInput = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: `
    <span class="amount-box"><input :value="modelValue" @input="$emit('update:modelValue', $event.target.value)"
      inputmode="numeric" autocomplete="off" placeholder="0"><span>円</span></span>`,
};

/** カテゴリと支払い方法を選ぶ欄。固定費とサブスクで使う。input の categoryId と paymentMethodId を直接変える。 */
const ChoiceFields = {
  props: { input: Object, errors: Object },
  data() {
    return { first: { ...this.input } };
  },
  computed: {
    categories() {
      return categoriesOf('EXPENSE', this.first.categoryId);
    },
    payments() {
      return selectable(store.payments, this.first.paymentMethodId);
    },
  },
  template: `
    <field label="カテゴリ" :error="errors.categoryId">
      <select v-model="input.categoryId"><option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option></select>
    </field>
    <field label="支払い方法" :error="errors.paymentMethodId">
      <select v-model="input.paymentMethodId"><option :value="null">なし</option><option v-for="p in payments" :key="p.id" :value="p.id">{{ p.name }}</option></select>
    </field>`,
};

/** 上に重ねて出す入力の画面。form は useForm() の戻り値。action は決めるボタンの名前で、null なら出さない。small なら、下から少しだけ出す。 */
const Sheet = {
  props: { title: String, form: Object, action: { default: '保存する' }, small: Boolean },
  emits: ['close', 'save'],
  mounted() {
    this.$refs.dialog.showModal();
  },
  template: `
    <dialog ref="dialog" class="sheet" :class="{ small }" :aria-label="title" @cancel.prevent="$emit('close')">
      <form @submit.prevent="$emit('save')" novalidate>
        <header class="sheet-head">
          <button type="button" class="secondary small" @click="$emit('close')">やめる</button><h2>{{ title }}</h2><span></span>
        </header>
        <div class="sheet-body"><slot/></div>
        <footer v-if="action" class="sheet-foot">
          <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>
          <button class="primary" :disabled="form.busy">{{ form.busy ? '保存しています…' : action }}</button>
        </footer>
      </form>
    </dialog>`,
};

/** 押すと、本当にするか聞く。 */
const ConfirmButton = {
  props: { label: String, question: String, yes: String, busy: Boolean },
  emits: ['yes'],
  data: () => ({ asking: false }),
  template: `
    <div class="delete-area">
      <button v-if="!asking" type="button" class="text-button danger" @click="asking = true">{{ label }}</button>
      <template v-else>
        <p>{{ question }}</p>
        <button type="button" class="text-button" @click="asking = false">やめておく</button>
        <button type="button" class="text-button danger" :disabled="busy" @click="$emit('yes')">{{ yes }}</button>
      </template>
    </div>`,
};

/** 読み込めなかったときの知らせ。loader は useLoad() の戻り値。 */
const LoadError = {
  props: ['loader'],
  template: `
    <p v-if="loader.error" class="error" role="alert">{{ loader.error }}
      <button class="secondary small" @click="loader.reload()">もう一度読み込む</button></p>`,
};

export const parts = {
  Icon, PageHead, MonthNav, TransactionList, Segments, Field, PasswordInput, MoneyInput, ChoiceFields, Sheet, ConfirmButton, LoadError,
};
