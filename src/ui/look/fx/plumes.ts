/**
 * Many baked clouds of fire and smoke in ONE draw call: the shader of gl/clouds.ts, with everything that differs from
 * cloud to cloud read per copy. A cloud may also be turned on the ground: the camera looks almost straight down, so a
 * bake that was computed along +x serves every direction; the light of every side is turned back into the bake.
 */
import * as THREE from 'three';
import { smokes } from '../gl/veil';
import { smoothstep } from '../noise';
import { uploadRange } from '../gl/batch';
import { moment, type At, type Bake, type Moment } from '../gl/baked';
import { CLOUD_FRAG } from '../gl/clouds';
import { sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { feels, WIND_BACK, windBox } from '../gl/wind';
import { PUSH_BACK, PUSH_UNIFORMS, reached } from './push';
import type { Casts } from './shade';

/** How a bake is played: the words of `BLAST` in gl/clouds.ts. Times count from the start of the fire. */
export interface PlumeLook {
  /** The simulation's second in which the fire starts. */
  ignite: number;
  /** Seconds in which the fire goes out, and in which the smoke thins out. */
  burn: readonly [number, number];
  thin: readonly [number, number];
  fire: number;
  /** How much its dim parts are held back, early and late, and the seconds between which that changes. */
  toe: readonly [number, number];
  even?: readonly [number, number];
  inner: number;
  /** What stays of the fire with flashes reduced, and how much yellower it burns then. */
  calm: { fire: number; shift: number };
  soot: readonly [number, number, number];
  pale: readonly [number, number, number];
  /** How much yellower than a real one it burns. */
  shift?: number;
  /** Black smoke keeps its folds when its fire is out: dull embers under it, and a grey light from the side of the base. From and to: seconds in which that comes. */
  late?: { from: number; to: number; ember: number; grey: number };
  /** How much of its stored speed carries it from one picture to the next; 1 if absent. Very fast jets need less, or pieces of them land far away. */
  carried?: number;
  /** Half the width and half the height of the box it was computed in (tiles of the bake), and over how many tiles its smoke frays before that: what has reached the side of the box ends there as if cut. */
  box?: readonly [number, number, number];
  /** How it goes (Plume.leave): one or two places (tiles of the bake) over which it stands longest, as a column, half the width of such a column, and by how many tiles a tile of its height leans with the wind, on the map. */
  leaves?: { over: readonly (readonly [number, number])[]; wide: number; lean: readonly [number, number] };
  /** By how many tiles of the bake its outline is torn out and in, at most about 0.8 of it each way; no two clouds alike. Its middle and young fire are hardly bent. Without it the outline is that of the bake. */
  ragged?: number;
  /** Several blows burn in it one after the other: its light may swell again. */
  several?: boolean;
}

export interface Plume {
  x: number;
  y: number;
  z: number;
  /** Whether it stays off the base; a number above 1 = so many tiles more or less of a ragged edge there; below 0 = it may lie so far in over the wall. */
  outside: boolean | number;
  /** Tiles per tile of the simulation, its turn on the map, and whether it is mirrored: left and right of the way it is turned change places. */
  scale: number;
  turn: number;
  mirrored: boolean;
  /** Seconds of the simulation. */
  t: number;
  /** 0-1 on top of its own fading. */
  fade: number;
  bright: number;
  /** Place of its own lamp in the shared lights (LightRig.place), or -1. */
  own: number;
  calm: boolean;
  /** Seconds since it began: later blows push it (push.ts); without it nothing does. Those with its number `of` do not, it knows them already. */
  age?: number | undefined;
  of?: number | undefined;
  /** 0-1: how far it has gone: around its columns it thins out first and shows the ground; they lean with the wind, fray on the lee side and go last. */
  leave?: number;
}

/** One number per name: where in the copies' numbers it lies. */
const PARTS = ['iOrigin', 'iWinA', 'iWinB', 'iMix', 'iBox', 'iLook', 'iMore', 'iLate', 'iWind'] as const;
type Part = (typeof PARTS)[number];

function swap(text: string, from: string, to: string): string {
  if (!text.includes(from)) throw new Error(`plumes: gl/clouds.ts no longer has "${from}"`);
  return text.replace(from, to);
}

const VERT = /* glsl */ `
  attribute vec4 iOrigin; // place, own lamp
  attribute vec4 iWinA; attribute vec4 iWinB; attribute vec4 iMix; attribute vec4 iBox;
  attribute vec4 iLook; // scale, -1 = mirrored, fade, toe
  attribute vec4 iMore; // inner, after, outside, turn
  attribute vec4 iWind; flat varying float vWind; // which blows of others move it
  attribute vec4 iLate; // embers under it, grey light from the base, which blows push it, whole number: how far its fire has cooled (of 64), the rest: how far it has gone
  uniform vec3 uCamRight; uniform vec3 uCamUp;
  varying vec2 vP;
  flat varying vec4 vOrigin; flat varying vec4 vWinA; flat varying vec4 vWinB; flat varying vec4 vMix; flat varying vec4 vLook; flat varying vec4 vMore; flat varying vec2 vLate; flat varying vec2 vTurn; flat varying float vPush; flat varying vec2 vGone;
  void main() {
    vLate = iLate.xy; vPush = iLate.z; vWind = iWind.x; vGone = vec2(fract(iLate.w) / 0.98, floor(iLate.w) / 64.0);
    vP = iBox.xy + (position.xy + 0.5) * iBox.zw;
    vOrigin = iOrigin; vWinA = iWinA; vWinB = iWinB; vMix = iMix; vLook = iLook; vMore = iMore; vTurn = vec2(cos(iMore.w), sin(iMore.w));
    vec2 q = vec2(vP.x * iLook.y, vP.y);
    q = vec2(q.x * vTurn.x - q.y * vTurn.y, q.x * vTurn.y + q.y * vTurn.x) * iLook.x;
    gl_Position = projectionMatrix * viewMatrix * vec4(iOrigin.xyz + uCamRight * q.x - uCamUp * q.y, 1.0);
    gl_Position.z = 0.0;
  }`;

function fragment(): string {
  let f = CLOUD_FRAG;
  f = swap(f, 'uniform vec4 uWinA; uniform vec4 uWinB;', '#define uWinA vWinA\n#define uWinB vWinB\n');
  f = swap(f, 'uniform vec2 uScale;', '\n#define uScale vLook.xy\n');
  f = swap(f, 'uniform float uToe; uniform vec4 uMix;', '#define uToe vLook.w\n#define uMix vMix\n');
  f = swap(f, 'uniform vec3 uOrigin;', '#define uOrigin vOrigin.xyz\n');
  f = swap(f, 'uniform float uFade; uniform float uInner; uniform float uAfter; uniform float uOutside;', '\n#define uFade vLook.z\n#define uInner vMore.x\n#define uAfter vMore.y\n#define uOutside vMore.z\n');
  f = swap(f, 'uniform int uOwn;', '\n#define uOwn int(vOrigin.w)\n');
  // The light comes from the sides of the world, the bake knows its own.
  f = swap(f, 'void nmAdd(vec3 dir, vec3 col) {', 'void nmAdd(vec3 dir, vec3 col) {\n  dir.xz = vec2(dir.x * vTurn.x + dir.z * vTurn.y, dir.z * vTurn.x - dir.x * vTurn.y);');
  f = swap(f, 'vec3 P = uOrigin + vec3(p.x * uScale.y, tall, (p.y + tall * CS) / SN) * uScale.x;', 'vec2 flatAt = vec2(vP.x * uScale.y, vP.y); flatAt = vec2(flatAt.x * vTurn.x - flatAt.y * vTurn.y, flatAt.x * vTurn.y + flatAt.y * vTurn.x);\n    vec3 P = uOrigin + vec3(flatAt.x, tall, (flatAt.y + tall * CS) / SN) * uScale.x;');
  // Smoke of a great fire hangs over burning ground: it takes more of the light from below, or it is lost in the night.
  f = swap(f, 'nmB * B.y', 'nmB * B.y * (1.0 + 6.0 * min(uInner, 1.0))');
  // The fire is out, but the smoke is no cut-out: the base lights the side that faces it, and embers glow up into its folds.
  f = swap(f, 'nmGather(P);\n    if', 'nmGather(P);\n    if (vLate.y > 0.0) { vec2 home = uHull[0].xy - P.xz; float away = length(home); nmAdd(normalize(vec3(home.x / away, 0.45, home.y / away)), vec3(0.8, 0.9, 1.0) * vLate.y / (1.0 + 0.012 * away * away)); }\n    if');
  f = swap(f, '    // nothing from outside hangs over the base', `    if (vLate.x > 0.0) {
      float side = (A.x + A.y + A.z + A.w) * 0.25 / max(alpha, 0.05), fold = smoothstep(0.34, 0.06, side), glow = nmBillow(P.xz * 1.3 + uOrigin.xz * 0.7);
      c += nmCooled(vec3(0.92, 0.27, 0.05)) * vLate.x * al * fold * glow * glow;
    }
    // nothing from outside hangs over the base`);
  // Great clouds end before the base in billows, not along a ruled line (`outside` = tiles of that, 1 = as a shell's).
  f = swap(f, 'smoothstep(-0.05, 0.3, nmBeside(P.xz)), uOutside)', 'smoothstep(-0.05, 0.3 + 0.3 * step(1.5, uOutside), nmBeside(P.xz) + max(-uOutside, 0.0) - max(uOutside - 1.0, 0.0) * nmBillow(P.xz)), step(0.01, abs(uOutside)))');
  // Later blows have moved it: what is seen here came from somewhere else.
  f = swap(f, 'vec2 p = vP;', `vec2 p = vP; float thick = 1.0, glare = 0.0;
    if (vPush > 0.5) {
      vec2 on = vec2(p.x * uScale.y, p.y); on = vec2(on.x * vTurn.x - on.y * vTurn.y, on.x * vTurn.y + on.y * vTurn.x) * uScale.x;
      on = (nmCameFrom(uOrigin.xz + vec2(on.x, on.y / SN), int(vPush), thick, glare) - uOrigin.xz) * vec2(1.0, SN) / uScale.x;
      if (thick < 0.004) discard;
      p = vec2((on.x * vTurn.x + on.y * vTurn.y) * uScale.y, on.y * vTurn.x - on.x * vTurn.y);
    }
    float nmFlat = 0.0;
    if (vWind > 0.5) {
      vec2 on = vec2(p.x * uScale.y, p.y); on = vec2(on.x * vTurn.x - on.y * vTurn.y, on.x * vTurn.y + on.y * vTurn.x) * uScale.x;
      on = (nmWindFrom(uOrigin.xz + vec2(on.x, on.y / SN), int(vWind), false, thick, nmFlat) - uOrigin.xz) * vec2(1.0, SN) / uScale.x;
      if (thick < 0.004) discard;
      p = vec2((on.x * vTurn.x + on.y * vTurn.y) * uScale.y, on.y * vTurn.x - on.x * vTurn.y);
    }
    if (uRagged > 0.0) {
      // a gas that was computed has long smooth flanks; beside another smoke they look cut. Its turn is what tells one cloud from the next.
      // It is bent towards its rim, softly enough that nothing folds over; its middle and young fire hardly.
      vec4 win = mix(uWinA, uWinB, uMix.x); float rim = smoothstep(0.25, 0.85, length((p - win.xy) / (win.z * vec2(0.5, 0.5 * uAspect))));
      vec2 n = mat2(0.8, 0.6, -0.6, 0.8) * p * 0.24 + fract(vMore.w * 7.31) * 61.0;
      vec2 big = vec2(nmSoft(n), nmSoft(n + 17.3)) - 0.5, small = vec2(nmSoft(n * 2.9 + big * 1.5), nmSoft(n * 2.9 + big * 1.5 + 41.7)) - 0.5, fine = vec2(nmSoft(n.yx * 7.3 + small), nmSoft(n.yx * 7.3 + small + 23.9)) - 0.5;
      p += (big + small * 0.42 + fine * 0.17) * uRagged * mix(0.12, 1.0, vGone.y) * mix(0.15, 1.0, rim);
    }
    if (vGone.x > 0.0) {
      vec2 to = uLeaves.yz * vec2(1.0, SN) * vGone.x * 16.0 * texture(tAux, vec3((p - uWinB.xy) / (uWinB.z * vec2(1.0, uAspect)) + 0.5, uWinB.w)).z;
      p -= vec2((to.x * vTurn.x + to.y * vTurn.y) * uScale.y, to.y * vTurn.x - to.x * vTurn.y);
    }`);
  f = swap(f, 'float tall = X.z * 16.0;', 'float tall = X.z * 16.0 * (1.0 - 0.78 * nmFlat);');
  // What still glows in it cools from orange to a dull brown. A real body would turn deep red: that belongs to the eyes.
  f = swap(f, 'c += nmHeat(clamp(heat + uMix.w + clamp(0.05 * log2((fire + 0.02) / 4.0), -0.2, 0.06), 0.0, 1.05))', 'c += nmCooled(nmHeat(clamp(heat + uMix.w + clamp(0.05 * log2((fire + 0.02) / 4.0), -0.2, 0.06), 0.45 * vGone.y, 1.05)))');
  f = swap(f, 'c += nmHeat(clamp(heat * 0.92 + uMix.w, 0.3, 0.8))', 'c += nmCooled(nmHeat(clamp(heat * 0.92 + uMix.w, 0.3 + 0.18 * vGone.y, 0.8)))');
  f = swap(f, 'gl_FragColor = vec4(c * k, al * k);', `if (uRagged > 0.0 && vGone.y > 0.0) k *= mix(1.0, smoothstep(0.0, 0.3, al - 0.75 * nmBillow(p * 0.55 + fract(vMore.w * 7.31) * 37.0)), vGone.y * (1.0 - smoothstep(0.7, 0.97, al))); // where it is thin it hangs in shreds
    if (vGone.x > 0.0) {
      // what lies low around the blows goes first, on the lee side in shreds
      vec2 foot = vec2(p.x, (p.y + X.z * 16.0 * CS) / SN), one = (foot - uOver.xy) / uLeaves.x, two = (foot - uOver.zw) / uLeaves.x;
      float column = max(exp(-dot(one, one)), exp(-dot(two, two))), lee = dot(P.xz - uOrigin.xz, normalize(uLeaves.yz + 1e-5)) / (2.0 * uLeaves.x * uScale.x), torn = nmBillow(P.xz * 1.15 + uOrigin.zx * 0.6) - 0.5;
      k *= smoothstep(-0.2, 0.2, column + torn * (0.55 + 0.5 * clamp(lee, 0.0, 1.0)) - 0.16 * clamp(lee, -1.0, 1.0) * vGone.x + 0.5 - 1.7 * vGone.x) * (1.0 - 0.12 * vGone.x);
    }
    if (thick > 1.0) { float dense = 1.0 - pow(1.0 - min(al, 0.999), thick); c *= dense / max(al, 1e-3); al = dense; } else { c *= thick; al *= thick; }
    c += vec3(1.0, 0.27, 0.05) * glare * al * (0.12 + 0.5 * nmBillow(P.xz * 2.1 + uOrigin.xz));
    gl_FragColor = vec4(c * k, al * k);`);
  // Eyes glimmer through thin smoke only: thick smoke hides them.
  f = swap(f, 'k *= 1.0 - ', 'k *= 1.0 - (1.0 - smoothstep(0.35, 0.75, al)) * ');
  // Smoke does not fade as a whole: it is torn open, here first and there last.
  f = swap(f, 'void main() {\n    vec2 p = vP;', 'uniform vec3 uBoxed;\n  void main() {\n    vec2 p = vP;');
  f = swap(f, 'float k = seen * uFade *', 'float k = seen * smoothstep(0.0, 1.0, uFade * 1.75 * smoothstep(0.0, uBoxed.z, min(uBoxed.x - abs(p.x), uBoxed.y - abs(p.y)) + uBoxed.z * 0.3) - 0.75 * nmBillow(P.xz * 1.7 + uOrigin.zx)) *');
  // Empty air has speeds too, and they would carry bits of the fire far away: only gas is moved.
  f = swap(f, 'vec2 m = move(texture(tAux, vec3(uv, win.w)).xy);', 'vec2 m = move(texture(tAux, vec3(uv, win.w)).xy) * smoothstep(0.0, 0.06, texture(tB, vec3(uv, win.w)).z);');
  // Where there is no gas at all there is no fire: what is left there comes from the packing of the pictures.
  f = swap(f, 'float show = fire', 'float show = smoothstep(0.004, 0.03, alpha) * fire');
  // A burst is no point: a cloud right beside its lamp shows no white spot.
  f = swap(f, 'float d = max(length(v), 0.35);\n    nmAdd', 'float d = sqrt(dot(v, v) + 1.6);\n    nmAdd');
  f = swap(f, 'void main() {', `float nmHash1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nmSoft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nmHash1(i), nmHash1(i + vec2(1.0, 0.0)), f.x), mix(nmHash1(i + vec2(0.0, 1.0)), nmHash1(i + vec2(1.0, 1.0)), f.x), f.y); }
  float nmBillow(vec2 p) {
    // each layer lies at another angle and is bent by the one before, or the cells of the noise show as squares
    mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
    vec2 w = vec2(nmSoft(r * p * 0.9 + 7.0), nmSoft(r * p * 0.9 + 31.0)) - 0.5;
    vec2 q = r * (r * p) + w * 0.6;
    return smoothstep(0.2, 0.8, nmSoft(q * 0.55 + 3.0) * 0.5 + nmSoft(r * q * 1.3 + w) * 0.3 + nmSoft(r * (r * q) * 2.9) * 0.2);
  }
  vec3 nmCooled(vec3 c) { return mix(c, dot(c, vec3(0.2126, 0.7152, 0.0722)) * vec3(0.62, 0.42, 0.25), vGone.y); }
  ${PUSH_BACK}
  ${WIND_BACK}
  void main() {`);
  return `flat varying vec4 vOrigin; flat varying vec4 vWinA; flat varying vec4 vWinB; flat varying vec4 vMix; flat varying vec4 vLook; flat varying vec4 vMore; flat varying vec2 vLate; flat varying vec2 vTurn; flat varying float vPush; flat varying float vWind; flat varying vec2 vGone; uniform vec3 uLeaves; uniform vec4 uOver; uniform float uRagged;\n${f}`;
}

/** A bake of dust alone has no fire, and says nothing of it. */
const sides = (f: Moment): number => ((f.power as number[] | undefined) ?? []).slice(0, 5).reduce((n, v) => n + v, 0) / 5;

export class Plumes {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data = new Map<Part, THREE.InstancedBufferAttribute>();
  private readonly ranges = PARTS.map(() => ({ start: 0, count: 0 }));
  private readonly at: At = { a: 0, b: 0, f: 0, dt: 1 };
  private readonly even: number[];
  private readonly peak: number;
  private readonly air: { readonly owner: number };

  constructor(scene: THREE.Scene, private readonly bake: Bake, private readonly look: PlumeLook, private readonly room: number, order: number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const name of PARTS) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      this.data.set(name, a);
    }
    g.instanceCount = 0;
    const own = <T>(value: T): { value: T } => ({ value });
    const { stacks } = bake;
    const material = new THREE.ShaderMaterial({
      name: 'plumes',
      uniforms: {
        ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamRight', 'uCamUp', 'uCamFwd', 'uHull'),
        ...CLOUD_FRAME, ...PUSH_UNIFORMS,
        tA: own(stacks.a), tB: own(stacks.b), tAux: own(stacks.aux), tHeat: own((stacks.heat as THREE.Texture | undefined) ?? stacks.b), uAspect: own(bake.aspect), uBoxed: own(new THREE.Vector3(...(look.box ?? [1e6, 1e6, 1]))),
        uRagged: own(look.ragged ?? 0), uLeaves: own(new THREE.Vector3(look.leaves?.wide ?? 1, ...(look.leaves?.lean ?? [0, 0]))), uOver: own(new THREE.Vector4(...(look.leaves?.over[0] ?? [0, 0]), ...(look.leaves?.over.at(-1) ?? [0, 0]))), uSoot: own(new THREE.Vector3(...look.soot)), uPale: own(new THREE.Vector3(...look.pale)),
      },
      vertexShader: VERT, fragmentShader: fragment(),
      transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'plumes';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.air = feels(this.mesh);
    smokes(this.mesh, { at: 'P', sided: ['nmGather', 'nmAdd'] });
    // One flash, not two: from its peak on the fire may only lose brightness.
    const S = bake.frames.map(sides);
    let peak = 0;
    S.forEach((v, i) => {
      if (v > (S[peak] as number)) peak = i;
    });
    let low = Infinity;
    this.peak = Math.max(1e-6, S[peak] as number);
    this.even = S.map((v, i) => {
      if (i < peak || v <= 0 || look.several) return 1;
      low = Math.min(low, v);
      return low / v;
    });
  }

  /** How much more light its dust and soot give back than its look says: at night they must be read by far less light. */
  brighten(k: number): void {
    const { uniforms } = this.mesh.material;
    (uniforms.uPale as { value: THREE.Vector3 }).value.set(...this.look.pale).multiplyScalar(k);
    (uniforms.uSoot as { value: THREE.Vector3 }).value.set(...this.look.soot).multiplyScalar(k);
  }

  private burning(t: number): number {
    return 1 - smoothstep(this.look.burn[0], this.look.burn[1], t - this.look.ignite);
  }
  /** 0-1: how strongly the fire shines at second t of the simulation. */
  light(t: number): number {
    const { frames } = this.bake;
    if (t < this.look.ignite || t >= (frames[frames.length - 1] as Moment).t) return 0;
    const M = moment(this.at, frames, t);
    const of = (i: number): number => sides(frames[i] as Moment) * (this.even[i] as number);
    return ((of(M.a) * (1 - M.f) + of(M.b) * M.f) * this.burning(t)) / this.peak;
  }
  /** Half the width of what there is at second t, in tiles of the simulation. */
  half(t: number): number {
    const M = moment(this.at, this.bake.frames, t);
    const [a, b] = [this.bake.frames[M.a] as Moment, this.bake.frames[M.b] as Moment];
    return (a.size + (b.size - a.size) * M.f - 0.8) / 2;
  }

  private readonly push = { bits: 0, wider: 0 };
  begin(): void {
    this.count = 0;
  }

  /** False when nothing of it is left, or there is no room. */
  put(p: Plume): boolean {
    const { look, bake } = this;
    const { frames } = bake;
    const s = p.t - look.ignite;
    const fade = p.fade * (1 - smoothstep(look.thin[0], look.thin[1], s));
    if (fade < 0.003 || this.count >= this.room) return false;
    const M = moment(this.at, frames, p.t);
    const a = frames[M.a] as Moment;
    const b = frames[M.b] as Moment;
    const even = (this.even[M.a] as number) * (1 - M.f) + (this.even[M.b] as number) * M.f;
    const over = Math.max(0, p.t - (frames[frames.length - 1] as Moment).t);
    const q = bake.aspect / 2;
    const { push } = this;
    reached(p.x, p.z, (Math.max(a.size, b.size) / 2) * p.scale, p.age ?? -1, p.of, push);
    const gone = look.leaves ? Math.max(0, Math.min(1, p.leave ?? 0)) : 0;
    const more = push.wider / p.scale + 0.8 * (look.ragged ?? 0) + (look.leaves ? 16 * gone * Math.hypot(...look.leaves.lean) : 0);
    const mirror = p.mirrored ? -1 : 1, turn = p.mirrored ? p.turn + Math.PI : p.turn;
    const { x0, x1, y0, y1, bits } = windBox(this.air.owner, p.x, p.z, p.scale, turn, mirror, p.age ?? s,
      Math.min(a.cx - a.size / 2, b.cx - b.size / 2) - more, Math.max(a.cx + a.size / 2, b.cx + b.size / 2) + more,
      Math.min(a.cv - a.size * q, b.cv - b.size * q) - more, Math.max(a.cv + a.size * q, b.cv + b.size * q) + more);
    const i = this.count++ * 4;
    const write = (name: Part, v0: number, v1: number, v2: number, v3: number): void => {
      const to = (this.data.get(name) as THREE.InstancedBufferAttribute).array;
      to[i] = v0;
      to[i + 1] = v1;
      to[i + 2] = v2;
      to[i + 3] = v3;
    };
    write('iOrigin', p.x, p.y, p.z, p.own);
    write('iWinA', a.cx, a.cv, a.size, M.a);
    write('iWinB', b.cx, b.cv, b.size, M.b);
    write('iMix', M.f, M.dt * (look.carried ?? 1), look.fire * p.bright * this.burning(p.t) * even * (p.calm ? look.calm.fire * smoothstep(0, 0.5, s) : 1), (look.shift ?? 0) + (p.calm ? look.calm.shift : 0));
    write('iBox', x0, y0, x1 - x0, y1 - y0);
    write('iLook', p.scale, mirror, fade, look.toe[0] + (look.toe[1] - look.toe[0]) * smoothstep(look.even?.[0] ?? 0.9, look.even?.[1] ?? 2.6, s));
    const late = look.late ? smoothstep(look.late.from, look.late.to, s) * p.fade : 0;
    write('iLate', look.late ? look.late.ember * late : 0, look.late ? look.late.grey * late : 0, push.bits, (look.late ? Math.floor(64 * smoothstep(look.late.from - 1.1, look.late.to - 1.1, s)) : 0) + 0.98 * gone);
    write('iWind', bits, 0, 0, 0);
    write('iMore', look.inner * smoothstep(0.7, 1.9, s), over > 0 ? 1.2 * (1 - Math.exp(-over / 1.2)) : 0, Number(p.outside), turn);
    return true;
  }

  end(): boolean {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) PARTS.forEach((name, i) => uploadRange(this.data.get(name) as THREE.InstancedBufferAttribute, this.ranges[i] as { start: number; count: number }, this.count * 4));
    return this.count > 0;
  }

  /** What the shadow of this smoke needs (shade.ts). */
  casts(): Casts {
    return { geometry: this.mesh.geometry, tB: this.bake.stacks.b, aspect: this.bake.aspect };
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
