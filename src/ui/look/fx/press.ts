/**
 * Bent space, as the pulse emitter makes it. Like gl/bend.ts it only reads the finished picture from another spot; it has next to no light
 * of its own. Five kinds: the tremble inside the beam while it takes hold; the drawing in, in which the place goes dark for a blink; the
 * one shock that runs out over the ground when it is slammed down; the lens that stands over the place as long as the field lasts; and
 * the small rip around one that tears itself out. The lens is weak in its middle and very strong in its outermost third of a tile: that is
 * the edge, by day as by night, and no line is drawn. It stands dead still. Only the ground bends in it: what stands or hangs over the
 * ground is told by its depth and stays where it is, for the player aims there. All of them are one draw call.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { HULL_PARS, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { Sprites } from '../gl/sprites';

/** Seconds the beam holds the place before anything happens; half its width where it begins, how it widens; seconds in which all is drawn in; in which the shock runs out; in which the bend collapses. [Claude, for testing; the times of the blow and the end are the order of 2026-12-26] */
export const PRESS = { flight: 0.15, mouth: 0.4, spread: 0.62, draw: 0.16, shock: 0.26, falls: 0.15 };
const KIND = { tremble: 0, draw: 1, shock: 2, field: 3 };
/** How far the field goes that way, as a share of its radius: no two sides alike. Who is caught asks the same. */
export const edgeAt = (angle: number, seed: number): number => 0.97 + 0.055 * Math.sin(angle * 2 + seed) + 0.05 * Math.sin(angle * 3 - seed * 1.7) + 0.035 * Math.sin(angle * 7 + seed * 2.3) + 0.02 * Math.sin(angle * 13 - seed * 3.1);
export const EDGE_GLSL = /* glsl */ `
  float edge(float a, float s) { return 0.97 + 0.055 * sin(a * 2.0 + s) + 0.05 * sin(a * 3.0 - s * 1.7) + 0.035 * sin(a * 7.0 + s * 2.3) + 0.02 * sin(a * 13.0 - s * 3.1); }`;
/** Tiles by which it moves what lies behind it: at the edge of the lens, unevenly in its middle, in the shock, in drawing in. How wide the strong edge is. [Claude, for testing; the width is the order of 2026-12-26] */
const SHIFT = { edge: 0.85, slow: 0.02, shock: 0.95, draw: 0.8, wide: 0.35 };

const VERT = /* glsl */ `
  uniform float uGround;
  attribute vec4 iA; // where it begins: x, height, z; which way
  attribute vec4 iB; // length or radius, height at its end, half its width there, kind (KIND)
  attribute vec4 iC; // seconds, or how far it has come; seed; strength; how much it shines
  varying vec2 vP; varying vec2 vS; varying vec2 vW; varying vec4 vB; varying vec4 vC; varying vec2 vAt; varying vec2 vDeep; varying float vWay;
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
    vB = iB; vC = iC; vAt = at.xz; vWay = iA.w;
  }`;

