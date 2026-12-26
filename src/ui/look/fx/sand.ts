/**
 * Sand and small stones that hang in the air, knee-high, over a place that a pulse holds: they rise at once, hang still and turn slowly,
 * and drop straight down when it ends, all of them landing at one moment. From above it is their shadows, well apart from them on the ground,
 * that tell that they hang: so there are few and large clods beside the fine grains. The ground under them lies in ripples and in their shade.
 * By night the air between them glows, pale and torn, brightest where a swell passes; it lies low, so that whoever stands in it is a dark
 * shape before it. A quad carries a pinch of sand, a stone, the shadow of either, or the ground or the air of a whole field; where each is
 * and when it falls is worked out in the shader from two moments. All of it is one draw call.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { sharedUniforms } from '../gl/lit';
import { hash2 } from '../noise';
import { SWELL, edgeAt } from './press';
import { OVER } from './ribbon';

/** Fields at once; pinches of sand and stones to a tile; how high they hang; seconds to rise and to fall. [Claude, for testing] */
export const SAND = { fields: 4, pinches: 6, stones: 5, high: [0.38, 0.8] as const, rise: 0.3, falls: 0.24, widest: 4.5 };
const KIND = { ripples: 0, sandShade: 1, stoneShade: 2, sand: 3, stone: 4, air: 5 };
/** Quads that belong to the whole field: its ground and its air. */
const WHOLE = 2;

