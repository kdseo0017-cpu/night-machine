// The mortar, 1 x 1, on a wall top: a square steel box whose two thick leaves slide off a black shaft. Out of it a platform
// lifts a short tube with an octagonal collar. It leans toward its target without turning, and a shot throws the whole
// lift down the shaft, from which it is pushed up again.
//   state: { x, y, z, aim, wake: 0 = shut .. 1 = up, slack: 0..1 = how far it has sunk for want of power, since = seconds
//   since the last shot, mode: 'on' | 'nopower', hurt: 0 | 1 | 'wreck' }
import { blot, clamp01, crack, lerp, Mesher, Rig, RigSet, shard, slots, smooth, statusLight, tone } from './kit.js';

const HALF = 0.48; // the box, from the middle to its side
const HOLE = 0.312, DEEP = 0.355; // half of the shaft: left and right, up and down
const LEAF = 0.306; // one leaf from left to right; open it reaches 0.62 from the middle, short of a turret next door
const LOW = [0.16, 0.242], HIGH = [0.262, 0.344]; // the right leaf and the left one: bottom and top
const RAIL = 0.31; // top of the two rails between which they run
const DECK = 0.27; // top of the platform when it is up
const LIFT = 0.24; // half of the platform
const FOOT = 0.25, LONG = 0.37; // the tube: where it tilts, and from there to its mouth
const A = 0.208, NECK = 0.158, BORE = 0.13; // half the width over the flats of the collar and of the tube; the bore
const LEAN = 0.17; // it leans so far toward its target
const DROP = 0.23; // the recoil
/** What the effects know of its body: where its mouth is, from its middle and over the wall, and how far it leans. */
export const PLAN = { mouth: { ahead: Math.sin(LEAN) * LONG, up: FOOT + Math.cos(LEAN) * LONG, lean: LEAN } };

function colours() {
  const C = slots('mortar');
  return {
    box: tone(C.frame, 1.25), leaf: tone(C.metal, 0.85), tread: tone(C.metal, 0.96),
    deck: tone(C.metal, 1.2), mount: tone(C.frame, 1.1), tube: tone(C.frame, 1.35), collar: tone(C.metal, 0.8), lip: tone(C.light, 1.25), hole: tone(C.dark, 0.25), status: C.status,
  };
}
/** Paint of what rides on the lift: tint 2 darkens it as it sinks into the shaft. */
const lifted = (C) => Object.fromEntries(['deck', 'mount', 'tube', 'collar', 'lip'].map((k) => [k, { ...C[k], t: 2 }]));
/** The box that stands still, its shaft black. */
function box(m, C, rails = [-1, 1]) {
  for (const s of rails) m.box(0, RAIL / 2, s * (DEEP + HALF) / 2, HALF * 2, RAIL, HALF - DEEP, C.box, { bevel: 0.03 });
  for (const s of [-1, 1]) m.box(s * (HOLE + HALF) / 2, LOW[0] / 2, 0, HALF - HOLE, LOW[0], DEEP * 2, C.box, { bevel: 0 });
  m.plane(0, 0.012, 0, HOLE * 2, DEEP * 2, C.hole);
  const x = HOLE - 0.002, z = DEEP - 0.002, h = LOW[0], k = RAIL - 0.035;
  m.quad([-x, 0, -z], [x, 0, -z], [x, k, -z], [-x, k, -z], [0, 0, 1], C.hole);
  m.quad([x, 0, z], [-x, 0, z], [-x, k, z], [x, k, z], [0, 0, -1], C.hole);
  m.quad([x, 0, -z], [x, 0, z], [x, h, z], [x, h, -z], [-1, 0, 0], C.hole);
  m.quad([-x, 0, z], [-x, 0, -z], [-x, h, -z], [-x, h, z], [1, 0, 0], C.hole);
}
/** A leaf where it lies shut, s = -1 the left one, high, 1 the right one, low. */
const layer = (s) => (s < 0 ? HIGH : LOW);
function leaf(m, C, s) {
  const x = (s * LEAF) / 2, [low, top] = layer(s);
  m.box(x, (low + top) / 2, 0, LEAF - 0.022, top - low, DEEP * 2 - 0.012, C.leaf, { bevel: 0.03, bottom: true });
  // Cross treads for the boot.
  for (let i = 0; i < 5; i++) m.box(x, top + 0.004, (i - 2) * 0.118, LEAF - 0.11, 0.016, 0.052, C.tread, { bevel: 0.006 });
}

