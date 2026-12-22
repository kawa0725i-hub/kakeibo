// 読み込みと保存で、いつも同じになる動き
import { reactive, watch } from './vendor/vue-3.5.48.js';

/**
 * fetcher でデータを読み込み、key が変わるたびに読み直す。
 * 続けて変わったときは、最後の分だけを使う。
 */
export function useLoad(key, fetcher) {
  let latest = 0;
  const loader = reactive({ data: null, error: '', reload });

  async function reload() {
    const mine = ++latest;
    try {
      const data = await fetcher();
      if (mine === latest) Object.assign(loader, { data, error: '' });
    } catch (e) {
      if (mine === latest) Object.assign(loader, { data: null, error: e.message });
    }
  }

  watch(key, reload, { immediate: true });
  return loader;
}

/** 保存中かどうかと、まちがいの知らせを覚えておく。 */
export function useForm() {
  const form = reactive({ busy: false, errors: {}, message: '', run, reset });

  function reset() {
    Object.assign(form, { errors: {}, message: '' });
  }

  /** work をする。うまくいったら true。 */
  async function run(work) {
    if (form.busy) return false;
    form.busy = true;
    reset();
    try {
      await work();
      return true;
    } catch (e) {
      Object.assign(form, { errors: e.fields ?? {}, message: e.message });
      return false;
    } finally {
      form.busy = false;
    }
  }

  return form;
}
