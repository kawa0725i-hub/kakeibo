// いろいろな画面で使う部品
import { addMonths, dayLabel, monthOf, yen } from './format.js';
import { categoryName, go, load, paymentName, store, sum, wantedMonth } from './store.js';

const icons = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  add: 'M12 5v14M5 12h14',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
};

const Icon = {
  props: { name: String },
  setup: () => ({ icons }),
  template: `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="icons[name]"/></svg>`,
};

const PageHead = {
  props: { title: String, back: String },
  setup: () => ({ go }),
  template: `
    <header class="page-head">
      <button v-if="back" class="round" @click="go(back)" aria-label="戻る"><icon name="left"/></button>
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
      load(addMonths(wantedMonth(), count));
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

/** 明細を日ごとにまとめた一覧。押すと編集を開く。 */
const TransactionList = {
  props: { rows: Array },
  setup: () => ({ store, yen, dayLabel, categoryName }),
  computed: {
    /** サーバーが新しい順に返すので、順番はそのまま使う。 */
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
    detail(t) {
      return [t.shop && categoryName(t.categoryId), t.memo, paymentName(t.paymentMethodId)].filter(Boolean).join('・');
    },
  },
  template: `
    <section v-for="day in days" :key="day.date" class="day">
      <h3>{{ dayLabel(day.date) }}<span v-if="day.expense">{{ yen(day.expense) }}</span></h3>
      <ul class="card">
        <li v-for="t in day.items" :key="t.id">
          <button class="row" @click="store.form = { transaction: t }">
            <cat-pic :name="categoryName(t.categoryId)"/>
            <span class="row-text"><b>{{ t.shop || categoryName(t.categoryId) }}</b><small>{{ detail(t) }}</small></span>
            <span class="row-amount" :class="{ income: t.type === 'INCOME' }">{{ t.type === 'INCOME' ? '+' : '' }}{{ yen(t.amount) }}</span>
          </button>
        </li>
      </ul>
    </section>`,
};

export const parts = { Icon, PageHead, MonthNav, TransactionList };
