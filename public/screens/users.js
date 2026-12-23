import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { toast } from '../store.js';

/** 使う人の管理。管理者だけが開ける。 */
export const Users = {
  setup: () => ({ api, form: useForm(), users: useLoad(() => null, api.users.list) }),
  data: () => ({ adding: false, name: '', invite: null }),
  computed: {
    /** 友達に送る文。 */
    message() {
      return `家計簿アプリの招待です。リンクを開いて、パスワードを決めてください。（${this.invite.days}日間使えます）\n${location.origin}/#invite?code=${this.invite.code}`;
    },
  },
  methods: {
    status: (user) => (user.admin ? '管理者' : user.status === 'STOPPED' ? '停止中' : user.joined ? '使用中' : 'まだ始めていません'),
    open() {
      this.form.reset();
      Object.assign(this, { adding: true, name: '' });
    },
    /** 人を足すか、コードを出し直す。出てきたコードを見せる。 */
    async showCode(work) {
      if (!(await this.form.run(async () => (this.invite = await work())))) return;
      this.adding = false;
      this.users.reload();
      scrollTo(0, 0);
    },
    async change(work, message) {
      if (!(await this.form.run(work))) return;
      this.invite = null;
      toast(message);
      this.users.reload();
    },
    async send() {
      try {
        if (navigator.share) {
          await navigator.share({ text: this.message });
        } else {
          await navigator.clipboard.writeText(this.message);
          toast('コピーしました');
        }
      } catch (e) {
        if (e.name !== 'AbortError') toast('送れませんでした。コードを伝えてください');
      }
    },
  },
  template: `
    <page-head title="使う人の管理" back="settings"/>
    <load-error :loader="users"/>
    <p v-if="form.message && !adding" class="form-message" role="alert">{{ form.message }}</p>
    <section v-if="invite" class="card pad form" aria-label="招待コード">
      <p class="center">{{ invite.name }}さんの招待コード</p>
      <p class="code">{{ invite.code }}</p>
      <button class="primary" @click="send">友達に送る</button>
      <p class="muted center">{{ invite.days }}日間、1回だけ使えます。{{ invite.name }}さんだけに送ってください。</p>
    </section>
    <button :class="invite ? 'secondary' : 'primary'" @click="open">友達を追加する</button>
    <section v-for="u in users.data" :key="u.id" class="card pad user" :aria-label="u.name">
      <p class="line"><b>{{ u.admin ? 'あなた' : u.name }}</b><span class="muted">{{ status(u) }}</span></p>
      <template v-if="!u.admin">
        <button v-if="u.status === 'STOPPED'" class="secondary" :disabled="form.busy" @click="change(() => api.users.resume(u.id), 'また使えるようにしました')">また使えるようにする</button>
        <button v-else class="secondary" :disabled="form.busy" @click="showCode(() => api.users.newCode(u.id))">{{ u.joined ? 'パスワードを忘れたとき' : '招待コードを出し直す' }}</button>
        <confirm-button v-if="u.status === 'ACTIVE'" label="使えないようにする" :question="u.name + 'さんを使えないようにしますか？記録は残ります。'" yes="止める" :busy="form.busy" @yes="change(() => api.users.stop(u.id), '止めました')"/>
        <confirm-button v-else label="データごと削除" :question="u.name + 'さんの記録を全部消します。元に戻せません。'" yes="全部消す" :busy="form.busy" @yes="change(() => api.users.remove(u.id), '削除しました')"/>
      </template>
    </section>
    <p class="muted center">友達がスマホを変えても、IDとパスワードで続きから使えます。友達の記録は暗号になっていて、管理者にも読めません。</p>

    <sheet v-if="adding" title="友達を追加する" :form="form" action="コードを出す" small @close="adding = false" @save="showCode(() => api.users.add(name))">
      <field label="友達の名前" :error="form.errors.name"><input v-model="name" maxlength="20" autocomplete="off"></field>
    </sheet>`,
};
