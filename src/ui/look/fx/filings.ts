/**
 * Sand and grit that stand up like iron filings over a magnet: the desert is full of iron. A few thousand short dark needles lie along
 * the lines of a field with two poles, in broken chains, thicker near its middle, round bodies and at rocks. They rise when the pulse is
 * there, tremble as long as it holds, and fall flat all at once. The lines are worked out once, each pulse turns and trims them; how they rise, tremble
 * and fall is worked out in the shader from two moments. All of them are one draw call.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { sharedUniforms } from '../gl/lit';
import { hash2, vnoise } from '../noise';
import { OVER } from './ribbon';

/** Fields at once; needles of each; half the way between its poles (tiles); how many lines leave a pole; seconds to rise and to fall, and how long they lie there after it. [Claude, for testing] */
export const FILINGS = { fields: 4, each: 6400, pole: 0.7, lines: 26, rise: 0.09, fall: 0.09, lie: 0.38 };

const VERT = /* glsl */ `
  attribute vec4 iA; // foot: x, z; which way it lies
  attribute vec4 iB; // length, how steeply it stands (radians), a number of its own, 1 = its tip glimmers
  attribute vec2 iC; // when it rises, when all fall
  uniform float uNow; uniform float uPx; uniform vec3 uCamFwd; uniform float uGround;
  varying vec2 vP; varying float vThin; varying float vTip; varying float vLeft; varying float vStand;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  void main() {
    float up = clamp((uNow - iC.x) / ${FILINGS.rise.toFixed(3)}, 0.0, 1.0), over = uNow - iC.y, down = clamp(over / ${FILINGS.fall.toFixed(3)}, 0.0, 1.0);
    float left = 1.0 - smoothstep(0.1, ${FILINGS.lie.toFixed(3)}, over);
    if (up <= 0.0 || left <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    up = 1.0 + 1.6 * pow(up - 1.0, 3.0) + 0.6 * pow(up - 1.0, 2.0); // it shoots up a little too far
    // the field weakens: towards its end they shake harder and sink a little
    float late = smoothstep(-0.55, 0.0, over), beat = uNow * (19.0 + 9.0 * h1(iB.z)) + iB.z * 40.0;
    float shake = (sin(beat) + 0.6 * sin(beat * 1.73)) * mix(0.05, 0.17, late) * (1.0 - down);
    float steep = iB.y * up * (1.0 - 0.3 * late) * (1.0 - down * down) + shake * 0.7;
    float turn = atan(iA.w, iA.z) + shake + down * (h1(iB.z + 3.0) - 0.5) * 1.1;
    vec3 way = vec3(cos(turn) * cos(steep), sin(steep), sin(turn) * cos(steep));
    float len = iB.x * min(1.0, up), wide = max(0.014 + 0.055 * iB.x, 0.8 / uPx);
    vec3 side = cross(way, uCamFwd); side /= max(length(side), 1e-3);
    vP = vec2(position.x + 0.5, position.y * 2.0);
    vThin = min(1.0, (0.014 + 0.055 * iB.x) * uPx / 0.8);
    vTip = iB.w * step(0.35, h1(floor(uNow * 9.0 + iB.z * 60.0) + iB.z)) * (1.0 - down); vLeft = left; vStand = sin(max(steep, 0.0));
    gl_Position = projectionMatrix * viewMatrix * vec4(vec3(iA.x, uGround + 0.015, iA.y) + way * len * vP.x + side * wide * position.y, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform float uDay;
  varying vec2 vP; varying float vThin; varying float vTip; varying float vLeft; varying float vStand;
  void main() {
    float body = smoothstep(1.02 - vP.x, 0.75 - vP.x * 0.95, abs(vP.y));
    float a = body * vLeft * mix(0.55, 0.94, vThin);
    if (a < 0.01) discard;
    // black iron with a grey edge on the side of the sun
    vec3 iron = mix(vec3(0.0035, 0.0033, 0.004), vec3(0.028, 0.024, 0.024) + vec3(0.075, 0.066, 0.06) * smoothstep(0.1, 0.8, vP.y), uDay);
    vec3 glim = vec3(0.60, 0.50, 1.0) * vTip * smoothstep(0.55, 0.95, vP.x) * mix(0.9, 1.1, uDay);
    gl_FragColor = vec4((iron + glim) * a, a);
  }`;

