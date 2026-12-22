// Round 7, stages 2 and 3: what the two shock fronts do to the picture, the camera and the exposure.
//
//   air       pressure bends light: behind each front a thin band of the finished picture is read from a little
//             further along (post.js, FINISH7). It is never drawn as a line: over plain black it cannot be seen at all.
//   shake     starts when the front reaches the middle of the picture, not when the light does
//   exposure  the eye closes a little in a big light and opens again slowly, and never further than it was
//
// Everything is a function of the script's clock alone, so a frozen picture equals the running one.
import * as THREE from 'three';
import { BLAST, FAR_DIR, waveRadius, waveArrival, sinceFront } from '../core/blast.js';
import { shared } from './lit.js';
import { fireLight } from './clouds.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

/** [test values] */
export const SHOCK = {
  near: { bend: 0.34, width: 0.5, tail: 1.5 }, // tiles the picture is pushed at 8 tiles from the blast; how thin the front is; how long the pull behind it
  far: { bend: 0.3, width: 1.5, tail: 5.5 },
  echo: 0.45, // the near wave thrown back by the west wall
  haze: 0.05, // tiles the picture swims over the fire
  // tiles; how fast the big push swings (radians a second) and dies down (s)
  shake: { near: { push: 0.27, jitter: 0.09, swing: 11, fall: 0.24 }, far: { push: 0.27, jitter: 0.05, swing: 7.5, fall: 0.36 }, safe: 0.4, most: 0.25 },
  eye: { fire: 0.13, far: 0.2, down: 0.09, up: 0.75, least: 0.8 }, // how strongly each light closes the eye; how fast it closes and opens (s)
};

export const AIR_PARS = /* glsl */ `
  uniform vec4 uView;   // middle of the picture on the ground (x, z), sine of the camera angle, 1 = on
  uniform vec4 uNearW;  // the blast: x, z, how far the wave has run, strength
  uniform vec4 uFarW;   // the late front: direction (x, z), where its line is, strength
  uniform vec4 uBand;   // width and tail of the near wave, width and tail of the far one
  uniform vec4 uEcho;   // the wall that throws the near wave back: its x, its z from .. to, strength
  uniform vec4 uHaze;   // hot air: x, z on the picture's ground, radius, strength
  uniform float uClock;
  float nh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nh(i), nh(i + vec2(1, 0)), f.x), mix(nh(i + vec2(0, 1)), nh(i + vec2(1, 1)), f.x), f.y); }
  // pressure across a front, q tiles behind it: a steep rise, a decay, a weak pull at the end
  float front(float q, float w, float tail) { return smoothstep(-w, 0.0, q) * exp(-max(q, 0.0) / (tail * 0.35)) * (1.0 - max(q, 0.0) / tail); }
`;
export const AIR_MAIN = /* glsl */ `
    float squeeze = 0.0;
    if (uView.w > 0.5) {
      vec2 g = uView.xy + vec2(uv.x * 2.0 - 1.0, (1.0 - uv.y * 2.0) / uView.z) * uHalf, push = vec2(0.0);
      if (uNearW.w > 0.0) {
        vec2 v = g - uNearW.xy; float r = length(v); vec2 n = v / max(r, 0.01);
        // the front is not a drawn circle: the air ahead of it was not even
        float R = uNearW.z + (vn(n * 3.1 + 9.0) - 0.5) * 1.7 + (vn(g * 0.55) - 0.5) * 0.9, k = pow(8.0 / max(r, 4.0), 0.9) * uNearW.w;
        float f = front(R - r, uBand.x, uBand.y); push += n * f * k; squeeze += f * k;
        // the wall throws it back: a second, weaker front from the mirror image of the blast
        v = g - vec2(2.0 * uEcho.x - uNearW.x, uNearW.y); r = length(v); n = v / max(r, 0.01);
        float hit = uNearW.y + v.y * (uEcho.x - uNearW.x) / max(-v.x, 0.3); // where on the wall this part of it was thrown back
        f = front(R - r, uBand.x, uBand.y) * uEcho.w * step(g.x, uEcho.x) * smoothstep(uEcho.y - 0.5, uEcho.y + 0.5, hit) * (1.0 - smoothstep(uEcho.z - 0.5, uEcho.z + 0.5, hit));
        push += n * f * k; squeeze += f * k;
      }
      if (uFarW.w > 0.0) {
        float q = uFarW.z - dot(g, uFarW.xy) + (vn(g * 0.13 + 3.0) - 0.5) * 6.0 + (vn(g * 0.5) - 0.5) * 1.6, f = front(q, uBand.z, uBand.w) * uFarW.w * (0.7 + 0.6 * vn(g * 0.3 + 40.0));
        push += uFarW.xy * f; squeeze += f * 0.6;
      }
      if (uHaze.w > 0.0) {
        // hot air swims upward (toward the top of the picture) in slow cells
        float m = exp(-dot(g - uHaze.xy, g - uHaze.xy) / (uHaze.z * uHaze.z)) * uHaze.w; vec2 h = g * 1.15 + vec2(0.0, uClock * 3.2);
        push += m * (vec2(vn(h) + 0.5 * vn(h * 2.3 + 5.0), vn(h + 31.0) + 0.5 * vn(h * 2.3 + 47.0)) - 0.75) * 2.0;
      }
      uv = clamp(uv - vec2(push.x, -push.y * uView.z) / (2.0 * uHalf), vec2(0.001), vec2(0.999));
    }
`;
/** A little of the light is gathered where the air is squeezed (only of what is there: black stays black). */
export const AIR_LIGHT = 'c *= 1.0 + clamp(squeeze, -0.4, 0.6) * uGather;';

