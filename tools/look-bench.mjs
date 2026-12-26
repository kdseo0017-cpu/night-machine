/**
 * Measures what a picture of the look costs, and proves that a cheaper one looks the same (by hand, needs Playwright).
 *
 *   node tools/build.mjs tools && node dist/tools/look-scenes.mjs      the scenes, once
 *   node tools/build.mjs bench                                         the page: dist/look-bench.html
 *   node tools/look-bench.mjs count [options]     draw calls, triangles, passes, uploads, memory, shaders built during play,
 *                                                 our own script's time and garbage per picture
 *   node tools/look-bench.mjs time [options]      milliseconds to a finished picture, on this machine
 *   node tools/look-bench.mjs shoot <folder> [options]    pictures of each scene at fixed moments
 *   node tools/look-bench.mjs pause [options]     whether the card rests in a pause, and wakes for every change
 *   node tools/look-bench.mjs stutter [options]   a raid from the first monster on (--seconds=45, --at=12.3 names the functions of 6 pictures there): the pictures whose script takes
 *                                                 longest, and what is built and sent in them. It is played twice, and of
 *                                                 each picture the shorter time counts: what is slow by chance drops out
 *   node tools/look-bench.mjs parts [options]     --seconds=10 of play: our own script's time in each part of a picture, the middle, the slowest of
 *                                                 twenty and of a hundred. Played three times, the shortest time of each picture counts.
 *                                                 --wreck: a wall falls every two thirds of a second; --slowest: the parts of the twelve slowest pictures
 *   node tools/look-bench.mjs diff <before> <after> [folder]   compares two such folders, pixel by pixel
 *
 *   --page=dist/look-bench.html  --scenes=day,night,...  --size=1680x900  --quality=high|low|light  --speed=1  --jobs=2
 *
 * The clock of the page stands under the script's control and chance is seeded: the same page draws the same picture, bit
 * for bit. There is mostly no graphics card where this runs, so milliseconds only compare two pages on one machine.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync, inflateSync, crc32 } from 'node:zlib';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const words = args.filter((a) => !a.startsWith('--'));
const flag = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const PAGE = resolve(root, flag('page', 'dist/look-bench.html'));
const FOLDER = resolve(root, flag('folder', 'dist/bench'));
const SCENES = flag('scenes', 'day,night,raid40,raid200,four,drive').split(',');
const [W, H] = flag('size', '1680x900').split('x').map(Number);
const QUALITY = flag('quality', 'high');
const SPEED = +flag('speed', 1);
const JOBS = +flag('jobs', 2);
/** Tiles from top to bottom of the picture. */
const viewOf = (scene) => VIEW[scene] ?? (scene.startsWith('great-nine') ? 45 : scene.startsWith('great') ? 30 : 20);
const VIEW = { day: 20, night: 20, raid40: 20, raid200: 22, four: 26, drive: 20 };

/** Megabytes of fire and smoke that are there once all of it is loaded, a little less. */
const BAKED = { high: 45.6, low: 16.1, light: 16.1 };

