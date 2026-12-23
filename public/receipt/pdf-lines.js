// PDFの文字のかけらを、レシートと同じ「上から順に並んだ行」にする。
// PDFには「合計」と「¥500」が別々に置いてあるだけなので、場所を見て、項目の名前と値を1行にまとめる
import { canBeShop, clean, isShopLabel, looksLikeDate, looksLikeTotal } from './text.js';

const VALUE = /^[¥\-△(]*\s?\d[\d,.]*\s?(円|-|※|\*|軽|\(税込\)|\)|\s)*$/;
const DATE = /^(20\d\d|令和|R|\d\d[./])[\d\s年月日/.\-元]*(\([日月火水木金土][^)]*\))?[\d\s:時分秒頃]*$/;
const ITEM_NAME = /^(品名|商品|内容|摘要|数量|単価)/; // 品目の表の見出し
const DATE_NAME = /(日[時付]?|期限):?$/;
// iPhone で作ったPDFは、ふつうの漢字の代わりに、部首の字が入っていることがある
const RADICALS = Object.fromEntries([...'⺠民⻁虎⻄西⻅見⻆角⻑長⻘青⻝食⻢馬⻤鬼⻨麦⻩黄⻯竜⻲亀⻣骨⻫斉⻭歯⼾戸'.matchAll(/(.)(.)/gu)].map(([, a, b]) => [a, b]));

/** pages はページごとの、文字のかけら { text, left, right, top, bottom } の並び。返りは parseReceipt() に渡す lines。 */
export function linesOf(pages) {
  return pages.flatMap((pieces) => {
    const rows = rowsOf(pieces).map(cellsOf);
    return rows.flatMap((cells, i) => linesIn(cells, rows.slice(i + 1, i + 3).flat()));
  });
}

/** 同じ高さにあるかけらを、1行にまとめる。 */
function rowsOf(pieces) {
  const rows = [];
  for (const piece of pieces.flatMap(split).sort((a, b) => a.top + a.bottom - b.top - b.bottom)) {
    const row = rows.slice(-4).findLast((row) => row.some((other) => isSameRow(piece, other)));
    if (!row) rows.push([piece]);
    else if (!row.some((other) => isSamePlace(piece, other))) row.push(piece); // 太く見せるために、少しずらして2回書いてあることがある
  }
  return rows;
}

const sizeOf = ({ top, bottom }) => bottom - top;
function isSameRow(a, b) {
  const size = Math.min(sizeOf(a), sizeOf(b));
  return Math.abs(a.bottom - b.bottom) < size * 0.3 || Math.abs(a.top + a.bottom - b.top - b.bottom) / 2 < size * 0.5;
}
const isSamePlace = (a, b) => a.text === b.text && Math.abs(a.left - b.left) < sizeOf(a) * 0.3;

/** 空白をいくつも入れて間をあけてあるものは、そこで分ける。 */
function split({ text, left, right, ...place }) {
  text = text.replace(/[⺀-⿕]/gu, (x) => RADICALS[x] ?? x);
  const each = (right - left) / Math.max(1, text.length);
  return [...text.matchAll(/\S+(\s\S+)*/g)].map((found) => ({
    ...place, text: found[0], left: left + found.index * each, right: left + (found.index + found[0].length) * each,
  }));
}

/** 行の中で、近くにある文字をつなぐ。1文字より大きくあいているところで分ける。 */
function cellsOf(row) {
  const cells = [];
  for (const piece of row.sort((a, b) => a.left - b.left)) {
    const last = cells.at(-1);
    const gap = last && (piece.left - last.right) / Math.max(sizeOf(piece), sizeOf(last));
    if (!last || gap > 1) {
      cells.push({ ...piece });
      continue;
    }
    last.text += (gap > 0.2 ? ' ' : '') + piece.text;
    last.right = Math.max(last.right, piece.right);
    last.top = Math.min(last.top, piece.top);
    last.bottom = Math.max(last.bottom, piece.bottom);
  }
  return cells.map((cell) => ({ ...cell, text: clean(cell.text) }));
}

/** 1行を、値ごとに分ける。「合計 … ¥500」は1行にし、値がないものは1つずつにする。below は、すぐ下にあるもの。 */
function linesIn(cells, below) {
  if (cells.some((cell) => ITEM_NAME.test(cell.text))) below = []; // 品目ごとの「合計」は、全体の合計ではない
  cells = cells.filter((cell) => !cell.used);
  const lines = [];
  let names = [];
  const alone = () => {
    names.forEach((cell, i) => {
      if (isShopLabel(cell.text) && canBeShop(names[i + 1]?.text ?? '')) lines.push(join(cell, names[i + 1]));
      else lines.push(withBelow(cell, below));
    });
    names = [];
  };
  cells.forEach((cell, i) => {
    if (VALUE.test(cell.text)) {
      // 「単価 個数 金額」のように、値が続くこともある
      if (names.length || !VALUE.test(cells[i - 1]?.text)) lines.push(join(...names, cell));
      else lines.push(join(lines.pop(), cell));
      names = [];
    } else if (DATE.test(cell.text)) {
      const name = DATE_NAME.test(names.at(-1)?.text) ? [names.pop()] : [];
      alone();
      lines.push(join(...name, cell));
    } else {
      names.push(cell);
    }
  });
  alone();
  return lines.map(({ text, top, bottom }) => ({ text, top, bottom, trust: 100 }));
}

const join = (...cells) => ({
  text: cells.map((cell) => cell.text).join('  '), top: Math.min(...cells.map((x) => x.top)), bottom: Math.max(...cells.map((x) => x.bottom)),
});

/** 表のように、値が名前の下にあるもの。 */
function withBelow(cell, below) {
  const isValue = looksLikeTotal(cell.text) ? (text) => VALUE.test(text)
    : isShopLabel(cell.text) ? canBeShop
      : DATE_NAME.test(cell.text) && !looksLikeDate(cell.text) ? (text) => DATE.test(text) : () => false;
  const value = below.find((x) => x.left < cell.right && x.right > cell.left && isValue(x.text));
  if (!value) return cell;
  value.used = true;
  return { ...cell, text: join(cell, value).text };
}
