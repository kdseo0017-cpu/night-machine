// Pictures of showroom entries, quickly: opens the page once and picks one entry after another.
// usage: node tools/show.mjs --out=<dir> [--size=1280x720] [--dpr=1] [--light=day] [--t=3.3] [--ui] thing[@zoom][:t] ...
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || '1']; }));
const list = process.argv.slice(2).filter((a) => !a.startsWith('--')), [w, h] = (opt.size || '1280x720').split('x').map(Number);
const file = [opt.page, 'dist/work.html', 'dist/index.html'].filter(Boolean).map((f) => resolve(root, f)).find((f) => existsSync(f));
mkdirSync(opt.out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +(opt.dpr || 1) });
page.on('pageerror', (e) => { console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
await page.goto(`${pathToFileURL(file)}?scene=show&light=${opt.light || 'day'}&thing=wall&t=1${opt.ui ? '&ui=1' : ''}`);
await page.waitForFunction(() => window.__kit?.ready, null, { timeout: 60000 });
for (const x of list) {
  const [, thing, zoom, t] = /^(\w+)(?:@([\d.]+))?(?::([\d.]+))?$/.exec(x);
  await page.evaluate(({ thing, zoom, t }) => window.__kit.show(thing, zoom, t), { thing, zoom: zoom ? +zoom : null, t: +(t || opt.t || 3.3) });
  await page.locator('#c').screenshot({ path: resolve(opt.out, `w_${thing}${opt.tag || ''}.png`) });
}
console.log(list.length, 'pictures', JSON.stringify(await page.evaluate(() => window.__kit.info().warnings)));
await browser.close();
