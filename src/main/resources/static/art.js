// 絵の部品。がまぐちのキャラクターと、カテゴリなどの小さな絵。
// 小さな絵は [塗り方, 形] の並び。塗り方は w=白、a=朱色、y=黄色、n=線だけ
const pics = {
  bowl: [['w', 'M8 15c0-5 4-7 8-7s8 2 8 7z'], ['a', 'M5 15h22c0 7-4 11-11 11S5 22 5 15z'], ['n', 'M19 6.5l6-4M22 8.5l6-3']],
  spray: [['w', 'M11 14h9l2 4v9H9v-9z'], ['a', 'M12 8h7v6h-7z'], ['n', 'M12 8.5H8.5V12M23 9h2.5M23 6l2-1.5M23 12l2 1.5']],
  train: [['w', 'M8 4h16a2 2 0 0 1 2 2v15a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2z'], ['a', 'M6 9h20v6H6z'], ['n', 'M10.5 19.5h1M20.5 19.5h1M10 24l-3 4M22 24l3 4']],
  house: [['w', 'M7 14v13h18V14z'], ['a', 'M3.5 15L16 4.5 28.5 15z'], ['n', 'M14 27v-6h4v6']],
  bulb: [['w', 'M16 3.5a8.5 8.5 0 0 1 5 15.2c-1 .9-1 1.5-1 2.3h-8c0-.8 0-1.4-1-2.3A8.5 8.5 0 0 1 16 3.5z'], ['a', 'M12 21h8v3.5a2.5 2.5 0 0 1-2.5 2.5h-3a2.5 2.5 0 0 1-2.5-2.5z'], ['n', 'M13 13l3 3 3-3']],
  phone: [['w', 'M10 3h12a2 2 0 0 1 2 2v22a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z'], ['a', 'M8 8h16v14H8z'], ['n', 'M15 25.5h2']],
  office: [['w', 'M6 13h20v12H6z'], ['a', 'M3.5 13L16 4.5 28.5 13z'], ['n', 'M11 17v5M16 17v5M21 17v5M4 27.5h24']],
  umbrella: [['n', 'M16 3v2M16 15v9a3 3 0 0 1-6 0'], ['a', 'M4 17a12 12 0 0 1 24 0c-2-2-6-2-8 0-2-2-6-2-8 0-2-2-6-2-8 0z']],
  medicine: [['n', 'M12 11V7h8v4'], ['w', 'M7 11h18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V13a2 2 0 0 1 2-2z'], ['a', 'M14.2 14h3.6v3.2H21v3.6h-3.2V24h-3.6v-3.2H11v-3.6h3.2z']],
  book: [['a', 'M4 8c4-1.5 9-1 12 1.5C19 7 24 6.5 28 8v18c-4-1.5-9-1-12 1-3-2-8-2.5-12-1z'], ['w', 'M7 6c3.5-1 7 0 9 2.5C18 6 21.5 5 25 6v17c-3.5-1-7 0-9 2-2-2-5.5-3-9-2z'], ['n', 'M16 8.5V25']],
  game: [['w', 'M10 9h12a7 7 0 0 1 7 7c0 5-1 8-3.5 8S22 20 20 20h-8c-2 0-3 4-5.5 4S3 21 3 16a7 7 0 0 1 7-7z'], ['n', 'M10 12v5M7.5 14.5h5'], ['a', 'M22 12.5a2 2 0 1 0 .1 0z']],
  mug: [['n', 'M21 13h3a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-3'], ['y', 'M7 9h14v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z'], ['w', 'M6 12a3 3 0 0 1 1.5-5.5A4 4 0 0 1 14 5a4 4 0 0 1 7 2c3 1 2 6-1 5H9c-1 1-2 1-3 0z'], ['n', 'M12 17v6M16 17v6']],
  shirt: [['w', 'M11 5L3.5 9.5 7 16l3-1.5V27h12V14.5l3 1.5 3.5-6.5L21 5c-1 4-9 4-10 0z'], ['a', 'M10 18h12v4H10z']],
  play: [['w', 'M6 6h20a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z'], ['a', 'M13.5 10.5l7 4-7 4z'], ['n', 'M10 27.5h12']],
  dots: [['w', 'M16 5a11 11 0 1 0 .1 0z'], ['n', 'M11 16v.1M16 16v.1M21 16v.1']],
  bag: [['w', 'M12 10c-6 4-9 10-7 15 1 3 21 3 22 0 2-5-1-11-7-15z'], ['a', 'M10.5 4.5h11L20 10h-8z'], ['n', 'M13 15l3 4 3-4M16 19v4.5M13.5 20.5h5']],
  clock: [['w', 'M16 5a11 11 0 1 0 .1 0z'], ['n', 'M16 10v6.5l4.5 2.5'], ['a', 'M8.5 3.5L4 8M23.5 3.5L28 8']],
  letter: [['w', 'M5 8h22a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z'], ['n', 'M4.5 9L16 18 27.5 9'], ['a', 'M16 14.5a3 3 0 1 0 .1 0z']],
  gift: [['n', 'M16 9c-5 0-7-6-3-6 2 0 3 4 3 6zM16 9c5 0 7-6 3-6-2 0-3 4-3 6z'], ['w', 'M6 14h20v13H6z'], ['a', 'M4 9h24v5H4z'], ['n', 'M16 9v18']],
  tag: [['w', 'M5 5h12l11 11-11 11L5 16z'], ['a', 'M11 9a2 2 0 1 0 .1 0z']],
  coin: [['y', 'M16 4a12 12 0 1 0 .1 0z'], ['n', 'M11.5 9.5l4.5 6 4.5-6M16 15.5V23M12 16.5h8M12 20h8']],
};
const byCategory = {
  食費: ['bowl', 1], 日用品: ['spray', 3], 交通費: ['train', 4], 住居費: ['house', 3], '水道・光熱費': ['bulb', 1], 通信費: ['phone', 4], '税金・社会保険': ['office', 6], 保険: ['umbrella', 4], 医療費: ['medicine', 3],
  '教育・書籍': ['book', 6], '趣味・娯楽': ['game', 5], 交際費: ['mug', 4], '衣服・美容': ['shirt', 1], サブスク: ['play', 5], 給与: ['bag', 1], アルバイト: ['clock', 4], 仕送り: ['letter', 3], 臨時収入: ['gift', 1], その他: ['dots', 6],
};

