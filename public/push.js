// この機械で、毎晩の通知を受け取るかどうか
import { api } from './api.js';
import { AppError } from './book/errors.js';

const able = ['serviceWorker', 'PushManager', 'Notification'].every((name) => name in window || name in navigator);
// iPad は、Mac と名乗る
const isIphone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** 今の、通知の送り先。なければ undefined か null。 */
const findTarget = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();

/** on / off / denied（スマホの設定で止めている） / add（ホーム画面への追加がいる） / none（使えない）。 */
export async function pushState(me) {
  if (!able) return isIphone ? 'add' : 'none';
  if (Notification.permission === 'denied') return 'denied';
  return me.push && await findTarget() ? 'on' : 'off';
}

/** ボタンを押したときに、すぐ呼ぶ。間があくと、iPhone は許可を聞く画面を出さない。 */
export async function turnOn(me) {
  if (await Notification.requestPermission() !== 'granted') throw new AppError(0, '通知が許可されませんでした');
  const { publicKey } = await api.push.key();
  let target;
  try {
    await navigator.serviceWorker.register('/sw.js', { type: 'module' });
    const { pushManager } = await navigator.serviceWorker.ready;
    target = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
  } catch (e) {
    console.error(e);
    throw new AppError(0, '通知をオンにできませんでした。アプリを開き直して、もう一度試してください');
  }
  await api.push.on(target.endpoint);
  me.push = true;
}

export async function turnOff(me) {
  await api.push.off();
  me.push = false;
  await forgetTarget();
}

/** ログアウトするとき。次にこの機械を使う人に、届かないようにする。 */
export const forgetTarget = async () => (await findTarget())?.unsubscribe();

/** ログインし直した後も、前と同じように届くようにする。 */
export async function keepOn(me) {
  if (!able || me.push || Notification.permission !== 'granted') return;
  const target = await findTarget();
  if (!target) return;
  await api.push.on(target.endpoint);
  me.push = true;
}
