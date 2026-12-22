// The last checks before a build is handed over, in a headless browser:
//   same      the same address opened twice gives the same picture, and so does playing from the start to that moment
//   buttons   every button of every scene pressed once: no error, nothing asked of the network
//   measure   "성능 재기" runs through and shows its table (shortened here; software rendering says nothing about speed)
//   values    the baked numbers on the graphics card are the numbers in the files (needs python3 with Pillow)
//   weight    draw calls, triangles, full-screen passes and lights with the stages added one by one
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
const CHANNELS = [{ texA: [0, 1, 2, 3], texB: [4, 5, 6, 7] }, { texA: [0, 1, 2, 3], texB: [4, 6] }]; // as in src/view/baked.js: fire, dust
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
if (does('values')) {
  // what lies on the graphics card must be the numbers in the files: no colour conversion, no gamma, no alpha handling
  const page = await open('scene=blast&t=0', { width: 240, height: 135 });
  for (const [bake, key, ch] of [['hero', 'texA', 0], ['hero', 'texB', 2], ['near', 'texB', 0], ['far', 'texB', 1]]) {
    const got = await page.evaluate(([name, k, c]) => {
      const L = window.__lookdev, b = L.view.blast.bakes[name], rt = b[`${k}Target`], w = rt.width, h = rt.height, layer = Math.floor(b.n / 2), px = new Uint8Array(w * h * 4);
      const gl = L.renderer.getContext(), P = L.renderer.properties.get(rt.texture), fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, P.__webglTexture, 0, layer);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); L.renderer.resetState();
      const one = new Array(w * h); for (let i = 0; i < w * h; i++) one[i] = px[i * 4 + c];
      return { w, h, layer, one };
    }, [bake, key, ch]);
    const index = JSON.parse(readFileSync(resolve(root, `${BAKED}/${bake}.json`), 'utf8')), fileCh = CHANNELS[index.dust ? 1 : 0][key][ch], cell = got.layer % (index.cols * index.cols);
    const file = index.pages.find((p) => p.ch === fileCh && p.page === Math.floor(got.layer / (index.cols * index.cols))).file;
    const x = (cell % index.cols) * got.w, y = Math.floor(cell / index.cols) * got.h;
    const raw = execFileSync('python3', ['-c', `import sys\nfrom PIL import Image\nsys.stdout.buffer.write(Image.open(sys.argv[1]).convert('L').crop((${x},${y},${x + got.w},${y + got.h})).tobytes())`, resolve(root, BAKED, file)], { maxBuffer: 1 << 28 });
    let sum = 0, most = 0, bias = 0; for (let i = 0; i < raw.length; i++) { const d = got.one[i] - raw[i]; bias += d; sum += Math.abs(d); most = Math.max(most, Math.abs(d)); }
    console.log(`${bake} ${key}.${'rgba'[ch]} (${file}, moment ${got.layer}): mean difference ${(sum / raw.length).toFixed(4)} of 255, bias ${(bias / raw.length).toFixed(4)}, most ${most}`);
    if (sum / raw.length > 0.6 || Math.abs(bias / raw.length) > 0.3) fail('the values on the graphics card are not those of the file');
  }
  await page.close();
}
if (does('weight')) {
  // the numbers of the pictures at the busiest moments, with the stages added one by one
  const steps = [['all off', 'fire=0&air=0&cam=0&dirt=0'], ['+ stage 1', 'air=0&cam=0&dirt=0'], ['+ stage 2', 'cam=0&dirt=0'], ['+ stage 3', 'dirt=0'], ['all on', ''], ['all on, q=low', 'q=low']];
  const out = await Promise.all(steps.map(async ([name, q]) => {
    const page = await open(`scene=blast&${q}`, { width: 480, height: 270 }), most = {};
    for (let t = 0; t < 10; t += 0.5) {
      const i = await page.evaluate(() => { window.__lookdev.advance(30); return window.__lookdev.info(); });
      for (const k of ['drawCalls', 'triangles', 'postPasses', 'activeLights', 'shadowLights', 'textures', 'monsters', 'bakedMB']) most[k] = Math.max(most[k] || 0, i[k] || 0);
    }
    await page.close();
    return `${name}: ${JSON.stringify(most)}`;
  }));
  for (const l of out) console.log(l);
}
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exitCode = bad ? 1 : 0;
