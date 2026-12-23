import { api } from './api.js';
import { AppError } from './book/errors.js';
import { today } from './format.js';
import { go, store } from './store.js';

/** 「＋登録」を押したときの、登録のしかたを選ぶ画面。写真を選んだら、読み取りが終わるまで待つ。 */
export const AddMenu = {
  setup: () => ({ store }),
  data: () => ({ reading: false, message: '' }),
  unmounted() {
    this.closed = true;
  },
  methods: {
    close() {
      store.adding = false;
    },
    byHand() {
      this.close();
      store.form = { transaction: null };
    },
    open(screen, params) {
      this.close();
      go(screen, params);
    },
    async read(event) {
      const [file] = event.target.files;
      event.target.value = ''; // 同じ写真を、もう一度選べるようにする
      if (!file) return;
      Object.assign(this, { reading: true, message: '' });
      try {
        // 大きいので、使うときに初めて受け取る
        const { readReceipt } = await import('./receipt/read.js');
        const found = await readReceipt(file, today());
        const hint = await api.receipts.hint({ shop: found.shop, payment: found.payment });
        if (this.closed) return;
        store.form = { transaction: null, draft: { ...found, ...hint, memo: found.items, doubts: hint.known ? found.doubts.filter((x) => x !== 'shop') : found.doubts } };
        this.close();
      } catch (e) {
        if (!(e instanceof AppError)) console.error(e);
        this.message = e instanceof AppError ? e.message : '読み取れませんでした。もう一度試すか、手で入力してください';
      } finally {
        this.reading = false;
      }
    },
  },
  template: `
    <sheet title="登録する" small :action="null" @close="close">
      <div v-if="reading" class="reading" role="status"><purse mood="happy"/><b>読み取っています…</b>
        <p class="muted center">10秒ぐらい待ってね。最初の1回は、もう少しかかります。</p></div>
      <template v-else>
        <p v-if="message" class="form-message" role="alert">{{ message }}</p>
        <ul class="menu-cards">
          <li><button type="button" @click="byHand"><pic name="pen" tone="4"/><span><b>手で入力</b><small>金額とカテゴリを自分で入れる</small></span></button></li>
          <li><component :is="store.seen.includes('receipt') ? 'label' : 'button'" type="button" @click="store.seen.includes('receipt') || open('guide', { name: 'receipt', then: 'add' })">
            <input v-if="store.seen.includes('receipt')" type="file" accept="image/*" capture="environment" @change="read"><pic name="camera" tone="1"/><span><b>レシートを撮る</b><small>店名や金額を読み取る</small></span></component></li>
          <li><label><input type="file" accept="image/*" @change="read"><pic name="picture" tone="3"/><span><b>画像を選ぶ</b><small>電子レシートの画面や、撮ってある写真</small></span></label></li>
          <li><label><input type="file" accept="application/pdf,.pdf" @change="read"><pic name="file" tone="6"/><span><b>PDFを選ぶ</b><small>ネットの店の領収書など</small></span></label></li>
          <li><button type="button" @click="open('paypay')"><pic name="phone" tone="5"/><span><b>PayPay</b><small>取引履歴のスクショかファイルで、まとめて入れる</small></span></button></li>
        </ul>
        <p class="muted center">画像やファイルは、スマホの中で読みます。外には送りません。</p>
      </template>
    </sheet>`,
};
