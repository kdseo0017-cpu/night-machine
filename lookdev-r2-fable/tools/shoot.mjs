// Takes the 1920x1080 screenshots with headless Chromium (software WebGL).
// usage: node tools/shoot.mjs [sceneId[:breach]] ...   (no arguments = all)
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ALL = ['day', 'night', 'night:breach', 'dark', 'small', 'placeA', 'placeB'];
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const ss = (process.argv.find((a) => a.startsWith('--ss=')) || '--ss=2').slice(5);
const outDir = (process.argv.find((a) => a.startsWith('--out=')) || `--out=${resolve(root, 'screenshots')}`).slice(6);
const jobs = args.length ? args : ALL;
const extra = (process.argv.find((a) => a.startsWith('--q=')) || '--q=').slice(4);

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
for (const job of jobs) {
  const [scene, flag] = job.split(':');
  const url = `${pathToFileURL(resolve(root, 'index.html'))}?shot=1&ss=${ss}&scene=${scene}&breach=${flag === 'breach' ? 1 : 0}${extra ? '&' + extra : ''}`;
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
  const name = `${scene}${flag ? '-' + flag : ''}.png`;
  await page.locator('#c').screenshot({ path: resolve(outDir, name) });
  console.log(`${name}  ${(Date.now() - t0) / 1000}s  ${await page.locator('#note').textContent()}`);
}
await browser.close();
