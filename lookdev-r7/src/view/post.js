// After the 3D picture is drawn: four small full-screen passes, written here (no bloom chain from a library).
//
//   1. bright    quarter size: keep only what is brighter than white (luminance above 1.0)
//   2. blur H    quarter size
//   3. blur V    quarter size
//   4. finish    full size: scene + bloom, contact shadow from the depth buffer (crevices, feet, wall bases),
//                vignette, exposure, ACES tone curve, sRGB, the night's black floor, a dither that never
//                lifts black
//
// Round 3 ran UnrealBloom (about 11 passes, five half-float mip chains) on an always-on MSAA half-float target.
// Here bloom costs three quarter-size passes, and MSAA is a quality option (off at q=low and when ss > 1).
import * as THREE from 'three';
import { AIR_PARS, AIR_MAIN, AIR_LIGHT } from './shock.js';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const BRIGHT = /* glsl */ `
  uniform sampler2D tScene; uniform vec2 uTexel; varying vec2 vUv;
  vec3 pick(vec2 o) {
    vec3 c = max(texture2D(tScene, vUv + o * uTexel).rgb, 0.0);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // only what is above white blooms; the knee is soft so nothing pops; very hot pixels are tamed
    float k = max(l - 1.0, 0.0);
    return c * (k * k / (k + 0.5)) / max(l, 1e-4) / (1.0 + 0.04 * l);
  }
  void main() { gl_FragColor = vec4((pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.25, 1.0); }`;

const BLUR = /* glsl */ `
  uniform sampler2D tIn; uniform vec2 uStep; varying vec2 vUv;
  void main() {
    // 13 texels wide with 7 reads (the bilinear filter does the pairs)
    vec3 c = texture2D(tIn, vUv).rgb * 0.1964825501511404;
    c += (texture2D(tIn, vUv + uStep * 1.411764705882353).rgb + texture2D(tIn, vUv - uStep * 1.411764705882353).rgb) * 0.2969069646728344;
    c += (texture2D(tIn, vUv + uStep * 3.2941176470588234).rgb + texture2D(tIn, vUv - uStep * 3.2941176470588234).rgb) * 0.09447039785044732;
    c += (texture2D(tIn, vUv + uStep * 5.176470588235294).rgb + texture2D(tIn, vUv - uStep * 5.176470588235294).rgb) * 0.010381362401148057;
    gl_FragColor = vec4(c, 1.0);
  }`;

const TONE = /* glsl */ `  vec3 fit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
  vec3 aces(vec3 c) {
    const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
    const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
    return clamp(O * fit(I * (c / 0.6)), 0.0, 1.0);
  }
  vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;
const FINAL = /* glsl */ `    vec2 d = (vUv - 0.5) * vec2(1.0, 0.72);
    c *= mix(1.0, 1.0 - uVignette, smoothstep(0.25, 0.75, length(d)));
    c = toSrgb(aces(c * uExposure));
    // the black of the night: a clean floor, and a dither that only touches pixels that carry a signal
    float sig = max(c.r, max(c.g, c.b));
    c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * smoothstep(1.5 / 255.0, 6.0 / 255.0, sig);
    gl_FragColor = vec4(max(c, uFloor), 1.0);
`;
const CONTACT = (taps) => /* glsl */ `    vec3 c = max(texture2D(tScene, vUv).rgb, 0.0);
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    if (uAo > 0.0) {
      // contact shadow: how much of the half-space above this point is blocked by what stands next to it.
      // The surface normal comes from the depth buffer itself (the nearer neighbour on each axis).
      vec3 p = viewPos(vUv);
      vec3 px1 = viewPos(vUv + vec2(uTexel.x, 0.0)), px0 = viewPos(vUv - vec2(uTexel.x, 0.0));
      vec3 py1 = viewPos(vUv + vec2(0.0, uTexel.y)), py0 = viewPos(vUv - vec2(0.0, uTexel.y));
      vec3 dx = abs(px1.z - p.z) < abs(p.z - px0.z) ? px1 - p : p - px0;
      vec3 dy = abs(py1.z - p.z) < abs(p.z - py0.z) ? py1 - p : p - py0;
      vec3 n = normalize(cross(dx, dy));
      float occ = 0.0;
      for (int i = 0; i < ${taps}; i++) {
        // fixed taps on a spiral (no per-pixel noise: the night has to stay clean)
        float fi = float(i) + 0.5, r = sqrt(fi / float(${taps})) * 0.4, a = fi * 2.399963;
        vec2 o = vec2(cos(a), sin(a)) * r;
        vec3 v = viewPos(vUv + o / uHalf * 0.5) - p;
        float d2 = dot(v, v);
        occ += max(0.0, dot(n, v) - 0.03) / (d2 + 0.015) * (1.0 - smoothstep(0.25, 0.8, d2));
      }
      // contact shade that saturates: it grounds things but never draws a black ring around them
      float ao = 1.0 - 0.62 * (1.0 - exp(-uAo * occ * (3.2 / float(${taps}))));
      // emitters are not shadowed
      c *= mix(ao, 1.0, smoothstep(0.9, 2.5, lum));
    }
