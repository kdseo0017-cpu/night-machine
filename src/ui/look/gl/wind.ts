/**
 * The wind of the great blows: one short list of what strikes the air now, which everything that floats reads. A weapon
 * says in its light(), as with `shaft` (gl/veil.ts), where it strikes, how wide and how long ago; whose smoke that moves it
 * does not know. A weapon's own smoke does not feel its own blows: its maker has drawn them already.
 *
 *   burst   a front runs out from a place. It is strongest where it begins and comes later the farther off one stands; it throws
 *           the smoke a little too far, eddies turn behind it, and in the end the smoke comes back, lazily
 *   slit    the same to both sides of a line, very narrow: a clean cut that runs along behind what made it and closes slowly
 *   press   all is drawn in to a place, then beaten down flat and held there until it ends
 *
 * Smoke is moved, not taken away: what lay r tiles from the blow lies sqrt(r2 + a2) tiles from it afterwards, as a gas that
 * cannot be pressed together. No front is round: it has tongues, and it thickens the smoke unevenly. A baked cloud looks up, for
 * every spot of the ground, where its smoke came from (`WIND_BACK`); puffs, trails and sparks are moved themselves (`WIND_ON`).
 * Nothing is stored between two pictures. [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import { GROUND_Y, TILT } from '../dims';
import { style } from './lit';

export const WIND = {
  /** So many blows at most; in light quality the strongest few, without eddies. At most 30: their numbers are packed by fives of bits. */
  most: 20, light: 8,
  /** One baked cloud looks back through so many of them, the strongest there: each costs time on every pixel. */
  each: 4, eachLight: 2,
  /** Tiles a second at which a front runs, seconds in which the smoke gives way to it, how slowly it gets weaker with the distance, and where it ends (its own widths). */
  sound: 15, gives: 0.1, far: 6, ends: 4.5,
  /** The front: how much farther than it stays the smoke is thrown (of the width), and seconds until it swings back. */
  over: 0.34, swings: 0.13,
  /** The eddies behind it: tiles (times the root of the width), seconds. */
  curl: 0.24, turns: 1.7,
  /** Seconds from when to when the smoke comes back, if a weapon says nothing else. */
  back: [0.9, 6.5],
  /** The slit: seconds in which it closes, here sooner and there later; tiles that its sides are torn. */
  shuts: [0.3, 2.7], torn: 0.3,
  /** The press: how far it draws in (share of the way), over how many of its radii, what is left of the height. */
  draws: 0.42, from: 1.9, flat: 0.22,
  /** Of what has no known age: seconds after which a blow no longer moves it. */
  gust: 1.3,
} as const;

const enum Kind { burst, slit, press }
interface Blow {
  kind: Kind;
  owner: number;
  x: number;
  z: number;
  h: number;
  /** Tiles by now; seconds since. */
  wide: number;
  age: number;
  /** The other end of a slit and its height; of a press: how far it has drawn in, and how flat all lies, 0-1. */
  x2: number;
  z2: number;
  h2: number;
  /** Tiles a second at which a slit runs along; of a burst: how strong its front is, 1 = as most. */
  more: number;
  weight: number;
}

const v4s = (): THREE.Vector4[] => Array.from({ length: WIND.most }, () => new THREE.Vector4());
/** Two numbers of four each: place, width, seconds since | other end (or pull and flat), kind + 4 x owner, more. For what is looked at from above the places are where they are seen on the ground. */
export const WIND_UNIFORMS = {
  uWindN: { value: 0 }, uWindFine: { value: 1 },
  uWindA: { value: v4s() }, uWindB: { value: v4s() },
  uWindOnA: { value: v4s() }, uWindOnB: { value: v4s() },
};
const COT = 1 / Math.tan((TILT * Math.PI) / 180);
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const pool: Blow[] = Array.from({ length: 64 }, () => ({ kind: Kind.burst, owner: 0, x: 0, z: 0, h: 0, wide: 0, age: 0, x2: 0, z2: 0, h2: 0, more: 1, weight: 0 }));
let asked = 0;
let now: Blow[] = [];

