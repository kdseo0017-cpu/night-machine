// The five scenes of the weapons together (tools/range/five.ts), by day and by night, on one page (index.html) and one sheet each.
//
//   node tools/build.mjs together && node tools/range/five.mjs [--scenes=a,b,c,d,e] [--sky=night,day] [--quality=high]
//        [--size=1680x1050] [--width=840] [--page=dist/together.html] [--against=<another page>] [--out=dist/five] [--jobs=3]
//        [--title=...] [--all]
//
// `--against` = the page from before: its row stands above the present one; `--against=open` = the same without the guard against flashes. Same seed, same steps, held clock and chance
// (tools/look-rig.mjs): two pages differ only where their pictures do. The pictures are drawn at `--width`, the view is that of
// `--size`. There is no graphics card where this runs; nothing here says how fast it is on a player's computer.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rig } from '../look-rig.mjs';
import { under } from './measure.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const flag = (name, or) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${or}`).slice(name.length + 3);
const [W, H] = flag('size', '1680x1050').split('x').map(Number);
const width = +flag('width', 840);
const quality = flag('quality', 'high');
const out = resolve(root, flag('out', 'dist/five'));
const OPEN = flag('against', '') === 'open'; // the same page without the guard against flashes
const pages = [...(flag('against', '') ? [['전', resolve(root, OPEN ? flag('page', 'dist/together.html') : flag('against', ''))]] : []), [flag('against', '') ? '후' : '', resolve(root, flag('page', 'dist/together.html'))]];
const skies = flag('sky', 'night,day').split(',');
const scenes = flag('scenes', 'a,b,c,d,e').split(',');
rmSync(out, { recursive: true, force: true }); // nothing old is taken for new
mkdirSync(out, { recursive: true });

const launch = () => chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const wrong = [];

/** The moments of one scene as pictures. It is played once: at each moment every sky is drawn over the same fight. */
async function shots(browser, file, scene, when) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: width / W });
  page.on('pageerror', (e) => wrong.push(`${scene}: ${e.message}`));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall|GL Driver Message/.test(m.text()) && wrong.push(`${scene}: ${m.text().slice(0, 300)}`));
  await page.addInitScript(rig);
  // `small`: pictures that only the guard sees are drawn at a quarter.
  await page.addInitScript(`globalThis.under = ${under}; globalThis.small = false; { const dots = devicePixelRatio; Object.defineProperty(globalThis, 'devicePixelRatio', { get: () => (small ? dots / 4 : dots) }); }`);
  await page.goto(`${pathToFileURL(file)}#film`);
  const { name, moments } = await page.evaluate((o) => {
    document.getElementById('panel').hidden = true;
    bench.dry = 'picture';
    range.set(o);
    bench.anew();
    range.start();
    range.centre();
    return range.five[o.scene];
  }, { scene, sky: skies[0], quality, crowd: 200 });
  // Every start builds the weapons anew, and they unpack their sheets: only then does it begin, with fresh chance.
  await page.waitForFunction(() => { bench.step(0); return range.ready(); }, null, { timeout: 180000, polling: 100 });
  if (OPEN && when === '전') await page.evaluate(() => Object.defineProperty(range.paint().post.guard, 'fresh', { get: () => true, set: () => {} }));
  await page.evaluate(() => bench.anew());
  const made = Object.fromEntries(skies.map((sky) => [sky, []]));
  let at = 0;
  for (const [second, what] of moments) {
    const n = Math.round(second * 60);
    // Every step is played, for the weapons live in the picture. Really drawn is only every second one of the last 1.2 seconds,
    // under every sky, for the guard against flashes remembers so long (`--all`: every one, slowly; the pictures must be the same).
    for (; at < n; at += 10) await page.evaluate(([from, to, end, all, skies]) => {
      for (let i = from; i < Math.min(to, end); i++) {
        const drawn = all || (end - i <= 72 && (end - i) % 2 === 1);
        bench.dry = !drawn && 'picture';
        small = drawn && !all;
        if (drawn) under(skies[0]);
        bench.step(1 / 60);
        if (drawn) for (const sky of skies.slice(1)) { under(sky); bench.aside(() => bench.step(0)); }
      }
      under(skies[0]);
      small = false;
      bench.wait(); // or the work for the card piles up
    }, [at, at + 10, n, process.argv.includes('--all'), skies]);
    at = n;
    for (const sky of [...skies.slice(1), skies[0]]) {
      await page.evaluate((to) => { bench.dry = false; under(to); bench.aside(() => bench.step(0)); bench.wait(); }, sky);
      made[sky].push({ second, what, jpg: (await page.screenshot({ type: 'jpeg', quality: 88, timeout: 120000 })).toString('base64') });
    }
  }
  await page.close();
  return { name, made };
}

