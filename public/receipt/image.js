// 選んだ画像のファイルを開く
import { AppError } from '../book/errors.js';

/** scaleOf は、幅と高さから、何倍にするかを決める関数。大きくはしない。 */
export async function imageOf(file, scaleOf) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
  } catch {
    throw new AppError(0, 'この画像は開けませんでした。別の画像を選んでください');
  } finally {
    URL.revokeObjectURL(image.src);
  }
  const scale = Math.min(1, scaleOf(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight].map((x) => Math.max(1, Math.round(x * scale)));
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** 止まったままにならないように、wait ミリ秒でやめる。 */
export async function inTime(wait, work) {
  let timer;
  const late = new Promise((_, stop) => {
    timer = setTimeout(stop, wait, new AppError(0, '時間がかかりすぎたので、やめました。もう一度試してください'));
  });
  try {
    return await Promise.race([work(), late]);
  } finally {
    clearTimeout(timer);
  }
}
