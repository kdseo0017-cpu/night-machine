/**
 * What one picture of the whole base costs: node tools/build.mjs greatbase, then node tools/range/greatbase/cost.mjs [--bases=...]
 * Milliseconds are our own script's alone (simulation, crowd, weapons, scene): nothing is drawn, and there is mostly no graphics
 * card where this runs. Three seconds and a half of battle, played twice; of each picture the shorter time counts.
 */
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rig } from '../../look-rig.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const page0 = pathToFileURL(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'dist', 'greatbase.html'));
const bases = (process.argv.find((a) => a.startsWith('--bases=')) ?? '--bases=keep,ship,star,convoy').slice(8).split(',');

async function play(base) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => { console.log(`[${base}] ${e.message}`); process.exitCode = 1; });
  await page.addInitScript(rig);
  await page.goto(`${page0}`);
  await page.evaluate((base) => { bench.dry = true; range.set({ base, sky: 'night', pixels: 320 * 180 }); }, base);
  await page.waitForFunction(() => { bench.step(0); return range.ready(); }, null, { timeout: 60000, polling: 100 });
  const got = await page.evaluate(() => {
    for (let i = 0; i < 140; i++) bench.blind(1 / 20);
    for (let i = 0; i < 8; i++) bench.step(0);
    const out = [];
    for (let i = 0; i < 210; i++) { const t = bench.real(); bench.step(1 / 60); out.push(bench.real() - t); }
    return { out, ...range.painter(), monsters: range.board().b.monsters.length };
  });
  await browser.close();
  return got;
}
for (const base of bases) {
  const [a, b] = [await play(base), await play(base)];
  const ms = a.out.map((t, i) => Math.min(t, b.out[i])).sort((p, q) => p - q), of = (k) => ms[Math.floor(k * (ms.length - 1))].toFixed(1);
  console.log(`${base}: middle ${of(0.5)} ms, slowest of twenty ${of(0.95)} ms, worst ${of(1)} ms; draws ${a.drawCalls} triangles ${a.triangles} monsters ${a.monsters}`);
}
