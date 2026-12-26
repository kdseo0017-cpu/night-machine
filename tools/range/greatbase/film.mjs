/**
 * Films the great base (tools/range/greatbase/README.md) in the game's own time, without sound: node tools/build.mjs greatbase, then
 *   node tools/range/greatbase/film.mjs <out.mp4> [--from=0] [--to=10] [--near=1 (its best corner)] [--mid=47,-1 --view=26] [--size=1920x1080] [--crowd=900] [--when=rockets:1.5,light:6]
 *     [--label="..."] [--stills=0.5 (a picture every so many seconds beside the film)] [--small=1 (a quarter as wide: quick, and the same count)] [--calm]
 * Sixty steps a second are drawn, for the weapons and the guard against flashes live in the picture; every second one goes into the film.
 * It prints the great flashes in the worst second, by the two methods of tools/flash-check.mjs: at most 3 are allowed.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FINE, meter } from '../../flashes.mjs';
import { rig } from '../../look-rig.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..'), args = process.argv.slice(2);
const flag = (name, or) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${or}`).slice(name.length + 3);
const out = resolve(args.find((a) => !a.startsWith('--')) ?? 'dist/greatbase.mp4'), small = flag('small', '') === '1';
const [fullW, fullH] = flag('size', '1920x1080').split('x').map(Number), part = small ? 4 : 1, [width, height] = [fullW / part, Math.floor(fullH / part / 2) * 2];
const from = +flag('from', 0), to = +flag('to', 10), stills = +flag('stills', 0), mid = flag('mid', '');
const at = { autocannon: 0.4, thermite: 1.2, rockets: 1.6, pulse: 3.4, rail: 4.8, light: 6, ...Object.fromEntries(flag('when', '').split(',').filter(Boolean).map((p) => p.split(':')).map(([k, v]) => [k, +v])) };

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height } });
let wrong = 0;
const fails = (text) => { console.log(text.slice(0, 500), ++wrong); };
page.on('pageerror', (e) => fails(e.stack ?? e.message));
page.on('console', (m) => m.type() === 'error' && fails(m.text()));
await page.addInitScript(rig);
await page.goto(`${pathToFileURL(join(root, 'dist', 'greatbase.html'))}`);
await page.evaluate((o) => range.set(o), { base: 'battleship', sky: 'night', at, crowd: +flag('crowd', 900), pixels: width * height, ...(mid ? { mid: mid.split(',').map(Number) } : {}) });
if (args.includes('--calm')) await page.evaluate(() => range.paint().options({ calmFlash: true, noShake: true, quality: 'high', joinSteps: false }));
await page.waitForFunction(() => { bench.step(0); return range.ready(); }, null, { timeout: 180000, polling: 200 });
await page.evaluate(([near, view]) => { bench.anew(); range.look(near, view); for (let i = 0; i < 140; i++) bench.blind(1 / 20); for (let i = 0; i < 3; i++) bench.step(0); }, [flag('near', '') === '1', +flag('view', 0)]);

const stamp = flag('label', ''), font = join(homedir(), '.fonts', 'Pretendard-SemiBold.otf');
const draw = stamp ? ['-vf', `drawtext=fontfile=${font}:text='${stamp.replace(/:/g, '\\:')}':x=16:y=h-38:fontsize=22:fontcolor=white@0.85:shadowcolor=black:shadowx=1:shadowy=1`] : [];
mkdirSync(dirname(out), { recursive: true });
const film = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', ...draw, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const cell = (FINE * 4) / part, even = (v) => Math.floor(v / cell / 2) * 2, [fw, fh] = [even(width), even(height)], frames = [], start = Date.now();
for (let i = 1; i <= to * 60; i++) {
  const seen = i > from * 60, kept = seen && i % 2 === 0;
  const got = await page.evaluate(([dry, seen, kept, fw, fh, cell]) => {
    bench.dry = dry && 'picture';
    bench.step(1 / 60);
    if (!seen) { bench.wait(); return null; }
    const gl = bench.gl(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, url = kept ? gl.canvas.toDataURL('image/jpeg', 0.96) : '';
    const px = new Uint8Array(w * h * 4), rgb = new Array(fw * fh * 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const lin = (globalThis.__lin ??= Float32Array.from({ length: 256 }, (_, k) => { const c = k / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }));
    for (let cy = 0; cy < fh; cy++) for (let cx = 0; cx < fw; cx++) {
      let r = 0, g = 0, b = 0;
      for (let y = 0; y < cell; y++) for (let x = 0, k = ((cy * cell + y) * w + cx * cell) * 4; x < cell; x++, k += 4) { r += lin[px[k]]; g += lin[px[k + 1]]; b += lin[px[k + 2]]; }
      const o = (cy * fw + cx) * 3, m = 1e5 / (cell * cell);
      rgb[o] = Math.round(r * m); rgb[o + 1] = Math.round(g * m); rgb[o + 2] = Math.round(b * m);
    }
    return { url, rgb, size: `${w}x${h}` };
  }, [i < from * 60 - 72, seen, kept, fw, fh, cell]);
  if (got) frames.push({ t: i / 60, rgb: got.rgb });
  if (kept) {
    const jpg = Buffer.from(got.url.slice(got.url.indexOf(',') + 1), 'base64');
    if (!film.stdin.write(jpg)) await once(film.stdin, 'drain');
    if (stills && i % Math.round(stills * 60) === 0) writeFileSync(`${out.replace(/\.mp4$/, '')}-${(i / 60).toFixed(2)}.jpg`, jpg);
  }
  if (i % 60 === 0) console.log(`${i / 60} s  ${got?.size ?? ''} [${((Date.now() - start) / 1000).toFixed(0)} s]`);
}
film.stdin.end();
await once(film, 'close');
await browser.close();
const n = meter(fw, fh).count(frames);
console.log(`${out}: great flashes in the worst second ${n.lum.large}/${n.B.large}, red ${n.red.large}/${n.BR.large}, at ${JSON.stringify(n.lum.at)} and ${JSON.stringify(n.B.at)}; ${wrong} errors`);
process.exitCode = wrong ? 1 : 0;