/** Runs before the page's own script: the clock, chance, and a tally of all that is asked of the graphics card. */
function rig() {
  const real = performance.now.bind(performance);
  let clock = 1000, seed = 1, nth = 0, since = 0;
  // Every picture has its own chance: what else asks for some between two pictures changes nothing.
  const next = (dt) => { clock += dt * 1000; since = real(); seed = ++nth * 7919; };
  // Within a picture the clock stands, too; `live` lets it run there, for what the game spreads over pictures by the time it takes.
  performance.now = () => (bench.live ? clock + real() - since : clock);
  Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  globalThis.requestAnimationFrame = () => 0;
  // The sounds follow a clock of their own and ask for chance, too.
  delete globalThis.AudioContext;
  const P = WebGL2RenderingContext.prototype;
  const own = {};
  const T = { draws: 0, tris: 0, passes: [], links: 0, uniforms: 0, buffer: 0, texture: 0, binds: 0, made: 0 };
  const B = (globalThis.bench = { real, T, dry: false, quick: true, live: false, step: (dt) => { next(dt); nightMachine.film(dt); }, blind: (dt) => { next(dt); nightMachine.film(dt, true); } });
  const wrap = (name, before) => { const f = (own[name] = P[name]); P[name] = function (...a) { return before.call(this, a) === false ? undefined : f.apply(this, a); }; };
  let to = 'page', view = [0, 0, 0, 0], ids = new WeakMap(), n = 0;
  const pass = (tris) => {
    let p = T.passes[T.passes.length - 1];
    if (!p || p.to !== to) T.passes.push((p = { to, w: view[2], h: view[3], draws: 0, tris: 0 }));
    p.draws++; p.tris += tris;
  };
  const draw = (count, copies) => { T.draws++; const t = (count / 3) * copies; T.tris += t; pass(t); return !B.dry; };
  wrap('drawElements', ([, c]) => draw(c, 1));
  wrap('drawArrays', ([, , c]) => draw(c, 1));
  wrap('drawElementsInstanced', ([, c, , , k]) => draw(c, k));
  wrap('drawArraysInstanced', ([, , c, k]) => draw(c, k));
  wrap('blitFramebuffer', function (a) { T.passes.push({ to: 'resolve', w: a[2], h: a[3], draws: 0, tris: 0 }); return !B.dry; });
  wrap('bindFramebuffer', ([, f]) => { T.binds++; if (!f) to = 'page'; else { if (!ids.has(f)) ids.set(f, `target ${++n}`); to = ids.get(f); } });
  wrap('viewport', (a) => { view = a; });
  wrap('linkProgram', () => { T.links++; });
  for (const k of ['1f', '1i', '1fv', '1iv', '2f', '2fv', '3f', '3fv', '4f', '4fv', 'Matrix3fv', 'Matrix4fv']) wrap(`uniform${k}`, () => { T.uniforms++; });
  wrap('bufferData', ([, d]) => { T.buffer += typeof d === 'number' ? 0 : d?.byteLength ?? 0; T.made++; });
  wrap('bufferSubData', ([, , d, , len]) => { T.buffer += len ? len * d.BYTES_PER_ELEMENT : d.byteLength; });
  // ---- the time of each draw call: after it one pixel is read back, which only works once it is done
  const names = new Map(), of = new Map(); let program = null;
  wrap('shaderSource', ([sh, src]) => { names.set(sh, `${/SHADER_TYPE (\w+)/.exec(src)?.[1] ?? '?'} ${/SHADER_NAME (\w+)/.exec(src)?.[1] ?? ''}`); });
  wrap('attachShader', ([p, sh]) => { of.set(p, names.get(sh)); });
  wrap('useProgram', ([p]) => { program = p; });
  B.split = null;
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'blitFramebuffer']) {
    const f = P[name];
    P[name] = function (...a) {
      if (!B.split) return f.apply(this, a);
      const t = real();
      f.apply(this, a);
      const was = this.getParameter(this.DRAW_FRAMEBUFFER_BINDING), read = this.getParameter(this.READ_FRAMEBUFFER_BINDING);
      if (!B.dot) {
        const r = this.createRenderbuffer();
        B.dot = this.createFramebuffer();
        own.bindRenderbuffer.call(this, this.RENDERBUFFER, r);
        own.renderbufferStorage.call(this, this.RENDERBUFFER, this.RGBA8, 1, 1);
        own.bindFramebuffer.call(this, this.FRAMEBUFFER, B.dot);
        this.framebufferRenderbuffer(this.FRAMEBUFFER, this.COLOR_ATTACHMENT0, this.RENDERBUFFER, r);
      }
      own.bindFramebuffer.call(this, this.FRAMEBUFFER, B.dot);
      this.clear(this.COLOR_BUFFER_BIT);
      this.bindBuffer(this.PIXEL_PACK_BUFFER, null);
      this.readPixels(0, 0, 1, 1, this.RGBA, this.UNSIGNED_BYTE, new Uint8Array(4));
      own.bindFramebuffer.call(this, this.DRAW_FRAMEBUFFER, was);
      own.bindFramebuffer.call(this, this.READ_FRAMEBUFFER, read);
      const k = `${to} ${view[2]}x${view[3]} | ${name === 'blitFramebuffer' ? 'resolve' : `${of.get(program)} n${a[1]}${name.endsWith('Instanced') ? ` x${a[a.length - 1]}` : ''}`}`;
      B.split[k] = (B.split[k] ?? 0) + real() - t;
    };
  }
  // ---- memory: what is stored for each texture and each buffer of a target
  const size = { [0x8814]: 16, [0x881a]: 8, [0x8c3a]: 4, [0x8058]: 4, [0x8c43]: 4, [0x81a6]: 4, [0x8cac]: 4, [0x88f0]: 4, [0x8229]: 1, [0x822b]: 2, [0x1908]: 4, [0x8c41]: 4, [0x81a5]: 2 };
  const kept = new Map(), bound = {}; let unit = 0, rb = null;
  wrap('activeTexture', ([u]) => { unit = u; });
  wrap('bindTexture', ([k, t]) => { bound[`${unit} ${k}`] = t; });
  const note = (k, w, h, d, f, levels) => { const t = bound[`${unit} ${k}`]; if (t) kept.set(t, w * h * d * (size[f] ?? 4) * (levels > 1 ? 4 / 3 : 1)); };
  wrap('texStorage2D', ([k, levels, f, w, h]) => note(k, w, h, 1, f, levels));
  wrap('texStorage3D', ([k, levels, f, w, h, d]) => note(k, w, h, d, f, levels));
  wrap('texImage2D', (a) => { if (a.length >= 9 && a[1] === 0) note(a[0], a[3], a[4], 1, a[2], 1); if (a[8]?.byteLength) T.texture += a[8].byteLength; });
  wrap('texSubImage2D', (a) => { T.texture += a.length >= 9 ? a[8]?.byteLength ?? a[4] * a[5] * 4 : 0; });
  wrap('deleteTexture', ([t]) => { kept.delete(t); });
  wrap('bindRenderbuffer', ([, r]) => { rb = r; });
  wrap('renderbufferStorage', ([, f, w, h]) => { kept.set(rb, w * h * (size[f] ?? 4)); });
  wrap('renderbufferStorageMultisample', ([, s, f, w, h]) => { kept.set(rb, Math.max(1, s) * w * h * (size[f] ?? 4)); });
  wrap('deleteRenderbuffer', ([r]) => { kept.delete(r); });
  B.memory = () => [...kept.values()].reduce((a, b) => a + b, 0) / 1e6;
  B.largest = () => [...kept.entries()].map(([k, v]) => `${k instanceof WebGLTexture ? 'texture' : 'buffer'} ${(v / 1e6).toFixed(1)}`).sort((a, b) => b.split(' ')[1] - a.split(' ')[1]).slice(0, 12);
  B.programs = [];
  B.reset = () => Object.assign(T, { draws: 0, tris: 0, passes: [], links: 0, uniforms: 0, buffer: 0, texture: 0, binds: 0, made: 0 });
  B.gl = () => (B.gl_ ??= [...document.querySelectorAll('canvas')].find((c) => c.getContext('webgl2')).getContext('webgl2'));
  B.wait = () => { const gl = B.gl(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };
}