function ask(kind: Kind, owner: number, x: number, z: number, h: number, wide: number, age: number, x2: number, z2: number, h2: number, more: number, weight: number): void {
  if (wide < 0.02 || age < 0 || weight <= 0 || asked >= pool.length) return;
  Object.assign(pool[asked++] as Blow, { kind, owner, x, z, h, wide, age, x2, z2, h2, more, weight });
}

export const wind = {
  /** Before the lights of a new picture. */
  begin(): void {
    asked = 0;
  },
  /** `wide` = tiles that it shoves the smoke at its middle once it has given way: never more than what is drawn there, or bare ground shows. `back` = seconds from when to when the smoke comes back. `front` = how hard it is thrown at first. */
  burst(owner: number, x: number, z: number, wide: number, age: number, { h = GROUND_Y, back = WIND.back as readonly [number, number], front = 1 } = {}): void {
    const left = 1 - smooth(back[0], back[1], age);
    ask(Kind.burst, owner, x, z, h, wide * left, age, 0, 0, 0, front, wide * left * (1 + 2 * Math.exp(-age)));
  },
  /** Air that goes on blowing from a place, like that before a muzzle: `wide` follows it, slowly. */
  blows(owner: number, x: number, z: number, wide: number, h: number): void {
    ask(Kind.burst, owner, x, z, h, wide, 0.4, 0, 0, 0, 0, wide);
  },
  /** From one end to the other at `speed` tiles a second; `half` = half its width. */
  slit(owner: number, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, half: number, age: number, speed: number): void {
    const last = WIND.shuts[1] * 1.45 + Math.hypot(b.x - a.x, b.z - a.z) / speed;
    if (age < last) ask(Kind.slit, owner, a.x, a.z, a.y, half, age, b.x, b.z, b.y, speed, 4);
  },
  /** `pull` = how far it has drawn all in, `flat` = how flat it lies, both 0-1 and never in jumps. */
  press(owner: number, x: number, z: number, radius: number, pull: number, flat: number): void {
    ask(Kind.press, owner, x, z, GROUND_Y, radius, 0.4, pull, flat, 0, 0, pull + flat > 0.002 ? 5 : 0);
  },
  /** All have said it: the strongest win a place, the newest first, for what it moved had been moved by those before it. */
  end(light: boolean): void {
    const most = light ? WIND.light : WIND.most;
    now = pool.slice(0, asked).sort((a, b) => b.weight - a.weight);
    // The weakest of too many fades, so that none is gone at once.
    const least = now.length > most ? (now[most] as Blow).weight : 0;
    now = now.slice(0, most).sort((a, b) => a.age - b.age);
    const { uWindN, uWindFine, uWindA, uWindB, uWindOnA, uWindOnB } = WIND_UNIFORMS;
    uWindN.value = now.length;
    uWindFine.value = light ? 0 : 1;
    for (let i = 0; i < now.length; i++) {
      const b = now[i] as Blow, press = b.kind === Kind.press, code = b.kind + 4 * b.owner;
      if (least > 0) b.wide *= Math.min(1, (b.weight - least) / (0.35 * least));
      (uWindOnA.value[i] as THREE.Vector4).set(b.x, b.z, b.wide, b.age);
      (uWindOnB.value[i] as THREE.Vector4).set(b.x2, b.z2, code, b.more);
      (uWindA.value[i] as THREE.Vector4).set(b.x, b.z - (b.h - GROUND_Y) * COT, b.wide, b.age);
      (uWindB.value[i] as THREE.Vector4).set(b.x2, press ? b.z2 : b.z2 - (b.h2 - GROUND_Y) * COT, code, b.more);
    }
  },
  /** What blew in the last picture, for what works out its air by itself (fx/haze.ts). */
  each(but: number, take: (b: Readonly<Pick<Blow, 'x' | 'z' | 'x2' | 'z2' | 'wide' | 'age'>>, line: boolean) => void): void {
    for (const b of now) if (b.owner !== but && b.kind !== Kind.press && b.more > 0) take(b, b.kind === Kind.slit);
  },
};

