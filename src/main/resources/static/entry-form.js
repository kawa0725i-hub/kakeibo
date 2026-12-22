import { api } from './api.js';
import { parseAmount, today } from './format.js';
import { categoriesOf, selectable, store } from './store.js';

/** 明細の登録と編集。transaction を渡すと編集、null なら新しく登録する。 */
export const EntryForm = {
  props: ['transaction', 'defaultDate'],
  emits: ['saved', 'deleted', 'close'],

  data() {
    const t = this.transaction;
    return {
      type: t?.type ?? 'EXPENSE',
      amount: t ? t.amount.toLocaleString('ja-JP') : '',
      date: t?.date ?? this.defaultDate ?? today(),
      categoryId: t?.categoryId ?? '',
      paymentMethodId: t?.paymentMethodId ?? '',
      shop: t?.shop ?? '',
      memo: t?.memo ?? '',
      errors: {},
      message: '',
      busy: false,
      confirmingDelete: false,
    };
  },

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
    if (!this.transaction) this.$refs.amount.focus();
  },

  methods: {
    changeType(type) {
      if (type === this.type) return;
      this.type = type;
      this.categoryId = '';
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
        const saved = this.transaction ? await api.update(this.transaction, input) : await api.add(input);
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
          <h2 id="form-title">{{ transaction ? '明細を直す' : '記録する' }}</h2>
          <span></span>
        </header>

        <div class="sheet-body">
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
            <em v-if="errors.amount">{{ errors.amount }}</em>
          </label>

          <label class="field">
            <span>日付</span>
            <input type="date" v-model="date" :class="{ invalid: errors.date }">
            <em v-if="errors.date">{{ errors.date }}</em>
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
            <em v-if="errors.paymentMethodId">{{ errors.paymentMethodId }}</em>
          </fieldset>

          <label class="field">
            <span>{{ type === 'INCOME' ? '相手' : '店名' }} <small>なくてもよい</small></span>
            <input v-model="shop" maxlength="100" autocomplete="off">
            <em v-if="errors.shop">{{ errors.shop }}</em>
          </label>

          <label class="field">
            <span>メモ <small>なくてもよい</small></span>
            <textarea v-model="memo" maxlength="500" rows="2"></textarea>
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
          <button class="primary" :disabled="busy">{{ busy ? '保存しています…' : '保存する' }}</button>
        </footer>
      </form>
    </dialog>
  `,
};
