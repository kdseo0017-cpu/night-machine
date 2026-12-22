// The last checks before a build is handed over, in a headless browser:
//   same      the same address opened twice gives the same picture, and so does playing from the start to that moment
//   buttons   every button of every scene pressed once: no error, nothing asked of the network
//   measure   the speed measurement runs through and shows its table (shortened here; software rendering says nothing about speed)
//   values    the baked numbers on the graphics card are the numbers in the files (needs python3 with Pillow)
//   weight    the most draw calls, triangles, lights and script time of every scene, high and low quality
// usage: node tools/check.mjs [same] [buttons] [measure] [values] [weight] [--page=dist/index.html]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = pathToFileURL(resolve(root, (process.argv.find((a) => a.startsWith('--page=')) || '--page=dist/index.html').slice(7)));
const BAKED = (process.argv.find((a) => a.startsWith('--baked=')) || '--baked=baked').slice(8);
const want = process.argv.slice(2).filter((a) => !a.startsWith('--')), all = !want.length, does = (k) => all || want.includes(k);
const launch = () => chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
let bad = 0;
const fail = (m) => { bad++; console.log('FAIL', m); };
async function open(query, size = { width: 480, height: 270 }) {
  const browser = await launch(), page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 }); // a browser of its own: pages of one browser share a single drawing process
  page.on('pageerror', (e) => fail(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') fail(`console error: ${m.text().slice(0, 300)}`); });
  page.on('request', (r) => { if (!/^(file|blob|data):/.test(r.url())) fail(`asked the network: ${r.url().slice(0, 100)}`); });
  await page.goto(`${PAGE}?${query}`);
  await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready === true, null, { timeout: 600000 });
  page.close = () => browser.close();
  return page;
}
const shot = (page) => page.evaluate(() => { const L = window.__lookdev, gl = L.view.renderer.getContext(), a = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); L.advance(0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, a); return Array.from(a); });
const differ = (a, b) => { let n = 0, m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d) n++; if (d > m) m = d; } return { values: n, most: m }; };

if (does('same')) {
  const run = async ([scene, t]) => {
    const p = await open(`scene=${scene}&t=${t}`), a = await shot(p); await p.close();
    // from the start, drawing a picture every half second on the way
    const r = await open(`scene=${scene}&t=0`); for (let i = 0, n = Math.round(t * 60); i < n; ) { const k = Math.min(30, n - i); await r.evaluate((s) => window.__lookdev.advance(s), k); i += k; }
    const c = await shot(r); await r.close();
    const d = differ(a, c);
    console.log(`${scene} t=${t}: opened there and played from the start ${JSON.stringify(d)}`);
    if (d.values) fail(`${scene} t=${t} is not the same picture`);
  };
  const jobs = [['come', 5], ['run', 9], ['lost', 19.5], ['host', 18.7], ['saved', 8], ['dawn', 9]];
  await Promise.all([0, 1, 2].map(async (k) => { for (let i = k; i < jobs.length; i += 3) await run(jobs[i]); }));
}
if (does('buttons')) {
  const page = await open('scene=come', { width: 320, height: 180 });
  const labels = () => page.evaluate(() => [...document.querySelectorAll('#ui button')].map((b) => b.textContent));
  const press = async (label) => { const ok = await page.evaluate((l) => { const b = [...document.querySelectorAll('#ui button')].find((x) => x.textContent === l); if (b) b.click(); return !!b; }, label); await page.waitForTimeout(250); return ok; };
  let count = 0; const done = new Set(), queue = await labels();
  for (const l of queue) {
    if (/접기|펼치기|성능 재기/.test(l) || done.has(l)) continue;
    if (!(await press(l))) continue;
    done.add(l); count++;
    for (const m of await labels()) if (!done.has(m) && !queue.includes(m) && !/접기|펼치기|성능 재기|계속/.test(m)) { if (await press(m)) { done.add(m); count++; } }
  }
  const err = await page.evaluate(() => document.getElementById('err').textContent);
  if (err) fail(`message on the page: ${err}`);
  console.log(`buttons pressed: ${count}`);
  await page.close();
}
if (does('measure')) {
  const page = await open('scene=come', { width: 240, height: 135 });
  await page.evaluate(() => { [...document.querySelectorAll('#ui button')].find((b) => /성능 재기/.test(b.textContent)).click(); });
  await page.waitForFunction(() => window.__lookdev.measure.result, null, { timeout: 300000 });
  console.log(await page.evaluate(() => document.getElementById('measure').textContent));
  await page.close();
}
if (does('values')) {
  // what lies on the graphics card must be the numbers in the files: no colour conversion, no gamma, no alpha handling
  const page = await open('scene=run&t=0', { width: 240, height: 135 });
  for (const name of ['lip', 'lie']) {
    const got = await page.evaluate((n) => { const L = window.__lookdev, rt = L.view.fields[n].target, px = new Uint8Array(rt.width * rt.height * 4); L.view.renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px); return { w: rt.width, h: rt.height, px: Array.from(px) }; }, name);
    for (let c = 0; c < 3; c++) {
      const raw = execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nsys.stdout.buffer.write(Image.open(sys.argv[1]).convert("L").tobytes())', resolve(root, `${BAKED}/${name}-${c}.avif`)], { maxBuffer: 1 << 28 });
      let sum = 0, bias = 0; for (let i = 0; i < raw.length; i++) { const d = got.px[i * 4 + c] - raw[i]; bias += d; sum += Math.abs(d); }
      console.log(`${name}-${c}: mean difference ${(sum / raw.length).toFixed(4)} of 255, bias ${(bias / raw.length).toFixed(4)}`);
      if (raw.length !== got.w * got.h || sum / raw.length > 0.6) fail('the values on the graphics card are not those of the file');
    }
  }
  await page.close();
}
if (does('weight')) {
  const jobs = Object.entries({ come: 14, run: 14, lost: 26, host: 26, saved: 13, dawn: 14 }).flatMap(([k, n]) => [[k, n, 'high'], [k, n, 'low']]), rows = {};
  await Promise.all([0, 1, 2].map(async (w) => {
    for (let j = w; j < jobs.length; j += 3) {
      const [k, n, ql] = jobs[j], page = await open(`scene=${k}&q=${ql}&t=0`, { width: 320, height: 180 }), most = {};
      for (let t = 0; t < n; t++) {
        const i = await page.evaluate(() => { const L = window.__lookdev; L.advance(60); return L.info(); });
        for (const q of ['drawCalls', 'triangles', 'lights', 'activeLights', 'shadowLights', 'textures', 'monsters', 'bakedMB']) most[q] = Math.max(most[q] || 0, i[q] || 0);
      }
      // the script's share of a frame: stepping the stage and filling the buffers, without the drawing itself
      most.scriptMs = await page.evaluate(() => { const L = window.__lookdev, t0 = performance.now(); for (let i = 0; i < 200; i++) { L.sim.step(); L.view.sync(L.sim.drawList(80)); } return Math.round((performance.now() - t0) / 2) / 100; });
      await page.close(); rows[`${k} ${ql}`] = JSON.stringify(most);
    }
  }));
  for (const [k, n, ql] of jobs) console.log(`${k} ${ql}: ${rows[`${k} ${ql}`]}`);
}
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exitCode = bad ? 1 : 0;
