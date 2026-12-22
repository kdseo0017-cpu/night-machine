// Counts flashes the way WCAG 2.3.1 ("three flashes or below threshold") defines them, on the real pictures.
// Two ways of counting run on the same pictures, and a scene passes only when both stay within the limit.
//
// METHOD A (round 6): how often does each cell flash, and do enough cells of one window flash that often?
//   - The page is run frame by frame at a fixed rate (method A: 30 pictures per second of stage time), drawn at
//     480x270 (the same framing as 1920x1080, a quarter of the size), and every picture is read back.
//   - The picture is cut into CELLS of 10x10 pixels (40x40 pixels of the 1920x1080 picture). A cell's value is the
//     mean relative luminance of its pixels (sRGB -> linear, 0.2126 R + 0.7152 G + 0.0722 B; 0 = black, 1 = white).
//   - A TRANSITION of a cell is a rise or fall of 0.1 or more (10 % of full white) from its last turning point,
//     where the darker of the two values is below 0.8. A FLASH is a pair of opposing transitions.
//   - Size: WCAG lets small flashes pass: the flashing area must be more than 25 % of a 10-degree field of view. It
//     gives that FIELD as a block of 341x256 pixels on its reference screen (1024x768), so the limit is a quarter of
//     such a block. Here: a WINDOW of 8x6 cells (320x240 pixels of the 1920x1080 picture, a little smaller than
//     WCAG's block and applied to a larger picture, so stricter), slid over the whole picture. An area is LARGE
//     when 12 or more cells of one window (25 %) flash.
//   - Result per run: "large" = for every window and every second, the number of flashes that at least 12 of the
//     window's cells each made in that second; the largest of these is reported (WCAG's limit is 3). The cells need
//     not change in the same frames. "cell" = the most flashes of any single cell in one second (for information:
//     a small muzzle flame may flicker and still pass).
//   - Every picture's structure numbers are read too: the run's largest draw calls, triangles, lights ("most").
//   - Red flashes are counted the same way on the saturated-red measure of WCAG (R / (R + G + B) >= 0.8,
//     change of (R - G - B) x 320 > 20), on cell means.
//
// METHOD B (round 7): how often does a large area change at once?
//   - 60 pictures per second, with cells of 10x10 AND of 5x5 pixels (the worse of the two counts).
//   - A cell CHANGES when its luminance has moved by 0.1 or more from its last turning point and the darker of the two
//     values is below 0.8. For red: (R - G - B) x 320 has moved by more than 20 and the cell was saturated red
//     (R / (R + G + B) >= 0.8) at ANY moment of that swing, from one turning point to the next, not only at its ends.
//   - Whenever ANY cells that together make up a quarter of the window change in the same direction within 0.1 s, that
//     is one LARGE CHANGE. The cells need not touch each other. The changes that made it up are used and never counted
//     again; if another quarter follows, that is another large change.
//   - Brightening and darkening count alike, and a flash is one of each. Large changes in the same direction are NOT
//     joined into one, however close they follow each other: another quarter of the window is another change, so
//     lights that go off one after the other in different places of a window all count.
//   - Reported as "large": for every window and every second, the number of pairs (one brightening and one darkening
//     each, whatever their order). "one-sided" = the larger of the two numbers, for information: one brightening of a
//     whole window can be three or four large changes, quarter after quarter, before anything darkens again.
//
// usage: node tools/flashcheck.mjs                 every weapon and every event, flashes reduced off and on
//        node tools/flashcheck.mjs --round7        scene=blast: three camera distances, flashes reduced off and on
//        node tools/flashcheck.mjs "<query>=<from>-<to>" ...   only these (seconds of stage time)
//        node tools/flashcheck.mjs --selftest      method B on made-up pictures with known answers
//        --chunk=1.5    seconds of stage time one page draws in one go (long runs are cut up and drawn side by side)
//        --jobs=4       pages run side by side
//        --out=<file>   where the table goes as JSON (default: screenshots/flash.json)
//        --dump=<file>  also write every small cell of every picture there (32-bit numbers), to look into a bad result
//        --judge=<file> count method B again on such a file
//        --page=<file>  the built page to measure (default: dist/index.html)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const FPS = 30, FPS_B = 60, CHUNK = +flag('chunk', 1.5), JOBS = +flag('jobs', 4), OUT = flag('out', resolve(root, 'screenshots/flash.json'));
const PAGE = resolve(root, flag('page', 'dist/index.html'));
const W = 480, H = 270, CELL = 10, CW = W / CELL, CH = H / CELL; // 48 x 27 cells
const WIN_W = 8, WIN_H = 6, LARGE = 12; // window in cells, cells that make a transition large
const FINE = 5, FW = W / FINE, FH = H / FINE; // the small cells
const STEP = 0.1, DARK = 0.8, NEAR = 0.1; // luminance step, ceiling of the darker value, seconds that count as "at once"

