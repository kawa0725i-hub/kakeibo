// スマホやブラウザのパスワード保存を使って、2回目からは入力しないでログインできるようにする
import { device } from './device.js';
import { open, openScreen, store } from './store.js';

/** ブラウザに直接たのめるか。Android や PC の Chrome はできる。iPhone はできない。 */
const canAsk = 'PasswordCredential' in window;

/** ログインできた後に呼ぶ。パスワードを保存するか聞いてもらい、家計簿を開く。 */
export async function saveAndOpen(id, password) {
  if (canAsk) {
    // 答えを待たずに先へ進む。保存しなくても使える
    navigator.credentials.store(new PasswordCredential({ id, name: id, password })).catch((e) => console.info('保存をたのめませんでした', e));
  } else if (await device.get('key')) {
    // iPhone は、ページが切り替わったときに「保存しますか？」と聞くので、開き直す
    location.replace('/');
    return new Promise(() => {}); // 開き直すまで、ボタンを押せないままにする
  }
  Object.assign(store, { me: null, status: 'loading' }); // 開くまでの間に、ログイン画面を出さない
  history.replaceState(null, '', '#home'); // 「戻る」で、使い終わった招待コードの画面に戻らないようにする
  openScreen();
  await open();
}

/** 保存してある { id, password }。1つだけなら、何も押さなくても返る。なければ null。 */
export const findSaved = async () =>
  (canAsk ? navigator.credentials.get({ password: true, mediation: 'optional' }).catch(() => null) : null);

/** 次は、本人が選ぶまで自動でログインしない。ログアウトしたときや、保存したものが古いときのため。 */
export const stopAutoLogin = async () => navigator.credentials?.preventSilentAccess?.().catch(() => {});

/** iPhone などで、保存してあるものを選んで、両方の欄に入ったか。 */
export const isFilled = (form) =>
  !canAsk && [form.username, form.password].every((input) => input.value && input.matches(':autofill'));