const from = Date.now();
const jobs = scenes.flatMap((scene) => pages.map(([when, file]) => ({ scene, when, file })));
const rows = new Map();
await Promise.all(Array.from({ length: +flag('jobs', 3) }, async () => {
  const browser = await launch();
  for (let j = jobs.shift(); j; j = jobs.shift()) rows.set([j.scene, j.when].join(), await shots(browser, j.file, j.scene, j.when));
  await browser.close();
}));

// The page: every picture is a file beside it; a click makes one as wide as the window.
const said = { night: '밤', day: '낮' };
const grade = { high: '높음', low: '중간', light: '가벼움' }[quality];
const sheet = (sky) => `<section id="${sky}"><h2>${said[sky]}</h2>${scenes.flatMap((scene) => pages.map(([when]) => {
  const { name, made } = rows.get([scene, when].join());
  return `<h3>${name}${when ? ` · ${when}` : ''}</h3><div class="row">${made[sky].map((m, i) => {
    const file = [sky, scene, { 전: 'before', 후: 'after' }[when], i + 1].filter(Boolean).join('-') + '.jpg';
    writeFileSync(join(out, file), Buffer.from(m.jpg, 'base64'));
    return `<figure><button aria-label="크게 보기"><img src="${file}" alt="${name}, ${m.second}초"></button><figcaption>${m.second}초 · ${m.what}</figcaption></figure>`;
  }).join('')}</div>`;
})).join('')}</section>`;
writeFileSync(join(out, 'index.html'), `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>${flag('title', '여섯 무기, 다섯 장면')}</title>
<meta name="claude:search" content="A sheet of pictures of six weapon effects of a game firing together in five fixed scenes, by night and by day, four moments each.">
<meta name="viewport" content="width=device-width">
<style>
:root{color-scheme:dark}*{box-sizing:border-box;min-width:0}
body{margin:0;padding:24px 20px 60px;background:#0b0e12;color:#e8edf0;font:16px/1.5 Pretendard,'Noto Sans KR','Malgun Gothic','WenQuanYi Zen Hei',sans-serif}
h1{font-size:32px;line-height:1.1;margin:0 0 8px}p{margin:0;max-width:70ch;color:#b4c0c8}h2{font-size:26px;margin:36px 0 0}h3{font-size:18px;margin:22px 0 8px}
.row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}figure{margin:0}
button{display:block;width:100%;padding:0;border:0;background:none;cursor:zoom-in}button:focus-visible{outline:3px solid #ff8a3c}img{width:100%;display:block}
.big{grid-column:1/-1;order:-1}.big button{cursor:zoom-out}figcaption{color:#b4c0c8;font-size:14px;padding-top:4px}
@media(max-width:900px){.row{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style></head><body><h1>${flag('title', '여섯 무기, 다섯 장면')}</h1>
<p>화질 ${grade}, 창 ${W}×${H}. 밤과 낮은 같은 싸움의 같은 순간입니다. 그림을 누르면 커집니다.${OPEN ? ' 전은 번쩍임 막이가 없을 때, 후는 있을 때입니다.' : ''}</p>
${skies.map(sheet).join('\n')}
<script>document.addEventListener('click',(e)=>e.target.closest('figure button')?.parentElement.classList.toggle('big'))</script></body></html>
`);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 2400, height: 800 } });
await page.goto(pathToFileURL(join(out, 'index.html')).href);
for (const sky of skies) await page.locator(`#${sky}`).screenshot({ path: join(out, `sheet-${sky}.jpg`), type: 'jpeg', quality: 85 });
await browser.close();
console.log(`${join(out, 'index.html')}: ${skies.join(', ')}; ${((Date.now() - from) / 60000).toFixed(1)} min`);
for (const w of new Set(wrong)) console.log(`WRONG ${w}`);
if (wrong.length) process.exitCode = 1;
