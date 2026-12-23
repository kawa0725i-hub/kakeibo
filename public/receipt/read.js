// レシートの写真、画面の写し、PDFを読んで、登録の画面に入れる内容にする。
// 別の読み取りかたに変えるときは、この readReceipt の中身だけを入れ替える
import { imageOf, inTime } from './image.js';
import { recognize } from './ocr.js';
import { readable, toGray } from './paper.js';
import { isPdf, openPdf } from './pdf.js';
import { parseReceipt } from './text.js';

const LONGEST = 2000; // 写真の長いほうを、この大きさまで小さくしてから読む
const WAIT = 120_000;
const RECEIPT = /[計税]|金額|領収|請求/; // レシートなら、どれかは必ずある言葉

/** 返りは parseReceipt() の返りと、読むのに使った画像 photo（表示用の住所）。画像はどこにも保存しない。wide は、A4のように幅が広いか。 */
export async function readReceipt(file, today) {
  return inTime(WAIT, async () => {
    const { found, canvas, wide = false } = (await isPdf(file)) ? await readPdf(file, today)
      : await readPhoto(await imageOf(file, (w, h) => LONGEST / Math.max(w, h)), today);
    const photo = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
    return { ...found, photo: URL.createObjectURL(photo), wide };
  });
}

async function readPhoto(image, today) {
  const { width, height } = image;
  const canvas = draw(readable(toGray(image.getContext('2d').getImageData(0, 0, width, height))));
  return { found: parseReceipt(await recognize(canvas), today), canvas };
}

/** 文字のデータがないか、こわれていて読めなければ、絵にしてから読む。 */
async function readPdf(file, today) {
  const { lines, canvas, wide } = await openPdf(file);
  const found = parseReceipt({ lines, numbers: [], exact: true }, today);
  if (found.amount && lines.some((line) => RECEIPT.test(line.text))) return { found, canvas, wide };
  const photo = await readPhoto(canvas, today);
  return { ...(photo.found.amount || !found.amount ? photo : { found, canvas }), wide };
}

function draw({ width, height, data }) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  const image = new ImageData(width, height);
  data.forEach((v, i) => image.data.set([v, v, v, 255], i * 4));
  canvas.getContext('2d').putImageData(image, 0, 0);
  return canvas;
}
