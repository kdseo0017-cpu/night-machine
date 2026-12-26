/**
 * What one picture of the whole base costs: node tools/build.mjs greatbase, then node tools/range/greatbase/cost.mjs [--bases=...] [--look=2,2 = only these pictures, looked into] [--why = what the two dearest pictures spend it on]
 * Milliseconds are our own script's alone (simulation, crowd, weapons, scene): nothing is drawn, and there is mostly no graphics
 * card where this runs. Three seconds and a half of battle, played twice; of each picture the shorter time counts.
 */
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rig } from '../../look-rig.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const page0 = pathToFileURL(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'dist', 'greatbase.html'));
const bases = (process.argv.find((a) => a.startsWith('--bases=')) ?? '--bases=battleship').slice(8).split(',');

/** `worst` = the number of a picture to look into: what our own script did in it, function by function. */
async function play(base, worst = -1) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => { console.log(`[${base}] ${e.message}`); process.exitCode = 1; });
  await page.addInitScript(rig);
  await page.goto(`${page0}`);
  await page.evaluate((base) => { bench.dry = true; range.set({ base, sky: 'night', pixels: 320 * 180 }); }, base);
  await page.waitForFunction(() => { bench.step(0); return range.ready(); }, null, { timeout: 60000, polling: 100 });
  if (worst >= 0) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await page.evaluate((n) => { for (let i = 0; i < 140; i++) bench.blind(1 / 20); for (let i = 0; i < 40; i++) bench.step(0); for (let i = 0; i < n; i++) bench.step(1 / 60); }, worst);
    await cdp.send('Profiler.start');
    const ms = await page.evaluate(() => { const t = bench.real(); bench.step(1 / 60); return bench.real() - t; });
    const { profile } = await cdp.send('Profiler.stop');
    await browser.close();
    const by = new Map(profile.nodes.map((n) => [n.id, n])), own = new Map(), whole = new Map(), up = new Map();
    for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
    profile.samples.forEach((id, i) => {
      const t = (profile.timeDeltas[i] ?? 0) / 1000, seen = new Set();
      for (let at = id, first = true; at !== undefined; at = up.get(at), first = false) { const name = by.get(at).callFrame.functionName || '(no name)'; if (first) own.set(name, (own.get(name) ?? 0) + t); if (!seen.has(name)) { seen.add(name); whole.set(name, (whole.get(name) ?? 0) + t); } }
    });
    const top = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ');
    console.log(`  picture ${worst}: ${ms.toFixed(0)} ms\n  alone: ${top(own)}\n  with all they call: ${top(whole)}`);
    return;
  }
  const got = await page.evaluate(() => {
    for (let i = 0; i < 140; i++) bench.blind(1 / 20);
    // The painter builds its shaders in the first pictures, those of all weapons in one of them: a pause at the start, not in the fight.
    const first = [];
    for (let i = 0; i < 40; i++) { const t = bench.real(); bench.step(0); first.push(bench.real() - t); }
    const out = [];
    for (let i = 0; i < 210; i++) { const t = bench.real(); bench.step(1 / 60); out.push(bench.real() - t); }
    return { out, first: Math.max(...first), ...range.painter(), monsters: range.board().b.monsters.length };
  });
  await browser.close();
  return got;
}
const look = process.argv.find((a) => a.startsWith('--look='));
for (const base of bases) {
  if (look) { for (const n of look.slice(7).split(',')) await play(base, +n); continue; }
  const [a, b] = [await play(base), await play(base)];
  const ms = a.out.map((t, i) => Math.min(t, b.out[i])).sort((p, q) => p - q), of = (k) => ms[Math.floor(k * (ms.length - 1))].toFixed(1);
  console.log(`${base}: middle ${of(0.5)} ms, slowest of twenty ${of(0.95)} ms, worst ${of(1)} ms; draws ${a.drawCalls} triangles ${a.triangles} monsters ${a.monsters}; once, before the fight: ${Math.min(a.first, b.first).toFixed(0)} ms`);
  const both = a.out.map((t, i) => [Math.min(t, b.out[i]), i]).sort((p, q) => q[0] - p[0]);
  console.log(`  dearest pictures: ${both.slice(0, 8).map(([t, i]) => `number ${i} ${t.toFixed(0)} ms`).join(', ')}`);
  if (process.argv.includes('--why')) for (const [, i] of both.slice(0, 2)) await play(base, i);
}
