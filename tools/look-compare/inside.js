// Runs inside each of the two games of tools/look-compare/compare.html, before their own script. The game gets a memory of its
// own, so the player's saves on this computer are neither read nor written, and it tells the page around it how long its
// pictures take. ORDER is put in by the page around it: { side, scene, view, seconds, still, slot, options }.
/* global ORDER, nightMachine */
{
  const kept = new Map([['night-machine-save', ORDER.slot], ['night-machine-options', ORDER.options]]);
  Object.defineProperty(window, 'localStorage', { value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k), clear: () => kept.clear(), key: (i) => [...kept.keys()][i] ?? null, get length() { return kept.size; } } });
  const tell = (what) => parent.postMessage({ side: ORDER.side, scene: ORDER.scene, ...what }, '*');
  addEventListener('error', (e) => tell({ error: String(e.message) }));
  addEventListener('unhandledrejection', (e) => tell({ error: String(e.reason) }));

  let gl = null;
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...more) {
    const c = get.call(this, kind, ...more);
    if (kind === 'webgl2' && c && !gl) gl = c;
    return c;
  };
  const clock = performance.now.bind(performance);
  const ask = requestAnimationFrame.bind(window);
  const press = (id) => document.getElementById(id).click();
  /** The middle of the whole machine in the middle of the picture. */
  const aim = () => {
    const { deck, joined } = nightMachine.world().state.battle, all = [deck, ...joined];
    const mid = (k) => (Math.min(...all.map((m) => m[k])) + Math.max(...all.map((m) => m[k])) + deck.size) / 2 - deck[k];
    nightMachine.look(ORDER.view, mid('x'), mid('y'));
  };
  const loaded = () => nightMachine.painter().bakedMB > 45;

  if (ORDER.still) {
    // A frozen picture: the clock stands under control and chance is seeded, so that both games are at the same moment.
    let now = 1000, seed = 1, nth = 0;
    performance.now = () => now;
    Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    delete window.AudioContext;
    window.requestAnimationFrame = () => 0;
    const step = (dt, blind) => { now += dt * 1000; seed = ++nth * 7919; nightMachine.film(dt, blind); };
    addEventListener('load', () => {
      step(0);
      press('goOn');
      step(0);
      const wait = setInterval(() => {
        if (!loaded()) return;
        clearInterval(wait);
        for (let i = 0; i < 40; i++) step(0);
        aim();
        press('pause');
        for (let i = 0; i < 45; i++) step(1 / 30, i < 39);
        tell({ ready: true });
      }, 250);
    });
  } else {
    let timer = null, began = 0, last = 0, on = false;
    const queries = [], card = [], frames = [];
    let script = 0, pictures = 0;
    const collect = () => {
      while (queries[0] && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = queries.shift();
        const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) card.push(ms);
        gl.deleteQuery(q);
      }
    };
    window.requestAnimationFrame = (then) => ask((at) => {
      if (!on) return then(at);
      let q = null;
      if (timer && queries.length < 8) { q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); }
      const t = clock();
      then(at);
      script += clock() - t;
      pictures++;
      if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(q); }
      if (timer) collect();
      else {
        // The browser does not tell the card's time: wait until the picture is done, script and all.
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        card.push(clock() - t);
      }
      if (last) frames.push(at - last);
      last = at;
      if (clock() - began > ORDER.seconds * 1000) {
        on = false;
        const n = frames.length, sorted = (list) => list.slice().sort((a, b) => a - b), mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
        tell({ done: { frames: n, fps: 1000 / mean(frames), slow: 1000 / mean(sorted(frames).slice(-Math.max(1, Math.round(n / 100)))), script: script / pictures, card: sorted(card)[Math.floor(card.length / 2)] ?? null, told: timer !== null, size: [gl.drawingBufferWidth, gl.drawingBufferHeight] } });
      }
    });
    addEventListener('load', () => {
      press('goOn');
      const wait = setInterval(() => {
        if (!loaded()) return;
        clearInterval(wait);
        aim();
        press('pause');
        // Shaders are built behind the pause; the first moments of the game are not measured either.
        setTimeout(() => { timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); began = clock(); on = true; }, 1500);
      }, 250);
    });
  }
}
