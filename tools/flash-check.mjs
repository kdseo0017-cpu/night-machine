/**
 * Counts flashes on the pictures of the real game, the way WCAG 2.3.1 ("three flashes or below threshold") defines
 * them. The two ways of counting are those of look-dev round 7; a scene passes only when both stay within the limit.
 *
 * The game is filmed picture by picture (it does not matter how slow this computer draws) at 480x270, a quarter of a
 * page of 1920x1080, and every picture of the 3D canvas is read back. Its cells are 10x10 pixels, a window is 8x6 cells, and a
 * quarter of a window is a large area.
 *
 * METHOD A, 30 pictures a second: a cell flashes when its luminance rises and falls by 0.1 or more (the darker value
 * below 0.8). "large" = the number of flashes that at least 12 of the 48 cells of one window each made in one second.
 *
 * METHOD B, 60 pictures a second, cells of 10 and of 5 pixels: whenever any cells that make up a quarter of a window
 * change in the same direction within 0.1 s, that is one large change; a flash is one brightening and one darkening.
 *
 * Red flashes are counted apart in both: R / (R + G + B) >= 0.8, and (R - G - B) x 320 moves by more than 20.
 *
 * usage: node tools/build.mjs game && node tools/flash-check.mjs [monsters=60] [seconds=16] [--day] [--calm] [--from=0]
 *          the busy night raid of the speed measurement, with the mortar; --calm = flashes reduced; --day = at noon
 *        --slot=<file>   a saved game instead    --lever=<s>  pulls the lever after so many seconds
 *        --speed=3       the game at 3, 6 or 12 times its speed
 *        --look=pale     the colour scheme (src/ui/look/scheme.ts)
 *        --quality=light the quality of the picture (src/ui/painter.ts)
 *        --page=<file>   the built page (default dist/night-machine.html)
 *        --range=all12   the firing range instead (node tools/build.mjs range): turret, mortar, rifle, wave, flame or all, with
 *                        1, 4 or 12 of them; --before = the look from before
 *        --forms=rockets/box4  the range of the weapons on trial (node tools/build.mjs forms): weapon/form and 1 or 4 of them;
 *                        the first one fires after a second
 *        --rail=1        the range of the railgun (node tools/range/rail/build.mjs): 1 or 2 guns; one browser only; --gap=0.2 seconds between them
 *        --mate   --melee   with --forms=pulse/...: rockets strike into the held crowd; turrets, a mortar and a flamethrower fire too
 *        --apart=0.3   of several weapons on trial: seconds between two of them that fire
 *        --together=late  all weapons on trial on one base (node tools/build.mjs together): a scene of tools/range/together.ts
 *        --jobs=3        browsers side by side: the time is cut into parts that overlap by a second
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const [monsters = 60, seconds = 16] = args.filter((a) => !a.startsWith('--')).map(Number);
const CALM = args.includes('--calm');
const HOUR = args.includes('--day') ? 12 : 21;
const JOBS = args.some((a) => a.startsWith('--rail=')) ? 1 : +flag('jobs', 3); // the railgun fires only in pictures that are drawn
const FROM = +flag('from', 0);
const SPEED = +flag('speed', 1);
const LOOK = flag('look', 'pale');
const QUALITY = flag('quality', 'high');
const RANGE = /^([a-z]+?)(\d+)$/.exec(flag('range', ''));
const FORMS = /^(\w+)\/(\w+?)(\d)$/.exec(flag('forms', ''));
const RAIL = /^()([12])$/.exec(flag('rail', ''));
const TOGETHER = flag('together', '');
const PAGE = resolve(root, flag('page', TOGETHER ? 'dist/together.html' : RAIL ? 'dist/rail.html' : FORMS ? 'dist/forms.html' : RANGE ? 'dist/firing-range.html' : 'dist/night-machine.html'));
const FPS = 30, FPS_B = 60;
const W = 480, H = 270, CELL = 10, CW = W / CELL, CH = H / CELL; // 48 x 27 cells
const WIN_W = 8, WIN_H = 6, LARGE = 12; // window in cells, cells that make a transition large
const FINE = 5, FW = W / FINE, FH = H / FINE; // the small cells
const STEP = 0.1, DARK = 0.8, NEAR = 0.1; // luminance step, ceiling of the darker value, seconds that count as "at once"

/** In the page: n pictures, and the mean linear colour of every small cell of each. */
function sample([n, cell, from]) {
  const canvas = [...document.querySelectorAll('canvas')].find((c) => c.getContext('webgl2'));
  const gl = canvas.getContext('webgl2');
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const S = (window.__fc ||= { px: new Uint8Array(w * h * 4), lin: Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) });
  const cw = Math.floor(w / cell), ch = Math.floor(h / cell), out = [], k = 1e5 / (cell * cell);
  for (let f = 0; f < n; f++) {
    nightMachine.film(1 / 60);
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
    const c = nightMachine.painter();
    out.push({ t: from + (f + 1) / 60, rgb, info: [c.drawCalls, c.triangles, c.lights, c.shadowLights] });
  }
  return [w, h, out];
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
async function open(browser, slot) {
  const page = await browser.newPage({ viewport: { width: W * 4, height: H * 4 }, deviceScaleFactor: 1 / 4 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.addInitScript(([slot, options]) => { if (slot) localStorage.setItem('night-machine-save', slot); localStorage.setItem('night-machine-options', options); }, [slot, JSON.stringify({ muted: true, painter: 'look', quality: QUALITY, calmFlash: CALM })]);
  await page.goto(`${pathToFileURL(PAGE)}#${RANGE || FORMS || RAIL || TOGETHER ? 'film' : 'dev'}&look=${LOOK}`);
  if (RANGE) await page.evaluate((o) => { document.getElementById('panel').hidden = true; range.set(o); globalThis.nightMachine = { film: range.film, painter: range.painter }; }, { weapon: RANGE[1], count: +RANGE[2], day: HOUR === 12 ? 1 : 0, after: args.includes('--before') ? 0 : 1, speed: SPEED, calm: CALM });
  if (FORMS) await page.evaluate(async (o) => {
    document.getElementById('panel').hidden = true;
    range.set(o);
    while (!range.ready()) await new Promise((done) => setTimeout(done, 50));
    range.wind(1, o.apart);
    globalThis.nightMachine = { film: range.film, painter: range.painter };
  }, { apart: +flag('apart', 0), weapon: FORMS[1], form: FORMS[2], count: +FORMS[3], crowd: 200, sky: HOUR === 12 ? 'day' : 'night', quality: QUALITY, calm: CALM, mate: args.includes('--mate'), melee: args.includes('--melee') });
  if (TOGETHER) await page.evaluate(async (o) => {
    document.getElementById('panel').hidden = true;
    range.set(o);
    while (!range.ready()) { range.film(0); await new Promise((done) => setTimeout(done, 50)); }
    range.start();
    range.centre();
    globalThis.nightMachine = { film: range.film, painter: range.painter };
  }, { scene: TOGETHER, sky: HOUR === 12 ? 'day' : 'night', quality: QUALITY, calm: CALM });
  if (RAIL) await page.evaluate(async (o) => {
    document.getElementById('panel').hidden = true;
    range.set(o);
    while (!range.ready()) { range.film(0); await new Promise((done) => setTimeout(done, 50)); }
    range.start();
    range.look(23, 16.4, 4.4);
    range.wind(0.5);
    globalThis.nightMachine = { film: range.film, painter: range.painter };
  }, { count: +RAIL[2], gap: +flag('gap', 0.75), sky: HOUR === 12 ? 'day' : 'night', quality: QUALITY, calm: CALM });
  return page;
}

const t0 = Date.now();
const browsers = await Promise.all(Array.from({ length: JOBS }, launch));
let slot;
if (RANGE || FORMS || RAIL || TOGETHER) slot = null;
else if (flag('slot', '')) slot = readFileSync(resolve(flag('slot', '')), 'utf8');
else {
  const page = await open(browsers[0], null);
  slot = await page.evaluate(([n, hour]) => JSON.stringify(nightMachine.busyNight(n, hour)), [monsters, HOUR]);
  await page.close();
}
const lever = +flag('lever', -1);
const each = (seconds - 1) / JOBS;
const parts = await Promise.all(browsers.map(async (browser, k) => {
  const from = FROM + each * k, n = Math.round((each + 1) * FPS_B);
  const page = await open(browser, slot);
  // a loaded game waits for the player: let it go on
  if (!RANGE && !FORMS && !RAIL && !TOGETHER) await page.evaluate(() => { document.getElementById('goOn').click(); document.getElementById('pause').click(); nightMachine.film(0); });
  await page.waitForFunction(() => { nightMachine.film(0); return nightMachine.painter().bakedMB > 5; }, null, { timeout: 120000, polling: 300 });
  if (RANGE) await page.evaluate(() => range.set({})); // the bake may have come late: from the start
  // the way there goes by unseen; the last second of it is drawn, so that what still burns is there
  await page.evaluate(([from, lever]) => { for (let i = 0; i < Math.round(from * 30); i++) { if (lever >= 0 && Math.round(lever * 30) === i) nightMachine.send({ type: 'lever.set', down: true }); nightMachine.film(1 / 30, i < from * 30 - 30); } }, [from, lever]);
  const frames = [];
  while (frames.length < n) {
    const at = from + frames.length / FPS_B;
    if (lever >= at && lever < at + 0.25) await page.evaluate(() => nightMachine.send({ type: 'lever.set', down: true }));
    // The game drops to normal speed by itself at some moments: whoever wants it fast presses again.
    if (SPEED > 1 && !RANGE && !FORMS && !RAIL && !TOGETHER) await page.evaluate((x) => document.querySelector(`[data-speed="${x}"]`).click(), SPEED);
    const [w, h, more] = await page.evaluate(sample, [Math.min(15, n - frames.length), FINE, at]);
    if (w !== W || h !== H) throw new Error(`the canvas is ${w}x${h}, not ${W}x${H}`);
    frames.push(...more);
  }
  await browser.close();
  const A = measures(frames, 2), F = measures(frames, 1), half = A.filter((_, f) => f % 2 === 0);
  const lum = analyse(half, 'lum', STEP, (dark) => dark < DARK), red = analyse(half, 'red', 20, () => true);
  const worse = (p) => (p[1].large > p[0].large ? p[1] : p[0]);
  const B = worse([atOnce(A, 'lum', STEP, 2), atOnce(F, 'lum', STEP, 1)]), BR = worse([atOnce(A, 'raw', 20, 2), atOnce(F, 'raw', 20, 1)]);
  const most = [0, 1, 2, 3].map((i) => frames.reduce((a, f) => Math.max(a, f.info[i]), 0));
  console.log(`${from.toFixed(1)}-${(from + n / FPS_B).toFixed(1)} s\n   A  large ${lum.large}/s (single cell ${lum.cell}/s, biggest change ${lum.share}% of a window)  red ${red.large}/s (cell ${red.cell})  ${JSON.stringify(lum.at)}\n   B  large ${B.large}/s (one-sided ${B.most})  red ${BR.large}/s (one-sided ${BR.most})  ${JSON.stringify(B.at)} ${JSON.stringify(BR.at)}\n   most: ${most[0]} draw calls, ${most[1]} triangles, ${most[2]} lights, ${most[3]} with shadow  [${((Date.now() - t0) / 1000).toFixed(0)} s]`);
  return Math.max(lum.large, red.large, B.large, BR.large);
}));
const worst = Math.max(...parts);
console.log(`worst: ${worst} large flashes in a second (WCAG 2.3.1 allows 3)`);
process.exitCode = worst > 3 ? 1 : 0;
