// The multiple rocket launcher, on trial (tools/range/packs/fire.ts): three forms, each 2 x 2 tiles, half on the wall and
// half behind it, and the rocket they all throw. Forward is +x. The rockets are copies of their own, so the launcher only
// says where each of its twelve lies (`SEATS`).
//   box    an iron box of twelve tubes in a shaft: its mouths look up while it is loaded, then it rises and tilts
//   rack   twelve bare rails side by side on a turntable
//   ring   twelve wells round an iron hub; what they burn leaves through one wide mouth at the back
//   state: { x, y, z, yaw, aim: turn against yaw, up: 0..1 how far the box has risen and tilted, kick: 0..1 }
import { Mesher, Rig, RigSet, slots, TAU, tone, own } from './kit.js';

const DOWN = -1.0; // the deck, from the top of the wall
function colours() {
  const C = slots('rockets');
  return {
    bed: tone(C.frame, 1.12), bedTop: tone(C.metal, 0.62), edge: tone(C.metal, 0.9), box: tone(C.metal, 0.74), band: tone(C.metal, 0.98), rim: tone(C.light, 0.92),
    dark: tone(C.dark, 0.6), hole: tone(C.dark, 0.16), beam: tone(C.frame, 1.35), scorch: tone(C.dark, 0.9),
    // The one colour: the paint of the warheads.
    head: own('#b9a06a', 0.5, 0.1), body: own('#8d9080', 0.46, 0.25), fin: own('#5b5f58', 0.5, 0.3), tail: own('#1c1c1d', 0.7, 0.2), tip: own('#d9d3c0', 0.35, 0.4),
  };
}
const eight = (a, b, k) => [[a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k], [-a + k, -b], [a - k, -b]];
/** The iron bed all of them stand on: over the wall it is a plate, behind the wall it goes down to the deck. */
function bed(m, C, hole) {
  const A = 0.955;
  m.prism(eight(A, A, 0.16), DOWN, 0.13, C.bed, { bevel: 0.05, top: C.bedTop });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.cyl(x * 0.79, 0.14, z * 0.79, 0.055, 0.05, 6, C.edge, { bevel: 0.012 });
  if (hole) m.plane(hole[0], 0.133, hole[1], hole[2], hole[3], C.hole);
}
/** An open mouth, looking up: a thick rim and the black in it. */
function mouth(m, x, y, z, r, C, seg = 14) {
  m.lathe(x, y, z, [[r + 0.022, -0.01, 1], [r + 0.022, 0.03, 1], [r + 0.012, 0.044, 1], [r - 0.004, 0.044, 1], [r - 0.012, -0.01]], seg, C.rim);
  m.cyl(x, y - 0.02, z, r, 0.03, seg, C.hole, { bevel: 0 });
}

// ---- the box

export const BOX = { long: 1.02, foot: [-0.06, 0.2, 0], sunk: 0.74, lean: 0.76, calibre: 0.092 };
const COLS = [-1.5, -0.5, 0.5, 1.5].map((k) => k * 0.292), ROWS = [-1, 0, 1].map((k) => k * 0.292);
function box(cap) {
  const m = new Mesher(), C = colours(), [fx, fy] = BOX.foot, w = 1.26, d = 0.96, L = BOX.long;
  bed(m, C, [fx + 0.05, 0, d + 0.3, w + 0.12]);
  // The shaft's thick frame, open toward the front, where it tilts.
  for (const s of [-1, 1]) m.box(fx + 0.05, 0.2, s * (w / 2 + 0.135), d + 0.42, 0.2, 0.15, C.beam, { bevel: 0.035 });
  m.box(fx - d / 2 - 0.17, 0.2, 0, 0.13, 0.2, w + 0.42, C.beam, { bevel: 0.035 });
  // The bearings in which it swings.
  for (const s of [-1, 1]) m.cyl(fx, 0.32, s * (w / 2 + 0.135), 0.15, 0.17, 14, C.edge, { axis: 'z', bevel: 0.03, capStart: true });
  m.part('body', fx, fy, 0, () => {
    const y0 = fy - 0.12, y1 = y0 + L;
    m.box(fx, (y0 + y1) / 2, 0, d - 0.03, L, w - 0.03, C.box, { bevel: 0.035, bottom: true, top: C.dark });
    for (const y of [y0 + 0.16, y0 + 0.52]) m.box(fx, y, 0, d + 0.035, 0.12, w + 0.035, C.band, { bevel: 0.025, bottom: true });
    // A heavy collar holds the mouths together.
    for (const s of [-1, 1]) {
      m.box(fx, y1 - 0.045, s * (w / 2 - 0.012), d + 0.05, 0.15, 0.075, C.band, { bevel: 0.025, bottom: true });
      m.box(fx + s * (d / 2 - 0.012), y1 - 0.045, 0, 0.075, 0.15, w + 0.05, C.band, { bevel: 0.025, bottom: true });
    }
    for (const x of ROWS) for (const z of COLS) mouth(m, fx + x, y1, z, 0.112, C, 14);
    // The open ends of the tubes, seen from behind once it is tilted.
    for (const x of ROWS) for (const z of COLS) m.fan(Array.from({ length: 10 }, (_, i) => [fx + x + Math.cos((i / 10) * TAU) * 0.1, y0 - 0.004, z + Math.sin((i / 10) * TAU) * 0.1]), C.hole);
  });
  return new Rig('rocketBox', m, { cap });
}

