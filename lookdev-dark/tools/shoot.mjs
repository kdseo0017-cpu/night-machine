// Takes 1920x1080 screenshots of dist/index.html with headless Chromium (software WebGL: there is no GPU here).
// usage: node tools/shoot.mjs "<query>=<file name>" ...     e.g.  "scene=come&t=6=front"
//        node tools/shoot.mjs            (no arguments: the pictures the comparison sheets need)
//        --out=<folder>   where the pictures go (default: screenshots/)
//        --part=1/4       only every fourth picture of the list, starting with the first (to run parts side by side)
//        --numbers=<file> also write the structure numbers of every picture as JSON
//        --page=<file>    the built page to photograph (default: dist/index.html)
//        --size=1920x1080 the size of the picture
//        --zoom=x,y,k     look at tile (x, y) k times closer (for checking models; not for the brief's pictures)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const T = { come: [0.8, 3, 4.6, 6, 7.2, 8.4, 10, 12.5], run: [4, 9, 30], lost: [6, 11, 15.5, 18.6, 20, 21.2, 22.4, 25], host: [15, 16.6, 18, 19.4, 20.6, 22], saved: [2, 6, 7, 7.8, 9, 12], dawn: [1, 4, 5.6, 7.5, 10, 13] };
const ALL = Object.entries(T).flatMap(([k, v]) => v.map((t) => `scene=${k}&t=${t}=${k}-${String(t).padStart(4, '0')}`));
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const outDir = flag('out', resolve(root, 'screenshots'));
const numbersFile = flag('numbers', '');
const PAGE = resolve(root, flag('page', 'dist/index.html'));
const zoom = flag('zoom', '') ? flag('zoom', '').split(',').map(Number) : null;
const jobs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
mkdirSync(outDir, { recursive: true });
const [W, H] = flag('size', '1920x1080').split('x').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) console.log('[page]', m.text().slice(0, 1500)); });
let broken = null; // a page that fails must not keep us waiting
page.on('pageerror', (e) => { broken = e.message; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
const numbers = {};
const [part, parts] = flag('part', '1/1').split('/').map(Number);
for (const job of (jobs.length ? jobs : ALL).filter((_, i) => i % parts === part - 1)) {
  const cut = job.lastIndexOf('=');
  const query = job.slice(0, cut), name = job.slice(cut + 1);
  const t0 = Date.now();
  await page.goto(`${pathToFileURL(PAGE)}?${query}`);
  for (const until = Date.now() + 120000; !(await page.evaluate(() => !!window.__lookdev && window.__lookdev.ready === true));) {
    if (broken || Date.now() > until) { console.log(`${name}: ${broken || 'not ready after two minutes'}`); await browser.close(); process.exit(1); }
    await page.waitForTimeout(60);
  }
  if (zoom) {
    // look closer at one spot (for checking models): --zoom=x,y,scale in tiles
    await page.evaluate(([x, y, k]) => {
      const { view, sim } = window.__lookdev, L = sim.drawList(80);
      L.camera.x = x; L.camera.y = y; L.camera.zoom = k;
      view.sync(L); view.render(); view.sync(L); view.render();
    }, zoom);
  }
  await page.locator('#c').screenshot({ path: resolve(outDir, `${name}.png`) });
  const info = await page.evaluate(() => window.__lookdev.info());
  numbers[name] = { query, ...info };
  if (!process.argv.includes('--quiet')) console.log(`${name}.png  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${JSON.stringify(info)}`);
}
if (numbersFile) writeFileSync(numbersFile, JSON.stringify(numbers, null, 2) + '\n');
await browser.close();
