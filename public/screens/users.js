import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { toast } from '../store.js';

const STATUS = { PENDING: '許可待ち', ACTIVE: '使用中', STOPPED: '停止中' };

/** 使う人の管理。管理者だけが開ける。 */
export const Users = {
  setup: () => ({ api, STATUS, form: useForm(), users: useLoad(() => null, api.users.list) }),
  methods: {
    changeStatus(user, status, message) {
      this.change(() => api.users.changeStatus(user.id, status), message);
    },
    async change(work, message) {
      if (!(await this.form.run(work))) return;
      toast(message);
      this.users.reload();
    },
  },
  template: `
    <page-head title="使う人の管理" back="settings"/>
    <load-error :loader="users"/>
    <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>
    <section v-for="u in users.data" :key="u.id" class="card pad user" :aria-label="u.name">
      <p class="line"><b>{{ u.name }}</b><span class="muted">{{ u.admin ? '管理者' : STATUS[u.status] }}</span></p>
      <template v-if="!u.admin">
        <button v-if="u.status === 'PENDING'" class="primary" :disabled="form.busy" @click="changeStatus(u, 'ACTIVE', '許可しました')">許可する</button>
        <button v-if="u.status === 'ACTIVE'" class="secondary" :disabled="form.busy" @click="changeStatus(u, 'STOPPED', '止めました')">使えないようにする</button>
        <button v-if="u.status === 'STOPPED'" class="secondary" :disabled="form.busy" @click="changeStatus(u, 'ACTIVE', 'また使えるようにしました')">また使えるようにする</button>
        <confirm-button label="データごと削除" :question="u.name + 'さんの記録を全部消します。元に戻せません。'" yes="全部消す" :busy="form.busy" @yes="change(() => api.users.remove(u.id), '削除しました')"/>
      </template>
    </section>
    <p v-if="users.data?.length === 1" class="muted center">友達がログインすると、ここに出ます。許可すると使えるようになります。</p>`,
};