const EIGHTH = Math.PI / 4;
/** An eight-sided solid, its flats square to the casting: profile = [[half the width over the flats, y], ...], paints[i] for each step. */
function octagon(m, profile, paints) {
  const k = 1 / Math.cos(EIGHTH / 2);
  const at = ([a, y], i) => [Math.cos((i + 0.5) * EIGHTH) * a * k, y, Math.sin((i + 0.5) * EIGHTH) * a * k];
  for (let s = 0; s + 1 < profile.length; s++) {
    const p = profile[s], q = profile[s + 1], out = q[1] - p[1], up = p[0] - q[0];
    for (let i = 0; i < 8; i++) {
      const c = Math.cos((i + 1) * EIGHTH), d = Math.sin((i + 1) * EIGHTH);
      m.quad(at(p, i + 1), at(p, i), at(q, i), at(q, i + 1), [c * out, up, d * out], paints[s]);
    }
  }
}
/** The tube, its foot at the origin: a plain barrel, on it the thick collar with the pale lip and the round black bore. */
function tube(m, C) {
  const e = 0.018;
  octagon(m, [[NECK, -0.02], [NECK, LONG - 0.17], [A, LONG - 0.15], [A, LONG - e], [A - e, LONG]], [C.tube, C.lip, C.collar, C.lip]);
  // The face of the lip: from the octagon to the circle.
  const n = 32, far = (a) => (A - e) / Math.cos(((a + EIGHTH / 2 + Math.PI * 2) % EIGHTH) - EIGHTH / 2), r = BORE + 0.01;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + EIGHTH / 2, b = a + (Math.PI * 2) / n, ra = far(a), rb = far(b);
    m.quad([Math.cos(b) * rb, LONG, Math.sin(b) * rb], [Math.cos(a) * ra, LONG, Math.sin(a) * ra], [Math.cos(a) * r, LONG, Math.sin(a) * r], [Math.cos(b) * r, LONG, Math.sin(b) * r], [0, 1, 0], C.lip);
  }
  m.lathe(0, 0, 0, [[r, LONG, 1], [BORE, LONG - 0.016, 1], [BORE, 0.1, 1], [0, 0.1]], 24, C.hole);
}

export function build({ cap = 1 } = {}) {
  const C = colours(), L = { ...C, ...lifted(C) };
  const m = new Mesher();
  box(m, C);
  m.box(0, RAIL + 0.012, (DEEP + HALF) / 2, 0.11, 0.05, 0.06, C.status, { bevel: 0.015 });
  m.part('lift', 0, DECK, 0, () => {
    m.box(0, DECK - 0.06, 0, LIFT * 2, 0.12, LIFT * 2, L.deck, { bevel: 0.025 });
    octagon(m, [[0.205, DECK - 0.01], [0.205, DECK + 0.045], [0.19, DECK + 0.06], [NECK - 0.02, DECK + 0.06]], [L.mount, L.mount, L.mount]);
  });
  m.part('barrel', 0, FOOT, 0, () => m.at(0, FOOT, 0, 0, () => tube(m, L)), 'lift');
  m.part('left', -LEAF / 2, HIGH[1], 0, () => leaf(m, C, -1));
  m.part('right', LEAF / 2, LOW[1], 0, () => leaf(m, C, 1));
  m.part('hurt', LEAF / 2, LOW[1], 0, () => {
    blot(m, 0.13, LOW[1] + 0.014, 0.18, 0.1, 0.14, 5, C.hole);
    crack(m, [[0.13, 0.12], [0.08, 0.0], [0.17, -0.1], [0.13, -0.3]], 0.06, LOW[1] + 0.015, C.hole);
  }, 'right');

  const w = new Mesher();
  const D = { ...C };
  for (const k of ['box', 'leaf', 'tread', 'deck', 'tube', 'collar', 'lip']) D[k] = tone(C[k], 0.62);
  box(w, D, [-1]);
  w.box(-0.27, RAIL / 2, 0.41, 0.42, RAIL, 0.135, D.box, { bevel: 0.03 });
  shard(w, 0.2, 0.05, 0.36, 0.1, 3, D.box);
  shard(w, 0.36, 0.05, 0.33, 0.08, 6, D.box);
  w.at(-0.03, 0.1, 0.02, 0.35, () => w.box(0, 0.06, 0, LIFT * 2, 0.1, LIFT * 2, D.deck, { bevel: 0.02 }), 0.1, 0.1);
  w.at(-0.17, 0.27, 0.05, 0.5, () => tube(w, D), 0.1, -1.3);
  // One leaf still lies on the edge, the other one has slid in over the shaft.
  const fallen = (x, y, z, turn, tx, tz) => w.at(x, y, z, turn, () => leaf(w, D, 1), tx, tz);
  fallen(0.082, 0.065, -0.07, 0.24, 0.06, -0.3);
  fallen(-0.468, 0.06, -0.04, -0.08, 0, 0);
  return new RigSet('mortar', { whole: new Rig('mortar', m, { cap, glows: 2, tints: 3 }), wreck: new Rig('mortarWreck', w, { cap: 4 }) });
}

