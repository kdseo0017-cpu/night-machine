/**
 * What a blow does to the smoke that already hangs around it. Nothing moves before it strikes. Then its fire grows and shoves
 * the smoke outward: smoke and fire touch, the smoke stands thick at the edge of the fire, and STAYS where it was thrown.
 *
 * The rule is that of a gas that cannot be pressed together: what lay r tiles from the blow lies sqrt(r2 + a2) tiles from
 * it once the fire is a tiles wide. The hole must stay smaller than the fire that is drawn over it, or bare ground shows between
 * the two: whoever sets the pushes takes the width from the fire itself (Plumes.half). A cloud looks up, for every spot of the ground, where its smoke came from; a trail
 * moves its own points. Nothing is stored between two pictures.
 */
import * as THREE from 'three';

/** So many blows at most push at once: as many as a number holds bits. */
export const PUSHES = 24;
/** How far it still reaches (balls), and seconds in which the thick front fades. */
const FAR = 3;
const FRESH = 1.4;
/** Seconds in which the light of the fire on the smoke that it touches sinks. */
const HOT = 0.7;

export interface Push {
  x: number;
  y: number;
  /** Tiles that the fire has shoved the smoke by now (from its middle), and seconds since the blow. */
  wide: number;
  age: number;
  /** Clouds of the same number have had this blow in their own computation. */
  of?: number;
}

const list = Array.from({ length: PUSHES }, () => new THREE.Vector4());
/** Shared by every cloud and trail. */
export const PUSH_UNIFORMS = { uPushN: { value: 0 }, uPush: { value: list } };
let pushes: readonly Push[] = [];

/** The blows that push now, the newest first: what the last one moved has been moved by those before it. */
export function setPushes(all: readonly Push[]): void {
  pushes = all.length > PUSHES ? all.slice(0, PUSHES) : all;
  PUSH_UNIFORMS.uPushN.value = pushes.length;
  for (const [i, p] of pushes.entries()) (list[i] as THREE.Vector4).set(p.x, p.y, p.wide, p.age);
}

const filled = (p: Push, of: number): boolean => pushes.some((q) => q.of === of && q.age < p.age && Math.hypot(q.x - p.x, q.y - p.y) < p.wide + q.wide);

/** Which of them reach a cloud of that size and age (as bits), and by how many tiles they may widen it. */
export function reached(x: number, y: number, half: number, age: number, of: number | undefined, out: { bits: number; wider: number }): void {
  out.bits = 0;
  out.wider = 0;
  for (const [i, p] of pushes.entries()) {
    // Only what hung there before the blow.
    if (age < p.age + 0.06 || (of !== undefined && of === p.of)) continue;
    // A later blow of its own fills the older hole in its place: else that hole would cut the new fire out.
    if (of !== undefined && filled(p, of)) continue;
    const away = Math.hypot(p.x - x, p.y - y) - half;
    if (away > p.wide * FAR) continue;
    out.bits += 2 ** i;
    // A blow at its middle or far off hardly widens it, one at its edge does most.
    const by = p.wide * 1.35;
    out.wider = Math.max(out.wider, Math.hypot(away, by) - Math.abs(away)) + 0.06 * p.wide;
  }
}

const NOISE = /* glsl */ `
  float nmPushHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nmPushSoft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nmPushHash(i), nmPushHash(i + vec2(1.0, 0.0)), f.x), mix(nmPushHash(i + vec2(0.0, 1.0)), nmPushHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  uniform int uPushN; uniform vec4 uPush[${PUSHES}]; // place, how wide its hole is, seconds since
  // no blow is round: tongues reach further than the rest, and its edge is ragged
  float nmBall(vec4 b, vec2 d) {
    vec2 to = d / max(length(d), 1e-3);
    return b.z * (0.62 + 0.5 * nmPushSoft(to * 1.6 + b.xy * 3.1) + 0.3 * nmPushSoft(to * 4.7 + b.yx * 1.7 + d * 0.5));
  }`;

/** Fragment: where the smoke at place w came from; `thick` = how much of it is left there, over 1 where it is pressed together; `glare` = 0-1, how much the fire beside it shines on it. */
export const PUSH_BACK = /* glsl */ `${NOISE}
  vec2 nmCameFrom(vec2 w, int bits, out float thick, out float glare) {
    thick = 1.0; glare = 0.0;
    for (int i = 0; i < ${PUSHES}; i++) {
      if (i >= uPushN) break;
      if (((bits >> i) & 1) == 0) continue;
      vec4 b = uPush[i]; vec2 d = w - b.xy; float r2 = dot(d, d), z2 = b.z * b.z;
      if (r2 > z2 * ${(FAR * FAR * 2).toFixed(1)}) continue;
      float a = nmBall(b, d), a2 = a * a, from = r2 - a2 * exp(-r2 / (z2 * ${FAR.toFixed(1)}));
      float edge = (sqrt(r2) - a * 1.15) / (0.4 * a + 0.05);
      thick *= mix(smoothstep(0.0, 0.75, from / max(a2, 1e-4)), 1.0, 0.7 * smoothstep(0.35, 1.6, b.w)) * (1.0 + 0.9 * exp(-edge * edge) * exp(-b.w / ${FRESH.toFixed(2)}));
      // what touches the fire is lit by it: without that a black seam shows between the two
      float off = (sqrt(r2) - a) / (0.22 * a + 0.05); glare = max(glare, exp(-off * off * (off > 0.0 ? 1.0 : 0.3)) * exp(-b.w / ${HOT.toFixed(2)}));
      // the hole closes from within: smoke rolls in there with folds of its own, it is no smooth lid
      float in01 = 1.0 - smoothstep(0.0, 0.75, from / max(a2, 1e-4)), roll = 0.9 * in01 * smoothstep(0.35, 1.3, b.w);
      vec2 folds = vec2(nmPushSoft(w * 1.7 + 5.0), nmPushSoft(w * 1.7 + 23.0)) - 0.5;
      w = b.xy + d * max(sqrt(max(from, 0.0) / max(r2, 1e-5)), roll) + folds * roll * 0.9;
    }
    return w;
  }`;

/** Vertex: moves a spot of smoke that is `since` seconds old; returns how much of it is left. */
export const PUSH_ON = /* glsl */ `${NOISE}
  float nmPushOn(inout vec3 p, float since, float ground) {
    float left = 1.0;
    for (int i = uPushN - 1; i >= 0; i--) {
      vec4 b = uPush[i]; if (since < b.w + 0.02) continue;
      vec2 d = p.xz - b.xy; float r2 = dot(d, d), z2 = b.z * b.z;
      if (r2 > z2 * ${(FAR * FAR).toFixed(1)}) continue;
      float a = nmBall(b, d) * exp(-max(p.y - ground, 0.0) * 0.3), a2 = a * a, r = sqrt(r2);
      vec2 to = r > 0.05 ? d / r : vec2(1.0, 0.0);
      left *= smoothstep(0.1, 1.1, r / max(a, 1e-3));
      p.xz = b.xy + to * sqrt(r2 + a2 * exp(-r2 / (z2 * ${FAR.toFixed(1)})));
    }
    return left;
  }`;
