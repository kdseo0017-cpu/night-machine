/**
 * Bent air, as the pulse emitter makes it. Like gl/bend.ts it only reads the finished picture from another spot, and has no light of its
 * own but the faint pale violet of air under high voltage. Four kinds: the tremble inside the beam while it takes hold, the pulse that is
 * poured along it in swells, the short drawing in at its end, and the volume of heavy air that stands over the place as long as the field
 * lasts. The swells run on through it, away from the gun, so they are never rings. It ends where the field ends: outside nothing bends,
 * and that is all there is of an edge. Only the ground bends: what stands on it is told by its depth and stays as it is, for the ones that
 * are held must be the stillest thing in the picture. All of them are one draw call.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { HULL_PARS, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { Sprites } from '../gl/sprites';

/** Seconds the pulse is on its way, half its width where it begins, how it widens, seconds in which it draws in before the field stands. [Claude, for testing] */
export const PRESS = { flight: 0.15, mouth: 0.4, spread: 0.62, draw: 0.1 };
/** The swells: seconds from one to the next (order of 2026-12-26), tiles between two, how far they bow. [Claude, for testing] */
export const SWELL = { every: 0.6, apart: 3.4, bow: 0.05 };
const KIND = { tremble: 0, pour: 0.25, draw: 1, field: 2 };
/** How far the field goes that way, as a share of its radius: no two sides alike. The sand and who is caught ask the same. */
export const edgeAt = (angle: number, seed: number): number => 0.97 + 0.055 * Math.sin(angle * 2 + seed) + 0.05 * Math.sin(angle * 3 - seed * 1.7) + 0.035 * Math.sin(angle * 7 + seed * 2.3) + 0.02 * Math.sin(angle * 13 - seed * 3.1);
/** 0-1: how high the swell stands at a place, by tiles along the shot and across it from the middle of the field. */
export function crestAt(along: number, across: number, seconds: number): number {
  const p = (along - SWELL.bow * across * across) / SWELL.apart - seconds / SWELL.every;
  return (0.5 + 0.5 * Math.cos(p * Math.PI * 2)) ** 3;
}
/** Tiles by which it moves what lies behind it; how much it brightens and darkens it. */
const SHIFT = { crest: 0.1, slow: 0.17, draw: 0.13, shade: 0.42 };

const VERT = /* glsl */ `
  uniform float uGround;
  attribute vec4 iA; // where it begins: x, height, z; which way
  attribute vec4 iB; // length or radius, height at its end, half its width there, kind (KIND)
  attribute vec4 iC; // seconds or how far it has come, seed, strength, how much the air glows
  varying vec2 vP; varying vec2 vS; varying vec2 vW; varying vec4 vB; varying vec4 vC; varying vec2 vAt; varying vec2 vDeep;
  vec4 seen(vec3 p) { return projectionMatrix * viewMatrix * vec4(p, 1.0); }
  void main() {
    float round = iB.w, wide = iB.z * 1.35 + 0.4;
    vP = round > 0.5 ? position.xy * 2.0 * iB.x * 1.15 : vec2(mix(-0.4, iB.x + 0.4, position.x + 0.5), position.y * 2.0 * wide);
    vec2 d = vec2(cos(iA.w), sin(iA.w));
    vec3 at = vec3(iA.x + d.x * vP.x - d.y * vP.y, mix(iA.y, iB.y, round > 0.5 ? 0.0 : clamp(vP.x / iB.x, 0.0, 1.0)), iA.z + d.y * vP.x + d.x * vP.y);
    gl_Position = seen(at);
    vS = (seen(at + vec3(d.x, 0.0, d.y)) - gl_Position).xy * 0.5;
    vW = (seen(at + vec3(-d.y, 0.0, d.x)) - gl_Position).xy * 0.5;
    // how deep this flat piece lies, and how high over the ground
    vDeep = vec2(gl_Position.z * 0.5 + 0.5, at.y - uGround);
    gl_Position.z = 0.0;
    vB = iB; vC = iC; vAt = at.xz;
  }`;

