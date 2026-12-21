// Takes 1920x1080 screenshots of dist/index.html with headless Chromium (software WebGL: there is no GPU here).
// usage: node tools/shoot.mjs "<query>=<file name>" ...     e.g.  "scene=night&t=12=night"
//        node tools/shoot.mjs            (no arguments: the twenty-six pictures of the brief)
//        --out=<folder>   where the pictures go (default: screenshots/)
//        --numbers=<file> also write the structure numbers of every picture as JSON
//        --zoom=x,y,k     look at tile (x, y) k times closer (for checking models; not for the brief's pictures)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ALL = [
  'scene=day&t=12=day', 'scene=day&count=200&t=12=day-200', 'scene=night&t=12=night', 'scene=night&breach=1&t=12=night-breach',
  'scene=night&count=200&t=12=night-200', 'scene=peace&t=12=peace', 'scene=placeA&t=12=placeA', 'scene=placeB&t=12=placeB',
  'scene=chase&t=12=chase', 'scene=dark&t=12=dark', 'scene=dark&home=40&t=12=dark-home40', 'scene=dark&stall=1&t=12=dark-stall',
  'scene=dark&dir=45&t=12=dark-dir45', 'scene=lever&t=10.5=lever-before', 'scene=lever&t=12=lever-mid', 'scene=lever&t=14=lever-after',
  'scene=day&life=0&t=12=life0', 'scene=day&life=1&t=12=life1', 'scene=day&life=2&t=12=life2', 'scene=day&ground=crack&t=12=ground-crack',
  'scene=start&t=6=start', 'scene=start&attach=1&t=12=start-attach', 'scene=anchor&t=11.5=anchor-mid', 'scene=anchor&t=14.5=anchor-after',
  'scene=night&tilt=80&t=12=night-tilt80', 'scene=night&tilt=70&t=12=night-tilt70',
];
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const outDir = flag('out', resolve(root, 'screenshots'));
const numbersFile = flag('numbers', '');
const zoom = flag('zoom', '') ? flag('zoom', '').split(',').map(Number) : null;
const jobs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text().slice(0, 1500)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')));
const numbers = {};
for (const job of jobs.length ? jobs : ALL) {
  const cut = job.lastIndexOf('=');
  const query = job.slice(0, cut), name = job.slice(cut + 1);
  const t0 = Date.now();
  await page.goto(`${pathToFileURL(resolve(root, 'dist/index.html'))}?${query}`);
  await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready === true, null, { timeout: 600000 });
  if (zoom) {
    // look closer at one spot (for checking models): --zoom=x,y,scale in tiles
    await page.evaluate(([x, y, k]) => {
      const { view, sim } = window.__lookdev, L = sim.drawList(+(new URLSearchParams(location.search).get('tilt') || 80));
      L.camera.x = x; L.camera.y = y; L.camera.zoom = k;
      view.sync(L); view.render(); view.sync(L); view.render();
    }, zoom);
  }
  await page.locator('#c').screenshot({ path: resolve(outDir, `${name}.png`) });
  const info = await page.evaluate(() => window.__lookdev.info());
  numbers[name] = { query, ...info };
  console.log(`${name}.png  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${JSON.stringify(info)}`);
}
if (numbersFile) writeFileSync(numbersFile, JSON.stringify(numbers, null, 2) + '\n');
await browser.close();