const _l = {};
/** How the shock state of a script moment looks. One object, filled anew every frame. */
export class Shock {
  constructor() {
    this.air = false;
    this.exposure = 1;
    this.dx = this.dz = 0; // the shake, in tiles
    this.U = { uView: { value: new THREE.Vector4(0, 0, 1, 0) }, uNearW: { value: new THREE.Vector4() }, uFarW: { value: new THREE.Vector4() }, uBand: { value: new THREE.Vector4() }, uEcho: { value: new THREE.Vector4() }, uHaze: { value: new THREE.Vector4() }, uClock: { value: 0 }, uGather: { value: 0.22 } };
    this.eye = {};
    this.near = { x: 0, z: 0, r: 0, k: 0 }; this.late = { line: 0, k: 0 };
    this.F = { x: 0, z: 0, k: 0 };
  }

  /** How hard the fronts are shoving whoever stands at (x, z) now: a direction times a strength, and the strength (0 = nothing). */
  flinch(x, z) {
    const F = this.F, N = this.near, L = this.late;
    F.x = F.z = F.k = 0;
    if (N.k > 0) {
      const dx = x - N.x, dz = z - N.z, d = Math.hypot(dx, dz) || 1, q = (N.r - d) / 27;
      if (q > 0 && q < 1.4) { const k = N.k * Math.min(1, 9 / d) * (1 - Math.exp(-q * 45)) * Math.exp(-q / 0.26); F.x += (dx / d) * k; F.z += (dz / d) * k; F.k += k; }
    }
    if (L.k > 0) {
      const q = (L.line - x * FAR_DIR.x - z * FAR_DIR.y) / BLAST.front.speed;
      if (q > 0 && q < 2.4) { const k = L.k * 0.6 * (1 - Math.exp(-q * 16)) * Math.exp(-q / 0.45); F.x += FAR_DIR.x * k; F.z += FAR_DIR.y * k; F.k += k; }
    }
    return F;
  }

  /** The exposure over the ten seconds, worked out once per setting: a slow follower of the light on the screen. */
  curve(hero, baked, safe) {
    const key = `${baked && hero ? 1 : 0}${safe ? 1 : 0}`;
    if (this.eye[key]) return this.eye[key];
    const n = 1201, dt = BLAST.period / (n - 1), out = new Float32Array(n), E = SHOCK.eye;
    let a = 0; // how far the eye is closed
    for (let i = 0; i < n; i++) {
      const t = i * dt, s = t - BLAST.ignite;
      const fire = s <= 0 ? 0 : baked && hero ? fireLight(_l, hero, t - BLAST.land).up / 340 : Math.exp(-s / 0.9);
      const f = t - BLAST.far, far = f <= 0 ? 0 : smooth(f / 0.12) * Math.exp(-Math.max(0, f - 0.12) / 0.7);
      const want = (Math.min(1, fire) * E.fire + far * E.far) * (safe ? 0.5 : 1);
      a += (want - a) * (1 - Math.exp(-dt / (want > a ? E.down : E.up)));
      out[i] = Math.max(E.least, 1 - a);
    }
    return (this.eye[key] = out);
  }

