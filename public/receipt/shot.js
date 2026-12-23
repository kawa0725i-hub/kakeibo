// PayPayの取引履歴の画面の写しを、取引1件ずつと、その中の行に切り分ける。
// 画像は { width, height, data } で、data は1点が赤、緑、青、透明の4つの数

const LEFT = 0.18; // 店名が始まるところ。ここより左は、店のマーク
const RIGHT = 0.97; // 金額が終わるところ。ここより右は、スクロールの印
const EDGE = [0.004, 0.02]; // 取引の間の灰色の帯を探す、左のはし
const WHITE = 251; // これより明るければ白。帯は 247
const BAND = 235;
const INK = 190; // これより暗ければ文字
const DARK = 70; // 店名は黒、日時などは灰色

/**
 * 返りは、上から順の取引の並び。{ title, branch, date, amount, color } で、color は金額の色（black / green / gray）。
 * color のほかは、場所 { left, top, right, bottom }。title と branch は、行ごとの並び。
 * 画面のはしで切れていて、日時か金額が見えないものは { cut: true }。last は、画面の一番下にかかっているもの。
 */
export function cutShot(image) {
  return blocksOf(image).map((block) => entryOf(image, block)).filter(Boolean);
}

/** 灰色の帯で区切られた、白いところ [上, 下] の並び。 */
function blocksOf({ width, height, data }) {
  const [from, to] = EDGE.map((x) => Math.round(width * x));
  const isBand = (y) => {
    let sum = 0;
    for (let x = from; x < to; x++) sum += darkest(data, y * width + x);
    const mean = sum / (to - from);
    return mean > BAND && mean < WHITE;
  };
  const thin = Math.round(width * 0.006); // 画面の上にある、細い線は区切りではない
  return runs(height, (y) => !isBand(y), thin).map(([top, bottom]) => [top, bottom]);
}

function entryOf(image, [top, bottom]) {
  const { width, data } = image;
  const [left, right] = [LEFT, RIGHT].map((x) => Math.round(width * x));
  const isInk = (x, y) => darkest(data, y * width + x) < INK;
  const rowHasInk = (y) => {
    for (let x = left; x < right; x++) if (isInk(x, top + y)) return true;
    return false;
  };
  const lines = runs(bottom - top, rowHasInk, Math.round(width * 0.007))
    .filter(([a, b]) => b - a > width * 0.012)
    .map(([a, b]) => lineOf(image, { left, right, top: top + a, bottom: top + b }))
    // 上か下で切れている行は使わない
    .filter((line) => line.top > top + 2 && line.bottom < bottom - 2);
  if (!lines.length) return null;

  // 1行目が、店名と金額
  const [first, ...others] = lines;
  const amount = first.words.at(-1);
  const hasAmount = first.words.length > 1 && amount.right > width * 0.92;
  // 印がついた行（支払いの方法と、「支払い完了」など）の前までが、店名、支店の名前、日時
  const end = others.findIndex((line) => line.marked);
  const plain = end < 0 ? others : others.slice(0, end);
  const date = plain.at(-1);
  if (!hasAmount || !date || date.isDark) return { cut: true };
  const names = plain.slice(0, -1);
  return {
    title: [{ ...boxOf(first), right: first.words.at(-2).right }, ...names.filter((line) => line.isDark).map(boxOf)],
    branch: names.filter((line) => !line.isDark).map(boxOf),
    date: boxOf(date), amount: boxOf(amount), color: colorOf(image, amount), last: bottom === image.height,
  };
}

const boxOf = ({ left, top, right, bottom }) => ({ left, top, right, bottom });

/** 1行の、文字のある場所と、あいだが大きくあいたところで分けたかたまり words。 */
function lineOf(image, { left, right, top, bottom }) {
  const { width, data } = image;
  let [ink, colored] = [0, 0];
  const shades = [];
  const columnHasInk = (x) => {
    let has = false;
    for (let y = top; y < bottom; y++) {
      const i = y * width + left + x;
      const shade = darkest(data, i);
      if (shade >= INK) continue;
      has = true;
      ink++;
      shades.push(shade);
      if (isColored(data, i)) colored++;
    }
    return has;
  };
  const words = runs(right - left, columnHasInk, Math.round(width * 0.024)).map(([a, b]) => ({ left: left + a, right: left + b, top, bottom }));
  const [start, end] = [words[0].left, words.at(-1).right];
  shades.sort((a, b) => a - b);
  // 「支払い完了」などの印は、色で塗りつぶしてある。支払いの方法は、色のついた絵で始まる
  const isFilled = ink > (end - start) * (bottom - top) * 0.55;
  const startsColored = words.length && hasColor(image, { left: start, right: start + (bottom - top), top, bottom });
  return {
    left: start, right: end, top, bottom, words, isDark: shades[Math.floor(shades.length / 20)] < DARK,
    marked: isFilled || (startsColored && colored > 0),
  };
}

/** 場所の中に、色のついたところがまとまってあるか。 */
function hasColor({ width, data }, { left, right, top, bottom }) {
  let count = 0;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) if (isColored(data, y * width + x)) count++;
  return count > (right - left) * (bottom - top) * 0.08;
}

function colorOf({ width, data }, { left, right, top, bottom }) {
  const inks = [];
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const i = y * width + x;
      if (darkest(data, i) < INK) inks.push([darkest(data, i), isColored(data, i)]);
    }
  }
  if (inks.filter(([, colored]) => colored).length > inks.length / 3) return 'green';
  return inks.map(([shade]) => shade).sort((a, b) => a - b)[Math.floor(inks.length / 20)] < DARK ? 'black' : 'gray';
}

/**
 * 文字を読むために、場所を白い紙に黒い文字の形で切り出す。返りは { width, height, data } で、data は1点が1つの明るさ。
 * 絵文字は読めずにじゃまをするので、plain のときは、色のついたかたまりを消す。
 */
export function pieceOf({ width, data }, { left, top, right, bottom }, { plain = false } = {}) {
  const [w, h] = [right - left, bottom - top];
  const piece = new Uint8ClampedArray(w * h);
  let black = 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const shade = darkest(data, (top + y) * width + left + x);
      piece[y * w + x] = shade;
      black = Math.min(black, shade);
    }
  }
  for (let i = 0; i < piece.length; i++) piece[i] = ((piece[i] - black) * 255) / (255 - black || 1);
  if (plain) {
    const columnHasInk = (x) => {
      for (let y = 0; y < h; y++) if (piece[y * w + x] < INK) return true;
      return false;
    };
    for (const [a, b] of runs(w, columnHasInk, 2)) {
      if (!hasColor({ width, data }, { left: left + a, right: left + b, top, bottom })) continue;
      for (let y = 0; y < h; y++) piece.fill(255, y * w + a, y * w + b);
    }
  }
  return { width: w, height: h, data: piece };
}

const darkest = (data, i) => Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
const isColored = (data, i) => Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) - darkest(data, i) > 60;

/** test が真の場所が続くところ [始まり, 終わり] の並び。gap までのすき間は、つながっているとみる。 */
function runs(length, test, gap) {
  const found = [];
  for (let i = 0; i < length; i++) {
    if (!test(i)) continue;
    if (found.length && i - found.at(-1)[1] <= gap) found.at(-1)[1] = i + 1;
    else found.push([i, i + 1]);
  }
  return found;
}
