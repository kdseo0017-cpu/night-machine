/**
 * The ground a great fire has stood on: burnt black, broken into slabs that lie askew, and aglow in the cracks between
 * them until it has cooled. Or the crater of a blow: dug out black, with a rim of thrown earth, and nothing glows. Or a shell's black
 * spot. One pool and one draw call for all weapons; every place follows from its seed and its age. For looking only.
 *
 * It lies here only as long as it changes: a few seconds after the blow it is printed into the land (land.ts), where it stays.
 * What still glows in it goes on glowing here.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { uploadRange } from '../gl/batch';
import { HEAT } from '../gl/clouds';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from '../gl/lit';
import { LAND_FRAG, LAND_VERT } from './land';
import { SOIL_PARS, type Soil } from './soil';

/** Draws there is room for. When it runs full, marks are printed sooner. */
export const ROOM = 280;
/** Seconds after which a mark no longer changes. */
export const DONE = 3;
/** How bright the cracks are at first; tiles of one slab; how steep the slabs lie. [Claude, for testing] */
const LOOK = { glow: 2.6, slab: 1.15, askew: 0.75 };

/** `hot` of a shell's black spot; of a furrow that a round has ploughed into the earth, along the mark; and of one whose bed has melted to glass. */
export const SPOT = -9;
export const PLOUGHED = -7;
export const GLAZED = -6;

/** Deeper than this it is a crater; less is only soot. */
const DUG = 0.3;

