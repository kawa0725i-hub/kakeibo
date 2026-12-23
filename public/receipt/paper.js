// レシートの写真を、文字を読みやすい形にする。紙を探してまっすぐに切り出し、影を消す。
// 画像は { width, height, data } で、data は1点が1つの明るさ（0〜255）

const SMALL = 256; // 紙を探すときの、長いほうの大きさ
const PAPER_WIDTH = 900; // 切り出した紙の幅。レシートの文字が、読み取りに合う大きさになる
const MAX_HEIGHT = 5000;
const SPREAD = 3; // 文字を消すために、明るいところを広げる大きさ
const STEPS = 20; // 明るさの境目を試す数
const SURE = 0.6; // 四角らしさがこれ以下なら、切り出さない
const FOUND = 0.12; // 紙が写真のこれより小さければ、見つからなかったことにする

/** 写真を、読み取る前の画像にする。 */
export function readable(gray) {
  const corners = findPaper(gray);
  const paper = corners ? cut(gray, corners) : fit(isDark(gray) ? invert(gray) : gray);
  return brighten(straighten(paper));
}

/** 暗い画面の写しは、白い紙に黒い字と同じ形にする。 */
const isDark = ({ data }) => data.reduce((sum, v) => sum + v, 0) / data.length < 70;
const invert = (gray) => ({ ...gray, data: gray.data.map((v) => 255 - v) });

/** 色のついた画像（RGBA）を、明るさだけにする。 */
export function toGray({ width, height, data }) {
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  return { width, height, data: gray };
}

/**
 * 紙の四すみ [左上, 右上, 右下, 左下]。画面の写しのように、紙が見つからなければ null。
 * 机と紙の明るさは写真ごとに違うので、境目の明るさをいくつも試し、一番きれいな四角になるものを選ぶ。
 */
export function findPaper(gray) {
  const scale = Math.min(1, SMALL / Math.max(gray.width, gray.height));
  // 文字と模様を消してから、明るいひとかたまりを探す
  const small = blur(spread(shrink(gray, scale), SPREAD), 1);
  const sorted = small.data.slice().sort();
  let best = { score: SURE };
  for (let step = 1; step < STEPS; step++) {
    const found = squareAt(small, sorted[Math.floor((sorted.length * step) / STEPS)]);
    if (found && found.score > best.score) best = found;
  }
  if (!best.corners) return null;
  const pad = SPREAD - 1; // 文字を消すときに広がった分を戻す。数字が切れないよう、少し外側にする
  const [cx, cy] = [0, 1].map((i) => best.corners.reduce((sum, c) => sum + c[i], 0) / 4);
  return best.corners.map(([x, y]) => [(x + 0.5 - Math.sign(x - cx) * pad) / scale, (y + 0.5 - Math.sign(y - cy) * pad) / scale]);
}

/** border より明るいかたまりを四角とみたときの { corners, score }。score は四角らしさで、1 が満点。 */
function squareAt(small, border) {
  const { width, height } = small;
  const mask = biggest(small, border);
  const [left, right, top, bottom] = [[], [], [], []]; // ふちの点。[ふちに沿った場所, ふちの位置]
  let area = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      area++;
      left[y] ??= [y, x];
      right[y] = [y, x];
      top[x] ??= [x, y];
      bottom[x] = [x, y];
    }
  }
  const all = width * height;
  if (area < all * FOUND || area > all * 0.93) return null;
  const edges = [edge(left, -1, 0), edge(right, 1, width - 1), edge(top, -1, 0), edge(bottom, 1, height - 1)];
  const [l, r, t, b] = edges;
  if ([l.slope, r.slope, t.slope, b.slope].some((x) => Math.abs(x) > 0.35)) return null; // かたむきすぎ
  const corners = [cross(l, t), cross(r, t), cross(r, b), cross(l, b)];
  const quad = areaOf(corners);
  const [w1, w2, h1, h2] = [[0, 1], [3, 2], [0, 3], [1, 2]].map(([i, j]) => distance(corners[i], corners[j]));
  const even = Math.min(w1 / w2, w2 / w1) * Math.min(h1 / h2, h2 / h1); // 向かい合う辺の長さが近いか
  if (even < 0.7) return null;
  const fit = edges.reduce((sum, x) => sum + x.fit, 0) / 4;
  // しわや影で紙が半分に切れて見えることがあるので、大きいほうを少し選びやすくする
  return { corners, score: fit * even * Math.min(area / quad, quad / area) * (quad / all) ** 0.2 };
}

