// The last checks before a build is handed over, in a headless browser:
//   same      the same address opened twice gives the same picture, and so does playing from the start to that moment
//   buttons   every button of every scene pressed once: no error, nothing asked of the network
//   measure   "성능 재기" runs through and shows its table (shortened here; software rendering says nothing about speed)
// usage: node tools/check.mjs [same] [buttons] [measure] [--page=dist/index.html]
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = pathToFileURL(resolve(root, (process.argv.find((a) => a.startsWith('--page=')) || '--page=dist/index.html').slice(7)));
const want = process.argv.slice(2).filter((a) => !a.startsWith('--')), all = !want.length, does = (k) => all || want.includes(k);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
let bad = 0;
const fail = (m) => { bad++; console.log('FAIL', m); };
async function open(query, size = { width: 480, height: 270 }) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => fail(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') fail(`console error: ${m.text().slice(0, 300)}`); });
  page.on('request', (r) => { if (!/^(file|blob|data):/.test(r.url())) fail(`asked the network: ${r.url().slice(0, 100)}`); });
  await page.goto(`${PAGE}?${query}`);
  await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready === true, null, { timeout: 600000 });
  return page;
}
const shot = (page) => page.evaluate(() => { const L = window.__lookdev, gl = L.renderer.getContext(), a = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); L.advance(0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, a); return Array.from(a); });
const differ = (a, b) => { let n = 0, m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d) n++; if (d > m) m = d; } return { values: n, most: m }; };

if (does('same')) {
  const run = async (t) => {
    const p = await open(`scene=blast&t=${t}`), a = await shot(p); await p.close();
    const q = await open(`scene=blast&t=${t}`), b = await shot(q); await q.close();
    // from the start, drawing a picture every quarter second on the way
    const r = await open('scene=blast&t=0'); for (let i = 0, n = Math.round(t * 60); i < n; ) { const k = Math.min(15, n - i); await r.evaluate((s) => window.__lookdev.advance(s), k); i += k; }
    const c = await shot(r); await r.close();
    const d1 = differ(a, b), d2 = differ(a, c);
    console.log(`t=${t}: opened twice ${JSON.stringify(d1)}, played from the start ${JSON.stringify(d2)}`);
    if (d1.values || d2.values) fail(`t=${t} is not the same picture`);
  };
  await Promise.all([1.7, 4.6, 7.7, 11.6].map(run));
}
if (does('buttons')) {
  const page = await open('scene=blast', { width: 320, height: 180 });
  await page.evaluate(() => { document.querySelector('#ui button').click(); });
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
  const page = await open('scene=blast', { width: 240, height: 135 });
  await page.evaluate(() => { [...document.querySelectorAll('#ui button')].find((b) => /성능 재기/.test(b.textContent)).click(); });
  await page.waitForFunction(() => window.__lookdev.measure.result, null, { timeout: 300000 });
  console.log(await page.evaluate(() => document.getElementById('measure').textContent));
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exitCode = bad ? 1 : 0;
