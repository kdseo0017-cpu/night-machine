/**
 * Sand and small stones that hang in the air, knee-high, over a place that a pulse holds: they rise at once, hang still and turn slowly,
 * and drop straight down when it ends. From above it is their shadows, apart from them on the ground, that tell that they hang. The ground
 * under them lies in ripples. A quad carries a pinch of sand, a stone, the shadow of either, or the ripples of a whole field; where each is
 * and when it falls is worked out in the shader from two moments. All of it is one draw call.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { sharedUniforms } from '../gl/lit';
import { hash2 } from '../noise';
import { OVER } from './ribbon';

/** Fields at once; pinches of sand and stones to a tile; how high they hang; seconds to rise. [Claude, for testing] */
export const SAND = { fields: 4, pinches: 9, stones: 9, high: [0.26, 0.56] as const, rise: 0.3, widest: 4.5 };
const KIND = { ripples: 0, sandShade: 1, stoneShade: 2, sand: 3, stone: 4 };

const VERT = /* glsl */ `
  attribute vec4 iA; // where: x, height at which it hangs, z; size
  attribute vec4 iB; // which way it lies, how fast it turns, a number of its own, kind
  attribute vec4 iC; // when it rises, when it falls, tiles from the middle of the field, radius of the field
  uniform float uNow; uniform float uGround; uniform float uDay; uniform vec3 uSunDir; uniform vec3 uCamRight; uniform vec3 uCamUp;
  varying vec2 vP; varying vec4 vB; varying vec2 vK; varying float vFar; varying float vR; varying vec2 vSun;
  void main() {
    float age = uNow - iC.x, over = uNow - iC.y, kind = iB.w;
    float up = clamp(age / ${SAND.rise.toFixed(2)}, 0.0, 1.0), ground = step(kind, 2.5);
    float rest = kind < 0.5 ? 1.4 : 0.55, left = 1.0 - smoothstep(rest * 0.4, rest, over);
    if (age <= 0.0 || left <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    up = 1.0 - pow(1.0 - up, 3.0);
    float h = max(iA.y * up - (over > 0.0 ? 5.5 * over * over : 0.0), 0.0);
    float turn = iB.x + iB.y * min(age, iC.y - iC.x), c = cos(turn), s = sin(turn);
    vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
    vec2 lean = mix(vec2(0.0, -0.55), -uSunDir.xz / max(uSunDir.y, 0.45), uDay);
    float size = iA.w * (kind > 0.5 && kind < 2.5 ? 1.0 + 0.5 * h : 1.0);
    vec3 at = ground > 0.5
      ? vec3(iA.x + lean.x * h, uGround + 0.012 + 0.002 * kind, iA.z + lean.y * h) + vec3(q.x, 0.0, q.y) * size
      : vec3(iA.x, uGround + 0.03 + h, iA.z) + (uCamRight * q.x + uCamUp * q.y) * size;
    vP = position.xy; vB = iB; vFar = iC.z; vR = iC.w; vK = vec2(left * smoothstep(0.0, 0.12, age), h);
    vec2 sun = normalize(uSunDir.xz + vec2(1e-3)); vSun = vec2(sun.x * c + sun.y * s, -sun.x * s + sun.y * c);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform float uDay;
  varying vec2 vP; varying vec4 vB; varying vec2 vK; varying float vFar; varying float vR; varying vec2 vSun;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
  void main() {
    float kind = vB.w, seed = vB.z * 57.0, a = 0.0, r = length(vP) * 2.0; vec3 c = vec3(0.0);
    // by night it has a very faint pale violet of its own, and more where the searchlight lies
    vec3 light = mix(vec3(0.052, 0.045, 0.082) + vec3(0.30, 0.33, 0.40) * exp(-vFar * vFar * 0.9), vec3(1.0), uDay);
    if (kind < 0.5) {
      // wind lays such ripples across its way: here the pulse does
      vec2 p = vP * 2.0 * vR * 1.05; float far = length(p) / vR;
      float wave = sin(p.x * 13.5 + 3.2 * nz(p * 0.9 + seed) + 1.1 * nz(p * 2.7 - seed)), there = smoothstep(1.0, 0.62, far + 0.4 * (nz(p * 1.1 + seed) - 0.5)) * smoothstep(0.22, 0.6, nz(p * 0.75 + seed * 2.0));
      a = there * smoothstep(0.1, 0.95, wave) * mix(0.32, 0.3, uDay);
      c = vec3(0.30, 0.19, 0.11) * light * there * smoothstep(0.15, 0.95, -wave) * mix(0.26, 0.2, uDay);
    } else if (kind < 1.5 || (kind > 2.5 && kind < 3.5)) {
      // a pinch of sand: grains in a loose heap, each in a cell of its own
      vec2 g = vP * 8.0, i = floor(g); float n = h1(i + seed), dense = 0.75 * (1.0 - r * r);
      vec2 mid = vec2(h1(i + seed + 7.1), h1(i + seed + 3.3)) * 0.5 + 0.25; float d = length(fract(g) - mid), big = 0.16 + 0.24 * h1(i + seed + 9.0);
      if (kind < 2.0) a = step(n, dense) * smoothstep(big + 0.3, 0.0, d) * mix(0.3, 0.42, uDay);
      else {
        a = step(n, dense) * smoothstep(big, big - 0.14, d);
        float tone = h1(i + seed + 5.0);
        c = (tone < 0.35 ? vec3(0.09, 0.06, 0.045) : tone < 0.85 ? vec3(0.36, 0.235, 0.135) : vec3(0.52, 0.38, 0.24)) * light * (0.8 + 0.4 * tone) * a;
      }
    } else {
      float w = atan(vP.y, vP.x), rim = 0.78 + 0.13 * sin(w * 3.0 + seed) + 0.08 * sin(w * 5.0 - seed * 1.7);
      if (kind < 2.5) a = smoothstep(rim + 0.15, rim - 0.45, r) * mix(0.4, 0.62, uDay);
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
  private readonly U = { ...sharedUniforms('uCamRight', 'uCamUp', 'uSunDir'), uNow: { value: 0 }, uGround: { value: GROUND_Y }, uDay: { value: 0 } };
  /** When the last grain of each field is gone. */
  private readonly gone = new Array<number>(SAND.fields).fill(-1);
  private readonly each: number;

  /** `share` = of the grains, for a picture that is to cost less. */
  constructor(scene: THREE.Scene, private readonly share = 1) {
    this.each = 1 + 2 * Math.ceil(Math.PI * SAND.widest ** 2 * (SAND.pinches + SAND.stones) * share);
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

  /** A field round a place: `edge(angle)` = how far it goes that way, `free` = whether there is open ground; it rises at `from` and drops at `falls`. */
  raise(at: { x: number; y: number }, axis: number, radius: number, seed: number, edge: (angle: number) => number, from: number, falls: number, free: (x: number, y: number) => boolean): void {
    const slot = this.gone.indexOf(Math.min(...this.gone)), first = slot * this.each, [A, B, C] = this.attrs as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    const area = Math.PI * radius * radius * this.share, [low, high] = SAND.high;
    const many = Math.min((this.each - 1) / 2, Math.round(area * (SAND.pinches + SAND.stones))), stones = Math.round(area * SAND.stones);
    const put = (j: number, x: number, h: number, y: number, size: number, turn: number, spin: number, own: number, kind: number, far: number): void => {
      A.setXYZW(first + j, x, h, y, size);
      B.setXYZW(first + j, turn, spin, own, kind);
      C.setXYZW(first + j, from, falls, far, radius);
    };
    put(0, at.x, 0, at.y, radius * 2.1, axis, 0, hash2(seed, 1), KIND.ripples, 0);
    let n = 0;
    const found: [number, number, number, number, number, number, number, number][] = [];
    for (let i = 0; i < many * 1.6 && n < many; i++) {
      const h = (k: number): number => hash2(i, seed, k), a = h(2) * Math.PI * 2, far = radius * 1.03 * Math.sqrt(h(3)), [x, y] = [at.x + Math.cos(a) * far, at.y + Math.sin(a) * far];
      if (far > edge(a) - 0.08 || !free(x, y)) continue;
      const stone = n < stones;
      found.push([x, low + (high - low) * h(4), y, stone ? 0.055 + 0.13 * h(5) ** 2.2 : 0.3 + 0.24 * h(5), h(6) * Math.PI * 2, (h(7) - 0.5) * (stone ? 1.1 : 0.4), h(8), far]);
      n++;
    }
    // The shadows first: whatever hangs is painted over all of them.
    found.forEach(([x, h, y, size, turn, spin, own, far], i) => {
      put(1 + i, x, h, y, size, turn, spin, own, i < stones ? KIND.stoneShade : KIND.sandShade, far);
      put(1 + n + i, x, h, y, size, turn, spin, own, i < stones ? KIND.stone : KIND.sand, far);
    });
    for (let j = 1 + 2 * n; j < this.each; j++) C.setX(first + j, 1e9);
    for (const a of [A, B, C]) {
      a.addUpdateRange(first * 4, this.each * 4);
      a.needsUpdate = true;
    }
    this.gone[slot] = falls + 1.4;
  }

  draw(now: number, ground: number, sun: number): void {
    const { U, mesh } = this;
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
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
