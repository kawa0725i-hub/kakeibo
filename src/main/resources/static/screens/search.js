import { api } from '../api.js';
import { useLoad } from '../composables.js';
import { addMonths, monthOf, yen } from '../format.js';
import { store, sum } from '../store.js';

const WAIT = 250; // 文字を打っている間は、打ち終わるまで待つ

export const Search = {
  setup: () => ({ store, sum, yen }),

  data: () => ({
    text: '', q: '', range: '3', from: '', to: store.today, categoryId: '', paymentMethodId: '', loader: null,
  }),

  created() {
    this.loader = useLoad(
      () => [this.q, ...this.period, this.categoryId, this.paymentMethodId, store.rows],
      () => (this.wrongPeriod ? [] : api.search(...this.period, {
        q: this.q, categoryId: this.categoryId, paymentMethodId: this.paymentMethodId,
      })),
    );
  },

  computed: {
    period() {
      if (this.range === 'free') return [this.from || '0001-01-01', this.to || '9999-12-31'];
      return [`${addMonths(monthOf(store.today), 1 - Number(this.range))}-01`, store.today];
    },
    wrongPeriod() {
      return this.period[0] > this.period[1];
    },
  },

  watch: {
    text(value) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => (this.q = value.trim()), WAIT);
    },
  },

  template: `
    <page-head title="検索"><purse/></page-head>
    <section class="card pad form">
      <field label="店名やメモの文字"><input type="search" v-model="text" placeholder="例：スーパー" autocomplete="off"></field>
      <field label="期間" group :error="wrongPeriod ? '始まりの日は、終わりの日より前にしてください' : ''">
        <segments label="期間" :options="[['1', '今月'], ['3', '3か月'], ['12', '1年'], ['free', '選ぶ']]" v-model="range"/>
        <div v-if="range === 'free'" class="two dates"><input type="date" v-model="from" aria-label="始まりの日"><input type="date" v-model="to" aria-label="終わりの日"></div>
      </field>
      <div class="two">
        <field label="カテゴリ"><select v-model="categoryId"><option value="">全部</option>
          <optgroup v-for="[type, name] in [['EXPENSE', '支出'], ['INCOME', '収入']]" :key="type" :label="name">
            <option v-for="c in store.categories.filter((c) => c.type === type)" :key="c.id" :value="c.id">{{ c.name }}{{ c.hidden ? '（削除ずみ）' : '' }}</option>
          </optgroup></select></field>
        <field label="支払い方法"><select v-model="paymentMethodId"><option value="">全部</option>
          <option v-for="p in store.payments" :key="p.id" :value="p.id">{{ p.name }}{{ p.hidden ? '（削除ずみ）' : '' }}</option></select></field>
      </div>
    </section>
    <load-error :loader="loader"/>
    <template v-if="loader.data">
      <section class="card figures" aria-live="polite">
        <span>見つかった明細<b>{{ loader.data.length }}件</b></span>
        <span>支出<b>{{ yen(sum(loader.data, 'EXPENSE')) }}</b></span>
        <span v-if="sum(loader.data, 'INCOME')">収入<b class="income">{{ yen(sum(loader.data, 'INCOME')) }}</b></span>
      </section>
      <transaction-list :rows="loader.data" full/>
      <div v-if="!loader.data.length" class="empty"><purse mood="worry"/><p>見つからなかったよ。文字を短くするか、期間を広げてみてね</p></div>
    </template>`,
};
