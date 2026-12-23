const BIGGEST = 5;
const WIDE = 2.4; // A4のように幅が広いものは、最初から字が読める大きさにする
const STEP = 1.5;

/** 読み取った画像。押すと大きくなり、2本の指かボタンで拡大縮小、1本の指でずらせる。wide は、A4のように幅が広いか。 */
export const ReceiptView = {
  props: { src: String, wide: Boolean },
  setup: () => ({ BIGGEST }),
  data: () => ({ open: false, zoom: 1 }),
  methods: {
    async toggle() {
      this.open = !this.open;
      this.zoom = this.wide ? WIDE : 1;
      await this.$nextTick();
      (this.$refs.box ?? this.$refs.small).focus({ preventScroll: true });
    },

    /** 画像の中で、枠の x, y にあるところ。左上が 0、右下が 1。 */
    placeAt(x, y) {
      const { box, image } = this.$refs;
      return [(box.scrollLeft + x) / image.clientWidth, (box.scrollTop + y) / image.clientHeight];
    },
    /** 大きさを変えて、画像の中の place が、枠の x, y に来るようにする。 */
    async zoomTo(zoom, place, x, y) {
      this.zoom = Math.min(BIGGEST, Math.max(1, zoom));
      await this.$nextTick();
      const { box, image } = this.$refs;
      box?.scrollTo(place[0] * image.clientWidth - x, place[1] * image.clientHeight - y);
    },

    /** ボタンでは、今見えている真ん中を中心にする。 */
    step(rate) {
      const { clientWidth, clientHeight } = this.$refs.box;
      const middle = [clientWidth / 2, clientHeight / 2];
      this.zoomTo(this.zoom * rate, this.placeAt(...middle), ...middle);
    },

    /** 2本の指の、間の長さと、真ん中の場所。 */
    fingers([a, b]) {
      const { left, top } = this.$refs.box.getBoundingClientRect();
      return { length: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2 - left, y: (a.clientY + b.clientY) / 2 - top };
    },
    pinchStart(event) {
      this.pinch = null;
      if (event.touches.length !== 2) return;
      event.preventDefault();
      const { length, x, y } = this.fingers(event.touches);
      this.pinch = { length, zoom: this.zoom, place: this.placeAt(x, y) };
    },
    pinchMove(event) {
      if (!this.pinch || event.touches.length !== 2) return;
      event.preventDefault(); // 画面全体が大きくならないようにする
      const { length, x, y } = this.fingers(event.touches);
      this.zoomTo(this.pinch.zoom * (length / this.pinch.length), this.pinch.place, x, y);
    },
  },
  template: `
    <button v-if="!open" ref="small" type="button" class="receipt" aria-label="レシートを大きくする" @click="toggle">
      <img :src="src" alt=""><small>押すと大きくなります</small></button>
    <div v-else class="receipt open">
      <div ref="box" class="receipt-box" tabindex="0" role="group" aria-label="大きくしたレシート"
        @touchstart="pinchStart" @touchmove="pinchMove" @gesturestart.prevent>
        <img ref="image" :src="src" alt="" :style="{ width: zoom * 100 + '%' }"></div>
      <small>2本の指で、拡大と縮小ができます</small>
      <div class="receipt-tools">
        <button type="button" class="round" aria-label="縮小する" :disabled="zoom <= 1" @click="step(1 / ${STEP})"><icon name="minus"/></button>
        <button type="button" class="round" aria-label="拡大する" :disabled="zoom >= BIGGEST" @click="step(${STEP})"><icon name="add"/></button>
        <button type="button" class="secondary" @click="toggle">閉じる</button>
      </div>
    </div>`,
};
