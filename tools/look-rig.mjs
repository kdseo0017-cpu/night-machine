/** Runs before the page's own script: the clock, chance, and a tally of all that is asked of the graphics card. */
export function rig() {
  const real = performance.now.bind(performance);
  let clock = 1000, seed = 1, nth = 0, since = 0;
  // Every picture has its own chance: what else asks for some between two pictures changes nothing.
  const next = (dt) => { clock += dt * 1000; since = real(); seed = ++nth * 7919; };
  // Within a picture the clock stands, too; `live` lets it run there, for what the game spreads over pictures by the time it takes.
  performance.now = () => (bench.live ? clock + real() - since : clock);
  Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  globalThis.requestAnimationFrame = () => 0;
  /** Chance begins anew: however long one waited for the page, what comes now is the same. */
  const anew = () => { nth = 0; seed = 1; };
  /** What is looked at in between takes nothing of the chance of what comes after. */
  const aside = (f) => { const was = [nth, seed]; f(); [nth, seed] = was; };
  // The sounds follow a clock of their own and ask for chance, too.
  delete globalThis.AudioContext;
  const P = WebGL2RenderingContext.prototype;
  const own = {};
  const names = new Map(), of = new Map(); let program = null; // the shader in use
  const T = { draws: 0, tris: 0, passes: [], links: 0, uniforms: 0, buffer: 0, texture: 0, binds: 0, made: 0 };
  // The guard against flashes (src/ui/look/gl/guard.ts) must not look at a picture that was not drawn: to it all would have gone dark.
  const unseen = (f) => {
    const post = B.dry && globalThis.range?.paint?.().post, guard = post?.guard;
    if (!guard?.now) return f();
    const { was, now, letWas, letNow, fresh } = guard, { seen } = post;
    f();
    // A new size makes new maps: those are kept.
    if (guard.now === now || guard.now === was) { Object.assign(guard, { was, now, letWas, letNow, fresh }); post.seen = seen; }
  };
  const B = (globalThis.bench = { real, T, dry: false, quick: true, live: false, step: (dt) => { next(dt); unseen(() => (globalThis.nightMachine ?? range).film(dt)); }, blind: (dt) => { next(dt); (globalThis.nightMachine ?? range).film(dt, true); } });
  const wrap = (name, before) => { const f = (own[name] = P[name]); P[name] = function (...a) { return before.call(this, a) === false ? undefined : f.apply(this, a); }; };
  B.programs = [];
  let to = 'page', view = [0, 0, 0, 0], ids = new WeakMap(), n = 0;
  const pass = (tris) => {
    let p = T.passes[T.passes.length - 1];
    if (!p || p.to !== to) T.passes.push((p = { to, w: view[2], h: view[3], draws: 0, tris: 0 }));
    p.draws++; p.tris += tris;
  };
  // `dry`: true = nothing is drawn at all; 'picture' = only what every picture makes anew is left out, that is the shadows, the picture
  // and its smaller copies (they have the shape of the window): what an effect reckons on the card from step to step, and what is
  // unpacked there, goes on.
  const skipped = () => B.dry === true || (B.dry === 'picture' && (to === 'page' || / MeshD/.test(of.get(program)) || Math.abs((view[2] / view[3]) * (innerHeight / innerWidth) - 1) < 0.02));
  const draw = (count, copies) => { T.draws++; const t = (count / 3) * copies; T.tris += t; pass(t); return !skipped(); };
  wrap('drawElements', ([, c]) => draw(c, 1));
  wrap('drawArrays', ([, , c]) => draw(c, 1));
  wrap('drawElementsInstanced', ([, c, , , k]) => draw(c, k));
  wrap('drawArraysInstanced', ([, , c, k]) => draw(c, k));
  wrap('blitFramebuffer', function (a) { T.passes.push({ to: 'resolve', w: a[2], h: a[3], draws: 0, tris: 0 }); return !skipped(); });
  wrap('bindFramebuffer', ([, f]) => { T.binds++; if (!f) to = 'page'; else { if (!ids.has(f)) ids.set(f, `target ${++n}`); to = ids.get(f); } });
  wrap('viewport', (a) => { view = a; });
  wrap('linkProgram', ([p]) => { T.links++; B.programs.push(of.get(p)); });
  for (const k of ['1f', '1i', '1fv', '1iv', '2f', '2fv', '3f', '3fv', '4f', '4fv', 'Matrix3fv', 'Matrix4fv']) wrap(`uniform${k}`, () => { T.uniforms++; });
  wrap('bufferData', ([, d]) => { T.buffer += typeof d === 'number' ? 0 : d?.byteLength ?? 0; T.made++; });
  wrap('bufferSubData', ([, , d, , len]) => { T.buffer += len ? len * d.BYTES_PER_ELEMENT : d.byteLength; });
  // ---- the time of each draw call: after it one pixel is read back, which only works once it is done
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
  wrap('texImage3D', ([k, level, f, w, h, d]) => { if (level === 0) note(k, w, h, d, f, 1); });
  wrap('texSubImage2D', (a) => { T.texture += a.length >= 9 ? a[8]?.byteLength ?? a[4] * a[5] * 4 : 0; });
  wrap('deleteTexture', ([t]) => { kept.delete(t); });
  wrap('bindRenderbuffer', ([, r]) => { rb = r; });
  wrap('renderbufferStorage', ([, f, w, h]) => { kept.set(rb, w * h * (size[f] ?? 4)); });
  wrap('renderbufferStorageMultisample', ([, s, f, w, h]) => { kept.set(rb, Math.max(1, s) * w * h * (size[f] ?? 4)); });
  wrap('deleteRenderbuffer', ([r]) => { kept.delete(r); });
  B.memory = () => [...kept.values()].reduce((a, b) => a + b, 0) / 1e6;
  B.largest = () => [...kept.entries()].map(([k, v]) => `${k instanceof WebGLTexture ? 'texture' : 'buffer'} ${(v / 1e6).toFixed(1)}`).sort((a, b) => b.split(' ')[1] - a.split(' ')[1]).slice(0, 12);
  Object.assign(B, { anew, aside });
  B.reset = () => Object.assign(T, { draws: 0, tris: 0, passes: [], links: 0, uniforms: 0, buffer: 0, texture: 0, binds: 0, made: 0 });
  B.gl = () => (B.gl_ ??= [...document.querySelectorAll('canvas')].find((c) => c.getContext('webgl2')).getContext('webgl2'));
  B.wait = () => { const gl = B.gl(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };
}
