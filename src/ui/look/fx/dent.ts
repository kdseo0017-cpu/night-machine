/**
 * The ground where something pressed it in as with a fist: a shallow dent whose wall is steep on one side and flat on another, broken
 * cracks that run outward and stop where they like, a rim that is thrown up here and missing there. No part of it is a full ring: that
 * would be a target. It is one mark on the ground that all weapons share (soil.ts): it tells it when it is made, and gives way to what
 * comes later and to all that glows. It has no colour of its own but only bends the light that is there. One draw call for all.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from '../gl/lit';
import { OVER } from './ribbon';
import { SOIL_NOISE, SOIL_PARS, type Soil } from './soil';

const ROOM = 48;
/** What the shared ground is told of it: how far a blow reaches of its radius and how deep it goes; the same of what one heavy body presses in, in tiles. It only pushes down. [Agreed with the ground, for testing] */
const TOLD = { wide: 0.9, deep: 0.35, body: { wide: 1.3, deep: 0.5 } };
/** Seconds in which the cracks run out; tiles that a rim stands high; seconds until it has gone. [Claude, for testing] */
const LOOK = { runs: 0.11, gone: 90 };

const VERT = /* glsl */ `
  attribute vec4 iA; // x, z, radius, how deep
  attribute vec4 iB; // when it was made, seed, how far the ground had come then (x, z)
  uniform float uNow; uniform vec2 uGone;
  varying vec2 vP; varying vec3 vW; flat varying vec4 vHow; flat varying vec2 vPlace;
  void main() {
    vPlace = iA.xy + vec2(-iB.z, -iB.w); vP = position.xy * 1.7 * iA.z; vHow = vec4(iA.z, iA.w, iB.y, uNow - iB.x);
    vW = vec3(iA.x + vP.x + uGone.x - iB.z, ${(GROUND_Y + 0.018).toFixed(3)}, iA.y + vP.y + uGone.y - iB.w);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
  ${HULL_PARS}
  ${LIGHT_PARS}
  ${SOIL_PARS}
  ${SOIL_NOISE}
  varying vec2 vP; varying vec3 vW; flat varying vec4 vHow; flat varying vec2 vPlace;
  // 0-1: swept clean and pressed even: all of a great blow but its rim
  float swept(vec2 p) { float w = atan(p.y, p.x); return smoothstep(0.95, 1.25, vHow.y) * smoothstep(0.07, 0.2, vHow.w) * smoothstep(0.98, 0.72, length(p) / vHow.x + 0.22 * (soN(vec2(cos(w), sin(w)) * 2.4 + vHow.z) - 0.5) + 0.1 * (soN(p * 2.6 + vHow.z) - 0.5)); }
  // how high the ground lies there now
  float high(vec2 p) {
    float R = vHow.x, seed = vHow.z, w = atan(p.y, p.x), n = soN(p * 1.1 / max(R * 0.33, 0.5) + seed) - 0.5, r = length(p) / R + 0.42 * n;
    // the wall stands farther out here, farther in there, steep or flat
    float side = soN(vec2(cos(w), sin(w)) * 1.3 + seed * 1.7), foot = mix(0.35, 0.7, side), top = foot + mix(0.42, 0.16, soN(vec2(cos(w), sin(w)) * 2.1 - seed));
    float rim = smoothstep(top - 0.2, top, r) * smoothstep(top + 0.24, top + 0.03, r) * smoothstep(0.42, 0.75, soN(vec2(cos(w), sin(w)) * 3.2 + seed * 2.9));
    vec2 g = p + vPlace; float lumps = (soN(g * 2.3) - 0.5) * 0.07 + (soN(g * 7.3) - 0.5) * 0.012; // these belong to the place, not to the mark
    // a great blow leaves a plain bowl: it falls evenly from its rim to its middle
    float clean = swept(p), flatR = length(p) / R; if (clean > 0.0) { float bowl = -0.62 * (1.0 - smoothstep(0.1, 1.0, flatR)) + 0.03 * (soN(g * 1.1) - 0.5) + 0.008 * soN(g * 6.0); return mix(vHow.y * (-0.3 * (1.0 - smoothstep(foot, top, r)) + 0.2 * rim + lumps * smoothstep(top + 0.25, foot, r)), bowl, clean) * min(R, 2.0); }
    return vHow.y * (-0.3 * (1.0 - smoothstep(foot, top, r)) + 0.2 * rim + lumps * smoothstep(top + 0.25, foot, r)) * min(R, 2.0);
  }
  // the nearest of so many cracks: how dark it is there, and how much light its edge catches
  vec2 cracks(vec2 p, float many, float from, float to, float wide, float seed) {
    float R = vHow.x, r = length(p), w = atan(p.y, p.x) / 6.28318 * many, run = smoothstep(0.0, ${LOOK.runs.toFixed(2)}, vHow.w) * 1.6; vec2 seen = vec2(0.0);
    for (int i = -1; i <= 1; i++) {
      float k = mod(floor(w) + float(i) + many, many), own = soH(vec2(k, seed)), other = soH(vec2(seed, k + 3.0));
      float begins = R * from * (0.4 + 1.6 * other), ends = R * mix(from + 0.25, to, own * own * 0.6 + own * 0.4);
      // it wanders, and it does so in jerks: broken, not drawn
      float bend = (soN(vec2(r * 1.6 / max(R * 0.4, 0.4), k * 7.0 + seed)) - 0.5) * 0.9 + (soN(vec2(r * 6.0, k * 5.0 - seed)) - 0.5) * 0.22, at = (k + 0.15 + 0.7 * soH(vec2(k + 11.0, seed))) / many * 6.28318;
      float a = at + bend * (0.35 + 0.25 * R / max(r, 0.3)) * 0.5; vec2 way = vec2(cos(a), sin(a));
      if (dot(p, way) < 0.0) continue;
      float off = p.x * -way.y + p.y * way.x, u = (r - begins) / max(ends - begins, 0.05);
      float thick = wide * (0.35 + 0.9 * soN(vec2(r * 3.0, k + seed * 3.0))) * smoothstep(1.0, 0.25, u) * smoothstep(-0.08, 0.12, u) * step(r, R * run) * smoothstep(0.16, 0.3, soN(vec2(r * 1.9 / max(R * 0.33, 0.5), k * 13.0 + seed)));
      if (thick < 0.002) continue;
      seen.x = max(seen.x, smoothstep(thick, thick * 0.35, abs(off)));
      // the lip that looks at the sun is pale
      float lip = off * sign(dot(vec2(-way.y, way.x), -uSunDir.xz) + 1e-4);
      seen.y = max(seen.y, smoothstep(thick * 0.6, thick * 1.1, lip) * smoothstep(thick * 1.1 + 0.05, thick * 1.1, lip) * step(0.012, thick));
    }
    return seen;
  }
  vec3 lights(vec3 N) {
    vec3 lit = uAmbient * (0.85 + 0.15 * N.y) + uSunCol * max(dot(N, uSunDir), 0.0);
    for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; vec3 v = uFlashPos[i].xyz - vW; float d = max(length(v), 0.35); lit += uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w) * max(dot(N, v / d), 0.0); }
    for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 l; float a = nmConeAtt(vW, i, l); lit += uConeCol[i].rgb * a * max(dot(N, l), 0.0); }
    return lit;
  }
  void main() {
    float r = length(vP) / vHow.x, seed = vHow.z, deep = smoothstep(0.0, 0.05, vHow.w), leave = deep * smoothstep(${LOOK.gone.toFixed(1)}, ${(LOOK.gone * 0.7).toFixed(1)}, vHow.w) * smoothstep(0.0, 0.2, nmBeside(vW.xz));
    if (r > 1.65 || leave < 0.01) discard;
    const float e = 0.05;
    float h = high(vP); vec3 N = normalize(vec3(h - high(vP + vec2(e, 0.0)), e * 0.8, h - high(vP + vec2(0.0, e))));
    vec3 flatly = lights(vec3(0.0, 1.0, 0.0)), lit = lights(N); float was = dot(flatly, vec3(0.34)) + 1e-4, is = dot(lit, vec3(0.34));
    vec2 wide = cracks(vP, 9.0, 0.16, 1.55, 0.03 + 0.02 * vHow.x, seed), fine = cracks(vP, 17.0, 0.5, 1.3, 0.018 + 0.008 * vHow.x, seed + 31.0);
    float dark = clamp(1.0 - is / was, 0.0, 0.8), clean = swept(vP), gap = max(wide.x, fine.x * 0.85) * (1.0 - clean), sunk = clamp(-h * 0.4, 0.0, 0.17);
    dark = 1.0 - (1.0 - dark * 0.75) * (1.0 - sunk) * (1.0 - 0.9 * gap);
    vec3 pale = vec3(0.30, 0.23, 0.165) * (max(lit - flatly, vec3(0.0)) * 0.8 + flatly * 0.2 * max(wide.y, fine.y * 0.6)) * (1.0 - gap);
    // the loose top is gone: what lay or was drawn there lies under one even skin of pressed sand
    pale = mix(pale, vec3(0.112, 0.061, 0.029) * lit * (0.86 + 0.16 * soN((vP + vPlace) * 1.3) + 0.12 * soN((vP + vPlace) * 11.0)), clean * 0.88); dark = mix(dark, 0.88, clean);
    leave *= 1.0 - nmGives(vW.xz, uSoilAt.z - vHow.w, 0.0);
    gl_FragColor = vec4(pale * leave, dark * leave);
  }`;

