/**
 * All guns in one row (lineup.ts) on one sheet: large at rest by day, large and alight by night, at the size they have in the game,
 * and blurred, as they are seen from afar.
 *   node tools/build.mjs lineup && node tools/range/lineup.mjs <folder> [--label="무기 모음 1"]
 */
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), [out = '.'] = args.filter((a) => !a.startsWith('--'));
const label = (args.find((a) => a.startsWith('--label=')) ?? '--label=무기 모음 1').slice(8);
const NAMES = { rail: '레일건', rockets: '로켓 발사기', thermite: '테르밋포', autocannon: '기관포', pulse: '펄스 발사기', turret: '기본 포탑', flame: '화염 포탑', mortar: '박격포' };
/** Tiles of the base that the large pictures show, and the size of the game's own window. */
const LARGE = { w: 2000, h: 720, across: 17.6, x: 9, y: 0.4 }, GAME = { w: 838, h: 870, tiles: 24 };

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log(`page error: ${e.message}`));
  page.on('console', (e) => e.type() === 'error' && console.log(e.text().slice(0, 600)));
  await page.goto(String(pathToFileURL(join(root, 'dist', 'lineup.html'))));
  await page.waitForFunction(() => globalThis.lineup);
  await page.evaluate(() => lineup.draw({ hour: 12, lit: 0 }, 10, 9, 2, 1));
  await page.waitForFunction(() => lineup.ready());
  return page;
}
const shot = async (page, o, view, clip) => {
  await page.evaluate(([a, b]) => lineup.draw(a, ...b), [o, view]);
  return `data:image/png;base64,${(await page.screenshot(clip ? { clip } : {})).toString('base64')}`;
};
const day = { hour: 12, lit: 0 }, night = { hour: 22, lit: 1 };
const near = await open(LARGE.w, LARGE.h), view = [(LARGE.across * LARGE.h) / LARGE.w, LARGE.x, LARGE.y];
const large = [await shot(near, day, view), await shot(near, night, view)];
const places = await near.evaluate(() => lineup.places);
const play = await open(GAME.w, GAME.h), clip = { x: 0, y: 140, width: GAME.w, height: 270 };
const small = [await shot(play, day, [GAME.tiles, 9, 5], clip), await shot(play, night, [GAME.tiles, 9, 5], clip)];

const names = `<div class="n">${Object.entries(places).map(([id, { at }]) => `<b style="left:${((at[0] - LARGE.x) / LARGE.across + 0.5) * LARGE.w}px">${NAMES[id]}</b>`).join('')}</div>`;
const figure = (src, text, width, blur = 0) => `<figure><div style="width:${width}px;overflow:hidden"><img src="${src}" width="${width}"${blur ? ` style="filter:blur(${blur}px)"` : ''}></div><figcaption>${text}</figcaption></figure>`;
const now = new Date(Date.now() + 9 * 3600_000).toISOString(), title = `${label} · ${now.slice(5, 10)} ${now.slice(11, 16)}`;
const paper = await browser.newPage({ viewport: { width: LARGE.w + 40, height: 800 }, deviceScaleFactor: 1 });
await paper.setContent(`<meta charset="utf-8"><style>body{margin:0;padding:20px;background:#17191c;color:#e6e8ea;font:500 20px NanumGothic,'Noto Sans CJK KR',sans-serif;width:${LARGE.w}px}h1{font-size:32px;margin:0 0 4px}
  .n{position:relative;height:34px;margin-top:8px}.n b{position:absolute;transform:translateX(-50%);white-space:nowrap}figure{margin:0;position:relative}img{display:block}figcaption{position:absolute;left:10px;bottom:8px;text-shadow:0 0 4px #000,0 0 4px #000,0 0 2px #000}h2{font-size:24px;margin:22px 0 8px}.g{display:flex;gap:10px;flex-wrap:wrap}</style>
  <h1>${title}</h1>${names}${figure(large[0], '낮, 쉬는 모습', LARGE.w)}${names}${figure(large[1], '밤, 쏘기 직전', LARGE.w)}
  <h2>게임에서 보이는 크기 (${GAME.w} x ${GAME.h} 창)</h2><div class="g">${figure(small[0], '낮', GAME.w)}${figure(small[1], '밤', GAME.w)}</div>
  <h2>흐리게 본 모습: 멀리서 남는 색</h2>${names}${figure(large[0], '낮', LARGE.w, 7)}${names}${figure(large[1], '밤', LARGE.w, 7)}`);
const file = join(resolve(out), `${title.replace(':', '-')}.jpg`);
await paper.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 90 });
console.log(file);
await browser.close();
