/**
 * The ground a great fire has stood on: burnt black, broken into slabs that lie askew, and aglow in the cracks between
 * them until it has cooled. Or the crater of a blow: dug out black, with a rim of thrown earth, and nothing glows. Or a shell's black
 * spot. One pool and one draw call for all weapons; every place follows from its seed and its age. For looking only.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { uploadRange } from '../gl/batch';
import { HEAT } from '../gl/clouds';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from '../gl/lit';
import { SOIL_PARS, type Soil } from './soil';

/** Draws there is room for; so many marks may lie there at once, whoever made them: then the oldest and smallest fade, in so many seconds. */
const ROOM = 280;
export const MOST = 72;
const FADES = 3;
/** How bright the cracks are at first; tiles of one slab; how steep the slabs lie. [Claude, for testing] */
const LOOK = { glow: 2.6, slab: 1.15, askew: 0.75 };

/** `hot` of a shell's black spot. */
export const SPOT = -9;

export class Scars {
  count = 0;
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly how = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly ranges = [0, 1].map(() => ({ start: 0, count: 0 }));

  constructor(scene: THREE.Scene, soil: Soil) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.setAttribute('iAt', this.at);
    g.setAttribute('iHow', this.how);
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'scars',
      uniforms: { ...soil.uniforms, ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uHull', 'uTime') },
      vertexShader: /* glsl */ `
        attribute vec4 iAt; // x, z, how far it reaches along and across
        attribute vec4 iHow; // how dark, how hot, seed, turn
        varying vec2 vP; varying vec3 vW; flat varying vec4 vHow; flat varying vec2 vSize;
        void main() {

          vP = position.xz * iAt.zw * 1.25;
          float c = cos(iHow.w), s = sin(iHow.w);
          vW = vec3(iAt.x + c * vP.x - s * vP.y, ${(GROUND_Y + 0.02).toFixed(3)}, iAt.y + s * vP.x + c * vP.y);
          vHow = iHow; vSize = iAt.zw;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uTime;
        ${HULL_PARS}
        ${LIGHT_PARS}
        ${HEAT}
        ${SOIL_PARS}
        varying vec2 vP; varying vec3 vW; flat varying vec4 vHow; flat varying vec2 vSize;
        float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.137); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
        vec2 h2(vec2 p) { return vec2(h1(p), h1(p + 57.31)); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.0), f.x), f.y); }
        // the way to the nearest joint between two slabs, and which slab this is
        vec3 slabs(vec2 p) {
          vec2 i = floor(p), f = fract(p), mr = vec2(0.0), mg = vec2(0.0); float md = 9.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + h2(i + g) * 0.9 + 0.05 - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
          md = 9.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = mg + vec2(x, y), r = g + h2(i + g) * 0.9 + 0.05 - f, q = r - mr; if (dot(q, q) > 1e-4) md = min(md, dot(0.5 * (mr + r), normalize(q))); }
          return vec3(md, i + mg);
        }
        // the spot of a shell, as the game paints it (gl/sprites.ts, scorch)
        float ph(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          if (vHow.y < -5.0) {
            vec2 u = vP / vSize; float n = pn(u * 2.6 + vHow.z * 40.0) * 0.6 + pn(u * 6.5 + vHow.z * 11.0) * 0.4, ray = pn(vec2(atan(u.y, u.x) * 5.0, vHow.z * 7.0));
            float a = smoothstep(1.0, 0.15, length(u) + (n - 0.5) * 0.5 + (ray - 0.5) * 0.35) * vHow.x * (1.0 - nmGives(vW.xz, 1e6, 0.0)) * (1.0 - nmBuried(vW.xz).y); if (a < 0.004) discard;
            gl_FragColor = vec4(vec3(0.004) * a, a); return;
          }
          float seed = vHow.z * 40.0, n = vn(vP * 0.55 + seed) * 0.6 + vn(vP * 1.7 + seed) * 0.4;
          float ray = vn(vec2(atan(vP.y, vP.x) * 4.0, seed));
          float dug = max(-vHow.y, 0.0);
          vec2 out2 = vP / max(length(vP), 0.05);
          // no two craters are of one shape: each has lobes of its own, and more is thrown to where the shell flew (+x)
          float lobe = vn(out2 * 1.5 + seed) * 0.6 + vn(out2 * 3.7 + seed + 13.0) * 0.4, ahead = smoothstep(-0.7, 0.9, out2.x + (lobe - 0.5) * 0.9);
          float plain = length(vP / vSize), outer = mix(1.0, smoothstep(0.15, 0.8, plain), dug); // near the middle nothing runs in rays: it would look like a flower
          float r = plain + (n - 0.5) * mix(0.34, 0.62, dug) + (ray - 0.5) * 0.26 * outer + dug * outer * ((lobe - 0.5) * 0.75 - 0.16 * ahead);
          // its soot thins out in streaks, far here and hardly there
          float burnt = smoothstep(1.02, mix(0.42, 0.6 - 0.45 * vn(out2 * 5.0 + seed + 29.0) * outer, dug), r) * vHow.x;
          if (burnt < 0.01) discard;
          vec2 w = vP + (vec2(vn(vP * 2.3 + seed), vn(vP * 2.3 + 31.0 + seed)) - 0.5) * 0.5;
          float heat = max(vHow.y, 0.0), slab = ${LOOK.slab.toFixed(2)} * clamp(vSize.x / 6.0, 0.3, 1.0);
          vec3 A = slabs(w / slab + seed), B = slabs(w / (slab * 0.42) + seed + 9.0);
          float torn = smoothstep(0.95, 0.35, r);
          float wide = mix(0.012, 0.085, torn * smoothstep(0.25, 0.75, vn(vP * 0.8 + seed + 5.0)));
          // loose earth has no joints: only burnt ground breaks into slabs
          float whole = 1.0 - 0.9 * smoothstep(0.2, 0.6, dug), gap = (1.0 - smoothstep(wide * 0.45, wide, A.x)) * whole, fine = (1.0 - smoothstep(0.02, 0.07, B.x)) * 0.5 * torn * whole;
          // each slab lies askew, and its edge has crumbled
          vec2 lie = ((h2(A.yz + 3.0) - 0.5) * ${LOOK.askew.toFixed(2)} * torn + (h2(B.yz + 8.0) - 0.5) * 0.3 * torn) * whole + (vec2(vn(w * 1.9 + seed + 3.0), vn(w * 1.9 + seed + 51.0)) - 0.5) * 1.5 * (1.0 - whole) + (vec2(vn(vP * 5.0 + seed), vn(vP * 5.0 + 17.0 + seed)) - 0.5) * 0.5;
          // a crater: its wall faces its middle, the thrown rim faces outward
          float rim = smoothstep(0.42, 0.56, r) * (1.0 - smoothstep(0.68, 1.0, r)) * (0.2 + 1.35 * ahead) * (0.5 + lobe);
          lie += out2 * dug * (1.1 * rim - 1.5 * smoothstep(0.06, 0.3, r) * (1.0 - smoothstep(0.36, 0.5, r)));
          vec3 N = normalize(vec3(lie.x, 1.0, lie.y));
          vec3 lit = uAmbient * 0.7 + uSunCol * max(dot(N, uSunDir), 0.0);
          for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; vec3 v = uFlashPos[i].xyz - vW; float d = max(length(v), 0.35); lit += uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w) * max(dot(N, v / d), 0.0); }
          for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 l; float a = nmConeAtt(vW, i, l); lit += uConeCol[i].rgb * a * max(dot(N, l), 0.0); }
          float ash = smoothstep(0.55, 0.8, vn(vP * 1.1 + seed + 60.0)) * smoothstep(0.3, 0.8, r);
          vec3 c = mix(vec3(0.022, 0.019, 0.017), vec3(0.085, 0.078, 0.07), mix(ash, 0.0, dug)) * (1.0 - 0.8 * gap - 0.5 * fine) * lit * 0.9;
          vec2 buried = nmBuried(vW.xz); // what lay under a fire comes out black and old, never with a fresh rim
          c += (1.0 - 0.92 * buried.x) * dug * rim * (0.35 + 0.65 * vn(vP * 3.1 + seed + 40.0)) * vec3(0.13, 0.093, 0.06) * lit * (1.0 - 0.5 * gap);
          // what still burns below shows in the joints: hottest in the middle, and going out from the rim inward
          float hot = heat * (1.15 - r) * (0.55 + 0.9 * vn(vP * 0.7 + seed + 90.0)) - 0.12 * (1.0 - heat);
          hot *= 0.94 + 0.06 * sin(uTime * 2.3 + n * 20.0);
          float k = clamp(hot, 0.0, 1.0), seen = gap + fine * k + 0.05 * k * vn(vP * 7.0 + seed);
          vec3 g = nmHeat(0.2 + 0.42 * k) * k * k * seen * ${LOOK.glow.toFixed(2)};
          g.g = max(g.g, g.r * 0.47 * smoothstep(0.12, 0.25, g.r)); // redder and as bright as this, the smoke would take it for eyes and let it through (gl/clouds.ts)
          c += g;
          // clods and sand show through the soot, the more the further out
          c += dug * smoothstep(0.52, 0.8, vn(w * 4.3 + seed + 70.0)) * smoothstep(0.15, 0.7, r) * vec3(0.05, 0.036, 0.024) * lit;
          float a = burnt * mix(0.9, 1.0, gap) * smoothstep(0.0, 0.2, nmBeside(vW.xz)) * (1.0 - nmGives(vW.xz, 1e6, heat)) * (1.0 - 0.3 * buried.x) * (1.0 - buried.y); // among themselves the later ones lie on top already
          gl_FragColor = vec4(c * a, a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'scars';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  private readonly list: { of: object; age: number; row: readonly number[] }[] = [];
  /** Those that have to go, and what is left of them, 1-0. */
  private readonly going = new WeakMap<object, number>();
  begin(): void {
    this.list.length = 0;
  }
  /**
   * `of` = the mark it belongs to, always the same object: it comes and goes as a whole; `age` = its seconds: newer ones lie on top.
   * `long`, `wide` = tiles from its middle; `dark` and `hot` 0-1; `hot` below 0 = a crater, so deep; SPOT = only black, as a shell leaves it.
   */
  put(of: object, age: number, x: number, y: number, long: number, wide: number, turn: number, dark: number, hot: number, seed: number): void {
    if (dark >= 0.01) this.list.push({ of, age, row: [x, y, long, wide, dark, hot, seed, turn] });
  }
  /** `dt` = seconds since the last picture. */
  end(dt: number): void {
    const { list, going } = this;
    const marks = new Map<object, { age: number; size: number }>();
    for (const { of, age, row } of list) {
      const m = marks.get(of);
      if (!m) marks.set(of, { age, size: row[2] as number });
      else m.size = Math.max(m.size, row[2] as number);
    }
    const stay = [...marks].filter(([of]) => !going.has(of));
    if (stay.length > MOST) {
      stay.sort(([, a], [, b]) => b.age / b.size - a.age / a.size);
      for (const [of] of stay.slice(0, stay.length - MOST)) going.set(of, 1);
    }
    for (const of of marks.keys()) {
      const left = going.get(of);
      if (left !== undefined) going.set(of, Math.max(0, left - dt / FADES));
    }
    list.sort((a, b) => b.age - a.age);
    this.count = 0;
    for (const { of, row } of list.slice(-ROOM)) {
      const dark = (row[4] as number) * (going.get(of) ?? 1);
      if (dark < 0.01) continue;
      const i = this.count++ * 4;
      this.at.set(row.slice(0, 4), i);
      this.how.set([dark, ...row.slice(5)], i);
    }
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) [this.at, this.how].forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, this.count * 4));
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
