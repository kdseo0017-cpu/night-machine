// The checks before a build is handed over, in a headless browser, side by side (about a minute):
//   budget    the attack, the day, the drive and the steps, looked at every two seconds: draw calls <= 200, triangles <= 700,000
//   buttons   every tab, every entry of the showroom and every button pressed: no error, nothing asked of the network
//   measure   "measure speed" runs through and shows its table (software rendering says nothing about speed)
//   same      a moment looks the same when it is opened, and when the page played up to it
//   memory    scenes opened again and again: nothing is left behind on the graphics card
// usage: node tools/check.mjs [budget] [buttons] [measure] [same] [memory] [--page=dist/index.html]
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = pathToFileURL(resolve(root, (process.argv.find((a) => a.startsWith('--page=')) || '--page=dist/index.html').slice(7)));
const want = process.argv.slice(2).filter((a) => !a.startsWith('--')), does = (k) => !want.length || want.includes(k);
const CALLS = 200, TRIANGLES = 700000;
let bad = 0;
const fail = (m) => { bad++; console.log('FAIL', m); };
async function open(query, width = 480, height = 270) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => fail(`page error (${query}): ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') fail(`console error (${query}): ${m.text().slice(0, 300)}`); });
  page.on('request', (r) => { if (!/^(file|blob|data):/.test(r.url())) fail(`asked the network: ${r.url().slice(0, 100)}`); });
  await page.goto(`${PAGE}?${query}`);
  await page.waitForFunction(() => window.__kit?.ready, null, { timeout: 90000 });
  page.close = () => browser.close();
  return page;
}
async function budget() {
  const runs = [['scene=raid&tier=2', 48], ['scene=home&tier=2', 60], ['scene=drive', 30], ['scene=drive&night=1', 30], ['scene=steps&step=both', 8], ['scene=steps&step=c', 8]];
  for (let k = 0; k < runs.length; k += 2) await Promise.all(runs.slice(k, k + 2).map(async ([q, len]) => {
    const page = await open(`${q}&t=0`), most = {}, js = [];
    for (let t = 0; t < len; t += 2) {
      const i = await page.evaluate((s) => { const K = window.__kit; K.clock = s; const a = performance.now(); K.draw(s, 0); return { ...K.info(), js: performance.now() - a }; }, t + 0.5);
      for (const n of ['drawCalls', 'triangles', 'activeLights', 'shadowLights', 'textures', 'geometries', 'monsters']) most[n] = Math.max(most[n] || 0, i[n]);
      js.push(i.js); if (i.warnings.length) fail(`${q}: ${i.warnings.join(', ')}`);
    }
    js.sort((a, b) => a - b);
    console.log(`budget ${q}: ${most.drawCalls} calls, ${most.triangles.toLocaleString('en')} triangles, ${most.activeLights} lights (${most.shadowLights} with shadows), ${most.monsters} monsters, ${most.textures} textures, script ${js[js.length >> 1].toFixed(1)} ms (middle, this machine)`);
    if (most.drawCalls > CALLS) fail(`${q}: ${most.drawCalls} draw calls`);
    if (most.triangles > TRIANGLES) fail(`${q}: ${most.triangles} triangles`);
    await page.close();
  }));
}
async function buttons() {
  const page = await open('scene=home', 320, 180);
  const press = (l) => page.evaluate((x) => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent === x); if (b) b.click(); return !!b; }, l);
  const labels = (box) => page.evaluate((x) => [...document.querySelectorAll(`${x} button`)].map((b) => b.textContent), box);
  let n = 0;
  for (const tab of await labels('#tabs')) {
    if (tab.includes('성능')) continue;
    await press(tab); n++;
    if (tab.includes('전시실')) for (const l of await labels('#list')) { await press(l); n++; await page.waitForTimeout(120); }
    for (const l of await labels('#bar')) { if (await press(l)) n++; await page.waitForTimeout(120); if (l === '멈춤') await press('계속'); }
  }
  const err = await page.evaluate(() => document.getElementById('err').textContent);
  if (err) fail(`message on the page: ${err}`);
  console.log(`buttons: ${n} pressed`);
  await page.close();
}
async function measure() {
  const page = await open('scene=home', 240, 135);
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find((b) => /성능 재기/.test(b.textContent)).click());
  await page.waitForFunction(() => window.__kit.measure.result, null, { timeout: 90000 });
  const r = await page.evaluate(() => window.__kit.measure.result.rows);
  if (r.length !== 3 || r.some((x) => !(x.fps > 0))) fail('measure: no full table');
  console.log(`measure: table of ${r.length} lines`);
  await page.close();
}
async function same() {
  const shot = (page) => page.evaluate(() => { const gl = window.__kit.renderer.getContext(), a = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); window.__kit.advance(0); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, a); return Array.from(a); });
  for (const [q, t] of [['scene=raid', 20], ['scene=home', 35]]) {
    const p = await open(`${q}&t=${t}`), a = await shot(p); await p.close();
    const r = await open(`${q}&t=${t - 2}`); for (let i = 0; i < 8; i++) await r.evaluate(() => window.__kit.advance(15)); const b = await shot(r); await r.close();
    let most = 0, off = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > 2) off++; if (d > most) most = d; }
    console.log(`same ${q}&t=${t}: ${off} of ${a.length} values differ, most ${most}`);
    if (off > a.length * 0.001) fail(`${q}&t=${t} depends on what was shown before`);
  }
}
async function memory() {
  const page = await open('scene=home', 320, 180), at = () => page.evaluate(() => { const i = window.__kit.info(); return [i.geometries, i.textures]; });
  const round = async () => { for (const s of ['show', 'raid', 'steps', 'drive', 'home']) { await page.evaluate((x) => { window.__kit.open(x); window.__kit.advance(1); }, s); } };
  await round(); const a = await at(); await round(); await round(); const b = await at();
  console.log(`memory: geometries, textures ${a} -> ${b} after two more rounds of all scenes`);
  if (b[0] > a[0] + 4 || b[1] > a[1] + 4) fail('something is left behind');
  await page.close();
}
await Promise.all([does('budget') && budget(), (async () => { if (does('buttons')) await buttons(); if (does('memory')) await memory(); })(), (async () => { if (does('measure')) await measure(); if (does('same')) await same(); })()]);
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exitCode = bad ? 1 : 0;
