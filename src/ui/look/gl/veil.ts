import * as THREE from 'three';
import { CLOUD_FRAME } from './post';
import { style } from './lit';

/**
 * One map of all the smoke there is, for weapons that fire together (tools/range/TOGETHER.md).
 *
 * Before the picture is drawn, all that smokes is drawn once into a small map: how thick the smoke is at each place of the
 * picture, and how high its middle lies. The same shaders do it, with thickness instead of colour. Whoever is drawn into
 * the picture then asks the map:
 *   - what shines asks how much smoke lies above it (`underSmoke`),
 *   - what smokes and is drawn late asks the same (`late`),
 *   - all smoke of one weapon is lit by the great lights of the others (`greats`),
 *   - all smoke gives way where too much of it lies on one place, and where a shaft of light from above cuts through it.
 * The game invites no weapon on trial and carries none of this.
 */

/**
 * How many great lights there are, and how strong they are on the sides of clouds, and on thin smoke; `falls` = tiles after which
 * smoke in between has halved them once more. [Claude, for testing]
 */
export const GREAT = { most: 4, light: 2, sides: 6, thin: 0.12, least: 8, near: 5, high: 10, falls: 6 } as const;
/** White-hot things under so much smoke: share of their light it takes, how much of the blue is gone first, and from where to where the core hides them wholly. */
const HOT = { dims: 0.3, warms: 0.3, core: [2.2, 4], glows: 1.3 } as const;
/** Thickness = -ln(1 - opacity): up to the first number smoke is as thick as it is made, and it never gets past the second. [Claude, for testing] */
export const VEIL = { thick: [3, 4.4] as const, part: { high: 4, low: 4, light: 8 } as const };

const U = {
  /** 1 while the map is drawn. */
  uVeil: { value: 0 },
  /** Thickness times height, thickness, thickness of what is drawn with the world and not over the picture. */
  tVeil: { value: null as THREE.Texture | null },
  uVeilOn: { value: 0 },
  /** A shaft of light from above: x, z, radius, strength 0-1. */
  uShaft: { value: new THREE.Vector4() },
  /** The strongest lights of the moment: one end and whose it is, the other end (a point has two equal ones), colour. */
  uGreatN: { value: 0 },
  uGreatA: { value: Array.from({ length: GREAT.most }, () => new THREE.Vector4()) },
  uGreatB: { value: Array.from({ length: GREAT.most }, () => new THREE.Vector3()) },
  uGreatCol: { value: Array.from({ length: GREAT.most }, () => new THREE.Vector3()) },
};

/** A shaft of light stands here in this picture, whoever makes it: smoke within it burns away. The strongest one counts. */
export function shaft(x: number, z: number, radius: number, k: number): void {
  if (k > U.uShaft.value.w) U.uShaft.value.set(x, z, radius, k);
}
/** Before the lights of a new picture. */
export function noShaft(): void {
  U.uShaft.value.w = 0;
}

/** A light that is asked for: point or line. Those of one weapon close together count as one. */
interface Great {
  a: THREE.Vector3;
  b: THREE.Vector3;
  col: THREE.Vector3;
  k: number;
  owner: number;
}
const found: Great[] = Array.from({ length: 24 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), col: new THREE.Vector3(), k: 0, owner: 0 }));
let foundN = 0;
export const greats = {
  begin(): void {
    foundN = 0;
  },
  add(owner: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, g: number, b: number): void {
    const k = Math.max(r, g, b);
    if (owner < 1 || k < 1 || ay > GREAT.high) return;
    const line = ax !== bx || az !== bz;
    if (!line) {
      for (let i = 0; i < foundN; i++) {
        const f = found[i] as Great;
        if (f.owner !== owner || !f.a.equals(f.b) || Math.hypot(f.a.x - ax, f.a.z - az) > GREAT.near) continue;
        const u = k / (f.k + k);
        f.a.set(f.a.x + (ax - f.a.x) * u, f.a.y + (ay - f.a.y) * u, f.a.z + (az - f.a.z) * u);
        f.b.copy(f.a);
        f.col.x += r;
        f.col.y += g;
        f.col.z += b;
        f.k += k;
        return;
      }
    }
    if (foundN >= found.length) return;
    const f = found[foundN++] as Great;
    f.a.set(ax, ay, az);
    f.b.set(bx, by, bz);
    f.col.set(r, g, b);
    f.k = k;
    f.owner = owner;
  },
  /** The strongest few win a place; the weakest of them fades in, so that none appears at once. */
  end(most: number): void {
    let n = 0;
    for (; n < most; n++) {
      let best: Great | null = null;
      for (let i = 0; i < foundN; i++) if ((found[i] as Great).k > (best?.k ?? GREAT.least)) best = found[i] as Great;
      if (!best) break;
      (U.uGreatA.value[n] as THREE.Vector4).set(best.a.x, best.a.y, best.a.z, best.owner);
      (U.uGreatB.value[n] as THREE.Vector3).copy(best.b);
      (U.uGreatCol.value[n] as THREE.Vector3).copy(best.col).multiplyScalar(1 - GREAT.least / best.k);
      best.k = 0;
    }
    U.uGreatN.value = n;
  },
};

