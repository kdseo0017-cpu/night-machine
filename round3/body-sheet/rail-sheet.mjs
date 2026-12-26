/**
 * The railgun's body, round 2 beside round 3, and beside the other great guns. Needs dist/bodies.html built from bodies.ts beside this file.
 *   node rail-sheet.mjs <folder>
 */
import { createRequire } from 'node:module'; import { join, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const now = new Date(Date.now() + 9 * 3600e3).toISOString(), T = now.slice(11, 16), label = `레일건 3 · 몸체 · ${now.slice(5, 10)} ${T}`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(w, h) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log(e.message));
  await p.goto(`file://${resolve('dist/bodies.html')}`); await p.waitForFunction(() => globalThis.bodies);
  await p.evaluate(() => bodies.draw({}, 10, 5, 2, 1)); await p.waitForFunction(() => bodies.ready());
  return p;
}
const shot = async (p, o, v) => { await p.evaluate(([a, b]) => bodies.draw(a, ...b, 5), [o, v]); return `data:image/png;base64,${(await p.screenshot()).toString('base64')}`; };
const W = 1980, day = 12, night = 22, fig = (src, t, w) => `<figure style="width:${w}px"><img src="${src}" width="${w}"><figcaption>${t}</figcaption></figure>`;
const sky = (h) => (h === day ? '낮' : '밤'), LOADS = [[0, '쉼'], [0.5, '절반 충전'], [0.93, '가득']];
const near = await open(652, 560), row = await open(W, 690), play = await open(652, 400), side = await open(984, 460), rounds = await open(485, 420);
let html = '';
const part = (h, p, body) => { html += `<h2>${h}</h2><p>${p}</p><div class="g">${body}</div>`; };
let b = '';
for (const hour of [day, night]) for (const [charge, n] of LOADS) b += fig(await shot(near, { hour, charge }, [6.3, 3.5, -0.3]), `${sky(hour)}, ${n}`, 652);
part('가까이', '왼쪽이 레일건 2, 오른쪽이 레일건 3입니다.', b); b = '';
for (const hour of [day, night]) for (const [charge, n] of LOADS) b += fig(await shot(play, { hour, charge }, [400 * 23 / 960, 4, 0.5]), `${sky(hour)}, ${n}`, 652);
part('게임에서 보이는 크기', '왼쪽이 레일건 2, 오른쪽이 레일건 3입니다.', b); b = '';
for (const [hour, charge] of [[day, 0], [night, 0.5]]) for (const old of [true, false]) b += fig(await shot(side, { hour, charge, lean: 22, turned: old ? -1.25 : 1.25 }, [3.9, old ? 0.6 : 6.4, -0.7]), `레일건 ${old ? 2 : 3}, ${sky(hour)}, ${charge ? '절반 충전' : '쉼'}`, 984);
part('옆에서', '게임에서는 이렇게 보이지 않습니다. 모양을 확인하는 그림입니다.', b); b = '';
for (const turned of [0, 0.785]) for (const hour of [day, night]) b += fig(await shot(row, { hour, turned }, [6.7, 9.6, 0.15]), `${sky(hour)}, ${turned ? '45도 돌린 모습' : '쉬는 모습'}`, W);
part('다른 큰 포들과 나란히', '모두 같은 축척. 왼쪽부터 레일건 2, 레일건 3, 기관포, 다연장 로켓(몸체 4), 테르밋포(몸체 3), 레일건 3 (탄이 보이는 시험판).', b); b = '';
b += fig(await shot(rounds, { hour: day }, [3.6, 5, 0.9]), '지금 (칩 네 개)', 485);
for (const [left, n] of [[6, '시험: 가득, 여섯 발'], [3, '시험: 절반, 세 발'], [0, '시험: 빔']]) b += fig(await shot(rounds, { hour: day, left }, [3.6, 17, 0.9]), n, 485);
part('남은 탄이 보이는 시험판', '뒤쪽 탄창에 여섯 칸이 있고, 한 발 쏠 때마다 하나씩 사라집니다. 다 쓰면 가운데 탄도 없습니다.', b);
const paper = await browser.newPage({ viewport: { width: W + 40, height: 800 } });
await paper.setContent(`<meta charset="utf-8"><style>body{margin:0;padding:20px;background:#17191c;color:#e6e8ea;font:500 20px NanumGothic,'Noto Sans CJK KR',sans-serif;width:${W}px}h2{font-size:26px;margin:22px 0 2px}p{margin:2px 0 10px;color:#aab1b7}.g{display:flex;gap:12px;flex-wrap:wrap}figure{margin:0;position:relative}img{display:block}figcaption{position:absolute;left:10px;top:8px;text-shadow:0 0 4px #000,0 0 4px #000,0 0 4px #000}footer{margin-top:16px;font-size:18px;color:#aab1b7}</style>${html}<footer>${label}</footer>`);
const file = join(resolve(process.argv[2]), `rail-03-body-${now.slice(5, 7)}${now.slice(8, 10)}-${T.replace(':', '')}.jpg`);
await paper.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 92 }); console.log(file); await browser.close();
