/**
 * Pictures of the great guns' bodies side by side (bodies.ts), at rest and at one scale.
 *   node tools/build.mjs bodies
 *   node tools/range/bodies.mjs look <out.png> [--hour=12] [--turned=0] [--view=6,5,1] [--size=900x700] [--load=0.5] [--since=-1] [--cools=99] [--fuel=1] [--slag=0] [--now=0] [--light]
 *   node tools/range/bodies.mjs flame <folder>   -> the flame turret with and without a window in its bottle, beside the thermite gun
 *   node tools/range/bodies.mjs sheet <folder> [--label="테르밋포 몸체 4"]   -> <label> · <Korean time>.jpg: the moments of a shot, beside the others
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
  await page.evaluate(([a, b]) => bodies.draw(a, ...b, 5), [{ load: 0.5, since: -1, cools: 99, fuel: 1, slag: 0, now: 0, turned: 0, ...o }, v]);
  return `data:image/png;base64,${(await page.screenshot(clip ? { clip } : {})).toString('base64')}`;
};
const figure = (src, text, width) => `<figure><img src="${src}"${width ? ` width="${width}"` : ''}>${text ? `<figcaption>${text}</figcaption>` : ''}</figure>`;
const part = async (title, list) => { const all = []; for (const f of list) all.push(await f()); return `<h2>${title}</h2><div class="g">${all.join('')}</div>`; };
const both = (f) => [day, night].flatMap((hour) => f(hour, hour === day ? '낮' : '밤'));
/** One shot of the thermite gun in five moments, by day and night, level and turned; the body before it; the great guns; what it must not be taken for; its size in play. */
async function sheet(folder) {
  const label = stamped('테르밋포 몸체 4'), ONE = 392, wide = 18.6, over = 0.785;
  const NAMES = { autocannon: '기관포', thermite: '테르밋포 몸체 4', third: '몸체 3', rockets: '다연장 로켓 몸체 3', rail: '레일건 몸체 3' };
  const MOMENTS = [
    ['쉬는 모습, 탱크 가득', { load: 0.5 }], ['탱크가 반쯤 빈 모습', { load: 0.5, fuel: 0.5, slag: 3 }], ['불이 붙음, 발사 0.2초 전', { load: 0.978, fuel: 0.5, slag: 3, now: 2 }],
    ['덮개가 열린 순간', { load: 0, since: 0.02, cools: 0.02, fuel: 0.5, slag: 4 }], ['발사 2초 뒤', { load: 0, cools: 2, fuel: 0.5, slag: 4 }],
  ];
  const [one, big, row, near, play] = [await open(ONE, ONE), await open(780, 640), await open(W, 620), await open(W, 900), await open(838, 870)];
  const parts = [];
  for (const turned of [0, over]) parts.push(await part(turned ? '한 발의 다섯 순간, 45도 돌린 모습' : '한 발의 다섯 순간', both((hour, n) => MOMENTS.map(([text, o]) => async () => figure(await shot(one, { ...o, hour, turned }, turned ? [3.1, 5.25, 0.6] : [3.1, 5, 0.5]), `${n}, ${text}`)))));
  parts.push(await part('왼쪽은 몸체 4, 오른쪽은 몸체 3', both((hour, n) => [async () => figure(await shot(big, { hour, fuel: 0.67, slag: 2 }, [4.7, 6.5, 0.5]), n, (W - 10) / 2)])));
  const at = await row.evaluate((w) => Object.fromEntries(Object.entries(bodies.places).map(([id, [x]]) => [id, (x - 9.2) / w + 0.5])), wide);
  const names = `<div class="n">${Object.entries(NAMES).map(([id, n]) => `<b class="${id}" style="left:${at[id] * 100}%">${n}</b>`).join('')}</div>`;
  parts.push(`<h2>다른 큰 무기들 옆에서, 같은 축척</h2>${names}${(await part('', both((hour, n) => [async () => figure(await shot(row, { hour, slag: 2 }, [(wide * 620) / W, 9.2, 0.2]), n)]))).replace('<h2></h2>', '')}`);
  parts.push(await part('같은 줄, 45도 돌린 모습', [async () => figure(await shot(row, { hour: day, slag: 2, turned: over }, [(wide * 620) / W, 9.2, 0.2]), '낮')]));
  parts.push(await part('헷갈리면 안 되는 것들 옆에서: 발전기, 용광로, 정제기', both((hour, n) => [async () => figure(await shot(near, { hour, slag: 2 }, [6.4, 7.4, 3]), n, (W - 10) / 2)])));
  parts.push(await part('게임에서 보이는 크기 (838 x 870 창)', both((hour, n) => [async () => figure(await shot(play, { hour, slag: 2 }, [24, 8.8, 2], { x: 0, y: 200, width: 838, height: 300 }), n, (W - 10) / 2)])));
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