/** Needles laid in one picture; into how many directions the edge is cut. */
const STEP = 900, RIMS = 180;

/** What bends the field and gathers grit round it: a body or a rock, and how wide it is. */
export interface Lump {
  x: number;
  y: number;
  r: number;
}

/** Needles in chains along the lines that run from one pole to the other, bent by a slow noise, with gaps; the poles lie on x. */
function lines(count: number, seed: number): Float32Array {
  const out = new Float32Array(count * 4), { pole, lines: many } = FILINGS, reach = 4.3;
  let n = 0;
  for (let i = 0; i < count * 14 && n < count; i++) {
    const h = (k: number): number => hash2(i, seed, k), a = h(2) * Math.PI * 2, d = reach * h(3) ** 0.7, x = Math.cos(a) * d, y = Math.sin(a) * d;
    const line = ((Math.atan2(y, x - pole) - Math.atan2(y, x + pole)) / (Math.PI * 2)) * many + 1.3 * vnoise(x * 0.7 + 40, y * 0.7 + 40, seed);
    const off = Math.abs(line - Math.round(line)) * 2;
    if (off > 0.34 + 0.2 * (1 - d / reach) && h(5) > 0.07) continue;
    if (vnoise(x * 1.7 + 70, y * 1.7 + 70, seed + 3) < 0.3 + 0.14 * (d / reach) && h(6) > 0.12) continue;
    const a2 = (x - pole) ** 2 + y * y + 0.02, b2 = (x + pole) ** 2 + y * y + 0.02;
    out.set([x, y, Math.atan2(y / a2 - y / b2, (x - pole) / a2 - (x + pole) / b2), Math.exp(-Math.min(a2, b2) * 1.6)], n++ * 4);
  }
  return out.slice(0, n * 4);
}

export class Filings {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  private readonly U = { ...sharedUniforms('uCamFwd', 'uPx'), uNow: { value: 0 }, uGround: { value: GROUND_Y }, uDay: { value: 0 } };
  /** When the last needle of each field is gone. */
  private readonly gone = new Array<number>(FILINGS.fields).fill(-1);
  private readonly each: number;
  private jobs: Generator<void>[] = [];
  /** The lines themselves, two sets: x, y, which way, how near a pole. */
  private readonly sets: Float32Array[];

