/**
 * The sonic boom of the slug: a front of pressure in the shape of a V. Its tip flies with the slug, its two arms run out to
 * the sides. It has no light and no colour of its own; one sees it by the air that it bends, by the dust that it drives
 * low over the ground, and by whom it knocks aside. All numbers are numbers of the look. [Claude, for testing]
 *
 * `bowPushes` gives it as a list of pushes along a line, in the form that smoke and dust of every weapon understand
 * (place, how wide, how long ago: the common push of the rocket launcher, `Push` in src/ui/look/fx/push.ts there).
 */
import * as THREE from 'three';
import { firm } from '../../../src/ui/look/gl/firm';
import { smokes } from '../../../src/ui/look/gl/veil';
import { feels, WIND_BACK, windOn } from '../../../src/ui/look/gl/wind';
import type { LightRig } from '../../../src/ui/look/lights';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from '../../../src/ui/look/gl/lit';
import { CLOUD_FRAME } from '../../../src/ui/look/gl/post';

/** Tiles a second of the slug; tiles that the front comes to each side, and how fast it gets there (1/s). */
export const BOW = { slug: 200, reach: 3.1, rush: 13 };

/** The straight way of a slug over the ground: where it begins, its direction, its length. */
export interface Way {
  x: number;
  y: number;
  angle: number;
  long: number;
}
/** The form of the common push. */
export interface Push {
  x: number;
  y: number;
  wide: number;
  age: number;
  of?: number;
}

/** How far to the side the front has come, `since` seconds after the slug went by. */
export const bowAt = (since: number): number => (since <= 0 ? 0 : BOW.reach * (1 - Math.exp(-since * BOW.rush)));
/** Seconds after the shot at which the front reaches a place, so far along the way and so far beside it; Infinity = never. */
export function bowMeets(along: number, beside: number): number {
  const b = Math.abs(beside);
  return b >= BOW.reach ? Infinity : Math.max(0, along) / BOW.slug - Math.log(1 - b / BOW.reach) / BOW.rush;
}
/** The V as pushes along the way, one every `every` tiles, those behind the slug only: each grows as the arms run outward. */
export function bowPushes(way: Way, age: number, every = 1.6, of?: number): Push[] {
  const list: Push[] = [];
  for (let s = every / 2; s < way.long; s += every) {
    const since = age - s / BOW.slug;
    if (since <= 0) break;
    list.push({ x: way.x + Math.cos(way.angle) * s, y: way.y + Math.sin(way.angle) * s, wide: bowAt(since), age: since, ...(of === undefined ? {} : { of }) });
  }
  return list;
}

const NOISE = /* glsl */ `
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p) { return 0.5 * nz(p) + 0.29 * nz(p * 2.13 + 7.1) + 0.15 * nz(p * 4.4 + 3.7) + 0.06 * nz(p * 9.1 + 1.3); }`;
/** A piece laid flat over the way: x along it, y to its side, in tiles. */
const FLAT = /* glsl */ `
  uniform vec3 uFrom; uniform vec3 uWay; uniform vec2 uBox; uniform float uWider;
  varying vec2 vP; varying vec3 vW; varying vec2 vX; varying vec2 vZ;
  vec4 seen(vec3 p) { return projectionMatrix * viewMatrix * vec4(p, 1.0); }
  void main() {
    vP = vec2((position.x + 0.5) * uBox.x, position.y * 2.0 * (uBox.y + uWider));
    vec3 side = vec3(-uWay.z, 0.0, uWay.x);
    vW = uFrom + uWay * vP.x + side * vP.y;
    gl_Position = seen(vW);
    vX = (seen(vW + uWay) - gl_Position).xy * 0.5; vZ = (seen(vW + side) - gl_Position).xy * 0.5;
    gl_Position.z = 0.0;
  }`;

const AIR = /* glsl */ `
  uniform sampler2D tUnder; uniform vec2 uScreen; uniform vec3 uTime; uniform vec2 uBox; // age, speed, seed
  ${HULL_PARS}
  ${NOISE}
  varying vec2 vP; varying vec3 vW; varying vec2 vX; varying vec2 vZ;
  void main() {
    float q = uTime.x - vP.x / uTime.y; if (q <= 0.0) discard;
    float w = ${BOW.reach.toFixed(2)} * (1.0 - exp(-q * ${BOW.rush.toFixed(1)})), s = abs(vP.y);
    // No front is a ruled line: here it is ahead a little, there it lags.
    w *= 0.93 + 0.14 * nz(vec2(vP.x * 0.45 + uTime.z * 60.0, sign(vP.y) * 4.0));
    float x = (s - w) / (0.24 + 0.1 * w), y = x + 2.1;
    float one = exp(-x * x), two = 0.5 * exp(-y * y);
    float k = exp(-q / 0.21) * smoothstep(0.0, 0.25, w) * smoothstep(0.0, 1.2, uBox.x - vP.x) * smoothstep(0.1, 0.6, nmBeside(vW.xz));
    if (max(one, two) * k < 0.02) discard;
    float push = (x * one + y * two) * k;
    vec2 way = vec2(0.35, sign(vP.y)) * push * -0.36;
    vec3 c = texture2D(tUnder, gl_FragCoord.xy / uScreen + vX * way.x + vZ * way.y).rgb;
    gl_FragColor = vec4(c * (1.0 + 0.42 * push + 0.08 * one * k), smoothstep(0.02, 0.16, max(one, two) * k));
  }`;

