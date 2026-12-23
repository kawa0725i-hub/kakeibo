import { api } from './api.js';
import { dayLabel, parseAmount, today, yen } from './format.js';
import { categoriesOf, selectable, store, toast } from './store.js';

const CHECKED = ['amount', 'date', 'shop', 'paymentMethodId']; // 読み取ったとき、合っているかを確かめてもらうもの

/** 明細の登録と編集。transaction を渡すと編集、null なら新しく登録する。draft は、レシートを読み取った内容。 */
export const EntryForm = {
  props: ['transaction', 'draft', 'defaultDate'],
  emits: ['saved', 'deleted', 'close'],

  data() {
    const { draft } = this;
    const t = this.transaction ?? draft;
    const doubt = (name) => (draft[name] === null ? '読み取れませんでした' : draft.doubts.includes(name) ? '合っているか、確かめてください' : '');
    return {
      type: t?.type ?? 'EXPENSE',
      amount: t?.amount?.toLocaleString('ja-JP') ?? '',
      date: t?.date ?? this.defaultDate ?? today(),
      categoryId: t?.categoryId ?? '',
      paymentMethodId: t?.paymentMethodId ?? '',
      shop: t?.shop ?? '',
      memo: t?.memo ?? '',
      notes: draft ? Object.fromEntries(CHECKED.map((name) => [name, doubt(name)])) : {},
      twins: [], // 同じ支払いかもしれない、もう記録してある明細
      same: '', // それと同じなら skip、別なら add
      big: false, // 読み取った画像を大きく出しているか
      errors: {},
      message: '',
      busy: false,
      confirmingDelete: false,
    };
  },

  setup: () => ({ dayLabel, yen }),

  computed: {
    choices() {
      return categoriesOf(this.type, this.transaction?.categoryId);
    },
    payments() {
      return selectable(store.payments, this.transaction?.paymentMethodId);
    },
  },

  mounted() {
    this.$refs.dialog.showModal();
    if (this.draft) this.findTwins();
    else if (!this.transaction) this.$refs.amount.focus();
  },

  unmounted() {
    if (this.draft) URL.revokeObjectURL(this.draft.photo);
  },

  watch: {
    amount() {
      this.notes.amount = '';
      this.findTwins();
    },
    date() {
      this.notes.date = '';
      this.findTwins();
    },
    shop() {
      this.notes.shop = '';
    },
    paymentMethodId() {
      this.notes.paymentMethodId = '';
    },
  },

  methods: {
    changeType(type) {
      if (type === this.type) return;
      this.type = type;
      this.categoryId = '';
    },

    async findTwins() {
      const amount = parseAmount(this.amount);
      if (!this.draft) return;
      const { date } = this;
      const twins = amount && date ? await api.receipts.twins({ amount, date }) : [];
      if (date !== this.date || amount !== parseAmount(this.amount)) return; // 待つ間に、また変わった
      if (twins[0]?.id !== this.twins[0]?.id) this.same = '';
      this.twins = twins;
    },

    async run(work) {
      if (this.busy) return;
      this.busy = true;
      this.errors = {};
      this.message = '';
      try {
        await work();
      } catch (e) {
        this.errors = e.fields ?? {};
        this.message = e.message;
        await this.$nextTick();
        this.$refs.dialog.querySelector('.field em')?.closest('.field').scrollIntoView({ block: 'center' });
      } finally {
        this.busy = false;
      }
    },

    save() {
      const amount = parseAmount(this.amount);
      if (amount === null) {
        this.message = '';
        this.errors = { amount: this.amount.trim() ? '金額は数字だけで入れてください' : '金額を入れてください' };
        this.$refs.amount.focus();
        return;
      }
      if (this.twins.length && !this.same) {
        this.message = '同じ支払いかどうかを選んでください';
        this.$refs.twins.scrollIntoView({ block: 'center' });
        return;
      }
      if (this.same === 'skip') {
        toast('登録しませんでした');
        this.$emit('close');
        return;
      }
      this.run(async () => {
        const input = {
          type: this.type,
          amount,
          date: this.date || null,
          categoryId: this.categoryId,
          paymentMethodId: this.paymentMethodId || null,
          shop: this.shop,
          memo: this.memo,
        };
        const saved = this.transaction ? await api.update(this.transaction, input)
          : this.draft ? await api.receipts.add(input) : await api.add(input);
        this.$emit('saved', saved);
      });
    },

    remove() {
      this.run(async () => {
        await api.remove(this.transaction);
        this.$emit('deleted');
      });
    },
  },

  template: `
    <dialog ref="dialog" class="sheet" aria-labelledby="form-title" @cancel.prevent="$emit('close')">
      <form @submit.prevent="save" novalidate>
        <header class="sheet-head">
          <button type="button" class="secondary small" @click="$emit('close')">やめる</button>
          <h2 id="form-title">{{ transaction ? '明細を直す' : draft ? '読み取りの確認' : '記録する' }}</h2>
          <span></span>
        </header>

        <div class="sheet-body">
          <template v-if="draft">
            <p class="muted center">違うところを直してください。画像は保存されません。</p>
            <button type="button" class="receipt" :class="{ big }" :aria-label="big ? 'レシートを小さくする' : 'レシートを大きくする'" @click="big = !big">
              <img :src="draft.photo" alt=""><small>{{ big ? '押すと小さくなります' : '押すと大きくなります' }}</small></button>
            <section v-if="twins.length" ref="twins" class="alert"><icon name="warn"/><div><b>同じ支払いかもしれません</b>
              <p>{{ Number(twins[0].date.slice(5, 7)) }}月{{ dayLabel(twins[0].date) }}の{{ twins[0].shop || '明細' }} {{ yen(twins[0].amount) }}が、もう記録されています。</p>
              <div class="chips"><label class="chip"><input type="radio" value="skip" v-model="same"><span>同じなので入れない</span></label>
                <label class="chip"><input type="radio" value="add" v-model="same"><span>別の支払い</span></label></div></div></section>
          </template>
          <div class="segments" role="radiogroup" aria-label="収入か支出か">
            <button type="button" role="radio" :aria-checked="type === 'EXPENSE'" @click="changeType('EXPENSE')">支出</button>
            <button type="button" role="radio" :aria-checked="type === 'INCOME'" @click="changeType('INCOME')">収入</button>
          </div>

          <label class="field">
            <span>金額</span>
            <span class="amount-box" :class="{ invalid: errors.amount }">
              <input ref="amount" v-model="amount" inputmode="numeric" autocomplete="off" placeholder="0">
              <span>円</span>
            </span>
            <em v-if="errors.amount">{{ errors.amount }}</em><em v-else-if="notes.amount" class="note">{{ notes.amount }}</em>
          </label>

          <label class="field">
            <span>日付</span>
            <input type="date" v-model="date" :class="{ invalid: errors.date }">
            <em v-if="errors.date">{{ errors.date }}</em><em v-else-if="notes.date" class="note">{{ notes.date }}</em>
          </label>

          <fieldset class="field">
            <legend>カテゴリ</legend>
            <div class="cats">
              <label v-for="c in choices" :key="c.id" class="chip cat">
                <input type="radio" name="category" :value="c.id" v-model="categoryId"><span><pic :name="c.icon"/>{{ c.name }}</span>
              </label>
            </div>
            <em v-if="errors.categoryId">{{ errors.categoryId }}</em>
          </fieldset>

          <fieldset class="field">
            <legend>支払い方法 <small>なくてもよい</small></legend>
            <div class="chips">
              <label class="chip">
                <input type="radio" name="payment" value="" v-model="paymentMethodId"><span>なし</span>
              </label>
              <label v-for="p in payments" :key="p.id" class="chip">
                <input type="radio" name="payment" :value="p.id" v-model="paymentMethodId"><span>{{ p.name }}</span>
              </label>
            </div>
            <em v-if="errors.paymentMethodId">{{ errors.paymentMethodId }}</em><em v-else-if="notes.paymentMethodId" class="note">{{ notes.paymentMethodId }}</em>
          </fieldset>

          <label class="field">
            <span>{{ type === 'INCOME' ? '相手' : '店名' }} <small>なくてもよい</small></span>
            <input v-model="shop" maxlength="100" autocomplete="off">
            <em v-if="errors.shop">{{ errors.shop }}</em><em v-else-if="notes.shop" class="note">{{ notes.shop }}</em>
          </label>

          <label class="field">
            <span>メモ <small>{{ draft ? '読み取った品目。消してもよい' : 'なくてもよい' }}</small></span>
            <textarea v-model="memo" maxlength="500" :rows="draft ? 4 : 2"></textarea>
            <em v-if="errors.memo">{{ errors.memo }}</em>
          </label>

          <div v-if="transaction" class="delete-area">
            <button v-if="!confirmingDelete" type="button" class="text-button danger" @click="confirmingDelete = true">この明細を削除</button>
            <template v-else>
              <p>この明細を削除しますか？</p>
              <button type="button" class="text-button" @click="confirmingDelete = false">残す</button>
              <button type="button" class="text-button danger" :disabled="busy" @click="remove">削除する</button>
            </template>
          </div>
        </div>

        <footer class="sheet-foot">
          <p v-if="message" class="form-message" role="alert">{{ message }}</p>
          <button class="primary" :disabled="busy">{{ busy ? '保存しています…' : same === 'skip' ? '入れないで閉じる' : '保存する' }}</button>
        </footer>
      </form>
    </dialog>
  `,
};
