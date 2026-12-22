import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { fullDate, lastDay, monthOf } from '../format.js';
import { load, loadChoices, store, toast } from '../store.js';

/** 受け取ったファイルを、スマホやPCに保存する。 */
function saveFile(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export const Backup = {
  setup: () => ({ store, fullDate, form: useForm(), restoring: useForm(), last: useLoad(() => null, api.lastBackup) }),

  data: () => ({
    range: 'month', from: `${monthOf(store.today)}-01`, to: lastDay(monthOf(store.today)), counter: null, file: null,
  }),

  created() {
    this.counter = useLoad(() => this.period, async () => (this.wrongPeriod ? 0 : (await api.transactions(...this.period)).length));
  },

  computed: {
    period() {
      if (this.range === 'month') return [`${monthOf(store.today)}-01`, lastDay(monthOf(store.today))];
      if (this.range === 'all') return ['0001-01-01', '9999-12-31'];
      return [this.from || '0001-01-01', this.to || '9999-12-31'];
    },
    wrongPeriod() {
      return this.period[0] > this.period[1];
    },
  },

  methods: {
    exportCsv() {
      this.form.run(async () => saveFile(await api.csv(...this.period), `家計簿_${store.today}.csv`));
    },
    backup() {
      this.form.run(async () => {
        saveFile(await api.backup(), `家計簿バックアップ_${store.today}.json`);
        this.last.reload();
      });
    },
    async choose(event) {
      const [file] = event.target.files;
      event.target.value = ''; // 同じファイルを選び直せるようにする
      this.restoring.reset();
      this.file = null;
      if (!file) return;
      try {
        const content = JSON.parse(await file.text());
        this.file = { content, savedOn: content.savedOn, count: content.tables.transactions.filter((t) => !t.deleted_at).length };
      } catch {
        this.restoring.message = '家計簿のバックアップではないようです';
      }
    },
    async restore() {
      const done = await this.restoring.run(async () => {
        await api.restore(this.file.content);
        await loadChoices();
        await load();
      });
      if (!done) return;
      this.file = null;
      toast('元に戻しました');
      this.counter.reload();
    },
  },

  template: `
    <page-head title="書き出しとバックアップ" back="settings"/>
    <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>
    <section class="group"><h3>明細をCSVで書き出す</h3>
      <div class="card pad form">
        <segments label="期間" :options="[['month', '今月'], ['all', '全部'], ['free', '選ぶ']]" v-model="range"/>
        <div v-if="range === 'free'" class="two dates"><input type="date" v-model="from" aria-label="始まりの日"><input type="date" v-model="to" aria-label="終わりの日"></div>
        <button class="secondary" :disabled="form.busy || !counter.data" @click="exportCsv">{{ counter.data ? counter.data + '件をCSVで保存する' : '明細がありません' }}</button>
        <p class="muted">Excelなどの表計算ソフトで開けます。</p>
      </div>
    </section>
    <section class="group"><h3>バックアップ</h3>
      <div class="card pad form">
        <p>前回：<b>{{ last.data ? fullDate(last.data) : 'まだしていません' }}</b></p>
        <button class="primary" :disabled="form.busy" @click="backup">バックアップを保存する</button>
        <p class="muted">カテゴリや予算も含めた、全部のデータです。スマホに保存しておくと、家のPCが壊れても元に戻せます。ファイルにはお金の記録が入っているので、人に送らないでください。</p>
      </div>
    </section>
    <section class="group"><h3>元に戻す</h3>
      <div class="card pad form">
        <template v-if="!file">
          <p class="muted">保存したバックアップのファイルを選びます。選んだだけでは、まだ変わりません。</p>
          <label class="secondary file-button">ファイルを選ぶ<input type="file" accept=".json,application/json" @change="choose"></label>
        </template>
        <template v-else>
          <p><b>{{ file.savedOn ? fullDate(file.savedOn) : '' }}のバックアップ（明細{{ file.count }}件）</b></p>
          <p>今の記録は全部、この中身に入れ替わります。</p>
          <div class="two"><button class="secondary" @click="file = null">やめる</button><button class="secondary danger" :disabled="restoring.busy" @click="restore">入れ替える</button></div>
        </template>
        <p v-if="restoring.message" class="form-message" role="alert">{{ restoring.errors.file ?? restoring.message }}</p>
      </div>
    </section>`,
};