const SHEET = /* glsl */ `
  uniform vec3 uTime; uniform vec2 uBox; uniform vec3 uOwn; uniform vec3 uWay;
  uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCamPos; uniform vec3 uCamFwd;
  uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
  ${HULL_PARS}
  ${LIGHT_PARS}
  ${NOISE}
  varying vec2 vP; varying vec3 vW;
  // How much dust stands over a spot: x = in the two walls beside the furrow, y = in the sheet that runs outward.
  vec2 dust(vec2 p) {
    float q = uTime.x - p.x / uTime.y; if (q <= 0.0) return vec2(0.0);
    float s = abs(p.y), hand = p.y < 0.0 ? 17.0 : 0.0, seed = uTime.z * 90.0;
    float lumps = nz(vec2(p.x * 0.75 + seed, hand)), fine = nz(vec2(p.x * 2.6 + seed, hand + 5.0));
    // Two walls: thrown up and a little outward, they lean, come to pieces and sink.
    float mid = (0.2 + 0.62 * (1.0 - exp(-q * 3.2))) * (0.75 + 0.5 * lumps), thick = 0.17 + 0.5 * (1.0 - exp(-q * 2.2)) * (0.6 + 0.8 * fine);
    float y = (s - mid) / thick, body = exp(-y * y * (y < 0.0 ? 1.6 : 0.9));
    float curl = fb(vec2(p.x * 1.5 + seed, (s - mid) * 1.7 - q * 0.8 + hand)), tear = smoothstep(0.35, 1.7, q);
    float wall = body * smoothstep(0.16 + 0.3 * tear, 0.46 + 0.3 * tear, curl + 0.16 * lumps) * smoothstep(0.0, 0.045, q) * (1.0 - smoothstep(0.9, 2.3, q));
    // A sheet, low and fast, torn into tongues the way it runs.
    float early = exp(-q / 0.2);
    float f = ${BOW.reach.toFixed(2)} * (1.0 - exp(-q * ${(BOW.rush * 0.85).toFixed(1)})) * mix(0.7 + 0.5 * nz(vec2(p.x * 1.15 + seed, hand + 11.0)), 0.95 + 0.08 * fine, early) + 0.3 * q, u = s / max(f, 0.01);
    float strand = fb(vec2(p.x * 1.35 + seed + 0.9 * nz(p * 0.9 + 3.0), (s - 0.8 * f) * 1.25 + hand + 0.8 * nz(p * 1.1 + 9.0)));
    // Right behind the front the dust is pressed together: that crest is the V one sees.
    float crest = exp(-pow((s - f + 0.22 + 0.5 * q) / (0.2 + 0.8 * q), 2.0)) * exp(-q / 0.26) * smoothstep(0.12, 0.55, strand);
    float sheet = smoothstep(1.05, 0.88, u) * (crest * 1.5 + smoothstep(0.0, 0.8, u) * smoothstep(0.3 + 0.25 * tear, 0.68 + 0.2 * tear, strand) * exp(-q / 0.6) * 0.8) * smoothstep(0.0, 0.03, q);
    return vec2(wall, sheet);
  }
  uniform int uWindBits;
  ${WIND_BACK}
  void main() {
    vec2 seen = vP; float thick = 1.0, low = 0.0;
    if (uWindBits != 0) { vec2 on = nmWindFrom(vW.xz, uWindBits, false, thick, low) - vW.xz; seen += vec2(dot(on, normalize(uWay.xz)), dot(on, normalize(vec2(-uWay.z, uWay.x)))); if (thick < 0.004) discard; }
    vec2 a = dust(seen); float al = 1.0 - (1.0 - 0.93 * a.x) * (1.0 - 0.7 * min(a.y, 1.0));
    float ends = smoothstep(0.0, 1.6, uBox.x - seen.x) * smoothstep(-0.1, 0.6, seen.x);
    // It stands knee-high: whatever is taller looks out of it.
    float tall = 0.3 + 0.75 * a.x, scene = uNear + texture2D(uDepth, gl_FragCoord.xy / uScreen).r * (uFar - uNear);
    al *= ends * smoothstep(0.0, 0.35, nmBeside(vW.xz)) * smoothstep(-0.35, 0.15, scene - dot(vec3(vW.x, vW.y + tall, vW.z) - uCamPos, uCamFwd));
    if (al < 0.004) discard;
    float q = uTime.x - seen.x / uTime.y;
    // It has a lighter and a darker side: what stands between a spot and the light takes some of it away.
    vec3 sum = uAmbient * 0.95 + uSunCol * 0.36; vec2 from = uSunCol.r > 0.05 ? uSunDir.xz : vec2(0.0);
    vec3 at = vec3(vW.x, vW.y + 0.35, vW.z);
    for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; vec3 v = uFlashPos[i].xyz - at; float d = max(length(v), 0.45); vec3 l = uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w) * 0.55; sum += l; from += v.xz / d * l.b; }
    for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 l; vec3 c = uConeCol[i].rgb * nmConeSoft(at, i, l) * 0.7; sum += c; from += l.xz * c.r; }
    vec2 g = vec2(dot(from, uWay.xz), dot(from, vec2(-uWay.z, uWay.x))); g = g / max(length(g), 1e-3);
    vec2 b = dust(seen + g * 0.24); float self = clamp(1.0 + 1.5 * (a.x + 0.6 * a.y - b.x - 0.6 * b.y), 0.32, 1.7);
    sum *= self;
    // The slug's own light, from the middle: it falls on the inner flank of the walls.
    vec2 c = dust(seen - vec2(0.0, sign(seen.y) * 0.2)); sum += uOwn * clamp(1.0 + 1.3 * (a.x - c.x), 0.25, 1.8) / (0.9 + 0.3 * abs(seen.y));
    vec3 body = mix(vec3(0.27, 0.2, 0.135), vec3(0.2, 0.158, 0.115), a.y / max(a.x + a.y, 1e-3));
    vec3 c0 = body * sum * 0.31831 * 1.5 * al; if (uWindBits != 0) nmWindThick(c0, al, thick);
    gl_FragColor = vec4(c0, al);
  }`;

