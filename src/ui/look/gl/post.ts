/**
 * After the 3D picture is drawn: a few full-screen passes, written here (no bloom chain from a library).
 *
 *   1. bright    quarter size: keeps only what is brighter than white
 *   2. blur H, blur V    quarter size
 *   3. finish    full size: scene + bloom, contact shadow from the depth buffer (crevices, feet, wall bases), vignette,
 *                exposure, ACES tone curve, sRGB, the night's black floor, a dither that never lifts black
 *
 * While baked fire or smoke is in the picture, the scene goes through one more full-size pass first, so that the clouds
 * can be laid over it with the depth buffer at hand.
 *
 * In a fast game every picture flows out of the ones before it, like a long exposure: a crowd that races over pale sand
 * would blink otherwise. The last pass then keeps its picture in linear light, and one more pass shows it. While the
 * machine drives, it and the ground go different ways in the picture, and each is laid on its own last picture: both
 * stay sharp. Close around the machine, where its tracks and its shadow pass over the ground, no old picture is laid.
 * Where the machine races over a view at rest, the pass that shows the picture blurs it along its way (flow.ts), and one
 * more pass prepares that. The ground beside it stays sharp, and the picture that is kept is the sharp one.
 *
 * The light version does less at full size: the contact shadow is found at a quarter of the size and travels with the
 * glow, fire and smoke are drawn at half the size and laid over the picture by the last pass, and there is no shimmer.
 */
import * as THREE from 'three';
import type { Tier } from '../tiers';
import { MAX_HULL } from './lit';
import { most, pieces, WAY } from './pieces';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** One rectangle of the screen (pieces.ts), and where each place of it was in the last picture; outside of that = nowhere. */
const VS_FLOW = /* glsl */ `
  uniform vec4 uWas; uniform vec2 uOwn; attribute vec4 aBox; attribute float aWay; varying vec2 vUv, vWas;
  void main() {
    vUv = mix(aBox.xy, aBox.zw, uv);
    vWas = aWay > ${WAY.machine}.5 ? vec2(-1.0) : vUv * uWas.xy + (aWay > ${WAY.ground}.5 ? uOwn : uWas.zw);
    gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
  }`;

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
    c = aces(c * uExposure);
#ifdef FLOW
    vec3 last = texture2D(tLast, vWas).rgb;
    bool good = dot(last, vec3(1.0)) < 4.0 && vWas.x >= 0.0 && vWas.y >= 0.0 && vWas.x <= 1.0 && vWas.y <= 1.0;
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

const finish = (taps: number): string => /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tDepth;
  uniform vec2 uTexel; uniform vec2 uHalf; uniform float uNear; uniform float uFar; uniform vec2 uShimmer;
  uniform float uBloom; uniform float uAo; uniform float uVignette; uniform float uExposure; uniform vec3 uFloor;
#ifdef FLOW
  uniform sampler2D tLast; uniform float uFresh; varying vec2 vWas;
#endif
  varying vec2 vUv;
  vec3 viewPos(vec2 uv) {
    // orthographic camera: depth is linear, x and y follow the screen
    return vec3((uv * 2.0 - 1.0) * uHalf, -(uNear + textureLod(tDepth, uv, 0.0).r * (uFar - uNear)));
  }
