/**
 * Every picture of the first third of a second after the shot, night and day, at the distance of the game.
 * usage: node tools/range/rail/build.mjs && node tools/range/rail/frames.mjs <out.png|jpg> --stamp=<text> [--near]
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), out = resolve(args.find((a) => !a.startsWith('--'))), stamp = (args.find((a) => a.startsWith('--stamp=')) ?? '').slice(8);
const W = 900, H = 400, COUNT = 10, LEAD = 0.1, SKIES = [['night', '밤'], ['day', '낮']];
// 960 pixels of the clip show 23 tiles: the same measure here.
const LOOK = args.includes('--near') ? [15, 16.5, 4] : [(W * 23) / 960, 15.8, 4];
const dir = mkdtempSync(join(tmpdir(), 'rail-')), shots = {};
let wrong = 0;
const browsers = await Promise.all(SKIES.map(async ([sky]) => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { wrong++; console.log(e.message); });
  await page.goto(`${pathToFileURL(resolve('dist/rail.html'))}#film`);
  await page.evaluate(async ([sky, look, lead]) => {
    document.getElementById('panel').hidden = true;
    range.set({ sky, big: true });
    while (!range.ready()) { range.film(0); await new Promise((done) => setTimeout(done, 60)); }
    range.start(); range.look(...look); range.wind(lead + 0.3);
    for (let i = 0; i < 9; i++) range.film(1 / 30);
  }, [sky, LOOK, LEAD]);
  // Up to the first picture of the shot; one call for each, or the drawing piles up behind them.
  const fired = await page.evaluate(() => range.fired());
  for (let i = 0; i < 60 && (await page.evaluate(() => (range.film(1 / 30), range.fired()))) === fired; i++);
  for (let i = 0; i < COUNT; i++) {
    const file = join(dir, `${sky}-${i}.png`);
    await page.screenshot({ path: file, timeout: 90000 });
    shots[`${sky}-${i}`] = pathToFileURL(file).href;
    await page.evaluate(() => range.film(1 / 30));
  }
  return browser;
}));
const cells = Array.from({ length: COUNT }, (_, i) => `<b>${(i / 30).toFixed(2)}초</b>${SKIES.map(([sky]) => `<img src="${shots[`${sky}-${i}`]}">`).join('')}`).join('');
writeFileSync(join(dir, 'sheet.html'), `<meta charset="utf8"><style>body{margin:0;background:#101214;color:#dfe5e8;font:28px sans-serif}main{display:grid;grid-template-columns:120px repeat(2,${W}px);gap:4px}b{padding:12px 0 0 12px}h4{margin:0;padding:10px 6px;font-weight:400}img{display:block}p{margin:10px 14px 14px;font-size:26px;color:#94a0a6}</style><main><h4></h4>${SKIES.map(([, name]) => `<h4>${name}</h4>`).join('')}${cells}</main><p>${stamp}</p>`);
const page = await browsers[0].newPage({ viewport: { width: 120 + W * 2 + 8, height: 800 } });
await page.goto(pathToFileURL(join(dir, 'sheet.html')).href);
await page.screenshot({ path: out, fullPage: true, ...(out.endsWith('.jpg') ? { type: 'jpeg', quality: 93 } : {}) });
await Promise.all(browsers.map((b) => b.close()));
rmSync(dir, { recursive: true });
console.log(`${out} ${wrong} errors`);