const VERT = /* glsl */ `
  #ifdef PRINT
  ${LAND_VERT}
  #endif
  attribute vec4 iAt; // x, z, how far it reaches along and across
  attribute vec4 iHow; // how dark, how hot, seed, turn
  varying vec2 vP; varying vec3 vW; flat varying vec4 vHow; flat varying vec2 vSize;
  void main() {
    vP = position.xz * iAt.zw * 1.25;
    float c = cos(iHow.w), s = sin(iHow.w);
    vW = vec3(iAt.x + c * vP.x - s * vP.y, ${(GROUND_Y + 0.02).toFixed(3)}, iAt.y + s * vP.x + c * vP.y);
    vHow = iHow; vSize = iAt.zw;
    #ifdef PRINT
    gl_Position = nmOnLand(vW.xz);
    #else
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
    #endif
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uTime;
  ${HULL_PARS}
  ${LIGHT_PARS}
  ${HEAT}
  ${SOIL_PARS}
  #ifdef PRINT
  ${LAND_FRAG}
  #endif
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
  #ifndef PRINT
  // The light on a surface that leans that way, and what of it glances off.
  vec3 lights(vec3 N, out vec3 glint) {
    float s = dot(N, uSunDir); vec3 lit = uAmbient * 0.7 + uSunCol * max(s, 0.0); glint = uSunCol * smoothstep(0.18, 0.98, s);
    for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; vec3 v = uFlashPos[i].xyz - vW; float d = max(length(v), 0.35); vec3 k = uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w); d = dot(N, v / d); lit += k * max(d, 0.0); glint += k * smoothstep(0.18, 0.98, d); }
    for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 l; vec3 k = uConeCol[i].rgb * nmConeAtt(vW, i, l); float d = dot(N, l); lit += k * max(d, 0.0); glint += k * smoothstep(0.18, 0.98, d); }
    return lit;
  }
  #endif
  // loose earth: broken lumps of every size, with gaps between them
  float clod(vec2 p) { vec2 i = floor(p), f = fract(p); float top = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(i + g), r = g + o - f; float k = h1(i + g + 23.0), t = k * 6.3; r = vec2(cos(t) * r.x - sin(t) * r.y, (sin(t) * r.x + cos(t) * r.y) * (1.0 + k)); top = max(top, k * (1.0 - max(abs(r.x) + 0.45 * abs(r.y), abs(r.y)) / (0.12 + 0.75 * k))); } return top; }
  float clods(vec2 p) { return max(clod(mat2(0.8, 0.6, -0.6, 0.8) * p * 7.5), 0.7 * clod(mat2(0.28, 0.96, -0.96, 0.28) * p * 15.0 + 3.0)) + 0.18 * vn(p * 11.0); }
  // Where rounds went into the earth. Its lumps belong to the place, not to the mark: many marks are one churned patch.
  void ploughed() {
    vec2 g = vW.xz + uSoilAt.xy; float big = vn(g * 1.1 + 3.0) * 0.5 + vn(g * 2.9 + 7.0) * 0.3 + vn(g * 7.0) * 0.2;
    float far = length(vec2(max(abs(vP.x) - vSize.x * 0.45, 0.0) / vSize.x * 1.5, vP.y / vSize.y)), turned = smoothstep(1.0, 0.15, far + (big - 0.5) * 2.0) * smoothstep(1.25, 0.9, far);
    float h = clods(g * 0.62), lump = smoothstep(0.0, 0.08, h - 0.95 + 0.75 * turned) * smoothstep(0.05, 0.3, turned);
    float way = vP.y / vSize.y + (vn(vec2(vP.x * 3.0, vHow.z * 40.0)) - 0.5) * 0.8, bed = smoothstep(0.42, 0.1, abs(way)) * smoothstep(0.35, 0.8, turned) * smoothstep(0.3, 0.6, vn(g * 3.7 + 21.0));
    float a = max(max(0.6 * turned, 0.9 * lump), 0.85 * bed) * vHow.x; if (a < 0.01) discard;
    vec2 e = vec2(0.03, 0.0), n = -vec2(clods((g + e.xy) * 0.62) - h, clods((g + e.yx) * 0.62) - h) / e.x * 0.12 * lump + (vec2(vn(g * 6.0), vn(g * 6.0 + 17.0)) - 0.5) * 0.7;
    vec3 N = normalize(vec3(n.x, 1.0, n.y)), col = mix(mix(vec3(0.088, 0.05, 0.027), vec3(0.15, 0.09, 0.05), lump * smoothstep(0.2, 0.7, h)), vec3(0.04, 0.023, 0.013), bed * (1.0 - lump));
    #ifdef PRINT
    nmPrint(col, N, 0.0, a);
    #else
    vec3 glint; a *= smoothstep(0.0, 0.2, nmBeside(vW.xz)) * (1.0 - nmGives(vW.xz, 1e6, 0.0)); gl_FragColor = vec4(col * lights(N, glint) * a, a);
    #endif
  }
  void furrow() {
    float sd = vHow.z * 40.0, at = vP.x + sd * 7.0, rough = vn(vP * 5.0 + sd) * 0.6 + vn(vP * 13.0 + sd) * 0.4;
    // it wanders a little, widens and narrows, and runs out at both ends
    float l = vP.y / vSize.y + (vn(vec2(at * 0.7, sd)) - 0.5) * 0.7 + (vn(vec2(at * 2.6, sd + 9.0)) - 0.5) * 0.35;
    float ends = smoothstep(1.12, 0.5, abs(vP.x) / vSize.x + (vn(vP * 2.4 + sd) - 0.5) * 0.5), wide = (0.16 + 0.3 * vn(vec2(at * 1.1, sd + 3.0))) * (0.35 + 0.65 * ends);
    // glass only where the slug came low enough, in pieces
    ends *= smoothstep(0.34, 0.5, vn(vec2(at * 0.55, sd + 21.0)) * 0.6 + vn(vec2(at * 2.1, sd + 27.0)) * 0.25 + rough * 0.2);
    float q = abs(l) / wide, bed = smoothstep(1.2, 0.6, q + (rough - 0.5) * 1.1) * ends;
    // what it threw out lies beside it in lumps, ever fewer of them
    vec2 e = vec2(0.025, 0.0), p = vP + sd + (vec2(vn(vP * 6.0 + sd), vn(vP * 6.0 + sd + 11.0)) - 0.5) * 0.14; float h = clods(p), far = q * 0.34 + (vn(vP * 2.1 + sd + 40.0) - 0.5) * 0.7;
    float thrown = smoothstep(0.0, 0.1, h - 0.12 - 0.6 * smoothstep(0.15, 1.0, far)) * smoothstep(1.3, 0.8, far) * smoothstep(0.0, 0.5, ends);
    float a = max(bed * 0.92, thrown * 0.75) * abs(vHow.x); if (a < 0.01) discard;
    vec2 loose = -vec2(clods(p + e.xy) - h, clods(p + e.yx) - h) / e.x * 0.1;
    vec2 n = vec2(0.0, -sign(l) * 0.75 * smoothstep(0.15, 0.6, q) * smoothstep(1.2, 0.8, q)) + loose * (1.0 - 0.85 * bed) + (vec2(vn(vP * 9.0 + sd), vn(vP * 9.0 + sd + 17.0)) - 0.5) * 0.6;
    float c = cos(vHow.w), s = sin(vHow.w); vec3 N = normalize(vec3(c * n.x - s * n.y, 1.0, s * n.x + c * n.y));
    vec3 earth = mix(vec3(0.05, 0.029, 0.016), vec3(0.135, 0.08, 0.044), smoothstep(0.1, 0.6, h)), col = mix(earth, vec3(0.02, 0.018, 0.02) * (0.6 + 0.9 * rough), bed);
    float shine = 0.035 * bed * smoothstep(0.45, 0.7, vn(vP * 4.0 + sd + 60.0));
    #ifdef PRINT
    nmPrint(col, N, shine, a);
    #else
    vec3 glint, lit = lights(N, glint); a *= smoothstep(0.0, 0.2, nmBeside(vW.xz)) * (1.0 - nmGives(vW.xz, 1e6, 0.0));
    gl_FragColor = vec4((col * lit + shine * glint) * a, a);
    #endif
  }
  void main() {
    if (vHow.y < -5.0 && vHow.y > -8.0) { if (vHow.y > -6.5) furrow(); else ploughed(); return; }
    if (vHow.y < -5.0) {
      vec2 u = vP / vSize; float n = pn(u * 2.6 + vHow.z * 40.0) * 0.6 + pn(u * 6.5 + vHow.z * 11.0) * 0.4, ray = pn(vec2(atan(u.y, u.x) * 5.0, vHow.z * 7.0));
      float a = smoothstep(1.0, 0.15, length(u) + (n - 0.5) * 0.5 + (ray - 0.5) * 0.35) * vHow.x;
      #ifdef PRINT
      if (a < 0.004) discard; nmSoot(vec3(0.004), a); return;
      #else
      a *= 1.0 - nmGives(vW.xz, 1e6, 0.0); if (a < 0.004) discard;
      gl_FragColor = vec4(vec3(0.004) * a, a); return;
      #endif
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
    float burnt = smoothstep(1.02, mix(0.42, 0.6 - 0.45 * vn(out2 * 5.0 + seed + 29.0) * outer, dug), r) * abs(vHow.x);
    if (burnt < 0.01) discard;
    vec2 w = vP + (vec2(vn(vP * 2.3 + seed), vn(vP * 2.3 + 31.0 + seed)) - 0.5) * 0.5;
    float heat = max(vHow.y, 0.0), slab = ${LOOK.slab.toFixed(2)} * clamp(vSize.x / 6.0, 0.3, 1.0);
    vec3 A = slabs(w / slab + seed), B = slabs(w / (slab * 0.42) + seed + 9.0);
    float torn = smoothstep(0.95, 0.35, r);
    float wide = mix(0.012, 0.085, torn * smoothstep(0.25, 0.75, vn(vP * 0.8 + seed + 5.0)));
    // loose earth has no joints: only burnt ground breaks into slabs
    float whole = 1.0 - 0.9 * smoothstep(0.2, 0.6, dug);
    #ifdef PRINT
    float dot1 = length(dFdx(vP)), gap = nmLine(wide * 0.45, wide, A.x, dot1 / slab) * whole, fine = nmLine(0.02, 0.07, B.x, dot1 / (slab * 0.42)) * 0.5 * torn * whole;
    #else
    float gap = (1.0 - smoothstep(wide * 0.45, wide, A.x)) * whole, fine = (1.0 - smoothstep(0.02, 0.07, B.x)) * 0.5 * torn * whole;
    #endif
    // each slab lies askew, and its edge has crumbled
    vec2 lie = ((h2(A.yz + 3.0) - 0.5) * ${LOOK.askew.toFixed(2)} * torn + (h2(B.yz + 8.0) - 0.5) * 0.3 * torn) * whole + (vec2(vn(w * 1.9 + seed + 3.0), vn(w * 1.9 + seed + 51.0)) - 0.5) * 1.5 * (1.0 - whole) + (vec2(vn(vP * 5.0 + seed), vn(vP * 5.0 + 17.0 + seed)) - 0.5) * 0.5;
    // a crater: its wall faces its middle, the thrown rim faces outward
    float rim = smoothstep(0.42, 0.56, r) * (1.0 - smoothstep(0.68, 1.0, r)) * (0.2 + 1.35 * ahead) * (0.5 + lobe);
    lie += out2 * dug * (1.1 * rim - 1.5 * smoothstep(0.06, 0.3, r) * (1.0 - smoothstep(0.36, 0.5, r)));
    vec3 N = normalize(vec3(lie.x, 1.0, lie.y));
    #ifdef PRINT
    vec3 lit = vec3(1.0);
    #else
    vec3 glint, lit = lights(N, glint);
    #endif
    float ash = smoothstep(0.55, 0.8, vn(vP * 1.1 + seed + 60.0)) * smoothstep(0.3, 0.8, r);
    vec3 c = mix(vec3(0.022, 0.019, 0.017), vec3(0.085, 0.078, 0.07), mix(ash, 0.0, dug)) * (1.0 - 0.8 * gap - 0.5 * fine) * lit * 0.9;
    c += dug * rim * (0.35 + 0.65 * vn(vP * 3.1 + seed + 40.0)) * vec3(0.13, 0.093, 0.06) * lit * (1.0 - 0.5 * gap);
    // clods and sand show through the soot, the more the further out
    c += dug * smoothstep(0.52, 0.8, vn(w * 4.3 + seed + 70.0)) * smoothstep(0.15, 0.7, r) * vec3(0.05, 0.036, 0.024) * lit;
    #ifdef PRINT
    if (dug > ${DUG.toFixed(2)} || heat > 0.0) nmPrint(c, N, 0.0, burnt * mix(0.9, 1.0, gap)); else nmSoot(c, burnt * mix(0.9, 1.0, gap));
    #else
    // what still burns below shows in the joints: hottest in the middle, and going out from the rim inward
    float hot = heat * (1.15 - r) * (0.55 + 0.9 * vn(vP * 0.7 + seed + 90.0)) - 0.12 * (1.0 - heat);
    hot *= 0.94 + 0.06 * sin(uTime * 2.3 + n * 20.0);
    float k = clamp(hot, 0.0, 1.0), seen = gap + fine * k + 0.05 * k * vn(vP * 7.0 + seed);
    vec3 g = nmHeat(0.2 + 0.42 * k) * k * k * seen * ${LOOK.glow.toFixed(2)};
    g.g = max(g.g, g.r * 0.47 * smoothstep(0.12, 0.25, g.r)); // redder and as bright as this, the smoke would take it for eyes and let it through (gl/clouds.ts)
    float a = burnt * mix(0.9, 1.0, gap) * smoothstep(0.0, 0.2, nmBeside(vW.xz)) * (1.0 - nmGives(vW.xz, 1e6, heat)); // among themselves the later ones lie on top already
    gl_FragColor = vHow.x < 0.0 ? vec4(g * a, 0.0) : vec4((c + g) * a, a); // its body lies on the land already
    #endif
  }`;

