// The four designs for the generator's second tier, as pictures of the game's own base.
//   node tools/heart2.mjs build                       -> dist/heart2.html (the stage)
//   node tools/heart2.mjs look a,b day,raid 5 [out]   -> quick pictures to look at, one sheet
// The game's build never comes here. Needs Playwright with a Chromium on the machine, like tools/browser-check.mjs.
import { build } from 'esbuild';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const kit = join(root, 'src/ui/look/models/kit');
const page = join(root, 'dist/heart2.html');
const DESIGNS = ['now', 'a', 'b', 'c', 'd'];

/** The game's picture with tools/heart2/pick.js in the place of the generator's model. */
async function buildStage() {
  mkdirSync(join(root, 'dist'), { recursive: true });
  const pick = {
    name: 'pick',
    setup: (b) => {
      b.onResolve({ filter: /heart\.js\?real$/ }, () => ({ path: join(kit, 'heart.js') }));
      b.onResolve({ filter: /^\.\/(kit\/)?heart\.js$/ }, () => ({ path: join(root, 'tools/heart2/pick.js') }));
    },
  };
  const js = await build({ entryPoints: [join(root, 'tools/heart2/stage.ts')], bundle: true, format: 'iife', platform: 'browser', target: 'es2022', minify: true, write: false, plugins: [pick] });
  const dir = join(root, 'src/ui/look/baked');
  const baked = readdirSync(dir).filter((f) => /\.(avif|json)$/.test(f)).map((f) => `<script type="text/plain" id="bake:${f}">${readFileSync(join(dir, f)).toString(f.endsWith('.json') ? 'utf8' : 'base64')}</script>`);
  const html = readFileSync(join(root, 'tools/heart2/stage.html'), 'utf8');
  writeFileSync(page, html.replace('<!--__BAKED__-->', () => baked.join('\n')).replace('/*__JS__*/', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')));
}

/** One page for each design; `shoot(set, tiles, dx, dy)` gives a png of it. */
async function open(browser, design, width, height) {
  const p = await (await browser.newContext({ viewport: { width, height } })).newPage();
  p.on('pageerror', (e) => console.log(`${design}: ${e.message}`));
  p.on('console', (e) => e.type() === 'error' && console.log(`${design}: ${e.text()}`));
  await p.goto(`file://${page}#design=${design}`);
  await p.waitForFunction(() => globalThis.stage);
  return {
    scene: (name) => p.evaluate((s) => globalThis.stage.scene(s), name),
    shoot: async (set, tiles, dx = 0, dy = 0, type = 'png') => {
      await p.evaluate(([s, v, x, y]) => { globalThis.stage.set(s); globalThis.stage.look(v, x, y); globalThis.stage.draw(6); }, [set, tiles, dx, dy]);
      return p.screenshot({ type });
    },
    counts: () => p.evaluate(() => globalThis.stage.counts()),
    close: () => p.close(),
  };
}

const [, , what = 'build', ...rest] = process.argv;
await buildStage();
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
        for (const word of words.split(',')) cells.push(await s.shoot({ full: word === 'full' || (scene === 'raid' && word === 'idle'), fitting: word === 'fit', off: word === 'off', fuel: word === 'low' ? 0.15 : 1 }, Number(tiles)));
      }
      const { model, drawCalls, triangles } = await s.counts();
      console.log(d, model, drawCalls, triangles);
      await s.close();
      return cells;
    }));
    const across = rows[0].length > 1 ? rows[0].length : Math.min(3, rows.length);
    const sheet = await (await browser.newContext({ viewport: { width: w * across, height: h * Math.ceil(rows.flat().length / across) } })).newPage();
    await sheet.setContent(`<style>body{margin:0;background:#000;font-size:0;line-height:0}</style>${rows.flat().map((c) => `<img src="data:image/png;base64,${c.toString('base64')}">`).join('')}`);
    await sheet.screenshot({ path: resolve(root, out) });
  }
  await browser.close();
}
