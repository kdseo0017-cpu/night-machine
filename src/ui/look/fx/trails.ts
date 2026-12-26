/**
 * The smoke that rockets leave behind them, all of them in one draw call. A trail is a strip along the way the rocket has
 * flown so far; every spot of it knows how old its smoke is, and widens, frays and thins out with that age. The smoke has
 * no light of its own: sky, sun, searchlights and flashes light it, and the motor itself close behind the rocket.
 */
import * as THREE from 'three';
import { smokes } from '../gl/veil';
import { uploadRange } from '../gl/batch';
import { GROUND_Y } from '../dims';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from '../gl/lit';
import { feels, WIND_ON } from '../gl/wind';
import { PUSH_ON, PUSH_UNIFORMS } from './push';

export type P3 = readonly [number, number, number];
/** A way through the air: a cubic curve. `ease` over 1 = it starts slowly and gets faster. */
export interface Way {
  a: P3;
  b: P3;
  c: P3;
  d: P3;
  seconds: number;
  ease: number;
}
/** Where on its way it is `t` seconds after it left. */
export function along(w: Way, t: number, out: [number, number, number]): [number, number, number] {
  const u = Math.max(0, Math.min(1, t / w.seconds)) ** w.ease;
  const v = 1 - u;
  for (const i of [0, 1, 2] as const) out[i] = v * v * v * w.a[i] + 3 * v * v * u * w.b[i] + 3 * v * u * u * w.c[i] + u * u * u * w.d[i];
  return out;
}

export interface Trail {
  way: Way;
  age: number;
  seed: number;
  /** Share of the way on which the motor burns. */
  burns: number;
  /** Tiles: how wide the smoke gets. Seconds in which it thins to a third. */
  wide: number;
  life: number;
  thick: number;
  /** Tiles of open flame behind it; 0 = only a glow in the smoke. Its smoke then hangs taut for `hold` seconds before it tears, and is `pale` times as light. */
  flame?: number;
  hold?: number;
  pale?: number;
  bright?: number;
  /** Uneven (0-1): thin and hot behind the rocket, then it swells here and tears there, no two alike. Tiles a second that the wind takes it along x and y. */
  wild?: number;
  wind?: readonly [number, number];
}

const PARTS = ['iA', 'iB', 'iC', 'iD', 'iHow', 'iMore', 'iWild'] as const;
const STEPS = 26;

/** Tiles of its way that a rocket with an open flame still lies in its tube. */
const TUBE = 1.4;

export class Trails {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: THREE.InstancedBufferAttribute[];
  private readonly ranges = PARTS.map(() => ({ start: 0, count: 0 }));

