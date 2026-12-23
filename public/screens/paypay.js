import { api } from '../api.js';
import { AppError } from '../book/errors.js';
import { readPaypay } from '../book/paypay.js';
import { useForm } from '../composables.js';
import { monthDay, monthOf, yen } from '../format.js';
import { categoriesOf, go, load, store, toast } from '../store.js';

const ACCEPT = '.csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,text/plain'; // Android は、CSVの呼び名がいろいろある
const SAME = ['same', '今ある明細と同じ'];
const SKIP = ['skip', '入れない'];

/** PayPayの取引1件。押して、どうするかとカテゴリを選ぶ。 */
const PaypayRow = {
  props: { row: Object },
  emits: ['category'],
  setup: () => ({ monthDay, yen }),
  computed: {
    label() {
      const { state, kind, label, before } = this.row;
      if (state === 'done') return '取り込み済み';
      if (before) return '前に入れなかったもの';
      if (kind === 'PAY') return this.row.first ? '初めての店' : '';
      return { SENT: '送ったお金', RECEIVED: '受け取ったお金', UNREADABLE: '読めませんでした' }[kind] ?? label;
    },
    /** 選んでもらうもの。ふつうの支払いは、入れないときだけ押す。 */
    options() {
      const { state, kind, twin, type } = this.row;
      if (['done', 'new'].includes(state) || ['CHARGE', 'UNREADABLE'].includes(kind)) return [];
      const add = kind === 'PAY' ? '入れる' : type === 'INCOME' ? '収入にする' : '支出にする';
      if (!twin) return [['add', add], SKIP];
      return kind === 'PAY' ? [SAME, ['add', '別の支払い']] : [SAME, ['add', add], SKIP];
    },
    categories() {
      return categoriesOf(this.row.type);
    },
  },
  template: `
    <li :class="{ todo: !row.choice, off: row.choice === 'skip' }">
      <p class="line"><b>{{ row.shop || row.label }}</b><b v-if="row.amount" class="row-amount" :class="{ income: row.type === 'INCOME' }">{{ row.type === 'INCOME' ? '+' : '' }}{{ yen(row.amount) }}</b></p>
      <p class="line sub"><span>{{ row.date ? monthDay(row.date) : '' }} {{ row.time }}</span><span>{{ label }}</span></p>
      <p v-if="row.twin" class="twin"><icon name="warn"/>{{ monthDay(row.twin.date) }}の{{ row.twin.shop || '明細' }} {{ yen(row.twin.amount) }}と、同じ支払いかもしれません</p>
      <div v-if="options.length" class="chips">
        <label v-for="[value, name] in options" :key="value" class="chip"><input type="radio" :name="row.key" :value="value" v-model="row.choice"><span>{{ name }}</span></label>
      </div>
      <div v-if="row.choice === 'add' || row.state === 'new'" class="inline">
        <select v-if="row.choice === 'add'" v-model="row.categoryId" aria-label="カテゴリ" @change="$emit('category', row)"><option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option></select>
        <label v-if="row.state === 'new'" class="chip"><input type="checkbox" v-model="row.choice" true-value="skip" false-value="add"><span>入れない</span></label></div>
    </li>`,
};