/** Whose this is, by the scene it lies in (fx.ts, `invite`); 0 = the game's own. */
function ownerOf(o: THREE.Object3D | null): number {
  for (; o; o = o.parent) if (o.userData.owner !== undefined) return o.userData.owner as number;
  return 0;
}

/** Whether there is any wind: the game has no weapons on trial, and carries none of it. */
export const windy = (): boolean => style.lines;

/** The shader of this mesh reads the wind (`WIND_BACK` or `WIND_ON`): it gets the numbers for it, and `uWindOwner`. Gives back whose it is, for `windOn`. */
export function feels(mesh: THREE.Mesh): { readonly owner: number } {
  const of = { value: ownerOf(mesh) };
  Object.assign((mesh.material as THREE.ShaderMaterial).uniforms, WIND_UNIFORMS, { uWindOwner: of });
  return { get owner() { return of.value; } };
}

/** Which blows reach a cloud of that size that began `since` seconds ago (their numbers from 1 on, the newest lowest, five bits each; below 0 = it streams on and is always fresh), and by how many tiles they may widen it. */
export function windOn(owner: number, x: number, z: number, half: number, since: number, out: { bits: number; wider: number }): void {
  out.bits = 0;
  out.wider = 0;
  const most = WIND_UNIFORMS.uWindFine.value > 0 ? WIND.each : WIND.eachLight;
  let n = 0;
  for (let i = 0; i < now.length; i++) {
    const b = now[i] as Blow, { press, slit } = { press: b.kind === Kind.press, slit: b.kind === Kind.slit };
    if (b.owner === owner || (since < 0 ? !press && b.more > 0 && b.age > 4 * WIND.gust : since < b.age + 0.06)) continue;
    let [dx, dz] = [x - b.x, z - b.z];
    if (slit) {
      const [ex, ez] = [b.x2 - b.x, b.z2 - b.z], u = Math.max(0, Math.min(1, (dx * ex + dz * ez) / Math.max(1e-6, ex * ex + ez * ez)));
      dx -= ex * u;
      dz -= ez * u;
    }
    const away = Math.max(0, Math.hypot(dx, dz) - half), wide = b.wide;
    if (away > (slit ? 2 : press ? wide * WIND.from : wide * WIND.ends + 0.5)) continue;
    // How much of the cloud it moves, and how far.
    const k = slit || press ? 100 : (wide * wide * Math.exp(-(away * away) / (wide * wide * WIND.far))) / (away + 0.5 * wide);
    if (k < 0.02) continue;
    let at = n;
    while (at > 0 && (strong[at - 1] as number) < k) at--;
    if (at >= most) continue;
    for (let q = Math.min(n, most - 1); q > at; q--) {
      strong[q] = strong[q - 1] as number;
      which[q] = which[q - 1] as number;
      widens[q] = widens[q - 1] as number;
    }
    strong[at] = k;
    which[at] = i;
    widens[at] = slit ? wide + 0.3 : press ? 0.2 * wide : Math.hypot(away, wide * 1.35) - away + (WIND.over * wide + WIND.curl * Math.sqrt(wide)) * Math.exp(-away / (1.5 * wide + 0.1));
    n = Math.min(most, n + 1);
  }
  found = n;
  for (let q = 0; q < n; q++) {
    const by = widens[q] as number;
    out.wider = Math.max(out.wider, by) + 0.12 * by;
  }
  // The newest is undone first.
  for (let last = now.length, q = 0; q < n; q++) {
    let old = -1;
    for (let k = 0; k < n; k++) if ((which[k] as number) < last && (which[k] as number) > old) old = which[k] as number;
    out.bits = out.bits * 32 + old + 1;
    last = old;
  }
}
const strong: number[] = [], which: number[] = [], widens: number[] = [];
let found = 0;