// ---- the rack

const RAILS = Array.from({ length: 12 }, (_, i) => (i - 5.5) * 0.143);
export const RACK = { lean: 0.3, pivot: [-0.12, 0.42, 0], back: -0.72, calibre: 0.058 };
function rack(cap) {
  const m = new Mesher(), C = colours(), [px, py] = RACK.pivot;
  bed(m, C);
  m.cyl(0, 0.16, 0, 0.9, 0.09, 40, C.beam, { bevel: 0.03, top: C.scorch });
  m.part('table', 0, 0.2, 0, () => {
    m.cyl(0, 0.235, 0, 0.66, 0.08, 32, C.bed, { bevel: 0.025, top: C.dark });
    for (const s of [-1, 1]) {
      m.prism([[-0.4, s * 0.62 - 0.05], [0.42, s * 0.62 - 0.05], [0.42, s * 0.62 + 0.05], [-0.4, s * 0.62 + 0.05]], 0.24, 0.42, C.beam, { bevel: 0.02 });
      m.box(0.3, 0.5, s * 0.62, 0.16, 0.36, 0.1, C.beam, { bevel: 0.025 });
    }
    m.at(px, py, 0, 0, () => {
      // Three heavy cross-beams, on them the rails; a rocket lies on each, open to the sky.
      for (const x of [-0.56, 0.06, 0.66]) m.box(x, -0.035, 0, 0.13, 0.1, 1.82, C.box, { bevel: 0.025, bottom: true });
      for (const s of [-1, 1]) m.box(0.05, 0.0, s * 0.915, 1.56, 0.17, 0.055, C.band, { bevel: 0.02, bottom: true });
      for (const z of RAILS) {
        m.box(0.06, 0.028, z, 1.6, 0.05, 0.034, C.rim, { bevel: 0.008, bottom: true });
        m.box(-0.72, 0.05, z, 0.05, 0.06, 0.06, C.dark, { bevel: 0.01 });
      }
    }, 0, RACK.lean);
  });
  return new Rig('rocketRack', m, { cap });
}

// ---- the ring

export const RING = { r: 0.655, calibre: 0.098, top: 0.34, mouth: [-0.97, -0.36] };
const WELLS = Array.from({ length: 12 }, (_, i) => (i / 12) * TAU + TAU / 24);
function ring(cap) {
  const m = new Mesher(), C = colours();
  bed(m, C);
  m.lathe(0, 0, 0, [[0.93, 0.1, 1], [0.93, 0.25, 1], [0.87, RING.top - 0.02, 1], [0.44, RING.top - 0.02, 1], [0.44, 0.2, 1]], 48, C.box);
  for (const a of WELLS) mouth(m, Math.cos(a) * RING.r, RING.top - 0.022, Math.sin(a) * RING.r, 0.118, C, 14);
  // The hub: a blunt iron cone that turns the fire aside.
  m.lathe(0, 0, 0, [[0.44, 0.2, 1], [0.4, 0.3, 1], [0.3, 0.42], [0.17, 0.5, 1], [0.12, 0.52, 1], [0, 0.52]], 28, C.beam);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; m.cyl(Math.cos(a) * 0.36, 0.35, Math.sin(a) * 0.36, 0.036, 0.05, 6, C.edge, { bevel: 0.008 }); }
  // The mouth at the back, on the deck: a wide hood, black inside.
  const [mx, my] = RING.mouth;
  m.prism([[mx + 0.02, -0.72], [mx + 0.02, 0.72], [mx - 0.2, 0.8], [mx - 0.2, -0.8]], my + 0.21, my + 0.32, C.band, { bevel: 0.03 });
  for (const s of [-1, 1]) m.prism([[mx + 0.02, s * 0.72], [mx - 0.2, s * 0.8], [mx - 0.2, s * 0.7], [mx + 0.02, s * 0.62]], DOWN, my + 0.23, C.band, { bevel: 0.02 });
  m.quad([mx - 0.012, DOWN + 0.02, -0.66], [mx - 0.012, DOWN + 0.02, 0.66], [mx - 0.012, my + 0.22, 0.66], [mx - 0.012, my + 0.22, -0.66], [-1, 0, 0], C.hole);
  return new Rig('rocketRing', m, { cap });
}

