/**
 * The meter of flashes: what tools/flash-check.mjs (the game) and tools/range/count.mjs (the weapons together) count with.
 * What the two methods are stands in flash-check.mjs; `node tools/flash-check.mjs --selftest` tries them on made-up pictures.
 */
export const FPS = 30, FPS_B = 60;
export const CELL = 10, FINE = 5; // the two cells, in pixels of a picture a quarter as wide and high as the page
const WIN_W = 8, WIN_H = 6, LARGE = 12; // window in cells, cells that make a transition large
export const STEP = 0.1, DARK = 0.8;
const NEAR = 0.1; // luminance step, ceiling of the darker value, seconds that count as "at once"

/** For pictures of FW x FH small cells (both even), 60 a second: { t, rgb: mean linear colour of every cell, times 100000 }. */
export function meter(FW, FH) {
const CW = FW / 2, CH = FH / 2;

/** The measures of one cell size from the small cells: luminance, the red measure, and whether the red is saturated. */
function measures(frames, times) {
  const cw = FW / times, ch = FH / times;
  return frames.map((f) => {
    const lum = new Float32Array(cw * ch), red = new Float32Array(cw * ch), raw = new Float32Array(cw * ch), sat = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < times; j++) for (let i = 0; i < times; i++) { const o = ((y * times + j) * FW + x * times + i) * 3; r += f.rgb[o]; g += f.rgb[o + 1]; b += f.rgb[o + 2]; }
      const k = 1e-5 / (times * times), c = y * cw + x;
      r *= k; g *= k; b *= k;
      lum[c] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sat[c] = r / (r + g + b + 1e-6) >= 0.8 ? 1 : 0;
      raw[c] = Math.max(0, r - g - b) * 320;
      red[c] = sat[c] ? raw[c] : 0;
    }
    return { t: f.t, lum, red, raw, sat };
  });
}

/** METHOD B. frames: measures at 60 pictures a second; times: how many small cells a cell is wide. */
function atOnce(frames, key, step, times) {
  const cw = FW / times, ch = FH / times, ww = (WIN_W * CELL) / (FINE * times), wh = (WIN_H * CELL) / (FINE * times), need = Math.ceil((ww * wh) / 4), n = frames.length;
  // every change of every cell: [frame, +1 / -1]
  const C = Array.from({ length: cw * ch }, (_, c) => {
    if (key !== 'lum') return redChanges(frames, c, step);
    const out = []; let lo = 0, hi = 0, dir = 0; // frames of the turning points
    const v = (f) => frames[f].lum[c], good = (a, b) => Math.min(v(a), v(b)) < DARK, far = (d) => d >= step;
    for (let f = 1; f < n; f++) {
      if (dir <= 0) { if (v(f) < v(lo)) lo = f; if (far(v(f) - v(lo)) && good(lo, f)) { out.push([f, 1]); dir = 1; hi = f; continue; } }
      if (dir >= 0) { if (v(f) > v(hi)) hi = f; if (far(v(hi) - v(f)) && good(f, hi)) { out.push([f, -1]); dir = -1; lo = f; continue; } }
    }
    return out;
  });
  const near = Math.round(NEAR * FPS_B);
  let worst = 0, at = null, most = 0;
  for (let y = 0; y + wh <= ch; y++) for (let x = 0; x + ww <= cw; x++) {
    const up = new Int16Array(n), down = new Int16Array(n); let any = 0;
    for (let j = 0; j < wh; j++) for (let i = 0; i < ww; i++) for (const [f, d] of C[(y + j) * cw + x + i]) { (d > 0 ? up : down)[f]++; any++; }
    if (any < 2 * need) continue;
    const events = (count) => { // how many large changes, and when
      const out = []; let from = 0, sum = 0;
      for (let f = 0; f < n; f++) {
        sum += count[f];
        while (from < f - near) sum -= count[from++];
        if (sum >= need) { out.push(f); sum = 0; from = f + 1; } // used up
      }
      return out;
    };
    const U = events(up), D = events(down);
    for (const f of [...U, ...D]) {
      const inside = (l) => l.reduce((a, g) => a + (g >= f && g < f + FPS_B ? 1 : 0), 0), u = inside(U), d = inside(D), k = Math.min(u, d);
      most = Math.max(most, u, d);
      if (k > worst) { worst = k; const T = (g) => Math.round(frames[g].t * 100) / 100, near1 = (g) => g >= f && g < f + FPS_B; at = { up: U.filter(near1).map(T), down: D.filter(near1).map(T), x: x * FINE * times * 4, y: (ch - y - wh) * FINE * times * 4, t: Math.round(frames[f].t * 100) / 100 }; }
    }
  }
  return { large: worst, most, at };
}

