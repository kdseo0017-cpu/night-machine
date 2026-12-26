/**
 * After the 3D picture is drawn: a few full-screen passes, written here (no bloom chain from a library).
 *
 *   1. bright    quarter size: keeps only what is brighter than white
 *   2. blur H, blur V    quarter size
 *   3. finish    full size: scene + bloom, contact shadow from the depth buffer (crevices, feet, wall bases), vignette,
 *                exposure, ACES tone curve, sRGB, the night's black floor, a dither that never lifts black
 *
 * Between 2 and 3 the guard (guard.ts) looks at what the picture will show and holds down places that would flash too often.
 *
 * While baked fire or smoke is in the picture, the scene goes through one more full-size pass first, so that the clouds
 * can be laid over it with the depth buffer at hand.
 *
 * In a fast game every picture flows out of the ones before it, like a long exposure: a crowd that races over pale sand
 * would blink otherwise. The last pass then keeps its picture in linear light, and one more pass shows it.
 *
 * The light version does less at full size: the contact shadow is found at a quarter of the size and travels with the
 * glow, fire and smoke are drawn at half the size and laid over the picture by the last pass, and the air shimmers only over the largest fires.
 */
import * as THREE from 'three';
import type { Tier } from '../tiers';
import { follow, Guard } from './guard';
import { style } from './lit';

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
    vec4 c = texture2D(tIn, vUv) * 0.1964825501511404;
    c += (texture2D(tIn, vUv + uStep * 1.411764705882353) + texture2D(tIn, vUv - uStep * 1.411764705882353)) * 0.2969069646728344;
    c += (texture2D(tIn, vUv + uStep * 3.2941176470588234) + texture2D(tIn, vUv - uStep * 3.2941176470588234)) * 0.09447039785044732;
    c += (texture2D(tIn, vUv + uStep * 5.176470588235294) + texture2D(tIn, vUv - uStep * 5.176470588235294)) * 0.010381362401148057;
    gl_FragColor = c;
  }`;

const TONE = /* glsl */ `  vec3 fit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
  vec3 aces(vec3 c) {
    const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
    const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
    return clamp(O * fit(I * (c / 0.6)), 0.0, 1.0);
  }
  vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;
const SCREEN = /* glsl */ `    c = toSrgb(c);
    // the black of the night: a clean floor, and a dither that only touches pixels that carry a signal
    float sig = max(c.r, max(c.g, c.b));
    c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * smoothstep(1.5 / 255.0, 6.0 / 255.0, sig);
    gl_FragColor = vec4(max(c, uFloor), 1.0);
`;
const FINAL = /* glsl */ `    vec2 d = (vUv - 0.5) * vec2(1.0, 0.72);
    c *= mix(1.0, 1.0 - uVignette, smoothstep(0.25, 0.75, length(d)));
    c = aces(c * uExposure * let_(vUv));
#ifdef FLOW
    // where this place was in the last picture: the camera may have moved
    vec2 was = vUv * uWas.xy + uWas.zw;
    vec3 last = texture2D(tLast, was).rgb;
    bool good = dot(last, vec3(1.0)) < 4.0 && was.x >= 0.0 && was.y >= 0.0 && was.x <= 1.0 && was.y <= 1.0;
    gl_FragColor = vec4(good ? mix(last, c, uFresh) : c, 1.0);
#else
${SCREEN}#endif
`;
/** Where the contact shadow looks, in halves of a tile: worked out here once instead of for every pixel. */
const spiral = (taps: number): [string, string][] => Array.from({ length: taps }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / taps) * 0.2;
  const a = (i + 0.5) * 2.399963;
  return [(Math.cos(a) * r).toFixed(8), (Math.sin(a) * r).toFixed(8)];
});
/** Light under this much is black after the tone curve (its toe goes below zero there), with a shadow on it or without. */
const BLACK = 0.002;
/** `seen` = whether a place can be seen at all. The level of every reading is named, so that they may stand in a branch. */
const CONTACT = (taps: number, seen: string, at = 'vUv'): string => /* glsl */ `    vec3 c = max(texture2D(tScene, ${at}).rgb, 0.0);
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // emitters are not shadowed, and what is black stays so
    if (uAo > 0.0 && lum < 2.5 && ${seen}) {
      // contact shadow: how much of the half-space above this point is blocked by what stands next to it.
      // The surface normal comes from the depth buffer itself (the nearer neighbour on each axis).
      vec3 p = viewPos(vUv);
      vec3 px1 = viewPos(vUv + vec2(uTexel.x, 0.0)), px0 = viewPos(vUv - vec2(uTexel.x, 0.0));
      vec3 py1 = viewPos(vUv + vec2(0.0, uTexel.y)), py0 = viewPos(vUv - vec2(0.0, uTexel.y));
      vec3 dx = abs(px1.z - p.z) < abs(p.z - px0.z) ? px1 - p : p - px0;
      vec3 dy = abs(py1.z - p.z) < abs(p.z - py0.z) ? py1 - p : p - py0;
      vec3 n = normalize(cross(dx, dy));
      float occ = 0.0;
      vec3 v; float d2;
      // fixed taps on a spiral (no per-pixel noise: the night has to stay clean)
${spiral(taps).map(([x, y]) => `      v = viewPos(vUv + vec2(${x}, ${y}) / uHalf) - p; d2 = dot(v, v); occ += max(0.0, dot(n, v) - 0.03) / (d2 + 0.015) * (1.0 - smoothstep(0.25, 0.8, d2));`).join('\n')}
      // contact shade that saturates: it grounds things but never draws a black ring around them
      float ao = 1.0 - 0.62 * (1.0 - exp(-uAo * occ * (3.2 / float(${taps}))));
      c *= mix(ao, 1.0, smoothstep(0.9, 2.5, lum));
    }
`;

