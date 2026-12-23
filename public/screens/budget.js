import { api } from '../api.js';
import { invalid } from '../book/errors.js';
import { useForm, useLoad } from '../composables.js';
import { addMonths, lastDay, monthOf, parseAmount, yen } from '../format.js';
import { go, load, store, sum, toast } from '../store.js';

const CHOICES = [50000, 80000, 100000, 120000, 150000];
const AHEAD = 12; // 今月から何か月先まで決められるか
const SHOWN = 6; // 一覧に、いつも出す月の数

const nameOf = (month) => `${Number(month.slice(5))}月`;
const amountOf = (amount) => (amount ? yen(amount) : '予算なし');

/** 予算。月を選んで、その月からずっとか、その月だけかを決める。 */
export const Budget = {
  setup() {
    const now = monthOf(store.today);
    return {
      CHOICES, amountOf, nameOf, store, yen, now,
      form: useForm(),
      // 「次の月は○円に戻る」と出すために、1か月多く受け取る
      plan: useLoad(() => null, () => api.budgetPlan(now, AHEAD + 1)),
      spent: useLoad(() => null, async () => sum(await api.transactions(`${now}-01`, lastDay(now)), 'EXPENSE')),
    };
  },
  data: () => ({ month: null, amount: '', until: 'from' }),

  computed: {
    value() {
      return parseAmount(this.amount) || 0;
    },
    at() {
      return this.plan.data.findIndex((x) => x.month === this.month);
    },
    picked() {
      return this.plan.data[this.at];
    },
    isNow() {
      return this.month === this.now;
    },
    /** 一覧に出す月。先のほうに決めた月があれば、そこまで出す。 */
    months() {
      const last = this.plan.data.findLastIndex((x) => x.kind);
      return this.plan.data.slice(0, Math.min(AHEAD, Math.max(SHOWN, last + 1)));
    },
    /** 保存すると、この後の月がどうなるか。 */
    after() {
      const next = this.plan.data[this.at + 1];
      if (this.until === 'once') return `${nameOf(this.month)}だけの予算です。${nameOf(next.month)}は${next.amount ? `${yen(next.amount)}に` : '予算なしに'}なります。`;
      const change = this.plan.data.slice(this.at + 1).find((x) => x.kind);
      return `${nameOf(this.month)}から先、ずっと使います。${change ? `先に決めてある${nameOf(change.month)}の${yen(change.amount)}は、そのまま残ります。` : ''}`;
    },
  },

  watch: {
    /** 受け取ったら、ホームで見ていた月か、今月を開く。 */
    'plan.data'(plan) {
      if (!plan) return;
      const wanted = this.month ?? store.params.month;
      this.open(plan.slice(0, AHEAD).some((x) => x.month === wanted) ? wanted : this.now);
    },
  },

  methods: {
    open(month) {
      this.form.reset();
      this.month = month;
      const { amount, kind } = this.picked;
      this.amount = amount?.toLocaleString('ja-JP') ?? '';
      // 先の月は、旅行などで1か月だけ変えることが多い
      this.until = kind ?? (this.isNow ? 'from' : 'once');
    },
    move(count) {
      this.open(addMonths(this.month, count));
    },
    pickMonth(month) {
      this.open(month);
      scrollTo(0, 0);
    },
    async save() {
      const done = await this.form.run(async () => {
        if (!this.value) throw invalid({ amount: this.amount.trim() ? '金額は1円以上の数字で入れてください' : '金額を入れてください' });
        await api.saveBudget(this.month, this.value, this.until === 'once');
      });
      if (!done) return;
      toast(`${nameOf(this.month)}の予算を決めました`);
      if (!this.isNow) return this.refresh();
      await load(this.now);
      go('home');
    },
    async remove() {
      if (!(await this.form.run(() => api.removeBudget(this.month)))) return;
      toast('やめました');
      await this.refresh();
    },
    async refresh() {
      await Promise.all([this.plan.reload(), load()]);
    },
  },

  template: `
    <page-head title="予算" back="settings"/>
    <load-error :loader="plan"/>
    <template v-if="plan.data && month">
      <form class="form" @submit.prevent="save" novalidate>
        <nav class="month-nav" aria-label="月の切り替え">
          <button type="button" class="round" :disabled="!at" @click="move(-1)" aria-label="前の月"><icon name="left"/></button>
          <h2><small>{{ month.slice(0, 4) }}年</small>{{ nameOf(month) }}</h2>
          <button type="button" class="round" :disabled="at === ${AHEAD - 1}" @click="move(1)" aria-label="次の月"><icon name="right"/></button>
        </nav>
        <field :label="nameOf(month) + 'の予算'" :error="form.errors.amount"><money-input v-model="amount" :class="{ invalid: form.errors.amount }"/></field>
        <div class="chips">
          <button v-for="n in CHOICES" :key="n" type="button" class="chip-button" @click="amount = n.toLocaleString('ja-JP')">{{ yen(n) }}</button>
        </div>
        <segments label="いつまで使うか" :options="[['from', 'この月からずっと'], ['once', 'この月だけ']]" v-model="until"/>
        <p class="card pad">{{ after }}
          <template v-if="isNow && spent.data !== null"><br>今月は、もう<b>{{ yen(spent.data) }}</b>使いました。<template v-if="value">この予算だと、<b>{{ value > spent.data ? '残りは' + yen(value - spent.data) + 'です。' : '予算に達しています。' }}</b></template></template></p>
        <p v-if="form.message && !form.errors.amount" class="form-message" role="alert">{{ form.message }}</p>
        <button class="primary" :disabled="form.busy">{{ form.busy ? '保存しています…' : '保存する' }}</button>
        <button v-if="picked.kind === 'once' || (picked.kind && !isNow)" type="button" class="text-button danger" :disabled="form.busy" @click="remove">
          {{ nameOf(month) }}{{ picked.kind === 'once' ? 'だけの予算をやめる' : 'からの変更をやめる' }}</button>
      </form>
      <section class="group"><h3>これからの予算</h3>
        <ul class="card links"><li v-for="x in months" :key="x.month"><button :aria-pressed="x.month === month" @click="pickMonth(x.month)">
          <span>{{ nameOf(x.month) }}</span><small>{{ x.kind === 'once' ? 'この月だけ ' : x.kind && x.month !== now ? 'この月から ' : '' }}<b>{{ amountOf(x.amount) }}</b></small><icon name="right"/>
        </button></li></ul></section>
    </template>`,
};