const ABOVE = /* glsl */ `
  uniform sampler2D tVeil; uniform float uVeilOn;
  /** What is left of the light that comes up from height y through the smoke m above it. */
  float nmThrough(vec3 m, float y) { float t = m.y; return t < 0.02 ? 1.0 : exp(-min(t, 6.0) * smoothstep(-0.7, 0.9, m.x / t - y)); }`;

/** The great lights of the others; its own weapon has lit it as its maker wanted. Clouds know what each of their sides sees (`nmAdd`), thin smoke is lit evenly. */
const GREATS = (add?: string): string => /* glsl */ `
  ${add ? 'void' : 'vec3'} nmGreats(vec3 p) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${GREAT.most}; i++) {
      if (i >= uGreatN) break; if (abs(uGreatA[i].w - uOwner) < 0.5) continue;
      vec3 ab = uGreatB[i] - uGreatA[i].xyz, v = uGreatA[i].xyz + ab * clamp(dot(p - uGreatA[i].xyz, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0) - p;
      float d2 = dot(v, v); vec3 col = uGreatCol[i] / ((3.0 + d2) * (1.0 + d2 / ${(GREAT.falls ** 2).toFixed(1)}));
      ${add ? `col *= ${GREAT.sides.toFixed(2)}; ${add}(v / sqrt(d2 + 0.05), col / (1.0 + 0.04 * max(col.r, max(col.g, col.b))));` : 'sum += col;'}
    }
    ${add ? '' : `sum *= ${GREAT.thin.toFixed(2)}; return sum / (1.0 + 1.5 * max(sum.r, max(sum.g, sum.b)));`}
  }`;

const insert = (text: string, at: string, what: string): string => text.replace(at, `${what}\n${at}`);
/** Adds lines at the end of the last function, which is main(). */
function last(text: string, lines: string): string {
  const i = text.lastIndexOf('}');
  return `${text.slice(0, i)}${lines}\n  }`;
}

interface Smoke {
  /** GLSL, known at the end of main() of the fragments: where this bit of smoke is (vec3, tiles). */
  at: string;
  /** GLSL of the vertices, when the fragments do not know their height: they get it as `vVeilY`. */
  y?: string;
  /** Drawn with the world, not over the picture. */
  low?: boolean;
  /** Drawn after clouds that may lie above it: those hide it all the same. */
  late?: boolean;
  /** A shaft of light does not harm it: it is the shaft's own. */
  own?: boolean;
  /** The two functions of a cloud (GLSL) that gather all light at a place, and add one light to its sides: the great lights are gathered with them. */
  sided?: readonly [gather: string, add: string];
  /** It reads the map and does not write into it: the sparks of its own weapon would lie under it. */
  quiet?: boolean;
  /** All lights reach it already (the puffs): it has no owner. */
  lit?: boolean;
}

const joined: { mesh: THREE.Mesh; twin: THREE.Mesh; low: boolean; owner: { value: number } }[] = [];
const scene = new THREE.Scene();
scene.matrixWorldAutoUpdate = false;