/** How far hot air bends the picture, in tiles. [Claude, for testing] */
const SHIMMER = 0.007;

/** How much light the guard lets through, without a trace of its cells: a cubic B-spline over them, by four reads. */
const LET = /* glsl */ `  uniform vec2 uSlip;
  float let_(vec2 at) {
    vec2 size = vec2(textureSize(tLet, 0)), p = at * size + uSlip - 0.5, i = floor(p), f = p - i, g = 1.0 - f;
    vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
    vec2 lo = w0 + w1, hi = w2 + w3, a = (i - 0.5 + w1 / lo) / size, b = (i + 1.5 + w3 / hi) / size;
    return lo.y * (lo.x * texture2D(tLet, a).r + hi.x * texture2D(tLet, vec2(b.x, a.y)).r) + hi.y * (lo.x * texture2D(tLet, vec2(a.x, b.y)).r + hi.x * texture2D(tLet, b).r);
  }
`;
/** The last pass without the guard. */
const unguarded = (text: string): string => (style.lines ? text : text.replace(LET, '').replace(' * let_(vUv)', '').replace(' uniform sampler2D tLet;', '').replace('uniform sampler2D tLet; ', ''));
const BENT = /* glsl */ `  // Hot air bends what is seen through it, by a pixel or two. Where it is hot the glow of the fire tells.
  vec2 bent(float glow) {
    // the larger the fire, the wider around it, and in longer waves: what is straight in it stays straight
    float k = uShimmer.x * smoothstep(0.02 / max(uShimmer.x, 1.0), 0.5 / max(uShimmer.x, 1.0), glow);
    if (k <= 0.0) return vUv;
    vec2 q = (vUv * 2.0 - 1.0) * uHalf * 7.0 / max(uShimmer.x * 0.85, 1.0);
    float t = uShimmer.y;
    return vUv + k * ${SHIMMER.toFixed(4)} * vec2(sin(q.y * 1.7 + q.x * 0.6 + t * 9.0) + sin(q.y * 3.1 - q.x * 1.1 + t * 13.0), 0.6 * sin(q.x * 2.3 - q.y * 0.8 + t * 7.0)) / uHalf;
  }
`;

const finish = (taps: number): string => /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tDepth;
  uniform vec2 uTexel; uniform vec2 uHalf; uniform float uNear; uniform float uFar; uniform vec2 uShimmer; uniform sampler2D tLet;
  uniform float uBloom; uniform float uAo; uniform float uVignette; uniform float uExposure; uniform vec3 uFloor;
