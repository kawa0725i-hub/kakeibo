import { yen } from '../format.js';
import { categoryName, store, sum } from '../store.js';

export const Month = {
  setup: () => ({ store, sum, yen, categoryName }),
  data: () => ({ categoryId: store.params.category ?? '' }),
  computed: {
    rows() {
      return this.categoryId ? store.rows.filter((t) => t.categoryId === this.categoryId) : store.rows;
    },
  },
  template: `
    <page-head title="月の明細" back="home"/>
    <month-nav/>
    <p v-if="categoryId" class="filter">「{{ categoryName(categoryId) }}」だけを表示中<button class="text-button" @click="categoryId = ''">全部見る</button></p>
    <section class="card figures" aria-label="合計">
      <span>支出<b>{{ yen(sum(rows, 'EXPENSE')) }}</b></span>
      <span v-if="!categoryId">収入<b class="income">{{ yen(sum(rows, 'INCOME')) }}</b></span>
      <span>件数<b>{{ rows.length }}件</b></span>
    </section>
    <transaction-list :rows="rows"/>
    <div v-if="!rows.length" class="empty"><purse/><p>この月の記録は、まだないよ</p></div>`,
};
