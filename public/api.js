// 画面から使う窓口。記録はスマホの中で計算し、サーバーには暗号にしてあずける
import { join, login, recover } from './book/account.js';
import { makeBackup, restore } from './book/backup.js';
import { Book } from './book/book.js';
import { categories, payments } from './book/choices.js';
import { commute } from './book/commute.js';
import { csvOf } from './book/csv.js';
import { AppError } from './book/errors.js';
import { readNews, unreadNews } from './book/news.js';
import { makeNotice, noticeOf } from './book/notice.js';
import { addPaypay, paypayNotice, planPaypay } from './book/paypay.js';
import { findTwins, hintFor } from './book/receipts.js';
import { fixedCosts, subscriptions } from './book/recurring.js';
import { services } from './book/services.js';
import { budgetOf, budgetPlan, monthSummary, removeBudget, saveBudget, yearSummary } from './book/totals.js';
import { addTransaction, listTransactions, removeTransaction, transactionsIn, updateTransaction } from './book/transactions.js';
import { device } from './device.js';

async function request(method, path, body) {
  let response;
  try {
    response = await fetch('/api' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new AppError(0, 'サーバーにつながりません。少し待ってから、もう一度試してください');
  }
  const text = await response.text();
  if (response.ok) return text ? JSON.parse(text) : null;
  let answer;
  try {
    answer = JSON.parse(text);
  } catch {
    // Cloudflare が出すエラーの画面など
  }
  throw new AppError(response.status, answer?.message ?? 'うまくいきませんでした。もう一度試してください', answer?.fields);
}

/** request と keep を入れ替えられるのは、テストのため。 */
export function createApi(request, keep) {
  const book = new Book(request, keep);
  const read = (work) => (input) => book.read(work, input);
  const change = (work) => (input) => book.change(work, plain(input));
  const enter = (work) => (input) => book.enter((send) => work(send, input));

  /** 一覧、追加、変更、削除がそろっているもの。 */
  const collection = ({ list, add, update, remove, reorder }) => ({
    list: read(list),
    add: change(add),
    update: (id, input) => book.change(update, plain({ id, input })),
    remove: change(remove),
    reorder: change(reorder),
  });

  return {
    /** ログインしている人の name、loginId、admin と、この機械に通知を送るか（push）。 */
    me: () => request('GET', '/me'),
    login: enter(login),
    /** 招待コードを確かめる。返りは name と account。account は、もう始めている人のときだけ。 */
    checkInvite: (code) => request('POST', '/invite', { code }),
    /** IDとパスワードを決めて始める。 */
    join: enter(join),
    /** 合言葉で、パスワードを決め直す。 */
    recover: enter(recover),
    /** この機械から、鍵も消す。 */
    async logout() {
      await request('POST', '/logout');
      await book.leave();
    },
    /** 目安箱。書くのはだれでも、読むのと消すのは管理者だけ。 */
    suggestions: {
      send: (message) => request('POST', '/suggestions', { message }),
      /** id、day、message の並び。 */
      list: () => request('GET', '/admin/suggestions'),
      remove: (id) => request('DELETE', `/admin/suggestions/${id}`),
    },
    /** 使う人の管理。管理者だけが使える。 */
    users: {
      list: () => request('GET', '/admin/users'),
      /** 人を足す。招待コードが返る。 */
      add: (name) => request('POST', '/admin/users', { name }),
      newCode: (id) => request('POST', `/admin/users/${id}/code`),
      resume: (id) => request('POST', `/admin/users/${id}/resume`),
      stop: (id) => request('POST', `/admin/users/${id}/stop`),
      remove: (id) => request('DELETE', `/admin/users/${id}`),
    },

    /** 記録を受け取って使えるようにする。返りは ready、new（合言葉をまだメモしていない）、locked（ログインし直す）。 */
    open: () => book.open(),
    phrase: () => book.phrase(),
    phraseKept: () => book.change(({ settings }) => void (settings.phraseKept = true)),

    /** 読み取ったレシート。画像と読み取りは、receipt フォルダが受け持つ。 */
    receipts: {
      /** 前の記録から、店名を直し、カテゴリと支払い方法を選んでおく。 */
      hint: read(hintFor),
      /** 金額と日付が同じ、もう記録してある明細。 */
      twins: read(findTwins),
      add: change((book, input) => addTransaction(book, input, 'RECEIPT')),
    },

    /** PayPayの取引履歴。ファイルは、book/paypay.js の readPaypay で読む。 */
    paypay: {
      plan: read(planPaypay),
      add: change(addPaypay),
      notice: read(paypayNotice.get),
      saveNotice: change(paypayNotice.save),
    },
    /** 見た案内の名前。一度見たものは、もう自動では出さない。 */
    guides: {
      seen: () => book.read(({ settings }) => settings.seen ?? []),
      see: (name) => book.change(({ settings }) => void (settings.seen = [...new Set([...settings.seen ?? [], name])])),
    },

    /** アプリの新しくなったところ。 */
    news: {
      /** まだ読んでいないものの id。 */
      unread: () => book.read(unreadNews),
      /** 全部読んだことにする。 */
      read: () => book.change(readNews),
    },

    /** 毎晩の通知。 */
    push: {
      key: () => request('GET', '/push'),
      on: (endpoint) => request('POST', '/push', { endpoint }),
      off: () => request('DELETE', '/push'),
      /** この機械に、seconds 秒後に送ってもらう。 */
      test: (seconds) => request('POST', '/push/test', { seconds }),
      /** 今送るとしたら出るもの { title, lines, screen }。 */
      sample: read(noticeOf),
      /** 通知を出すときに呼ぶ。日が来た固定費なども記録する。 */
      make: change(makeNotice),
    },

    categories: collection(categories),
    payments: collection(payments),
    fixedCosts: collection(fixedCosts),
    /** 追加だけは { items: [...] } で、まとめて渡す。 */
    subscriptions: collection(subscriptions),
    services: collection(services),
    /** 会社までの交通費。決めていなければ get は null。 */
    commute: {
      get: read(commute.get),
      save: change(commute.save),
      remove: () => book.change(commute.remove),
      addDay: change(commute.addDay),
      removeDay: change(commute.removeDay),
    },
    transactions: (from, to) => book.read(listTransactions, { from, to }),
    countTransactions: (from, to) => book.read((b, period) => transactionsIn(b, period).length, { from, to }),
    /** 条件は type、categoryId、paymentMethodId、q。空のものは使わない。 */
    search: (from, to, conditions) => book.read(listTransactions, { from, to, ...conditions }),
    add: change(addTransaction),
    /** before は変更する前の明細。日付を変えるときも、元の日付で探す。 */
    update: (before, input) => book.change(updateTransaction, plain({ before, input })),
    remove: change(removeTransaction),
    /** まだ決めていなければ null。 */
    budget: read(budgetOf),
    /** from から count か月分の { month, amount, kind }。 */
    budgetPlan: (from, count) => book.read(budgetPlan, { from, count }),
    /** その月からずっとの予算を決める。once なら、その月だけ。 */
    saveBudget: (month, amount, once = false) => book.change(saveBudget, { month, amount, once }),
    removeBudget: change(removeBudget),
    yearSummary: read(yearSummary),
    monthSummary: read(monthSummary),
    csv: async (from, to) => new Blob([await book.read(csvOf, { from, to })], { type: 'text/csv;charset=utf-8' }),
    backup: () => book.change(makeBackup),
    lastBackup: () => book.read(({ settings }) => settings.lastBackup),
    restore: change(restore),
  };
}

/** 画面の入力欄とつながったままにならないよう、写しにする。 */
const plain = (input) => (input === undefined ? undefined : JSON.parse(JSON.stringify(input)));

export const newApi = () => createApi(request, device);
export const api = newApi();
