/**
 * Pressed air, as the pulse emitter makes it: the waves of its cone, one behind the other, and the one ring that runs out from the
 * place it strikes. Like gl/bend.ts it only reads the finished picture from another spot; where the air is densest the edge of a wave
 * takes on a little light, uneven and as thin as a hair. A wave that stands across its path is seen from above as a thin open ellipse.
 * All of them are one draw call.
 */
import * as THREE from 'three';
import { HULL_PARS, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { Sprites } from '../gl/sprites';

/** Of the cone: how many waves, seconds between two of them, seconds one is on its way, half its height and width where it begins. Of the ring: seconds. [Claude, for testing] */
export const PRESS = { waves: 5, apart: 0.036, flight: 0.19, mouth: 0.42, spread: 0.62 };
/** Tiles by which it moves what lies behind it; how much it brightens and darkens it. */
const SHIFT = { cone: 0.55, ring: 0.8, shade: 0.55 };

/** How far the ring has come of its way, by the share of its time. */
export const ringAt = (u: number): number => 1 - (1 - Math.max(0, Math.min(1, u))) ** 2.3;
/** The share of its time at which it has come so far. */
export const ringWhen = (far: number): number => 1 - (1 - Math.max(0, Math.min(1, far))) ** (1 / 2.3);

const VERT = /* glsl */ `
  attribute vec4 iA; // where it begins: x, height, z; which way
  attribute vec4 iB; // length, height at its end, half its width there, kind: 0 cone, 1 ring
  attribute vec4 iC; // age, seed, strength, how much light its edges take
  uniform vec3 uCamFwd;
  varying vec2 vP; varying vec2 vS; varying vec2 vW; varying vec4 vB; varying vec4 vC; varying vec2 vAt; varying float vNorth;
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
    // what stands a tile higher is seen so much further along the way of the cone
    vNorth = dot(uCamFwd.xz, d) / max(-uCamFwd.y, 0.2);
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D tUnder; uniform vec2 uScreen;
  ${HULL_PARS}
  varying vec2 vP; varying vec2 vS; varying vec2 vW; varying vec4 vB; varying vec4 vC; varying vec2 vAt; varying float vNorth;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
  void main() {
    float dense = 0.0, rim = 0.0, seed = vC.y; vec2 push = vec2(0.0);
    if (vB.w < 0.5) {
      float len = vB.x;
      for (int i = 0; i < ${PRESS.waves}; i++) {
        float n = float(i), u = (vC.x - n * ${PRESS.apart.toFixed(3)}) / ${PRESS.flight.toFixed(3)};
        if (u <= 0.0 || u >= 1.0) continue;
        // it leaves fast and is a little slower where it is broad
        float f = len * (1.0 - pow(1.0 - u, 1.25)), r = mix(${PRESS.mouth.toFixed(2)}, vB.z, f / len) * (0.92 + 0.16 * h1(vec2(n, seed)));
        float c = vP.y / r + 0.1 * (nz(vec2(vP.x * 1.3, n * 5.0 + seed)) - 0.5);
        if (abs(c) > 1.0) continue;
        float up = sqrt(1.0 - c * c);
        // its middle runs ahead, its edges hang back; no two are bent alike
        float mid = f - 0.55 * r * (1.0 - up) + 0.3 * r * (nz(vec2(vP.y * 1.7 / r + n * 3.7, seed + n)) - 0.5);
        // close to the gun it is still two waves, one of each panel, that run into one
        mid -= 0.32 * (1.0 - smoothstep(0.3, 1.5, f)) * (1.0 - abs(sin(3.1416 * c)));
        float open = max(0.13, abs(vNorth)) * r * up, thick = 0.085 + 0.12 * f / len;
        float a = (vP.x - mid - open) / thick, b = (vP.x - mid + open) / thick, A = exp(-a * a), B = exp(-b * b) * 0.7;
        float torn = 0.25 + 1.0 * smoothstep(0.25, 0.7, nz(vec2(vP.y * 2.6 + n * 11.0, seed * 3.0 + n * 2.0)));
        float k = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.8, 1.0, u)) * (1.0 - 0.1 * n) * smoothstep(1.0, 0.86, abs(c)) * torn;
        push.x += (a * A + b * B) * k; push.y += c * 0.35 * (A + B) * k;
        dense += (A + B) * k;
        rim += (exp(-a * a * 11.0) + 0.6 * exp(-b * b * 11.0)) * k * k * smoothstep(0.5, 0.9, nz(vec2(vP.y * 3.1 + n * 17.0, seed + n * 9.0)) * 0.8 + 0.3 * nz(vec2(vP.y * 14.0, n + seed)));
      }
      // it begins at the panels, on their own tile of wall, and leaves the rest of the base alone
      float k = vC.z * max(smoothstep(0.0, 0.4, nmBeside(vAt)), smoothstep(1.3, 0.7, length(vP)));
      push *= k * ${SHIFT.cone.toFixed(2)}; dense *= k; rim *= k;
    } else {
      float r = length(vP); vec2 d = vP / max(r, 1e-3);
      float far = vB.x * vC.x, one = nz(d * 1.6 + seed), two = nz(d * 5.0 + seed * 2.0);
      float thick = 0.34 + 0.2 * vC.x, x = (r - far * (0.9 + 0.2 * one) - 0.16 * (two - 0.5)) / thick, y = x + 2.4;
      float A = exp(-x * x), B = 0.4 * exp(-y * y), torn = 0.35 + 0.9 * smoothstep(0.25, 0.7, nz(d * 2.6 + seed * 3.0 + 7.0));
      float k = vC.z * torn * smoothstep(0.15, 0.7, nmBeside(vAt));
      push = d * (x * A + y * B) * k * smoothstep(0.12, 0.45, vC.x) * ${SHIFT.ring.toFixed(2)};
      dense = max(A, B) * k;
      rim = exp(-pow(x - 0.35, 2.0) * 30.0) * k * smoothstep(0.4, 0.95, nz(d * 2.3 + seed * 5.0) * 0.75 + 0.35 * nz(d * 13.0 + seed)) * 0.8;
    }
    if (dense < 0.015) discard;
    vec3 c = texture2D(tUnder, gl_FragCoord.xy / uScreen - vS * push.x - vW * push.y).rgb;
    float side = clamp((push.x + (vB.w > 0.5 ? push.y : 0.0)) * 3.0, -1.0, 1.0);
    c = c * (1.0 + side * ${SHIFT.shade.toFixed(2)}) + vec3(0.6, 0.55, 1.0) * rim * vC.w;
    gl_FragColor = vec4(c, smoothstep(0.015, 0.16, dense));
  }`;

export class Press {
  private readonly pool: Sprites;

  /** `over` = what is laid over the finished picture (`Stage.over`). */
  constructor(over: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      name: 'press', uniforms: { ...sharedUniforms('uHull', 'uCamFwd'), tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.pool = new Sprites(over, 'press', material, 16, -1);
  }
  begin(): void {
    this.pool.begin();
  }
  /** The waves that run from one place to another, `age` seconds after the first of them left; `glint` = how much light their edges take. */
  cone(x: number, h: number, y: number, angle: number, length: number, end: number, half: number, age: number, seed: number, k: number, glint: number): void {
    if (age > 0 && age < PRESS.flight + PRESS.apart * PRESS.waves) this.pool.put(x, h, y, angle, length, end, half, 0, age, seed, k, glint);
  }
  /** `u` = how far the ring has come, 0-1 of `reach`. */
  ring(x: number, h: number, y: number, reach: number, u: number, seed: number, k: number, glint: number): void {
    if (k > 0.01) this.pool.put(x, h, y, 0, reach, h, reach, 1, u, seed, k, glint);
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