  constructor(scene: THREE.Scene, share = 1) {
    this.each = Math.round(FILINGS.each * share);
    this.sets = [1, 2].map((seed) => lines(Math.round(this.each * 0.78), seed));
    const g = new THREE.InstancedBufferGeometry(), room = this.each * FILINGS.fields;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -1, 0, 0.5, -1, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ([['iA', 4], ['iB', 4], ['iC', 2]] as const).map(([key, n]) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * n).fill(key === 'iC' ? -99 : 0), n);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(key, a);
      return a;
    });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'filings', uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, ...OVER, side: THREE.DoubleSide }));
    this.mesh.name = 'filings';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }

  /**
   * A field round a place, its poles along `axis`. `edge(angle)` = how far it goes that way, `when(far)` = the moment at which the needles
   * so far from the middle rise, `falls` = when all of them fall, `free(x, y)` = whether there is open ground.
   */
  raise(...ask: Parameters<Filings['lay']>): void {
    this.jobs.push(this.lay(...ask));
  }
  /** It lays a few hundred at a time and rests: all of them in one picture would be felt. */
  private *lay(at: { x: number; y: number }, axis: number, seed: number, edge: (angle: number) => number, when: (far: number) => number, falls: number, lumps: readonly Lump[], free: (x: number, y: number) => boolean): Generator<void> {
    const slot = this.gone.indexOf(Math.min(...this.gone)), [A, B, C] = this.attrs as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    this.gone[slot] = falls + FILINGS.lie;
    const rims = Float32Array.from({ length: RIMS + 1 }, (_, i) => edge((i / RIMS) * Math.PI * 2 - Math.PI));
    const from = slot * this.each, set = this.sets[seed % 2] as Float32Array, flip = seed % 4 > 1 ? -1 : 1, [ca, sa] = [Math.cos(axis), Math.sin(axis)];
    let n = 0;
    // The place may still hold an old field: nothing of it is to rise again.
    for (let i = 0; i < this.each; i++) C.setXY(from + i, -99, -99);
    const sent = (first: number, count: number, all: readonly THREE.InstancedBufferAttribute[]): void => {
      for (const a of all) {
        a.addUpdateRange(first * a.itemSize, count * a.itemSize);
        a.needsUpdate = true;
      }
    };
    sent(from, this.each, [C]);
    yield;
    let done = 0;
    const rest = (i: number): boolean => {
      if (i % STEP !== STEP - 1) return false;
      sent(from + done, n - done, [A, B, C]);
      done = n;
      return true;
    };
    const put = (i: number, x: number, y: number, way: number, pole: number, close: number): void => {
      const far = Math.hypot(x, y), rim = rims[Math.round(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * RIMS)] as number;
      if (n >= this.each || far > rim * (0.88 + 0.12 * hash2(i, seed, 4)) || !free(at.x + x, at.y + y)) return;
      let [fx, fy] = [Math.cos(way), Math.sin(way)];
      // Each body is a small magnet of its own.
      for (const l of lumps) {
        const dx = x - (l.x - at.x), dy = y - (l.y - at.y), d2 = dx * dx + dy * dy, r = l.r + 0.5;
        if (d2 > r * r) continue;
        const d = Math.sqrt(d2) || 1, k = 1.6 * (1 - Math.max(0, d - l.r) / 0.5);
        [fx, fy] = [fx + (dx / d) * k, fy + (dy / d) * k];
      }
      const turn = Math.atan2(fy, fx) + (hash2(i, seed, 7) - 0.5) * 0.3, j = from + n++;
      A.setXYZW(j, at.x + x, at.y + y, Math.cos(turn), Math.sin(turn));
      B.setXYZW(j, (0.13 + 0.17 * hash2(i, seed, 8) ** 1.4) * (1 + 0.35 * pole + 0.15 * close) * (1 - 0.25 * (far / rim)), 0.35 + 0.45 * hash2(i, seed, 9) + 0.45 * pole + 0.15 * close, hash2(i, seed, 10), hash2(i, seed, 11) < 0.05 ? 1 : 0);
      C.setXY(j, when(far) + 0.05 * hash2(i, seed, 12), falls);
    };
    // Round a body and at the foot of a rock it lies thicker.
    if (lumps.length > 0) for (let i = 0; i < this.each * 0.3; i++) {
      const l = lumps[i % lumps.length] as Lump, a = hash2(i, seed, 2) * Math.PI * 2, d = l.r * (0.9 + 0.8 * hash2(i, seed, 3) ** 1.5);
      put(i + 9000, l.x - at.x + Math.cos(a) * d, l.y - at.y + Math.sin(a) * d, a, 0, 1);
      if (rest(i)) yield;
    }
    for (let i = 0; i < set.length / 4; i++) {
      const [x, y, way, pole] = [set[i * 4] as number, (set[i * 4 + 1] as number) * flip, (set[i * 4 + 2] as number) * flip, set[i * 4 + 3] as number];
      put(i, x * ca - y * sa, x * sa + y * ca, way + axis, pole, 0);
      if (rest(i)) yield;
    }
    sent(from + done, n - done, [A, B, C]);
  }

  draw(now: number, ground: number, sun: number): void {
    const { U, mesh } = this;
    // Two fields at a time; the others wait for their turn.
    this.jobs = this.jobs.filter((job, i) => i > 1 || !job.next().done);
    U.uNow.value = now;
    U.uGround.value = ground;
    U.uDay.value = sun;
    let last = -1;
    this.gone.forEach((t, i) => (last = t > now ? i : last));
    mesh.visible = last >= 0;
    mesh.geometry.instanceCount = (last + 1) * this.each;
  }
  clear(): void {
    this.gone.fill(-1);
    this.jobs = [];
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