/** This mesh smokes: its shader (premultiplied colour and opacity) writes into the map and gives way to it. */
export function smokes(mesh: THREE.Mesh, { at, y, low = false, late = false, own = false, lit = false, quiet = false, sided }: Smoke): void {
  if (!style.lines) return;
  const m = mesh.material as THREE.ShaderMaterial;
  const owner = { value: 0 };
  Object.assign(m.uniforms, U, { uOwner: owner });
  m.vertexShader = last(insert(m.vertexShader, 'void main() {', `varying vec3 vVeilAt; ${y ? 'varying float vVeilY;' : ''}`), `vVeilAt = gl_Position.xyw; ${y ? `vVeilY = ${y};` : ''}`);
  m.fragmentShader = last(insert(m.fragmentShader, 'void main() {', `${ABOVE}
  uniform float uVeil; uniform vec4 uShaft; uniform float uOwner; uniform int uGreatN; uniform vec4 uGreatA[${GREAT.most}]; uniform vec3 uGreatB[${GREAT.most}]; uniform vec3 uGreatCol[${GREAT.most}]; varying vec3 vVeilAt; ${y ? 'varying float vVeilY;' : ''}
  ${lit ? '' : GREATS(sided?.[1])}
  void nmVeil(vec3 at) {
    vec4 q = gl_FragColor; float a = clamp(q.a, 0.0, 0.995), rim = 0.0;
    ${own ? '' : `if (uShaft.w > 0.0) {
      // The smoke burns away where the shaft goes through; what is left stands around it as a bright, ragged edge.
      vec2 to = at.xz - uShaft.xy; float d = length(to), r = d / uShaft.z, w = atan(to.y, to.x);
      r += 0.13 * sin(w * 3.0 + at.y * 1.7) + 0.08 * sin(w * 7.0 - at.y * 2.9) + 0.05 * sin(w * 13.0 + at.y * 5.0);
      float cut = uShaft.w * smoothstep(1.25, 0.7, r); rim = uShaft.w * smoothstep(0.75, 1.1, r) * exp(-2.6 * max(r - 1.1, 0.0) * uShaft.z);
      q *= 1.0 - cut; a *= 1.0 - cut;
    }`}
    float t = -log(1.0 - a);
    if (uVeil > 0.5) { gl_FragColor = vec4(t * at.y, t, ${low ? 't' : '0.0'}, 0.0); return; }
    ${lit || sided ? '' : 'q.rgb += nmGreats(at) * a;'}
    if (uVeilOn > 0.5 && a > 0.004) {
      vec3 m = texture2D(tVeil, vVeilAt.xy / vVeilAt.z * 0.5 + 0.5).rgb;
      // too much smoke on one place: the clouds give up their share
      float all = ${low ? 'm.z' : 'm.y - m.z'};
      if (all > ${VEIL.thick[0].toFixed(2)}) {
        float room = ${(VEIL.thick[1] - VEIL.thick[0]).toFixed(2)}, most = ${VEIL.thick[0].toFixed(2)} + room * (1.0 - exp(-(all - ${VEIL.thick[0].toFixed(2)}) / room));
        // what lies on top keeps its shape: the clouds beneath it give way
        float less = 1.0 - exp(-t * mix(most / all, 1.0, smoothstep(-0.4, 0.9, at.y - m.x / m.y))); q *= less / a; a = less;
      }
      ${late ? `${quiet ? '' : 'm.xy = max(m.xy - t * vec2(at.y, 1.0), 0.0);'} q *= nmThrough(m, at.y);` : ''}
    }
    q.rgb += vec3(1.0, 0.82, 0.68) * rim * q.a * 0.32;
    gl_FragColor = q;
  }`), `nmVeil(${at});`);
  if (y) m.fragmentShader = m.fragmentShader.replace(`nmVeil(${at});`, `nmVeil(${at.replaceAll('nmY', 'vVeilY')});`);
  if (sided) {
    const main = m.fragmentShader.lastIndexOf('void main() {'), head = m.fragmentShader.slice(0, main), body = m.fragmentShader.slice(main);
    if (!body.includes(`${sided[0]}(`)) throw new Error(`veil: no ${sided[0]}() in ${m.name}`);
    m.fragmentShader = head + body.replaceAll(new RegExp(`\\b${sided[0]}\\((\\w+)\\);`, 'g'), `${sided[0]}($1); nmGreats($1);`);
  }
  const twin = new THREE.Mesh(mesh.geometry, m);
  twin.frustumCulled = false;
  twin.matrixAutoUpdate = false;
  if (!quiet) scene.add(twin);
  joined.push({ mesh, twin, low, owner });
}

/**
 * What is white-hot and is drawn over the clouds: smoke above it dims and reddens it, and only a thick core hides it. In smoke
 * it is a little wider, for the smoke round it glows. `y` = its height, `light` = the varying that holds its light, `middle` = its
 * middle (all GLSL of the vertices).
 */
