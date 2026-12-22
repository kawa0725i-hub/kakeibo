import { yen } from '../format.js';
import { store, sum } from '../store.js';

export const Month = {
  setup: () => ({ store, sum, yen }),
  template: `
    <page-head title="月の明細" back="home"/>
    <month-nav/>
    <section class="card figures" aria-label="この月の合計">
      <span>支出<b>{{ yen(sum(store.rows, 'EXPENSE')) }}</b></span>
      <span>収入<b class="income">{{ yen(sum(store.rows, 'INCOME')) }}</b></span>
      <span>件数<b>{{ store.rows.length }}件</b></span>
    </section>
    <transaction-list :rows="store.rows"/>
    <div v-if="!store.rows.length" class="empty"><purse/><p>この月の記録は、まだないよ</p></div>`,
};
