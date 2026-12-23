import { PURSE_NAME } from '../art.js';
import { api } from '../api.js';
import { dayLabel, lastDay, monthOf, yen } from '../format.js';
import { purseTalk } from '../purse-talk.js';
import { go, load, store, sum, toast } from '../store.js';

/** カレンダーのます目は狭いので、10万円からは「12.3万」のように短くする。 */
const shortYen = (n) => (n < 100000 ? n.toLocaleString('ja-JP') : `${Math.floor(n / 1000) / 10}万`);

const isCommute = (t) => t.source === 'COMMUTE';

const firstPick = (month) => (month === monthOf(store.today) ? store.today : `${month}-01`);

export const Home = {
  setup: () => ({ PURSE_NAME, store, go, sum, yen, dayLabel, shortYen }),
  data: () => ({ picked: firstPick(store.month), busy: false }),

  computed: {
    income() {
      return sum(store.rows, 'INCOME');
    },
    expense() {
      return sum(store.rows, 'EXPENSE');
    },
    left() {
      return store.budget - this.expense;
    },
    rate() {
      return store.budget ? this.expense / store.budget : 0;
    },
    talk() {
      return purseTalk(store);
    },
    /** 1日が何曜日から始まるか。 */
    blanks() {
      const [year, month] = store.month.split('-').map(Number);
      return new Date(year, month - 1, 1).getDay();
    },
    days() {
      return Array.from({ length: Number(lastDay(store.month).slice(8)) }, (_, i) => {
        const date = `${store.month}-${String(i + 1).padStart(2, '0')}`;
        const rows = store.rows.filter((t) => t.date === date);
        const expense = sum(rows, 'EXPENSE');
        return {
          date,
          number: i + 1,
          weekday: (this.blanks + i) % 7,
          income: sum(rows, 'INCOME'),
          expense,
          commute: rows.some(isCommute),
          noSpend: this.isRecorded && date <= store.today && !expense,
        };
      });
    },
    /** 何も記録していない月に、にこにこコインを並べない。 */
    isRecorded() {
      return store.rows.length > 0;
    },
    noSpendCount() {
      return this.days.filter((d) => d.noSpend).length;
    },
    commutes() {
      return store.rows.filter(isCommute);
    },
    pickedCommute() {
      return this.pickedRows.find(isCommute);
    },
    pickedRows() {
      return store.rows.filter((t) => t.date === this.picked);
    },
  },

  watch: {
    'store.month'(month) {
      this.picked = firstPick(month);
    },
  },

  methods: {
    /** 選んだ日を、会社の日にするか取り消す。 */
    async toggleCommute() {
      this.busy = true;
      try {
        await (this.pickedCommute ? api.commute.removeDay(this.picked) : api.commute.addDay(this.picked));
        await load();
      } catch (e) {
        toast(e.message);
      } finally {
        this.busy = false;
      }
    },
  },

  template: `
    <div class="hero">
      <month-nav/>
      <div class="talk">
        <purse :mood="talk.mood" :rate="talk.rate" coins/>
        <p class="bubble" aria-live="polite"><small>{{ PURSE_NAME }}</small><b>{{ talk.title }}</b>{{ talk.text }}</p>
      </div>
    </div>

    <section class="card summary" aria-label="この月の合計">
      <span class="muted">使ったお金</span>
      <strong class="big">{{ yen(expense) }}</strong>
      <div v-if="store.budget" class="budget" :class="{ warn: rate >= 0.8, over: rate >= 1 }">
        <div class="budget-bar"><i :style="{ width: Math.min(rate, 1) * 100 + '%' }"></i></div>
        <p><b>{{ left > 0 ? '残り予算 ' + yen(left) : '予算に達しました' }}</b><span>{{ yen(store.budget) }}の{{ Math.floor(rate * 100) }}%</span></p>
      </div>
      <button v-else class="secondary" @click="go('budget', { month: store.month })">予算を決める</button>
      <p class="pair">
        <span>収入 <b class="income">{{ yen(income) }}</b></span>
        <span>差額 <b>{{ income > expense ? '+' : '' }}{{ yen(income - expense) }}</b></span>
      </p>
    </section>

    <section class="card calendar" aria-label="カレンダー">
      <span v-for="(name, i) in '日月火水木金土'" class="week" :class="'w' + i">{{ name }}</span>
      <span v-for="i in blanks"></span>
      <button v-for="d in days" :key="d.date" :class="['w' + d.weekday, { picked: d.date === picked, today: d.date === store.today }]"
        :aria-pressed="d.date === picked" @click="picked = d.date">
        <b>{{ d.number }}</b>
        <smile v-if="d.noSpend"/><work-bag v-if="d.commute"/>
        <small v-if="d.income" class="income">+{{ shortYen(d.income) }}</small>
        <small v-if="d.expense">{{ shortYen(d.expense) }}</small>
      </button>
      <p v-if="noSpendCount" class="stamp-note"><smile/>お金を使わなかった日が{{ noSpendCount }}日あるよ</p>
      <p v-if="commutes.length" class="stamp-note"><work-bag/>会社の日は{{ commutes.length }}日、{{ yen(sum(commutes, 'EXPENSE')) }}</p>
    </section>

    <button v-if="store.commute || pickedCommute" class="card switch-row" role="switch" :aria-checked="!!pickedCommute" :disabled="busy" @click="toggleCommute">
      <work-bag/><span><b>会社の日</b><small>{{ pickedCommute ? yen(pickedCommute.amount) + 'を記録しました' : '押すと、交通費' + yen(store.commute.fare) + 'を記録します' }}</small></span><i></i>
    </button>

    <transaction-list :rows="pickedRows"/>
    <p v-if="!pickedRows.length" class="notice">{{ dayLabel(picked) }}の記録はありません</p>
    <button class="secondary small" @click="go('month')">この月の明細をすべて見る<icon name="right"/></button>`,
};