/** PayPayの取引履歴（CSV）を選び、1件ずつ確かめてから、まとめて入れる。 */
export const Paypay = {
  components: { PaypayRow },
  setup: () => ({ ACCEPT, go, form: useForm() }),
  data: () => ({ rows: null }),
  mounted() {
    if (!store.seen.includes('paypay')) go('guide', { name: 'paypay' }); // 初めてなら、先に案内を見せる
  },
  computed: {
    groups() {
      const of = (...states) => this.rows.filter((row) => states.includes(row.state));
      return { ask: of('ask'), new: of('new'), off: of('off', 'done') };
    },
    left() {
      return this.rows.filter((row) => !row.choice).length;
    },
    adding() {
      return this.rows.filter((row) => row.choice === 'add').length;
    },
    period() {
      const dates = this.rows.map((row) => row.date).filter(Boolean).sort();
      return dates.length ? `${monthDay(dates[0])}から${monthDay(dates.at(-1))}まで、` : '';
    },
  },
  methods: {
    pick(event) {
      const [file] = event.target.files;
      event.target.value = ''; // 同じファイルを、もう一度選べるようにする
      if (!file) return;
      this.form.run(async () => {
        try {
          this.rows = await api.paypay.plan(readPaypay(await file.arrayBuffer()));
          scrollTo(0, 0);
        } catch (e) {
          if (e instanceof AppError) throw e;
          console.error(e);
          throw new AppError(0, 'ファイルを開けませんでした。もう一度選んでください');
        }
      });
    },
    /** 同じ店のほかの分も、まだ自分で選んでいなければ同じカテゴリにする。 */
    sameCategory(row) {
      row.picked = true;
      const others = this.rows.filter((x) => x !== row && !x.picked && x.choice === 'add' && x.type === row.type && x.shop === row.shop);
      for (const x of others) x.categoryId = row.categoryId;
      if (row.shop && others.length) toast(`${row.shop}のほかの${others.length}件も、同じにしました`);
    },
    async save() {
      if (this.left) {
        this.$el.parentElement.querySelector('.todo').scrollIntoView({ block: 'center' });
        toast(`あと${this.left}件、選んでください`);
        return;
      }
      await this.form.run(async () => {
        const { added, date } = await api.paypay.add(this.rows);
        if (date) store.month = monthOf(date);
        await load();
        go('home');
        toast(added ? `${added}件を入れました` : '新しく入れたものはありません');
      });
    },
  },
  template: `
    <page-head title="PayPayの取り込み" back="home"><button class="round" aria-label="使い方を見る" @click="go('guide', { name: 'paypay' })"><icon name="help"/></button></page-head>
    <template v-if="!rows">
      <section class="card pad form">
        <p>PayPayのアプリで保存した、取引履歴のファイル（CSV）を選んでください。</p>
        <label class="primary file-button">{{ form.busy ? '読んでいます…' : 'ファイルを選ぶ' }}<input type="file" :accept="ACCEPT" :disabled="form.busy" @change="pick"></label>
        <button class="text-button" @click="go('guide', { name: 'paypay' })">ファイルの保存のしかたを見る</button>
      </section>
      <p class="muted center">ファイルはスマホの中で読みます。外には送りません。同じものを2回選んでも、二重には入りません。</p>
    </template>
    <template v-else>
      <p class="muted center">{{ period }}{{ rows.length }}件ありました。</p>
      <section v-if="groups.ask.length" class="group"><h3>選んでください（{{ groups.ask.length }}件）</h3>
        <ul class="card imports"><paypay-row v-for="row in groups.ask" :key="row.key" :row="row" @category="sameCategory"/></ul></section>
      <section v-if="groups.new.length" class="group"><h3>新しく入れるもの（{{ groups.new.length }}件）</h3>
        <ul class="card imports"><paypay-row v-for="row in groups.new" :key="row.key" :row="row" @category="sameCategory"/></ul></section>
      <details v-if="groups.off.length" class="group"><summary>入れないもの（{{ groups.off.length }}件）</summary>
        <p class="muted">チャージは、お金を移しただけなので入れません。</p>
        <ul class="card imports"><paypay-row v-for="(row, i) in groups.off" :key="i" :row="row" @category="sameCategory"/></ul></details>
      <p v-if="left" class="center note" role="status">あと{{ left }}件、選んでください</p>
      <button class="primary" :disabled="form.busy" @click="save">{{ form.busy ? '保存しています…' : adding ? adding + '件を入れる' : 'これで終わる' }}</button>
      <button class="text-button" :disabled="form.busy" @click="rows = null">ほかのファイルを選ぶ</button>
    </template>
    <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>`,
};