export const Pic = { props: { name: String, tone: [String, Number] }, computed: { shapes() { return pics[this.name] ?? pics.tag; } },
  template: `<span class="pic" :class="'t' + (tone || 1)" aria-hidden="true"><svg viewBox="0 0 32 32"><path v-for="s in shapes" :class="s[0]" :d="s[1]"/></svg></span>` };
/** カテゴリの絵。自分で足したカテゴリには、値札の絵を使う。 */
export const CatPic = {
  props: { name: String },
  computed: { pic() { return byCategory[this.name] ?? ['tag', 5]; } },
  template: `<pic :name="pic[0]" :tone="pic[1]"/>`,
};

/** がまぐち。mood は fat / happy / worry / angry / gaunt、rate は予算を使った割合。余りが多いほど太る。 */
export const Purse = { props: { mood: { default: 'happy' }, rate: { default: .6 }, coins: Boolean },
  computed: { size() {
    const wide = { fat: 1.3 - .4 * this.rate, angry: 1, gaunt: .62 }[this.mood] ?? 1.14 - (this.rate - .4) * .5;
    const tall = { fat: 1.04, gaunt: .94 }[this.mood] ?? 1;
    return `translate(${100 - 100 * wide} ${170 - 170 * tall}) scale(${wide} ${tall})`;
  } },
  template: `
    <svg class="purse" :class="mood" viewBox="-14 -6 228 196" role="img" :aria-label="{ fat: 'まんまるの', happy: 'にこにこの', worry: '困った', angry: '怒った', gaunt: 'げっそりした' }[mood] + 'がまぐち'">
      <ellipse class="ground" cx="100" cy="182" :rx="mood === 'gaunt' ? 44 : mood === 'fat' ? 82 : 66" ry="6"/>
      <g class="hop">
        <path class="limb" d="M78 164v14M122 164v14"/>
        <g v-if="mood === 'fat'" class="coins"><g v-for="c in [[52,40,-16],[148,40,16],[74,26,-6],[126,26,8]]" :transform="'translate(' + c[0] + ' ' + c[1] + ') rotate(' + c[2] + ')'"><circle r="15"/><path d="M-5-6l5 7 5-7M0 1v7M-5 3h10"/></g></g>
        <g :transform="size">
          <path v-if="mood === 'happy' || mood === 'fat'" class="limb" d="M172 122q16-6 18-24M28 126q-14 4-16 18"/><path v-else-if="mood === 'angry'" class="limb" d="M174 122q22 4 8 26M26 122q-22 4-8 26"/><path v-else class="limb" d="M172 126q12 8 10 24M28 126q-12 8-10 24"/>
          <path class="body" d="M31 76C8 108 4 158 46 168c32 7 76 7 108 0 42-10 38-60 15-92z"/>
          <path class="shade" d="M169 76c23 32 27 82-15 92-32 7-76 7-108 0-9-2-16-6-21-11 40 9 86 8 112-8 22-14 30-40 32-73z"/>
          <path class="shine" d="M34 104c-6 12-8 24-6 34"/>
          <path class="clasp" d="M30 80c4-46 136-46 140 0"/><path class="clasp-line" d="M34 84h132"/>
        </g>
        <path class="stem" d="M93 46l-5-14M107 46l5-14"/><circle class="ball" cx="86" cy="27" r="11"/><circle class="ball two" cx="114" cy="27" r="11"/><path class="shine thin" d="M81 24q1-4 5-5M109 24q1-4 5-5"/>
        <template v-if="mood === 'fat'"><path class="line" d="M69 117q9-11 18 0M113 117q9-11 18 0"/><path class="fold" d="M72 150q28 12 56 0"/></template>
        <template v-else-if="mood === 'gaunt'"><path class="bags" d="M70 124q8 5 16 0M114 124q8 5 16 0"/><path class="line" d="M69 115h18M113 115h18"/><circle class="dot" cx="78" cy="118" r="3"/><circle class="dot" cx="122" cy="118" r="3"/><path class="bags" d="M66 134l5 12M72 133l4 10M134 134l-5 12M128 133l-4 10"/></template>
        <g v-else class="eyes"><ellipse cx="78" cy="116" rx="5.5" ry="7"/><ellipse cx="122" cy="116" rx="5.5" ry="7"/><circle class="glint" cx="80" cy="113" r="2"/><circle class="glint" cx="124" cy="113" r="2"/></g>
        <template v-if="mood !== 'gaunt'"><ellipse class="cheek" cx="62" cy="130" :rx="mood === 'fat' ? 12 : 9" :ry="mood === 'fat' ? 8 : 6"/><ellipse class="cheek" cx="138" cy="130" :rx="mood === 'fat' ? 12 : 9" :ry="mood === 'fat' ? 8 : 6"/></template>
        <path v-if="mood === 'happy' || mood === 'fat'" class="mouth" d="M90 125q10 17 20 0z"/>
        <template v-if="mood === 'worry'"><path class="line" d="M68 101l12-4M132 101l-12-4M91 133q4.5-6 9 0t9 0"/><path class="sweat" d="M156 92c6 8 8 12 4 16s-10 1-10-4c0-4 3-7 6-12z"/></template>
        <template v-if="mood === 'angry'"><path class="line brow" d="M64 97l22 10M136 97l-22 10"/><path class="mouth" d="M84 146q0-16 16-16t16 16q-16-7-32 0z"/><path class="vein" d="M150 84q2 8-6 9M157 84q-2 8 6 9M144 98q8-1 6 8M163 98q-8-1-6 8"/></template>
        <path v-if="mood === 'gaunt'" class="line" d="M88 140q4-5 8 0t8 0 8 0"/>
      </g>
      <g v-if="mood === 'angry'" class="steam"><path d="M22 60q-14 2-12-10-10-6 0-14 4-12 15-5 12-1 9 10 6 12-12 19z"/><path d="M178 60q14 2 12-10 10-6 0-14-4-12-15-5-12-1-9 10-6 12 12 19z"/></g>
      <g v-if="mood === 'gaunt'" class="soul"><path d="M146 66c-10-6-6-14 0-16-4-20 6-36 22-36s24 14 22 30-14 24-26 20c-6-2-10 4-18 2z"/><path class="line" d="M162 34v3M177 34v3M166 45h7"/></g>
      <g v-if="coins && mood === 'happy'" class="coins"><g v-for="c in [[14,40,-14],[180,34,12],[198,76,20],[0,86,-8]]" :transform="'translate(' + c[0] + ' ' + c[1] + ') rotate(' + c[2] + ')'"><circle r="11"/><path d="M-4.5-5l4.5 6 4.5-6M0 1v5M-4 2h8"/></g></g>
    </svg>` };
/** お金を使わなかった日の、にこにこコイン。 */
export const Smile = { template: `<svg class="smile" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5"/><path d="M8.5 9.5v1.5M15.5 9.5v1.5M8 14c2 3 6 3 8 0"/></svg>` };
export const Empty = { props: { text: String, mood: { default: 'happy' } }, template: `<div class="empty"><purse :mood="mood"/><p>{{ text }}</p></div>` };
export const art = { Pic, CatPic, Purse, Smile, Empty };