const distance = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);

/**
 * ふちの点に一番よく合う直線 { slope, start }。fit は、線にのっている点の割合。影で欠けたところは、点が内側にずれる。
 * だから、外側（side の向き）に点がはみ出さない線の中から選ぶ。end は写真のはしで、そこにある点は紙のふちとは限らない。
 */
function edge(points, side, end) {
  points = points.filter(Boolean);
  const picked = points.filter((_, i) => i % Math.ceil(points.length / 50) === 0);
  let [best, line] = [-Infinity, { slope: 0, start: points[0][1], fit: 0 }];
  for (const [a, p] of picked) {
    for (const [b, q] of picked) {
      if (b - a < points.length / 5) continue;
      const slope = (q - p) / (b - a);
      const start = p - slope * a;
      let [score, on] = [0, 0];
      for (const [at, place] of points) {
        const out = (place - (start + slope * at)) * side;
        if (Math.abs(out) < 1.2) on++;
        else if (out > 0) score -= 3;
      }
      score += on;
      if (score > best) [best, line] = [score, { slope, start, fit: on / points.length }];
    }
  }
  const atEnd = points.filter(([, place]) => Math.abs(place - end) < 2).length / points.length;
  return { ...line, fit: line.fit * (1 - atEnd * 0.6) };
}

/** 縦のふち（x = slope * y + start）と、横のふち（y = slope * x + start）が交わる点。 */
function cross(side, level) {
  const x = (side.slope * level.start + side.start) / (1 - side.slope * level.slope);
  return [x, level.slope * x + level.start];
}

const areaOf = (points) => Math.abs(points.reduce((sum, [x, y], i) => {
  const [nx, ny] = points[(i + 1) % points.length];
  return sum + x * ny - nx * y;
}, 0)) / 2;

/** border より明るい点のうち、一番大きいひとかたまり。 */
function biggest({ width, height, data }, border) {
  const seen = new Uint8Array(data.length);
  let best = [];
  for (let start = 0; start < data.length; start++) {
    if (seen[start] || data[start] <= border) continue;
    const group = [start];
    seen[start] = 1;
    for (let i = 0; i < group.length; i++) {
      const x = group[i] % width;
      const near = [group[i] - width, group[i] + width, x ? group[i] - 1 : -1, x < width - 1 ? group[i] + 1 : -1];
      for (const n of near) {
        if (n < 0 || n >= width * height || seen[n] || data[n] <= border) continue;
        seen[n] = 1;
        group.push(n);
      }
    }
    if (group.length > best.length) best = group;
  }
  const mask = new Uint8Array(data.length);
  for (const i of best) mask[i] = 1;
  return mask;
}

/** 四すみの中を、まっすぐな長方形に引きのばす。 */
function cut(gray, corners) {
  const [a, b, c, d] = corners;
  const wide = Math.max(distance(a, b), distance(d, c));
  const tall = Math.max(distance(a, d), distance(b, c));
  const width = PAPER_WIDTH;
  const height = Math.min(MAX_HEIGHT, Math.round((tall / wide) * width));
  // 長方形の点から、元の写真の点を求める式
  const [dx1, dx2, dx3] = [b[0] - c[0], d[0] - c[0], a[0] - b[0] + c[0] - d[0]];
  const [dy1, dy2, dy3] = [b[1] - c[1], d[1] - c[1], a[1] - b[1] + c[1] - d[1]];
  const base = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / base;
  const h = (dx1 * dy3 - dx3 * dy1) / base;
  const from = (u, v) => {
    const w = g * u + h * v + 1;
    return [
      ((b[0] - a[0] + g * b[0]) * u + (d[0] - a[0] + h * d[0]) * v + a[0]) / w,
      ((b[1] - a[1] + g * b[1]) * u + (d[1] - a[1] + h * d[1]) * v + a[1]) / w,
    ];
  };
  return draw(width, height, (x, y) => from((x + 0.5) / width, (y + 0.5) / height), gray);
}