/** Two noises: the true one, and a cheap one of a few sines for the light picture. */
const FULL = /* glsl */ `
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const LEAN = /* glsl */ `
  float nz(vec2 p) { return 0.5 + 0.24 * (sin(p.x * 2.3 + 1.7 * sin(p.y * 1.1)) + sin(p.y * 2.7 + 1.3 * p.x)); }`;

const FRAG = (lean: boolean): string => /* glsl */ `
  uniform sampler2D tUnder; uniform vec2 uScreen; uniform sampler2D uDepth; uniform float uNear; uniform float uFar;
  ${HULL_PARS}
  varying vec2 vP; varying vec2 vS; varying vec2 vW; varying vec4 vB; varying vec4 vC; varying vec2 vAt; varying vec2 vDeep;
  // 1 where something stands on the ground, by how high over it the picture is there
  float stands(vec2 at) { return smoothstep(0.05, 0.1, vDeep.y + (vDeep.x - textureLod(uDepth, at, 0.0).r) * (uFar - uNear) * 0.985); }
  ${lean ? LEAN : FULL}
  // two slow noises, read as a slope: what glass of uneven thickness does
  vec2 slope(vec2 p) { return vec2(nz(p) - 0.5, nz(p + vec2(37.2, 17.7)) - 0.5) * 2.0; }
  // the height of a swell there, and how it leans
  vec2 crest(float s, float t) {
    float p = (s / ${SWELL.apart.toFixed(2)} - t / ${SWELL.every.toFixed(2)}) * 6.2832, c = 0.5 + 0.5 * cos(p);
    return vec2(c * c * c, 1.6 * c * sin(p));
  }
  void main() {
    float dense = 0.0, seed = vC.y, kind = vB.w, glow = 0.0, shade = 0.0; vec2 push = vec2(0.0);
    float out1 = smoothstep(0.1, 0.6, nmBeside(vAt));
    if (kind < 0.5) {
      float len = vB.x, f = clamp(vP.x / len, 0.0, 1.0), r = mix(${PRESS.mouth.toFixed(2)}, vB.z, f), c = abs(vP.y) / r;
      float body = smoothstep(1.0, 0.45, c + 0.35 * (nz(vP * vec2(1.6, 2.6) + seed) - 0.5)) * smoothstep(-0.2, 0.35, vP.x) * smoothstep(len + 0.4, len - 0.4, vP.x);
      if (kind < 0.1) {
        // fine and fast, everywhere in the beam
        push = slope(vP * vec2(5.0, 9.0) - vec2(vC.x * 24.0, seed)) * 0.075;
        dense = body;
      } else {
        // swell after swell is poured down the beam
        vec2 w = crest(vP.x - len, vC.x), g = slope(vec2(vP.x * 1.1 - vC.x * 4.0, vP.y * 2.1 + seed));
        dense = body * (0.45 + 0.55 * w.x);
        push = vec2(w.y * ${SHIFT.crest.toFixed(3)} + g.x * 0.1, g.y * 0.12);
        shade = w.y * 0.5;
        glow = body * w.x * 0.6;
      }
      dense *= max(out1, smoothstep(1.3, 0.7, length(vP)));
    } else {
      float r = length(vP);
      if (kind < 1.5) {
        // drawing in: everything leans towards the middle
        float x = r / vB.x;
        dense = smoothstep(1.0, 0.35, x + 0.4 * (nz(vP * 1.4 + seed) - 0.5)) * smoothstep(0.0, 0.2, x);
        push = -vP / max(r, 1e-3) * dense * ${SHIFT.draw.toFixed(2)};
        shade = -0.55 * dense;
      } else {
        // the field: heavy uneven air that creeps, and the swells that run through it; it ends within a quarter of a tile
        float a = atan(vP.y, vP.x) + vC.w;
        float edge = 0.97 + 0.055 * sin(a * 2.0 + seed) + 0.05 * sin(a * 3.0 - seed * 1.7) + 0.035 * sin(a * 7.0 + seed * 2.3) + 0.02 * sin(a * 13.0 - seed * 3.1);
        dense = smoothstep(0.0, 0.28, vB.x * edge - r);
        if (dense <= 0.0) discard;
        float torn = nz(vP * 0.55 + seed);
        vec2 w = crest(vP.x - ${SWELL.bow.toFixed(3)} * vP.y * vP.y + 0.9 * (torn - 0.5), vC.x);
        float much = 0.45 + 0.9 * nz(vP * vec2(0.5, 0.8) - seed);
        vec2 g = slope(vP * vec2(0.95, 1.25) + vec2(seed - vC.x * 0.7, vC.x * 0.45)) + 0.2 * slope(vP * 2.6 + vec2(-vC.x * 1.3, seed));
        push = g * ${SHIFT.slow.toFixed(3)} + vec2(w.y * much, 0.35 * w.y * (torn - 0.5)) * ${SHIFT.crest.toFixed(3)};
        shade = w.y * much * 0.55 + 0.4 * g.x;
        // its glow is gone before the edge: a lit disc on the ground would be a magic circle
        glow = (0.3 + 0.9 * w.x) * much * smoothstep(1.02, 0.62, r / vB.x + 0.35 * (torn - 0.5));
      }
      dense *= out1;
    }
    float k = vC.z * dense;
    if (k < 0.012) discard;
    push *= k;
    vec2 here = gl_FragCoord.xy / uScreen, from = here - vS * push.x - vW * push.y;
    float still = stands(here);
    if (still > 0.5 || stands(from) > 0.5) from = here;
    shade *= 1.0 - still; glow *= 1.0 - still;
    vec3 c = texture2D(tUnder, from).rgb;
    c = c * (1.0 + clamp(shade * k, -1.0, 1.0) * ${SHIFT.shade.toFixed(2)}) + vec3(0.62, 0.55, 1.0) * glow * k * uGlow;
    gl_FragColor = vec4(c, smoothstep(0.012, 0.2, k));
  }`;

export class Press {
  private readonly pool: Sprites;
  private readonly glow = { value: 0 };

  /** `over` = what is laid over the finished picture (`Stage.over`). */
  constructor(over: THREE.Scene, lean: boolean) {
    const material = new THREE.ShaderMaterial({
      name: 'press', uniforms: { ...sharedUniforms('uHull'), tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen, uDepth: CLOUD_FRAME.uDepth, uNear: CLOUD_FRAME.uNear, uFar: CLOUD_FRAME.uFar, uGround: { value: GROUND_Y }, uGlow: this.glow },
      vertexShader: VERT,
      // The fourth number of a field is the way of the shot: its edge is told by the angle on the map.
      fragmentShader: `uniform float uGlow;\n${FRAG(lean)}`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.pool = new Sprites(over, 'press', material, 16, -1);
  }
  /** `glow` = how much the air shines by itself. */
  begin(glow: number): void {
    this.glow.value = glow;
    this.pool.begin();
  }
  /** The air inside the beam trembles; `k` = 0-1. */
  tremble(x: number, h: number, y: number, angle: number, length: number, end: number, half: number, now: number, seed: number, k: number): void {
    if (k > 0.02) this.pool.put(x, h, y, angle, length, end, half, KIND.tremble, now, seed, k, 0);
  }
  /** The pulse is poured along the beam; `seconds` as for the field at its end. */
  pour(x: number, h: number, y: number, angle: number, length: number, end: number, half: number, seconds: number, seed: number, k: number): void {
    if (k > 0.02) this.pool.put(x, h, y, angle, length, end, half, KIND.pour, seconds, seed, k, 0);
  }
  /** Air falls in towards one place. */
  draw(x: number, h: number, y: number, reach: number, seed: number, k: number): void {
    if (k > 0.02) this.pool.put(x, h, y, 0, reach, h, reach, KIND.draw, 0, seed, k, 0);
  }
  /** The field stands over a place; `angle` = the way of the shot. */
  field(x: number, h: number, y: number, angle: number, radius: number, seconds: number, seed: number, k: number): void {
    if (k > 0.01) this.pool.put(x, h, y, angle, radius, h, radius, KIND.field, seconds, seed, k, angle);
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