const weapons = [
  ['weapon=mlrs', 0, 9], ['weapon=mlrs&ripple=0.1', 0, 8], ['weapon=mlrs&aim=focus', 0, 9], ['weapon=thermo', 1, 9], ['weapon=thermo&core=white', 1, 9],
  ['weapon=rail', 0, 6], ['weapon=rail&rail=2', 0, 6], ['weapon=beam', 0, 9], ['weapon=rotary', 0, 7], ['weapon=basic', 0, 6], ['weapon=mortar', 0, 7], ['weapon=all', 0, 10], ['weapon=all', 10, 20], ['weapon=thermo', 22, 27],
];
const events = [
  ['scene=range&weapon=all&event=grandA', 2, 13], ['scene=range&weapon=basic&event=grandA', 2, 13], ['scene=dark&event=grandA', 2, 13],
  ['scene=range&weapon=basic&event=grandB', 2, 11], ['scene=dark&event=grandB', 2, 11],
  ['scene=range&weapon=basic&event=horror', 1, 9], ['scene=range&weapon=basic&event=horror', 12, 22], ['scene=dark&event=horror', 10, 20],
];
const blast = [];
for (const safe of ['', '&safe=1']) for (const zoom of ['&zoom=0.6', '', '&zoom=1']) blast.push([`scene=blast${zoom}${safe}`, 0, 12.4]); // ten seconds, the seam, and the next blast
let runs = [];
const asked = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (asked.length) for (const a of asked) { const cut = a.lastIndexOf('='), [from, to] = a.slice(cut + 1).split('-').map(Number); runs.push({ query: a.slice(0, cut), from, to }); }
else if (process.argv.includes('--round7')) for (const [query, from, to] of blast) runs.push({ query, from, to });
else for (const safe of [0, 1]) {
  for (const [q, from, to] of weapons) runs.push({ query: `scene=range&${q}${safe ? '&safe=1' : ''}`, from, to });
  for (const [q, from, to] of events) runs.push({ query: `${q}${safe ? '&safe=1' : ''}`, from, to });
}

/** In the page: advance, draw, read the picture back, return the mean linear colour of every small cell of n pictures. */
function sample([n, steps, cell]) {
  const L = window.__lookdev, gl = L.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const S = (window.__fc ||= { px: new Uint8Array(w * h * 4), lin: Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) });
  const cw = Math.floor(w / cell), ch = Math.floor(h / cell), out = [], k = 1e5 / (cell * cell);
  for (let f = 0; f < n; f++) {
    const t = L.advance(steps);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, S.px);
    const rgb = new Array(cw * ch * 3);
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
      let r = 0, g = 0, b = 0;
      for (let y = 0; y < cell; y++) {
        let i = ((cy * cell + y) * w + cx * cell) * 4;
        for (let x = 0; x < cell; x++, i += 4) { r += S.lin[S.px[i]]; g += S.lin[S.px[i + 1]]; b += S.lin[S.px[i + 2]]; }
      }
      const o = (cy * cw + cx) * 3;
      rgb[o] = Math.round(r * k); rgb[o + 1] = Math.round(g * k); rgb[o + 2] = Math.round(b * k);
    }
    const I = L.info();
    out.push({ t, rgb, info: [I.drawCalls, I.triangles, I.activeLights, I.shadowLights, I.flashAsked] });
  }
  return out;
}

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

