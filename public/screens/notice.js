import { api } from '../api.js';
import { useForm, useLoad } from '../composables.js';
import { pushState, turnOff, turnOn } from '../push.js';
import { go, store, toast } from '../store.js';

const TEST_SECONDS = 10; // ためしに送るまでに、アプリを閉じる時間

export const Notice = {
  setup: () => ({
    go,
    form: useForm(),
    seconds: TEST_SECONDS,
    state: useLoad(() => store.me.push, () => pushState(store.me)),
    sample: useLoad(() => null, api.push.sample),
    paypay: useLoad(() => null, api.paypay.notice),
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
    async paypayNotice() {
      const on = !this.paypay.data;
      if (await this.form.run(() => api.paypay.saveNotice(on))) toast(on ? '月末に知らせます' : 'PayPayのお知らせを止めました');
      this.paypay.reload();
      this.sample.reload();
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
      <p>ホーム画面の「家計簿」から開くと、通知を受け取れます。</p>
      <button class="secondary" @click="go('guide', { name: 'home' })">追加のしかたを見る</button>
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
    <button v-if="paypay.data !== null" class="card switch-row" role="switch" :aria-checked="paypay.data" :disabled="form.busy" @click="paypayNotice">
      <span><b>PayPayの取り込みのお知らせ</b><small>月の最後の日の通知に入ります。PayPayを使わない人は止めてください</small></span><i></i></button>
    <p class="muted center">金額は、スマホの中で計算して出します。電源が切れている間や、電波がないときは届きません。</p>`,
};
