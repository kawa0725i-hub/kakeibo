// 使い方の案内。1手順ずつ、絵と短い文で見せる
import { isAndroid } from '../device-kind.js';
import { back, go, markSeen, store } from '../store.js';
import { GuideArt } from './guide-art.js';

/** 手順は [絵の名前, すること, 補足] の並び。iPhoneとAndroidで違うものは、iphone と android に分ける。 */
const guides = {
  home: {
    title: 'ホーム画面に追加する', pic: 'house', tone: 3,
    iphone: [
      ['share', 'Safariで、共有ボタンを押す', '四角から矢印が出ている印です。見えないときは、先に「…」を押します'],
      ['menu', '「ホーム画面に追加」を押す', '見えないときは、下のほうを探します'],
      ['add', '「追加」を押す', '「ウェブアプリとして開く」が出たら、オンのままにします'],
      ['icon', 'ホーム画面の家計簿から開く', 'これからは、ここから開きます。最初だけ、もう一度ログインします'],
    ],
    android: [
      ['dots', 'Chromeで、右上の点が3つの印を押す', ''],
      ['menu', '「ホーム画面に追加」を押す', ''],
      ['install', '「インストール」を押す', '「追加」と出ることもあります'],
      ['icon', 'ホーム画面の家計簿から開く', 'これからは、ここから開きます'],
    ],
  },
  notice: {
    title: '通知をオンにする', pic: 'bell', tone: 1,
    iphone: [
      ['icon', 'ホーム画面の家計簿から開く', 'Safariから開くと、通知は使えません'],
      ['bell', '「設定」の「通知」で、「通知を受け取る」を押す', ''],
      ['allow', '「許可」を押す', '毎晩22時に、使ったお金と残りの予算が届きます'],
    ],
    android: [
      ['bell', '「設定」の「通知」で、「通知を受け取る」を押す', ''],
      ['allow', '「許可」を押す', '毎晩22時に、使ったお金と残りの予算が届きます'],
    ],
  },
  receipt: {
    title: 'レシートの撮り方', pic: 'camera', tone: 4,
    steps: [
      ['flat', '暗い色の机に、レシートを平らに置く', 'しわは、手でのばしておきます'],
      ['above', '真上から、全体が入るように撮る', '明るいところで、影が入らないようにします'],
      ['list', '読み取った内容を確かめる', '色がついたところは、特によく見てください'],
    ],
  },
  'paypay-shots': {
    title: 'PayPayをスクショで入れる', pic: 'picture', tone: 3,
    steps: [
      ['history', 'PayPayのホームで「取引履歴」を開く', ''],
      ['shoot', '画面を撮り、少し動かして、また撮る', '前のスクショと、1件重なるように撮ると、ぬけません'],
      ['pick', '家計簿の「＋登録」で「PayPay」を押す', ''],
      ['photos', '「スクショを選ぶ」を押して、撮ったものを全部選ぶ', '選ぶ順番は、ばらばらでも大丈夫です'],
      ['list', '内容を確かめて、ボタンを押す', '同じものをもう一度入れても、二重には入りません'],
    ],
  },
  paypay: {
    title: 'PayPayをファイルで入れる', pic: 'file', tone: 6,
    steps: [
      ['history', 'PayPayのホームで「取引履歴」を開く', ''],
      ['period', '右上の、下矢印がついた紙の印を押し、期間を選んで申し込む', '月の終わりに、1か月分をまとめるのがおすすめです'],
      ['ready', '準備ができたら、ファイルを保存する', 'ベルの印の「システム」に届きます。保存できるのは24時間だけです'],
      ['pick', '家計簿の「＋登録」で「PayPay」を押す', ''],
      ['file', '「ファイルを選ぶ」を押して、保存したファイルを選ぶ', 'Excelなどで保存し直したものは使えません'],
      ['list', '内容を確かめて、ボタンを押す', 'スクショで入れた分があっても、二重には入りません'],
    ],
  },
};

/** アドレスの then は、終わった後のこと。add なら登録のしかたを選ぶ画面、notice なら通知の画面を開く。 */
const Steps = {
  components: { GuideArt },
  props: { name: String },
  setup: () => ({ store }),
  data: () => ({ system: isAndroid ? 'android' : 'iphone', at: 0 }),
  computed: {
    guide() {
      return guides[this.name];
    },
    steps() {
      return this.guide.steps ?? this.guide[this.system];
    },
    last() {
      return this.at === this.steps.length - 1;
    },
  },
  watch: {
    system() {
      this.at = 0;
    },
  },
  mounted() {
    markSeen(this.name);
  },
  methods: {
    leave() {
      if (store.params.then === 'add') store.adding = true;
      back('guide');
    },
    end() {
      if (store.params.then === 'notice') go('notice', undefined, true);
      else this.leave();
    },
  },
  template: `
    <page-head :title="guide.title"/>
    <segments v-if="!guide.steps" label="スマホの種類" :options="[['iphone', 'iPhone'], ['android', 'Android']]" v-model="system"/>
    <section class="card guide-step" aria-live="polite">
      <guide-art :kind="steps[at][0]"/>
      <p class="muted">{{ steps.length }}つのうち{{ at + 1 }}つめ</p><h2>{{ steps[at][1] }}</h2><p class="muted">{{ steps[at][2] }}</p>
    </section>
    <div class="two">
      <button class="secondary" :disabled="!at" @click="at--"><icon name="left"/>前へ</button>
      <button v-if="!last" class="primary" @click="at++">次へ</button>
      <button v-else class="primary" @click="end">{{ store.params.then === 'notice' ? '通知の画面を開く' : 'わかった' }}</button>
    </div>
    <button v-if="!last || store.params.then === 'notice'" class="text-button" @click="leave">閉じる</button>`,
};

export const Guide = {
  components: { Steps },
  setup: () => ({ go, guides, store, has: (name) => Object.hasOwn(guides, name ?? '') }),
  methods: {
    startTour() {
      go('home');
      store.touring = true;
    },
  },
  template: `
    <steps v-if="has(store.params.name)" :key="store.params.name" :name="store.params.name"/>
    <template v-else>
      <page-head title="使い方の案内" back="settings"/>
      <ul class="card links">
        <li><button @click="startTour"><pic name="star" tone="4"/><span>はじめての説明</span><icon name="right"/></button></li>
        <li v-for="(g, name) in guides" :key="name"><button @click="go('guide', { name })"><pic :name="g.pic" :tone="g.tone"/><span>{{ g.title }}</span><icon name="right"/></button></li>
      </ul>
    </template>`,
};
