// 画像の文字を読む。読み取りの部品は使うときだけ受け取り、全部この機械の中で動かす。画像は外に送らない
import Tesseract from '../vendor/tesseract-7.0.0/tesseract.esm.min.js';
import { getParts } from './parts.js';
import { looksLikeDate, looksLikeTotal } from './text.js';

const PLACE = new URL('../vendor/tesseract-7.0.0', import.meta.url).href;
const FILES = ['worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'jpn.traineddata.gz', 'eng.traineddata.gz'];
const AMOUNTS_FROM = 0.45; // 金額は右のほうに並ぶ。ここより右を、数字だけとして読み直す

const DIGITS = '0123456789,.-';
const PAGE = '6'; // 全体を、上から順に並んだ行として読む
const LINE = '7'; // 1行だけを読む
const HEIGHTS = [32, 48]; // 日付と合計の行を読み直すときの、行の高さ

/**
 * 返りは { lines, numbers }。どちらも { text, top, bottom, trust } の並び。
 * 日本語として読むと「¥5」などをまちがえるので、numbers は、右側を数字だけとして読み直したもの。
 * まちがえると困る日付と合計の行は、大きさを変えてもう2回読み、again に入れる。
 */
export async function recognize(canvas) {
  const worker = await start();
  try {
    const set = (mode, letters) => worker.setParameters({
      tessedit_pageseg_mode: mode, tessedit_char_whitelist: letters, user_defined_dpi: '300', preserve_interword_spaces: '1',
    });
    const read = async (image, options = {}) => linesOf((await worker.recognize(image, options, { blocks: true, text: false })).data);
    const readAgain = async (rows, from) => {
      for (const row of rows) {
        row.again = [];
        for (const height of HEIGHTS) row.again.push((await read(cutLine(canvas, row, from, height))).map((x) => x.text).join(' '));
      }
    };
    const left = Math.round(canvas.width * AMOUNTS_FROM);

    await worker.reinitialize('jpn', 1);
    await set(PAGE, '');
    const lines = await read(canvas);
    await set(LINE, '');
    await readAgain(lines.filter((row) => looksLikeDate(row.text)).slice(0, 3), 0);

    await worker.reinitialize('eng', 1);
    await set(PAGE, DIGITS);
    const numbers = await read(canvas, { rectangle: { left, top: 0, width: canvas.width - left, height: canvas.height } });
    await set(LINE, DIGITS);
    await readAgain(lines.filter((row) => looksLikeTotal(row.text)).slice(0, 3), left);
    return { lines, numbers };
  } finally {
    await worker.terminate(); // スマホのメモリを空ける
  }
}

/** 切り出した行を1つずつ読む。jobs は { images, letters } の並びで、返りは、同じ並びの { text, trust }。letters は、使う文字。 */
export async function recognizeLines(jobs, onProgress) {
  const worker = await start();
  const total = jobs.reduce((sum, { images }) => sum + images.length, 0);
  let done = 0;
  try {
    const results = [];
    await worker.reinitialize('jpn', 1);
    for (const { images, letters = '' } of jobs) {
      await worker.setParameters({ tessedit_pageseg_mode: LINE, tessedit_char_whitelist: letters, user_defined_dpi: '300', preserve_interword_spaces: '1' });
      const found = [];
      for (const image of images) {
        const { data } = await worker.recognize(image, {}, { text: true });
        found.push({ text: data.text.trim(), trust: Math.round(data.confidence) });
        onProgress?.(++done / total);
      }
      results.push(found);
    }
    return results;
  } finally {
    await worker.terminate();
  }
}

async function start() {
  await getParts(PLACE, FILES);
  return new Promise((done, stop) => {
    Tesseract.createWorker(['jpn', 'eng'], 1, {
      workerPath: `${PLACE}/${FILES[0]}`, workerBlobURL: false, corePath: `${PLACE}/${FILES[1]}`,
      langPath: PLACE, cacheMethod: 'none', errorHandler: stop,
    }).then(done, stop);
  });
}

/** 1行だけを、まわりに白いところをつけて切り出す。from は左の端。 */
function cutLine(canvas, { top, bottom }, from, height) {
  const tall = bottom - top;
  const scale = height / tall;
  const [y, h, w] = [top - tall * 0.25, tall * 1.5, canvas.width - from];
  const line = document.createElement('canvas');
  [line.width, line.height] = [Math.round(w * scale) + 40, Math.round(h * scale) + 40];
  const pen = line.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, line.width, line.height);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(canvas, from, y, w, h, 20, 20, w * scale, h * scale);
  return line;
}

const linesOf = ({ blocks }) => (blocks ?? []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines)
  .map(({ text, bbox, confidence }) => ({ text: text.trim(), top: bbox.y0, bottom: bbox.y1, trust: Math.round(confidence) }));
