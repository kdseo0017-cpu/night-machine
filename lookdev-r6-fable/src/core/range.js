// Shapes of the firing range that the stage (who gets hit, when) and the view (where things are drawn) must
// agree on: flight paths, the thermobaric round's four beats, the beam's sweep. Plain functions of time; no state.
// Everything here is a look-dev test value, not a game rule.
import { WALL_H, GROUND_Y } from './layout.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

/** Rocket artillery. */
export const MLRS = {
  tubes: 12, loadEach: 1.0, // the director: one second to load each rocket
  raise: 0.7, settle: 0.4, lower: 0.5, // the pod tips up before a salvo and comes level again to be loaded
  elev: 0.5, // pod elevation while firing (radians)
  muzzleH: WALL_H + 0.78, muzzleOut: 0.42,
  blast: 1.7, graze: 2.7, // full damage inside `blast` tiles, half out to `graze`
  smoke: 2.6, // how long a rocket's smoke trail hangs
  back: 6.2, // length of the backblast behind the pod, in tiles (the pod itself is 0.9 long)
};
/** Where a rocket is at share u of its flight: a low fast arc. A guided rocket bends toward (x2, y2) from share `bend` on. */
export function rocketPos(out, r, u) {
  let x1 = r.x1, y1 = r.y1;
  if (r.bend >= 0 && u > r.bend) { const k = smooth((u - r.bend) / (1 - r.bend)); x1 += (r.x2 - x1) * k; y1 += (r.y2 - y1) * k; }
  const v = u * (0.55 + 0.45 * u); // it leaves on its motor and gathers speed
  out[0] = r.x0 + (x1 - r.x0) * v;
  out[1] = r.h0 + (r.h1 - r.h0) * v + 4 * r.peak * v * (1 - v);
  out[2] = r.y0 + (y1 - r.y0) * v;
  return out;
}

/** The thermobaric round. Times are seconds after the shell lands. */
export const THERMO = {
  load: 10, flight: 1.5, peak: 6.5, muzzleH: WALL_H + 0.95,
  ignite: 0.9, // impact -> the fuel cloud spreads for this long -> ignition
  cloudR: 5.2, domeR: 5.5, domeH: 3.4, burn: 1.25, // the dome of fire: radius, height, how long it burns at full size
  ringTo: 15.5, ringKill: 9.5, // the pressure ring runs out to ringTo; it hurts out to ringKill
};
/** Radius of the pressure ring `s` seconds after ignition: it starts at the dome's edge, fast, and slows down. */
export const ringRadius = (s) => (s <= 0 ? 0 : THERMO.domeR + (THERMO.ringTo - THERMO.domeR) * (1 - Math.exp(-s * 2.3)));
/** Where a lobbed shell is at share u of its flight. */
export function lobPos(out, sh, u, h0, peak) {
  out[0] = sh.x0 + (sh.x1 - sh.x0) * u;
  out[1] = h0 + (GROUND_Y - h0) * u + 4 * peak * u * (1 - u);
  out[2] = sh.y0 + (sh.y1 - sh.y0) * u;
  return out;
}

/** The railgun: a flat line that slopes down very slowly; what stands under it dies with it. */
export const RAIL = { length: 46, muzzleH: WALL_H + 0.44, endH: GROUND_Y + 0.3, width: 0.5, glow: 0.45, muzzleOut: 0.62 };

/** The white beam: it charges, then its hot spot on the ground sweeps an arc around the emitter. */
export const BEAM = {
  charge: 9, rest: 1.0, radius: 9, rate: 0.32, maxArc: 2.1, // arc = rate x sweep seconds, at most maxArc radians
  emitterH: WALL_H + 0.66, emitterOut: 0.36, spot: 0.8, low: 0.4, // kills within `spot` of the hot spot and under the low last share of the beam
  cool: 13, // the molten line cools to ash in this many seconds
};
export const beamArc = (sweep) => Math.min(BEAM.maxArc, BEAM.rate * sweep);
/** The beam's level 0..1 at share u of a sweep that lasts `sweep` seconds: it comes up quickly and dies a little slower. */
export const beamLevel = (u, sweep) => clamp01((u * sweep) / 0.18) * clamp01(((1 - u) * sweep) / 0.3);

/** The rotary cannon. */
export const ROTARY = { spinUp: 0.3, rate: 20, burst: 3.4, rest: 1.6, range: 11, muzzleH: WALL_H + 0.42, muzzleOut: 0.66, casing: 1.3, tracerEvery: 2 };
