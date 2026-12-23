// 案内の絵。決まった部品の組み合わせで描く。朱色のところが、押すところ
export const GuideArt = {
  props: { kind: String },
  template: `
    <svg class="art" viewBox="0 0 240 170" aria-hidden="true">
      <template v-if="kind === 'flat' || kind === 'above'">
        <rect class="desk" x="20" y="16" width="200" height="140" rx="12"/>
        <path class="paper" d="M92 30h56v106l-7-5-7 5-7-5-7 5-7-5-7 5-7-5-7 5z"/><path class="ink" d="M104 46h32M104 62h14M130 62h8M104 76h14M130 76h8M104 98h32"/>
        <template v-if="kind === 'above'"><rect class="hot-line" x="74" y="22" width="92" height="124" rx="10"/><path class="hot-line" d="M120 78v12M114 84h12"/></template>
      </template>
      <template v-else>
        <rect class="body" x="72" y="4" width="96" height="162" rx="15"/><rect class="screen" x="78" y="12" width="84" height="146" rx="9"/>
        <template v-if="kind === 'share'"><path class="ink" d="M90 32h60M90 48h44M90 64h52M90 80h30"/><circle class="hot" cx="120" cy="136" r="16"/><path class="hot-ink" d="M116 133h-4v12h16v-12h-4M120 140v-15M115.5 129l4.5-4.5 4.5 4.5"/></template>
        <template v-if="kind === 'dots'"><path class="ink" d="M90 52h60M90 68h44M90 84h52M90 100h30"/><circle class="hot" cx="146" cy="30" r="12"/><path class="hot-ink big" d="M146 24.5v.1M146 30v.1M146 35.5v.1"/></template>
        <template v-if="kind === 'menu'"><path class="ink" d="M90 34h44M90 52h52"/><rect class="hot" x="81" y="68" width="78" height="26" rx="8"/><text x="120" y="84.5">ホーム画面に追加</text><path class="ink" d="M90 112h48M90 130h40"/></template>
        <template v-if="kind === 'add'"><rect class="hot" x="122" y="20" width="34" height="21" rx="8"/><text x="139" y="34">追加</text><image href="/icon.svg" x="88" y="56" width="28" height="28"/><path class="ink" d="M124 64h26M124 76h18"/></template>
        <template v-if="kind === 'install'"><image href="/icon.svg" x="106" y="34" width="28" height="28"/><path class="ink" d="M96 76h48"/><rect class="hot" x="88" y="92" width="64" height="24" rx="12"/><text x="120" y="107.5">インストール</text></template>
        <template v-if="kind === 'icon'"><g class="soft"><rect x="86" y="26" width="18" height="18" rx="6"/><rect x="111" y="26" width="18" height="18" rx="6"/><rect x="136" y="26" width="18" height="18" rx="6"/><rect x="86" y="58" width="18" height="18" rx="6"/></g><circle class="hot-line" cx="126" cy="72" r="22"/><image href="/icon.svg" x="112" y="58" width="28" height="28"/></template>
        <template v-if="kind === 'bell'"><path class="ink" d="M90 32h30M90 50h56M90 62h44"/><rect class="hot" x="82" y="82" width="76" height="26" rx="13"/><text x="120" y="98.5">通知を受け取る</text></template>
        <template v-if="kind === 'allow'"><rect class="soft" x="84" y="48" width="72" height="66" rx="10"/><path class="ink" d="M94 64h52M94 76h36"/><rect class="hot" x="118" y="88" width="34" height="20" rx="8"/><text x="135" y="101.5">許可</text></template>
        <template v-if="kind === 'history'"><path class="ink" d="M90 30h26"/><rect class="hot" x="84" y="44" width="72" height="26" rx="8"/><text x="120" y="60.5">取引履歴</text><g class="soft"><rect x="84" y="80" width="33" height="26" rx="8"/><rect x="123" y="80" width="33" height="26" rx="8"/><rect x="84" y="114" width="33" height="26" rx="8"/><rect x="123" y="114" width="33" height="26" rx="8"/></g></template>
        <template v-if="kind === 'period'"><text class="plain" x="120" y="34">ダウンロード</text><g class="soft"><rect x="84" y="46" width="72" height="24" rx="8"/><rect x="84" y="80" width="72" height="24" rx="8"/></g><text class="plain" x="120" y="62">12月1日から</text><text class="plain" x="120" y="96">12月31日まで</text><rect class="hot" x="88" y="118" width="64" height="24" rx="12"/><path class="hot-ink big" d="M112 130l5.5 5.5 11-11"/></template>
        <template v-if="kind === 'ready'"><path class="hot-line" d="M120 26a13 13 0 0 1 13 13v11l5 8h-36l5-8V39a13 13 0 0 1 13-13zM115 64a5.5 5.5 0 0 0 10 0"/><rect class="soft" x="84" y="82" width="72" height="28" rx="8"/><text class="plain" x="120" y="99.5">準備ができました</text><path class="ink" d="M120 120v18M113 132l7 7 7-7M108 147h24"/></template>
        <template v-if="kind === 'pick'"><path class="ink" d="M100 30h40"/><g class="soft"><rect x="84" y="42" width="72" height="17" rx="6"/><rect x="84" y="64" width="72" height="17" rx="6"/><rect x="84" y="86" width="72" height="17" rx="6"/></g><rect class="hot" x="84" y="108" width="72" height="22" rx="7"/><text x="120" y="122.5">PayPay</text><circle class="soft" cx="120" cy="145" r="8"/><path class="ink thin" d="M120 141v8M116 145h8"/></template>
        <template v-if="kind === 'file'"><path class="hot" d="M96 44h32l16 16v62H96z"/><path class="hot-ink" d="M128 44v16h16"/><text x="120" y="96" class="large">CSV</text></template>
        <template v-if="kind === 'list'"><path class="ink" d="M90 32h36M140 32h12M90 50h28M140 50h12M90 68h40M140 68h12M90 86h30M140 86h12"/><rect class="hot" x="84" y="116" width="72" height="26" rx="13"/><path class="hot-ink big" d="M111 129l6 6 12-12"/></template>
      </template>
    </svg>`,
};