const box = { x0: 0, x1: 0, y0: 0, y1: 0, bits: 0 };
const grown = { bits: 0, wider: 0 };
/**
 * The same for a baked cloud: the rectangle of its picture (in its own tiles, seen from above, turned by `turn`, -1 = mirrored)
 * grows only to where the blows shove it, by as much as they do. Every tile more is painted for nothing, and dear.
 */
export function windBox(owner: number, x: number, z: number, scale: number, turn: number, mirror: number, since: number, x0: number, x1: number, y0: number, y1: number): Readonly<typeof box> {
  const c = Math.cos(turn), s = Math.sin(turn), SN = Math.sin((TILT * Math.PI) / 180);
  const mx = ((x0 + x1) / 2) * mirror, my = (y0 + y1) / 2;
  windOn(owner, x + (mx * c - my * s) * scale, z + ((mx * s + my * c) * scale) / SN, (Math.hypot(x1 - x0, y1 - y0) / 2) * scale, since, grown);
  Object.assign(box, { x0, x1, y0, y1, bits: grown.bits });
  if (grown.bits === 0) return box;
  const by = [0, 0, 0, 0];
  for (let q = 0; q < found; q++) {
    const b = now[which[q] as number] as Blow, { wide } = b;
    if (b.kind !== Kind.burst) {
      for (let k = 0; k < 4; k++) by[k] = (by[k] as number) + (widens[q] as number) ** 2;
      continue;
    }
    const ox = (b.x - x) / scale, oy = ((b.z - (b.h - GROUND_Y) * COT - z) * SN) / scale;
    const px = (ox * c + oy * s) * mirror, py = oy * c - ox * s;
    const near = (v: number, lo: number, hi: number): number => Math.max(0, lo - v, v - hi);
    // How far the edge stands off the blow (below 0: the blow lies beyond it and shoves the other way), and how far aside of it.
    const edge = [px - x0, x1 - px, py - y0, y1 - py], aside = [near(py, y0, y1), near(py, y0, y1), near(px, x0, x1), near(px, x0, x1)];
    for (let k = 0; k < 4; k++) {
      const out = (edge[k] as number) * scale, r = Math.hypot(out, (aside[k] as number) * scale), a = wide * 1.35;
      const t = Math.max(0, b.age - Math.max(0, r - a) / WIND.sound), swing = t / WIND.swings;
      const thrown = b.more * WIND.over * 1.6 * wide * (swing < 1.5 ? 1 : swing * Math.exp(1 - swing)) * Math.exp(-Math.max(0, r - a) / (1.5 * wide + 0.1));
      const shoved = Math.sqrt(r * r + a * a * Math.exp(-(r * r) / (wide * wide * WIND.far))) - r + thrown;
      const turned = b.more > 0 ? WIND.curl * Math.sqrt(wide) * Math.exp(-t / WIND.turns - (r * r) / (wide * wide * 3.2)) : 0;
      by[k] = (by[k] as number) + (Math.max(0, r > 1e-3 ? out / r : 1) * shoved + turned) ** 2;
    }
  }
  const [l, r, d, u] = by.map((v) => (1.1 * Math.sqrt(v)) / scale) as [number, number, number, number];
  box.x0 -= l;
  box.x1 += r;
  box.y0 -= d;
  box.y1 += u;
  return box;
}

