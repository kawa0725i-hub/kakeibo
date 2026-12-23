// アプリを閉じている間に、夜の合図を受け取って通知を出す
import { newApi } from './api.js';

const LIMIT = 15_000; // iPhone は、合図のあとに何も出さないと、通知を止めてしまう。間に合わなければ短い文を出す
const SHORT = { title: '家計簿', lines: ['今日の記録を見てみよう'], screen: 'home' };

self.addEventListener('push', (event) => event.waitUntil(show()));

async function show() {
  const { title, lines, screen } = await Promise.race([make(), new Promise((done) => setTimeout(done, LIMIT, SHORT))]);
  await self.registration.showNotification(title, { body: lines.join('\n'), tag: 'nightly', icon: '/icon-192.png', lang: 'ja', data: screen });
}

async function make() {
  try {
    const api = newApi(); // ログアウトした後に前の人の鍵を使わないよう、毎回作る
    return (await api.open()) === 'locked' ? SHORT : await api.push.make();
  } catch (e) {
    console.error(e);
    return SHORT;
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.data));
});

async function open(screen) {
  const [page] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!page) return self.clients.openWindow(`/#${screen}`);
  page.postMessage({ open: screen });
  return page.focus();
}
