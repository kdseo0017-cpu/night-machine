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
 */
import * as THREE from 'three';
import type { Tier } from '../tiers';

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
const CONTACT = (taps: number): string => /* glsl */ `    vec3 c = max(texture2D(tScene, vUv).rgb, 0.0);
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

const finish = (taps: number): string => /* glsl */ `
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

const ground = (taps: number): string => /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tDepth; uniform vec2 uTexel; uniform vec2 uHalf; uniform float uNear; uniform float uFar; uniform float uAo;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv) { return vec3((uv * 2.0 - 1.0) * uHalf, -(uNear + texture2D(tDepth, uv).r * (uFar - uNear))); }
  void main() {
${CONTACT(taps)}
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

const target = (w: number, h: number): THREE.WebGLRenderTarget =>
  new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

export class Post {
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(2, 2));
  private readonly bright: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly finish: THREE.ShaderMaterial;
  private readonly ground: THREE.ShaderMaterial;
  picture: THREE.WebGLRenderTarget | null = null;
  private comp: THREE.WebGLRenderTarget | null = null;
  private a: THREE.WebGLRenderTarget | null = null;
  private b: THREE.WebGLRenderTarget | null = null;
  private w = 0;
  private h = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.OrthographicCamera,
    taps: number,
  ) {
    this.quad.frustumCulled = false;
    const mat = (fragmentShader: string, uniforms: Uniforms): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    const depth = (): Uniforms => ({ tScene: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1 }, uFar: { value: 200 }, uAo: { value: 0.5 } });
    this.bright = mat(BRIGHT, { tScene: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.blur = mat(BLUR, { tIn: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.finish = mat(finish(taps), { ...depth(), tBloom: { value: null }, uBloom: { value: 0.5 }, uVignette: { value: 0.2 }, uExposure: { value: 1 }, uFloor: { value: new THREE.Vector3() } });
    this.ground = mat(ground(taps), depth());
  }

  resize(w: number, h: number, msaa: boolean): void {
    this.freeTargets();
    this.w = w;
    this.h = h;
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    this.picture = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: msaa ? 4 : 0, depthBuffer: true, depthTexture, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const qw = Math.max(2, Math.round(w / 4));
    const qh = Math.max(2, Math.round(h / 4));
    this.a = target(qw, qh);
    this.b = target(qw, qh);
    for (const m of [this.bright, this.finish, this.ground]) (m.uniforms.uTexel as THREE.IUniform<THREE.Vector2>).value.set(1 / w, 1 / h);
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
    const comp = (this.comp ??= target(this.w, this.h));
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
    } else this.lay(scene, picture, 0.5);
    for (const o of hidden) o.visible = false;
    for (const t of [picture, comp]) t.viewport.set(0, 0, this.w, this.h);
    this.renderer.setRenderTarget(null);
  }

  /** The picture with its contact shadows, and the clouds over it. */
  private lay(clouds: THREE.Scene, picture: THREE.WebGLRenderTarget, ao: number): THREE.WebGLRenderTarget {
    const { renderer, camera } = this;
    const comp = (this.comp ??= target(this.w, this.h));
    this.depthOf(this.ground, picture, ao);
    this.pass(this.ground, comp);
    CLOUD_FRAME.uDepth.value = picture.depthTexture;
    CLOUD_FRAME.tUnder.value = picture.texture;
    CLOUD_FRAME.uScreen.value.set(this.w, this.h);
    CLOUD_FRAME.uNear.value = camera.near;
    CLOUD_FRAME.uFar.value = camera.far;
    CLOUD_FRAME.uCamPos.value.copy(camera.position);
    renderer.autoClear = false;
    renderer.setRenderTarget(comp);
    renderer.render(clouds, camera);
    renderer.autoClear = true;
    return comp;
  }

  /** `clouds` = what is laid over the picture, or null. */
  render(tier: Tier, clouds: THREE.Scene | null): void {
    const { renderer, scene, camera, picture, a, b } = this;
    if (!picture || !a || !b) return;
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    let from = picture;
    let ao = tier.ao;
    if (clouds) {
      from = this.lay(clouds, picture, ao);
      ao = 0;
    }
    const step = this.blur.uniforms.uStep as THREE.IUniform<THREE.Vector2>;
    const input = this.blur.uniforms.tIn as THREE.IUniform;
    (this.bright.uniforms.tScene as THREE.IUniform).value = from.texture;
    this.pass(this.bright, a);
    input.value = a.texture;
    step.value.set(1 / a.width, 0);
    this.pass(this.blur, b);
    input.value = b.texture;
    step.value.set(0, 1 / a.height);
    this.pass(this.blur, a);
    const F = this.depthOf(this.finish, picture, ao);
    (F.tScene as THREE.IUniform).value = from.texture;
    (F.tBloom as THREE.IUniform).value = a.texture;
    (F.uBloom as THREE.IUniform).value = tier.bloom;
    (F.uVignette as THREE.IUniform).value = tier.vignette;
    (F.uExposure as THREE.IUniform).value = tier.exposure;
    (F.uFloor as THREE.IUniform<THREE.Vector3>).value.set(tier.floor[0], tier.floor[1], tier.floor[2]);
    this.pass(this.finish, null);
  }

  private freeTargets(): void {
    this.picture?.depthTexture?.dispose();
    for (const t of [this.picture, this.comp, this.a, this.b]) t?.dispose();
    this.picture = this.comp = this.a = this.b = null;
  }

  dispose(): void {
    this.freeTargets();
    for (const m of [this.bright, this.blur, this.finish, this.ground]) m.dispose();
    this.quad.geometry.dispose();
  }
}
