/**
 * One sheet of the four bodies: at rest, loading, a tenth of a second after the shot; night and day; near and at the
 * distance of the game.
 * usage: node tools/range/rail/build.mjs && node tools/range/rail/sheet.mjs <out.png> --stamp=<text>
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), out = resolve(args.find((a) => !a.startsWith('--'))), stamp = (args.find((a) => a.startsWith('--stamp=')) ?? '').slice(8);
const W = 500, H = 300, FORMS = [['ship', '가'], ['jaws', '나'], ['blade', '다'], ['disc', '라']], SKIES = [['night', '밤'], ['day', '낮']];
// 960 pixels of the clip show 23 tiles: the same measure here.
const VIEWS = [[5.6, 9.1, 4], [(W * 23) / 960, 12.6, 4]];
const MOMENTS = [['쉼', 0.05], ['충전', 1.38], ['발사', 1.74]];
const dir = mkdtempSync(join(tmpdir(), 'rail-')), url = `${pathToFileURL(resolve('dist/rail.html'))}#film`;
const jobs = FORMS.flatMap(([form]) => SKIES.map(([sky]) => [form, sky])), shots = {};
let wrong = 0;
async function work() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { wrong++; console.log(e.message); });
  await page.goto(url);
  await page.evaluate(async () => { document.getElementById('panel').hidden = true; while (!range.ready()) { range.film(0); await new Promise((done) => setTimeout(done, 60)); } });
  for (let job; (job = jobs.shift());) {
    const [form, sky] = job;
    await page.evaluate(([form, sky, look]) => { range.set({ form, sky, crowd: 110 }); range.start(); range.look(...look); range.wind(0.4); for (let i = 0; i < 9; i++) range.film(1 / 30); }, [form, sky, VIEWS[1]]);
    let n = 0;
    for (const [m, [, at]] of MOMENTS.entries()) {
      await page.evaluate(([n]) => { for (let i = 0; i < n; i++) range.film(1 / 30); }, [Math.round(at * 30) - n]);
      n = Math.round(at * 30);
      for (const [v, look] of VIEWS.entries()) {
        await page.evaluate((look) => { range.look(...look); range.film(0); }, look);
        const file = join(dir, `${form}-${sky}-${v}-${m}.png`);
        await page.screenshot({ path: file });
        shots[`${form}-${sky}-${v}-${m}`] = pathToFileURL(file).href;
      }
      await page.evaluate((look) => range.look(...look), VIEWS[1]);
    }
  }
  return browser;
}
const browsers = await Promise.all([work(), work()]);
const cells = FORMS.flatMap(([f, name]) => SKIES.map(([s, sky]) => `<b>${name}<i>${sky}</i></b>` + VIEWS.map((_, v) => MOMENTS.map((_, m) => `<img src="${shots[`${f}-${s}-${v}-${m}`]}">`).join('')).join(''))).join('');
const html = `<meta charset="utf8"><style>body{margin:0;background:#101214;color:#dfe5e8;font:26px sans-serif;width:${W * 6 + 90}px}main{display:grid;grid-template-columns:70px repeat(6,${W}px);gap:4px 4px}b{writing-mode:horizontal-tb;padding:10px 0 0 14px;font-size:40px}i{display:block;font:22px sans-serif;color:#94a0a6}h4{margin:0;padding:10px 6px;font-weight:400}img{display:block}p{margin:8px 14px 12px;font-size:24px;color:#94a0a6}</style><main><h4></h4>${['가까이', '게임 거리'].flatMap((v) => MOMENTS.map(([m]) => `<h4>${v} · ${m}</h4>`)).join('')}${cells}</main><p>${stamp}</p>`;
writeFileSync(join(dir, 'sheet.html'), html);
const page = await browsers[0].newPage({ viewport: { width: W * 6 + 98, height: 800 } });
await page.goto(pathToFileURL(join(dir, 'sheet.html')).href);
await page.screenshot({ path: out, fullPage: true, ...(out.endsWith('.jpg') ? { type: 'jpeg', quality: 93 } : {}) });
await Promise.all(browsers.map((b) => b.close()));
rmSync(dir, { recursive: true });
console.log(`${out} ${wrong} errors`);
