// Takes 1920x1080 screenshots of dist/index.html with headless Chromium (software WebGL: there is no GPU here).
// usage: node tools/shoot.mjs "<query>=<file name>" ...     e.g.  "scene=night&t=12=night"
//        node tools/shoot.mjs            (no arguments: the pictures the comparison sheets need)
//        --out=<folder>   where the pictures go (default: screenshots/)
//        --part=1/4       only every fourth picture of the list, starting with the first (to run parts side by side)
//        --numbers=<file> also write the structure numbers of every picture as JSON
//        --page=<file>    the built page to photograph (default: dist/index.html)
//        --zoom=x,y,k     look at tile (x, y) k times closer (for checking models; not for the brief's pictures)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const B = 'scene=blast', OFF = `${B}&fire=0&air=0&cam=0&dirt=0`;
const ALL = [
  // the ten seconds
  ...['0.6', '1.42', '1.5', '1.7', '2.2', '3.5', '4.55', '5.2', '6.2', '6.9', '7.5', '8.2'].map((t) => `${B}&t=${t}=flow-${t}`),
  // the round 6 way and round 7 at the same moments
  ...['1.7', '2.8', '4.6', '7.7'].flatMap((t) => [`${OFF}&t=${t}=old-${t}`, `${B}&t=${t}=new-${t}`]),
  // one stage off
  `${B}&fire=0&t=2.8=fire0`, `${B}&air=0&t=7.7=air0`, `${B}&cam=0&t=1.7=cam0`, `${B}&dirt=0&t=4.6=dirt0`,
  // flashes reduced
  ...['1.7', '2.2', '5.0'].map((t) => `${B}&safe=1&t=${t}=safe-${t}`), `${B}&t=2.2=new-2.2`, `${B}&t=5.0=new-5.0`,
];
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const outDir = flag('out', resolve(root, 'screenshots'));
const numbersFile = flag('numbers', '');
const PAGE = resolve(root, flag('page', 'dist/index.html'));
const zoom = flag('zoom', '') ? flag('zoom', '').split(',').map(Number) : null;
const jobs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) console.log('[page]', m.text().slice(0, 1500)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')));
const numbers = {};
const [part, parts] = flag('part', '1/1').split('/').map(Number);
for (const job of (jobs.length ? jobs : ALL).filter((_, i) => i % parts === part - 1)) {
  const cut = job.lastIndexOf('=');
  const query = job.slice(0, cut), name = job.slice(cut + 1);
  const t0 = Date.now();
  await page.goto(`${pathToFileURL(PAGE)}?${query}`);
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