interface Row {
  of: object;
  age: number;
  row: readonly number[];
}

export class Scars {
  count = 0;
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly how = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly ranges = [0, 1].map(() => ({ start: 0, count: 0 }));

  private readonly prints: readonly [THREE.ShaderMaterial, THREE.ShaderMaterial];

  constructor(scene: THREE.Scene, private readonly soil: Soil) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.setAttribute('iAt', this.at);
    g.setAttribute('iHow', this.how);
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'scars',
      uniforms: { ...soil.uniforms, ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uHull', 'uTime') },
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'scars';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
    scene.add(this.mesh);
    const uniforms = { ...soil.uniforms, ...sharedUniforms('uAmbient', 'uSunDir', 'uSunCol', 'uHull', 'uTime') };
    this.prints = [soil.land.material('scarsSoot', VERT, FRAG, uniforms, true), soil.land.material('scarsPrint', VERT, FRAG, uniforms)];
    // With a mark that nobody sees.
    this.fill([[0, 0, 1, 1, 0, 0, 0, 0]]);
    for (const by of this.prints) soil.land.warm(this.mesh, by);
    this.fill([]);
  }

  private list: Row[] = [];
  /** What was drawn last time and does not lie on the land yet. */
  private last: Row[] = [];
  private era = 0;
  /** Those that lie on the land already. */
  private readonly printed = new WeakSet<object>();
  begin(): void {
    this.list.length = 0;
  }
  /**
   * `of` = the mark it belongs to, always the same object: it is printed as a whole; `age` = its seconds: newer ones lie on top.
   * `long`, `wide` = tiles from its middle; `dark` and `hot` 0-1; `hot` below 0 = a crater, so deep; SPOT, PLOUGHED and GLAZED = as said above.
   */
  put(of: object, age: number, x: number, y: number, long: number, wide: number, turn: number, dark: number, hot: number, seed: number): void {
    if (dark >= 0.01) this.list.push({ of, age, row: [x, y, long, wide, dark, hot, seed, turn] });
  }
  end(): void {
    const { printed } = this;
    // Whoever forgets a mark leaves it behind.
    if (this.era !== this.soil.era) this.last = [];
    this.era = this.soil.era;
    const here = new Set(this.list.map(({ of }) => of));
    this.list.push(...this.last.filter(({ of }) => !here.has(of)).map((r) => ({ ...r, age: Math.max(r.age, DONE) })));
    let list = this.list.filter(({ of, row }) => !printed.has(of) || (row[5] as number) > 0.01).sort((a, b) => b.age - a.age);
    // Printed in the order in which they lie: one that still changes keeps back all that lie over it. Under a great heat all go at once.
    const youngest = new Map<object, number>();
    for (const { of, age } of list) youngest.set(of, Math.min(age, youngest.get(of) ?? age));
    const all = this.soil.fell.some((b) => b.core);
    const cold = list.filter(({ of }) => !printed.has(of));
    let n = cold.findIndex(({ of }, i) => !all && (youngest.get(of) as number) < DONE && i >= list.length - ROOM);
    if (n < 0) n = cold.length;
    // A mark goes as a whole.
    const waits = new Set(cold.slice(n).map(({ of }) => of));
    while (n > 0 && waits.has((cold[n - 1] as Row).of)) n--;
    const go = cold.slice(0, n).filter(({ of }) => !waits.has(of));
    if (go.length > 0) {
      this.print(go);
      for (const { of } of go) printed.add(of);
      list = list.filter(({ of, row }) => !printed.has(of) || (row[5] as number) > 0.01);
    }
    this.last = list.filter(({ of }) => !printed.has(of));
    this.fill(list.map(({ of, row }) => (printed.has(of) ? [...row.slice(0, 4), -(row[4] as number), ...row.slice(5)] : row)));
    this.mesh.visible = this.count > 0;
  }
  private fill(rows: readonly (readonly number[])[]): void {
    this.count = Math.min(ROOM, rows.length);
    rows.slice(0, ROOM).forEach((row, i) => {
      this.at.set(row.slice(0, 4), i * 4);
      this.how.set(row.slice(4), i * 4);
    });
    this.mesh.geometry.instanceCount = this.count;
    if (this.count > 0) [this.at, this.how].forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, this.count * 4));
  }
  /** Soot and craters take turns, so that each lies where it lay. */
  private print(rows: readonly Row[]): void {
    const soot = ({ row }: Row): boolean => (row[5] as number) <= 0 && ((row[5] as number) > -DUG || row[5] === SPOT);
    const { mesh } = this;
    const { material } = mesh;
    for (let i = 0; i < rows.length; ) {
      const kind = soot(rows[i] as Row);
      let k = i;
      while (k < rows.length && k - i < ROOM && soot(rows[k] as Row) === kind) k++;
      const some = rows.slice(i, k).map((r) => r.row);
      this.fill(some);
      const xs = some.map((r) => r[0] as number);
      const ys = some.map((r) => r[1] as number);
      const reach = 1.8 * Math.max(...some.map((r) => Math.max(r[2] as number, r[3] as number)));
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      mesh.material = this.prints[kind ? 0 : 1];
      this.soil.land.print(mesh, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, reach: Math.max(x1 - x0, y1 - y0) / 2 + reach });
      // What struck nothing in the soil says itself when it was made.
      const lines = some.filter((r) => r[5] === GLAZED).map((r) => {
        const [x, y, long, wide, turn] = [r[0], r[1], r[2], r[3], r[7]] as [number, number, number, number, number];
        const [c, n] = [Math.cos(turn) * long, Math.sin(turn) * long];
        return { x: x - c, y: y - n, to: { x: x + c, y: y + n }, wide };
      });
      if (lines.length > 0) this.soil.land.made(lines);
      i = k;
    }
    mesh.material = material;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    for (const m of this.prints) m.dispose();
  }
}
