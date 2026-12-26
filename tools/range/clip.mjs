/**
 * Clips of the scenes, side by side from two pages: `node tools/range/clip.mjs --scenes=c,d --against=<older page>`
 *   --page=dist/together.html  --sky=night  --quality=high  --size=838x870  --from=0  --to=<all of it>  --out=dist/clips
 * Every step is drawn, for the weapons and the guard against flashes live in the picture. Needs ffmpeg.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rig } from '../look-rig.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const pages = [flag('against', ''), flag('page', 'dist/together.html')].filter(Boolean).map((p) => resolve(root, p));
const [width, height] = flag('size', '838x870').split('x').map(Number);
const out = resolve(root, flag('out', 'dist/clips'));
mkdirSync(out, { recursive: true });
let bad = 0;

async function shoot(file, scene, folder) {
  mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.log('page error', e.message, ++bad));
  page.on('console', (m) => m.type() === 'error' && console.log('console error', m.text().slice(0, 300), ++bad));
  await page.addInitScript(rig);
  await page.goto(`${pathToFileURL(file)}#film`);
  const long = await page.evaluate((o) => {
    document.getElementById('panel').hidden = true;
    range.set(o);
    bench.anew();
    range.start();
    range.centre();
    return range.scenes[o.scene];
  }, { scene, sky: flag('sky', 'night'), quality: flag('quality', 'high'), crowd: 200 });
  await page.waitForFunction(() => { bench.step(0); return range.ready(); }, null, { timeout: 180000, polling: 100 });
  await page.evaluate(() => bench.anew());
  const from = +flag('from', 0) * 60, to = Math.min(long, +flag('to', long)) * 60;
  for (let i = 1, n = 0; i <= to; i++) {
    await page.evaluate((dry) => { bench.dry = dry && 'picture'; bench.step(1 / 60); bench.wait(); }, i < from - 72);
    if (i > from && i % 2 === 0) writeFileSync(join(folder, `${String(n++).padStart(4, '0')}.jpg`), await page.screenshot({ type: 'jpeg', quality: 93 }));
  }
  await browser.close();
}

const t0 = Date.now();
for (const scene of flag('scenes', 'c,d').split(',')) {
  const folders = pages.map((_, k) => join(out, `${scene}-${k}`));
  await Promise.all(pages.map((file, k) => shoot(file, scene, folders[k])));
  const input = folders.flatMap((f) => ['-framerate', '30', '-i', join(f, '%04d.jpg')]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...input, '-filter_complex', pages.length > 1 ? '[0]pad=iw+4:ih[l];[l][1]hstack,pad=ceil(iw/2)*2:ceil(ih/2)*2' : 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, `${scene}.mp4`)]);
  for (const f of folders) rmSync(f, { recursive: true });
  console.log(`${scene}.mp4, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
}
process.exitCode = bad ? 1 : 0;
