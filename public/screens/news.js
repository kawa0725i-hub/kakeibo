import { NEWS } from '../book/news.js';
import { fullDate } from '../format.js';
import { go, readNews, store } from '../store.js';

/** 1回分の、新しくなったところ。links なら、押すとその画面を開く。 */
const NewsItems = {
  props: { items: Array, links: Boolean },
  setup: () => ({ go }),
  template: `
    <ul class="news"><li v-for="x in items" :key="x.title">
      <component :is="links && x.screen ? 'button' : 'div'" @click="links && x.screen && go(x.screen)">
        <pic :name="x.pic" :tone="x.tone"/><span><b>{{ x.title }}</b><small>{{ x.text }}</small></span><icon v-if="links && x.screen" name="right"/>
      </component></li></ul>`,
};

/** 開いたときに自動で出す、まだ読んでいない分。一度閉じたら、次の新しいニュースまで出ない。 */
export const NewsPopup = {
  components: { NewsItems },
  emits: ['close', 'all'],
  setup: () => ({ items: NEWS.filter((x) => store.unreadNews.includes(x.id)).flatMap((x) => x.items) }),
  mounted() {
    this.$refs.dialog.showModal();
  },
  template: `
    <dialog ref="dialog" class="news-popup" aria-labelledby="news-title" @cancel.prevent="$emit('close')">
      <header><purse mood="happy"/><div><small>アップデートのお知らせ</small><h2 id="news-title" tabindex="-1" autofocus>新しくなったよ！</h2></div></header>
      <news-items :items="items" tabindex="0"/>
      <footer><button type="button" class="primary" @click="$emit('close')">わかった</button>
        <button type="button" class="text-button" @click="$emit('all')">ニュースを開く</button></footer>
    </dialog>`,
};

/** これまでのニュース。開いたら、全部読んだことにする。 */
export const News = {
  components: { NewsItems },
  setup: () => ({ NEWS, fullDate, unread: store.unreadNews }),
  mounted() {
    if (this.unread.length) readNews();
  },
  template: `
    <page-head title="ニュース" back="settings"/>
    <p class="muted center">アプリの新しくなったところです。</p>
    <section v-for="x in NEWS" :key="x.id" class="group"><h3>{{ fullDate(x.id.slice(0, 10)) }}<em v-if="unread.includes(x.id)" class="new">新しい</em></h3>
      <news-items class="card" :items="x.items" links/></section>`,
};
