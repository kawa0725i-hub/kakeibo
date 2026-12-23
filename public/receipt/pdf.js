// PDFを開いて、文字と絵を取り出す。部品は使うときだけ受け取り、全部この機械の中で動かす。PDFは外に送らない
import { AppError } from '../book/errors.js';
import { getParts } from './parts.js';
import { linesOf } from './pdf-lines.js';

const PLACE = new URL('../vendor/pdfjs-6.5.438', import.meta.url).href;
const FILES = ['pdf.min.mjs', 'pdf.worker.min.mjs'];
const READ = 20; // 文字を取り出すページの数
const DRAWN = 3; // 絵にするページの数
const WIDTH = 1260;
const TALLEST = 4000; // iPhone は、大きすぎる絵を作れない
const WIDE = 400; // これより幅が広いページは、スマホの画面では字が小さくなる。A4の幅は595
const MARGIN = 24;

export const isPdf = async (file) => (await file.slice(0, 1024).text()).includes('%PDF-');

/**
 * 返りは { lines, canvas, wide }。lines は文字のデータを行にしたもので、写真だけのPDFなら空。
 * canvas は、最初の3ページを縦につないだ絵。wide は、A4のように幅が広いか。
 */
export async function openPdf(file) {
  await getParts(PLACE, FILES);
  const { getDocument, GlobalWorkerOptions, Util, VerbosityLevel } = await import(`${PLACE}/${FILES[0]}`);
  GlobalWorkerOptions.workerSrc = `${PLACE}/${FILES[1]}`;
  const task = getDocument({
    data: await file.arrayBuffer(), cMapUrl: `${PLACE}/cmaps/`, wasmUrl: `${PLACE}/wasm/`, verbosity: VerbosityLevel.ERRORS,
  });
  try {
    const pdf = await task.promise;
    const pages = await Promise.all(Array.from({ length: Math.min(pdf.numPages, READ) }, (_, i) => pdf.getPage(i + 1)));
    return {
      lines: linesOf(await Promise.all(pages.map((page) => piecesOf(page, Util)))),
      canvas: trim(await draw(pages.slice(0, DRAWN))),
      wide: pages[0].getViewport({ scale: 1 }).width > WIDE,
    };
  } catch (e) {
    console.warn(e);
    throw new AppError(0, e.name === 'PasswordException'
      ? 'パスワードがついたPDFは読めません。画面の写し（スクリーンショット）を撮って、「画像を選ぶ」から入れてください'
      : 'このPDFは開けませんでした。別のファイルを選んでください');
  } finally {
    task.destroy(); // スマホのメモリを空ける
  }
}

/** 1ページの文字のかけら { text, left, right, top, bottom }。ななめと縦の文字は読まない。 */
async function piecesOf(page, Util) {
  const view = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  return items.flatMap(({ str, width, transform }) => {
    const [a, b, c, d, left, bottom] = Util.transform(view.transform, transform);
    if (Math.abs(b) > Math.abs(a) * 0.1) return [];
    return [{ text: str, left, right: left + width, top: bottom - Math.hypot(c, d), bottom }];
  });
}

async function draw(pages) {
  const views = pages.map((page) => {
    const { width, height } = page.getViewport({ scale: 1 });
    return page.getViewport({ scale: Math.min(WIDTH / width, TALLEST / height) });
  });
  const whole = document.createElement('canvas');
  whole.width = Math.round(Math.max(...views.map((view) => view.width)));
  whole.height = Math.round(views.reduce((sum, view) => sum + view.height, 0));
  const pen = whole.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, whole.width, whole.height);
  let top = 0;
  for (const [i, page] of pages.entries()) {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [views[i].width, views[i].height].map(Math.round);
    await page.render({ canvas, viewport: views[i] }).promise;
    pen.drawImage(canvas, 0, top);
    top += views[i].height;
  }
  return whole;
}

/** まわりの、何も書いていない白いところを切る。 */
function trim(canvas) {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  let [left, right, top, bottom] = [width, 0, height, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] + data[i + 1] + data[i + 2] > 720) continue;
    const [x, y] = [(i / 4) % width, Math.floor(i / 4 / width)];
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  }
  if (left > right) return canvas; // 真っ白
  const small = document.createElement('canvas');
  [small.width, small.height] = [right - left + 1 + MARGIN * 2, bottom - top + 1 + MARGIN * 2];
  const pen = small.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, small.width, small.height);
  pen.drawImage(canvas, MARGIN - left, MARGIN - top);
  return small;
}
