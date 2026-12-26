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
 *        --view=11,-1,9 the game from so near: tiles from top to bottom, and the middle, counted from the base
 *        --size=838x870  the window (default 1920x1080)
 *        --page=<file>   the built page (default dist/night-machine.html)
 *        --range=all12   the firing range instead (node tools/build.mjs range): turret, mortar, rifle, wave, flame or all, with
 *                        1, 4 or 12 of them; --before = the look from before
 *        --forms=rockets/box4  the range of the weapons on trial (node tools/build.mjs forms): weapon/form and 1 or 4 of them;
 *                        the first one fires after a second
 *        --rail=1        the range of the railgun (node tools/range/rail/build.mjs): 1 or 2 guns; one browser only; --gap=0.2 seconds between them
 *        --apart=0.3   of several weapons on trial: seconds between two of them that fire
 *        --together=late  all weapons on trial on one base (node tools/build.mjs together): a scene of tools/range/together.ts;
 *                        tools/range/count.mjs counts more than flashes there
 *        --jobs=3        browsers side by side: the time is cut into parts that overlap by a second
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FINE, FPS_B, STEP, meter } from './flashes.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const [monsters = 60, seconds = 16] = args.filter((a) => !a.startsWith('--')).map(Number);
const CALM = args.includes('--calm');
const HOUR = args.includes('--day') ? 12 : 21;
const LIVE = args.some((a) => /^--(rail|forms|together)=/.test(a)); // weapons on trial live only in pictures that are drawn: nothing may go by unseen
const JOBS = LIVE ? 1 : +flag('jobs', 3);
const FROM = +flag('from', 0);
const SPEED = +flag('speed', 1);
const LOOK = flag('look', 'pale');
const QUALITY = flag('quality', 'high');
const RANGE = /^([a-z]+?)(\d+)$/.exec(flag('range', ''));
const FORMS = /^(\w+)\/(\w+?)(\d)$/.exec(flag('forms', ''));
const RAIL = /^()([12])$/.exec(flag('rail', ''));
const TOGETHER = flag('together', '');
const PAGE = resolve(root, flag('page', TOGETHER ? 'dist/together.html' : RAIL ? 'dist/rail.html' : FORMS ? 'dist/forms.html' : RANGE ? 'dist/firing-range.html' : 'dist/night-machine.html'));
// The page, and its picture at a quarter; whole cells of 10 pixels of it count.
const VIEW = flag('view', '') && flag('view', '').split(',').map(Number);
const [PW, PH] = flag('size', '1920x1080').split('x').map(Number);
const W = PW / 4, H = PH / 4, FW = 2 * Math.floor(W / (2 * FINE)), FH = 2 * Math.floor(H / (2 * FINE));
const { measures, atOnce, count } = meter(FW, FH);

/** In the page: n pictures, and the mean linear colour of every small cell of each. */
function sample([n, cell, from, cw, ch]) {
  const canvas = [...document.querySelectorAll('canvas')].find((c) => c.getContext('webgl2'));
  const gl = canvas.getContext('webgl2');
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const S = (window.__fc ||= { px: new Uint8Array(w * h * 4), lin: Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) });
  const out = [], k = 1e5 / (cell * cell);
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
  const page = await browser.newPage({ viewport: { width: PW, height: PH }, deviceScaleFactor: 1 / 4 });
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
  }, { apart: +flag('apart', 0), weapon: FORMS[1], form: FORMS[2], count: +FORMS[3], crowd: 200, sky: HOUR === 12 ? 'day' : 'night', quality: QUALITY, calm: CALM });
  if (TOGETHER) await page.evaluate(async (o) => {
    document.getElementById('panel').hidden = true;
    range.set(o);
    range.start(); // it takes the sheets anew
    range.centre();
    while (!range.ready()) { range.film(0); await new Promise((done) => setTimeout(done, 50)); }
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
  if (VIEW) await page.evaluate((v) => nightMachine.look(...v), VIEW);
  await page.waitForFunction(() => { nightMachine.film(0); return nightMachine.painter().bakedMB > 5; }, null, { timeout: 120000, polling: 300 });
  if (RANGE) await page.evaluate(() => range.set({})); // the bake may have come late: from the start
  // the way there goes by unseen; the last second of it is drawn, so that what still burns is there
  await page.evaluate(([from, lever, live]) => { for (let i = 0; i < Math.round(from * 30); i++) { if (lever >= 0 && Math.round(lever * 30) === i) nightMachine.send({ type: 'lever.set', down: true }); nightMachine.film(1 / 30, !live && i < from * 30 - 30); } }, [from, lever, LIVE]);
  const frames = [];
  while (frames.length < n) {
    const at = from + frames.length / FPS_B;
    if (lever >= at && lever < at + 0.25) await page.evaluate(() => nightMachine.send({ type: 'lever.set', down: true }));
    // The game drops to normal speed by itself at some moments: whoever wants it fast presses again.
    if (SPEED > 1 && !RANGE && !FORMS && !RAIL && !TOGETHER) await page.evaluate((x) => document.querySelector(`[data-speed="${x}"]`).click(), SPEED);
    const [w, h, more] = await page.evaluate(sample, [Math.min(15, n - frames.length), FINE, at, FW, FH]);
    if (Math.abs(w - W) >= 1 || Math.abs(h - H) >= 1) throw new Error(`the canvas is ${w}x${h}, not ${W}x${H}`);
    frames.push(...more);
  }
  await browser.close();
  const { lum, red, B, BR } = count(frames);
  const most = [0, 1, 2, 3].map((i) => frames.reduce((a, f) => Math.max(a, f.info[i]), 0));
  console.log(`${from.toFixed(1)}-${(from + n / FPS_B).toFixed(1)} s\n   A  large ${lum.large}/s (single cell ${lum.cell}/s, biggest change ${lum.share}% of a window)  red ${red.large}/s (cell ${red.cell})  ${JSON.stringify(lum.at)}\n   B  large ${B.large}/s (one-sided ${B.most})  red ${BR.large}/s (one-sided ${BR.most})  ${JSON.stringify(B.at)} ${JSON.stringify(BR.at)}\n   most: ${most[0]} draw calls, ${most[1]} triangles, ${most[2]} lights, ${most[3]} with shadow  [${((Date.now() - t0) / 1000).toFixed(0)} s]`);
  return Math.max(lum.large, red.large, B.large, BR.large);
}));
const worst = Math.max(...parts);
console.log(`worst: ${worst} large flashes in a second (WCAG 2.3.1 allows 3)`);
process.exitCode = worst > 3 ? 1 : 0;