const plane = (scene: THREE.Scene, material: THREE.ShaderMaterial, order: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
};

/** What one sees of it: the air it bends, and the dust. */
export class Bow {
  private readonly U = {
    ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamFwd', 'uHull'),
    ...CLOUD_FRAME,
    uFrom: { value: new THREE.Vector3() }, uWay: { value: new THREE.Vector3(1, 0, 0) }, uBox: { value: new THREE.Vector2(1, 1) }, uTime: { value: new THREE.Vector3() }, uOwn: { value: new THREE.Vector3() }, uWindBits: { value: 0 }, uWider: { value: 0 },
  };
  private readonly air;
  private readonly sheet;
  private readonly wind;
  private readonly blow = { bits: 0, wider: 0 };
  constructor(scene: THREE.Scene) {
    const o = { uniforms: this.U, vertexShader: FLAT, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false } as const;
    this.air = plane(scene, new THREE.ShaderMaterial({ ...o, name: 'bow of air', fragmentShader: AIR }), -1);
    firm(this.air.material as THREE.ShaderMaterial);
    this.sheet = plane(scene, new THREE.ShaderMaterial({ ...o, name: 'bow of dust', fragmentShader: SHEET, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 3);
    this.wind = feels(this.sheet);
    smokes(this.sheet, { at: 'vW', late: true, quiet: true });
  }
  /** `ground` = height of the ground; `own` = the slug's light that falls on the dust now. */
  show(way: Way, ground: number, age: number, seed: number, own: Parameters<LightRig['flash']>[4], glow: number): void {
    const { U } = this;
    U.uFrom.value.set(way.x, ground + 0.06, way.y);
    U.uWay.value.set(Math.cos(way.angle), 0, Math.sin(way.angle));
    U.uBox.value.set(way.long, BOW.reach * 1.45);
    U.uTime.value.set(age, BOW.slug, seed);
    windOn(this.wind.owner, way.x + (Math.cos(way.angle) * way.long) / 2, way.y + (Math.sin(way.angle) * way.long) / 2, way.long / 2, age, this.blow);
    U.uWindBits.value = this.blow.bits;
    U.uWider.value = this.blow.wider;
    U.uOwn.value.set(own.r, own.g, own.b).multiplyScalar(glow);
    this.air.visible = age > 0 && age < way.long / BOW.slug + 0.7;
    this.sheet.visible = age > 0 && age < way.long / BOW.slug + 2.4;
  }
  hide(): void {
    this.air.visible = this.sheet.visible = false;
  }
  dispose(): void {
    for (const m of [this.air, this.sheet]) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