  constructor(scene: THREE.Scene, private readonly room: number, order: number) {
    const g = new THREE.InstancedBufferGeometry();
    const at: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= STEPS; i++) at.push(i / STEPS, -1, 0, i / STEPS, 1, 0);
    for (let i = 0; i < STEPS; i++) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    this.data = PARTS.map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'trails',
      uniforms: { ...PUSH_UNIFORMS, ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamRight', 'uCamUp', 'uCamFwd', 'uHull', 'uEat', 'uEatBand', 'uEatCol') },
      vertexShader: /* glsl */ `
        attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD; // the curve; w: age, seconds, ease, seed
        attribute vec4 iHow; // share that burns, width, life, thickness
        attribute vec4 iMore; // tiles of flame, seconds it hangs taut, how light the smoke is, brightness of the flame
        attribute vec4 iWild; // how uneven, wind
        float wn(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(fract(sin(i * 127.1 + iD.w * 311.7) * 43758.5), fract(sin((i + 1.0) * 127.1 + iD.w * 311.7) * 43758.5), f); }
        uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uCamFwd; uniform vec3 uAmbient; uniform vec3 uSunCol; uniform vec3 uSunDir;
        ${LIGHT_PARS}
        ${PUSH_ON}
        ${WIND_ON}
        varying vec2 vUv; varying vec4 vSmoke; varying vec3 vLight; varying vec2 vAt; varying float vHot; varying vec4 vFlame; varying float vTorn; varying vec3 vLean;
        vec3 way(float u) { float v = 1.0 - u; return v * v * v * iA.xyz + 3.0 * v * v * u * iB.xyz + 3.0 * v * u * u * iC.xyz + u * u * u * iD.xyz; }
        void main() {
          float gone = clamp(iA.w / iB.w, 0.0, 1.0), head = pow(gone, iC.w);
          float u = min(head, iHow.x) * position.x;
          float since = iA.w - iB.w * pow(u, 1.0 / iC.w); // the age of the smoke here
          vec3 p = way(u), dir = way(min(u + 0.02, 1.0)) - way(max(u - 0.02, 0.0));
          float long1 = length(iB.xyz - iA.xyz) + length(iC.xyz - iB.xyz) + length(iD.xyz - iC.xyz);
          vec2 q = vec2(dot(dir, uCamRight), dot(dir, uCamUp)) + vec2(1e-4, 0.0);
          q = normalize(q);
          float loose = max(since - iMore.y, 0.0), grown = 1.0 - exp(-(iMore.y > 0.0 ? 0.35 * since + loose : since) * 1.9), w = iHow.y * (iMore.y > 0.0 ? 0.58 + 0.6 * grown : 0.16 + 0.84 * grown);
          // it does not hang there like a ruled line: slow eddies carry it aside, the more the older it is
          float s = u * long1, k = 0.32 * iHow.y * (iMore.y > 0.0 ? 1.0 - exp(-loose * 1.9) : grown);
          float lump = 0.0;
          if (iWild.x > 0.0) {
            // a thin hot thread at first; then every stretch of it swells in its own time, and some hardly at all
            lump = wn(s * 0.62 + 3.0) * 0.65 + wn(s * 1.7 + 11.0) * 0.35;
            float swell = (1.0 - exp(-since * (1.0 + 2.4 * wn(s * 0.4 + 23.0)))) * (0.35 + 1.75 * lump);
            w = mix(w, iHow.y * (0.3 + 0.25 * lump + 1.5 * swell), iWild.x);
            k *= 1.0 + 1.6 * iWild.x * lump;
          }
          float behind = (head - u) * long1, thin = w;
          float burns = step(gone, 0.9999) * step(head, iHow.x + 0.001);
          if (iMore.x > 0.0) w = max(w, 0.36); // of one width: where a strip gets wider, what is drawn on it gets a kink
          vFlame = vec4(iMore.x > 0.0 ? behind / iMore.x : 9.0, w, thin, burns * iMore.w);
          float free = iMore.x > 0.0 ? smoothstep(${TUBE.toFixed(2)}, ${(TUBE + 0.35).toFixed(2)}, s) : 1.0; // what is still in the tube is not seen
          vFlame.w *= free;
          vTorn = iMore.y > 0.0 ? smoothstep(0.0, 1.1, loose) : 0.0;
          vec2 off = vec2(sin(s * 1.7 + iD.w * 9.0) + 0.6 * sin(s * 3.9 + iD.w * 31.0 + since), cos(s * 1.3 + iD.w * 17.0) + 0.6 * sin(s * 4.7 + iD.w * 5.0 - since)) * k;
          float left = nmPushOn(p, since, ${GROUND_Y.toFixed(2)}); // later blows, and its own, throw it aside
          left *= nmWindOn(p, max(since, 0.0), uWindOwner);
          p += uCamRight * (off.x + -q.y * position.y * w) + uCamUp * (off.y + q.x * position.y * w);
          p.y += 0.22 * since; p.xz += iWild.yz * since * since / (since + 0.7) * (0.6 + 0.8 * lump);
          vUv = vec2(s * 1.15 + iD.w * 57.0, position.y);
          vAt = p.xz;
          vec3 L = vec3(1.03, 1.0, 0.95) * dot(uAmbient, vec3(0.2126, 0.7152, 0.0722)) * 0.3 + uSunCol * 0.2;
          vec3 across = uCamRight * -q.y + uCamUp * q.x;
          vLean = vec3(0.0);
          for (int i = 0; i < ${MAX_FLASH}; i++) {
            if (i >= uGlowN) break;
            float d = max(distance(uFlashPos[i].xyz, p), w * 0.6);
            vec3 one = uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w) * 0.32;
            L += one;
            vLean += one * dot(uFlashPos[i].xyz - p, across) / d; // which of its sides that lamp sees
          }
          for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 toL; L += uConeCol[i].rgb * nmConeSoft(p, i, toL) * 0.2; }
          // the motor lights the smoke it has just left
          float burning = burns;
          vLean *= iMore.y > 0.0 ? max(iMore.z, 1.0) : 0.0;
          vHot = iMore.x > 0.0 ? 0.0 : burning * exp(-since * 13.0);
          vLight = L * max(iMore.z, 1.0) + vec3(1.0, 0.55, 0.2) * (iMore.x > 0.0 ? 3.2 * iMore.w * exp(-since * 5.5) : 1.5 * burning * exp(-since * 5.0));
          float a = left * free * iHow.w * mix(1.0, 0.45 + 1.0 * wn(s * 0.9 + 41.0), iWild.x * smoothstep(0.1, 0.7, since)) * exp(-since / (iHow.z * mix(1.0, 0.55 + 1.1 * lump, iWild.x))) * smoothstep(0.0, 0.05, since) * smoothstep(0.0, 0.015, u) * (1.0 - smoothstep(0.86, 1.0, position.x) * (1.0 - burning));
          vSmoke = vec4(a, grown, iD.w, since);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); // also where nothing shows: a point sent away would pull its neighbours into a bar
        }`,
      fragmentShader: /* glsl */ `
        uniform float uEat; uniform vec2 uEatBand; uniform vec3 uEatCol; uniform vec3 uSunDir; uniform vec3 uSunCol;
        varying vec2 vUv; varying vec4 vSmoke; varying vec3 vLight; varying vec2 vAt; varying float vHot; varying vec4 vFlame; varying float vTorn; varying vec3 vLean;
        ${HULL_PARS}
        float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vec2(vUv.x * (1.0 - 0.0 * vSmoke.y), vUv.y * 1.25);
          // billows: rounded lumps along both edges
          float n = n2(p * vec2(1.6, 1.5) + vec2(0.0, vSmoke.w * 0.35)) * 0.55 + n2(p * vec2(3.9, 3.3) - vec2(0.0, vSmoke.w * 0.6)) * 0.3 + n2(p * vec2(8.3, 7.1)) * 0.15;
          float r = abs(vUv.y) * vFlame.y; // tiles from its middle
          float body = 1.0 - min(r / max(vFlame.z, 1e-3), 1.0), d = body * 1.35 - (1.0 - n) * (0.55 + 0.75 * vSmoke.y) - vTorn * (1.0 - n) * 0.9;
          float a = smoothstep(0.0, 0.34, d) * vSmoke.x;
          float eaten = uEat * smoothstep(uEatBand.x, uEatBand.y, nmAway(vAt));
          a *= 1.0 - 0.9 * eaten;
          // the open flame: a white core that thins into a ragged orange point; any redder and the smoke would take it for a monster's eye (gl/clouds.ts)
          vec3 glow = vec3(0.0);
          if (vFlame.x < 1.4 && vFlame.w > 0.0) {
            float x = vFlame.x, lick = n2(vec2(x * 7.0 + vSmoke.w * 60.0, vUv.y * 2.0 + vSmoke.z * 40.0)) - 0.5;
            float half1 = mix(0.1, 0.2, smoothstep(0.0, 0.3, x)) * step(0.0, x) * pow(max(1.0 - x * (0.85 + 0.9 * lick), 0.0), 0.6) * (1.0 + 1.3 * lick * smoothstep(0.25, 0.8, x));
            float out1 = smoothstep(1.0, 0.45, r / max(half1, 1e-3)), in1 = smoothstep(1.0, 0.1, r / max(half1 * 0.55 * (1.0 - 0.7 * x), 1e-3)) * (1.0 - smoothstep(0.18, 0.55, x));
            glow = (mix(vec3(4.2, 2.05, 0.36), vec3(3.8, 1.7, 0.22), x) * out1 * (1.0 - 0.45 * x) + vec3(5.0, 3.9, 2.6) * in1) * vFlame.w;
            a *= 1.0 - 0.8 * out1;
          }
          if (a < 0.004 && vHot < 0.01 && glow.r < 0.01) discard;
          float lit = 0.62 + 0.6 * smoothstep(0.0, 0.9, d) + 0.25 * (n - 0.5);
          vec3 light = max(vLight + 0.9 * vLean * clamp(vUv.y * vFlame.y / max(vFlame.z, 1e-3), -1.0, 1.0), vLight * 0.25);
          vec3 c = mix(vec3(0.42, 0.40, 0.375) * light * lit, uEatCol, eaten) * a;
          float core = smoothstep(0.35, 0.95, body) * vHot;
          c += (mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.72, 0.36), core) * 3.2) * core * core;
          gl_FragColor = vec4(c + glow, a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'trails';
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

  put(o: Trail): void {
    if (this.count >= this.room || o.age < 0) return;
    const i = this.count++ * 4;
    const { a, b, c, d, seconds, ease } = o.way;
    const rows = [[...a, o.age], [...b, seconds], [...c, ease], [...d, o.seed], [o.burns, o.wide, o.life, o.thick], [o.flame ?? 0, o.hold ?? 0, o.pale ?? 1, o.bright ?? 1], [o.wild ?? 0, o.wind?.[0] ?? 0, o.wind?.[1] ?? 0, 0]];
    rows.forEach((row, n) => (this.data[n] as THREE.InstancedBufferAttribute).set(row, i));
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