const VERT = /* glsl */ `
  attribute vec4 iA; // where: x, height at which it hangs, z; size
  attribute vec4 iB; // which way it lies, how fast it turns, a number of its own, kind
  attribute vec4 iC; // when it rises, when it falls, tiles from the middle along the shot and across it; of ground and air: the seed of the edge, the radius
  uniform float uNow; uniform float uGround; uniform float uDay; uniform vec3 uSunDir; uniform vec3 uCamRight; uniform vec3 uCamUp;
  varying vec2 vP; varying vec4 vB; varying vec2 vK; varying vec2 vMid; varying float vAge; varying float vDown; varying vec2 vSun;
  void main() {
    float age = uNow - iC.x, over = uNow - iC.y, kind = iB.w;
    float up = clamp(age / ${SAND.rise.toFixed(2)}, 0.0, 1.0), ground = step(kind, 2.5) + step(4.5, kind);
    float rest = kind < 0.5 ? 1.4 : 0.6, left = kind > 4.5 ? 1.0 - smoothstep(0.0, 0.1, over) : 1.0 - smoothstep(rest * 0.5, rest, over);
    if (age <= 0.0 || left <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    up = 1.0 - pow(1.0 - up, 3.0);
    // each falls as fast as it must to land with all the others
    float drop = clamp(over / ${SAND.falls.toFixed(2)}, 0.0, 1.0), h = iA.y * up * (1.0 - drop * drop);
    float turn = iB.x + iB.y * min(age, iC.y - iC.x), c = cos(turn), s = sin(turn);
    vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
    vec2 lean = mix(vec2(0.0, -0.55), -uSunDir.xz / max(uSunDir.y, 0.45) * 1.15, uDay);
    float size = iA.w * (kind > 0.5 && kind < 2.5 ? 1.0 + 0.5 * h : 1.0);
    vec3 at = ground > 0.5
      ? vec3(iA.x + lean.x * h, uGround + (kind > 4.5 ? 0.05 : 0.012 + 0.002 * kind), iA.z + lean.y * h) + vec3(q.x, 0.0, q.y) * size
      : vec3(iA.x, uGround + 0.03 + h, iA.z) + (uCamRight * q.x + uCamUp * q.y) * size;
    vP = position.xy; vB = iB; vMid = iC.zw; vAge = age; vDown = drop; vK = vec2(left * smoothstep(0.0, 0.12, age), h);
    vec2 sun = normalize(uSunDir.xz + vec2(1e-3)); vSun = vec2(sun.x * c + sun.y * s, -sun.x * s + sun.y * c);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform float uDay; uniform float uSwing; uniform float uGlow;
  varying vec2 vP; varying vec4 vB; varying vec2 vK; varying vec2 vMid; varying float vAge; varying float vDown; varying vec2 vSun;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
  // how high the swell stands there (press.ts, crestAt): tiles along the shot and across it
  float crest(vec2 p) { float c = 0.5 + 0.5 * cos(((p.x - ${SWELL.bow.toFixed(3)} * p.y * p.y) / ${SWELL.apart.toFixed(2)} - vAge / ${SWELL.every.toFixed(2)}) * 6.2832); return mix(0.4, c * c * c, uSwing); }
  float edge(float a, float s) { return 0.97 + 0.055 * sin(a * 2.0 + s) + 0.05 * sin(a * 3.0 - s * 1.7) + 0.035 * sin(a * 7.0 + s * 2.3) + 0.02 * sin(a * 13.0 - s * 3.1); }
  void main() {
    float kind = vB.w, seed = vB.z * 57.0, a = 0.0, r = length(vP) * 2.0; vec3 c = vec3(0.0);
    // by night the light of the field is in the grains themselves, and swells with it
    vec3 light = mix(vec3(0.17, 0.155, 0.23) + vec3(1.05, 0.98, 1.38) * (kind > 2.5 && kind < 4.5 ? crest(vMid) : 0.1), vec3(1.0), uDay) * mix(1.0, mix(0.2, 1.0, uDay), vDown);
    if (kind > 4.5) {
      // the air of the field: pale, in torn wisps, thickest near the middle; it breaks off at the uneven edge
      vec2 p = vP * 2.3 * vMid.y; float far = length(p) / vMid.y / edge(atan(p.y, p.x) + vB.x, vMid.x);
      if (far > 1.12) discard;
      float big = nz(p * 0.8 + vec2(seed - vAge * 0.25, seed)), fine = nz(p * 2.3 + vec2(-vAge * 0.5, seed + big * 2.0)), grit = nz(p * 7.0 + seed);
      float wisp = smoothstep(0.15, 0.95, 0.5 * big + 0.5 * fine) * (0.7 + 0.6 * grit), there = smoothstep(1.08, 0.78, far + 0.22 * (fine - 0.5) + 0.1 * (grit - 0.5)) * mix(1.0, 0.6, far);
      float k = there * (0.22 + 0.78 * wisp) * (0.3 + 0.95 * crest(p + vec2(0.8 * (big - 0.5), 0.0)));
      c = mix(vec3(0.150, 0.118, 0.175), vec3(0.200, 0.185, 0.290), wisp) * k * uGlow * (1.0 - uDay);
      // by day it is fine dust that the sun lies on
      a = k * 0.2 * uDay; c += vec3(0.50, 0.44, 0.38) * a;
    } else if (kind < 0.5) {
      // wind lays such ripples across its way: here the pulse does; and the ground is in the shade of what hangs over it
      vec2 p = vP * 2.0 * vMid.y * 1.05; float far = length(p) / vMid.y;
      float wave = sin(p.x * 13.5 + 3.2 * nz(p * 0.9 + seed) + 1.1 * nz(p * 2.7 - seed)), there = smoothstep(1.0, 0.62, far + 0.4 * (nz(p * 1.1 + seed) - 0.5)) * smoothstep(0.22, 0.6, nz(p * 0.75 + seed * 2.0));
      float under = smoothstep(1.05, 0.5, far + 0.35 * (nz(p * 0.9 - seed) - 0.5)) * mix(0.0, 0.42, uDay) * (0.75 + 0.5 * nz(p * 2.1 + seed));
      a = max(there * smoothstep(0.1, 0.95, wave) * mix(0.32, 0.3, uDay), 0.0);
      a = 1.0 - (1.0 - a) * (1.0 - under);
      c = vec3(0.30, 0.19, 0.11) * light * there * smoothstep(0.15, 0.95, -wave) * mix(0.26, 0.2, uDay);
    } else if (kind < 1.5 || (kind > 2.5 && kind < 3.5)) {
      // a pinch of sand: grains in a loose heap, each in a cell of its own
      vec2 g = vP * 7.0, i = floor(g); float n = h1(i + seed), dense = 0.8 * (1.0 - r * r);
      vec2 mid = vec2(h1(i + seed + 7.1), h1(i + seed + 3.3)) * 0.5 + 0.25; float d = length(fract(g) - mid), big = 0.16 + 0.24 * h1(i + seed + 9.0);
      if (kind < 2.0) a = step(n, dense) * smoothstep(big + 0.3, 0.0, d) * mix(0.3, 0.55, uDay);
      else {
        a = step(n, dense) * smoothstep(big, big - 0.14, d);
        float tone = h1(i + seed + 5.0);
        c = (tone < 0.35 ? vec3(0.09, 0.06, 0.045) : tone < 0.85 ? vec3(0.36, 0.235, 0.135) : vec3(0.52, 0.38, 0.24)) * light * (0.8 + 0.4 * tone) * a;
      }
    } else {
      float w = atan(vP.y, vP.x), rim = 0.78 + 0.13 * sin(w * 3.0 + seed) + 0.08 * sin(w * 5.0 - seed * 1.7);
      if (kind < 2.5) a = smoothstep(rim + 0.15, rim - 0.38, r) * mix(0.45, 0.74, uDay);
      else {
        a = smoothstep(rim, rim - 0.12, r);
        // broken stone: a few flat sides, the ones toward the light are pale
        float side = floor((w + seed) / 1.05), lit = r < 0.42 ? 0.78 : 0.45 + 0.55 * dot(vec2(cos(side * 1.05 - seed + 0.5), sin(side * 1.05 - seed + 0.5)), vSun);
        c = mix(vec3(0.15, 0.10, 0.07), vec3(0.34, 0.25, 0.17), vB.z) * (0.45 + 1.1 * max(lit, 0.0)) * light * a;
      }
    }
    a *= vK.x; c *= vK.x;
    if (a + c.r < 0.01) discard;
    gl_FragColor = vec4(c, a);
  }`;

