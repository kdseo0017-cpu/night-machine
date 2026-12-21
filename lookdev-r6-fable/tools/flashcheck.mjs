// Counts flashes the way WCAG 2.3.1 ("three flashes or below threshold") defines them, on the real pictures.
//
// How it measures
//   - The page is run frame by frame at a fixed rate (default 30 pictures per second of stage time), drawn at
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
// usage: node tools/flashcheck.mjs                 every weapon and every event, flashes reduced off and on
//        node tools/flashcheck.mjs "<query>=<from>-<to>" ...   only these (seconds of stage time)
//        --fps=60       sample every stage step instead of every other one
//        --jobs=4       pages run side by side
//        --out=<file>   where the table goes as JSON (default: screenshots/flash.json)
//        --page=<file>  the built page to measure (default: dist/index.html)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const FPS = +flag('fps', 30), JOBS = +flag('jobs', 4), OUT = flag('out', resolve(root, 'screenshots/flash.json'));
const PAGE = resolve(root, flag('page', 'dist/index.html'));
const W = 480, H = 270, CELL = 10, CW = W / CELL, CH = H / CELL; // 48 x 27 cells
const WIN_W = 8, WIN_H = 6, LARGE = 12; // window in cells, cells that make a transition large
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
let runs = [];
const asked = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (asked.length) for (const a of asked) { const cut = a.lastIndexOf('='), [from, to] = a.slice(cut + 1).split('-').map(Number); runs.push({ query: a.slice(0, cut), from, to }); }
else for (const safe of [0, 1]) {
  for (const [q, from, to] of weapons) runs.push({ query: `scene=range&${q}${safe ? '&safe=1' : ''}`, from, to });
  for (const [q, from, to] of events) runs.push({ query: `${q}${safe ? '&safe=1' : ''}`, from, to });
}

/** In the page: advance, draw, read the picture back, return the cell means (luminance, red measure) of n pictures. */
function sample([n, steps, cell]) {
  const L = window.__lookdev, gl = L.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const S = (window.__fc ||= { px: new Uint8Array(w * h * 4), lin: Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) });
  const cw = Math.floor(w / cell), ch = Math.floor(h / cell), out = [];
  for (let f = 0; f < n; f++) {
    const t = L.advance(steps);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, S.px);
    const lum = new Array(cw * ch), red = new Array(cw * ch);
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
      let r = 0, g = 0, b = 0;
      for (let y = 0; y < cell; y++) {
        let i = ((cy * cell + y) * w + cx * cell) * 4;
        for (let x = 0; x < cell; x++, i += 4) { r += S.lin[S.px[i]]; g += S.lin[S.px[i + 1]]; b += S.lin[S.px[i + 2]]; }
      }
      const k = 1 / (cell * cell);
      r *= k; g *= k; b *= k;
      lum[cy * cw + cx] = Math.round((0.2126 * r + 0.7152 * g + 0.0722 * b) * 1e4) / 1e4;
      red[cy * cw + cx] = r / (r + g + b + 1e-6) >= 0.8 ? Math.round(Math.max(0, r - g - b) * 320 * 10) / 10 : 0;
    }
    const I = L.info();
    out.push({ t, lum, red, info: [I.drawCalls, I.triangles, I.activeLights, I.shadowLights, I.flashAsked] });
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

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const results = new Array(runs.length);
let next = 0;
async function worker() {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  for (;;) {
    const i = next++;
    if (i >= runs.length) break;
    const r = runs[i], t0 = Date.now();
    await page.goto(`${pathToFileURL(PAGE)}?${r.query}&t=${r.from}`, { timeout: 600000 });
    await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready === true, null, { timeout: 600000 });
    const frames = [], total = Math.round((r.to - r.from) * FPS);
    while (frames.length < total) frames.push(...(await page.evaluate(sample, [Math.min(15, total - frames.length), Math.round(60 / FPS), CELL])));
    const lum = analyse(frames, 'lum', STEP, (dark) => dark < DARK), red = analyse(frames, 'red', 20, () => true);
    // the busiest picture of the run (most triangles), and the most each number reached
    const busy = frames.reduce((a, f) => (f.info[1] > a.info[1] ? f : a)), most = [0, 1, 2, 3, 4].map((k) => frames.reduce((a, f) => Math.max(a, f.info[k]), 0));
    const busiest = { t: Math.round(busy.t * 100) / 100, drawCalls: busy.info[0], triangles: busy.info[1], max: { drawCalls: most[0], triangles: most[1], activeLights: most[2], shadowLights: most[3], lightsAsked: most[4] } };
    results[i] = { query: r.query, from: r.from, to: r.to, large: lum.large, cell: lum.cell, share: lum.share, where: lum.at, redLarge: red.large, redCell: red.cell, busiest };
    console.log(`${r.query}  ${r.from}-${r.to}s  large ${lum.large}/s  cell ${lum.cell}/s  biggest change ${lum.share}% of a window  red ${red.large}/s (cell ${red.cell})  most: ${most[0]} calls, ${most[1]} triangles, ${most[2]} lights on, ${most[3]} with shadow, ${most[4]} asked for the array  [${((Date.now() - t0) / 1000).toFixed(0)}s]`);
  }
  await page.close();
}
await Promise.all(Array.from({ length: Math.min(JOBS, runs.length) }, worker));
await browser.close();
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ method: { fps: FPS, picture: [W, H], cell: CELL * 4, window: [WIN_W * CELL * 4, WIN_H * CELL * 4], largeShare: LARGE / (WIN_W * WIN_H), step: STEP, darkBelow: DARK }, results }, null, 2) + '\n');
const worst = results.reduce((a, r) => Math.max(a, r.large, r.redLarge), 0);
console.log(`worst: ${worst} large flashes in a second (WCAG 2.3.1 allows 3)`);
process.exitCode = worst > 3 ? 1 : 0;
