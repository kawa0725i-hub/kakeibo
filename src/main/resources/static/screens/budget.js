import { api } from '../api.js';
import { lastDay, monthOf, parseAmount, yen } from '../format.js';
import { go, load, store, sum, toast } from '../store.js';

const CHOICES = [50000, 80000, 100000, 120000, 150000];

export const Budget = {
  setup: () => ({ CHOICES, yen }),
  data: () => ({ month: monthOf(store.today), amount: '', spent: 0, error: '', busy: false }),

  computed: {
    value() {
      return parseAmount(this.amount) || 0;
    },
  },

  /** ホームで別の月を見ていても、ここでは今月の予算を決める。 */
  async created() {
    try {
      const [budget, rows] = await Promise.all([
        api.budget(this.month),
        api.transactions(`${this.month}-01`, lastDay(this.month)),
      ]);
      this.spent = sum(rows, 'EXPENSE');
      if (budget && !this.amount) this.pick(budget);
    } catch (e) {
      this.error = e.message;
    }
  },

  methods: {
    pick(amount) {
      this.amount = amount.toLocaleString('ja-JP');
    },
    async save() {
      if (this.busy) return;
      if (!this.value) {
        this.error = this.amount.trim() ? '金額は1円以上の数字で入れてください' : '金額を入れてください';
        return;
      }
      this.busy = true;
      this.error = '';
      try {
        await api.saveBudget(this.month, this.value);
        await load(this.month);
        toast('予算を決めました');
        go('home');
      } catch (e) {
        this.error = e.fields?.amount ?? e.message;
      } finally {
        this.busy = false;
      }
    },
  },

  template: `
    <page-head title="予算" back="settings"/>
    <form class="form" @submit.prevent="save" novalidate>
      <label class="field">
        <span>1か月の予算</span>
        <span class="amount-box" :class="{ invalid: error }">
          <input v-model="amount" inputmode="numeric" autocomplete="off" placeholder="0"><span>円</span>
        </span>
        <em v-if="error" role="alert">{{ error }}</em>
      </label>
      <div class="chips">
        <button v-for="n in CHOICES" :key="n" type="button" class="chip-button" @click="pick(n)">{{ yen(n) }}</button>
      </div>
      <p class="card pad">今月は、もう<b>{{ yen(spent) }}</b>使いました。
        <template v-if="value"><br>この予算だと、<b>{{ value > spent ? '残りは' + yen(value - spent) + 'です。' : '予算に達しています。' }}</b></template></p>
      <button class="primary" :disabled="busy">{{ busy ? '保存しています…' : '保存する' }}</button>
      <p class="muted center">今月から使われます。前の月の予算は変わりません。</p>
    </form>`,
};