export class Sand {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  private readonly U = { ...sharedUniforms('uCamRight', 'uCamUp', 'uSunDir'), uNow: { value: 0 }, uGround: { value: GROUND_Y }, uDay: { value: 0 }, uGlow: { value: 1 }, uSwing: { value: 1 } };
  /** When the last grain of each field is gone. */
  private readonly gone = new Array<number>(SAND.fields).fill(-1);
  private readonly each: number;

  /** `share` = of the grains, for a picture that is to cost less. */
  constructor(scene: THREE.Scene, private readonly share = 1) {
    this.each = WHOLE + 2 * Math.ceil(Math.PI * SAND.widest ** 2 * (SAND.pinches + SAND.stones) * share);
    const g = new THREE.InstancedBufferGeometry(), room = this.each * SAND.fields;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['iA', 'iB', 'iC'].map((key) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4).fill(key === 'iC' ? 1e9 : 0), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(key, a);
      return a;
    });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'sand', uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, ...OVER, side: THREE.DoubleSide }));
    this.mesh.name = 'sand';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }

  /** A field round a place: `rim` = the seed of its edge (press.ts, edgeAt), `free` = whether there is open ground; it rises at `from` and drops at `falls`. */
  raise(at: { x: number; y: number }, axis: number, radius: number, seed: number, rim: number, from: number, falls: number, free: (x: number, y: number) => boolean): void {
    const slot = this.gone.indexOf(Math.min(...this.gone)), first = slot * this.each, [A, B, C] = this.attrs as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    const area = Math.PI * radius * radius * this.share, [low, high] = SAND.high;
    const many = Math.min((this.each - WHOLE) / 2, Math.round(area * (SAND.pinches + SAND.stones))), stones = Math.round(area * SAND.stones);
    const put = (j: number, x: number, h: number, y: number, size: number, turn: number, spin: number, own: number, kind: number, along: number, across: number): void => {
      A.setXYZW(first + j, x, h, y, size);
      B.setXYZW(first + j, turn, spin, own, kind);
      C.setXYZW(first + j, from, falls, along, across);
    };
    put(0, at.x, 0, at.y, radius * 2.1, axis, 0, hash2(seed, 1), KIND.ripples, rim, radius);
    // The air lies under all that hangs in it.
    put(1, at.x, 0, at.y, radius * 2.3, axis, 0, hash2(seed, 2), KIND.air, rim, radius);
    let n = 0;
    const found: [number, number, number, number, number, number, number, number, number][] = [], [ca, sa] = [Math.cos(axis), Math.sin(axis)];
    for (let i = 0; i < many * 1.6 && n < many; i++) {
      // Denser near the middle.
      const h = (k: number): number => hash2(i, seed, k), a = h(2) * Math.PI * 2, far = radius * 1.03 * h(3) ** 0.62, [dx, dy] = [Math.cos(a) * far, Math.sin(a) * far], [x, y] = [at.x + dx, at.y + dy];
      if (far > radius * edgeAt(a, rim) - 0.08 || !free(x, y)) continue;
      const stone = n < stones;
      // One stone in five is a clod.
      found.push([x, low + (high - low) * h(4), y, stone ? (n % 5 === 0 ? 0.24 + 0.16 * h(5) : 0.07 + 0.11 * h(5)) : 0.32 + 0.26 * h(5), h(6) * Math.PI * 2, (h(7) - 0.5) * (stone ? 1.1 : 0.4), h(8), dx * ca + dy * sa, dy * ca - dx * sa]);
      n++;
    }
    // The shadows first: whatever hangs is painted over all of them.
    found.forEach(([x, h, y, size, turn, spin, own, along, across], i) => {
      put(WHOLE + i, x, h, y, size, turn, spin, own, i < stones ? KIND.stoneShade : KIND.sandShade, along, across);
      put(WHOLE + n + i, x, h, y, size, turn, spin, own, i < stones ? KIND.stone : KIND.sand, along, across);
    });
    for (let j = WHOLE + 2 * n; j < this.each; j++) C.setX(first + j, 1e9);
    for (const a of [A, B, C]) {
      a.addUpdateRange(first * 4, this.each * 4);
      a.needsUpdate = true;
    }
    this.gone[slot] = falls + 1.4;
  }

  /** `swing` = how much of the swells its light follows, 0-1. */
  draw(now: number, ground: number, sun: number, swing: number): void {
    const { U, mesh } = this;
    U.uNow.value = now;
    U.uGround.value = ground;
    U.uDay.value = sun;
    U.uSwing.value = swing;
    let last = -1;
    this.gone.forEach((t, i) => (last = t > now ? i : last));
    mesh.visible = last >= 0;
    mesh.geometry.instanceCount = (last + 1) * this.each;
  }
  clear(): void {
    this.gone.fill(-1);
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