`;

const finish = (taps) => /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tDepth;
  uniform vec2 uTexel; uniform vec2 uHalf; uniform float uNear; uniform float uFar;
  uniform float uBloom; uniform float uAo; uniform float uVignette; uniform float uExposure; uniform vec3 uFloor;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv) {
    // orthographic camera: depth is linear, x and y follow the screen
    return vec3((uv * 2.0 - 1.0) * uHalf, -(uNear + texture2D(tDepth, uv).r * (uFar - uNear)));
  }
${TONE}
  void main() {
${CONTACT(taps)}    c += texture2D(tBloom, vUv).rgb * uBloom;
${FINAL}  }`;

// Round 7 (only when one of its stages is on): the 3D picture goes through one more full-size pass, so that baked smoke
// can be laid over it with the depth buffer at hand, and the finish can read the picture through bent air.
//   A. ground   scene x contact shadow -> comp
//   B. clouds   the baked fire, smoke and dust over it (view/blast.js)
//   1-3         bloom from comp, as before (stage 3 adds a wide faint level: three more tiny passes)
//   4. finish7  comp, read where the bent air shows it, + bloom, vignette, exposure, tone curve
const ground7 = (taps) => /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tDepth; uniform vec2 uTexel; uniform vec2 uHalf; uniform float uNear; uniform float uFar; uniform float uAo;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv) { return vec3((uv * 2.0 - 1.0) * uHalf, -(uNear + texture2D(tDepth, uv).r * (uFar - uNear))); }
  void main() {
${CONTACT(taps)}
    gl_FragColor = vec4(c, 1.0);
  }`;

const FINISH7 = /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tWide;
  uniform vec2 uHalf; uniform float uBloom; uniform float uWide; uniform float uVignette; uniform float uExposure; uniform vec3 uFloor;
  varying vec2 vUv;
  ${TONE}
  uniform float uGather;
  ${AIR_PARS}
  void main() {
    vec2 uv = vUv;
    ${AIR_MAIN}
    vec3 c = max(texture2D(tScene, uv).rgb, 0.0);
    c += texture2D(tBloom, uv).rgb * uBloom + texture2D(tWide, uv).rgb * uWide;
    ${AIR_LIGHT}
    ${FINAL}
  }`;