if (flag('judge', '')) { // count again on pictures written by --dump (one file)
  const { readFileSync } = await import('node:fs'), b = readFileSync(flag('judge', '')), a = new Float32Array(b.buffer, b.byteOffset, b.length / 4), size = FW * FH * 3, frames = [];
  for (let f = 0; f * size < a.length; f++) frames.push({ t: f / FPS_B, rgb: a.subarray(f * size, (f + 1) * size) });
  for (const [key, step] of [['lum', STEP], ['raw', 20]]) for (const times of [2, 1]) console.log(key, times * FINE, 'px', JSON.stringify(atOnce(measures(frames, times), key, step, times)));
  process.exit(0);
}
if (process.argv.includes('--selftest')) {
  // does the meter itself count right? made-up pictures of two seconds with a known answer
  const film = (level) => Array.from({ length: 121 }, (_, f) => { const rgb = new Array(FW * FH * 3); for (let c = 0; c < FW * FH; c++) { const v = level(f / FPS_B, c % FW, Math.floor(c / FW)); for (let k = 0; k < 3; k++) rgb[c * 3 + k] = 1e5 * (Array.isArray(v) ? v[k] : v); } return { t: f / FPS_B, rgb }; });
  const wave = (hz, lo, hi) => (t) => (Math.floor(t * hz * 2 + 1e-6) % 2 ? hi : lo), inside = (f, w, h) => (t, x, y) => (x >= 20 && x < 20 + w && y >= 20 && y < 20 + h ? f(t) : 0.05);
  const cases = [
    ['one flash, up at once, down slowly', film((t) => (t < 0.3 ? 0 : Math.max(0, 0.6 - 0.8 * (t - 0.3)))), 1, 0],
    ['one flash that spreads over the picture within half a second', film((t, x) => (t > 0.3 + x / FW / 2 && t < 1.2 ? 0.6 : 0)), 1, 0],
    ['four flashes a second', film(wave(4, 0.05, 0.4)), 4, 0], ['two flashes a second', film(wave(2, 0.05, 0.4)), 2, 0],
    ['four a second, a tenth of a window', film(inside(wave(4, 0.05, 0.4), 6, 3)), 0, 0], ['four a second, a third of a window', film(inside(wave(4, 0.05, 0.4), 8, 8)), 4, 0],
    ['four a second, too weak (0.08)', film(wave(4, 0.1, 0.18)), 0, 0], ['four a second, both sides above 0.8', film(wave(4, 0.82, 0.98)), 0, 0],
    ['four places of one window flash one after the other', film((t, x, y) => { const k = Math.floor(t / 0.24), q = (x >= 24 ? 1 : 0) + (y >= 18 ? 2 : 0); return x >= 16 && x < 32 && y >= 12 && y < 24 && q === k % 4 && t % 0.24 < 0.12 ? 0.5 : 0.05; }), 4, 0],
    ['one window lights up quarter by quarter and goes dark the same way', film((t, x, y) => { const q = (x >= 24 ? 1 : 0) + (y >= 18 ? 2 : 0); return x >= 16 && x < 32 && y >= 12 && y < 24 && t > 0.1 + 0.11 * q && t < 0.6 + 0.11 * q ? 0.5 : 0.05; }), 4, 0],
    ['four orange flashes a second that pass through red on the way up', film((t) => { const p = (t * 4) % 1; return p < 0.4 ? [0.05, 0.05, 0.05] : p < 0.5 ? [0.3, 0.02, 0.01] : [0.6, 0.3, 0.1]; }), 4, 4],
    ['four red flashes a second, as bright as the grey between', film((t) => (wave(4, 0, 1)(t) ? [0.36, 0.006, 0.006] : [0.08, 0.08, 0.08])), 0, 4],
  ];
  let wrong = 0;
  for (const [name, frames, want, wantRed] of cases) for (const times of [2, 1]) {
    const m = measures(frames, times), got = atOnce(m, 'lum', STEP, times).large, red = atOnce(m, 'raw', 20, times).large, ok = got === want && red === wantRed;
    if (!ok) wrong++;
    console.log(`${ok ? 'ok  ' : 'BAD '} ${name} (${times * FINE} px cells): ${got}/s, expected ${want}; red ${red}/s, expected ${wantRed}`);
  }
  process.exit(wrong ? 1 : 0);
}
const launch = () => chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const results = new Array(runs.length), t0 = Date.now();
// long runs are cut into pieces (a frozen picture equals the running one, so the pieces join without a seam)
const pieces = [];
runs.forEach((r, i) => { r.total = Math.round((r.to - r.from) * FPS_B); r.parts = []; for (let f = 0; f < r.total; f += Math.round(CHUNK * FPS_B)) { const p = { r, i, k: r.parts.length, at: f, n: Math.min(Math.round(CHUNK * FPS_B), r.total - f) }; r.parts.push(null); pieces.push(p); } });
function judge(r, i) {
  if (flag('dump', '')) writeFileSync(`${flag('dump', '')}-${i}.f32`, Buffer.from(new Float32Array(r.parts.flat().flatMap((f) => f.rgb)).buffer));
  const frames = r.parts.flat(), A = measures(frames, 2), F = measures(frames, 1), half = A.filter((_, f) => f % 2 === 0);
  const lum = analyse(half, 'lum', STEP, (dark) => dark < DARK), red = analyse(half, 'red', 20, () => true);
  const b = [atOnce(A, 'lum', STEP, 2), atOnce(F, 'lum', STEP, 1)], br = [atOnce(A, 'raw', 20, 2), atOnce(F, 'raw', 20, 1)], worse = (p) => (p[1].large > p[0].large ? p[1] : p[0]), B = worse(b), BR = worse(br);
  // the busiest picture of the run (most triangles), and the most each number reached
  const busy = frames.reduce((a, f) => (f.info[1] > a.info[1] ? f : a)), most = [0, 1, 2, 3, 4].map((k) => frames.reduce((a, f) => Math.max(a, f.info[k]), 0));
  const busiest = { t: Math.round(busy.t * 100) / 100, drawCalls: busy.info[0], triangles: busy.info[1], max: { drawCalls: most[0], triangles: most[1], activeLights: most[2], shadowLights: most[3], lightsAsked: most[4] } };
  results[i] = { query: r.query, from: r.from, to: r.to, A: { large: lum.large, cell: lum.cell, share: lum.share, where: lum.at, red: red.large, redCell: red.cell }, B: { large: B.large, oneSided: B.most, where: B.at, red: BR.large, redOneSided: BR.most, redWhere: BR.at, cells10: b[0].large, cells5: b[1].large }, busiest };
  console.log(`${r.query}  ${r.from}-${r.to}s\n   A  large ${lum.large}/s (cell ${lum.cell}/s, biggest change ${lum.share}% of a window)  red ${red.large}/s (cell ${red.cell})  ${JSON.stringify(lum.at)}\n   B  large ${B.large}/s (one-sided ${B.most}; 10 px ${b[0].large}, 5 px ${b[1].large})  red ${BR.large}/s (one-sided ${BR.most})  ${JSON.stringify(B.at)} ${JSON.stringify(BR.at)}\n   most: ${most[0]} calls, ${most[1]} triangles, ${most[2]} lights on, ${most[3]} with shadow, ${most[4]} asked for the array  [${((Date.now() - t0) / 1000).toFixed(0)}s]`);
  r.parts = null;
}
let next = 0;
async function worker() {
  const browser = await launch(); // one browser each: the pages of one browser share a single drawing process
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  while (next < pieces.length) {
    const p = pieces[next++], r = p.r;
    await page.goto(`${pathToFileURL(PAGE)}?${r.query}&t=${(r.from + p.at / FPS_B).toFixed(4)}`, { timeout: 600000 });
    await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready === true, null, { timeout: 600000 });
    await page.evaluate(() => { window.__fc = null; });
    const frames = [];
    while (frames.length < p.n) { const m = frames.length ? Math.min(15, p.n - frames.length) : 1; frames.push(...(await page.evaluate(sample, [m, frames.length ? 1 : 0, FINE]))); } // the first picture is the frozen one itself
    r.parts[p.k] = frames;
    if (r.parts.every(Boolean)) judge(r, p.i);
  }
  await browser.close();
}
await Promise.all(Array.from({ length: Math.min(JOBS, pieces.length) }, worker));
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ method: { picture: [W, H], window: [WIN_W * CELL * 4, WIN_H * CELL * 4], step: STEP, darkBelow: DARK, A: { fps: FPS, cell: CELL * 4, share: LARGE / (WIN_W * WIN_H) }, B: { fps: FPS_B, cells: [CELL * 4, FINE * 4], share: 0.25, within: NEAR } }, results }, null, 2) + '\n');
const worst = results.reduce((a, r) => Math.max(a, r.A.large, r.A.red, r.B.large, r.B.red), 0);
console.log(`worst: ${worst} large flashes in a second (WCAG 2.3.1 allows 3)`);
process.exitCode = worst > 3 ? 1 : 0;