/** Two noises: the true one, and a cheap one of a few sines for the light picture. */
const FULL = /* glsl */ `
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const LEAN = /* glsl */ `
  float nz(vec2 p) { return 0.5 + 0.24 * (sin(p.x * 2.3 + 1.7 * sin(p.y * 1.1)) + sin(p.y * 2.7 + 1.3 * p.x)); }`;

const FRAG = (lean: boolean): string => /* glsl */ `
  uniform sampler2D tUnder; uniform vec2 uScreen; uniform sampler2D uDepth; uniform float uNear; uniform float uFar; uniform vec3 uSunDir; uniform float uDay;
  ${HULL_PARS}
  varying vec2 vP; varying vec2 vS; varying vec2 vW; varying vec4 vB; varying vec4 vC; varying vec2 vAt; varying vec2 vDeep; varying float vWay;
  // 1 where something stands on the ground, by how high over it the picture is there
  float stands(vec2 at) { return smoothstep(0.05, 0.1, vDeep.y + (vDeep.x - textureLod(uDepth, at, 0.0).r) * (uFar - uNear) * 0.985); }
  ${lean ? LEAN : FULL}
  ${EDGE_GLSL}
  // two slow noises, read as a slope: what glass of uneven thickness does
  vec2 slope(vec2 p) { return vec2(nz(p) - 0.5, nz(p + vec2(37.2, 17.7)) - 0.5) * 2.0; }
  void main() {
    float dense = 0.0, seed = vC.y, kind = vB.w, r = length(vP), shade = 0.0, pale = 0.0, split = 0.0, free = 0.0; vec2 push = vec2(0.0), way = vP / max(r, 1e-3); vec3 glow = vec3(0.0);
    float out1 = smoothstep(0.1, 0.6, nmBeside(vAt));
    // the sun, or by night a pale sky, from the same side all over the picture
    vec2 sky = normalize(mix(vec2(-0.5, -0.86), uSunDir.xz + 1e-3, uDay)); sky = vec2(sky.x * cos(vWay) + sky.y * sin(vWay), sky.y * cos(vWay) - sky.x * sin(vWay));
    if (kind < 0.5) {
      float len = vB.x, f = clamp(vP.x / len, 0.0, 1.0), wide = mix(${PRESS.mouth.toFixed(2)}, vB.z, f), c = abs(vP.y) / wide;
      dense = smoothstep(1.0, 0.45, c + 0.35 * (nz(vP * vec2(1.6, 2.6) + seed) - 0.5)) * smoothstep(-0.2, 0.35, vP.x) * smoothstep(len + 0.4, len - 0.4, vP.x) * max(out1, smoothstep(1.3, 0.7, r));
      push = slope(vP * vec2(5.0, 9.0) - vec2(vC.x * 24.0, seed)) * 0.075;
    } else if (kind < 1.5) {
      // all leans toward the middle, in uneven folds, and the light goes
      float x = r / vB.x, a = atan(vP.y, vP.x), fold = nz(vec2(cos(a), sin(a)) * 2.6 + seed + r * 0.35), much = smoothstep(1.0, 0.25, x + 0.5 * (fold - 0.5));
      dense = much * out1; free = 1.0;
      push = -way * (0.35 + 0.9 * fold) * smoothstep(0.0, 0.12, x) * ${SHIFT.draw.toFixed(2)};
      shade = -0.92 * smoothstep(0.0, 0.75, much) * vC.w; 
    } else if (kind < 2.5) {
      // one front that runs out: it lifts what it passes, pale before it and dark behind
      float a = atan(vP.y, vP.x), own = nz(vec2(cos(a), sin(a)) * 1.9 + seed), at = r - vC.x * (0.88 + 0.24 * own), wide = (0.34 + 0.25 * own) * min(1.0, 0.2 + vB.x * 0.13);
      float front = smoothstep(wide, 0.0, at) * smoothstep(-wide * 2.4, 0.0, at) * smoothstep(0.35, 0.8, r / max(vC.x, 0.1));
      dense = front * out1 * smoothstep(0.3, 0.6, own) * (0.45 + 0.8 * own) * smoothstep(1.13, 0.95, r / vB.x); free = 1.0;
      push = way * ${SHIFT.shock.toFixed(2)}; split = 0.012;
      shade = (at > 0.0 ? 0.5 : -0.5) * smoothstep(0.0, 0.12, abs(at)) * (0.6 + 0.6 * dot(way, sky));
      glow = vec3(0.42, 0.34, 0.9) * vC.w * smoothstep(0.45, 0.75, own);
    } else {
      // the lens. While it collapses it is as strong, and smaller
      float a = atan(vP.y, vP.x), e = vB.x * vC.x * edge(a + vWay, seed), x = e - r;
      if (x <= 0.0) discard;
      float own = nz(vec2(cos(a), sin(a)) * 2.3 + seed * 1.3), fine = nz(vec2(cos(a), sin(a)) * 9.0 + seed), wide = ${SHIFT.wide.toFixed(2)} * (0.75 + 0.6 * own);
      // it is broken open: along half of its way round nothing tells where it ends
      float here1 = smoothstep(0.4, 0.6, nz(vec2(cos(a), sin(a)) * 1.7 + seed * 2.9) + 0.35 * (fine - 0.5)), rim = smoothstep(wide, 0.0, x) * here1, much = rim * rim * (0.6 + 0.6 * own);
      dense = mix(smoothstep(0.0, 1.1, x + 0.35 * (fine - 0.5)), smoothstep(0.0, 0.035, x), here1) * out1;
      // read from farther in the nearer it is to the edge, as in a drop of water; in the middle a little larger than it is, and uneven
      push = way * (${SHIFT.edge.toFixed(2)} * much + 0.045 * r) + slope(vP * 0.95 + seed) * ${SHIFT.slow.toFixed(2)} * smoothstep(0.0, 1.0, x);
      split = 0.05 * rim;
      float turned = dot(way, sky);
      shade = rim * (0.6 * turned * (0.5 + own) - 0.08) + 0.5 * smoothstep(0.12, 0.02, x) * max(turned, 0.0) * fine + 0.03 * dot(slope(vP * 0.7 - seed), sky) * smoothstep(0.0, 0.7, x);
      pale = mix(0.12, 0.2, uDay) * smoothstep(0.0, 0.9, x);
      // a cold violet catches in a few short folds of it, not along its outline
      float runs = smoothstep(0.6, 0.78, nz(vec2(a * 3.1 + seed, r * 2.2 + vC.w * 0.35))) * here1;
      glow = vec3(0.46, 0.33, 1.0) * runs * smoothstep(0.03, 0.14, x) * smoothstep(0.42, 0.14, x) * mix(0.2, 0.2, uDay)${lean ? ' * 0.0' : ''};
    }
    float k = vC.z * dense;
    if (k < 0.012) discard;
    push *= k;
    vec2 here = gl_FragCoord.xy / uScreen, from = here - vS * push.x - vW * push.y, apart = (vS * way.x + vW * way.y) * split * k;
    float still = kind < 1.5 && kind > 0.5 || kind > 1.5 && kind < 2.5 ? 0.0 : stands(here);
    if (still > 0.5) { from = here; apart = vec2(0.0); }
    else if (free < 0.5 && split < 0.02 && stands(from) > 0.5) from = here;
    vec3 c = ${lean ? 'texture2D(tUnder, from).rgb' : 'split > 0.01 ? vec3(texture2D(tUnder, from + apart).r, texture2D(tUnder, from).g, texture2D(tUnder, from - apart).b) : texture2D(tUnder, from).rgb'};
    // colours go pale in it, those of the bodies as well
    float grey = dot(c, vec3(0.3, 0.5, 0.2)); c = mix(c, grey * mix(vec3(1.02, 0.98, 1.16), vec3(1.0, 0.985, 1.04), uDay), pale * k);
    // by day a breath of violet lies on the ground of it, the more the nearer to the edge
    if (kind > 2.5) c = mix(c, c * vec3(0.84, 0.86, 1.12) + vec3(0.002, 0.001, 0.014), uDay * (1.0 - still) * k * (0.45 + 0.55 * smoothstep(0.45, 0.95, r / vB.x)));
    c = c * max(1.0 + shade * k * (1.0 - 0.8 * still), 0.04) + glow * k * (1.0 - still);
    gl_FragColor = vec4(c, kind > 2.5 ? min(k * 1.05, 1.0) : smoothstep(0.012, 0.2, k));
  }`;

export class Press {
  private readonly pool: Sprites;
  private readonly day = { value: 0 };

  /** `over` = what is laid over the finished picture (`Stage.over`). */
  constructor(over: THREE.Scene, lean: boolean) {
    const material = new THREE.ShaderMaterial({
      name: 'press', uniforms: { ...sharedUniforms('uHull', 'uSunDir'), tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen, uDepth: CLOUD_FRAME.uDepth, uNear: CLOUD_FRAME.uNear, uFar: CLOUD_FRAME.uFar, uGround: { value: GROUND_Y }, uDay: this.day },
      vertexShader: VERT, fragmentShader: FRAG(lean),
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.pool = new Sprites(over, 'press', material, 24, -1);
  }
  begin(sun: number): void {
    this.day.value = sun;
    this.pool.begin();
  }
  /** The air inside the beam trembles; `k` = 0-1. */
  tremble(x: number, h: number, y: number, angle: number, length: number, end: number, half: number, now: number, seed: number, k: number): void {
    if (k > 0.02) this.pool.put(x, h, y, angle, length, end, half, KIND.tremble, now, seed, k, 0);
  }
  /** All falls in toward one place; `dark` = 0-1 how much of the light goes. */
  draw(x: number, h: number, y: number, reach: number, seed: number, k: number, dark: number): void {
    if (k > 0.02) this.pool.put(x, h, y, 0, reach, h, reach, KIND.draw, 0, seed, k, dark);
  }
  /** One front runs out to `reach`, and is `far` tiles from the middle now. */
  shock(x: number, h: number, y: number, reach: number, far: number, seed: number, k: number, shine: number): void {
    if (k > 0.02) this.pool.put(x, h, y, 0, reach, h, reach, KIND.shock, far, seed, k, shine);
  }
  /** The lens stands over a place; `size` = 1, or less while it collapses. */
  field(x: number, h: number, y: number, radius: number, size: number, seed: number, seconds: number, k: number): void {
    if (k > 0.01) this.pool.put(x, h, y, 0, radius, h, radius, KIND.field, size, seed, k, seconds);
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