export class Dents {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly rows: THREE.InstancedBufferAttribute[];
  private readonly now = { value: 0 };
  private readonly gone = { value: new THREE.Vector2() };
  private next = 0;
  private filled = 0;

  constructor(scene: THREE.Scene, private readonly soil: Soil) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.rows = ['iA', 'iB'].map((key) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
      g.setAttribute(key, a);
      return a;
    });
    g.instanceCount = 0;
    const uniforms = { ...soil.uniforms, ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uHull'), uNow: this.now, uGone: this.gone };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'dents', uniforms, vertexShader: VERT, fragmentShader: FRAG, ...OVER, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.mesh.name = 'dents';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0.95; // soot and craters lie on top of it (scars.ts)
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** The ground is pressed in there, just now: `deep` 1 = as by the blow itself; `body` = by one that is too heavy to be lifted. */
  press(x: number, y: number, radius: number, deep: number, seed: number, body = false): void {
    const [A, B] = this.rows as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute], i = this.next, { x: gx, y: gy } = this.gone.value;
    A.setXYZW(i, x, y, radius, deep);
    B.setXYZW(i, this.now.value, seed % 53, gx, gy);
    A.needsUpdate = B.needsUpdate = true;
    this.next = (i + 1) % ROOM;
    this.filled = Math.min(ROOM, this.filled + 1);
    this.soil.struck({ x, y, ...(body ? TOLD.body : { wide: TOLD.wide * radius, deep: TOLD.deep }), presses: true, seed });
  }
  update(now: number, gone: { x: number; y: number }): void {
    this.now.value = now;
    this.gone.value.set(-gone.x, -gone.y);
    this.mesh.geometry.instanceCount = this.filled;
    this.mesh.visible = this.filled > 0;
  }
  clear(): void {
    this.next = this.filled = 0;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