const launch = () => chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });

/** A page with a scene, `warm` seconds after its save, every shader built. */
async function open(browser, scene, warm = 1.5, dry = false) {
  const file = join(FOLDER, `${scene}.json`);
  if (!existsSync(file)) throw new Error(`no ${file}: node tools/build.mjs tools && node dist/tools/look-scenes.mjs`);
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log(`[${scene}] ${e.message}`));
  page.on('console', (m) => (m.type() === 'error' || args.includes('--warn')) && console.log(`[${scene}] ${m.text()}`));
  await page.addInitScript(([slot, options]) => { localStorage.setItem('night-machine-save', slot); localStorage.setItem('night-machine-options', options); }, [readFileSync(file, 'utf8'), JSON.stringify({ muted: true, painter: 'look', quality: QUALITY, calmFlash: false })]);
  await page.addInitScript(rig);
  if (args.includes('--slow')) await page.addInitScript(() => { bench.quick = false; });
  await page.goto(`${pathToFileURL(PAGE)}#dev`);
  // Until the scene stands nothing is really drawn: only the shaders are built and the pictures loaded.
  await page.evaluate(() => { bench.dry = bench.quick; bench.step(0); document.getElementById('goOn').click(); bench.step(0); });
  // Not one picture is drawn while the fires are loaded: how long that takes is chance, and every picture asks for random numbers.
  await page.waitForFunction((all) => nightMachine.painter().bakedMB > all, BAKED[QUALITY], { timeout: 60000, polling: 250 });
  if (args.includes('--errors')) await page.evaluate(() => { const f = bench.step; let n = 0; bench.step = (dt) => { f(dt); n++; const e = bench.gl().getError(); if (e) console.error(`picture ${n}: error ${e}`); }; });
  await page.evaluate(([view, warm, speed, dry]) => {
    // Every set of shaders gets its turn while nothing moves.
    for (let i = 0; i < 40; i++) bench.step(0);
    const { deck, joined } = nightMachine.world().state.battle, all = [deck, ...joined];
    const mid = (k) => (Math.min(...all.map((m) => m[k])) + Math.max(...all.map((m) => m[k])) + deck.size) / 2 - deck[k];
    nightMachine.look(view, mid('x'), mid('y'));
    document.getElementById('pause').click();
    if (speed > 1) document.querySelector(`[data-speed="${speed}"]`).click();
    const n = Math.round(warm * 30);
    for (let i = 0; i < n; i++) {
      // What still burns is there after a few pictures, and the last ones are drawn.
      bench.dry = dry || (bench.quick && i < n - 2);
      (i < n - 6 ? bench.blind : bench.step)(1 / 30);
    }
  }, [viewOf(scene), warm, SPEED, dry]);
  return page;
}