export class Post {
  constructor(renderer, scene, camera, quality, air) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    const mat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    this.bright = mat(BRIGHT, { tScene: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.blur = mat(BLUR, { tIn: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.finish = mat(finish(quality === 'low' ? 6 : 12), {
      tScene: { value: null }, tBloom: { value: null }, tDepth: { value: null },
      uTexel: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1 }, uFar: { value: 200 },
      uBloom: { value: 0.5 }, uAo: { value: 0.5 }, uVignette: { value: 0.2 }, uExposure: { value: 1 }, uFloor: { value: new THREE.Vector3() },
    });
    this.passes = 4;
    const Q = quality === 'low' ? 6 : 12;
    this.ground7 = mat(ground7(Q), { tScene: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1 }, uFar: { value: 200 }, uAo: { value: 0.5 } });
    this.finish7 = mat(FINISH7, { ...air, tScene: { value: null }, tBloom: { value: null }, tWide: { value: null }, uHalf: { value: new THREE.Vector2(1, 1) }, uBloom: { value: 0.5 }, uWide: { value: 0 }, uVignette: { value: 0.2 }, uExposure: { value: 1 }, uFloor: { value: new THREE.Vector3() } });
    this.comp = null;
    this.samples = 0;
    this.rt = null;
    this.a = null;
    this.b = null;
    this.c = null;
    this.d = null;
  }

  resize(w, h, msaa) {
    this.w = w; this.h = h;
    if (this.comp) { this.comp.dispose(); this.comp = null; } // made when it is first needed
    for (const t of [this.rt, this.a, this.b, this.c, this.d]) if (t) t.dispose();
    this.samples = msaa ? 4 : 0;
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType, samples: this.samples, depthBuffer: true,
      depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType),
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = THREE.NearestFilter;
    const qw = Math.max(2, Math.round(w / 4)), qh = Math.max(2, Math.round(h / 4));
    const small = () => new THREE.WebGLRenderTarget(qw, qh, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.a = small();
    this.b = small();
    const tiny = () => new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / 16)), Math.max(2, Math.round(h / 16)), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.c = tiny(); this.d = tiny();
    this.bright.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.finish.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.qw = qw;
    this.qh = qh;
  }

  pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.cam);
  }

  bloom(from) {
    this.bright.uniforms.tScene.value = from;
    this.pass(this.bright, this.a);
    this.blur.uniforms.tIn.value = this.a.texture;
    this.blur.uniforms.uStep.value.set(1 / this.qw, 0);
    this.pass(this.blur, this.b);
    this.blur.uniforms.tIn.value = this.b.texture;
    this.blur.uniforms.uStep.value.set(0, 1 / this.qh);
    this.pass(this.blur, this.a);
  }

  /** The round 7 way. show: { scene: what to lay over the picture (or null), exposure, wide: weight of the widest glare } */
  render7(tier, show) {
    const r = this.renderer, cam = this.camera, G = this.ground7.uniforms, F = this.finish7.uniforms;
    if (!this.comp) this.comp = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    r.setRenderTarget(this.rt);
    r.render(this.scene, cam);
    G.tScene.value = this.rt.texture; G.tDepth.value = this.rt.depthTexture;
    G.uTexel.value.set(1 / this.w, 1 / this.h);
    G.uHalf.value.set((cam.right - cam.left) / 2 / cam.zoom, (cam.top - cam.bottom) / 2 / cam.zoom);
    G.uNear.value = cam.near; G.uFar.value = cam.far; G.uAo.value = tier.ao;
    this.pass(this.ground7, this.comp);
    if (show.scene) {
      const D = show.frame;
      D.uDepth.value = this.rt.depthTexture; D.uScreen.value.set(this.w, this.h); D.uNear.value = cam.near; D.uFar.value = cam.far; D.uCamPos.value.copy(cam.position); D.tUnder.value = this.rt.texture;
      r.autoClear = false;
      r.setRenderTarget(this.comp);
      r.render(show.scene, cam);
      r.autoClear = true;
    }
    this.bloom(this.comp.texture);
    if (show.wide > 0) {
      // the widest, faintest part of the glare: the bloom again, at a sixteenth of the size
      const B = this.blur.uniforms, w = this.c.width, h = this.c.height;
      B.tIn.value = this.a.texture; B.uStep.value.set(1 / w, 0); this.pass(this.blur, this.c);
      B.tIn.value = this.c.texture; B.uStep.value.set(0, 1.6 / h); this.pass(this.blur, this.d);
      B.tIn.value = this.d.texture; B.uStep.value.set(1.6 / w, 0); this.pass(this.blur, this.c);
    }
    F.tScene.value = this.comp.texture; F.tBloom.value = this.a.texture; F.tWide.value = this.c.texture; F.uWide.value = show.wide;
    F.uHalf.value.copy(G.uHalf.value);
    F.uBloom.value = tier.bloom; F.uVignette.value = tier.vignette; F.uExposure.value = tier.exposure * show.exposure;
    F.uFloor.value.set(tier.floor[0], tier.floor[1], tier.floor[2]);
    this.pass(this.finish7, null);
    this.passes = show.wide > 0 ? 8 : 5;
  }

  /** tier: the look numbers of the light tier (look.js) */
  render(tier) {
    this.passes = 4;
    const r = this.renderer, F = this.finish.uniforms, cam = this.camera;
    r.setRenderTarget(this.rt);
    r.render(this.scene, cam);
    this.bloom(this.rt.texture);
    F.tScene.value = this.rt.texture;
    F.tBloom.value = this.a.texture;
    F.tDepth.value = this.rt.depthTexture;
    F.uHalf.value.set((cam.right - cam.left) / 2 / cam.zoom, (cam.top - cam.bottom) / 2 / cam.zoom);
    F.uNear.value = cam.near;
    F.uFar.value = cam.far;
    F.uBloom.value = tier.bloom;
    F.uAo.value = tier.ao;
    F.uVignette.value = tier.vignette;
    F.uExposure.value = tier.exposure;
    F.uFloor.value.set(tier.floor[0], tier.floor[1], tier.floor[2]);
    this.pass(this.finish, null);
  }
}
