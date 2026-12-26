/**
 * The air over the whole field and the dust in it, computed on the graphics card while it happens (rockets.ts).
 *
 *   air    a coarse map of wind and pressure. Every blow is a jolt of pressure; it runs out as a wave, is thrown back by
 *          the base, runs along its wall and bends round its corners, because the wall is solid in this computation
 *   dust   a finer map that this wind carries: dust, soot, and how stirred the air is. All blows feed the same map, so
 *          their dust mixes by itself, piles up at the wall and parts there
 *
 * One draw lays both over the finished picture: the dust, and, where the pressure is steep, the ground behind it a little
 * beside its place. Nothing of it lies over the base. The way the dust is carried follows the smoke of melt.ts (branch
 * claude/weapons-thermite). [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import { firm } from '../gl/firm';
import { smokes } from '../gl/veil';
import { GROUND_Y } from '../dims';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { VS } from '../gl/relief';
import { feels, wind } from '../gl/wind';

/** Pixels of the two maps. */
const SIZE = { high: { air: 96, dust: 320 }, low: { air: 80, dust: 256 }, light: { air: 64, dust: 160 } } as const;
/** Tiles a second at which a wave runs; how fast the wind dies. */
const SOUND = 14;
const DRAG = 1.1;
/** Blows that act at once; seconds after which one no longer does. */
const MOST = 14;
const ACTS = 1.6;
/** Blows of others: strength per tile that they shove; of a cut: strength, and tiles from one jolt to the next. */
const OTHERS = { wide: 0.35, line: 0.3, apart: 4 } as const;

