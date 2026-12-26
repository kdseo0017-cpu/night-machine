/**
 * Pictures of the great guns' bodies side by side (bodies.ts), at rest and at one scale.
 *   node tools/build.mjs bodies
 *   node tools/range/bodies.mjs look <out.png> [--hour=12] [--turned=0] [--view=6,5,1] [--size=900x700] [--load=0.5] [--since=-1] [--cools=99] [--fuel=1] [--slag=0] [--now=0] [--light]
 *   node tools/range/bodies.mjs flame <folder>   -> the flame turret with and without a window in its bottle, beside the thermite gun
 *   node tools/range/bodies.mjs sheet <folder> [--label="테르밋포 몸체 4-1"]   -> <label> · <Korean time>.jpg: at rest and lit, beside the others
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
  for (const [i, hour] of numbers('hour', '12').entries()) for (const [k, turned] of numbers('turned', '0').entries()) for (const [n, load] of numbers('load', '0.5').entries()) {
    await page.evaluate(([o, v]) => bodies.draw(o, ...v, 5), [{ hour, turned, load, since: +flag('since', -1), cools: +flag('cools', 99), fuel: +flag('fuel', 1), slag: +flag('slag', 0), now: +flag('now', 0) }, numbers('view', '6,5,1')]);
    await page.screenshot({ path: resolve(out.replace('.png', `${i || k || n ? `-${i}${k}${n}` : ''}.png`)) });
  }
  console.log(await page.evaluate(() => bodies.triangles()));
}
const W = 2000, day = 12, night = 22;
function stamped(name) {
  const now = new Date(Date.now() + 9 * 3600_000).toISOString();
  return `${flag('label', name)} · ${now.slice(5, 10)} ${now.slice(11, 16)}`;
}
const shot = async (page, o, v, clip) => {
  await page.evaluate(([a, b]) => bodies.draw(a, ...b, 5), [{ load: 0.5, since: -1, cools: 99, fuel: 1, slag: 0, now: 0, power: 1, turned: 0, ...o }, v]);
  return `data:image/png;base64,${(await page.screenshot(clip ? { clip } : {})).toString('base64')}`;
};
const figure = (src, text, width) => `<figure><img src="${src}"${width ? ` width="${width}"` : ''}>${text ? `<figcaption>${text}</figcaption>` : ''}</figure>`;
const part = async (title, list) => { const all = []; for (const f of list) all.push(await f()); return `<h2>${title}</h2><div class="g">${all.join('')}</div>`; };
const both = (f) => [day, night].flatMap((hour) => f(hour, hour === day ? '낮' : '밤'));
/** The thermite gun at rest and lit, by day and night: near, beside its neighbours and the smelter, at its size in play, beside the body before it, and turned so far that the throat rises. */
async function sheet(folder) {
  const label = stamped('테르밋포 몸체 4-1'), rest = { load: 0.5, fuel: 0.67, slag: 2 }, lit = { load: 0.985, fuel: 0.67, slag: 2, now: 2 }, HALF = (W - 10) / 2;
  const [one, pair, room, play] = [await open(492, 492), await open(HALF, 560), await open(HALF, 640), await open(838, 870)], parts = [];
  const two = both((hour, n) => [['쉬는 모습', rest], ['불이 붙음, 발사 0.1초 전', lit]].map(([text, o]) => [hour, `${n}, ${text}`, o]));
  const rows = (page, v, more = {}, clip) => two.map(([hour, text, o]) => async () => figure(await shot(page, { ...o, ...more, hour }, v, clip), text, clip ? HALF : undefined));
  parts.push(await part('가까이에서', rows(one, [3.1, 5, 0.5])));
  parts.push(await part('탱크 창과 전기', [['낮, 연료 가득', { fuel: 1 }], ['밤, 연료 가득', { fuel: 1, hour: night }], ['밤, 연료 거의 빔', { fuel: 0.17, hour: night }], ['밤, 전기 끊김', { power: 0, hour: night }]].map(([text, o]) => async () => figure(await shot(one, { ...rest, hour: day, ...o }, [2.2, 5, 1.0]), text))));
  parts.push(await part('기관포와 화염포 옆에서', rows(pair, [3.7, 4.2, 0.4], { flames: 'plain' })));
  parts.push(await part('불타는 용광로 옆에서 (아래 가운데)', rows(room, [6.2, 6.1, 2.1])));
  parts.push(await part('게임에서 보이는 크기 (838 x 870 창): 왼쪽부터 기관포, 테르밋포 4-1, 화염포, 몸체 4, 다연장 로켓, 레일건', rows(play, [24, 8.8, 2], { flames: 'plain' }, { x: 0, y: 200, width: 838, height: 300 })));
  parts.push(await part('왼쪽은 몸체 4-1, 오른쪽은 몸체 4', both((hour, n) => [async () => figure(await shot(pair, { ...rest, hour }, [3.7, 6.5, 0.5]), n)])));
  parts.push(await part('옆으로 돌면 이웃을 피해 주둥이를 듭니다: 37도, 45도, 60도, 90도', [37, 45, 60, 90].map((deg) => async () => figure(await shot(one, { ...rest, hour: day, turned: (deg * Math.PI) / 180 }, [3.4, 5.2, 0.7]), `낮, ${deg}도`))));
  await print(folder, label, W, '게임에서처럼 거의 바로 위에서 본 모습입니다. 날아가는 쇳물과 연기는 이 그림에 없고, 움직이는 영상에 나옵니다.', parts);
}
/** Lays the pictures out on one sheet, with name and time. */
async function print(folder, label, W, about, parts) {
  const paper = await browser.newPage({ viewport: { width: W + 40, height: 800 }, deviceScaleFactor: 1 });
  await paper.setContent(`<meta charset="utf-8"><style>body{margin:0;padding:20px;background:#17191c;color:#e6e8ea;font:500 20px NanumGothic,'Noto Sans CJK KR',sans-serif;width:${W}px}h1{font-size:32px;margin:0 0 4px}p{margin:4px 0 12px;color:#aab1b7}
    .n{position:relative;height:34px}.n b{position:absolute;transform:translateX(-50%);white-space:nowrap}.n .thermite{color:#f2dc94}figure{margin:0;position:relative}img{display:block}figcaption{position:absolute;left:10px;bottom:8px;text-shadow:0 0 4px #000,0 0 4px #000,0 0 2px #000}h2{font-size:24px;margin:22px 0 8px}.g{display:flex;gap:10px;flex-wrap:wrap}</style>
    <h1>${label}</h1><p>${about}</p>${parts.join('')}`);
  const file = join(resolve(folder), `${label.replace(':', '-')}.jpg`);
  await paper.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 92 });
  console.log(file);
}
/** The flame turret with and without a window in its bottle, beside the thermite gun. */
async function flames(folder) {
  const [one, pair, play] = [await open(640, 560), await open(980, 560), await open(838, 870)], parts = [];
  parts.push(await part('화염포 연료통의 창: 있음 (가득), 있음 (반), 없음', both((hour, n) => [['가득', 6.5, 1], ['반', 6.5, 0.5], ['창 없음', 9.5, 1]].map(([text, x, fuel]) => async () => figure(await shot(one, { hour, fuel, flames: true }, [1.35, x, 0.5]), `${n}, ${text}`, 660)))));
  parts.push(await part('테르밋포 옆에서: 둘 다 창 있음', both((hour, n) => [async () => figure(await shot(pair, { hour, fuel: 0.67, slag: 2, flames: true }, [2.6, 5.7, 0.8]), n, (W - 10) / 2)])));
  parts.push(await part('45도 돌린 모습', both((hour, n) => [async () => figure(await shot(pair, { hour, fuel: 0.67, slag: 2, flames: true, turned: 0.785 }, [2.6, 5.7, 0.8]), n, (W - 10) / 2)])));
  parts.push(await part('게임에서 보이는 크기 (838 x 870 창)', both((hour, n) => [async () => figure(await shot(play, { hour, flames: true }, [24, 8.8, 2], { x: 0, y: 200, width: 838, height: 300 }), n, (W - 10) / 2)])));
  await print(folder, stamped('화염포 연료 창 1'), W, '몸체는 그대로이고, 등에 멘 연료통에 좁은 창만 냈습니다.', parts);
}
if (what === 'sheet') await sheet(out);
if (what === 'flame') await flames(out);
await browser.close();
