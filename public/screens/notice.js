import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { pushState, turnOff, turnOn } from '../push.js';
import { store, toast } from '../store.js';

const TEST_SECONDS = 10; // ためしに送るまでに、アプリを閉じる時間

export const Notice = {
  setup: () => ({
    form: useForm(),
    seconds: TEST_SECONDS,
    state: useLoad(() => store.me.push, () => pushState(store.me)),
    sample: useLoad(() => null, api.push.sample),
  }),
  methods: {
    async change(work, message) {
      if (await this.form.run(() => work(store.me))) toast(message);
      this.state.reload();
    },
    on() {
      this.change(turnOn, '通知をオンにしました');
    },
    off() {
      this.change(turnOff, '通知を止めました');
    },
    test() {
      this.change(() => api.push.test(TEST_SECONDS), 'アプリを閉じて待ってね');
    },
  },
  template: `
    <page-head title="通知" back="settings"/>
    <section v-if="sample.data" class="group"><h3>毎晩22時に、こんな通知が届きます</h3>
      <div class="card pad sample"><img src="/icon-192.png" alt="" width="40" height="40">
        <p><b>{{ sample.data.title }}</b><span v-for="line in sample.data.lines" :key="line">{{ line }}</span></p></div>
    </section>

    <section v-if="state.data === 'add'" class="card pad form">
      <b>先に、ホーム画面に追加してね</b>
      <ol class="steps">
        <li>共有ボタン（四角から矢印が上に出た絵）を押す</li>
        <li>「ホーム画面に追加」を押す</li>
        <li>ホーム画面の「家計簿」から開いて、もう一度この画面に来る</li>
      </ol>
      <p class="muted">前に追加してある人は、そのアイコンを消してから、もう一度追加してください。記録は消えませんが、ログインし直します。</p>
    </section>
    <p v-else-if="state.data === 'none'" class="notice">このブラウザでは、通知を使えません。</p>
    <section v-else-if="state.data === 'denied'" class="card pad form">
      <b>スマホの設定で、通知が止まっています</b>
      <p>スマホの「設定」→「通知」→「家計簿」で、通知を許可してください。</p>
    </section>
    <button v-else-if="state.data === 'off'" class="primary" :disabled="form.busy" @click="on">{{ form.busy ? '準備しています…' : '通知を受け取る' }}</button>
    <section v-else-if="state.data === 'on'" class="form">
      <button class="secondary" :disabled="form.busy" @click="test">ためしに送る（{{ seconds }}秒後）</button>
      <p class="muted center">押したら、すぐにアプリを閉じて待ってください。</p>
      <button class="text-button" :disabled="form.busy" @click="off">通知を止める</button>
    </section>
    <p v-if="form.message" class="form-message" role="alert">{{ form.message }}</p>
    <p class="muted center">金額は、スマホの中で計算して出します。電源が切れている間や、電波がないときは届きません。</p>`,
};
