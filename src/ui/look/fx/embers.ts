/**
 * Sparks of burning metal by the thousand, and the thin smoke that falling lumps draw behind them: one draw call each.
 *
 *   embers   every spark is written down once, when it is born; where it is at any moment the graphics card works out: it is
 *            thrown, held back by the air, falls, strikes the ground, leaps once more and lies. It is drawn as the piece of
 *            its way that an eye would see it cover: a hard thin line, no glow around it.
 *   veils    a ribbon along the whole way of a falling lump. The smoke hangs where the lump was, drifts, curls and frays.
 */
import * as THREE from 'three';
import { smokes, underSmoke } from '../gl/veil';
import { uploadRange } from '../gl/batch';
import { feels, WIND_ON } from '../gl/wind';
import { HULL_PARS, LIGHT_PARS, MAX_FLASH, sharedUniforms } from '../gl/lit';
import { GROUND_Y } from '../dims';

export type V3 = [number, number, number];
/** Air and weight, for lumps and sparks alike: tiles a second squared; share of the speed lost in a second. */
export interface Fall {
  g: number;
  drag: number;
}
/** Where a thrown thing is `t` seconds later, in air that moves with `wind`. */
export function fallen(out: V3, from: Readonly<V3>, v: Readonly<V3>, wind: readonly [number, number], f: Fall, t: number): V3 {
  const e = (1 - Math.exp(-f.drag * t)) / f.drag;
  out[0] = from[0] + v[0] * e + wind[0] * (t - e);
  out[1] = from[1] + v[1] * e - (f.g / f.drag) * (t - e);
  out[2] = from[2] + v[2] * e + wind[1] * (t - e);
  return out;
}
/** How soon the air stops what a bursting canister flings aside: share of that speed lost in a second. */
export const FLUNG = 8;
/** How much of it is behind a lump `t` seconds after it came free. */
export const flung = (t: number): number => 1 - Math.exp(-FLUNG * t);
/** Seconds after which a lump that came free burns: it leaves the light of the burst already white. */
export const catches = (seed: number): number => 0.05 * seed;
/** Seconds until it is down at `floor`. */
export function landing(y: number, vy: number, f: Fall, floor: number): number {
  let lo = 0;
  let hi = 6;
  for (let i = 0; i < 22; i++) {
    const t = (lo + hi) / 2;
    const e = (1 - Math.exp(-f.drag * t)) / f.drag;
    if (y + vy * e - (f.g / f.drag) * (t - e) > floor) lo = t;
    else hi = t;
  }
  return hi;
}

const WAY = /* glsl */ `
  uniform vec2 uWind; uniform vec2 uFall;
  vec3 fallen(vec3 from, vec3 v, float t) { float e = (1.0 - exp(-uFall.y * t)) / uFall.y; return from + v * e + vec3(uWind.x, -uFall.x / uFall.y, uWind.y) * (t - e); }`;

/** Seconds of its way that a spark is seen as, and its width on the screen in pixels. */
const SHUTTER = 0.034;
const SPARK: Fall = { g: 8.5, drag: 2.9 };
/** Drops that tear off a falling lump: heavier, so that they follow it down like beads on a string. */
export const BEAD: Fall = { g: 8.5, drag: 0.95 };

export class Embers {
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: THREE.InstancedBufferAttribute[];
  private readonly time = { value: 0 };
  private next = 0;
  private fresh = 0;
  private last = -1;