const PARS = (list: string): string => /* glsl */ `
  uniform int uWindN; uniform float uWindFine; uniform float uWindOwner; uniform vec4 ${list}A[${WIND.most}]; uniform vec4 ${list}B[${WIND.most}];
  float nmWindHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nmWindSoft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nmWindHash(i), nmWindHash(i + vec2(1.0, 0.0)), f.x), mix(nmWindHash(i + vec2(0.0, 1.0)), nmWindHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  /** Of a front at distance r from its middle, t seconds after it got there: how far the smoke has given way (0-1), how far it swings on, how much it turns. */
  vec3 nmWindAt(float t) {
    t = max(t, 0.0); float s = t / ${WIND.swings.toFixed(3)};
    return vec3(1.0 - exp(-t / ${WIND.gives.toFixed(3)}), s * exp(1.0 - s), smoothstep(0.0, 0.3, t) * exp(-t / ${WIND.turns.toFixed(2)}));
  }
  /** No blow is round: in some directions it reaches further, and its edge is ragged. */
  float nmWindTongue(vec2 at, vec2 to, vec2 d) { return 0.66 + 0.46 * nmWindSoft(to * 1.5 + at * 3.1) + 0.24 * nmWindSoft(to * 4.3 + at.yx * 1.7 + d * 0.6); }
  /** Eddies: neighbours turn alike, for they hang in the same air. */
  vec2 nmWindCurl(vec2 p, float wide, float t) {
    float k = 1.1 / sqrt(wide + 0.15); vec2 q = p * k;
    return (vec2(nmWindSoft(q + vec2(3.0, 0.5 * t)), nmWindSoft(q + vec2(41.0 - 0.5 * t, 7.0))) + 0.3 * vec2(nmWindSoft(q * 2.3 + 11.0), nmWindSoft(q * 2.3 + 29.0)) - 0.65) * ${(2 * WIND.curl).toFixed(2)} * sqrt(wide);
  }
  /** How wide the slit is there: it closes, here sooner and there later. */
  float nmWindSlit(float wide, float along, float t, vec2 at) {
    float n = nmWindSoft(vec2(along * 0.55, at.x * 3.0)), m = nmWindSoft(vec2(along * 2.1, at.y * 5.0));
    return wide * (1.0 - ${WIND.torn.toFixed(2)} * m) * (1.0 - smoothstep(${WIND.shuts[0].toFixed(2)}, ${WIND.shuts[1].toFixed(2)}, t * (0.7 + 0.75 * n)));
  }`;

