// Counts what an eye has to bear when the weapons fire together: the five scenes (tools/range/five.ts), picture by picture.
//
//   node tools/build.mjs together && node tools/range/count.mjs [--scenes=a,b,c,d,e] [--sky=night,day] [--quality=high,low,light]
//        [--size=1680x1050,838x870] [--calm] [--eyes=1] [--page=dist/together.html] [--out=dist/count.json] [--jobs=3] [--seconds=..]
//        [--rate=60]  pictures a second: 60, 30, 20, 15, 12, 10; the guard sees no more than these
//        [--view=17]  tiles from top to bottom instead of the scene's own    [--pan=4]  the camera goes to and fro, tiles a second
//        [--layers=4]  moments of the flame turrets' stream that lie over each other (with --scenes=near)
//        [--open]    without the guard against flashes (src/ui/look/gl/guard.ts)
//        [--without=turrets,mortars,flames,autocannon,...]  leaves these out, to find who does it
//
//   flashes   great flashes in the worst second, by both methods of tools/flash-check.mjs; at most 3 are allowed
//   bright    mean luminance of the picture, 0-1 in linear light: the middle picture and the brightest
//   white     share of the picture in which all three colours are at 90 % or more: the middle picture and the worst
//   eyes      share of the monsters in view whose red eyes can still be seen, every `--eyes` seconds: all of them and the worst moment
//
// Each scene is played once with a held clock and chance, and every picture is drawn, a quarter as wide and high as the window; the
// eyes are looked for in pictures of full size. None of this depends on how fast the computer is, and there is no graphics card where
// this runs: a card may round differently by a hair. Script time, draw calls and memory: tools/range/cost-together.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FINE, FPS_B, meter } from '../flashes.mjs';
import { rig } from '../look-rig.mjs';
import { eyes, light, spread, under } from './measure.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const flag = (name, or) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${or}`).slice(name.length + 3);
const list = (name, or) => flag(name, or).split(',');
const PAGE = resolve(root, flag('page', 'dist/together.html'));
const OUT = resolve(root, flag('out', 'dist/count.json'));
const CALM = process.argv.includes('--calm');
const SLOW = Math.round(60 / +flag('rate', 60)); // steps of a sixtieth to a picture
const EYES = Math.round(+flag('eyes', 1) * FPS_B);
const skies = list('sky', 'night,day');
const wrong = new Set();

/** In the page: `n` steps from `from` on, and of every picture under every sky its cells and its light; the eyes now and then. */
function play([from, n, skies, fw, fh, fine, every, slow, pan]) {
  const gl = bench.gl();
  const S = (globalThis.__count ??= { px: null, lin: Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) });
  const read = () => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { px, w, h };
  };
  // While the camera goes to and fro the cells lie still on the ground: an eye goes along, and what slides by is no flash.
  const { camera } = range.show();
  S.x0 ??= camera.x;
  const cells = ({ px, w }) => {
    const left = pan ? Math.max(0, Math.round((Math.abs(pan) * 1.5 - (camera.x - S.x0)) * camera.scale)) : 0;
    const rgb = new Array(fw * fh * 3), k = 1e5 / (fine * fine);
    for (let cy = 0; cy < fh; cy++) for (let cx = 0; cx < fw; cx++) {
      let r = 0, g = 0, b = 0;
      for (let y = 0; y < fine; y++) for (let x = 0, i = ((cy * fine + y) * w + left + cx * fine) * 4; x < fine; x++, i += 4) { r += S.lin[px[i]]; g += S.lin[px[i + 1]]; b += S.lin[px[i + 2]]; }
      const o = (cy * fw + cx) * 3;
      rgb[o] = Math.round(r * k); rgb[o + 1] = Math.round(g * k); rgb[o + 2] = Math.round(b * k);
    }
    return rgb;
  };
  const look = () => {
    const w = range.paint().world, own = w.draw;
    ratio = 1;
    bench.step(0);
    const on = read();
    // A lesser quality draws fewer pixels than the window has.
    const { camera } = range.show(), k = on.w / camera.width, spots = [...range.show().monsters.values()].map((m) => ({ x: camera.screenX(m.x) * k, y: camera.screenY(m.y) * k }));
    const reach = camera.scale * k * 0.5;
    w.draw = function (...a) { return own.call(this, ...a.slice(0, 5), { ...a[5], eyes: 0 }); };
    bench.step(0);
    const off = read();
    delete w.draw;
    ratio = 0.25;
    bench.step(0);
    return measure.eyes(on.px, off.px, on.w, on.h, spots, reach);
  };
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = (from + i) / 60;
    let one = { t };
    // `--rate`: a computer that draws fewer pictures shows each of them for longer.
    if (slow > 1 && (from + i) % slow !== 1) {
      out.push({ ...S.shown, t });
      continue;
    }
    measure.under(skies[0]);
    // To and fro, a second and a half each way; by whole dots of the small picture, or fine sparks would twinkle in it that do not on a screen.
    if (pan) {
      const at = ((from + i) % 180) / 60;
      camera.x = S.x0 + Math.round(pan * Math.min(at, 3 - at) * camera.scale) / camera.scale;
    }
    bench.step(slow / 60);
    for (const sky of skies) bench.aside(() => {
      measure.under(sky);
      if (sky !== skies[0]) bench.step(0);
      const got = read();
      one[sky] = { rgb: cells(got), ...measure.light(got.px) };
      if (every > 0 && (from + i) % every === 0) one[sky].eyes = look();
    });
    S.shown = one;
    out.push(one);
  }
  return out;
}

