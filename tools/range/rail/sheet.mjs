/**
 * One sheet of the railgun: six moments, night and day, near and at the distance of the game; below, the gun pointing out,
 * along the wall and back over its own deck, with a turret and a mortar right beside it.
 * usage: node tools/range/rail/build.mjs && node tools/range/rail/sheet.mjs <out.png|jpg> --stamp=<text>
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), out = resolve(args.find((a) => !a.startsWith('--'))), stamp = (args.find((a) => a.startsWith('--stamp=')) ?? '').slice(8);
const W = 560, H = 340, SKIES = [['night', '밤'], ['day', '낮']];
// 960 pixels of the clip show 23 tiles: the same measure in the second row.
const VIEWS = [[7.4, 8.4, 3.9, '가까이'], [(W * 23) / 960, 13.2, 4, '게임 거리']];
const LEAD = 0.1, SHOT = LEAD + 1.1;
const MOMENTS = [['쉼', 0.03], ['충전 0.4초', LEAD + 0.4], ['충전 0.9초', LEAD + 0.9], ['발사 순간', SHOT + 0.1], ['0.3초 뒤', SHOT + 0.37], ['1.2초 뒤', SHOT + 1.27]];
const POSES = [['out', '바깥'], ['side', '옆 (벽과 나란히)'], ['back', '뒤 (받침 위로)']], POSE = [W * 2 + 4, 620, 8.6, 6.6, 3.9];
const dir = mkdtempSync(join(tmpdir(), 'rail-')), shots = {};
let wrong = 0;
async function work([sky]) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { wrong++; console.log(e.message); });
  const keep = async (name) => { const file = join(dir, `${sky}-${name}.png`); await page.screenshot({ path: file }); shots[`${sky}-${name}`] = pathToFileURL(file).href; };
  await page.goto(`${pathToFileURL(resolve('dist/rail.html'))}#film`);
  await page.evaluate(async ([sky, look, lead]) => {
    document.getElementById('panel').hidden = true;
    range.set({ sky, big: true });
    while (!range.ready()) { range.film(0); await new Promise((done) => setTimeout(done, 60)); }
    range.start(); range.look(...look); range.wind(lead + 0.3);
    for (let i = 0; i < 9; i++) range.film(1 / 30);
  }, [sky, VIEWS[1].slice(0, 3), LEAD]);
  let n = 0;
  for (const [m, [, at]] of MOMENTS.entries()) {
    const to = Math.round(at * 30);
    await page.evaluate((k) => { for (let i = 0; i < k; i++) range.film(1 / 30); }, to - n);
    n = to;
    for (const [v, look] of VIEWS.entries()) { await page.evaluate((look) => { range.look(...look); range.film(0); }, look.slice(0, 3)); await keep(`${v}-${m}`); }
    await page.evaluate((look) => range.look(...look), VIEWS[1].slice(0, 3));
  }
  await page.setViewportSize({ width: POSE[0], height: POSE[1] });
  for (const [pose] of POSES) {
    await page.evaluate(([pose, look]) => { range.set({ pose }); range.look(...look); range.hold({ charge: 0, since: -1 }); for (let i = 0; i < 6; i++) range.film(1 / 30); }, [pose, POSE.slice(2)]);
    await keep(pose);
  }
  return browser;
}
const browsers = await Promise.all(SKIES.map(work));
const rows = VIEWS.flatMap(([, , , view], v) => SKIES.map(([sky, name]) => `<b>${view}<i>${name}</i></b>${MOMENTS.map((_, m) => `<img src="${shots[`${sky}-${v}-${m}`]}">`).join('')}`)).join('');
const poses = SKIES.map(([sky, name]) => `<b>방향<i>${name}</i></b>${POSES.map(([p, label]) => `<figure><img src="${shots[`${sky}-${p}`]}"><figcaption>${label}</figcaption></figure>`).join('')}`).join('');
writeFileSync(join(dir, 'sheet.html'), `<meta charset="utf8"><style>body{margin:0;background:#101214;color:#dfe5e8;font:28px sans-serif}main{display:grid;grid-template-columns:140px repeat(6,${W}px);gap:4px}b{padding:12px 0 0 12px;font-size:28px;line-height:1.25}i{display:block;font:24px sans-serif;color:#94a0a6}h4{margin:0;padding:10px 6px;font-weight:400}img{display:block}figure{margin:0;grid-column:span 2;position:relative}figcaption{position:absolute;left:12px;top:8px;text-shadow:0 0 5px #000}p{margin:10px 14px 14px;font-size:26px;color:#94a0a6}</style><main><h4></h4>${MOMENTS.map(([m]) => `<h4>${m}</h4>`).join('')}${rows}${poses}</main><p>${stamp}</p>`);
const page = await browsers[0].newPage({ viewport: { width: 140 + W * 6 + 28, height: 800 } });
await page.goto(pathToFileURL(join(dir, 'sheet.html')).href);
await page.screenshot({ path: out, fullPage: true, ...(out.endsWith('.jpg') ? { type: 'jpeg', quality: 93 } : {}) });
await Promise.all(browsers.map((b) => b.close()));
rmSync(dir, { recursive: true });
console.log(`${out} ${wrong} errors`);
