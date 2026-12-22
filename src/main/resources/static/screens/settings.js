import { yen } from '../format.js';
import { go, store } from '../store.js';

export const Settings = {
  setup: () => ({ store, go, yen }),
  template: `
    <page-head title="設定"><purse/></page-head>
    <ul class="card links">
      <li><button @click="go('budget')"><pic name="coin" tone="4"/><span>予算</span><icon name="right"/></button></li>
    </ul>`,
};