  /** One heavy push along the way the front runs, swinging back once, with a short tremble on top. q: seconds since it arrived. */
  jolt(q, K, dx, dz, seed) {
    if (q <= 0 || q > 1.6) return;
    const push = K.push * Math.exp(-q / K.fall) * Math.sin(q * K.swing) * 1.35, jit = K.jitter * Math.exp(-q / 0.17) * smooth(q / 0.02);
    const a = Math.sin(q * 71 + seed) * 0.6 + Math.sin(q * 113 + seed * 2.1) * 0.4, b = Math.sin(q * 83 + seed * 3.3) * 0.6 + Math.sin(q * 127 + seed) * 0.4;
    this.dx += dx * push + a * jit; this.dz += dz * push + b * jit;
  }

  /** list: the draw list; hero: the baked fire (or null); cam: the middle of the picture; half: half its size in tiles. */
  sync(list, hero, cam, half, sinTilt) {
    const S = list.stages, U = this.U, safe = !!list.safe, gain = safe ? 0.5 : 1;
    this.air = false; this.exposure = 1; this.dx = this.dz = 0;
    U.uView.value.set(cam.x, cam.y, sinTilt, 0); U.uNearW.value.w = U.uFarW.value.w = U.uHaze.value.w = 0;
    this.near.k = this.late.k = 0; shared.uGustA.value.w = shared.uGustB.value.w = 0;
    if (!S) return;
    let b = null; // the newest blast: its age is the script's clock
    for (const x of list.blasts) if (x.kind === 'thermo' && (!b || x.age < b.age)) b = x;
    if (!b) return;
    const u = b.age + BLAST.land, s = u - BLAST.ignite;
    if (S.cam) {
      const E = this.curve(hero, S.fire, safe), x = (u / BLAST.period) * (E.length - 1), i = Math.floor(x);
      this.exposure = i >= E.length - 1 ? 1 : E[i] + (E[i + 1] - E[i]) * (x - i);
      if (S.shake) {
        const K = SHOCK.shake, vx = cam.x - b.x, vz = cam.y - b.y, d = Math.hypot(vx, vz) || 1, k = (safe ? K.safe : 1) * (list.camera.shake ?? 1);
        this.jolt(s - waveArrival(d), K.near, vx / d, vz / d, 1.3);
        this.jolt(sinceFront(cam.x, cam.y, u), K.far, FAR_DIR.x, FAR_DIR.y, 4.1);
        const cut = Math.min(1, K.most / Math.max(1e-6, Math.hypot(this.dx, this.dz))) * k;
        this.dx *= cut; this.dz *= cut;
      }
    }
    if (!S.air) return;
    // the front pushes grass, monsters and otters as it passes them
    const line = BLAST.front.x * FAR_DIR.x + BLAST.front.y * FAR_DIR.y + BLAST.front.speed * (u - BLAST.front.at);
    if (s > 0 && s < 3) { this.near.x = b.x; this.near.z = b.y; this.near.r = waveRadius(s); this.near.k = 1; shared.uGustA.value.set(b.x, b.y, this.near.r, 1.5); }
    if (u > BLAST.far) { this.late.line = line; this.late.k = 1; shared.uGustB.value.set(FAR_DIR.x, FAR_DIR.y, line, 1.1); }
    U.uClock.value = u;
    U.uBand.value.set(SHOCK.near.width, SHOCK.near.tail, SHOCK.far.width, SHOCK.far.tail);
    U.uEcho.value.set(0, 1, 19, SHOCK.echo);
    if (s > 0 && s < 1.7) U.uNearW.value.set(b.x, b.y, waveRadius(s), SHOCK.near.bend * gain * (1 - smooth((s - 1.0) / 0.7)));
    // the line of the late front, as a distance along its way
    const far = Math.abs(FAR_DIR.x) * half.x + Math.abs(FAR_DIR.y) * half.y + 12, mid = cam.x * FAR_DIR.x + cam.y * FAR_DIR.y;
    if (Math.abs(line - mid) < far) U.uFarW.value.set(FAR_DIR.x, FAR_DIR.y, line, SHOCK.far.bend * gain);
    if (S.fire && hero && s > 0.25) {
      const L = fireLight(_l, hero, b.age), k = Math.min(1, L.up / 60) * smooth((s - 0.25) / 0.6);
      if (k > 0.01) U.uHaze.value.set(b.x + L.x, b.y + L.z - 2.5, 7.5, SHOCK.haze * k);
    }
    this.air = U.uNearW.value.w > 0 || U.uFarW.value.w > 0 || U.uHaze.value.w > 0;
    U.uView.value.w = this.air ? 1 : 0;
  }
}