/** The red changes of one cell: every swing of the red measure of more than `step` during which the cell was saturated red at any moment. */
function redChanges(frames, c, step) {
  const n = frames.length, v = (f) => frames[f].raw[c], turn = [0]; let lo = 0, hi = 0, dir = 0;
  for (let f = 1; f < n; f++) { // the turning points of all swings, red or not
    if (v(f) < v(lo)) lo = f;
    if (v(f) > v(hi)) hi = f;
    if (dir <= 0 && v(f) - v(lo) > step) { if (dir < 0 || lo > 0) turn.push(lo); dir = 1; hi = f; }
    else if (dir >= 0 && v(hi) - v(f) > step) { if (dir > 0 || hi > 0) turn.push(hi); dir = -1; lo = f; }
    if (dir > 0 && hi === f) lo = f; else if (dir < 0 && lo === f) hi = f;
  }
  turn.push(n - 1);
  const out = [];
  for (let i = 0; i + 1 < turn.length; i++) {
    let red = false;
    for (let f = turn[i]; f <= turn[i + 1]; f++) { if (frames[f].sat[c]) red = true; if (red && Math.abs(v(f) - v(turn[i])) > step) { out.push([f, Math.sign(v(f) - v(turn[i]))]); break; } }
  }
  return out;
}

/** Transitions of one series: +1 / -1 at the frame where the value has moved `step` from its last turning point. */
function transitions(series, step, ok) {
  const out = new Int8Array(series.length);
  let lo = series[0], hi = series[0], dir = 0;
  for (let f = 1; f < series.length; f++) {
    const v = series[f];
    if (dir <= 0) {
      if (v < lo) lo = v;
      if (v - lo >= step && ok(lo, v)) { out[f] = 1; dir = 1; hi = v; continue; }
    }
    if (dir >= 0) {
      if (v > hi) hi = v;
      if (hi - v >= step && ok(v, hi)) { out[f] = -1; dir = -1; lo = v; continue; }
    }
    if (dir > 0 && v > hi) hi = v;
    if (dir < 0 && v < lo) lo = v;
  }
  return out;
}

/**
 * Counts flashes of one measure (luminance or saturated red).
 *   cell   the most flashes any single cell made in one second
 *   large  the most flashes a LARGE AREA made in one second: for every window and every second, each cell's own
 *          flashes in that second are counted, and the window's figure is the count that at least LARGE of its
 *          cells reach. The cells do not have to rise and fall in the same frames (a blast rises everywhere at once
 *          but fades cell by cell), so this errs on the strict side.
 *   share  the largest part of a window that made the same transition within NEAR seconds (for information)
 */
function analyse(frames, key, step, ok) {
  const n = frames.length, cells = CW * CH, T = [], P = [];
  const second = (c, f) => P[c][Math.min(n - 1, f + FPS)] - (f > 0 ? P[c][f - 1] : 0); // transitions of cell c in the second that starts at frame f (both ends count)
  let cellMax = 0;
  for (let c = 0; c < cells; c++) {
    const tr = transitions(frames.map((f) => f[key][c]), step, ok), sum = new Int32Array(n);
    for (let f = 0, k = 0; f < n; f++) { if (tr[f]) k++; sum[f] = k; }
    T.push(tr); P.push(sum);
    for (let f = 0; f < n; f++) cellMax = Math.max(cellMax, second(c, f));
  }
  const near = Math.max(1, Math.round(NEAR * FPS)) + 1, counts = new Int32Array(WIN_W * WIN_H);
  let largeMax = 0, at = null, biggest = 0;
  for (let wy = 0; wy + WIN_H <= CH; wy++) for (let wx = 0; wx + WIN_W <= CW; wx++) {
    for (let f = 0; f < n; f++) {
      let up = 0, down = 0, k = 0;
      for (let y = 0; y < WIN_H; y++) for (let x = 0; x < WIN_W; x++) {
        const c = (wy + y) * CW + wx + x, tr = T[c];
        counts[k++] = second(c, f);
        let u = false, d = false;
        for (let g = Math.max(0, f - near + 1); g <= f; g++) { if (tr[g] > 0) u = true; else if (tr[g] < 0) d = true; }
        if (u) up++;
        if (d) down++;
      }
      biggest = Math.max(biggest, up, down);
      counts.sort();
      const v = counts[counts.length - LARGE]; // the LARGE-th highest: that many cells made at least this many transitions
      if (v > largeMax) { largeMax = v; at = { x: wx * CELL * 4, y: (CH - wy - WIN_H) * CELL * 4, t: frames[f].t }; }
    }
  }
  // two opposing transitions are one flash
  return { large: largeMax / 2, cell: cellMax / 2, share: Math.round((biggest / (WIN_W * WIN_H)) * 100), at };
}

/** The most large flashes in one second: [method A, red by A, method B, red by B], each with where and when. */
function count(frames) {
  const A = measures(frames, 2), F = measures(frames, 1), half = A.filter((_, f) => f % 2 === 0);
  const worse = (p) => (p[1].large > p[0].large ? p[1] : p[0]);
  return {
    lum: analyse(half, 'lum', STEP, (dark) => dark < DARK), red: analyse(half, 'red', 20, () => true),
    B: worse([atOnce(A, 'lum', STEP, 2), atOnce(F, 'lum', STEP, 1)]), BR: worse([atOnce(A, 'raw', 20, 2), atOnce(F, 'raw', 20, 1)]),
  };
}

return { measures, atOnce, count };
}