/** Fragment: where the smoke seen at place w of the ground came from. `thick` = times that much of it is there now, `flatly` = 0-1, how flat it lies. */
export const WIND_BACK = /* glsl */ `${PARS('uWind')}
  void nmWindThick(inout vec3 c, inout float a, float thick) {
    if (thick > 1.0) { float dense = 1.0 - pow(1.0 - min(a, 0.999), thick); c *= dense / max(a, 1e-3); a = dense; } else { c *= thick; a *= thick; }
  }
  /**
   * gusts = it streams and is always fresh: only a fresh blow moves it. A cloud may be stretched, never folded over
   * itself: folds look like stirred paint. So whatever is uneven here is small beside its own length.
   */
  vec2 nmWindFrom(vec2 w, int bits, bool gusts, inout float thick, out float flatly) {
    flatly = 0.0; float wild = 0.0, wide = 0.0, since = 0.0, ragged = nmWindSoft(w * 1.3 + 3.0);
    for (int j = 0; j < ${WIND.each}; j++) {
      int i = (bits & 31) - 1; if (i < 0) break;
      bits >>= 5;
      vec4 b = uWindA[i], e = uWindB[i]; float kind = mod(e.z, 4.0), left = 1.0; vec2 seen = w;
      if (kind > 1.5) {
        // drawn in: what is seen here lay farther out; then it is beaten flat and runs out a little
        vec2 d = w - b.xy; float r = length(d), R = b.z * ${WIND.from.toFixed(2)}, on = 1.0 - smoothstep(0.25 * R, R, r); if (on <= 0.0) continue;
        float ragged = 0.75 + 0.5 * nmWindSoft(d / max(r, 1e-3) * 1.9 + b.xy * 2.3), in1 = e.x * ${WIND.draws.toFixed(2)} * ragged, down = e.y * (1.0 - smoothstep(0.8, 1.12, r / b.z * (0.85 + 0.3 * ragged - 0.15)));
        w = b.xy + d * (1.0 + on * in1 * 1.6 - 0.14 * down * on);
        thick *= 1.0 + 1.1 * on * in1; flatly = max(flatly, down);
        continue;
      }
      vec2 line = kind > 0.5 ? e.xy - b.xy : vec2(0.0), d = w - b.xy; float along = kind > 0.5 ? clamp(dot(d, line) / max(dot(line, line), 1e-4), 0.0, 1.0) : 0.0;
      d -= line * along; float r = length(d); vec2 to = r > 1e-3 ? d / r : vec2(1.0, 0.0);
      if (kind > 0.5) {
        along *= length(line);
        float t = b.w - along / e.w; if (t <= 0.0 || r > 2.2) continue;
        if (gusts) left = exp(-max(t - 0.25, 0.0) / GUST); if (left < 0.01) continue;
        float a = nmWindSlit(b.z, along, t, b.xy) * (1.0 - exp(-t / 0.03)) * left; vec3 g = nmWindAt(t - r / ${WIND.sound.toFixed(1)});
        float from = r - a * exp(-r * r / (9.0 * b.z * b.z)) - 0.16 * g.y * exp(-r / 0.7);
        thick *= smoothstep(0.0, 0.16, from) * (1.0 + 0.3 * smoothstep(0.35, 0.0, abs(r - a - 0.12)) * exp(-t / 0.8));
        w = b.xy + line * along / max(length(line), 1e-3) + to * max(from, 0.0);
        if (uWindFine > 0.5) w += nmWindCurl(w, 0.3, t) * 0.75 * g.z * exp(-r / 0.8) * smoothstep(0.0, 0.3, from);
        continue;
      }
      float z = b.z, r2 = r * r; if (r > z * ${WIND.ends.toFixed(2)} + 0.5) continue;
      if (gusts && e.w > 0.0) left = exp(-max(b.w - 0.25, 0.0) / GUST); if (left < 0.01) continue;
      float tongue = 0.84 + 0.17 * sin(dot(to, vec2(2.9, 1.7)) + b.x * 3.1) + 0.14 * sin(dot(to, vec2(-3.7, 5.3)) + b.y * 5.7) + 0.07 * sin(dot(to, vec2(9.1, -6.7)) + b.x * 7.3) + 0.4 * (ragged - 0.5) * min(1.0, 1.0 / z), a = z * tongue * left;
      vec3 g = nmWindAt(b.w - max(r - a, 0.0) / ${WIND.sound.toFixed(1)});
      a *= g.x; float a2 = a * a, fall = exp(-r2 / (z * z * ${WIND.far.toFixed(2)})), from = r2 - a2 * fall;
      // what lay close to the blow is drawn out thin along the rim: there it is torn to tufts, or one would see a smooth ring
      float tuft = 0.68 * nmWindSoft(w * 0.9 + b.yx) + 0.32 * nmWindSoft(w * 2.4 + 17.0), hole = 1.0 - smoothstep(-0.1, 0.62, from / max(a2, 1e-4) - 1.3 * max(tuft - 0.25, 0.0)), rolls = smoothstep(0.7, 4.2, b.w);
      // as it cannot be pressed together it hardly thickens; only in the front, and unevenly
      thick *= mix(1.0 - hole, 1.0, 0.85 * rolls) * (1.0 + 0.9 * g.y * e.w * (tongue - 0.6) * exp(-max(r - a, 0.0) / (0.8 * z + 0.1)) * step(a2, r2));
      float s = sqrt(max(from, 0.0)) - ${WIND.over.toFixed(2)} * e.w * z * g.y * (2.0 * tongue - 1.0) * exp(-max(r - a, 0.0) / (1.5 * z + 0.1));
      vec2 was = b.xy + to * max(s, 0.85 * rolls * hole * r);
      // the eddies of all blows are one: that of the strongest here
      float turns = g.z * left * step(0.01, e.w) * exp(-r2 / (z * z * 3.2)); if (turns * z > wild * wide) { wild = turns; wide = z; since = b.w; }
      w = mix(seen, was, left);
    }
    if (uWindFine > 0.5 && wild > 0.02) w += nmWindCurl(w, wide, since) * wild;
    return w;
  }`.replaceAll('GUST', WIND.gust.toFixed(2));

