import { deepEqual, equal } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { call, db, del, errorOf, get, loginAs, newPhone, post, prepare, setToday, value, values } from './helper.js';

prepare();

test('だれでも目安箱に書けて、管理者だけが新しい日から読める', async () => {
  const [taro, hanako] = [newPhone('taro'), newPhone('hanako')];
  await hanako.suggestions.send('  文字を大きくして\nほしい ');
  setToday('2026-12-24');
  await taro.suggestions.send('<b>緑</b>の色もほしい');
  deepEqual((await taro.suggestions.list()).map(({ day, message }) => [day, message]), [
    ['2026-12-24', '<b>緑</b>の色もほしい'],
    ['2026-12-22', '文字を大きくして\nほしい'],
  ]);
  equal((await errorOf(hanako.suggestions.list())).status, 403);
});

test('だれが書いたかは、どこにも残らない', async () => {
  loginAs('hanako');
  equal((await post('/api/suggestions', { message: '見本の意見', userId: 'hanako', name: '花子' })).status, 204);
  loginAs('taro');
  const { data } = await get('/api/admin/suggestions');
  deepEqual(Object.keys(data[0]), ['id', 'day', 'message']);
  deepEqual(await values("select name from pragma_table_info('suggestions')"), ['id', 'day', 'message']);
  equal(data[0].day, '2026-12-22'); // 時刻はない
  // 書いた人の表にも、書いた跡がない
  for (const table of ['users', 'accounts', 'sessions']) {
    const { results } = await db.prepare(`select * from ${table}`).all();
    equal(JSON.stringify(results).includes('見本の意見') || JSON.stringify(results).includes(data[0].id), false);
  }
  // だれがいつ送ったかを、Cloudflare のログにも残さない
  equal(/"invocation_logs": false/.test(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')), true);
});

test('空のものと、長すぎるものは送れない', async () => {
  equal((await post('/api/suggestions', { message: ' \n ' })).data.fields.message, '内容を書いてください');
  equal((await post('/api/suggestions', { message: 'あ'.repeat(501) })).data.fields.message, '内容は500文字までです');
  equal((await post('/api/suggestions', { message: 5 })).status, 400);
  equal((await post('/api/suggestions', { message: 'あ'.repeat(500) })).status, 204);
  equal(await value('select count(*) from suggestions'), 1);
});

test('1日に送れるのは、全員を合わせて30件まで', async () => {
  for (let i = 0; i < 30; i++) equal((await post('/api/suggestions', { message: `見本${i}` })).status, 204);
  loginAs('hanako');
  const { status, data } = await post('/api/suggestions', { message: 'もう1件' });
  deepEqual([status, data.message], [429, '今日はもういっぱいです。明日、もう一度送ってください']);
  setToday('2026-12-23');
  loginAs('hanako');
  equal((await post('/api/suggestions', { message: '次の日' })).status, 204);
});

test('消せるのは管理者だけ。ログインしていない人と、ほかのサイトからは書けない', async () => {
  await post('/api/suggestions', { message: '見本の意見' });
  const id = await value('select id from suggestions');
  loginAs('hanako');
  equal((await del(`/api/admin/suggestions/${id}`)).status, 403);
  equal((await call('POST', '/api/suggestions', { message: 'x' }, { Origin: 'https://warui.example' })).status, 403);
  loginAs(null);
  equal((await post('/api/suggestions', { message: 'x' })).status, 401);
  loginAs('taro');
  equal((await del(`/api/admin/suggestions/${id}`)).status, 204);
  equal((await del(`/api/admin/suggestions/${id}`)).status, 404);
  equal(await value('select count(*) from suggestions'), 0);
});