const NOISE = /* glsl */ `
  float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;
const HEAD = /* glsl */ `
  uniform sampler2D tAir; uniform sampler2D tDust; uniform vec3 uBox; uniform float uDt; uniform float uNow; uniform float uN;
  uniform int uBlowN; uniform vec4 uBlow[${MOST}]; // place, seconds since, strength; below 0 = a blow of others: it only moves what is there
  varying vec2 vUv;
  ${HULL_PARS}`;

/** One step of the wave. Wind on the faces between two cells (x: to the right, y: below), pressure in the middle of each. */
const WAVE = /* glsl */ `${HEAD}
  // the wind that the pressure makes on the right and the lower face of a cell; none goes through the wall
  vec2 made(vec2 uv, float s, float dx) {
    vec2 p = uBox.xy + uv * uBox.z; vec4 a = texture2D(tAir, uv);
    vec2 v = (a.rg - vec2(texture2D(tAir, uv + vec2(s, 0.0)).b - a.b, texture2D(tAir, uv + vec2(0.0, s)).b - a.b) * uDt / dx) * exp(-${DRAG.toFixed(2)} * uDt);
    v *= step(0.0, nmBeside(p)) * vec2(step(0.0, nmBeside(p + vec2(dx, 0.0))), step(0.0, nmBeside(p + vec2(0.0, dx))));
    vec2 rim = min(uv, 1.0 - uv); return v * (1.0 - 0.25 * smoothstep(0.08, 0.0, min(rim.x, rim.y)));
  }
  void main() {
    float s = 1.0 / uN, dx = uBox.z * s, c2 = ${(SOUND * SOUND).toFixed(1)}; vec2 p = uBox.xy + vUv * uBox.z, v = made(vUv, s, dx);
    float q = texture2D(tAir, vUv).b - uDt * c2 / dx * (v.x - made(vUv - vec2(s, 0.0), s, dx).x + v.y - made(vUv - vec2(0.0, s), s, dx).y);
    for (int i = 0; i < ${MOST}; i++) {
      if (i >= uBlowN) break;
      vec4 b = uBlow[i]; vec2 d = p - b.xy; float r2 = dot(d, d);
      // the jolt itself, and the hot gas that goes on spreading along the ground
      q += uDt * c2 * abs(b.w) * (4.2 * exp(-r2 / 0.8) * exp(-b.z / 0.05) / 0.05 + 1.5 * exp(-r2 / 3.0) * exp(-b.z / 0.45) / 0.45);
    }
    vec2 rim = min(vUv, 1.0 - vUv); q *= (1.0 - 0.25 * smoothstep(0.08, 0.0, min(rim.x, rim.y))) * exp(-0.8 * uDt) * step(0.0, nmBeside(p));
    gl_FragColor = vec4(v, q, 1.0);
  }`;
const CARRY = /* glsl */ `${HEAD}
  uniform vec2 uDrift; uniform float uAirN;
  ${NOISE}
  float field(vec2 p, float t) { return n2(p * 0.5 + vec2(t * 0.21, 3.0)) * 0.9 + n2(p * 1.2 - vec2(5.0, t * 0.55)) * 0.5 + n2(p * 2.6 + vec2(t * 0.9, -t * 0.7)) * 0.3 + n2(p * 5.7 + vec2(-t * 1.7, t)) * 0.12; }
  vec2 wind(vec2 uv) { float s = 0.5 / uAirN; return vec2(texture2D(tAir, uv - vec2(s, 0.0)).r, texture2D(tAir, uv - vec2(0.0, s)).g); }
  void main() {
    vec2 p = uBox.xy + vUv * uBox.z; float beside = nmBeside(p);
    if (beside < -0.05) { gl_FragColor = vec4(0.0); return; }
    vec4 was = texture2D(tDust, vUv); vec2 v = wind(vUv); float fast = length(v), e = 0.1;
    // eddies: strong where a blow has stirred the air, and hardly any elsewhere; none of them blows into the wall
    vec2 q = p - uDrift * uNow; float a = field(q, uNow);
    vec2 curl = vec2(field(q + vec2(0.0, e), uNow) - a, a - field(q + vec2(e, 0.0), uNow)) / e * (0.25 + 1.7 * min(was.b, 1.2));
    vec2 slow = uDrift * 0.6 + curl; float close = 1.0 - smoothstep(0.1, 1.2, beside);
    if (close > 0.0) { vec2 n = normalize(vec2(nmBeside(p + vec2(0.05, 0.0)) - beside, nmBeside(p + vec2(0.0, 0.05)) - beside) + 1e-5); slow -= n * min(dot(slow, n), 0.0) * close; }
    vec4 d = texture2D(tDust, vUv - (v + slow) * uDt / uBox.z);
    // where the wind runs together the dust gets thick, where it runs apart it thins
    float s = 1.0 / uAirN; float apart = (wind(vUv + vec2(s, 0.0)).x - wind(vUv - vec2(s, 0.0)).x + wind(vUv + vec2(0.0, s)).y - wind(vUv - vec2(0.0, s)).y) / (2.0 * s * uBox.z);
    d.rg *= 1.0 - clamp(apart, -6.0, 6.0) * uDt * 0.8;
    // a hard wind tears dust off the ground, here more and there less
    float loose = 0.25 + 1.5 * smoothstep(0.35, 0.75, n2(p * 0.9 + 11.0) * 0.6 + n2(p * 2.3) * 0.4);
    d.r += uDt * 1.5 * loose * smoothstep(1.2, 6.0, fast);
    d.b = d.b * exp(-0.55 * uDt) + uDt * 1.6 * smoothstep(0.8, 6.0, fast);
    for (int i = 0; i < ${MOST}; i++) {
      if (i >= uBlowN) break;
      vec4 b = uBlow[i]; if (b.z > 0.5 || b.w < 0.0) continue; vec2 o = p - b.xy; float r = length(o), to = atan(o.y, o.x), tongue = n2(vec2(to * 2.6 + b.x * 7.0, b.y)) ;
      float ring = smoothstep(2.6 * (0.45 + tongue), 0.4, r) * exp(-b.z / 0.18) * uDt * 5.0;
      d.r += ring * 0.9 * b.w; d.g += ring * 0.4 * b.w; d.b += ring * 0.7;
    }
    // it settles unevenly: some of it is gone soon, some hangs for long
    float torn = n2(q * 0.8 + 40.0) * 0.65 + n2(q * 2.3) * 0.35;
    d.rg -= uDt * ((0.1 + 0.45 * smoothstep(0.35, 0.8, torn)) * d.rg + 0.012 * torn); d.rg -= uDt * 3.0 * max(d.rg - 1.6, 0.0);
    vec2 rim = smoothstep(vec2(0.0), vec2(0.07), vUv) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - vUv);
    gl_FragColor = vec4(clamp(d.rgb, 0.0, 4.0) * rim.x * rim.y, 1.0);
  }`;

const GRID = 36;
const SEEN_V = /* glsl */ `
  uniform vec3 uBox; uniform vec3 uAmbient; uniform vec3 uSunCol; uniform vec3 uSunDir;
  ${LIGHT_PARS}
  varying vec3 vP; varying vec3 vSky; varying vec3 vGlow; varying vec2 vLean; varying vec2 vX; varying vec2 vZ;
  void main() {
    vec2 g = uBox.xy + (position.xy * 0.5 + 0.5) * uBox.z; vP = vec3(g.x, ${(GROUND_Y + 0.5).toFixed(2)}, g.y);
    vec3 L = uAmbient * 0.42 + uSunCol * max(uSunDir.y, 0.0) * 0.34; vGlow = vec3(0.0); vLean = vec2(0.0);
    for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 toL; L += uConeCol[i].rgb * nmConeSoft(vP, i, toL) * 0.2; }
    for (int i = 0; i < ${MAX_FLASH}; i++) {
      if (i >= uGlowN) break;
      vec3 to = uFlashPos[i].xyz - vP; float d = sqrt(dot(to, to) + 1.2); vec3 one = uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w) * 0.3; vGlow += one; vLean += to.xz / d * one.r;
    }
    vSky = L; vec4 at = projectionMatrix * viewMatrix * vec4(vP, 1.0);
    vX = (projectionMatrix * viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xy * 0.5; vZ = (projectionMatrix * viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xy * 0.5;
    gl_Position = at; gl_Position.z = 0.0;
  }`;
const SEEN_F = /* glsl */ `
  uniform sampler2D tAir; uniform sampler2D tDust; uniform vec3 uBox; uniform float uNow; uniform vec2 uDrift; uniform sampler2D tUnder; uniform vec2 uScreen; uniform float uThick; uniform float uBend; uniform vec3 uPale; uniform float uDay;
  ${HULL_PARS}
  ${NOISE}
  varying vec3 vP; varying vec3 vSky; varying vec3 vGlow; varying vec2 vLean; varying vec2 vX; varying vec2 vZ;
  void main() {
    vec2 at = (vP.xz - uBox.xy) / uBox.z; float beside = nmBeside(vP.xz), show = smoothstep(0.0, 0.35, beside); if (show <= 0.0) discard;
    // finer than the map: the edges are drawn out by small eddies that drift with it
    vec2 q = vP.xz - uDrift * uNow * 0.6, curl = vec2(n2(q * 2.3 + vec2(uNow * 0.4, 0.0)), n2(q * 2.3 + vec2(19.0, uNow * 0.4))) - 0.5, small = vec2(n2(q * 6.3 + curl * 3.0), n2(q * 6.3 + 31.0 - curl * 3.0)) - 0.5;
    vec2 to = at + (curl * 0.3 + small * 0.1) / uBox.z; vec3 d = texture2D(tDust, to).rgb; q += curl * 0.35;
    float fine = n2(q * 3.7) * 0.5 + n2(q * 8.3 + 5.0) * 0.32 + n2(q * 17.0) * 0.18;
    d.rg *= mix(0.25, 1.2, smoothstep(0.32, 0.62, n2(q * 0.9 + 3.0) * 0.6 + n2(q * 2.1) * 0.4)) * (0.35 + 1.4 * fine);
    float e = 0.35 / uBox.z, all = d.r + d.g; vec2 slope = vec2(texture2D(tDust, to + vec2(e, 0.0)).r - texture2D(tDust, to - vec2(e, 0.0)).r, texture2D(tDust, to + vec2(0.0, e)).r - texture2D(tDust, to - vec2(0.0, e)).r);
    float a = (1.0 - exp(-all * 1.15 * uThick)) * 0.8 * show;
    // which side of a billow the fire sees
    float turn = clamp(-dot(slope, vLean) * 1.6 / max(vGlow.r, 0.02) + (fine - 0.5) * 0.9, -0.75, 1.1);
    vec3 glow = vGlow * (1.0 + turn); glow /= 1.0 + 0.35 * glow.r;
    vec3 c = mix(vec3(0.075, 0.068, 0.062), uPale, d.r / max(all, 1e-3)) * (vSky * (1.0 + 0.35 * turn) + glow * 1.15);
    // whoever walks in it is still seen by its eyes
    vec2 su = gl_FragCoord.xy / uScreen; vec3 under = texture2D(tUnder, su).rgb;
    a *= 1.0 - 0.8 * (1.0 - smoothstep(0.5, 0.85, a)) * smoothstep(0.25, 1.0, under.r) * smoothstep(0.45, 0.2, under.g / max(under.r, 1e-3));
    // by day it lies low: dark bodies stand up out of it, above all where they press against the wall
    a *= 1.0 - uDay * (1.0 - smoothstep(0.03, 0.2, dot(under, vec3(0.2126, 0.7152, 0.0722)))) * mix(0.85, 0.6, smoothstep(1.0, 5.0, beside));
    a *= 1.0 - 0.45 * uDay * (1.0 - smoothstep(1.0, 4.0, beside));
    vec4 o = vec4(c * a, a);
    // dense air: what lies behind the front of a wave is seen beside its place
    if (uBend > 0.0) {
      float s = 0.3 / uBox.z; vec2 g = vec2(texture2D(tAir, at + vec2(s, 0.0)).b - texture2D(tAir, at - vec2(s, 0.0)).b, texture2D(tAir, at + vec2(0.0, s)).b - texture2D(tAir, at - vec2(0.0, s)).b) / 60.0;
      // where it strikes the air is all fire; the wave is seen once it has left that, broken and weaker here than there;
      // near the wall it is not seen at all: it is thrown back there, and would show what reaches out over the wall twice
      float k = length(g), on = smoothstep(0.1, 0.5, k) * smoothstep(2.2, 4.5, beside); g *= (0.35 + 1.1 * n2(vP.xz * 0.7 + 7.0)) * min(1.0, 0.75 / max(k, 1e-3)) * smoothstep(3.0, 1.2, k);
      if (on > 0.01) { vec3 bent = texture2D(tUnder, su + (vX * g.x + vZ * g.y) * 0.55 * uBend).rgb; o = vec4(o.rgb + bent * on * (1.0 - o.a), 1.0 - (1.0 - o.a) * (1.0 - on)); }
    }
    if (o.a < 0.003) discard;
    gl_FragColor = o;
  }`;

export interface Jolt {
  x: number;
  y: number;
  age: number;
  /** 1 = as most of them; the wave of one under ~0.6 is not seen, only felt by the dust. */
  power: number;
}

export class Haze {
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly mats: Record<'wave' | 'carry', THREE.ShaderMaterial>;
  private readonly seen: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private air: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private dust: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly blows = Array.from({ length: MOST }, () => new THREE.Vector4());
  private readonly box = new THREE.Vector3();
  private readonly size;
  private owed = 0;
  /** Seconds that the dust has not been carried yet. */
  private waits = 0;
  private other = false;
  private now = 0;
  /** Seconds since the last blow: after a while the maps are empty and nothing is computed. */
  private quiet = 1000;
  /** Seconds since a blow of others last moved it. */
  private alone = 1000;
  private readonly mine: { readonly owner: number };
  /** Bytes its maps take on the card. */
  readonly bytes: number;

  constructor(scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, quality: 'high' | 'low' | 'light', order: number, drift: readonly [number, number]) {
    this.size = SIZE[quality];
    const wind = { value: new THREE.Vector2(...drift) };
    const make = (fragmentShader: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { ...sharedUniforms('uHull'), tAir: { value: null }, tDust: { value: null }, uBox: { value: this.box }, uDt: { value: 0 }, uNow: { value: 0 }, uN: { value: 1 }, uAirN: { value: this.size.air }, uBlowN: { value: 0 }, uBlow: { value: this.blows }, uDrift: wind },
    });
    this.mats = { wave: make(WAVE), carry: make(CARRY) };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mats.wave);
    this.quad.frustumCulled = false;
    this.quad.matrixAutoUpdate = false;
    this.cam.matrixAutoUpdate = false;
    const target = (size: number): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.air = [target(this.size.air), target(this.size.air)];
    this.dust = [target(this.size.dust), target(this.size.dust)];
    this.bytes = 16 * (this.size.air ** 2 + this.size.dust ** 2);
    this.seen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, GRID, GRID), new THREE.ShaderMaterial({
      name: 'haze', vertexShader: SEEN_V, fragmentShader: SEEN_F, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uHull'),
        tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen, tAir: { value: null }, tDust: { value: null }, uBox: { value: this.box }, uNow: { value: 0 }, uDrift: wind, uThick: { value: 1 }, uBend: { value: quality === 'light' ? 0 : 1 }, uPale: { value: new THREE.Vector3(0.4, 0.27, 0.165) }, uDay: { value: 0 },
      },
    }));
    this.seen.name = 'haze';
    this.seen.frustumCulled = false;
    this.seen.renderOrder = order;
    this.seen.visible = false;
    scene.add(this.seen);
    firm(this.seen.material);
    smokes(this.seen, { at: 'vP' });
    this.mine = feels(this.seen);
    // Its shaders are built now: at the first shot that would be felt.
    this.lay(0, 0, 40);
    this.step(1 / 60, []);
    this.carry(1 / 60);
  }

  /** Which part of the ground the maps cover: middle, and tiles from side to side. */
  lay(x: number, y: number, across: number): void {
    if (this.box.z === across && this.box.x === x - across / 2 && this.box.y === y - across / 2) return;
    this.box.set(x - across / 2, y - across / 2, across);
    const { renderer } = this;
    const was = renderer.getRenderTarget();
    const color = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    for (const t of [...this.air, ...this.dust]) {
      renderer.setRenderTarget(t);
      renderer.clear();
    }
    renderer.setClearColor(color, alpha);
    renderer.setRenderTarget(was);
  }

  private pass(name: 'wave' | 'carry', to: THREE.WebGLRenderTarget, dt: number): void {
    const m = this.mats[name];
    const set = (key: string, value: unknown): void => {
      (m.uniforms[key] as THREE.IUniform).value = value;
    };
    set('tAir', this.air[0].texture);
    set('tDust', this.dust[0].texture);
    set('uDt', dt);
    set('uNow', this.now);
    set('uN', to.width);
    this.quad.material = m;
    const { renderer } = this;
    const was = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(to);
    renderer.render(this.quad, this.cam);
    renderer.autoClear = auto;
    renderer.setRenderTarget(was);
  }
  private step(dt: number, jolts: readonly Jolt[]): void {
    const some = jolts.filter((b) => b.age >= 0 && b.age < ACTS).slice(-MOST);
    some.forEach((b, i) => (this.blows[i] as THREE.Vector4).set(b.x, b.y, b.age, b.power));
    for (const m of Object.values(this.mats)) (m.uniforms.uBlowN as THREE.IUniform).value = some.length;
    this.pass('wave', this.air[1], dt);
    this.air.reverse();
  }
  /** What the blows of others do to this air (gl/wind.ts); they bring no dust of their own. Along a cut the air is torn at a few places. */
  private others(): Jolt[] {
    const found: Jolt[] = [], { x: x0, y: y0, z: across } = this.box;
    const near = (x: number, y: number): boolean => x > x0 && y > y0 && x < x0 + across && y < y0 + across;
    wind.each(this.mine.owner, (b, line) => {
      if (b.age >= ACTS) return;
      if (!line) {
        if (near(b.x, b.z)) found.push({ x: b.x, y: b.z, age: b.age, power: -Math.min(1.2, OTHERS.wide * b.wide) });
        return;
      }
      const long = Math.hypot(b.x2 - b.x, b.z2 - b.z);
      for (let d = OTHERS.apart / 2; d < long && found.length < 6; d += OTHERS.apart) {
        const [x, y] = [b.x + ((b.x2 - b.x) * d) / long, b.z + ((b.z2 - b.z) * d) / long];
        if (near(x, y)) found.push({ x, y, age: b.age, power: -OTHERS.line });
      }
    });
    return found;
  }
  private carry(dt: number): void {
    this.pass('carry', this.dust[1], dt);
    this.dust.reverse();
  }

  update(dt: number, jolts: readonly Jolt[]): void {
    this.now += dt;
    this.quiet = jolts.some((b) => b.age < ACTS) ? 0 : this.quiet + dt;
    if (this.quiet > 14) return;
    const others = this.others(), all = [...others, ...jolts];
    this.alone = others.length > 0 ? 0 : this.alone + dt;
    // A wave must not run further than about half a cell in one step.
    const most = (0.65 * this.box.z) / this.size.air / SOUND;
    this.owed += dt;
    // Some seconds after the last wave the air stands still.
    const n = Math.min(this.quiet, this.alone) > 2.5 ? 0 : Math.min(4, Math.ceil(this.owed / most));
    for (let i = 0; i < n; i++) this.step(Math.min(most, this.owed / n), all);
    this.owed = 0;
    // Dust is slow: every other picture is enough for it, and saves a pass.
    this.waits += dt;
    this.other = !this.other;
    if (this.other && this.waits < 0.03) return;
    this.carry(Math.min(this.waits, 0.07));
    this.waits = 0;
  }

  /** `thick` = how much of it is seen; `pale` = the colour of its dust, by night lighter; `day` 0-1: it lies low, so that bodies are not paled by it. */
  show(thick: number, pale: number, bend: boolean, day: number): boolean {
    const { uniforms } = this.seen.material;
    const set = (key: string, value: unknown): void => {
      (uniforms[key] as THREE.IUniform).value = value;
    };
    const fade = Math.max(0, Math.min(1, (14 - this.quiet) / 4));
    this.seen.visible = fade > 0;
    set('tAir', this.air[0].texture);
    set('tDust', this.dust[0].texture);
    set('uNow', this.now);
    set('uThick', thick * fade);
    set('uDay', day);
    (uniforms.uPale as { value: THREE.Vector3 }).value.set(0.4, 0.27, 0.165).multiplyScalar(pale);
    if (!bend) set('uBend', 0);
    return this.seen.visible;
  }

  dispose(): void {
    for (const t of [...this.air, ...this.dust]) t.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
    this.quad.geometry.dispose();
    this.seen.removeFromParent();
    this.seen.geometry.dispose();
    this.seen.material.dispose();
  }
}