/** Runs `each` for every scene, JOBS browsers side by side. */
async function all(each) {
  const left = [...SCENES], out = {};
  await Promise.all(Array.from({ length: Math.min(JOBS, left.length) }, async () => {
    const browser = await launch();
    for (let s = left.shift(); s; s = left.shift()) out[s] = await each(browser, s);
    await browser.close();
  }));
  return SCENES.map((s) => [s, out[s]]);
}

// ---- pictures as files, without a library

function writePng(file, w, h, rgb) {
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(b) >>> 0); return Buffer.concat([len, b, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 3 })), chunk('IEND', Buffer.alloc(0))]));
}
/** Reads what writePng wrote. */
function readPng(file) {
  const b = readFileSync(file), w = b.readUInt32BE(16), h = b.readUInt32BE(20), parts = [];
  for (let at = 8; at < b.length; ) { const len = b.readUInt32BE(at); if (b.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(b.subarray(at + 8, at + 8 + len)); at += len + 12; }
  const raw = inflateSync(Buffer.concat(parts)), rgb = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) raw.copy(rgb, y * w * 3, y * (w * 3 + 1) + 1, (y + 1) * (w * 3 + 1));
  return { w, h, rgb };
}

async function count() {
  const rows = await all(async (browser, scene) => {
    const page = await open(browser, scene, 1.5, true);
    const cdp = await page.context().newCDPSession(page);
    const card = await page.evaluate(() => {
      bench.reset();
      const n = 30, most = { draws: 0, tris: 0 };
      let first;
      for (let i = 0; i < n; i++) {
        const d = bench.T.draws, t = bench.T.tris;
        bench.step(1 / 60);
        if (i === 0) first = structuredClone(bench.T.passes);
        most.draws = Math.max(most.draws, bench.T.draws - d); most.tris = Math.max(most.tris, bench.T.tris - t);
      }
      const T = bench.T;
      return { draws: T.draws / n, tris: T.tris / n, most, links: T.links, uniforms: T.uniforms / n, bufferKB: T.buffer / n / 1000, textureKB: T.texture / n / 1000, binds: T.binds / n, memory: bench.memory(), largest: bench.largest(), passes: first, painter: nightMachine.painter() };
    });
    // The script alone: nothing is drawn, so that the drawing does not take the processor from it.
    const script = () => page.evaluate(() => { bench.dry = true; const t = []; for (let i = 0; i < 180; i++) { const a = bench.real(); bench.step(1 / 60); t.push(bench.real() - a); } bench.wait(); t.sort((a, b) => a - b); const at = (k) => t[Math.min(t.length - 1, Math.floor(k * t.length))]; return { mid: at(0.5), p95: at(0.95), p99: at(0.99), most: at(1) }; });
    await script();
    const js = await script();
    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await page.evaluate(() => { for (let i = 0; i < 60; i++) bench.step(1 / 60); });
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    let garbage = 0;
    const by = new Map();
    (function walk(node) { garbage += node.selfSize; const k = `${node.callFrame.functionName || '(anonymous)'}:${node.callFrame.lineNumber}`; by.set(k, (by.get(k) ?? 0) + node.selfSize); node.children.forEach(walk); })(profile.head);
    let hot = [], wholes = [];
    if (args.includes('--profile')) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
      await cdp.send('Profiler.start');
      await script();
      const { profile: p } = await cdp.send('Profiler.stop');
      const self = new Map(), dt = p.timeDeltas, idx = new Map(p.nodes.map((q) => [q.id, q]));
      p.samples.forEach((id, i) => { const { callFrame: c } = idx.get(id), k = `${c.functionName || '(anonymous)'}:${c.lineNumber}`; self.set(k, (self.get(k) ?? 0) + dt[i]); });
      // Each function once per branch, so that one that calls itself is not counted twice.
      const own = new Map(), whole = new Map();
      p.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + dt[i]));
      const walk = (q, above) => { const k = `${q.callFrame.functionName || '(anonymous)'}:${q.callFrame.lineNumber}`, inner = new Set(above).add(k); let t = own.get(q.id) ?? 0; for (const c of q.children ?? []) t += walk(idx.get(c), inner); if (!above.has(k)) whole.set(k, (whole.get(k) ?? 0) + t); return t; };
      walk(p.nodes[0], new Set());
      // --under=update:59000 or --under=hud: only what that function calls.
      const under = flag('under', '');
      if (under) { whole.clear(); const find = (q) => { const k = `${q.callFrame.functionName}:${q.callFrame.lineNumber}`; if (k === under || q.callFrame.functionName === under) walk(q, new Set()); else for (const c of q.children ?? []) find(idx.get(c)); }; find(p.nodes[0]); }
      wholes = [...whole].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, v]) => `${k} ${(v / 180 / 1000).toFixed(3)}`);
      hot = [...self].sort((a, b) => b[1] - a[1]).slice(0, 28).map(([k, v]) => `${k} ${(v / 180 / 1000).toFixed(3)}`);
    }
    await page.close();
    return { ...card, js, garbageKB: garbage / 60 / 1000, garbageBy: [...by].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / 60 / 1000).toFixed(1)}`), hot, wholes };
  });
  for (const [scene, r] of rows) {
    console.log(`\n${scene}  ${QUALITY} ${W}x${H}: ${r.draws.toFixed(0)} draws (most ${r.most.draws}), ${(r.tris / 1e3).toFixed(0)}k triangles, ${r.passes.length} passes, ${r.uniforms.toFixed(0)} uniforms, ${r.binds.toFixed(0)} target switches, upload ${r.bufferKB.toFixed(0)}+${r.textureKB.toFixed(0)} KB, memory ${r.memory.toFixed(0)} MB, ${r.links} shaders built, ${r.painter.programs} in all; script ${r.js.mid.toFixed(1)} ms (95%: ${r.js.p95.toFixed(1)}, 99%: ${r.js.p99.toFixed(1)}, most ${r.js.most.toFixed(1)}), garbage ${r.garbageKB.toFixed(0)} KB`);
    if (args.includes('--long')) {
      console.log(`  passes: ${r.passes.map((p) => `${p.to} ${p.w}x${p.h} ${p.draws}d ${(p.tris / 1e3).toFixed(0)}k`).join(' | ')}`);
      console.log(`  largest MB: ${r.largest.join(', ')}`);
      console.log(`  garbage KB: ${r.garbageBy.join(', ')}`);
    }
    if (r.hot.length > 0) console.log(`  script ms: ${r.hot.join(', ')}\n  with all they call: ${r.wholes.join(', ')}`);
  }
  const out = flag('out', '');
  if (out) writeFileSync(resolve(out), JSON.stringify(Object.fromEntries(rows)));
}

async function time() {
  const N = +flag('n', 12);
  await all(async (browser, scene) => {
    const page = await open(browser, scene);
    const t = await page.evaluate((n) => { const t = []; bench.wait(); for (let i = 0; i < n; i++) { const a = bench.real(); bench.step(1 / 60); bench.wait(); t.push(bench.real() - a); } return t.sort((a, b) => a - b); }, N);
    if (args.includes('--split')) {
      const by = await page.evaluate(() => { bench.split = {}; for (let i = 0; i < 2; i++) bench.step(1 / 60); return bench.split; });
      console.log(`${scene}: ${Object.values(by).reduce((a, b) => a + b, 0) / 2} ms\n${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => `   ${(v / 2).toFixed(1)}  ${k}`).join('\n')}`);
    }
    await page.close();
    console.log(`${scene}  ${QUALITY} ${W}x${H}: ${t[Math.floor(t.length / 2)].toFixed(0)} ms (least ${t[0].toFixed(0)}, most ${t[t.length - 1].toFixed(0)})`);
  });

}

async function shoot(folder) {
  mkdirSync(folder, { recursive: true });
  /** Seconds after the save. Between them only the game goes on; the last pictures before each are drawn. */
  const moments = flag('at', '1.5,4').split(',').map(Number);
  await all(async (browser, scene) => {
    const page = await open(browser, scene, moments[0]);
    let now = moments[0];
    for (const at of moments) {
      const text = await page.evaluate(([gone]) => {
        const n = Math.round(gone * 30);
        for (let i = 0; i < n; i++) { bench.dry = bench.quick && i < n - 2; (i < n - 6 ? bench.blind : bench.step)(1 / 30); }
        bench.dry = false;
        bench.step(1 / 60);
        const gl = bench.gl(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
        // The buttons' portraits are read back in their own time, into a buffer that may still be bound.
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const rgb = new Uint8Array(w * h * 3);
        for (let y = 0; y < h; y++) for (let x = 0, i = (h - 1 - y) * w * 4, o = y * w * 3; x < w; x++, i += 4, o += 3) { rgb[o] = px[i]; rgb[o + 1] = px[i + 1]; rgb[o + 2] = px[i + 2]; }
        let s = '';
        for (let i = 0; i < rgb.length; i += 32768) s += String.fromCharCode(...rgb.subarray(i, i + 32768));
        return { w, h, data: btoa(s), hash: nightMachine.hash(), lost: gl.isContextLost(), error: gl.getError() };
      }, [at - now]);
      now = at;
      writePng(join(folder, `${scene}-${at}-${QUALITY}-${W}x${H}.png`), text.w, text.h, Buffer.from(text.data, 'base64'));
      console.log(`${scene} at ${at} s: world ${text.hash}${text.lost || text.error ? `, lost ${text.lost}, error ${text.error}` : ''}`);
    }
    await page.close();
  });
}

async function stutter() {
  const seconds = +flag('seconds', 45);
  const play = async () => {
    const browser = await launch(), page = await open(browser, 'coming', 0.2, true);
    const all = await page.evaluate((n) => {
      bench.dry = bench.live = true;
      const { T } = bench, out = [];
      const marks = {}, there = () => nightMachine.world().state.battle.monsters.length;
      for (let i = 0; i < n; i++) {
        const was = { draws: T.draws, links: T.links, made: T.made, buffer: T.buffer, texture: T.texture };
        T.passes.length = 0;
        const t = bench.real();
        bench.step(1 / 60);
        out.push({ ms: bench.real() - t, draws: T.draws - was.draws, links: T.links - was.links, made: T.made - was.made, sent: (T.buffer - was.buffer + T.texture - was.texture) / 1000 });
        if (i % 60 === 0) marks[i / 60] = there();
      }
      return { out, marks, hash: nightMachine.hash() };
    }, seconds * 60);
    await browser.close();
    return all;
  };
  const at = Math.round(+flag('at', -1) * 60);
  if (at >= 0) {
    const browser = await launch(), page = await open(browser, 'coming', 0.2, true), cdp = await page.context().newCDPSession(page);
    const go = (n) => page.evaluate((n) => { bench.dry = bench.live = true; for (let i = 0; i < n; i++) bench.step(1 / 60); }, n);
    await page.evaluate(() => nightMachine.send({ type: 'lever.set', down: true }));
    await go(at - 3);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
    await cdp.send('Profiler.start');
    await go(6);
    const { profile: { nodes, samples, timeDeltas } } = await cdp.send('Profiler.stop');
    const own = new Map(), of = new Map(nodes.map((q) => [q.id, q])), all = new Map();
    samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + timeDeltas[i]));
    // Each function once per branch, so that one that calls itself is not counted twice.
    const walk = (q, above) => { const k = `${q.callFrame.functionName || '(anonymous)'}:${q.callFrame.lineNumber}`, inner = new Set(above).add(k); let t = own.get(q.id) ?? 0; for (const c of q.children ?? []) t += walk(of.get(c), inner); if (!above.has(k)) all.set(k, (all.get(k) ?? 0) + t); return t; };
    walk(nodes[0], new Set());
    console.log([...all].sort((x, y) => y[1] - x[1]).slice(0, 45).map(([k, t]) => `${(t / 1000).toFixed(1)} ms ${k}`).join('\n'));
    await browser.close();
    return;
  }
  const [a, b] = [await play(), await play()];
  if (a.hash !== b.hash) console.log('the two games differ: the times are not comparable');
  const rows = a.out.map((r, i) => ({ ...r, i, ms: Math.min(r.ms, b.out[i].ms) }));
  const by = (key) => rows.slice().sort((x, y) => y[key] - x[key]);
  const ms = by('ms');
  console.log(`raid of 200, ${QUALITY} ${W}x${H}, ${seconds} s: script ${ms[ms.length >> 1].ms.toFixed(1)} ms in the middle, 1 of 100 over ${ms[Math.floor(ms.length / 100)].ms.toFixed(1)}, ${rows.reduce((s, r) => s + r.links, 0)} shaders built, ${rows.reduce((s, r) => s + r.made, 0)} buffers made; monsters by second ${Object.entries(a.marks).filter(([k]) => k % 5 === 0).map(([k, v]) => `${k}: ${v}`).join(', ')}`);
  const line = (r) => `   ${(r.i / 60).toFixed(2)} s  ${r.ms.toFixed(1)} ms  ${r.draws} draws  ${r.links} shaders  ${r.made} buffers  ${r.sent.toFixed(0)} KB`;
  console.log(`longest script:\n${ms.slice(0, 14).map(line).join('\n')}\nmost sent:\n${by('sent').slice(0, 8).map(line).join('\n')}\nmost buffers made:\n${by('made').slice(0, 5).map(line).join('\n')}`);
}

async function parts() {
  const n = +flag('seconds', 10) * 60;
  const rows = await all(async (browser, scene) => {
    let best = null, hash = '';
    for (let round = 0; round < 3; round++) {
      const page = await open(browser, scene, 0.5, true);
      const r = await page.evaluate(({ n, wreck }) => {
        bench.dry = bench.live = true;
        const { map } = nightMachine.world().state, walls = Object.keys(map.base).filter((k, i) => i % 7 === 0 && !map.base[k].wrecked);
        const spent = {}, out = [];
        globalThis.clocked = (name, run) => { const t = bench.real(); try { return run(); } finally { spent[name] = (spent[name] ?? 0) + bench.real() - t; } };
        for (let i = 0; i < n; i++) {
          for (const k of Object.keys(spent)) spent[k] = 0;
          if (wreck && i % 40 === 0 && walls.length > 0) nightMachine.send({ type: 'debug.wreck', tile: Number(walls.shift()) });
          const t = bench.real();
          bench.step(1 / 60);
          out.push({ ...spent, 'the whole picture': bench.real() - t });
        }
        return { out, hash: nightMachine.hash(), left: nightMachine.monsters().length };
      }, { n, wreck: args.includes('--wreck') });
      await page.close();
      if (best && hash !== r.hash) console.log(`${scene}: the games differ: the times are not comparable`);
      hash = r.hash;
      best = best ? best.map((a, i) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(r.out[i])])].map((k) => [k, Math.min(a[k] ?? 0, r.out[i][k] ?? 0)]))) : r.out;
      best.left = r.left;
    }
    return { best, hash, left: best.left };
  });
  for (const [scene, { best, hash, left }] of rows) {
    console.log(`\n${scene}  ${QUALITY} ${W}x${H}, speed ${SPEED}, ${n / 60} s, ${left} monsters at the end, world ${hash}\n  ${''.padEnd(32)} middle  1 in 20 1 in 100  longest`);
    const names = [...new Set(best.flatMap((x) => Object.keys(x)))];
    const list = names.map((name) => { const t = best.map((x) => x[name] ?? 0).sort((a, b) => a - b), at = (k) => t[Math.min(t.length - 1, Math.floor(k * t.length))]; return [name, at(0.5), at(0.95), at(0.99), at(1)]; });
    if (args.includes('--slowest')) for (const [i, x] of best.map((x, i) => [i, x]).sort((a, b) => b[1]['the whole picture'] - a[1]['the whole picture']).slice(0, 12)) console.log(`  picture ${i}: ${Object.entries(x).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}`);
    for (const [name, ...t] of list.filter((x) => x[2] >= 0.05).sort((a, b) => b[2] - a[2])) console.log(`  ${name.padEnd(32)}${t.map((v) => v.toFixed(2).padStart(7)).join('  ')}`);
  }
}

/** In a pause the card rests, but not one change may be missed: how many pictures are drawn while nothing, then something, changes? */
async function pause() {
  await all(async (browser, scene) => {
    const page = await open(browser, scene, 1.5, true);
    const drawn = (n) => page.evaluate((n) => { bench.dry = true; let k = 0; for (let i = 0; i < n; i++) { const d = bench.T.draws; bench.step(1 / 60); if (bench.T.draws > d) k++; } return k; }, n);
    const out = [`running ${await drawn(20)} of 20`];
    await page.evaluate(() => document.getElementById('pause').click());
    out.push(`paused ${await drawn(60)} of 60`, `then ${await drawn(60)} of 60`);
    await page.mouse.move(W / 2, H / 2);
    out.push(`mouse on the base ${await drawn(10)} of 10`);
    await page.mouse.move(W / 2 + 90, H / 2 + 90);
    out.push(`mouse moved ${await drawn(10)} of 10`);
    await page.mouse.wheel(0, 240);
    out.push(`zoom ${await drawn(10)} of 10`);
    await page.evaluate(() => document.getElementById('pause').click());
    out.push(`running ${await drawn(20)} of 20`);
    console.log(`${scene}: pictures drawn: ${out.join(', ')}`);
    await page.close();
  });
}

function diff(before, after, out) {
  let worst = 0;
  if (out) mkdirSync(out, { recursive: true });
  for (const f of readdirSync(after).filter((x) => x.endsWith('.png')).sort()) {
    if (!existsSync(join(before, f))) continue;
    const a = readPng(join(before, f)), b = readPng(join(after, f));
    if (a.w !== b.w || a.h !== b.h) throw new Error(`${f}: ${a.w}x${a.h} and ${b.w}x${b.h}`);
    let sum = 0, most = 0, at = 0, changed = 0, over = 0;
    const show = Buffer.alloc(a.rgb.length);
    for (let i = 0; i < a.rgb.length; i++) {
      const d = Math.abs(a.rgb[i] - b.rgb[i]);
      sum += d;
      if (d > most) { most = d; at = i; }
      if (d > 0) changed++;
      if (d > 8) over++;
      show[i] = Math.min(255, d * 16);
    }
    const p = Math.floor(at / 3), mean = sum / a.rgb.length;
    worst = Math.max(worst, mean);
    console.log(`${f}: mean ${mean.toFixed(4)}/255, most ${most} at ${p % a.w},${Math.floor(p / a.w)}, ${((100 * changed) / a.rgb.length).toFixed(2)}% differ, ${((100 * over) / a.rgb.length).toFixed(3)}% by more than 8`);
    if (out && most > 0) writePng(join(out, f), a.w, a.h, show); // the difference, 16 times as bright
  }
  process.exitCode = worst < 1 ? 0 : 1;
}

const [what = 'count', x, y, z] = words;
if (what === 'count') await count();
else if (what === 'time') await time();
else if (what === 'shoot') await shoot(resolve(x));
else if (what === 'pause') await pause();
else if (what === 'parts') await parts();
else if (what === 'stutter') await stutter();
else if (what === 'diff') diff(resolve(x), resolve(y), z && resolve(z));
else throw new Error(`count, time, shoot, pause, stutter, parts or diff, not ${what}`);