#ifdef FLOW
  uniform sampler2D tLast; uniform vec4 uWas; uniform float uFresh;
#endif
  varying vec2 vUv;
  vec3 viewPos(vec2 uv) {
    // orthographic camera: depth is linear, x and y follow the screen
    return vec3((uv * 2.0 - 1.0) * uHalf, -(uNear + textureLod(tDepth, uv, 0.0).r * (uFar - uNear)));
  }
${TONE}
${LET}${BENT}  void main() {
    vec3 glow = texture2D(tBloom, vUv).rgb;
    vec2 at = bent(glow.r);
${CONTACT(taps, `max(max(c.r + glow.r * uBloom, c.g + glow.g * uBloom), c.b + glow.b * uBloom) * uExposure > ${BLACK}`, 'at')}    c += glow * uBloom;
${FINAL}  }`;

/** The light version of BRIGHT: the glow, with the smoke over it, and the contact shadow of the place in the fourth channel. */
const BRIGHT_LEAN = (taps: number): string => /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tSmoke; uniform float uSmoke;
  uniform vec2 uTexel; uniform vec2 uHalf; uniform float uNear; uniform float uFar; uniform float uAo;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv) { return vec3((uv * 2.0 - 1.0) * uHalf, -(uNear + texture2D(tDepth, uv).r * (uFar - uNear))); }
  vec4 smoke;
  vec3 pick(vec2 o) {
    vec3 c = max(texture2D(tScene, vUv + o * uTexel).rgb, 0.0) * smoke.a + smoke.rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), k = max(l - 1.0, 0.0);
    return c * (k * k / (k + 0.5)) / max(l, 1e-4) / (1.0 + 0.04 * l);
  }
  float contact() {
    if (uAo <= 0.0) return 1.0;
    vec3 p = viewPos(vUv);
    vec3 px1 = viewPos(vUv + vec2(uTexel.x, 0.0)), px0 = viewPos(vUv - vec2(uTexel.x, 0.0));
    vec3 py1 = viewPos(vUv + vec2(0.0, uTexel.y)), py0 = viewPos(vUv - vec2(0.0, uTexel.y));
    vec3 dx = abs(px1.z - p.z) < abs(p.z - px0.z) ? px1 - p : p - px0;
    vec3 dy = abs(py1.z - p.z) < abs(p.z - py0.z) ? py1 - p : p - py0;
    vec3 n = normalize(cross(dx, dy));
    float occ = 0.0;
    for (int i = 0; i < ${taps}; i++) {
      float fi = float(i) + 0.5, r = sqrt(fi / float(${taps})) * 0.4, a = fi * 2.399963;
      vec3 v = viewPos(vUv + vec2(cos(a), sin(a)) * r / uHalf * 0.5) - p;
      float d2 = dot(v, v);
      occ += max(0.0, dot(n, v) - 0.03) / (d2 + 0.015) * (1.0 - smoothstep(0.25, 0.8, d2));
    }
    return 1.0 - 0.62 * (1.0 - exp(-uAo * occ * (3.2 / float(${taps}))));
  }
  void main() {
    smoke = vec4(0.0, 0.0, 0.0, 1.0);
    if (uSmoke > 0.5) { smoke = texture2D(tSmoke, vUv); smoke.a = 1.0 - smoke.a; }
    gl_FragColor = vec4((pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.25, contact());
  }`;

const FINISH_LEAN = /* glsl */ `
  uniform sampler2D tLet; uniform vec2 uHalf; uniform vec2 uShimmer; uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tSmoke; uniform float uSmoke;
  uniform float uBloom; uniform float uVignette; uniform float uExposure; uniform vec3 uFloor;
#ifdef FLOW
  uniform sampler2D tLast; uniform vec4 uWas; uniform float uFresh;
#endif
  varying vec2 vUv;
${TONE}
${LET}${BENT}  void main() {
    vec4 glow = texture2D(tBloom, vUv);
    vec2 at = bent(glow.r);
    vec3 c = max(texture2D(tScene, at).rgb, 0.0);
    // emitters are not shadowed
    c *= mix(glow.a, 1.0, smoothstep(0.9, 2.5, dot(c, vec3(0.2126, 0.7152, 0.0722))));
    if (uSmoke > 0.5) { vec4 s = texture2D(tSmoke, at); c = c * (1.0 - s.a) + s.rgb; }
    c += glow.rgb * uBloom;
${FINAL}  }`;

