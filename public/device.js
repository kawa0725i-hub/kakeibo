// この機械に残すもの。今は、記録の鍵だけ。取り出して文字にすることはできない形で残す

function run(mode, work) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('kakeibo', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('kept');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const transaction = db.transaction('kept', mode);
      const request = work(transaction.objectStore('kept'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    };
  });
}

/** 残せない設定のブラウザでも、開いている間は使える。次に開いたときに、ログインし直してもらう。 */
const orNothing = (work) => work.catch((e) => console.warn('鍵をこの機械に残せません', e));

export const device = {
  get: (name) => orNothing(run('readonly', (kept) => kept.get(name))),
  async set(name, value) {
    navigator.storage?.persist?.(); // 空きが少なくなっても、勝手に消されにくくする
    await orNothing(run('readwrite', (kept) => kept.put(value, name)));
  },
  clear: () => orNothing(run('readwrite', (kept) => kept.clear())),
};