export function underSmoke(m: THREE.ShaderMaterial, y: string, light: string, middle: string): void {
  if (!style.lines) return;
  Object.assign(m.uniforms, U);
  // Its own smoke is drawn with the world and is not counted.
  m.vertexShader = last(insert(m.vertexShader, 'void main() {', 'uniform sampler2D tVeil; uniform float uVeilOn;'), `if (uVeilOn > 0.5) {
      vec4 nmC = projectionMatrix * viewMatrix * vec4(${middle}, 1.0); vec3 nmM = textureLod(tVeil, nmC.xy / nmC.w * 0.5 + 0.5, 0.0).rgb;
      float nmT = max(nmM.y - nmM.z, 0.0) * smoothstep(-0.7, 0.9, nmM.x / max(nmM.y, 1e-3) - ${y}), nmG = ${HOT.glows.toFixed(1)} * (1.0 - exp(-nmT));
      ${light} *= exp(-nmT * (${HOT.dims.toFixed(2)} + ${HOT.warms.toFixed(2)} * vec3(0.0, 0.5, 1.0))) * (1.0 - smoothstep(${HOT.core[0].toFixed(1)}, ${HOT.core[1].toFixed(1)}, nmT)) / (1.0 + 0.5 * nmG);
      gl_Position.xy += (gl_Position.xy - nmC.xy) * nmG;
    }`);
}

/** What lies on the ground but is drawn over the picture (premultiplied): smoke that was drawn with the world stands above it and is seen. */
export function lies(m: THREE.ShaderMaterial): void {
  if (!style.lines) return;
  Object.assign(m.uniforms, U);
  m.vertexShader = last(insert(m.vertexShader, 'void main() {', 'varying vec3 vVeilAt;'), 'vVeilAt = gl_Position.xyw;');
  m.fragmentShader = last(insert(m.fragmentShader, 'void main() {', 'uniform sampler2D tVeil; uniform float uVeilOn; varying vec3 vVeilAt;'), 'if (uVeilOn > 0.5) gl_FragColor *= exp(-min(texture2D(tVeil, vVeilAt.xy / vVeilAt.z * 0.5 + 0.5).z, 4.0));');
}

export class Veil {
  private map: THREE.WebGLRenderTarget | null = null;
  private readonly clears = new THREE.Color();

  constructor(private readonly quality: 'high' | 'low' | 'light') {}

  /** Before the picture. Does nothing while nothing smokes. */
  draw(renderer: THREE.WebGLRenderer, camera: THREE.Camera, w: number, h: number): void {
    let some = false;
    for (let i = joined.length - 1; i >= 0; i--) {
      const j = joined[i] as (typeof joined)[number];
      if (!j.mesh.parent) {
        scene.remove(j.twin);
        joined.splice(i, 1);
        continue;
      }
      // Whose it is stands on the scene of its weapon (fx.ts, invite).
      if (j.owner.value === 0) for (let o: THREE.Object3D | null = j.mesh; o && j.owner.value === 0; o = o.parent) j.owner.value = (o.userData.owner as number | undefined) ?? 0;
      j.twin.visible = j.mesh.visible;
      j.twin.renderOrder = j.mesh.renderOrder;
      j.twin.matrixWorld.copy(j.mesh.matrixWorld);
      some ||= j.mesh.visible;
    }
    U.uVeilOn.value = Number(some);
    if (!some || !CLOUD_FRAME.uDepth.value) {
      U.uVeilOn.value = 0;
      return;
    }
    const k = VEIL.part[this.quality], W = Math.ceil(w / k), H = Math.ceil(h / k);
    if (!this.map) this.map = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    else if (this.map.width !== W || this.map.height !== H) this.map.setSize(W, H);
    const { x, y } = CLOUD_FRAME.uScreen.value;
    U.uVeil.value = 1;
    U.uVeilOn.value = 0;
    U.tVeil.value = null;
    CLOUD_FRAME.uScreen.value.set(W, H);
    renderer.setRenderTarget(this.map);
    renderer.getClearColor(this.clears);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.setClearColor(this.clears, alpha);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = autoClear;
    CLOUD_FRAME.uScreen.value.set(x, y);
    U.uVeil.value = 0;
    U.uVeilOn.value = 1;
    U.tVeil.value = this.map.texture;
  }
  dispose(): void {
    this.map?.dispose();
  }
}