/** Where the twelve lie, in the order in which they are loaded: the part, the middle of the rocket's tail on it, which way it points, and its size. */
export const SEATS = {
  box: [...ROWS].reverse().flatMap((x) => COLS.map((z) => ({ part: 'body', at: [BOX.foot[0] + x, BOX.foot[1] + 0.18, z], way: [0, 1, 0], size: BOX.calibre / 0.1 }))),
  rack: RAILS.map((z) => {
    const c = Math.cos(RACK.lean), s = Math.sin(RACK.lean), [x, y] = [-0.68, 0.052 + RACK.calibre];
    return { part: 'table', at: [RACK.pivot[0] + x * c - y * s, RACK.pivot[1] + x * s + y * c, z], way: [c, s, 0], size: RACK.calibre / 0.1, long: 1.62 };
  }),
  ring: WELLS.map((a) => ({ part: 'base', at: [Math.cos(a) * RING.r, RING.top - 0.72, Math.sin(a) * RING.r], way: [0, 1, 0], size: RING.calibre / 0.1 })),
};
/** Tiles from the tail of a rocket to its tip, at size 1. */
export const LONG = 0.98;

/** The rocket, pointing along +x, its tail at the origin. */
function rocket(cap) {
  const m = new Mesher(), C = colours();
  // A lathe stands up; laid on its side it points forward.
  m.part('long', 0, 0, 0, () => m.at(0, 0, 0, 0, () => {
    m.lathe(0, 0, 0, [[0, 0.0], [0.062, 0.0, 1], [0.075, 0.05, 1], [0.1, 0.09, 1], [0.1, 0.6, 1]], 12, C.body, { paintFn: (i) => (i < 2 ? C.tail : C.body) });
    m.lathe(0, 0, 0, [[0.1, 0.6, 1], [0.112, 0.62, 1], [0.112, 0.74], [0.092, 0.84], [0.05, 0.93, 1], [0.03, LONG, 1], [0, LONG]], 12, C.head, { paintFn: (i) => (i > 3 ? C.tip : C.head) });
    for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i / 4) * TAU + TAU / 8, () => m.box(0.13, 0.11, 0, 0.12, 0.17, 0.016, C.fin, { bevel: 0.004, bottom: true }));
  }, 0, -TAU / 4));
  return new Rig('rocket', m, { cap });
}

export function build({ cap = 4 } = {}) {
  return new RigSet('rockets', { box: box(cap), rack: rack(cap), ring: ring(cap), rocket: rocket(cap * 24) });
}
/** `form` = box, rack or ring. */
export function pose(o, form, s) {
  const r = o.put(form, s), k = s.kick || 0;
  if (form === 'box') {
    const up = s.up || 0, rise = Math.min(1, up / 0.45), tilt = Math.max(0, (up - 0.35) / 0.65), e = tilt * tilt * (3 - 2 * tilt);
    r.move('body', 0, -BOX.sunk * (1 - rise * rise * (3 - 2 * rise)) + 0.28 * e, 0).turn('body', 0, s.aim || 0, -BOX.lean * e + 0.035 * k);
  }
  if (form === 'rack') r.turn('table', 0, s.aim || 0, 0.02 * k);
  return r.done();
}
export function poseRocket(o, s) {
  const r = o.put('rocket', s);
  if (s.long) r.size('long', s.long, 1, 1);
  return r.done();
}
