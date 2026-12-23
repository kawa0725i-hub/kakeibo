// 読み取りの部品を受け取る
import { AppError } from '../book/errors.js';

/** 部品は、受け取れないと止まったままになるものがある。先に全部受け取って、ブラウザに覚えさせてから使う。 */
export async function getParts(place, names) {
  try {
    await Promise.all(names.map(async (name) => {
      const response = await fetch(`${place}/${name}`);
      if (!response.ok) throw new Error(`${name} ${response.status}`);
      await response.arrayBuffer();
    }));
  } catch (e) {
    console.warn(e);
    throw new AppError(0, '読み取りの準備ができませんでした。電波のよいところで、もう一度試してください');
  }
}