const SHOW = /* glsl */ `
  uniform sampler2D tScene; uniform vec3 uFloor; varying vec2 vUv;
${TONE}
  void main() {
    vec3 c = clamp(texture2D(tScene, vUv).rgb, 0.0, 1.0);
${SCREEN}  }`;

const ground = (taps: number): string => /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tDepth; uniform vec2 uTexel; uniform vec2 uHalf; uniform float uNear; uniform float uFar; uniform float uAo;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv) { return vec3((uv * 2.0 - 1.0) * uHalf, -(uNear + textureLod(tDepth, uv, 0.0).r * (uFar - uNear))); }
  void main() {
${CONTACT(taps, `max(max(c.r, c.g), c.b) > ${BLACK / 8}`)}
    gl_FragColor = vec4(c, 1.0);
  }`;

/** What the clouds' shaders need to know about the picture they are laid over. */
export const CLOUD_FRAME = {
  uDepth: { value: null as THREE.Texture | null },
  uScreen: { value: new THREE.Vector2(1, 1) },
  uNear: { value: 1 },
  uFar: { value: 200 },
  uCamPos: { value: new THREE.Vector3() },
  /** The picture without the clouds. */
  tUnder: { value: null as THREE.Texture | null },
};

type Uniforms = Record<string, THREE.IUniform>;

type Kind = Pick<THREE.RenderTargetOptions, 'type' | 'format' | 'internalFormat'>;
const HALF: Kind = { type: THREE.HalfFloatType };
/** Bright numbers without a fourth channel, in half the bytes. */
const SMALL: Kind = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' };
const target = (w: number, h: number, kind = HALF): THREE.WebGLRenderTarget =>
  new THREE.WebGLRenderTarget(w, h, { ...kind, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _view = new THREE.Vector4();

export class Post {
  private readonly kind: Kind;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(2, 2));
  private readonly bright: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly finish: THREE.ShaderMaterial;
  private readonly flowing: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private readonly ground: THREE.ShaderMaterial;
  /** Only where weapons are on trial: the game has not got it (docs/DECISIONS.md: nothing of the firing range goes into the game yet). */
  readonly guard: Guard | null;
  /** How far the cells of the guard, which lie still on the ground, stand off the picture. */
  private readonly slip = new THREE.Vector2();
  picture: THREE.WebGLRenderTarget | null = null;
  private comp: THREE.WebGLRenderTarget | null = null;
  private a: THREE.WebGLRenderTarget | null = null;
  private b: THREE.WebGLRenderTarget | null = null;
  /** The picture before this one, and the one that is drawn next; only while the game runs fast. */
  private last: THREE.WebGLRenderTarget | null = null;
  private next: THREE.WebGLRenderTarget | null = null;
  /** What the camera saw in the last picture: its middle and half its size. Null = there is no last picture. */
  private was: { x: number; y: number; hx: number; hy: number } | null = null;
  private w = 0;
  private h = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.OrthographicCamera,
    taps: number,
    /** The light version. */
    private readonly lean = false,
  ) {
    this.quad.frustumCulled = false;
    this.kind = lean ? SMALL : HALF;
    const mat = (fragmentShader: string, uniforms: Uniforms): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    const depth = (): Uniforms => ({ tScene: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1 }, uFar: { value: 200 }, uAo: { value: 0.5 } });
    const smoke = (): Uniforms => (lean ? { tSmoke: { value: null }, uSmoke: { value: 0 } } : {});
    this.bright = lean ? mat(BRIGHT_LEAN(taps), { ...depth(), ...smoke() }) : mat(BRIGHT, { tScene: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.blur = mat(BLUR, { tIn: { value: null }, uStep: { value: new THREE.Vector2() } });
    const end = (): Uniforms => ({ ...depth(), tBloom: { value: null }, tLet: { value: null }, uSlip: { value: this.slip }, uShimmer: { value: new THREE.Vector2() }, uBloom: { value: 0.5 }, uVignette: { value: 0.2 }, uExposure: { value: 1 }, uFloor: { value: new THREE.Vector3() } });
    this.finish = lean ? mat(unguarded(FINISH_LEAN), { ...end(), ...smoke() }) : mat(unguarded(finish(taps)), end());
    this.flowing = mat(unguarded(lean ? FINISH_LEAN : finish(taps)), { ...end(), ...smoke(), tLast: { value: null }, uWas: { value: new THREE.Vector4(1, 1, 0, 0) }, uFresh: { value: 1 } });
    this.flowing.defines = { FLOW: 1 };
    this.show = mat(SHOW, { tScene: { value: null }, uFloor: { value: new THREE.Vector3() } });
    this.ground = mat(ground(taps), depth());
    this.guard = style.lines ? new Guard((material, to) => this.pass(material, to), TONE, lean) : null;
  }

  resize(w: number, h: number, msaa: boolean): void {
    this.freeTargets();
    this.w = w;
    this.h = h;
    // Beside the depth a mark where the ground is seen (ground.ts), in the bytes that would lie idle otherwise.
    const marked = !this.lean;
    const depthTexture = marked ? new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat) : new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    this.picture = new THREE.WebGLRenderTarget(w, h, { ...this.kind, samples: msaa ? 4 : 0, depthBuffer: true, stencilBuffer: marked, resolveStencilBuffer: false, depthTexture, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const qw = Math.max(2, Math.round(w / 4));
    const qh = Math.max(2, Math.round(h / 4));
    this.a = target(qw, qh);
    this.b = target(qw, qh);
    this.guard?.resize(w / h);
    for (const m of [this.bright, this.finish, this.flowing, this.ground]) (m.uniforms.uTexel as THREE.IUniform<THREE.Vector2>).value.set(1 / w, 1 / h);
  }

  private pass(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.cam);
  }

  private depthOf(m: THREE.ShaderMaterial, picture: THREE.WebGLRenderTarget, ao: number): Uniforms {
    const U = m.uniforms;
    const { camera } = this;
    (U.tScene as THREE.IUniform).value = picture.texture;
    (U.tDepth as THREE.IUniform).value = picture.depthTexture;
    (U.uHalf as THREE.IUniform<THREE.Vector2>).value.set((camera.right - camera.left) / 2, (camera.top - camera.bottom) / 2);
    (U.uNear as THREE.IUniform).value = camera.near;
    (U.uFar as THREE.IUniform).value = camera.far;
    (U.uAo as THREE.IUniform).value = ao;
    return U;
  }

  /**
   * Draws a scene once with everything in it switched on, where nobody sees it: the graphics card builds its shaders at
   * the first use, and that takes long enough to be felt. A few pixels are enough for that.
   */
  prepare(scene: THREE.Scene = this.scene): void {
    const { picture } = this;
    if (!picture) return;
    const comp = this.over();
    for (const t of [picture, comp]) t.viewport.set(0, 0, 8, 8);
    const hidden: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (o.visible || (o as THREE.Light).isLight) return;
      o.visible = true;
      hidden.push(o);
    });
    if (scene === this.scene) {
      this.renderer.setRenderTarget(picture);
      this.renderer.render(scene, this.camera);
      this.prepareFlow(comp);
    } else this.lay(scene, picture, 0.5);
    for (const o of hidden) o.visible = false;
    for (const t of [picture, comp]) t.viewport.set(0, 0, t.width, t.height);
    this.renderer.setRenderTarget(null);
  }

  private flowReady = false;
  /** The two shaders of a fast game: they must be there when it is first made faster. */
  private prepareFlow(comp: THREE.WebGLRenderTarget): void {
    if (this.flowReady) return;
    this.flowReady = true;
    this.pass(this.flowing, comp);
    // One pixel in a corner of the page: a shader for the page is another one than for a hidden picture.
    const { renderer } = this;
    renderer.getViewport(_view);
    renderer.autoClear = false;
    renderer.setViewport(0, 0, 1, 1);
    this.pass(this.show, null);
    renderer.setViewport(_view);
    renderer.autoClear = true;
  }

  /** What the clouds are laid over; in the light version a picture of half the size for them alone. */
  private over(): THREE.WebGLRenderTarget {
    const k = this.lean ? 2 : 1;
    return (this.comp ??= target(Math.ceil(this.w / k), Math.ceil(this.h / k)));
  }

  /** The picture with its contact shadows, and the clouds over it. */
  private lay(clouds: THREE.Scene, picture: THREE.WebGLRenderTarget, ao: number): THREE.WebGLRenderTarget {
    const { renderer, camera } = this;
    const comp = this.over();
    if (this.lean) {
      renderer.setRenderTarget(comp);
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.setClearAlpha(1);
    } else {
      this.depthOf(this.ground, picture, ao);
      this.pass(this.ground, comp);
    }
    CLOUD_FRAME.uDepth.value = picture.depthTexture;
    CLOUD_FRAME.tUnder.value = picture.texture;
    CLOUD_FRAME.uScreen.value.set(comp.width, comp.height);
    CLOUD_FRAME.uNear.value = camera.near;
    CLOUD_FRAME.uFar.value = camera.far;
    CLOUD_FRAME.uCamPos.value.copy(camera.position);
    renderer.autoClear = false;
    renderer.setRenderTarget(comp);
    renderer.render(clouds, camera);
    renderer.autoClear = true;
    return comp;
  }

  /** How strongly the air shimmers over fire (1 = over burning oil), and the time it moves by. */
  readonly shimmer = new THREE.Vector2();

  /** The next picture starts anew: the last one shows another place. */
  forget(): void {
    this.was = null;
    this.guard?.forget();
  }

  /** `clouds` = what is laid over the picture, or null; `fresh` = the share of this picture in what is shown, the rest is what was shown before. */
  render(tier: Tier, clouds: THREE.Scene | null, fresh = 1): void {
    const { renderer, scene, camera, picture, a, b } = this;
    if (!picture || !a || !b) return;
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    if (this.lean) return this.end(tier, picture, clouds && this.lay(clouds, picture, 0), a, b, fresh);
    let from = picture;
    let ao = tier.ao;
    if (clouds) {
      from = this.lay(clouds, picture, ao);
      ao = 0;
    }
    (this.bright.uniforms.tScene as THREE.IUniform).value = from.texture;
    this.pass(this.bright, a);
    this.soften(a, b);
    const flows = fresh < 1;
    const F = this.depthOf(flows ? this.flowing : this.finish, picture, ao);
    (F.tScene as THREE.IUniform).value = from.texture;
    this.watch(F, tier, from.texture, a.texture, null);
    this.tone(F, tier, a);
    (F.uShimmer as THREE.IUniform<THREE.Vector2>).value.copy(this.shimmer);
    this.put(F, tier, fresh);
  }

  /** The last pass, onto the page; in a fast game by way of the picture before. */
  private put(F: Uniforms, tier: Tier, fresh: number): void {
    if (fresh >= 1) {
      this.was = null;
      this.pass(this.finish, null);
      return;
    }
    this.flow(F, fresh);
    const S = this.show.uniforms;
    (S.tScene as THREE.IUniform).value = this.last?.texture;
    (S.uFloor as THREE.IUniform<THREE.Vector3>).value.set(tier.floor[0], tier.floor[1], tier.floor[2]);
    this.pass(this.show, null);
  }

  /** The last passes of the light version. */
  private end(tier: Tier, picture: THREE.WebGLRenderTarget, smoke: THREE.WebGLRenderTarget | null, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, fresh: number): void {
    const B = this.depthOf(this.bright, picture, tier.ao);
    const F = (fresh < 1 ? this.flowing : this.finish).uniforms;
    for (const U of [B, F]) {
      (U.tSmoke as THREE.IUniform).value = smoke?.texture ?? null;
      (U.uSmoke as THREE.IUniform).value = smoke ? 1 : 0;
    }
    this.pass(this.bright, a);
    this.soften(a, b);
    (F.tScene as THREE.IUniform).value = picture.texture;
    this.watch(F, tier, picture.texture, a.texture, smoke?.texture ?? null);
    this.tone(F, tier, a);
    (F.uHalf as THREE.IUniform<THREE.Vector2>).value.set((this.camera.right - this.camera.left) / 2, (this.camera.top - this.camera.bottom) / 2);
    (F.uShimmer as THREE.IUniform<THREE.Vector2>).value.copy(this.shimmer);
    this.put(F, tier, fresh);
  }

  /** What the guard saw last: when, and where the camera stood when its maps were laid. */
  private seen = { t: 0, x: 0, y: 0, h: 0 };
  private watch(F: Uniforms, tier: Tier, scene: THREE.Texture, bloom: THREE.Texture, smoke: THREE.Texture | null): void {
    const { camera, seen, guard } = this;
    if (!guard) return;
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _up.setFromMatrixColumn(camera.matrixWorld, 1);
    const now = { t: this.shimmer.y, x: _right.dot(camera.position), y: _up.dot(camera.position), h: camera.top - camera.bottom };
    const { next, from, slip } = follow(seen, now);
    this.seen = next;
    guard.from.set(...from ?? [1, 0, 0]);
    guard.slip.copy(this.slip.set(...slip));
    const dt = now.t - seen.t;
    // After a gap it does not know what was shown meanwhile, and so few pictures cannot flash too often.
    if (!from || dt < 0 || dt > 0.25) {
      guard.forget();
      this.seen = now;
      guard.slip.copy(this.slip.set(0, 0));
    }
    (F.tLet as THREE.IUniform).value = guard.look({ scene, bloom, smoke, glow: tier.bloom, exposure: tier.exposure }, dt < 0 || dt > 0.25 ? 0 : dt);
  }

  /** Blurs `a`, by way of `b`. */
  private soften(a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget): void {
    const step = this.blur.uniforms.uStep as THREE.IUniform<THREE.Vector2>;
    const input = this.blur.uniforms.tIn as THREE.IUniform;
    input.value = a.texture;
    step.value.set(1 / a.width, 0);
    this.pass(this.blur, b);
    input.value = b.texture;
    step.value.set(0, 1 / a.height);
    this.pass(this.blur, a);
  }

  private tone(F: Uniforms, tier: Tier, glow: THREE.WebGLRenderTarget): void {
    (F.tBloom as THREE.IUniform).value = glow.texture;
    (F.uBloom as THREE.IUniform).value = tier.bloom;
    (F.uVignette as THREE.IUniform).value = tier.vignette;
    (F.uExposure as THREE.IUniform).value = tier.exposure;
    (F.uFloor as THREE.IUniform<THREE.Vector3>).value.set(tier.floor[0], tier.floor[1], tier.floor[2]);
  }

  private flow(F: Uniforms, fresh: number): void {
    const { camera } = this;
    const last = (this.last ??= target(this.w, this.h, this.kind));
    const next = (this.next ??= target(this.w, this.h, this.kind));
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _up.setFromMatrixColumn(camera.matrixWorld, 1);
    const at = { x: _right.dot(camera.position), y: _up.dot(camera.position), hx: (camera.right - camera.left) / 2, hy: (camera.top - camera.bottom) / 2 };
    const was = this.was ?? at;
    const kx = at.hx / was.hx;
    const ky = at.hy / was.hy;
    (F.uWas as THREE.IUniform<THREE.Vector4>).value.set(kx, ky, (at.x - was.x) / (2 * was.hx) + (1 - kx) / 2, (at.y - was.y) / (2 * was.hy) + (1 - ky) / 2);
    (F.tLast as THREE.IUniform).value = last.texture;
    (F.uFresh as THREE.IUniform).value = this.was ? fresh : 1;
    this.pass(this.flowing, next);
    this.was = at;
    this.last = next;
    this.next = last;
  }

  private freeTargets(): void {
    this.picture?.depthTexture?.dispose();
    for (const t of [this.picture, this.comp, this.a, this.b, this.last, this.next]) t?.dispose();
    this.picture = this.comp = this.a = this.b = this.last = this.next = null;
    this.was = null;
  }

  dispose(): void {
    this.freeTargets();
    for (const m of [this.bright, this.blur, this.finish, this.flowing, this.show, this.ground]) m.dispose();
    this.guard?.dispose();
    this.quad.geometry.dispose();
  }
}
