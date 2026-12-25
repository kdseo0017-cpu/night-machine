// The four designs for the generator's second tier, as pictures of the game's own base.
//   node tools/heart2.mjs build                       -> dist/heart2.html (the stage)
//   node tools/heart2.mjs look a,b day,raid 5 [out]   -> quick pictures to look at, one sheet
//                                                      a design with `+light` after it in the light picture
//   node tools/heart2.mjs game 0.2,0.5,1,2.6 5 [out]  -> the game as it is while its otters fit the next tier: shares of the work, from 1 on seconds after it (share - 1)
//   node tools/heart2.mjs shoot [a,b]                 -> dist/heart2/*.webp, all that the page shows
//   node tools/heart2.mjs page                        -> docs/art/heart2-four-designs.html and .png from them
//   node tools/heart2.mjs tiers                       -> docs/art/heart-three-tiers.png: today, C and what is to come after it
// The game's build never comes here. Needs Playwright with a Chromium on the machine, like tools/browser-check.mjs.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const kit = join(root, 'src/ui/look/models/kit');
const page = join(root, 'dist/heart2.html');
const gamePage = join(root, 'dist/heart2-game.html');
const DESIGNS = ['now', 'a', 'b', 'c', 'd'];

/** The game's picture with tools/heart2/pick.js in the place of the generator's model. */
async function buildStage(to = page, plugins = null) {
  mkdirSync(join(root, 'dist'), { recursive: true });
  const pick = {
    name: 'pick',
    setup: (b) => {
      b.onResolve({ filter: /heart\.js\?real$/ }, () => ({ path: join(kit, 'heart.js') }));
      b.onResolve({ filter: /^\.\/(kit\/)?heart\.js$/ }, () => ({ path: join(root, 'tools/heart2/pick.js') }));
    },
  };
  const js = await build({ entryPoints: [join(root, 'tools/heart2/stage.ts')], bundle: true, format: 'iife', platform: 'browser', target: 'es2022', minify: true, write: false, plugins: plugins ?? [pick] });
  const dir = join(root, 'src/ui/look/baked');
  const baked = readdirSync(dir).filter((f) => /\.(avif|json)$/.test(f)).map((f) => `<script type="text/plain" id="bake:${f}">${readFileSync(join(dir, f)).toString(f.endsWith('.json') ? 'utf8' : 'base64')}</script>`);
  const html = readFileSync(join(root, 'tools/heart2/stage.html'), 'utf8');
  writeFileSync(to, html.replace('<!--__BAKED__-->', () => baked.join('\n')).replace('/*__JS__*/', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')));
}

/** One page for each design; `shoot(set, tiles, dx, dy)` gives a png of it. */
async function open(browser, design, width, height) {
  const p = await (await browser.newContext({ viewport: { width, height } })).newPage();
  p.on('pageerror', (e) => console.log(`${design}: ${e.message}`));
  p.on('console', (e) => e.type() === 'error' && console.log(`${design}: ${e.text()}`));
  await p.goto(`file://${design.startsWith('game') ? gamePage : page}#design=${design.replace('+', '&')}`);
  await p.waitForFunction(() => globalThis.stage);
  // The first picture of a scene needs some more for its light to settle.
  let fresh = 6;
  return {
    scene: async (name) => {
      await p.evaluate((s) => globalThis.stage.scene(s), name);
      fresh = 6;
    },
    shoot: async (set, tiles, dx = 0, dy = 0, type = 'png') => {
      await p.evaluate(([s, v, x, y, n]) => { if (s) globalThis.stage.set(s); globalThis.stage.look(v, x, y); globalThis.stage.draw(n); }, [set, tiles, dx, dy, fresh]);
      fresh = 2;
      return p.screenshot({ type });
    },
    upgrade: (share) => { fresh = 6; return p.evaluate((x) => globalThis.stage.upgrade(x), share); },
    counts: () => p.evaluate(() => globalThis.stage.counts()),
    close: () => p.close(),
  };
}

/** Pixels of a picture on the page, and the tiles from its top to its bottom: at `far` a tile is as large as in the game on a full HD screen. */
const SHOT = { w: 720, h: 620, near: 4.3, far: 620 / 54 };
const shots = join(root, 'dist/heart2');
const SCENES = ['day', 'night', 'raid', 'drive'];

async function shoot(browser, design) {
  const s = await open(browser, design, SHOT.w, SHOT.h);
  const paper = await (await browser.newContext()).newPage();
  const keep = async (name, set) => {
    for (const at of ['near', 'far']) {
      const png = await s.shoot(set, SHOT[at]);
      const url = await paper.evaluate(async (data) => {
        const img = new Image();
        img.src = data;
        await img.decode();
        const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
        c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL('image/webp', 0.84);
      }, `data:image/png;base64,${png.toString('base64')}`);
      writeFileSync(join(shots, `${design}-${name}-${at}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    }
  };
  for (const scene of SCENES) {
    await s.scene(scene);
    await keep(`${scene}-idle`, { full: false });
    await keep(`${scene}-full`, { full: true });
    if (scene !== 'day') continue;
    await keep('low', { full: false, fuel: 0.12 });
    if (design !== 'now') await keep('fit', { full: false, fitting: true });
  }
  writeFileSync(join(shots, `${design}.json`), JSON.stringify(await s.counts()));
  await s.close();
}

async function writePage(browser) {
  const out = join(root, 'docs/art');
  const files = readdirSync(shots).filter((f) => f.endsWith('.webp'));
  const url = (f) => `data:image/webp;base64,${readFileSync(join(shots, f)).toString('base64')}`;
  const pictures = Object.fromEntries(files.map((f) => [f.slice(0, -5), url(f)]));
  const html = readFileSync(join(root, 'tools/heart2/page.html'), 'utf8').replace('/*__PICTURES__*/', () => JSON.stringify(pictures));
  writeFileSync(join(out, 'heart2-four-designs.html'), html);
  // The sheet: today and the four designs next to each other, above by day, below in a night raid.
  const [w, h] = [330, 330];
  const cell = (d, scene) => `<div class="c" style="background-image:url(${pictures[`${d}-${scene}-far`]})"></div>`;
  const row = (scene) => DESIGNS.map((d) => cell(d, scene)).join('');
  const p = await (await browser.newContext({ viewport: { width: w * 5 + 24, height: h * 2 + 64 } })).newPage();
  await p.setContent(`<style>body{margin:0;background:#14171b;color:#e8edf0;font:600 20px NanumGothic,'Noto Sans KR',sans-serif;display:grid;grid-template-columns:repeat(5,${w}px);gap:4px;padding:4px}p{margin:0;text-align:center;line-height:44px}.c{width:${w}px;height:${h}px;background-position:center;background-size:${SHOT.w}px}</style>${['지금', 'A', 'B', 'C', 'D'].map((x) => `<p>${x}</p>`).join('')}${row('day-idle')}${row('raid-full')}`);
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(out, 'heart2-four-designs.png') });
}

/** Three tiers beside each other: by day, at night and in a night raid, from near and as far as the game looks at first. */
async function tiers(browser) {
  const [w, h, small] = [420, 370, 262];
  const NAMES = { now: '1단계', c: '2단계', three: '3단계' };
  const shown = await Promise.all(Object.keys(NAMES).map(async (design) => {
    const s = await open(browser, design, w, h);
    const got = [];
    for (const scene of ['day', 'night', 'raid']) {
      await s.scene(scene);
      for (const tiles of [3.8, h / 54]) got.push((await s.shoot({ full: scene === 'raid' }, tiles)).toString('base64'));
    }
    console.log(design, JSON.stringify(await s.counts()));
    await s.close();
    return got;
  }));
  const cell = (png, far) => `<div style="height:${h}px;background:url(data:image/png;base64,${png}) center${far ? '' : '/cover'}"></div>`;
  const names = Object.values(NAMES).map((n) => `<p>${n}</p>`).join('');
  const rows = [0, 1, 2].map((r) => [0, 1].map((far) => shown.map((d) => cell(d[r * 2 + far], far)).join('')).join('')).join('');
  const p = await (await browser.newContext({ viewport: { width: (w + small) * 3 + 28, height: h * 3 + 64 } })).newPage();
  await p.setContent(`<style>body{margin:0;background:#14171b;color:#e8edf0;font:600 20px NanumGothic,'Noto Sans KR',sans-serif;display:grid;grid-template-columns:repeat(3,${w}px) repeat(3,${small}px);gap:4px;padding:4px}p{margin:0;text-align:center;line-height:40px}</style>${names}${names}${rows}`);
  await p.waitForTimeout(500);
  const out = join(root, 'docs/art/heart-three-tiers.png');
  await p.screenshot({ path: out });
  // Steps of four in each colour: less than half the size, and no difference to be seen. Needs Python with Pillow.
  execFileSync('python3', ['-c', 'import sys; from PIL import Image; f = sys.argv[1]; Image.open(f).convert("RGB").point(lambda v: min(255, (v + 2) >> 2 << 2)).save(f, optimize=True)', out]);
}

const [, , what = 'build', ...rest] = process.argv;
if (what === 'game') await buildStage(gamePage, []);
else if (what !== 'page') await buildStage();
if (what !== 'build') {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  if (what === 'look') {
    const [designs = 'all', scenes = 'day', tiles = '5', out = 'dist/heart2-look.png', size = '420x380', words = 'idle'] = rest;
    const [w, h] = size.split('x').map(Number);
    const names = designs === 'all' ? DESIGNS : designs.split(',');
    const rows = await Promise.all(names.map(async (d) => {
      const s = await open(browser, d, w, h);
      const cells = [];
      for (const scene of scenes.split(',')) {
        await s.scene(scene);
        for (const word of words.split(',')) cells.push(await s.shoot({ full: word === 'full' || (scene === 'raid' && word === 'idle'), fitting: word.startsWith('fit'), fitted: word.startsWith('fit') ? Number(word.slice(3) || 100) / 100 : 1, hurt: word === 'hurt', off: word === 'off', fuel: word === 'low' ? 0.15 : 1 }, Number(tiles)));
      }
      const { model, reach, drawCalls, triangles } = await s.counts();
      console.log(d, model, reach, drawCalls, triangles);
      await s.close();
      return cells;
    }));
    const across = rows[0].length > 1 ? rows[0].length : Math.min(3, rows.length);
    const sheet = await (await browser.newContext({ viewport: { width: w * across, height: h * Math.ceil(rows.flat().length / across) } })).newPage();
    await sheet.setContent(`<style>body{margin:0;background:#000;font-size:0;line-height:0}</style>${rows.flat().map((c) => `<img src="data:image/png;base64,${c.toString('base64')}">`).join('')}`);
    await sheet.screenshot({ path: resolve(root, out) });
  }
  if (what === 'game') {
    const [shares = '0.2,0.5,0.9,1,1.9,2.6', tiles = '5', out = 'dist/heart2-game.png', light] = rest;
    const s = await open(browser, light ? 'game+light' : 'game', 480, 420);
    const cells = [];
    await s.scene('day');
    for (const share of shares.split(',').map(Number)) {
      console.log(share, await s.upgrade(share));
      cells.push(await s.shoot(null, Number(tiles)));
    }
    console.log(JSON.stringify(await s.counts()));
    const sheet = await (await browser.newContext({ viewport: { width: 480 * 3, height: 420 * Math.ceil(cells.length / 3) } })).newPage();
    await sheet.setContent(`<style>body{margin:0;background:#000;font-size:0;line-height:0}</style>${cells.map((c) => `<img src="data:image/png;base64,${c.toString('base64')}">`).join('')}`);
    await sheet.screenshot({ path: resolve(root, out) });
  }
  if (what === 'shoot') {
    mkdirSync(shots, { recursive: true });
    await Promise.all((rest[0]?.split(',') ?? DESIGNS).map((d) => shoot(browser, d)));
  }
  if (what === 'tiers') await tiers(browser);
  if (what === 'page') await writePage(browser);
  await browser.close();
}