async function count(browser, scene, quality, size) {
  const [width, height] = size.split('x').map(Number);
  const page = await browser.newPage({ viewport: { width, height } });
  const name = [scene, quality, size].join(' ');
  page.on('pageerror', (e) => wrong.add(`${name}: ${e.message}`));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall|GL Driver Message/.test(m.text()) && wrong.add(`${name}: ${m.text().slice(0, 300)}`));
  await page.addInitScript(rig);
  await page.addInitScript(`globalThis.measure = { light: ${light}, eyes: ${eyes}, under: ${under} }; globalThis.ratio = 0.25; Object.defineProperty(globalThis, 'devicePixelRatio', { get: () => ratio });`);
  await page.goto(`${pathToFileURL(PAGE)}#film`);
  const long = await page.evaluate((o) => {
    document.getElementById('panel').hidden = true;
    const five = range.five[o.scene];
    for (const id of o.without) {
      if (five?.weapons[id]) delete five.weapons[id];
      if (five?.guns?.[id]) five.guns[id] = [];
    }
    if (o.layers) range.layers(o.layers);
    range.set(o);
    bench.anew();
    range.start();
    range.centre();
    if (o.view) range.show().camera.view = o.view;
    return range.scenes[o.scene];
  }, { scene, sky: skies[0], quality, crowd: 200, calm: CALM, without: list('without', ''), layers: +flag('layers', 0), view: +flag('view', 0) });
  await page.waitForFunction(() => { bench.step(0); return range.ready(); }, null, { timeout: 180000, polling: 100 });
  // The guard forgets every picture, so it lets everything through.
  if (process.argv.includes('--open')) await page.evaluate(() => Object.defineProperty(range.paint().post.guard, 'fresh', { get: () => true, set: () => {} }));
  const [w, h] = await page.evaluate(() => { bench.anew(); const gl = bench.gl(); return [gl.drawingBufferWidth, gl.drawingBufferHeight]; });
  if (Math.abs(w - width / 4) > 1) throw new Error(`the picture is ${w}x${h}`);
  const even = (v) => Math.floor(v / FINE / 2) * 2;
  const aside = await page.evaluate((pan) => Math.ceil(Math.abs(pan) * 1.5 * range.show().camera.scale), +flag('pan', 0));
  const [fw, fh] = [even(w - aside - (aside > 0 ? 1 : 0)), even(h)];
  const n = Math.round(+flag('seconds', long) * FPS_B), frames = [];
  while (frames.length < n) frames.push(...await page.evaluate(play, [frames.length, Math.min(12, n - frames.length), skies, fw, fh, FINE, EYES, SLOW, +flag('pan', 0)]));
  await page.close();
  return skies.map((sky) => {
    const of = frames.map((f) => ({ t: f.t, ...f[sky] }));
    const flash = meter(fw, fh).count(of);
    const top = (key) => { const v = spread(of.map((f) => f[key])); return { ...v, at: of.find((f) => f[key] === v.worst).t }; };
    const seen = of.filter((f) => f.eyes?.there).map((f) => ({ t: f.t, ...f.eyes }));
    const sum = (key) => seen.reduce((a, f) => a + f[key], 0);
    const least = seen.reduce((a, f) => (a && a.seen / a.there <= f.seen / f.there ? a : f), null);
    return {
      scene, sky, quality, size, calm: CALM,
      flashes: { a: flash.lum.large, b: flash.B.large, redA: flash.red.large, redB: flash.BR.large, worst: Math.max(flash.lum.large, flash.B.large, flash.red.large, flash.BR.large), at: flash.lum.at, atB: flash.B.at },
      bright: top('bright'), white: top('white'),
      eyes: { all: sum('seen') / Math.max(1, sum('there')), least: least ? least.seen / least.there : 1, at: least?.t ?? 0 },
    };
  });
}

const from = Date.now();
for (const q of list('quality', 'high,low,light')) if (!['high', 'low', 'light'].includes(q)) throw new Error(`no quality ${q}: high, low (the medium one) or light`);
const jobs = list('quality', 'high,low,light').flatMap((q) => list('size', '1680x1050,838x870').flatMap((size) => list('scenes', 'a,b,c,d,e').map((scene) => [scene, q, size])));
const rows = [];
const pc = (v) => `${(v * 100).toFixed(1)}%`.padStart(6);
console.log('no graphics card here\nscene sky quality window          great flashes a second A/B (red) | bright middle, most (at) | white middle, most (at) | eyes seen: all, least (at)');
await Promise.all(Array.from({ length: Math.min(jobs.length, +flag('jobs', 3)) }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    // A browser of its own: the page of the one before may hold a gigabyte.
    const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    for (const r of await count(browser, ...job)) {
      rows.push(r);
      console.log(`${r.scene} ${r.sky.padEnd(5)} ${r.quality.padEnd(5)} ${r.size.padEnd(9)} ${r.calm ? 'reduced' : '       '}  ${r.flashes.a}/${r.flashes.b} (${Math.max(r.flashes.redA, r.flashes.redB)}) | ${r.bright.middle.toFixed(3)} ${r.bright.worst.toFixed(3)} (${r.bright.at.toFixed(1)}) | ${pc(r.white.middle)} ${pc(r.white.worst)} (${r.white.at.toFixed(1)}) | ${pc(r.eyes.all)} ${pc(r.eyes.least)} (${r.eyes.at.toFixed(0)})`);
      mkdirSync(dirname(OUT), { recursive: true });
      writeFileSync(OUT, JSON.stringify(rows, null, 1));
    }
    await browser.close();
  }
}));
console.log(`${((Date.now() - from) / 60000).toFixed(1)} min`);
for (const w of wrong) console.log(`WRONG ${w}`);
process.exitCode = wrong.size > 0 || rows.some((r) => r.flashes.worst > 3) ? 1 : 0;
