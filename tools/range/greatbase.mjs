/**
 * Pictures of the great base (tools/range/greatbase/README.md): node tools/build.mjs greatbase, then
 *   node tools/range/greatbase.mjs <folder> [--bases=battleship (,ship,star,grown)] [--skies=day,calm,night] [--at=4.15] [--size=1920x1080] [--dots=2] [--view=0 (0 = as its plan says)] [--near=1] [--mid=4,14 (what the picture looks at, tiles from the corner of the generator's module)] [--scene=breach|dark|start|drive|before] [--when=rail:3.5,light:3] [--warm=7] [--rooms=1.8 --keep=1.7 --crowd=500]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rig } from '../look-rig.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), folder = resolve(args.find((a) => !a.startsWith('--')) ?? 'dist/greatbase');
const flag = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const [width, height] = flag('size', '1920x1080').split('x').map(Number), dots = +flag('dots', 1);
const times = flag('at', '4.15').split(',').map(Number), view = +flag('view', 0), near = flag('near', 1) !== '0';
const when = Object.fromEntries(flag('when', '').split(',').filter(Boolean).map((p) => p.split(':')).map(([k, v]) => [k, +v]));
const more = Object.fromEntries(['rooms', 'keep', 'crowd'].filter((k) => flag(k, '')).map((k) => [k, +flag(k, '')]));
if (flag('scene', '')) more.scene = flag('scene', '');
if (flag('mid', '')) more.mid = flag('mid', '').split(',').map(Number);
mkdirSync(folder, { recursive: true });
const jobs = flag('bases', 'battleship').split(',').flatMap((base) => flag('skies', 'day,calm,night').split(',').map((sky) => ({ base, sky })));

async function take({ base, sky }, open) {
  const t0 = Date.now();
  const browser = open.it = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: width * dots, height: height * dots } });
  const fails = (text) => { console.log(`[${base} ${sky}] ${text.slice(0, 600)}`); process.exitCode = 1; };
  page.on('pageerror', (e) => fails(e.stack ?? e.message));
  page.on('console', (m) => m.type() === 'error' && fails(m.text()));
  await page.addInitScript(rig);
  await page.goto(`${pathToFileURL(join(root, 'dist', 'greatbase.html'))}`);
  const small = 320 * 180;
  // The ground is carved with the first picture, so nothing may be left out there; the way to the moment is drawn small.
  await page.evaluate(({ base, sky, when, pixels, more }) => range.set({ base, sky, at: when, pixels, ...more }), { base, sky, when, pixels: small, more });
  await page.waitForFunction(() => { bench.step(0); return range.ready(); }, null, { timeout: 180000, polling: 200 });
  await page.evaluate(({ view, warm }) => { range.look(false, view); bench.dry = true; for (let i = 0; i < warm * 20; i++) bench.blind(1 / 20); bench.dry = false; }, { view, warm: +flag('warm', sky === 'night' ? 7 : 0) });
  let now = 0;
  for (const at of sky !== 'night' ? [+flag('rest', 1)] : times) {
    const n = Math.round((at - now) * 20);
    await page.evaluate((px) => range.pixels(px), small);
    for (let i = 0; i < n; i += 5) await page.evaluate((k) => { for (let i = 0; i < k; i++) bench.step(1 / 20); }, Math.min(5, n - i));
    now = at;
    for (const close of near ? [false, true] : [false]) {
      const file = join(folder, `${base}-${sky}${times.length > 1 && sky === 'night' ? `-${at}` : ''}${close ? '-near' : ''}.png`);
      const url = await page.evaluate(({ px, close, view }) => { range.look(close, close ? 0 : view); range.pixels(px); for (let i = 0; i < 3; i++) bench.step(1e-3); return [...document.querySelectorAll('canvas')].find((c) => c.getContext('webgl2')).toDataURL('image/png'); }, { px: width * height * dots * dots, close, view });
      writeFileSync(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
      const c = await page.evaluate(() => ({ ...range.painter(), legal: range.legal(), monsters: range.board().b.monsters.length, inside: range.board().b.monsters.filter((m) => range.board().d.deck[m.y * range.board().d.width + m.x] === 1).length, otters: range.board().b.otters.length }));
      console.log(`${file} ${((Date.now() - t0) / 1000).toFixed(0)}s draws ${c.drawCalls} triangles ${c.triangles} monsters ${c.monsters} (${c.inside} on the deck) otters ${c.otters} buildable: ${c.legal.yes ? 'yes' : `NO (${c.legal.problems.join('; ')})`}`);
    }
    await page.evaluate((v) => range.look(false, v), view);
  }
  writeFileSync(join(folder, 'bases.json'), JSON.stringify(await page.evaluate(() => range.bases)));
  await browser.close();
}
await Promise.all(Array.from({ length: +flag('jobs', 3) }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) { const open = {}; await take(j, open).catch((e) => { console.log(`[${j.base} ${j.sky}] ${e.message.slice(0, 500)}`); process.exitCode = 1; return open.it?.close(); }); } }));
