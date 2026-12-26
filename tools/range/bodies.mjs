/**
 * Pictures of the great guns' bodies side by side (bodies.ts), at rest and at one scale.
 *   node tools/build.mjs bodies
 *   node tools/range/bodies.mjs look <out.png> [--hour=12] [--turned=0] [--view=6,5,1] [--size=900x700] [--load=0.82] [--since=-1] [--light]
 *   node tools/range/bodies.mjs sheet <folder> [--label="테르밋포 몸체 2"]   -> <label> · <Korean time>.jpg: day over night, at rest and turned, one larger view
 */
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), [what, out] = args.filter((a) => !a.startsWith('--'));
const flag = (name, or) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${or}`).slice(name.length + 3);
const numbers = (name, or) => flag(name, or).split(',').map(Number);

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
export async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log(`page error: ${e.message}`));
  page.on('console', (e) => e.type() === 'error' && console.log(e.text().slice(0, 600)));
  await page.goto(`${pathToFileURL(join(root, 'dist', 'bodies.html'))}#${args.includes('--light') ? 'light' : ''}`);
  await page.waitForFunction(() => globalThis.bodies);
  await page.evaluate(() => bodies.draw({}, 10, 5, 2, 1));
  await page.waitForFunction(() => bodies.ready());
  return page;
}
if (what === 'look') {
  const [w, h] = flag('size', '900x700').split('x').map(Number), page = await open(w, h);
  for (const [i, hour] of numbers('hour', '12').entries()) for (const [k, turned] of numbers('turned', '0').entries()) for (const [n, load] of numbers('load', '0.82').entries()) {
    await page.evaluate(([o, v]) => bodies.draw(o, ...v, 5), [{ hour, turned, load, since: +flag('since', -1) }, numbers('view', '6,5,1')]);
    await page.screenshot({ path: resolve(out.replace('.png', `${i || k || n ? `-${i}${k}${n}` : ''}.png`)) });
  }
  console.log(await page.evaluate(() => bodies.triangles()));
}
/** Day over night at one scale, then the thermite gun alone, then the size it has in play. */
async function sheet(folder) {
  const now = new Date(Date.now() + 9 * 3600_000).toISOString(), when = `${now.slice(5, 10)} ${now.slice(11, 16)}`, label = `${flag('label', '테르밋포 몸체 2')} · ${when}`;
  const W = 1640, ROW = 640, BIG = 540, wide = 18.6, NAMES = { autocannon: '기관포', thermite: '테르밋포 몸체 2', first: '몸체 1', before: '예전 몸체', rockets: '다연장 로켓', rail: '레일건' };
  const row = await open(W, ROW), big = await open(BIG, BIG), play = await open(838, 870);
  const shot = async (page, o, v, clip) => {
    await page.evaluate(([a, b]) => bodies.draw(a, ...b, 5), [{ load: 0.82, since: -1, ...o }, v]);
    return `data:image/png;base64,${(await page.screenshot(clip ? { clip } : {})).toString('base64')}`;
  };
  const rows = [], tall = (wide * ROW) / W, day = 12, night = 22, over = 0.785;
  for (const turned of [0, over]) for (const hour of [day, night]) rows.push([`${hour === day ? '낮' : '밤'}, ${turned ? '45도 돌린 모습' : '쉬는 모습'}`, await shot(row, { hour, turned }, [tall, 9.2, 0.1])]);
  const bigs = [], plays = [];
  for (const turned of [0, over]) for (const hour of [day, night]) bigs.push(await shot(big, { hour, turned }, [3.3, 5, 0.75]));
  for (const hour of [day, night]) plays.push(await shot(play, { hour, turned: 0 }, [24, 8.8, 2], { x: 0, y: 200, width: 838, height: 300 }));
  const at = await row.evaluate((w) => Object.fromEntries(Object.entries(bodies.places).map(([id, [x]]) => [id, (x - 9.2) / w + 0.5])), wide);
  const names = `<div class="n">${Object.entries(NAMES).map(([id, n]) => `<b class="${id}" style="left:${at[id] * 100}%">${n}</b>`).join('')}</div>`;
  const paper = await browser.newPage({ viewport: { width: W + 40, height: 800 }, deviceScaleFactor: 1 });
  await paper.setContent(`<meta charset="utf-8"><style>body{margin:0;padding:20px;background:#17191c;color:#e6e8ea;font:500 20px NanumGothic,'Noto Sans CJK KR',sans-serif;width:${W}px}h1{font-size:30px;margin:0 0 4px}p{margin:4px 0 12px;color:#aab1b7}
    .n{position:relative;height:34px}.n b{position:absolute;transform:translateX(-50%);white-space:nowrap}.n .thermite{color:#f2dc94}figure{margin:0 0 10px;position:relative}img{display:block}figcaption{position:absolute;left:12px;bottom:10px;text-shadow:0 0 4px #000,0 0 4px #000}h2{font-size:22px;margin:18px 0 8px}.g{display:flex;gap:10px;flex-wrap:wrap}</style>
    <h1>${label}</h1><p>모두 같은 축척, 게임에서처럼 거의 바로 위에서 본 모습입니다. 바닥 한 칸이 게임의 한 칸입니다.</p>${names}${rows.map(([n, src]) => `<figure><img src="${src}"><figcaption>${n}</figcaption></figure>`).join('')}
    <h2>몸체 2 가까이</h2><div class="g">${bigs.slice(0, 2).map((src) => `<img src="${src}">`).join('')}${`<img src="${bigs[2]}">`}</div>
    <h2>게임에서 보이는 크기 (838 x 870 창)</h2><div class="g">${plays.map((src) => `<img src="${src}" width="${(W - 10) / 2}">`).join('')}</div>`);
  const file = join(resolve(folder), `${label.replace(':', '-')}.jpg`);
  await paper.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 92 });
  console.log(file);
}
if (what === 'sheet') await sheet(out);
await browser.close();