/** Vertex: moves a spot of smoke or a spark. `since` = seconds since it began, below 0 = nobody knows: then only a fresh blow moves it. Gives back how much of it is left where a strip is torn. */
export const WIND_ON = /* glsl */ `${PARS('uWindOn')}
  float nmWindOn(inout vec3 p, float since, float owner) {
    float left = 1.0;
    for (int i = uWindN - 1; i >= 0; i--) {
      vec4 b = uWindOnA[i], e = uWindOnB[i]; float kind = mod(e.z, 4.0); if (abs(floor(e.z / 4.0 + 0.01) - owner) < 0.5) continue;
      float up = max(p.y - ${GROUND_Y.toFixed(2)}, 0.0), k = since < 0.0 ? exp(-max(b.w - 0.25, 0.0) / ${WIND.gust.toFixed(2)}) : smoothstep(0.0, 0.12, since - b.w);
      if (kind > 1.5) {
        vec2 d = p.xz - b.xy; float r = length(d), R = b.z * ${WIND.from.toFixed(2)}, on = 1.0 - smoothstep(0.25 * R, R, r); if (on <= 0.0) continue;
        float down = e.y * (1.0 - smoothstep(0.85, 1.15, r / b.z));
        p.xz = b.xy + d * (1.0 - on * e.x * ${WIND.draws.toFixed(2)} + 0.12 * down); p.y -= up * down * ${(1 - WIND.flat).toFixed(2)};
        continue;
      }
      if (k <= 0.01) continue;
      vec2 line = kind > 0.5 ? e.xy - b.xy : vec2(0.0), d = p.xz - b.xy; float along = kind > 0.5 ? clamp(dot(d, line) / max(dot(line, line), 1e-4), 0.0, 1.0) : 0.0;
      d -= line * along; float r = length(d), z = b.z; vec2 to = r > 0.03 ? d / r : normalize(vec2(sin(float(i) * 9.0 + p.y * 7.0), cos(float(i) * 5.0 + p.y * 11.0)));
      if (kind > 0.5) {
        along *= length(line); float t = b.w - along / e.w; if (t <= 0.0 || r > 2.2) continue;
        vec3 g = nmWindAt(t - r / ${WIND.sound.toFixed(1)});
        float a = nmWindSlit(z, along, t, b.xy) * k;
        left *= mix(1.0, smoothstep(0.2, 1.0, r / max(a, 1e-3)), step(0.02, a));
        p.xz += to * (a * exp(-r * r / (9.0 * z * z)) + 0.16 * k * g.y * exp(-r / 0.7)) + nmWindCurl(p.xz, 0.3, t) * 0.75 * k * g.z * exp(-r / 0.8) * uWindFine;
        continue;
      }
      if (r > z * ${WIND.ends.toFixed(2)} + 0.5) continue;
      float tongue = nmWindTongue(b.xy, to, d), low = exp(-up * 0.25) * k, a = z * tongue; vec3 g = nmWindAt(b.w - max(r - a, 0.0) / ${WIND.sound.toFixed(1)});
      a *= g.x * low; left *= smoothstep(0.1, 1.0, (r + 0.02) / max(a, 1e-3));
      vec2 on = nmWindCurl(p.xz, z, b.w) * g.z * step(0.01, e.w) * exp(-r * r / (z * z * 3.2)) * low * uWindFine;
      p.xz = b.xy + to * (sqrt(r * r + a * a * exp(-r * r / (z * z * ${WIND.far.toFixed(2)}))) + ${WIND.over.toFixed(2)} * e.w * z * g.y * low * (2.0 * tongue - 1.0) * exp(-max(r - a, 0.0) / (1.5 * z + 0.1))) - on;
      p.y += 0.12 * z * g.y * e.w * low;
    }
    return left;
  }`;
