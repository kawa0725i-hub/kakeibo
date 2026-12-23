// レシートの写真か画面の写しを読んで、登録の画面に入れる内容にする。
// 別の読み取りかたに変えるときは、この readReceipt の中身だけを入れ替える
import { AppError } from '../book/errors.js';
import { recognize } from './ocr.js';
import { readable, toGray } from './paper.js';
import { parseReceipt } from './text.js';

const LONGEST = 2000; // 写真の長いほうを、この大きさまで小さくしてから読む
const WAIT = 120_000;

/** 返りは parseReceipt() の返りと、読むのに使った画像 photo（表示用の住所）。画像はどこにも保存しない。 */
export async function readReceipt(file, today) {
  const canvas = draw(readable(toGray(await pixelsOf(file))));
  let timer;
  const late = new Promise((_, stop) => {
    timer = setTimeout(stop, WAIT, new AppError(0, '時間がかかりすぎたので、やめました。もう一度試してください'));
  });
  try {
    const found = parseReceipt(await Promise.race([recognize(canvas), late]), today);
    const photo = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
    return { ...found, photo: URL.createObjectURL(photo) };
  } finally {
    clearTimeout(timer);
  }
}

async function pixelsOf(file) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
  } catch {
    throw new AppError(0, 'この画像は開けませんでした。別の画像を選んでください');
  } finally {
    URL.revokeObjectURL(image.src);
  }
  const scale = Math.min(1, LONGEST / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight].map((x) => Math.max(1, Math.round(x * scale)));
  const pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return pen.getImageData(0, 0, canvas.width, canvas.height);
}

function draw({ width, height, data }) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  const image = new ImageData(width, height);
  data.forEach((v, i) => image.data.set([v, v, v, 255], i * 4));
  canvas.getContext('2d').putImageData(image, 0, 0);
  return canvas;
}
