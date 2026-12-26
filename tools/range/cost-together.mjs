/**
 * What the weapons on trial cost together (tools/range/TOGETHER.md): node tools/build.mjs together, then
 *
 *   node tools/range/cost-together.mjs [--scenes=none,late,all] [--quality=high] [--size=1680x1050] [--sky=night] [--jobs=2] [--at=2.4]
 *
 * Milliseconds are our own script's alone: nothing is really drawn (tools/look-rig.mjs), and there is mostly no graphics card
 * where this runs. Each scene is played twice and of each picture the shorter time counts; what is slow by chance drops out.
 * `effects` = only what the weapons do themselves; `picture` = everything, the crowd and the battle too.
 * `--at` names the functions of the pictures around that second.
 */
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rig } from '../look-rig.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const PAGE = resolve(root, flag('page', 'dist/together.html'));
const SKY = flag('sky', 'night');
const AT = +flag('at', -1);

async function open(scene, quality, size) {
  const [width, height] = size.split('x').map(Number);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] });
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.log(`[${scene}] ${e.message}`));
  await page.addInitScript(rig);
  await page.goto(`${pathToFileURL(PAGE)}#film`);
  await page.evaluate((o) => {
    bench.dry = true;
    document.getElementById('panel').hidden = true;
    range.set(o);
  }, { scene, quality, sky: SKY, crowd: 200 });
  // Every sheet is unpacked and every shader built before the first shot.
  await page.waitForFunction(() => { bench.step(0); return range.ready(); }, null, { timeout: 180000, polling: 100 });
  let links = -1;
  for (let still = 0; still < 6;) {
    const now = await page.evaluate(() => { for (let i = 0; i < 4; i++) bench.step(0); return bench.T.links; });
    still = now === links ? still + 1 : 0;
    links = now;
  }
  await page.evaluate(() => {
    range.start();
    range.centre();
    globalThis.spent = 0;
    for (const g of range.paint().fx.guests) for (const k of ['update', 'light', 'draw', 'adapt']) {
      const f = g[k];
      if (f) g[k] = function (...a) { const t = bench.real(); f.apply(this, a); spent += bench.real() - t; };
    }
    bench.live = true;
  });
  return { browser, page };
}

async function play(scene, quality, size) {
  const { browser, page } = await open(scene, quality, size);
  if (AT >= 0) {
    const cdp = await page.context().newCDPSession(page);
    const go = (n) => page.evaluate((n) => { for (let i = 0; i < n; i++) bench.step(1 / 60); }, n);
    await go(Math.round(AT * 60));
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
    await cdp.send('Profiler.start');
    await go(+flag('pictures', 20));
    const { profile: { nodes, samples, timeDeltas } } = await cdp.send('Profiler.stop');
    const of = new Map(nodes.map((q) => [q.id, q])), own = new Map();
    samples.forEach((id, i) => { const { functionName, lineNumber, columnNumber } = of.get(id).callFrame, k = `${functionName || '(anonymous)'}:${lineNumber}:${columnNumber}`; own.set(k, (own.get(k) ?? 0) + timeDeltas[i]); });
    console.log([...own].sort((p, q) => q[1] - p[1]).slice(0, 30).map(([k, t]) => `${(t / 1000 / +flag('pictures', 20)).toFixed(2)} ms ${k}`).join('\n'));
    await browser.close();
    return null;
  }
  const got = await page.evaluate(() => {
    const { T } = bench, out = [], full = {}, n = range.scenes[range.scene()] * 60;
    gc();
    for (let i = 0; i < n; i++) {
      const links = T.links, draws = T.draws;
      spent = 0;
      const t = bench.real();
      bench.step(1 / 60);
      out.push([bench.real() - t, spent, T.draws - draws, T.links - links]);
      for (const [k, v] of Object.entries(range.paint().fx.full)) full[k] = Math.max(full[k] ?? 0, v);
    }
    const { bakedMB } = range.painter();
    return { out, full, bakedMB, memory: bench.memory() };
  });
  await browser.close();
  return got;
}

const at = (all, share) => [...all].sort((p, q) => p - q)[Math.min(all.length - 1, Math.floor(all.length * share))];
const jobs = [];
for (const quality of flag('quality', 'high').split(',')) for (const size of flag('size', '1680x1050').split(',')) for (const scene of flag('scenes', 'none,rockets,autocannon,thermite,pulse,rail,light,two,late,all').split(',')) jobs.push([scene, quality, size]);
if (AT < 0) console.log(`${'scene'.padEnd(34)} effects ms: middle  99%  worst | picture ms: middle  99%  worst (at second) | draws middle most | shaders in play | sheets MB, all MB`);
await Promise.all(Array.from({ length: +flag('jobs', 1) }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const [a, b] = [await play(...job), AT >= 0 ? null : await play(...job)];
    if (!a || !b) continue;
    const both = a.out.map((p, i) => p.map((v, k) => (k < 2 ? Math.min(v, b.out[i][k]) : v)));
    const [ms, own, draws, links] = [0, 1, 2, 3].map((k) => both.map((p) => p[k]));
    const worst = Math.max(...ms), f = (v) => v.toFixed(1).padStart(5);
    console.log(`${job.join(' ').padEnd(34)} ${f(at(own, 0.5))} ${f(at(own, 0.99))} ${f(Math.max(...own))} | ${f(at(ms, 0.5))} ${f(at(ms, 0.99))} ${f(worst)} (${(ms.indexOf(worst) / 60).toFixed(1)}) | ${at(draws, 0.5)} ${Math.max(...draws)} | ${links.reduce((p, q) => p + q, 0)} | ${a.bakedMB.toFixed(1)}, ${a.memory.toFixed(0)} | fullest ${Object.entries(a.full).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ')}`);
  }
}));