${TONE}
  // Hot air bends what is seen through it, by a pixel or two. Where it is hot the glow of the fire tells.
  vec2 bent(float glow) {
    float k = uShimmer.x * smoothstep(0.02, 0.5, glow);
    if (k <= 0.0) return vUv;
    vec2 q = (vUv * 2.0 - 1.0) * uHalf * 7.0;
    float t = uShimmer.y;
    return vUv + k * ${SHIMMER.toFixed(4)} * vec2(sin(q.y * 1.7 + q.x * 0.6 + t * 9.0) + sin(q.y * 3.1 - q.x * 1.1 + t * 13.0), 0.6 * sin(q.x * 2.3 - q.y * 0.8 + t * 7.0)) / uHalf;
  }
  void main() {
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
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tSmoke; uniform float uSmoke;
  uniform float uBloom; uniform float uVignette; uniform float uExposure; uniform vec3 uFloor;
#ifdef FLOW
  uniform sampler2D tLast; uniform float uFresh; varying vec2 vWas;
#endif
  varying vec2 vUv;
${TONE}
  void main() {
    vec4 glow = texture2D(tBloom, vUv);
    vec3 c = max(texture2D(tScene, vUv).rgb, 0.0);
    // emitters are not shadowed
    c *= mix(glow.a, 1.0, smoothstep(0.9, 2.5, dot(c, vec3(0.2126, 0.7152, 0.0722))));
    if (uSmoke > 0.5) { vec4 s = texture2D(tSmoke, vUv); c = c * (1.0 - s.a) + s.rgb; }
    c += glow.rgb * uBloom;
${FINAL}  }`;

/** Readings of a place in each of the two passes that blur the machine: together they are as fine as their product. */
const READS = 8;
/** So much of the way the blur reaches to either side: half of it, and half of what the first pass blurs. */
const REACH = 0.5 + 0.5 / READS;
/** The machine as a camera sees it whose shutter stays open while it goes `uWay` over the picture. */
const MOVING = /* glsl */ `
  uniform vec2 uWay; uniform vec4 uBody[${MAX_HULL}]; uniform int uBodyN; uniform vec4 uReach;
  bool inside(vec4 box, vec2 p) { return p.x > box.x && p.y > box.y && p.x < box.z && p.y < box.w; }
  bool body(vec2 p) {
    for (int i = 0; i < uBodyN; i++) if (inside(uBody[i], p)) return true;
    return false;
  }
  vec2 along(int i) { return uWay * ((float(i) + 0.5) / ${READS}.0 - 0.5); }`;

/** The first of the two: the machine alone, blurred over an eighth of the way, and how much of each place it covers. */
const SWEEP = /* glsl */ `
  uniform sampler2D tScene; varying vec2 vUv;
${MOVING}
  void main() {
    vec4 sum = vec4(0.0);
    if (inside(uReach, vUv)) for (int i = 0; i < ${READS}; i++) {
      vec2 p = vUv + along(i) / ${READS}.0;
      if (body(p)) sum += vec4(clamp(textureLod(tScene, p, 0.0).rgb, 0.0, 1.0), 1.0);
    }
    gl_FragColor = sum / ${READS}.0;
  }`;

const SHOW = /* glsl */ `
  uniform sampler2D tScene; uniform vec3 uFloor; varying vec2 vUv;
#ifdef SWEPT
  uniform sampler2D tSwept;
${MOVING}
#endif
${TONE}
  void main() {
    vec3 c = clamp(texture2D(tScene, vUv).rgb, 0.0, 1.0);
#ifdef SWEPT
    if (inside(uReach, vUv)) {
      vec4 sum = vec4(0.0), ground = vec4(0.0);
      // The ground beside the machine is as sharp as ever; under it, where it shows through, it is that of the nearest places beside.
      bool under = body(vUv);
      for (int i = 0; i < ${READS}; i++) {
        vec2 p = vUv + along(i);
        sum += textureLod(tSwept, p, 0.0);
        if (under && !body(p)) ground += vec4(clamp(textureLod(tScene, p, 0.0).rgb, 0.0, 1.0), 1.0);
      }
      sum /= ${READS}.0;
      if (ground.a > 0.0) c = ground.rgb / ground.a;
      c = sum.a > 0.999 ? sum.rgb / sum.a : sum.rgb + c * (1.0 - sum.a);
    }
#endif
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
  /** The screen in pieces, for the pass that lays the last picture. */
  private readonly cut = new THREE.InstancedBufferGeometry();
  private readonly screen = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(this.cut);
  private readonly bright: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly finish: THREE.ShaderMaterial;
  private readonly flowing: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  /** The two passes of a machine that is blurred along its way. */
  private readonly sweep: THREE.ShaderMaterial;
  private readonly swept: THREE.ShaderMaterial;
  private readonly ground: THREE.ShaderMaterial;
  picture: THREE.WebGLRenderTarget | null = null;
  private comp: THREE.WebGLRenderTarget | null = null;
  private a: THREE.WebGLRenderTarget | null = null;
  private b: THREE.WebGLRenderTarget | null = null;
  /** The picture before this one, and the one that is drawn next; only while the game runs fast. */
  private last: THREE.WebGLRenderTarget | null = null;
  private next: THREE.WebGLRenderTarget | null = null;
  /** The machine alone, blurred; only while it goes fast over the picture. */
  private blurred: THREE.WebGLRenderTarget | null = null;
  /** What the camera saw in the last picture: its middle and half its size. Null = there is no last picture. */
  private was: { x: number; y: number; hx: number; hy: number } | null = null;
  private w = 0;
  private h = 0;
  /**
   * Where the machine is in the picture, as up to `parts` rectangles from their lower left to their upper right corner,
   * 0-1: itself, and with what of it passes over the ground beside it. Only asked for while it drives in a fast game.
   */
  parts = 0;
  readonly on = Array.from({ length: MAX_HULL }, () => new THREE.Vector4());
  readonly around = Array.from({ length: MAX_HULL }, () => new THREE.Vector4());
  /** The same for what is blurred with it, and over how much of the world's x and z. */
  readonly body = Array.from({ length: MAX_HULL }, () => new THREE.Vector4());
  readonly blurs = new THREE.Vector3();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.OrthographicCamera,
    taps: number,
    /** The light version. */
    private readonly lean = false,
  ) {
    this.quad.frustumCulled = this.screen.frustumCulled = false;
    const { cut } = this;
    cut.index = this.quad.geometry.index;
    for (const name of ['position', 'uv']) cut.setAttribute(name, this.quad.geometry.getAttribute(name));
    for (const [name, size] of [['aBox', 4], ['aWay', 1]] as const) cut.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(most(MAX_HULL) * size), size).setUsage(THREE.DynamicDrawUsage));
    this.slice({ x: 0, y: 0 });
    this.kind = lean ? SMALL : HALF;
    const mat = (fragmentShader: string, uniforms: Uniforms): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    const depth = (): Uniforms => ({ tScene: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1 }, uFar: { value: 200 }, uAo: { value: 0.5 } });
    const smoke = (): Uniforms => (lean ? { tSmoke: { value: null }, uSmoke: { value: 0 } } : {});
    this.bright = lean ? mat(BRIGHT_LEAN(taps), { ...depth(), ...smoke() }) : mat(BRIGHT, { tScene: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.blur = mat(BLUR, { tIn: { value: null }, uStep: { value: new THREE.Vector2() } });
    const end = (): Uniforms => ({ ...depth(), tBloom: { value: null }, uShimmer: { value: new THREE.Vector2() }, uBloom: { value: 0.5 }, uVignette: { value: 0.2 }, uExposure: { value: 1 }, uFloor: { value: new THREE.Vector3() } });
    this.finish = lean ? mat(FINISH_LEAN, { ...end(), ...smoke() }) : mat(finish(taps), end());
    this.flowing = mat(lean ? FINISH_LEAN : finish(taps), { ...end(), ...smoke(), tLast: { value: null }, uWas: { value: new THREE.Vector4(1, 1, 0, 0) }, uFresh: { value: 1 }, uOwn: { value: new THREE.Vector2() } });
    this.flowing.vertexShader = VS_FLOW;
    this.flowing.defines = { FLOW: 1 };
    this.show = mat(SHOW, { tScene: { value: null }, uFloor: { value: new THREE.Vector3() } });
    const moving = { uWay: { value: new THREE.Vector2() }, uBody: { value: this.body }, uBodyN: { value: 0 }, uReach: { value: new THREE.Vector4() } };
    this.sweep = mat(SWEEP, { tScene: { value: null }, ...moving });
    this.swept = mat(SHOW, { tScene: { value: null }, tSwept: { value: null }, uFloor: { value: new THREE.Vector3() }, ...moving });
    this.swept.defines = { SWEPT: 1 };
    this.ground = mat(ground(taps), depth());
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
    for (const m of [this.bright, this.finish, this.flowing, this.ground]) (m.uniforms.uTexel as THREE.IUniform<THREE.Vector2>).value.set(1 / w, 1 / h);
  }

  private pass(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, on: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = this.quad): void {
    on.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(on, this.cam);
  }

  /** Cuts the screen into the pieces of this picture, along whole pixels: a corner between two would shift all that is read in it by a hair, more with every picture. */
  private slice(back: { x: number; y: number }): void {
    const { cut, parts } = this;
    const [boxes, ways] = [cut.getAttribute('aBox') as THREE.InstancedBufferAttribute, cut.getAttribute('aWay') as THREE.InstancedBufferAttribute];
    const [w, h] = [Math.max(1, this.w), Math.max(1, this.h)];
    let n = 0;
    pieces(this.on.slice(0, parts), this.around.slice(0, parts), back, (x0, y0, x1, y1, way) => {
      boxes.setXYZW(n, Math.round(x0 * w) / w, Math.round(y0 * h) / h, Math.round(x1 * w) / w, Math.round(y1 * h) / h);
      ways.setX(n++, way);
    });
    cut.instanceCount = n;
    for (const a of [boxes, ways]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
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
    // three.js brings the places of the copies up to date once in every drawing, and its shadows count as part of the next
    // one. Without another in between, a list that has just grown would never reach the card: that kind of thing would
    // stay unseen, or lie over the picture as a black wedge.
    this.renderer.info.render.frame++;
    for (const t of [picture, comp]) t.viewport.set(0, 0, t.width, t.height);
    this.renderer.setRenderTarget(null);
  }

  private flowReady = false;
  /** The shaders of a fast game: they must be there when it is first made faster. */
  private prepareFlow(comp: THREE.WebGLRenderTarget): void {
    if (this.flowReady) return;
    this.flowReady = true;
    this.pass(this.flowing, comp, this.screen);
    this.pass(this.sweep, comp);
    // One pixel in a corner of the page: a shader for the page is another one than for a hidden picture.
    const { renderer } = this;
    renderer.getViewport(_view);
    renderer.autoClear = false;
    renderer.setViewport(0, 0, 1, 1);
    for (const m of [this.show, this.swept]) this.pass(m, null);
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

  /** How strongly the air shimmers over fire, 0-1, and the time it moves by. */
  readonly shimmer = new THREE.Vector2();

  /** The next picture starts anew: the last one shows another place. */
  forget(): void {
    this.was = null;
  }

  /** How far the ground has gone since the last picture, in the world's x and z. */
  private readonly went = new THREE.Vector3();

  /**
   * `clouds` = what is laid over the picture, or null; `fresh` = the share of this picture in what is shown, the rest is
   * what was shown before; `went` = how far the ground has gone since then (flow.ts), while the machine kept its place.
   */
  render(tier: Tier, clouds: THREE.Scene | null, fresh = 1, went = { x: 0, y: 0 }): void {
    this.went.set(went.x, 0, went.y);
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
    const show = this.blurs.lengthSq() > 0 && this.parts > 0 ? this.sweeps() : this.show;
    const S = show.uniforms;
    (S.tScene as THREE.IUniform).value = this.last?.texture;
    (S.uFloor as THREE.IUniform<THREE.Vector3>).value.set(tier.floor[0], tier.floor[1], tier.floor[2]);
    this.pass(show, null);
  }

  /** Blurs the machine, and gives what shows it over the sharp ground. The next picture is laid on the sharp one all the same. */
  private sweeps(): THREE.ShaderMaterial {
    const { sweep, swept, camera, blurs, body, parts } = this;
    const way = (sweep.uniforms.uWay as THREE.IUniform<THREE.Vector2>).value;
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _up.setFromMatrixColumn(camera.matrixWorld, 1);
    way.set(_right.dot(blurs) / (camera.right - camera.left), _up.dot(blurs) / (camera.top - camera.bottom));
    const all = body.slice(0, parts);
    (sweep.uniforms.uBodyN as THREE.IUniform).value = parts;
    const [x, y] = [Math.abs(way.x) * REACH, Math.abs(way.y) * REACH];
    const min = (of: 'x' | 'y'): number => Math.min(...all.map((b) => b[of]));
    const max = (of: 'z' | 'w'): number => Math.max(...all.map((b) => b[of]));
    (sweep.uniforms.uReach as THREE.IUniform<THREE.Vector4>).value.set(min('x') - x, min('y') - y, max('z') + x, max('w') + y);
    const blurred = (this.blurred ??= target(this.w, this.h));
    (sweep.uniforms.tScene as THREE.IUniform).value = this.last?.texture;
    this.pass(sweep, blurred);
    (swept.uniforms.tSwept as THREE.IUniform).value = blurred.texture;
    return swept;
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
    this.tone(F, tier, a);
    this.put(F, tier, fresh);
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
    const { camera, went } = this;
    const last = (this.last ??= target(this.w, this.h, this.kind));
    const next = (this.next ??= target(this.w, this.h, this.kind));
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _up.setFromMatrixColumn(camera.matrixWorld, 1);
    const at = { x: _right.dot(camera.position), y: _up.dot(camera.position), hx: (camera.right - camera.left) / 2, hy: (camera.top - camera.bottom) / 2 };
    const was = this.was ?? at;
    const kx = at.hx / was.hx;
    const ky = at.hy / was.hy;
    const [dx, dy] = [at.x - was.x, at.y - was.y];
    const own = (F.uOwn as THREE.IUniform<THREE.Vector2>).value.set(dx / (2 * was.hx) + (1 - kx) / 2, dy / (2 * was.hy) + (1 - ky) / 2);
    const ground = (F.uWas as THREE.IUniform<THREE.Vector4>).value.set(kx, ky, own.x - _right.dot(went) / (2 * was.hx), own.y - _up.dot(went) / (2 * was.hy));
    this.slice({ x: (ground.z - own.x) / kx, y: (ground.w - own.y) / ky });
    (F.tLast as THREE.IUniform).value = last.texture;
    (F.uFresh as THREE.IUniform).value = this.was ? fresh : 1;
    this.pass(this.flowing, next, this.screen);
    this.was = at;
    this.last = next;
    this.next = last;
  }

  private freeTargets(): void {
    this.picture?.depthTexture?.dispose();
    for (const t of [this.picture, this.comp, this.a, this.b, this.last, this.next, this.blurred]) t?.dispose();
    this.picture = this.comp = this.a = this.b = this.last = this.next = this.blurred = null;
    this.was = null;
  }

  dispose(): void {
    this.freeTargets();
    for (const m of [this.bright, this.blur, this.finish, this.flowing, this.show, this.sweep, this.swept, this.ground]) m.dispose();
    this.quad.geometry.dispose();
    this.cut.dispose();
  }
}
