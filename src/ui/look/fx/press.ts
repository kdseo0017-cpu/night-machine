/**
 * Bent air, as the pulse emitter makes it. Like gl/bend.ts it only reads the finished picture from another spot, and has no light of its
 * own but the faint pale violet of air under high voltage. Five kinds: the tremble inside the beam, the way of the pulse along it, the
 * drawing in at its end, the one great swell, and the shimmer that hangs over the place as long as they stand stunned. None has a line or
 * a ring: every edge is torn by noise. All of them are one draw call.
 */
import * as THREE from 'three';
import { HULL_PARS, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { Sprites } from '../gl/sprites';

/** Seconds the pulse is on its way, half its width where it begins, how it widens, seconds in which it draws in before it swells. [Claude, for testing] */
export const PRESS = { flight: 0.15, mouth: 0.4, spread: 0.62, draw: 0.1 };
const KIND = { tremble: 0, way: 0.25, draw: 1, swell: 2, shimmer: 3 };
/** How far the front of the swell runs that way, as a share of its reach: no two sides alike. The dust and the needles ask the same. */
export const edgeAt = (angle: number, seed: number): number => 0.9 + 0.07 * Math.sin(angle * 2 + seed) + 0.055 * Math.sin(angle * 3 - seed * 1.7) + 0.05 * Math.sin(angle * 7 + seed * 2.3) + 0.035 * Math.sin(angle * 13 - seed * 3.1);
/** Tiles by which it moves what lies behind it; how much it brightens and darkens it. */
const SHIFT = { way: 0.27, swell: 0.4, draw: 0.13, shimmer: 0.055, shade: 0.5 };

/** How far the ring has come of its way, by the share of its time. */
export const ringAt = (u: number): number => 1 - (1 - Math.max(0, Math.min(1, u))) ** 2.3;
/** The share of its time at which it has come so far. */
export const ringWhen = (far: number): number => 1 - (1 - Math.max(0, Math.min(1, far))) ** (1 / 2.3);

const VERT = /* glsl */ `
  attribute vec4 iA; // where it begins: x, height, z; which way
  attribute vec4 iB; // length, height at its end, half its width there, kind (KIND)
  attribute vec4 iC; // age or how far it has come, seed, strength, how much the air glows
  varying vec2 vP; varying vec2 vS; varying vec2 vW; varying vec4 vB; varying vec4 vC; varying vec2 vAt;
  vec4 seen(vec3 p) { return projectionMatrix * viewMatrix * vec4(p, 1.0); }
  void main() {
    float ring = iB.w, wide = iB.z * 1.35 + 0.4;
    vP = ring > 0.5 ? position.xy * 2.0 * (iB.x + 1.2) : vec2(mix(-0.4, iB.x + 0.9, position.x + 0.5), position.y * 2.0 * wide);
    vec2 d = vec2(cos(iA.w), sin(iA.w));
    vec3 at = vec3(iA.x + d.x * vP.x - d.y * vP.y, mix(iA.y, iB.y, ring > 0.5 ? 0.0 : clamp(vP.x / iB.x, 0.0, 1.0)), iA.z + d.y * vP.x + d.x * vP.y);
    gl_Position = seen(at);
    vS = (seen(at + vec3(d.x, 0.0, d.y)) - gl_Position).xy * 0.5;
    vW = (seen(at + vec3(-d.y, 0.0, d.x)) - gl_Position).xy * 0.5;
    gl_Position.z = 0.0;
    vB = iB; vC = iC; vAt = at.xz;
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D tUnder; uniform vec2 uScreen;
  ${HULL_PARS}
  varying vec2 vP; varying vec2 vS; varying vec2 vW; varying vec4 vB; varying vec4 vC; varying vec2 vAt;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
  // two slow noises, read as a slope: what glass of uneven thickness does
  vec2 slope(vec2 p) { return vec2(nz(p) - 0.5, nz(p + vec2(37.2, 17.7)) - 0.5) * 2.0; }
  void main() {
    float dense = 0.0, seed = vC.y, kind = vB.w, glow = 0.0, shade = 0.0; vec2 push = vec2(0.0);
    float out1 = smoothstep(0.1, 0.6, nmBeside(vAt));
    if (kind < 0.5) {
      float len = vB.x, f = clamp(vP.x / len, 0.0, 1.0), r = mix(${PRESS.mouth.toFixed(2)}, vB.z, f), c = abs(vP.y) / r;
      float body = smoothstep(1.0, 0.45, c + 0.35 * (nz(vP * vec2(1.6, 2.6) + seed) - 0.5)) * smoothstep(-0.2, 0.35, vP.x);
      if (kind < 0.1) {
        // fine and fast, everywhere in the beam
        push = slope(vP * vec2(5.0, 9.0) - vec2(vC.x * 24.0, seed)) * 0.075;
        dense = body * smoothstep(len + 0.5, len - 0.1, vP.x);
      } else {
        // a stretch of thick uneven glass that shoots along the beam
        float head = (len + 1.2) * pow(vC.x, 0.85), tear = 0.9 * (nz(vec2(vP.y * 2.3, seed + 3.0)) - 0.5);
        dense = body * smoothstep(head + tear, head + tear - 0.55, vP.x) * smoothstep(head - 3.4, head - 1.5, vP.x);
        vec2 g = slope(vec2(vP.x * 1.1 - vC.x * 5.0, vP.y * 2.1 + seed));
        push = vec2(g.x * 0.9 - 0.25, g.y * 0.75 + sign(vP.y) * 0.18 * c) * ${SHIFT.way.toFixed(2)};
        shade = g.x;
      }
      glow = dense * 0.5;
      dense *= max(out1, smoothstep(1.3, 0.7, length(vP)));
    } else {
      float r = length(vP), a = atan(vP.y, vP.x); vec2 d = vP / max(r, 1e-3);
      float edge = 0.9 + 0.07 * sin(a * 2.0 + seed) + 0.055 * sin(a * 3.0 - seed * 1.7) + 0.05 * sin(a * 7.0 + seed * 2.3) + 0.035 * sin(a * 13.0 - seed * 3.1);
      if (kind < 1.5) {
        // drawing in: everything leans towards the middle
        float x = r / vB.x;
        dense = smoothstep(1.0, 0.35, x + 0.4 * (nz(vP * 1.4 + seed) - 0.5)) * smoothstep(0.0, 0.2, x);
        push = -d * dense * ${SHIFT.draw.toFixed(2)};
        shade = -0.55 * dense;
      } else if (kind < 2.5) {
        // the swell: a broad hill of dense air, steep in front, long behind, thick here and thin there
        float far = vB.x * vC.x * mix(1.0, edge, smoothstep(0.4, 0.8, vC.x)) - 0.16 * vC.x * (nz(d * 6.0 + seed) - 0.5), thick = 0.5 + 0.55 * vC.x, x = (r - far) / thick;
        float hill = x > 0.0 ? exp(-x * x * 3.0) : exp(-x * x * 0.55), torn = 0.3 + 0.95 * smoothstep(0.25, 0.75, nz(d * 2.1 + seed * 3.0) * 0.7 + 0.3 * nz(vP * 1.9 + seed));
        dense = hill * torn;
        vec2 g = slope(vP * 1.6 + seed);
        push = (d * (x > 0.0 ? 1.0 : max(0.0, 1.0 + x * 0.6)) * dense * smoothstep(0.2, 1.4, r) + g * 0.12 * dense * smoothstep(0.8, 2.0, r)) * thick * ${SHIFT.swell.toFixed(2)};
        shade = clamp(x, -1.0, 1.0) * dense;
        glow = dense * nz(vP * 2.3 - seed) * 1.6;
      } else {
        // the shimmer over hot sand
        float x = r / (vB.x * edge);
        dense = smoothstep(1.0, 0.72, x + 0.25 * (nz(vP * 1.1 + seed) - 0.5));
        push = (slope(vP * vec2(3.1, 2.3) + vec2(seed, vC.x * 3.4)) + 0.6 * slope(vP * 6.3 - vec2(vC.x * 2.3, seed))) * ${SHIFT.shimmer.toFixed(3)};
        float veil = nz(vP * 0.9 + vec2(vC.x * 0.35, seed)) * nz(vP * 2.6 - vec2(seed, vC.x * 0.8));
        glow = dense * smoothstep(0.1, 0.6, veil) * (1.15 - 0.75 * x);
      }
      dense *= out1;
    }
    dense *= vC.z;
    if (dense < 0.012) discard;
    push *= vC.z;
    vec3 c = texture2D(tUnder, gl_FragCoord.xy / uScreen - vS * push.x - vW * push.y).rgb;
    c = c * (1.0 + clamp(shade * vC.z, -1.0, 1.0) * ${SHIFT.shade.toFixed(2)}) + vec3(0.62, 0.55, 1.0) * glow * out1 * vC.z * vC.w;
    gl_FragColor = vec4(c, smoothstep(0.012, 0.2, dense));
  }`;

export class Press {
  private readonly pool: Sprites;

  /** `over` = what is laid over the finished picture (`Stage.over`). */
  constructor(over: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      name: 'press', uniforms: { ...sharedUniforms('uHull'), tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.pool = new Sprites(over, 'press', material, 16, -1);
  }
  begin(): void {
    this.pool.begin();
  }
  /** The air inside the beam trembles; `k` = 0-1. */
  tremble(x: number, h: number, y: number, angle: number, length: number, end: number, half: number, now: number, seed: number, k: number): void {
    if (k > 0.02) this.pool.put(x, h, y, angle, length, end, half, KIND.tremble, now, seed, k, 0);
  }
  /** The pulse runs along the beam: `u` = 0-1 of its way. */
  way(x: number, h: number, y: number, angle: number, length: number, end: number, half: number, u: number, seed: number, k: number, glow: number): void {
    if (u > 0 && u < 1.5) this.pool.put(x, h, y, angle, length, end, half, KIND.way, u, seed, k * Math.min(1, (1.5 - u) * 3), glow);
  }
  /** Air falls in towards one place. */
  draw(x: number, h: number, y: number, reach: number, seed: number, k: number): void {
    if (k > 0.02) this.pool.put(x, h, y, 0, reach, h, reach, KIND.draw, 0, seed, k, 0);
  }
  /** `u` = how far the swell has come, 0-1 of `reach`. */
  swell(x: number, h: number, y: number, reach: number, u: number, seed: number, k: number, glow: number): void {
    if (k > 0.01) this.pool.put(x, h, y, 0, reach, h, reach, KIND.swell, u, seed, k, glow);
  }
  shimmer(x: number, h: number, y: number, reach: number, now: number, seed: number, k: number, glow: number): void {
    if (k > 0.01) this.pool.put(x, h, y, 0, reach, h, reach, KIND.shimmer, now, seed, k, glow);
  }
  get mesh(): THREE.Object3D {
    return this.pool.mesh;
  }
  end(): void {
    this.pool.end();
  }
  get used(): boolean {
    return this.pool.count > 0;
  }
  dispose(): void {
    this.pool.dispose();
  }
}
