import { deepEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { NEWS, readNews, unreadNews } from '../public/book/news.js';
import { newBook, otherPhone, prepare } from './helper.js';

prepare();

const first = [...NEWS];
const publish = (id) => NEWS.unshift({ id, items: [{ pic: 'star', tone: 1, title: '見本', text: '見本の変更' }] });
afterEach(() => NEWS.splice(0, NEWS.length, ...first));

test('始めたばかりの人には、前のニュースを出さない。次からの分は出す', async () => {
  const api = await newBook();
  deepEqual(await api.news.unread(), []);
  publish('2027-01-10');
  deepEqual(await api.news.unread(), ['2027-01-10']);
});

test('読んだものは、もう出ない。新しいものが来たら、同じ日でもまた出す', async () => {
  const api = await newBook();
  publish('2027-01-10');
  await api.news.read();
  deepEqual(await api.news.unread(), []);
  publish('2027-01-10b');
  deepEqual(await api.news.unread(), ['2027-01-10b'], '前に読んだ分は、入らない');
  publish('2027-01-20');
  deepEqual(await (await otherPhone(api)).news.unread(), ['2027-01-20', '2027-01-10b'], '読むまでは、たまっていく');
  await api.news.read();
  deepEqual(await (await otherPhone(api)).news.unread(), [], '別のスマホでも、もう出ない');
});

test('前から使っている人には、全部をまとめて出す。バックアップから戻しても、読んだ印は変わらない', async () => {
  const book = { settings: {} };
  deepEqual(unreadNews(book), NEWS.map((x) => x.id));
  readNews(book);
  deepEqual(unreadNews(book), []);

  const api = await newBook();
  const backup = await api.backup();
  equal('newsRead' in backup.settings, false);
  publish('2027-01-10');
  await api.news.read();
  await api.restore(backup);
  deepEqual(await api.news.unread(), []);
});

test('ニュースは新しい順で、絵と画面が本当にある', () => {
  const read = (file) => readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8');
  const [art, app] = [read('art.js'), read('app.js')];
  deepEqual(NEWS.map((x) => x.id), NEWS.map((x) => x.id).sort().reverse());
  for (const { id, items } of NEWS) {
    ok(/^\d{4}-\d\d-\d\d[a-z]?$/.test(id), id);
    for (const { pic, tone, title, text, screen } of items) {
      ok(new RegExp(`^  '?${pic}'?: \\[\\[`, 'm').test(art) && [1, 3, 4, 5, 6].includes(tone), `${title}の絵`);
      ok(title && text && (!screen || new RegExp(`^  '?${screen}'?: \\{ view`, 'm').test(app)), title);
    }
  }
});
