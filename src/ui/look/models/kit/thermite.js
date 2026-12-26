// The thermite gun, on trial (tools/range/packs/thermite.ts), 2 x 2 tiles on a block of wall. Forward is +x.
// A low-pressure mortar on an armoured turntable: a barrel half as long as a cannon's and far thicker, ribbed because it
// throws what burns, two recoil cylinders beside it, and behind it an open rack with three canisters.
//   state: { x, y, z, yaw, load: 0..1, since: seconds since it fired, aim: turn against yaw, next: which canister, 0..2 }
import { clamp01, lerp, Mesher, own, Rig, RigSet, slots, smooth, TAU, tone } from './kit.js';

const DOWN = -1.0;
/** The barrel: where it hangs, how steeply it stands, its length from there to the mouth, its bore; how far it slides back. */
export const TUBE = { at: [-0.02, 0.52, 0], lean: 0.88, mouth: 0.98, bore: 0.245, recoil: 0.42 };
/** The rack: where the middle canister lies, how far apart they lie, and how the tray slopes toward the breech. */
const RACK = { x: -0.965, y: 0.47, apart: 0.42, lean: -0.1 };
const CAN = { r: 0.192, long: 0.64 };

function colours() {
  const C = slots('thermobaric');
  return {
    bed: tone(C.frame, 0.95), bedTop: tone(C.metal, 0.46), plate: tone(C.frame, 1.12), plateTop: tone(C.metal, 0.62), edge: tone(C.metal, 0.86), dark: tone(C.dark, 0.6), hole: tone(C.dark, 0.1),
    iron: tone(C.metal, 0.5), rib: tone(C.metal, 0.66), light: tone(C.metal, 0.84), rod: tone(C.light, 1.15),
    // Fired clay, and the iron next to it: tarnished by heat, copper into grey.
    clay: own('#d2c9b8', 0.82, 0), clayIn: own('#4a3b32', 0.9, 0), tarnish: own('#5d4c44', 0.62, 0.4), blued: own('#4f4e54', 0.5, 0.5),
    can: own('#4a4e53', 0.5, 0.4), canEnd: own('#80858a', 0.42, 0.5), ring: own('#e8dc98', 0.6, 0), cap: own('#212326', 0.6, 0.35),
  };
}
const eight = (a, b, k) => [[a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k], [-a + k, -b], [a - k, -b]];

/** One canister lying along +x, its foot at the origin. */
function canister(m, C) {
  const R = CAN.r, L = CAN.long;
  m.at(0, 0, 0, 0, () => m.lathe(0, 0, 0, [
    [0, 0, 1], [R * 0.55, 0, 1], [R * 0.6, 0.02, 1], [R * 0.92, 0.02, 1], [R, 0.05, 1], [R, 0.13, 1], [R + 0.004, 0.13, 1], [R + 0.004, 0.17, 1], [R, 0.17, 1],
    [R, L - 0.2, 1], [R + 0.004, L - 0.2, 1], [R + 0.004, L - 0.16, 1], [R, L - 0.16, 1], [R, L - 0.05, 1], [R * 0.86, L - 0.015, 1], [R * 0.5, L - 0.01, 1], [R * 0.45, L + 0.02, 1], [0, L + 0.02],
  ], 26, C.can, { paintFn: (i) => (i < 4 ? C.canEnd : i === 6 || i === 10 || i === 5 || i === 9 ? (i === 6 || i === 10 ? C.ring : C.can) : i >= 14 ? C.cap : i === 13 ? C.canEnd : C.can) }), 0, -TAU / 4);
}

