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
 *   - all smoke gives way where too much of it lies on one place, and where a shaft of light from above cuts through it.
 * The game invites no weapon on trial and carries none of this.
 */

/** [Claude, for testing] Thickness = -ln(1 - opacity): up to the first number smoke is as thick as it is made, and it never gets past the second. */
export const VEIL = { thick: [3, 4.4] as const, part: { high: 4, low: 4, light: 8 } as const };

const U = {
  /** 1 while the map is drawn. */
  uVeil: { value: 0 },
  /** Thickness times height, thickness, thickness of what is drawn with the world and not over the picture. */
  tVeil: { value: null as THREE.Texture | null },
  uVeilOn: { value: 0 },
  /** A shaft of light from above: x, z, radius, strength 0-1. */
  uShaft: { value: new THREE.Vector4() },
};

/** A shaft of light stands here in this picture, whoever makes it: smoke within it burns away. The strongest one counts. */
export function shaft(x: number, z: number, radius: number, k: number): void {
  if (k > U.uShaft.value.w) U.uShaft.value.set(x, z, radius, k);
}
/** Before the lights of a new picture. */
export function noShaft(): void {
  U.uShaft.value.w = 0;
}

const ABOVE = /* glsl */ `
  uniform sampler2D tVeil; uniform float uVeilOn;
  /** What is left of the light that comes up from height y through the smoke m above it. */
  float nmThrough(vec3 m, float y) { float t = m.y; return t < 0.02 ? 1.0 : exp(-min(t, 6.0) * smoothstep(-0.7, 0.9, m.x / t - y)); }`;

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
}

const joined: { mesh: THREE.Mesh; twin: THREE.Mesh; low: boolean }[] = [];
const scene = new THREE.Scene();
scene.matrixWorldAutoUpdate = false;

/** This mesh smokes: its shader (premultiplied colour and opacity) writes into the map and gives way to it. */
export function smokes(mesh: THREE.Mesh, { at, y, low = false, late = false, own = false }: Smoke): void {
  if (!style.lines) return;
  const m = mesh.material as THREE.ShaderMaterial;
  Object.assign(m.uniforms, U);
  m.vertexShader = last(insert(m.vertexShader, 'void main() {', `varying vec3 vVeilAt; ${y ? 'varying float vVeilY;' : ''}`), `vVeilAt = gl_Position.xyw; ${y ? `vVeilY = ${y};` : ''}`);
  m.fragmentShader = last(insert(m.fragmentShader, 'void main() {', `${ABOVE}
  uniform float uVeil; uniform vec4 uShaft; varying vec3 vVeilAt; ${y ? 'varying float vVeilY;' : ''}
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
    if (uVeilOn > 0.5 && a > 0.004) {
      vec3 m = texture2D(tVeil, vVeilAt.xy / vVeilAt.z * 0.5 + 0.5).rgb;
      // too much smoke on one place: the clouds give up their share
      float all = ${low ? 'm.z' : 'm.y - m.z'};
      if (all > ${VEIL.thick[0].toFixed(2)}) {
        float room = ${(VEIL.thick[1] - VEIL.thick[0]).toFixed(2)}, most = ${VEIL.thick[0].toFixed(2)} + room * (1.0 - exp(-(all - ${VEIL.thick[0].toFixed(2)}) / room));
        // what lies on top keeps its shape: the clouds beneath it give way
        float less = 1.0 - exp(-t * mix(most / all, 1.0, smoothstep(-0.4, 0.9, at.y - m.x / m.y))); q *= less / a; a = less;
      }
      ${late ? 'm.xy = max(m.xy - t * vec2(at.y, 1.0), 0.0); q *= nmThrough(m, at.y);' : ''}
    }
    q.rgb += vec3(1.0, 0.98, 0.95) * rim * q.a * 0.8;
    gl_FragColor = q;
  }`), `nmVeil(${at});`);
  if (y) m.fragmentShader = m.fragmentShader.replace(`nmVeil(${at});`, `nmVeil(${at.replaceAll('nmY', 'vVeilY')});`);
  const twin = new THREE.Mesh(mesh.geometry, m);
  twin.frustumCulled = false;
  twin.matrixAutoUpdate = false;
  scene.add(twin);
  joined.push({ mesh, twin, low });
}

/** What shines and is drawn over the clouds: smoke above it hides it. `y` = its height, `light` = the varying that holds its light (GLSL of the vertices). */
export function underSmoke(m: THREE.ShaderMaterial, y: string, light: string): void {
  if (!style.lines) return;
  Object.assign(m.uniforms, U);
  // Its own smoke is drawn with the world and is not counted.
  m.vertexShader = last(insert(m.vertexShader, 'void main() {', ABOVE), `if (uVeilOn > 0.5) { vec3 nmM = textureLod(tVeil, gl_Position.xy / gl_Position.w * 0.5 + 0.5, 0.0).rgb; float nmT = max(nmM.y - nmM.z, 0.0); ${light} *= nmThrough(vec3(nmM.x / max(nmM.y, 1e-3) * nmT, nmT, 0.0), ${y}); }`);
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
