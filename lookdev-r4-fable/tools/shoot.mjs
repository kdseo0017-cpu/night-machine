// Takes 1920x1080 screenshots of dist/index.html with headless Chromium (software WebGL: there is no GPU here).
// usage: node tools/shoot.mjs "<query>=<file name>" ...     e.g.  "scene=night&t=12=night"
//        node tools/shoot.mjs            (no arguments: the ten pictures of the brief, all at t=12)
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ALL = [
  'scene=day&t=12=day', 'scene=night&t=12=night', 'scene=night&breach=1&t=12=night-breach', 'scene=dark&t=12=dark',
  'scene=night&count=200&t=12=night-200', 'scene=small&t=12=small', 'scene=placeA&t=12=placeA', 'scene=placeB&t=12=placeB',
  'scene=night&tilt=75&t=12=night-tilt75', 'scene=chase&t=12=chase',
];
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const outDir = flag('out', resolve(root, 'screenshots'));
const jobs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text().slice(0, 600)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')));
for (const job of jobs.length ? jobs : ALL) {
  const cut = job.lastIndexOf('=');
  const query = job.slice(0, cut), name = job.slice(cut + 1);
  const t0 = Date.now();
  await page.goto(`${pathToFileURL(resolve(root, 'dist/index.html'))}?${query}`);
  await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready === true, null, { timeout: 600000 });
  await page.locator('#c').screenshot({ path: resolve(outDir, `${name}.png`) });
  const info = await page.evaluate(() => JSON.stringify(window.__lookdev.info()));
  console.log(`${name}.png  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${info}`);
}
await browser.close();