function gun(cap) {
  const m = new Mesher(), C = colours(), [tx, ty] = TUBE.at;
  m.prism(eight(0.955, 0.955, 0.3), DOWN, 0.1, C.bed, { bevel: 0.05, top: C.bedTop });
  // The ring it turns on.
  m.lathe(0, 0, 0, [[0.93, 0.09, 1], [0.93, 0.15, 1], [0.89, 0.18, 1], [0.8, 0.18, 1]], 40, C.edge);
  m.part('table', 0, 0, 0, () => {
    // An angular plate, cut to a blunt wedge in front, open behind where the rack is.
    m.prism([[0.86, -0.34], [0.86, 0.34], [0.5, 0.8], [-0.5, 0.86], [-0.9, 0.6], [-0.9, -0.6], [-0.5, -0.86], [0.5, -0.8]], 0.16, 0.3, C.plate, { bevel: 0.04, top: C.plateTop });
    for (const s of [-1, 1]) {
      // Two cheeks of thick plate, sloped fore and aft, that carry the trunnions.
      m.at(0, 0, s * 0.6, 0, () => {
        const side = [[-0.42, 0.29], [-0.28, 0.62], [0.1, 0.76], [0.3, 0.68], [0.62, 0.29]], w = 0.075;
        for (const z of [-w, w]) { const pts = side.map(([x, y]) => [x, y, z]); m.fan(z > 0 ? pts.slice().reverse() : pts, C.plate); }
        for (let i = 0; i < side.length - 1; i++) { const [a, b] = [side[i], side[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); m.quad([a[0], a[1], w], [b[0], b[1], w], [b[0], b[1], -w], [a[0], a[1], -w], [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0], C.light); }
      });
      m.cyl(tx, ty, s * 0.7, 0.13, 0.12, 16, C.edge, { axis: 'z', bevel: 0.025, capStart: true });
      for (const [x, z] of [[0.66, 0.44], [-0.62, 0.72]]) m.cyl(x, 0.31, s * z, 0.045, 0.04, 8, C.dark, { bevel: 0.01 });
    }
    // The rack: a tray of rails, open to the sky, with a stop at its end.
    m.at(RACK.x, RACK.y, 0, 0, () => {
      for (const k of [-1.5, -0.5, 0.5, 1.5]) m.box(0.28, -0.13, k * RACK.apart, 0.62, 0.13, 0.05, C.light, { bevel: 0.012, bottom: true });
      m.box(-0.045, -0.06, 0, 0.06, 0.24, 3 * RACK.apart + 0.06, C.edge, { bevel: 0.015, bottom: true });
      m.box(0.28, -0.21, 0, 0.5, 0.05, 3 * RACK.apart, C.hole, { bevel: 0.01, bottom: true });
    }, 0, RACK.lean);
    for (const s of [-1, 1]) m.box(-0.74, 0.33, s * 0.42, 0.34, 0.16, 0.08, C.dark, { bevel: 0.015 });
  });
  m.part('cradle', tx, ty, 0, () => m.at(tx, ty, 0, 0, () => {
    // The sleeve the barrel slides in, and beside it the two great recoil cylinders.
    m.box(0.02, 0, 0, 0.3, 0.46, 0.98, C.dark, { bevel: 0.05, bottom: true });
    for (const s of [-1, 1]) {
      m.cyl(0.08, 0.03, s * 0.455, 0.092, 0.74, 16, C.light, { axis: 'x', bevel: 0.025, capStart: true });
      for (const x of [-0.24, 0.1, 0.4]) m.cyl(x, 0.03, s * 0.455, 0.106, 0.05, 16, C.iron, { axis: 'x', bevel: 0.01, capStart: true });
    }
  }, 0, TUBE.lean), 'table');
  m.part('barrel', tx, ty, 0, () => m.at(tx, ty, 0, 0, () => {
    const M = TUBE.mouth, B = TUBE.bore, lines = [[0.2, -0.42, 1], [0.31, -0.42, 1], [0.345, -0.38, 1], [0.345, -0.14, 1], [0.31, -0.1, 1]];
    // Thick ribs carry the heat off.
    const ribs = 6, from = 0.17, step = 0.096;
    lines.push([0.31, from - 0.02, 1]);
    for (let i = 0; i < ribs; i++) { const y = from + i * step; lines.push([0.312, y, 1], [0.402 - i * 0.004, y + 0.006, 1], [0.402 - i * 0.004, y + 0.05, 1], [0.312, y + 0.056, 1]); }
    lines.push([0.315, M - 0.2, 1], [0.352, M - 0.19, 1], [0.356, M - 0.1, 1]);
    m.at(0, 0, 0, 0, () => {
      const n = lines.length;
      m.lathe(0, 0, 0, lines, 34, C.iron, { paintFn: (i) => (i >= n - 2 ? C.tarnish : i >= n - 3 ? C.blued : i >= 6 && (i - 6) % 4 === 1 ? C.rib : C.iron) });
      // The mouth: a ring of fired clay in a collar of tarnished iron.
      m.lathe(0, 0, 0, [[0.356, M - 0.1, 1], [0.35, M - 0.03, 1], [0.325, M - 0.02, 1], [0.32, M, 1], [B + 0.012, M, 1], [B, M - 0.03, 1], [B, M - 0.12, 1]], 34, C.clay, { paintFn: (i) => (i < 2 ? C.tarnish : i < 5 ? C.clay : C.clayIn) });
      m.lathe(0, 0, 0, [[B, M - 0.12, 1], [B, 0.1, 1], [0, 0.1]], 28, C.hole);
      m.fan(Array.from({ length: 18 }, (_, i) => [Math.cos((i / 18) * TAU) * 0.205, -0.421, Math.sin((i / 18) * TAU) * 0.205]), C.hole);
    }, 0, -TAU / 4);
    // The yoke at the mouth's end that the pistons pull at.
    for (const s of [-1, 1]) {
      m.box(0.66, 0.03, s * 0.42, 0.09, 0.16, 0.24, C.edge, { bevel: 0.025, bottom: true });
      m.cyl(0.5, 0.03, s * 0.455, 0.046, 0.36, 12, C.rod, { axis: 'x', bevel: 0.008, capStart: true });
    }
  }, 0, TUBE.lean), 'cradle');
  // The breech block swings down for the canister.
  m.part('block', tx, ty, 0, () => m.at(tx, ty, 0, 0, () => {
    m.box(-0.47, 0, 0, 0.1, 0.42, 0.5, C.light, { bevel: 0.03, bottom: true });
    m.box(-0.52, 0, 0, 0.05, 0.1, 0.62, C.edge, { bevel: 0.015, bottom: true });
  }, 0, TUBE.lean), 'barrel');
  for (const i of [0, 1, 2]) m.part(`can${i}`, RACK.x, RACK.y, (i - 1) * RACK.apart, () => m.at(RACK.x, RACK.y, (i - 1) * RACK.apart, 0, () => canister(m, C), 0, RACK.lean), 'table');
  return new Rig('thermiteGun', m, { cap });
}
function flying(cap) {
  const m = new Mesher(), C = colours();
  m.at(-CAN.long / 2, 0, 0, 0, () => canister(m, C));
  return new Rig('thermiteCan', m, { cap });
}
/** A torn piece of a canister's skin. */
function shard(cap) {
  const m = new Mesher(), C = colours(), n = 5, R = CAN.r, half = 0.16;
  for (let i = 0; i < n; i++) {
    const a = (i / n - 0.5) * 1.9, b = ((i + 1) / n - 0.5) * 1.9, e = (k) => half * (0.7 + 0.5 * Math.abs(Math.sin(k * 5.1)));
    const p = (t, x, r) => [x, Math.cos(t) * r - R * 0.7, Math.sin(t) * r];
    for (const [r, s] of [[R, 1], [R - 0.02, -1]]) {
      const q = [p(a, -e(a), r), p(b, -e(b), r), p(b, e(b + 2), r), p(a, e(a + 2), r)], t = (a + b) / 2;
      m.quad(...(s > 0 ? q : q.reverse()), [0, Math.cos(t) * s, Math.sin(t) * s], s > 0 ? C.can : C.hole);
    }
  }
  return new Rig('thermiteShard', m, { cap });
}

export function build({ cap = 4 } = {}) {
  return new RigSet('thermite', { gun: gun(cap), can: flying(cap * 2), shard: shard(cap * 8) });
}

/** Slammed back, a moment of rest, and the two cylinders let it forward slowly. */
const back = (since) => (since < 0 ? 0 : since < 0.045 ? clamp01(since / 0.045 + 0.35) : 1 - smooth(clamp01((since - 0.2) / 1.35)));
/** What the table takes of it: it is pressed down and back, swings once, and stands. */
const jarred = (since) => (since < 0 ? 0 : Math.exp(-since * 7) * Math.cos(since * 21));
export function pose(o, s) {
  const r = o.put('gun', s), { load, since } = s, part = (a, b) => smooth(clamp01((load - a) / (b - a)));
  const j = jarred(since), aim = s.aim || 0;
  r.turn('table', 0, aim, 0.05 * j).move('table', -0.075 * j * Math.cos(aim), -0.03 * Math.max(0, j), 0.075 * j * Math.sin(aim));
  const k = back(since) * TUBE.recoil;
  r.move('barrel', -k * Math.cos(TUBE.lean), -k * Math.sin(TUBE.lean), 0);
  // The block drops, the canister slides over, tips up into the breech, and the block shuts behind it.
  const open = part(0.04, 0.16) * (1 - part(0.74, 0.86)), over = part(0.16, 0.38), tip = part(0.36, 0.52), ram = part(0.5, 0.72);
  r.move('block', 0.1 * open, -0.34 * open, 0);
  for (const i of [0, 1, 2]) {
    if (i !== s.next) { r.show(`can${i}`, !(s.gone || []).includes(i)); continue; }
    const d = TUBE.lean - RACK.lean;
    r.move(`can${i}`, 0.32 * tip + 0.52 * ram * Math.cos(TUBE.lean), lerp(0, -0.12, tip) + 0.52 * ram * Math.sin(TUBE.lean), -(i - 1) * RACK.apart * over);
    r.turn(`can${i}`, 0, 0, d * tip).show(`can${i}`, since < 0 && load < 0.73);
  }
  return r.done();
}
export const poseFlying = (o, s) => o.put('can', s).done();
export const poseShard = (o, s) => o.put('shard', s).done();
