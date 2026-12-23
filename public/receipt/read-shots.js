// PayPayの取引履歴の画面の写しを、何枚かまとめて読む
import { AppError } from '../book/errors.js';
import { rowsFromShots } from '../book/paypay-shots.js';
import { imageOf, inTime } from './image.js';
import { recognizeLines } from './ocr.js';
import { cutShot, pieceOf } from './shot.js';

const WIDTH = 1179; // 文字の大きさを決めるときの、画面の幅
const LARGEST = 16_000_000; // iPhone は、これより大きい絵を作れない
const ZOOMS = [0.6, 0.9]; // 大きさを変えて2回読む
const WAIT = 60_000; // 部品を受け取る時間も入れて、これに1枚ごとの時間を足す
const WAIT_EACH = 30_000;

/** 返りは rowsFromShots() と同じ。onProgress には、どこまで読んだかを 0 から 1 で伝える。画像はどこにも保存しない。 */
export async function readShots(files, today, onProgress) {
  return inTime(WAIT + WAIT_EACH * files.length, async () => {
    const shots = [];
    for (const file of files) shots.push(await piecesOf(file));
    const entries = shots.flat().filter((x) => !x.cut);
    if (!entries.length) throw new AppError(0, 'PayPayの「取引履歴」の画面が見つかりませんでした。画面を撮ったままの画像を選んでください');

    const jobs = [['title'], ['branch'], ['date', '0123456789年月日時分'], ['amount', '0123456789,円pt']].flatMap(([part, letters]) =>
      ZOOMS.map((_, i) => ({ part, letters, owners: entries.filter((x) => x.pieces[part].length) , i }))
        .map((job) => ({ ...job, images: job.owners.flatMap((x) => x.pieces[part].map((zooms) => zooms[job.i])) })));
    const results = await recognizeLines(jobs, onProgress);
    jobs.forEach(({ part, owners }, k) => {
      const found = results[k];
      for (const entry of owners) (entry.read[part] ??= []).push(found.splice(0, entry.pieces[part].length));
    });
    return rowsFromShots(shots.map((shot) => shot.map((x) => (x.cut ? x : {
      color: x.color, last: x.last, title: best(x.read.title), branch: best(x.read.branch), date: textsOf(x.read.date), amount: textsOf(x.read.amount),
    }))), today);
  });
}

const textsOf = (tries) => tries.map((lines) => lines.map((x) => x.text).join(''));

/** 店名は、2回のうち自信があるほうを使う。 */
function best(tries = []) {
  const joined = tries.map((lines) => ({ text: lines.map((x) => x.text).join(''), trust: Math.min(...lines.map((x) => x.trust)) }));
  return joined.sort((a, b) => b.trust - a.trust)[0] ?? { text: '', trust: 0 };
}

/** 1枚を、取引ごとの小さな絵にする。大きい画像を持ち続けないように、1枚ずつ片づける。 */
async function piecesOf(file) {
  const canvas = await imageOf(file, (w, h) => Math.min(WIDTH / w, Math.sqrt(LARGEST / (w * h))));
  const image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = canvas.height = 0;
  const cutOut = (box, plain) => ZOOMS.map((zoom) => paperOf(pieceOf(image, box, { plain }), (zoom * WIDTH) / image.width));
  return cutShot(image).map((entry) => (entry.cut ? entry : {
    color: entry.color, last: entry.last, read: {},
    pieces: {
      title: entry.title.map((box) => cutOut(box, true)), branch: entry.branch.map((box) => cutOut(box)),
      date: [cutOut(entry.date)], amount: [cutOut(entry.amount)],
    },
  }));
}

/** まわりに白いところをつけた、1行だけの紙。 */
function paperOf({ width, height, data }, zoom) {
  const small = document.createElement('canvas');
  [small.width, small.height] = [width, height];
  const pixels = new ImageData(width, height);
  data.forEach((v, i) => pixels.data.set([v, v, v, 255], i * 4));
  small.getContext('2d').putImageData(pixels, 0, 0);
  const paper = document.createElement('canvas');
  [paper.width, paper.height] = [width, height].map((x) => Math.round(x * zoom) + 40);
  const pen = paper.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, paper.width, paper.height);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(small, 20, 20, width * zoom, height * zoom);
  return paper;
}