  constructor(scene: THREE.Scene, private readonly room: number, order: number, wind: readonly [number, number], private readonly fall: Fall = SPARK) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = ['iFrom', 'iWay', 'iHow'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4).fill(-1000), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'embers',
      uniforms: { ...sharedUniforms('uCamRight', 'uCamUp', 'uPx', 'uHull', 'uEat', 'uEatBand'), uTime: this.time, uWind: { value: new THREE.Vector2(...wind) }, uFall: { value: new THREE.Vector2(fall.g, fall.drag) } },
      vertexShader: /* glsl */ `
        attribute vec4 iFrom; // where, when
        attribute vec4 iWay; // speed, seconds until it strikes the ground
        attribute vec4 iHow; // life, heat, size, leap (below 0 = a drop that is torn off in the air: hardly a streak; from 2 on = thrown far: a long one)
        uniform vec3 uCamRight; uniform vec3 uCamUp; uniform float uTime; uniform float uPx;
        ${WAY}
        ${HULL_PARS}
        ${WIND_ON}
        uniform float uEat; uniform vec2 uEatBand;
        varying vec2 vUv; varying vec3 vCol; varying float vSoft;
        vec3 at(float t) {
          vec3 p = fallen(iFrom.xyz, iWay.xyz, min(t, iWay.w));
          float s = t - iWay.w;
          if (s > 0.0) {
            float up = 2.1 * abs(iHow.w - 2.0 * step(1.99, iHow.w)), rest = 2.0 * up / uFall.x, k = min(s, rest);
            float e = exp(-uFall.y * iWay.w);
            p.xz += (iWay.xz * e * 0.55 + uWind * (1.0 - e) * 0.3 + vec2(sin(iHow.w * 91.0), cos(iHow.w * 57.0)) * 0.7) * k;
            p.y += up * k - 0.5 * uFall.x * k * k;
          }
          return p;
        }
        void main() {
          float bead = step(iHow.w, -0.01), far = step(1.99, iHow.w);
          float t = uTime - iFrom.w, u = t / iHow.x;
          if (t < 0.0 || u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 b = at(t), a = at(max(t - ${SHUTTER.toFixed(3)} * (iHow.w < 0.0 ? 1.1 : iHow.w > 1.99 ? 2.1 : 1.0), 0.0)), d = b - a;
          if (uWindN > 0) nmWindOn(b, t, uWindOwner);
          vec2 q = vec2(dot(d, uCamRight), dot(d, uCamUp)); float len = length(q);
          vec2 dir = len > 1e-4 ? q / len : vec2(1.0, 0.0), side = vec2(-dir.y, dir.x);
          // never thinner than the picture can show; then it is fainter instead
          float px = 1.0 / uPx, wide = max(iHow.z, 0.42 * px), thin = clamp(iHow.z / wide, 0.45, 1.0);
          float edge = wide + 0.5 * px;
          vec2 o = mix(-(len + edge), edge, position.x) * dir + side * position.y * edge;
          vec3 p = b + uCamRight * o.x + uCamUp * o.y;
          vUv = vec2(position.x, position.y); vSoft = edge / px;
          // it cools as it flies: pale gold, gold, orange, and out
          float h = iHow.y * (1.0 - u * u) * mix(0.35 + 0.65 * exp(-t * 2.2), 0.8 + 0.2 * sin(t * 31.0 + iHow.z * 9000.0), max(bead, 0.75 * far));
          vCol = vec3(4.0, 3.2, 1.95) * vec3(smoothstep(0.0, 0.45, h), pow(smoothstep(0.03, 0.78, h), 1.3), pow(smoothstep(0.2, 0.95, h), 1.6)) * thin * mix(1.0, 0.55, smoothstep(0.0, 9.0 * px, len));
          vCol *= smoothstep(-0.05, 0.1, nmBeside(p.xz) + step(1.4, p.y));
          vCol *= 1.0 - 0.75 * uEat * smoothstep(uEatBand.x, uEatBand.y, nmAway(p.xz));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vCol; varying float vSoft;
        void main() {
          float a = clamp((1.0 - abs(vUv.y)) * vSoft, 0.0, 1.0) * mix(0.25, 1.0, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
          gl_FragColor = vec4(vCol * a, 0.0);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'embers';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
    feels(this.mesh);
    underSmoke(material, 'p.y', 'vCol', 'b');
  }

  /** `at` = the moment it is born, on the clock of `show`. */
  add(at: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, heat: number, size: number, leap: number): void {
    const i = this.next * 4;
    const [from, way, how] = this.data as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    from.set([x, y, z, at], i);
    way.set([vx, vy, vz, landing(y, vy, this.fall, GROUND_Y + 0.02)], i);
    how.set([life, heat, size, leap], i);
    this.next = (this.next + 1) % this.room;
    this.fresh = Math.min(this.room, this.fresh + 1);
    this.last = Math.max(this.last, at + life);
  }

  /** The moment that is drawn. */
  show(time: number): void {
    this.time.value = time;
    this.mesh.visible = time < this.last;
    if (this.fresh === 0) return;
    this.mesh.geometry.instanceCount = this.room;
    const from = this.next - this.fresh;
    for (const a of this.data) {
      a.clearUpdateRanges();
      if (from >= 0) a.addUpdateRange(from * 4, this.fresh * 4);
      else {
        a.addUpdateRange(0, this.next * 4);
        a.addUpdateRange((from + this.room) * 4, -from * 4);
      }
      a.needsUpdate = true;
    }
    this.fresh = 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export interface Veil {
  from: Readonly<V3>;
  v: Readonly<V3>;
  /** Tiles it is flung aside at first (`flung`). */
  aside: readonly [number, number];
  /** Seconds since it began, and seconds it falls. */
  age: number;
  falls: number;
  size: number;
  seed: number;
}
const STEPS = 34;

export class Veils {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: THREE.InstancedBufferAttribute[];
  private readonly ranges = [0, 1, 2].map(() => ({ start: 0, count: 0 }));

  constructor(scene: THREE.Scene, private readonly room: number, order: number, wind: readonly [number, number], drift: readonly [number, number], fall: Fall) {
    const g = new THREE.InstancedBufferGeometry();
    const at: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= STEPS; i++) at.push(i / STEPS, -1, 0, i / STEPS, 1, 0);
    for (let i = 0; i < STEPS; i++) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    this.data = ['iFrom', 'iWay', 'iHow'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'veils',
      uniforms: {
        ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamRight', 'uCamUp', 'uHull', 'uEat', 'uEatBand', 'uEatCol'),
        uWind: { value: new THREE.Vector2(...wind) }, uDrift: { value: new THREE.Vector2(...drift) }, uFall: { value: new THREE.Vector2(fall.g, fall.drag) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 iFrom; // where it began, age
        attribute vec4 iWay; // speed, seconds it falls
        attribute vec4 iHow; // size, seed, how far it is flung aside at first
        uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uAmbient; uniform vec3 uSunCol; uniform vec3 uSunDir; uniform vec2 uDrift;
        ${WAY}
        ${LIGHT_PARS}
        ${WIND_ON}
        varying vec2 vUv; varying vec4 vSmoke; varying vec3 vLight; varying vec2 vAt;
        vec3 way(float t) { return fallen(iFrom.xyz, iWay.xyz, t) + vec3(iHow.z, 0.0, iHow.w) * (1.0 - exp(-${FLUNG.toFixed(2)} * t)); }
        // slow eddies: neighbours are carried alike, for they hang in the same air
        vec3 eddy(vec3 p, float t) { return vec3(sin(p.z * 1.3 + p.y * 0.9 + t * 0.7) + 0.5 * sin(p.x * 2.9 - p.y * 2.1 + t), 0.35 * sin(p.x * 1.7 + t), cos(p.x * 1.1 - p.y * 1.2 + t * 0.6) + 0.5 * sin(p.z * 3.1 + p.y * 1.9 - t)); }
        void main() {
          float now = min(iFrom.w, iWay.w), s = now * position.x, since = iFrom.w - s;
          vec3 p = way(s), q3 = way(s + 0.02) - p;
          vec3 head = way(now);
          vec2 q = normalize(vec2(dot(q3, uCamRight), dot(q3, uCamUp)) + vec2(1e-4, 0.0));
          float grown = 1.0 - exp(-since * 0.75), w = iHow.x * (0.03 + 0.3 * grown);
          p += eddy(p + iHow.y * 0.6, since) * 0.24 * grown * since / (0.8 + since) + vec3(uDrift.x, 0.12, uDrift.y) * since;
          float blown = nmWindOn(p, since, uWindOwner);
          float near = distance(p, head);
          p += (uCamRight * -q.y + uCamUp * q.x) * position.y * w;
          vUv = vec2(s * 7.0 + iHow.y * 57.0, position.y); vAt = p.xz;
          vec3 L = uAmbient * 0.34 + uSunCol * 0.24;
          for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uGlowN) break; float d = max(distance(uFlashPos[i].xyz, p), 0.8); L += uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w) * 0.9; }
          // the lump lights the smoke it has just left
          vLight = L + vec3(1.0, 0.83, 0.58) * (iFrom.w < iWay.w ? 0.27 + 0.17 * iHow.x / (0.3 + near * near) : 0.27 * exp(-(iFrom.w - iWay.w) * 1.4));
          float a = exp(-since / 1.9) * smoothstep(0.0, 0.03, since) * smoothstep(0.0, 0.12, s - (0.1 + 0.2 * iHow.y)) * smoothstep(0.0, 0.35, position.x) * (0.4 + 0.6 / (1.0 + 4.0 * grown));
          // by day it would be a white curtain before the iron: greyer and thinner
          float day = smoothstep(0.2, 1.0, uSunCol.g * max(uSunDir.y, 0.0));
          vLight *= 1.0 - 0.35 * day; a *= 0.7 - 0.2 * day;
          a *= blown;
          vSmoke = vec4(a, grown, iHow.y, since);
          gl_Position = iFrom.w - iWay.w > 8.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uEat; uniform vec2 uEatBand; uniform vec3 uEatCol;
        varying vec2 vUv; varying vec4 vSmoke; varying vec3 vLight; varying vec2 vAt;
        ${HULL_PARS}
        float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vUv * vec2(1.0, 0.9 + vSmoke.y);
          float n = n2(p * vec2(1.1, 1.7) + vec2(0.0, vSmoke.w * 0.3)) * 0.6 + n2(p * vec2(3.1, 3.9)) * 0.4;
          float body = 1.0 - vUv.y * vUv.y, d = body - (1.0 - n) * (0.7 + 0.6 * vSmoke.y);
          float a = smoothstep(0.0, 0.7, d) * vSmoke.x * 0.8 * smoothstep(-0.05, 0.3, nmBeside(vAt));
          float eaten = uEat * smoothstep(uEatBand.x, uEatBand.y, nmAway(vAt));
          a *= 1.0 - 0.8 * eaten;
          if (a < 0.003) discard;
          gl_FragColor = vec4(mix(vec3(0.62, 0.61, 0.59) * vLight * (0.7 + 0.5 * n), uEatCol, eaten) * a, a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'veils';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
    feels(this.mesh);
    smokes(this.mesh, { at: 'vec3(vAt.x, nmY, vAt.y)', y: 'p.y', low: true });
  }

  begin(): void {
    this.count = 0;
  }
  put(o: Veil): void {
    if (this.count >= this.room || o.age <= 0) return;
    const i = this.count++ * 4;
    const [from, way, how] = this.data as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    from.set([...o.from, o.age], i);
    way.set([...o.v, o.falls], i);
    how.set([o.size, o.seed, ...o.aside], i);
  }
  end(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) this.data.forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, this.count * 4));
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
