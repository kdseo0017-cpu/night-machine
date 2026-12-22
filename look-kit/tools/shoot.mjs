// Takes 1920x1080 screenshots of dist/index.html with headless Chromium (software WebGL: there is no GPU here).
// usage: node tools/shoot.mjs "<query>=<file name>" ...     e.g.  "scene=night&t=12=night"
//        --out=<folder>   where the pictures go (default: screenshots/)
//        --part=1/4       only every fourth picture of the list, starting with the first (to run parts side by side)
//        --numbers=<file> also write the structure numbers of every picture as JSON
//        --size=1920x1080 --dpr=1   window size and pixel ratio
//        --page=<file>    the built page to photograph (default: dist/index.html)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ALL = [];
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const outDir = flag('out', resolve(root, 'screenshots'));
const numbersFile = flag('numbers', '');
const PAGE = resolve(root, flag('page', 'dist/index.html'));
const jobs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
mkdirSync(outDir, { recursive: true });
const [vw, vh] = flag('size', '1920x1080').split('x').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: +flag('dpr', '1') });
page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) console.log('[page]', m.text().slice(0, 1500)); });
page.on('pageerror', (e) => { console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); process.exit(1); });
const numbers = {};
const [part, parts] = flag('part', '1/1').split('/').map(Number);
for (const job of (jobs.length ? jobs : ALL).filter((_, i) => i % parts === part - 1)) {
  const cut = job.lastIndexOf('=');
  const query = job.slice(0, cut), name = job.slice(cut + 1);
  const t0 = Date.now();
  await page.goto(`${pathToFileURL(PAGE)}?${query}`);
  await page.waitForFunction(() => window.__kit && window.__kit.ready === true, null, { timeout: 60000 });
  await page.locator('#c').screenshot({ path: resolve(outDir, `${name}.png`) });
  const info = await page.evaluate(() => window.__kit.info());
  numbers[name] = { query, ...info };
  console.log(`${name}.png  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${JSON.stringify(info)}`);
}
if (numbersFile) writeFileSync(numbersFile, JSON.stringify(numbers, null, 2) + '\n');
await browser.close();
