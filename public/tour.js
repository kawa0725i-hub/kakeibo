import { PURSE_NAME } from './art.js';
import { isAndroid, isInstalled, isIphone } from './device-kind.js';
import { store } from './store.js';

const PAD = 6; // 光らせるところを、まわりにどれだけ広げるか
const GAP = 16; // 光らせるところと、説明の間
const EDGE = 12; // 画面のはしから、どれだけ離すか
const ARROW_EDGE = 30; // 矢印を、説明の角からどれだけ離すか

const between = (min, value, max) => Math.max(min, Math.min(value, max));

/** この後に、ホーム画面に追加する案内を見せるか。 */
export const needsInstall = () => (isAndroid || isIphone) && !isInstalled() && !store.seen.includes('home');

/** target は、ホームの中で光らせるところ。ないページは、晃を大きく出す。 */
const pages = () => [
  { title: `はじめまして、${PURSE_NAME}（あきら）だよ！`, text: 'お金のこと、いっしょに見ていくね。入れた記録は、きみにしか読めないよ', mood: 'happy' },
  { target: '.tabs .plus > span', title: 'お金を使ったら、ここ！', text: 'レシートを撮ると、金額や日付を読み取るよ。手で入れてもいいよ' },
  { target: '.summary', title: '今月、いくら使った？', text: 'ここに出るよ。予算を決めると、あといくら使えるかもわかるよ' },
  { target: '.calendar .picked', title: '日にちを押してみて', text: 'その日に使ったものが、カレンダーの下に出るよ' },
  { target: '.tabs button:nth-child(2)', title: '月ごとにくらべる', text: 'グラフで見られるよ。前の買い物は「検索」でさがせるよ' },
  { target: '.tabs button:nth-child(5)', title: '決めるものは、設定で', text: '予算、毎月の固定費、夜10時の通知はここ。こまったら、中の「使い方の案内」を見てね' },
  {
    title: 'これで準備OK！', mood: 'fat',
    text: needsInstall() ? '次の画面で、スマホのホーム画面に入れるやり方を見せるね' : 'まずは、今日使ったお金を1つ入れてみよう',
  },
];

/** 初めての人に、ホームの本物のボタンを光らせながら、使い方を教える。 */
export const Tour = {
  emits: ['end'],
  data: () => ({ pages: pages(), at: 0, spot: null, card: null }),
  computed: {
    page() {
      return this.pages[this.at];
    },
    last() {
      return this.at === this.pages.length - 1;
    },
  },
  watch: {
    at: { handler: 'show', flush: 'post' },
  },
  mounted() {
    this.$refs.dialog.showModal();
    this.show();
    // 文字の形を後から受け取ったときや、スマホの向きを変えたときは、場所がずれる
    this.observer = new ResizeObserver(this.show);
    for (const part of [document.body, this.$refs.dialog, this.$refs.card]) this.observer.observe(part);
  },
  unmounted() {
    this.observer.disconnect();
  },
  methods: {
    show() {
      const target = this.page.target && document.querySelector(this.page.target);
      if (target) {
        if (!target.closest('.tabs')) target.scrollIntoView();
        this.place(target);
      } else {
        scrollTo(0, 0);
        Object.assign(this, { spot: null, card: null });
      }
    },
    /** target を光らせて、説明を、その上か下の広いほうに置く。 */
    place(target) {
      const { left, top, bottom, width, height } = target.getBoundingClientRect();
      const { clientWidth, clientHeight } = this.$refs.dialog;
      const { offsetWidth, offsetHeight } = this.$refs.card;
      const isBelow = clientHeight - bottom > top;
      const y = isBelow ? bottom + PAD + GAP : top - PAD - GAP - offsetHeight;
      const arrow = left + width / 2 - (clientWidth - offsetWidth) / 2;
      this.spot = {
        left: `${left - PAD}px`, top: `${top - PAD}px`, width: `${width + PAD * 2}px`, height: `${height + PAD * 2}px`,
        borderRadius: `max(16px, ${getComputedStyle(target).borderRadius} + ${PAD}px)`,
      };
      this.card = {
        side: isBelow ? 'below' : 'above',
        style: { top: `${between(EDGE, y, clientHeight - offsetHeight - EDGE)}px`, '--arrow': `${between(ARROW_EDGE, arrow, offsetWidth - ARROW_EDGE)}px` },
      };
    },
  },
  template: `
    <dialog ref="dialog" class="tour" aria-label="はじめての説明" @cancel.prevent="$emit('end')" @wheel.prevent>
      <div class="tour-spot" :class="{ on: spot }" :style="spot"></div>
      <section ref="card" class="tour-card" :class="card?.side ?? 'center'" :style="card?.style">
        <div class="tour-talk" aria-live="polite">
          <purse :mood="page.mood" :coins="!card"/>
          <div><h2>{{ page.title }}</h2><p>{{ page.text }}</p></div>
        </div>
        <div class="tour-dots"><p role="img" :aria-label="pages.length + 'つのうち' + (at + 1) + 'つめ'"><i v-for="(p, i) in pages" :class="{ on: i === at }"></i></p>
          <button v-if="!last" type="button" class="text-button" @click="$emit('end')">とばす</button></div>
        <div class="two">
          <button type="button" class="secondary" :disabled="!at" @click="at--"><icon name="left"/>前へ</button>
          <button type="button" class="primary" autofocus @click="last ? $emit('end') : at++">{{ last ? '始める' : '次へ' }}</button>
        </div>
      </section>
    </dialog>`,
};