/** 紙が見つからなかったとき。全体を、読み取りに合う大きさにするだけ。 */
function fit(gray) {
  const scale = Math.min(PAPER_WIDTH * 1.4 / gray.width, MAX_HEIGHT / gray.height);
  return scale < 1 ? shrink(gray, scale) : draw(Math.round(gray.width * scale), Math.round(gray.height * scale), (x, y) => [x / scale, y / scale], gray);
}

/** 文字の行が水平になるように、少しだけ回す。 */
function straighten(gray) {
  const small = shrink(gray, Math.min(1, 500 / gray.width));
  const { width, height, data } = brighten(small);
  const score = (slope) => {
    const rows = new Float64Array(height + width);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) rows[Math.round(y + (x - width / 2) * slope + width / 2)] += 255 - data[y * width + x];
    }
    return rows.reduce((sum, v) => sum + v * v, 0);
  };
  let best = 0;
  let max = score(0) * 1.01; // ほとんど変わらないなら回さない
  for (let step = -24; step <= 24; step++) {
    const now = score(step / 200);
    if (now > max) [max, best] = [now, step / 200];
  }
  if (!best) return gray;
  return draw(gray.width, gray.height, (x, y) => [x + (y - gray.height / 2) * best, y - (x - gray.width / 2) * best], gray);
}

/** 影や紙の色を消して、紙を白、文字を黒に近づける。 */
export function brighten(gray) {
  const { width, height, data } = gray;
  const scale = Math.min(1, 160 / width);
  const paper = blur(spread(shrink(gray, scale), 4), 4); // 文字を消した、紙だけの明るさ
  const result = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const rate = data[y * width + x] / Math.max(1, sample(paper, x * scale, y * scale));
      result[y * width + x] = (rate - 0.35) * (255 / 0.55);
    }
  }
  return { width, height, data: result };
}

function draw(width, height, from, gray) {
  const data = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[y * width + x] = sample(gray, ...from(x, y));
  return { width, height, data };
}

/** 点と点の間の明るさ。外側は、一番近い点と同じ。 */
function sample({ width, height, data }, x, y) {
  x = Math.min(Math.max(x, 0), width - 1);
  y = Math.min(Math.max(y, 0), height - 1);
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [x1, y1] = [Math.min(x0 + 1, width - 1), Math.min(y0 + 1, height - 1)];
  const [fx, fy] = [x - x0, y - y0];
  return (data[y0 * width + x0] * (1 - fx) + data[y0 * width + x1] * fx) * (1 - fy)
    + (data[y1 * width + x0] * (1 - fx) + data[y1 * width + x1] * fx) * fy;
}

/** 小さくする。まとめる点の平均をとる。 */
function shrink({ width, height, data }, scale) {
  if (scale >= 1) return { width, height, data };
  const [w, h] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
  const [sums, counts] = [new Float64Array(w * h), new Uint32Array(w * h)];
  for (let y = 0; y < height; y++) {
    const row = Math.min(h - 1, Math.floor(y * scale)) * w;
    for (let x = 0; x < width; x++) {
      const i = row + Math.min(w - 1, Math.floor(x * scale));
      sums[i] += data[y * width + x];
      counts[i]++;
    }
  }
  return { width: w, height: h, data: Uint8ClampedArray.from(sums, (v, i) => v / Math.max(1, counts[i])) };
}

/** 横と縦に、まわり size 点ぶんの計算をする。 */
function around({ width, height, data }, size, work) {
  const pass = (from, length, count, step, next) => {
    const to = new Uint8ClampedArray(from.length);
    for (let line = 0; line < count; line++) {
      for (let i = 0; i < length; i++) {
        const near = [];
        for (let j = Math.max(0, i - size); j <= Math.min(length - 1, i + size); j++) near.push(from[line * next + j * step]);
        to[line * next + i * step] = work(near);
      }
    }
    return to;
  };
  return { width, height, data: pass(pass(data, width, height, 1, width), height, width, width, 1) };
}
const spread = (gray, size) => around(gray, size, (near) => Math.max(...near)); // 明るいところを広げる
const blur = (gray, size) => around(gray, size, (near) => near.reduce((a, b) => a + b) / near.length);
