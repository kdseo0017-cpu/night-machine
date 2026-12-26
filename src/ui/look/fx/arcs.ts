/**
 * Small discharges: a bent thread of light from one place to another, that jumps with every new seed. One flat piece for each, its
 * jags are worked out in the shader; all of them are one draw call. They lie in the world: a body that stands before one hides it.
 * By day a thread is seen by the thin shade beside it.
 */
import * as THREE from 'three';
import { sharedUniforms } from '../gl/lit';
import { Sprites } from '../gl/sprites';
import { OVER } from './ribbon';

const VERT = /* glsl */ `
  attribute vec4 iA; // one end, how far it strays from the straight way (tiles)
  attribute vec4 iB; // the other end, strength
  attribute vec4 iC; // seed, thickness (tiles), how high it is lifted in its middle, 0 violet .. 1 white
  uniform vec3 uCamFwd; uniform vec3 uCamRight; uniform float uPx;
  varying vec2 vP; varying float vLen; varying vec4 vC; varying float vK; varying float vStray; varying float vThin;
  void main() {
    vec3 ab = iB.xyz - iA.xyz; vLen = max(length(ab), 1e-3);
    vec3 ax = ab / vLen, side = cross(ax, uCamFwd); side = length(side) < 1e-3 ? uCamRight : normalize(side);
    vThin = max(iC.y, 0.75 / uPx);
    float half1 = iA.w * 1.25 + vThin * 9.0, s = mix(-vThin * 4.0, vLen + vThin * 4.0, position.x + 0.5);
    vP = vec2(s, position.y * 2.0 * half1); vC = iC; vK = iB.w; vStray = iA.w;
    float u = clamp(s / vLen, 0.0, 1.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + ax * s + side * vP.y + vec3(0.0, iC.z * 4.0 * u * (1.0 - u), 0.0), 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform float uDay;
  varying vec2 vP; varying float vLen; varying vec4 vC; varying float vK; varying float vStray; varying float vThin;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  // straight from corner to corner: a discharge has kinks, no curves
  float kink(float x) { float i = floor(x); return mix(h1(i), h1(i + 1.0), x - i) - 0.5; }
  float way(float s, float q) {
    float u = clamp(s / vLen, 0.0, 1.0), env = min(1.0, 5.0 * u * (1.0 - u));
    return vStray * env * 1.5 * (kink(s * 2.1 + q) + 0.55 * kink(s * 5.3 + q * 2.0) + 0.3 * kink(s * 13.0 + q * 3.0));
  }
  float thread(float s, float y, float q) {
    float a = way(s, q), t = (way(s + 0.012, q) - a) / 0.012;
    return abs(y - a) / sqrt(1.0 + t * t);
  }
  void main() {
    float q = floor(vC.x * 97.0), s = vP.x, y = vP.y, on = smoothstep(-vThin, vThin, s) * smoothstep(vLen + vThin, vLen - vThin, s);
    // as it dies it breaks into pieces
    float left = clamp(vK, 0.0, 1.0), bead = kink(s * 2.6 + q * 0.7) + 0.5, there = smoothstep(1.0 - left - 0.12, 1.0 - left + 0.1, bead + 0.12) * on;
    float d = thread(s, y, q), core = smoothstep(vThin * 1.25, vThin * 0.35, d) * (0.55 + 0.75 * h1(floor(s * 6.0) + q));
    float halo = exp(-d / (vThin * 2.2)) * 0.2 + exp(-d / (vThin * 6.0)) * 0.045;
    // a twig, thinner and soon at its end
    float from = vLen * (0.2 + 0.45 * h1(q + 3.0)), e = abs(y - way(from, q) - (h1(q + 5.0) > 0.5 ? 0.75 : -0.75) * (s - from) - 0.12 * (kink(s * 7.0 + q) - kink(from * 7.0 + q))) * 0.8;
    float twig = step(from, s) * smoothstep(from + 0.42, from + 0.1, s) * smoothstep(0.35, 0.5, vLen);
    core += smoothstep(vThin, vThin * 0.3, e) * twig * 0.55; halo += exp(-e / (vThin * 2.6)) * 0.14 * twig;
    float rim = smoothstep(vStray * 1.25 + vThin * 9.0, vStray * 1.25 + vThin * 4.0, abs(y));
    vec3 violet = vec3(0.4, 0.25, 1.0), white = vec3(0.86, 0.85, 1.12);
    vec3 c = (mix(violet * 1.25, white * 2.4, vC.w) * core + violet * halo * 1.35) * there * rim * (0.35 + 0.65 * left);
    float dark = uDay * clamp(core + halo * 2.2, 0.0, 0.8) * there * rim * left;
    if (c.b + dark < 0.004) discard;
    gl_FragColor = vec4(c * (1.0 + 0.8 * uDay), dark);
  }`;

const ROOM = 420;
export class Arcs {
  private readonly pool: Sprites;
  private readonly day = { value: 0 };

  constructor(scene: THREE.Scene) {
    this.pool = new Sprites(scene, 'arcs', new THREE.ShaderMaterial({ name: 'arcs', uniforms: { ...sharedUniforms('uCamFwd', 'uCamRight', 'uPx'), uDay: this.day }, vertexShader: VERT, fragmentShader: FRAG, ...OVER }), ROOM, 11);
  }
  begin(sun: number): void {
    this.day.value = sun;
    this.pool.begin();
  }
  put(ax: number, ay: number, az: number, bx: number, by: number, bz: number, stray: number, k: number, seed: number, thick: number, lift: number, white: number): void {
    if (k > 0.03) this.pool.put(ax, ay, az, stray, bx, by, bz, k, seed, thick, lift, white);
  }
  get mesh(): THREE.Object3D {
    return this.pool.mesh;
  }
  end(): void {
    this.pool.end();
  }
  dispose(): void {
    this.pool.dispose();
  }
}