/** The mortar as a piece of goods, before it stands on a wall: `size` = tiles of its box; its leaves open and the tube up, so that it is known. In parts, as they are put together at the workbench. */
export function piece(m, size) {
  const C = colours(), k = size / (HALF * 2);
  const put = (name, fn) => m.part(name, 0, 0, 0, () => m.at(0, 0, 0, 0, fn, 0, 0, k));
  put('ring', () => box(m, C));
  put('body', () => {
    m.box(0, DECK - 0.06, 0, LIFT * 2, 0.12, LIFT * 2, C.deck, { bevel: 0.025 });
    octagon(m, [[0.205, DECK - 0.01], [0.205, DECK + 0.045], [0.19, DECK + 0.06], [NECK - 0.02, DECK + 0.06]], [C.mount, C.mount, C.mount]);
  });
  put('arms', () => m.at(0, FOOT, 0, 0, () => tube(m, C), 0, -LEAN));
}

export function pose(o, s, t) {
  if (s.hurt === 'wreck') return void o.put('wreck', s).done();
  const r = o.put('whole', s);
  // Should the game ever turn the box along its wall, the tube still looks where it aims.
  const aim = (s.aim || 0) + (s.yaw || 0);
  // Without power it sinks and shuts, as when it goes to sleep.
  const wake = (s.wake ?? 1) * (1 - (s.slack ?? (s.mode === 'nopower' ? 1 : 0)));
  // First the leaves, then the lift.
  const open = smooth(clamp01(wake / 0.6)), rise = smooth(clamp01((wake - 0.35) / 0.65));
  const since = s.since ?? -1;
  // Down at once, a moment of rest at the bottom, up slowly.
  const down = since < 0 ? 0 : since < 0.03 ? since / 0.03 : 1 - smooth(clamp01((since - 0.12) / 0.75));
  r.show('lift', wake > 0.02).move('lift', 0, lerp(-0.62, 0, rise) - DROP * down);
  r.size('lift', lerp(0.9, 1, rise) * (1 - 0.1 * down));
  const deep = 1 - 0.5 * Math.max(down, 1 - rise);
  r.tint(2, deep, deep, deep);
  r.turn('barrel', LEAN * rise * Math.sin(aim), 0, -LEAN * rise * Math.cos(aim));
  r.move('left', -open * LEAF).move('right', open * LEAF);
  // Torn out of its rails, it stands askew and half over the shaft.
  if (s.hurt) r.move('right', 0.06 - 0.14 * open, 0.1, 0.06).turn('right', 0.08, 0.32, 0.14);
  statusLight(r, s, t);
  r.show('hurt', !!s.hurt).done();
}
