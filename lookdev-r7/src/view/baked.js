// Baked fire and smoke (round 7): the pictures tools/bake makes, and how they get onto the graphics card.
//
// A bake is a run of moments of a real gas simulation, seen by the page's own camera. For every moment it holds, per
// pixel: how the smoke looks when light comes from each of six sides (six maps), how much it covers, how strongly and
// how hot it burns, how high it stands, how it moves, and how much of it is pale dust rather than soot. Nothing in it
// is a finished picture: colour and brightness are worked out live from the lights that are on (clouds.js).
//
// The files sit in the page itself as text (tools/build.mjs). Each is one grey picture with many moments side by
// side; they are unpacked ON the graphics card into stacks of layers:
//   texA   light from the east, west, south, north
//   texB   light from above, light from below, coverage, fire
//   aux    motion right, motion down, height, dust share (small)
//   heat   the temperature of the fire, and its light that wanders about inside the smoke (small)
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// one layer: four grey files make the four channels. No vertical flip anywhere: v = 0 is the top row of a picture.
const FS = /* glsl */ `
  uniform sampler2D t0; uniform sampler2D t1; uniform sampler2D t2; uniform sampler2D t3; uniform vec4 uCell; uniform vec2 uHalfTexel;
  varying vec2 vUv;
  void main() {
    vec2 uv = uCell.xy + clamp(vUv, uHalfTexel, 1.0 - uHalfTexel) * uCell.zw;
    gl_FragColor = vec4(texture2D(t0, uv).r, texture2D(t1, uv).r, texture2D(t2, uv).r, texture2D(t3, uv).r);
  }`;

const text = (id) => { const e = document.getElementById(id); return e ? e.textContent : null; };
export const hasBake = (name) => !!document.getElementById(`bake:${name}.json`);
function bytes(b64) {
  const s = atob(b64.trim()), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

/** The stacks a bake is unpacked into: which of its channels go where. */
// (name, channels, size: 1 full, 2 half, 0 small)
const FIRE = [['texA', [0, 1, 2, 3], 1], ['texB', [4, 5, 6, 7], 1], ['aux', [8, 9, 10, 11], 0], ['heat', [12, 13], 0]];
// a dust front has no fire: light from above and coverage in one two-channel stack, the four sides at half size
const DUST = [['texA', [0, 1, 2, 3], 2], ['texB', [4, 6], 1], ['aux', [8, 9, 10, 11], 0]];

/**
 * Unpack one bake. Resolves to { frames, texA, texB, aux, heat, bytes, ... } once everything is on the graphics card.
 * quality low: the big stacks at half size.
 */
export async function loadBake(renderer, name, quality) {
  const index = JSON.parse(text(`bake:${name}.json`));
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  const U = { t0: { value: null }, t1: { value: null }, t2: { value: null }, t3: { value: null }, uCell: { value: new THREE.Vector4() }, uHalfTexel: { value: new THREE.Vector2() } };
  quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, depthTest: false, depthWrite: false });
  const n = index.frames.length, out = { name, frames: index.frames, n, aspect: index.h / index.w, bytes: 0, files: 0 };
  const channels = new Set(index.pages.map((p) => p.ch));
  for (const [key, chans, size] of index.dust ? DUST : FIRE) {
    const small = size === 0, fw = small ? index.aw : index.w / size, fh = small ? index.ah : index.h / size;
    if (!chans.some((c) => channels.has(c))) { out[key] = null; continue; }
    const half = quality === 'low' && !small ? 2 : 1, w = fw / half, h = fh / half, format = [0, THREE.RedFormat, THREE.RGFormat, 0, THREE.RGBAFormat][chans.length];
    const cols = small ? 8 : index.cols, per = cols * cols;
    const rt = new THREE.WebGLArrayRenderTarget(w, h, n, { depthBuffer: false, type: THREE.UnsignedByteType, format, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
    rt.texture.colorSpace = THREE.NoColorSpace;
    for (let page = 0; page * per < n; page++) {
      const src = {};
      await Promise.all([...new Set(chans)].map(async (ch) => {
        const p = index.pages.find((q) => q.ch === ch && q.page === page);
        if (!p) return;
        const data = bytes(text(`bake:${p.file}`));
        out.files += data.length;
        // the numbers in the file must arrive unchanged: no colour management, no alpha handling
        const bmp = await createImageBitmap(new Blob([data], { type: 'image/avif' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const t = new THREE.Texture(bmp);
        Object.assign(t, { format: THREE.RedFormat, internalFormat: 'R8', type: THREE.UnsignedByteType, flipY: false, premultiplyAlpha: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace, unpackAlignment: 1, needsUpdate: true });
        src[ch] = t;
      }));
      const any = Object.values(src)[0];
      for (let i = 0; i < 4; i++) U[`t${i}`].value = src[chans[i]] || any;
      U.uHalfTexel.value.set(0.5 / fw, 0.5 / fh);
      for (let k = 0; k < per && page * per + k < n; k++) {
        U.uCell.value.set(((k % cols) * fw) / any.image.width, (Math.floor(k / cols) * fh) / any.image.height, fw / any.image.width, fh / any.image.height);
        renderer.setRenderTarget(rt, page * per + k);
        renderer.render(quad, cam);
      }
      for (const t of Object.values(src)) { t.dispose(); t.image.close(); }
    }
    out[key] = rt.texture;
    out[`${key}Target`] = rt;
    out.bytes += w * h * chans.length * n;
  }
  renderer.setRenderTarget(null);
  quad.material.dispose(); quad.geometry.dispose();
  return out;
}

/** Which two moments of a bake surround time t, and how far between them: writes { a, b, f, dt } into `o`. */
export function moment(o, bake, t) {
  const F = bake.frames, n = F.length;
  let i = o.a && F[o.a] && F[o.a].t <= t ? o.a : 0;
  while (i < n - 1 && F[i + 1].t <= t) i++;
  o.a = i; o.b = Math.min(n - 1, i + 1);
  o.dt = Math.max(1e-4, F[o.b].t - F[i].t);
  o.f = o.b === i ? 0 : Math.min(1, Math.max(0, (t - F[i].t) / o.dt));
  return o;
}
