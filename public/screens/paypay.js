import { api } from '../api.js';
import { AppError } from '../book/errors.js';
import { readPaypay } from '../book/paypay.js';
import { useForm } from '../composables.js';
import { monthDay, monthOf, today, yen } from '../format.js';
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
      if (kind === 'PAY') return this.row.blurry ? '店名を確かめて' : this.row.first ? '初めての店' : '';
      return { SENT: '送ったお金', RECEIVED: '受け取ったお金', UNREADABLE: '読めませんでした' }[kind] ?? label;
    },
    /** 選んでもらうもの。ふつうの支払いは、入れないときだけ押す。 */
    options() {
      const { state, kind, twin, type } = this.row;
      if (['done', 'new'].includes(state) || ['CHARGE', 'FAILED', 'UNREADABLE'].includes(kind)) return [];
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
      <p class="line"><b>{{ row.shop || row.label || '店名なし' }}</b><b v-if="row.amount" class="row-amount" :class="{ income: row.type === 'INCOME' }">{{ row.type === 'INCOME' ? '+' : '' }}{{ yen(row.amount) }}</b></p>
      <p class="line sub"><span>{{ row.date ? monthDay(row.date) : '' }} {{ row.time }}</span><span>{{ label }}</span></p>
      <p v-if="row.twin" class="twin"><icon name="warn"/>{{ monthDay(row.twin.date) }}の{{ row.twin.shop || '明細' }} {{ yen(row.twin.amount) }}と、同じ支払いかもしれません</p>
      <p v-if="row.unsure && row.state === 'ask'" class="twin"><icon name="warn"/>金額か日時を読みまちがえているかもしれません。PayPayの画面と比べてください</p>
      <div v-if="options.length" class="chips">
        <label v-for="[value, name] in options" :key="value" class="chip"><input type="radio" :name="row.key" :value="value" v-model="row.choice"><span>{{ name }}</span></label>
      </div>
      <input v-if="row.blurry && row.choice === 'add'" v-model="row.shop" maxlength="100" aria-label="店名">
      <div v-if="row.choice === 'add' || row.state === 'new'" class="inline">
        <select v-if="row.choice === 'add'" v-model="row.categoryId" aria-label="カテゴリ" @change="$emit('category', row)"><option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option></select>
        <label v-if="row.state === 'new'" class="chip"><input type="checkbox" v-model="row.choice" true-value="skip" false-value="add"><span>入れない</span></label></div>
    </li>`,
};

/** PayPayの取引履歴を、スクショかファイル（CSV）で選び、1件ずつ確かめてから、まとめて入れる。 */
export const Paypay = {
  components: { PaypayRow },
  setup: () => ({ ACCEPT, go, monthDay, form: useForm() }),
  data: () => ({ rows: null, gaps: [], reading: null }), // reading は、スクショをどこまで読んだか（0 から 1）
  mounted() {
    if (!store.seen.some((name) => name.startsWith('paypay'))) go('guide', { name: 'paypay-shots' }); // 初めてなら、先に案内を見せる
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
    pickFile(event) {
      this.pick(event, async ([file]) => ({ rows: readPaypay(await file.arrayBuffer()), gaps: [] }));
    },
    pickShots(event) {
      this.pick(event, async (files) => {
        this.reading = 0;
        // 大きいので、使うときに初めて受け取る
        const { readShots } = await import('../receipt/read-shots.js');
        return readShots(files, today(), (done) => (this.reading = done));
      });
    },
    /** 選んだものを read で読んで、1件ずつどうするかの案を出す。 */
    pick(event, read) {
      const files = [...event.target.files];
      event.target.value = ''; // 同じものを、もう一度選べるようにする
      if (!files.length) return;
      this.form.run(async () => {
        try {
          const { rows, gaps } = await read(files);
          Object.assign(this, { rows: await api.paypay.plan(rows), gaps });
          scrollTo(0, 0);
        } catch (e) {
          if (e instanceof AppError) throw e;
          console.error(e);
          throw new AppError(0, '読み取れませんでした。もう一度選んでください');
        } finally {
          this.reading = null;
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
    <page-head title="PayPayの取り込み" back="home"><button class="round" aria-label="使い方を見る" @click="go('guide')"><icon name="help"/></button></page-head>
    <section v-if="reading !== null" class="card pad reading" role="status"><purse mood="happy"/><b>読み取っています… {{ Math.floor(reading * 100) }}%</b>
      <p class="muted center">このまま、開いて待ってね。最初の1回は、少し長くかかります。</p></section>
    <template v-else-if="!rows">
      <p class="center">PayPayの「取引履歴」を、どちらかで入れてください。</p>
      <ul class="menu-cards">
        <li><label><input type="file" accept="image/*" multiple :disabled="form.busy" @change="pickShots"><pic name="picture" tone="3"/><span><b>スクショを選ぶ</b><small>取引履歴の画面。何枚でも、まとめて選べます</small></span></label></li>
        <li><label><input type="file" :accept="ACCEPT" :disabled="form.busy" @change="pickFile"><pic name="file" tone="6"/><span><b>ファイルを選ぶ</b><small>PayPayで保存したCSV。1か月分を、もれなく入れられます</small></span></label></li>
      </ul>
      <button class="text-button" @click="go('guide', { name: 'paypay-shots' })">スクショの撮り方を見る</button>
      <button class="text-button" @click="go('guide', { name: 'paypay' })">ファイルの保存のしかたを見る</button>
      <p class="muted center">スクショもファイルも、スマホの中で読みます。外には送りません。同じものを2回入れても、二重には入りません。</p>
    </template>
    <template v-else>
      <p class="muted center">{{ period }}{{ rows.length }}件ありました。</p>
      <section v-if="gaps.length" class="alert"><icon name="warn"/><div><b>つながっていないところがあります</b>
        <ul class="gaps"><li v-for="[newer, older] in gaps">{{ monthDay(older.date) }} {{ older.time }} 〜 {{ newer.date === older.date ? '' : monthDay(newer.date) }} {{ newer.time }}</li></ul>
        <p>このあいだに取引があれば、そこも撮って入れてください。同じものは二重には入りません。</p></div></section>
      <section v-if="groups.ask.length" class="group"><h3>選んでください（{{ groups.ask.length }}件）</h3>
        <ul class="card imports"><paypay-row v-for="row in groups.ask" :key="row.key" :row="row" @category="sameCategory"/></ul></section>
      <section v-if="groups.new.length" class="group"><h3>新しく入れるもの（{{ groups.new.length }}件）</h3>
        <ul class="card imports"><paypay-row v-for="row in groups.new" :key="row.key" :row="row" @category="sameCategory"/></ul></section>
      <details v-if="groups.off.length" class="group"><summary>入れないもの（{{ groups.off.length }}件）</summary>
        <p class="muted">チャージは、お金を移しただけなので入れません。失敗した支払いと、ポイントも入れません。</p>
        <ul class="card imports"><paypay-row v-for="(row, i) in groups.off" :key="i" :row="row" @category="sameCategory"/></ul></details>
      <p v-if="left" class="center note" role="status">あと{{ left }}件、選んでください</p>
      <button class="primary" :disabled="form.busy" @click="save">{{ form.busy ? '保存しています…' : adding ? adding + '件を入れる' : 'これで終わる' }}</button>
      <button class="text-button" :disabled="form.busy" @click="rows = null">選び直す</button>
    </template>
    <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>`,
};
