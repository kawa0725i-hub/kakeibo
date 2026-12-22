import { api } from '../api.js';
import { useLoad } from '../composables.js';
import { monthOf, yen } from '../format.js';
import { categoryIcon, categoryName, go, load, store } from '../store.js';

const GraphTabs = {
  props: ['now'],
  setup: () => ({ go }),
  template: `<segments label="グラフの種類" :options="[['graph', '年間'], ['category-graph', 'カテゴリ別']]" :model-value="now" @update:model-value="go"/>`,
};

const compare = (n, base) => (n === 0 ? `${base}と同じ` : `${base}より${yen(Math.abs(n))}${n > 0 ? '多い' : '少ない'}`);

/** 年間グラフ。棒は細くて指で押しにくいので、なぞっても、矢印でも選べる。 */
export const YearGraph = {
  components: { GraphTabs },

  data() {
    const [year, picked] = monthOf(store.today).split('-').map(Number);
    return { type: 'EXPENSE', year, picked, loader: null };
  },

  created() {
    this.loader = useLoad(() => [this.year, store.rows], () => api.yearSummary(this.year));
  },

  computed: {
    field() {
      return this.type === 'INCOME' ? 'income' : 'expense';
    },
    label() {
      return this.type === 'INCOME' ? '入金' : '出金';
    },
    months() {
      return this.loader.data.months.map((m, i) => ({ number: i + 1, amount: m[this.field] }));
    },
    average() {
      return this.loader.data[this.field];
    },
    top() {
      return Math.max(1, ...this.months.map((m) => m.amount));
    },
    amount() {
      return this.months[this.picked - 1].amount;
    },
    note() {
      return this.amount ? compare(this.amount - this.average.amount, '月平均') : '記録がありません';
    },
  },

  methods: {
    yen,
    /** 1か月ずつ動かす。12月の次は、次の年の1月。 */
    step(count) {
      const month = this.picked + count;
      if (month < 1) this.year--;
      if (month > 12) this.year++;
      this.picked = ((month + 11) % 12) + 1;
    },
    /** 指の横の位置から月を選ぶ。 */
    slide(event) {
      if (event.type === 'pointermove' && !event.buttons) return;
      const box = event.currentTarget.getBoundingClientRect();
      const month = Math.floor(((event.clientX - box.left) / box.width) * 12) + 1;
      this.picked = Math.min(12, Math.max(1, month));
    },
    async openMonth() {
      await load(`${this.year}-${String(this.picked).padStart(2, '0')}`);
      go('month');
    },
  },

  template: `
    <page-head title="グラフ"><purse/></page-head>
    <graph-tabs now="graph"/>
    <nav class="month-nav" aria-label="年の切り替え">
      <button class="round" @click="year--" aria-label="前の年"><icon name="left"/></button>
      <h2>{{ year }}年</h2>
      <button class="round" @click="year++" aria-label="次の年"><icon name="right"/></button>
    </nav>
    <load-error :loader="loader"/>
    <section v-if="loader.data" class="card pad" :class="{ blue: type === 'INCOME' }">
      <segments label="入金か出金か" :options="[['INCOME', '入金'], ['EXPENSE', '出金']]" v-model="type"/>
      <div class="picked-month">
        <button class="round" @click="step(-1)" aria-label="前の月"><icon name="left"/></button>
        <p aria-live="polite"><span>{{ picked }}月の{{ label }}</span><strong>{{ yen(amount) }}</strong><small>{{ note }}</small></p>
        <button class="round" @click="step(1)" aria-label="次の月"><icon name="right"/></button>
      </div>
      <div class="chart" @pointerdown="slide" @pointermove="slide">
        <div class="bars">
          <i v-if="average.amount" class="average" :style="{ bottom: (average.amount / top) * 100 + '%' }"></i>
          <button v-for="m in months" :key="m.number" :aria-pressed="m.number === picked" :aria-label="m.number + '月 ' + yen(m.amount)"
            @click="picked = m.number"><i :style="{ height: (m.amount / top) * 100 + '%' }"></i></button>
        </div>
        <div class="bar-names" aria-hidden="true"><span v-for="m in months" :key="m.number" :class="{ on: m.number === picked }">{{ m.number }}</span></div>
      </div>
      <p class="hint">グラフを指でなぞると、月を選べるよ</p>
      <p class="average-text"><i></i>月平均 <b>{{ yen(average.amount) }}</b><small>（記録がある{{ average.months }}か月）</small></p>
      <button class="secondary" @click="openMonth">{{ picked }}月の明細を見る</button>
    </section>`,
};

export const CategoryGraph = {
  components: { GraphTabs },
  setup: () => ({
    store, go, yen, compare, categoryIcon, categoryName,
    loader: useLoad(() => store.rows, () => api.monthSummary(store.month)),
  }),
  computed: {
    summary() {
      return this.loader.data;
    },
    top() {
      return Math.max(1, ...this.summary.categories.map((c) => c.expense));
    },
  },
  template: `
    <page-head title="グラフ"><purse/></page-head>
    <graph-tabs now="category-graph"/>
    <month-nav/>
    <load-error :loader="loader"/>
    <template v-if="summary">
      <section class="card total">
        <span class="muted">使ったお金</span><strong class="big">{{ yen(summary.expense) }}</strong>
        <p v-if="summary.categories.length" class="muted">{{ compare(summary.expense - summary.previousExpense, '先月') }}</p>
      </section>
      <ul v-if="summary.categories.length" class="card shares">
        <li v-for="c in summary.categories" :key="c.categoryId">
          <button @click="go('month', { category: c.categoryId })">
            <pic :name="categoryIcon(c.categoryId)"/>
            <span class="share-body">
              <span class="line"><b>{{ categoryName(c.categoryId) }}</b><b>{{ yen(c.expense) }}</b></span>
              <span class="share"><i v-if="c.expense" :style="{ width: (c.expense / top) * 100 + '%' }"></i></span>
              <span class="line sub"><span>{{ summary.expense ? Math.round((c.expense / summary.expense) * 100) : 0 }}%</span><span>{{ compare(c.expense - c.previousExpense, '先月') }}</span></span>
            </span>
          </button>
        </li>
      </ul>
      <div v-else class="empty"><purse/><p>この月の支出は、まだないよ</p></div>
    </template>`,
};
