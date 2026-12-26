// The railgun on trial: one machine of two parts on a block of wall of 2 x 3 tiles. Forward is +x, the top of the wall is
// y = 0, the middle of the ring is the origin.
//   front, 2 x 2: a ring, a neck, a low house of sloping plates, and two separate rails with nothing but air and light
//                 between them, open at the mouth. Only this turns, all the way round, clear over what stands beside it.
//   rear,  2 x 1: a low deck in one piece with the ring's base: the cassette with the flat chips that hold its charge, a
//                 short row of fins, and the cables into the neck.
//
//   state: { x, y, z, yaw: of the base, turn: of the turret against the base, charge: 0..1, since: seconds since it fired
//            (-1 = not yet), store: 0..1 light of the chips, left: on the trial with rounds, how many of the six are left }
import { clamp01, lerp, Mesher, own, Rig, slots, smooth, tone } from '../../../src/ui/look/models/kit/kit.js';

/** Tiles: from the middle of the ring to the mouth, its height over the wall, how far the rails slide back, half the gap, where the ribs begin. */
export const GUN = { mouth: 3.7, up: 1.12, back: 0.5, gap: 0.25, from: 0.62, ribs: 20, deck: -1.5 };
/** Its steel, in one place: colour, roughness, metal. */
export const STEEL = {
  roof: ['#747d84', 0.88, 0.05], hull: ['#555e66', 0.9, 0.05], low: ['#3a4147', 0.85, 0.1], worn: ['#8d969b', 0.6, 0.3],
  rail: ['#3d454c', 0.78, 0.15], top: ['#565f67', 0.76, 0.15], shoulder: ['#454d55', 0.78, 0.15], rib: ['#23292f', 0.6, 0.35],
  base: ['#33393f', 0.8, 0.15], deck: ['#4c545b', 0.88, 0.06], can: ['#59616a', 0.6, 0.3],
};
const N = GUN.ribs, LAST = GUN.mouth - 0.3;
const noise = (i, k = 0) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
/** 0..1 along the row of ribs -> tiles from the middle of the ring: they stand closer toward the mouth. */
export const along = (u) => GUN.from + (LAST - GUN.from) * u * (1.21 - 0.21 * u);
/** The cells between the ribs have a light of their own each, the same on both rails; then the breech, the chips, the seams. */
const BREECH = N + 1, CHIPS = N + 2, SEAMS = N + 3;
const cell = (i, k = 1) => ({ c: [k, k, k], r: 0.6, m: 0, g: i + 1, t: i + 1 });
const blue = (g, k) => ({ c: [0.012 * k, 0.15 * k, 0.85 * k], r: 0.4, m: 0, g, t: 0 });

function colours() {
  const C = slots('railgun'), steel = Object.fromEntries(Object.entries(STEEL).map(([k, v]) => [k, own(...v)]));
  return { ...steel, hole: tone(C.dark, 0.1), black: tone(C.dark, 0.55), rubber: own('#1b1d20', 0.85, 0), slug: own('#8f989e', 0.4, 0.5), band: own('#3a4148', 0.6, 0.3), breech: { c: [1, 1, 1], r: 0.4, m: 0, g: BREECH, t: BREECH } };
}
const cut = (x0, x1, b, k) => [[x1, -b + k], [x1, b - k], [x1 - k, b], [x0 + k, b], [x0, b - k], [x0, -b + k], [x0 + k, -b], [x1 - k, -b]];
/** A flat plate that looks toward `out` ([x, y, z]), whichever way its corners run. */
function plate(m, pts, P, out) {
  const [a, b, c] = pts, u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  m.fan(n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? pts.slice().reverse() : pts, P);
}
/** A heavy cable: it hangs between its ends by its own weight. */
function cable(m, a, b, r, sag, P, n = 9) {
  m.tube(Array.from({ length: n }, (_, i) => { const t = i / (n - 1), s = 4 * t * (1 - t); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * s, lerp(a[2], b[2], t), r]; }), 9, P);
}
/** A narrow seam between two plates: a dark groove, and in it the blue of the chips. */
function seam(m, C, pts) {
  m.tube(pts.map((p) => [...p, 0.021]), 4, C.hole, { cap: false });
  m.tube(pts.map(([x, y, z]) => [x, y + 0.011, z, 0.012]), 4, blue(SEAMS, 1), { cap: false });
}

/** The plates of a half from the front round to the back: each was rolled and rubbed differently. */
const SHADES = [1.4, 1.16, 0.86, 0.68, 0.56];
/** One half of the house: `s` = its side. Every corner is [x, y, z] with z outward; plates between a foot, a belt and a roof. */
function half(m, C, s) {
  const IN = 0.27, p = ([x, y, z]) => [x, y, s * z];
  const foot = [[0.8, 0.78, IN], [0.76, 0.78, 0.7], [0.22, 0.78, 0.92], [-0.7, 0.78, 0.86], [-0.98, 0.78, 0.5], [-0.98, 0.78, IN]];
  const belt = [[1.0, 1.1, IN], [0.92, 1.1, 0.78], [0.24, 1.1, 1.06], [-0.78, 1.14, 0.98], [-1.1, 1.14, 0.56], [-1.1, 1.14, IN]];
  const roof = [[0.42, 1.52, IN], [0.38, 1.52, 0.46], [0.06, 1.55, 0.6], [-0.48, 1.6, 0.56], [-0.66, 1.6, 0.36], [-0.66, 1.6, IN]];
  for (let i = 0; i + 1 < belt.length; i++) {
    const mid = [(belt[i][0] + belt[i + 1][0]) / 2, 0, (s * (belt[i][2] + belt[i + 1][2])) / 2];
    plate(m, [foot[i], foot[i + 1], belt[i + 1], belt[i]].map(p), C.low, mid);
    // Four corners that do not lie in one plane are two plates: that is what makes it faceted.
    const [a, b, c, d] = [belt[i], belt[i + 1], roof[i + 1], roof[i]].map(p), up = [mid[0], 1, mid[2]], P = tone(C.hull, SHADES[i]);
    plate(m, [a, b, c], P, up);
    plate(m, [a, c, d], tone(P, 0.9), up);
    m.tube([[...b, 0.012], [...c, 0.012]], 4, C.worn, { cap: false });
    m.tube([[...a, 0.014], [...b, 0.014]], 4, C.worn, { cap: false });
    if (i !== 4) m.tube([[...d, 0.012], [...c, 0.012]], 4, C.worn, { cap: false });
  }
  const r = roof.map(p);
  plate(m, [r[0], r[1], r[2]], C.roof, [0, 1, 0]);
  plate(m, [r[0], r[2], r[3]], C.roof, [0, 1, 0]);
  plate(m, [r[0], r[3], r[5]], C.roof, [0, 1, 0]);
  plate(m, [r[3], r[4], r[5]], C.roof, [0, 1, 0]);
  // A joint across the roof, where the front half can be lifted off.
  m.tube([[...p([-0.2, 1.578, 0.31]), 0.011], [...p([-0.2, 1.578, 0.575]), 0.011]], 4, C.black, { cap: false });
  for (const [x, z] of [[0.24, 0.35], [0.04, 0.49], [-0.42, 0.47]]) m.cyl(x, 1.54 + (0.42 - x) * 0.088, s * z, 0.022, 0.02, 6, C.low, { bevel: 0.004 });
  // The wall of the cleft, dark.
  plate(m, [foot[0], belt[0], roof[0], roof[5], belt[5], foot[5]].map(p), C.black, [0, 0, -s]);
  // Seams: along the edge of the roof on the rear flank, and at the foot of the rear plates.
  const on = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));
  seam(m, C, [on(belt[2], roof[2], 0.5), on(on(belt[2], roof[2], 0.5), on(belt[3], roof[3], 0.5), 0.5), on(belt[3], roof[3], 0.5), on(belt[4], roof[4], 0.5)].map(([x, y, z]) => p([x, y + 0.006, z + 0.006])));
}

/** One rail: `s` = its side. Two pieces, the root heavier; the section is a beam with its outer upper edge cut off aslant. */
function rail(m, C, s) {
  const Y = GUN.up;
  // x -> [inner side, width, top, bottom]: narrower by a quarter at the mouth, the gap wider by a hair.
  const at = (x) => { const u = clamp01((x - 0.5) / (GUN.mouth - 0.5)); return [GUN.gap + 0.015 * u, lerp(0.35, 0.265, u), Y + lerp(0.29, 0.22, u), Y - lerp(0.29, 0.21, u)]; };
  const ring = (x, more = 0, drop = 0) => { const [g, w, t, b] = at(x), e = g + w + more; return [[x, b, s * (g + 0.03)], [x, t + more - drop, s * g], [x, t + more - drop, s * (e - 0.11)], [x, t + more - drop - 0.12, s * e], [x, b + 0.05, s * e], [x, b, s * (e - 0.06)]]; };
  const piece = (x0, x1, more = 0, drop = 0, skew = 0) => {
    const A = ring(x0, more, drop), B = ring(x1, more, drop), mid = GUN.gap + 0.17;
    // The end is cut aslant: the outer side stops earlier than the inner one.
    for (const q of B) q[0] -= skew * (Math.abs(q[2]) - GUN.gap);
    const paint = [C.black, C.top, C.shoulder, C.rail, C.black, C.black];
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, c = [0, (A[i][1] + A[j][1]) / 2 - Y, (A[i][2] + A[j][2]) / 2 - s * mid]; plate(m, [A[i], A[j], B[j], B[i]], paint[i], c); }
    plate(m, A, C.rail, [-1, 0, 0]);
    plate(m, B, C.shoulder, [1, 0, 0]);
    for (const k of [1, 2, 3]) m.tube([[...A[k], k === 3 ? 0.008 : 0.012], [...B[k], k === 3 ? 0.008 : 0.012]], 4, C.worn, { cap: false });
    m.tube([1, 2, 3, 4].map((k) => [...B[k], 0.011]), 4, C.worn, { cap: false });
  };
  piece(-0.4, 3.38, 0, 0, 0.35);
  piece(-0.3, 1.62, 0.045, 0, 0.7);
  // The notch at the tip: the rail goes on lower and thinner, and ends in a step.
  const [g, w, t, b] = at(3.5);
  m.prism([[3.2, s * g], [GUN.mouth, s * g], [GUN.mouth, s * (g + 0.09)], [3.56, s * (g + 0.17)], [3.2, s * (g + 0.17)]], b + 0.04, t - 0.1, C.rail, { bevel: 0.02, top: C.shoulder });
  // Fine teeth along the outer edge, out of the same metal.
  for (let x = 1.74; x < 3.2; x += 0.098) { const [i, wide, top] = at(x); m.box(x, top - 0.1, s * (i + wide - 0.012), 0.042, 0.15, 0.075, C.shoulder, { bevel: 0.008 }); }
  // The inner side: upright ribs, each a little lower than the one before, and between them the sloping floor of a cell.
  for (let i = 0; i < N; i++) {
    const u = i / N, x = along(u), x1 = along((i + 1) / N), [q, , top, low] = at(x), tall = lerp(0.05, -0.06, u);
    m.box(x, (top + tall + low + 0.03) / 2, s * (q - 0.045), lerp(0.066, 0.05, u), top + tall - low - 0.03, 0.17, C.rib, { bevel: 0.012 });
    const y1 = top - 0.05, y0 = low + 0.06, z1 = s * (q - 0.004), z0 = s * (q - 0.085);
    plate(m, [[x, y0, z0], [x1, y0, z0], [x1, y1, z1], [x, y1, z1]], cell(i, 0.75 + 0.4 * noise(i, s + 2)), [0, 1, -s]);
  }
}

function model(rounds) {
  const m = new Mesher(), C = colours(), Y = GUN.up;
  m.part('base', 0, 0, 0, () => {
    // One slab under both parts: the ring's base and the deck are one piece.
    m.prism(cut(-1.98, 0.97, 0.97, 0.12), -0.02, 0.1, C.base, { bevel: 0.03, top: C.low });
    m.lathe(0, 0, 0, [[0.94, 0.08, 1], [0.94, 0.19, 1], [0.87, 0.23, 1], [0.7, 0.23, 1], [0.66, 0.3, 1], [0.6, 0.46, 1], [0.52, 0.46, 1]], 40, C.low, { paintFn: (i) => (i < 2 ? C.hull : C.low) });
  });
  m.part('deck', -1.5, 0, 0, () => {
    m.prism(cut(-1.95, -1.04, 0.92, 0.09), 0.08, 0.2, C.low, { bevel: 0.03, top: C.deck });
    // The cassette: a strong box; flat chips stand in its slots, and out of it a little, so that a hand can take them.
    const n = rounds ? 6 : 4, wide = rounds ? 1.3 : 1.12, mid = 0.88 - wide / 2, pitch = (wide - 0.1) / n;
    m.box(-1.57, 0.27, mid, 0.66, 0.18, wide, C.base, { bevel: 0.035, top: C.low });
    for (let i = 0; i < n; i++) {
      const z = mid + (i - (n - 1) / 2) * pitch;
      m.box(-1.59, 0.361, z, 0.54, 0.012, pitch - 0.035, C.hole, { bevel: 0 });
      m.part(`chip${i}`, -1.59, 0.36, z, () => { m.box(-1.59, 0.375, z, 0.5, 0.07, pitch - 0.07, C.can, { bevel: 0.014, bottom: true, top: C.hull }); m.box(-1.45, 0.413, z, 0.13, 0.012, pitch - 0.13, blue(CHIPS, 1), { bevel: 0 }); m.box(-1.77, 0.413, z, 0.05, 0.012, pitch - 0.14, C.black, { bevel: 0 }); }, 'deck');
    }
    // Beside it a trough of fins: what is hot goes out here.
    const f0 = -0.86, f1 = 0.88 - wide - 0.06, fm = (f0 + f1) / 2, k = Math.round((f1 - f0) / 0.078);
    m.box(-1.5, 0.206, fm, 0.8, 0.014, f1 - f0, C.hole, { bevel: 0 });
    for (let i = 0; i < k; i++) m.box(-1.5, 0.29, f0 + (i + 0.5) * ((f1 - f0) / k), 0.76, 0.17, 0.024, C.low, { bevel: 0, top: C.hull });
    // One seam from the cassette to the foot of the neck: deck and house are one circuit.
    seam(m, C, [[-1.24, 0.215, 0.78], [-1.1, 0.215, 0.78], [-1.0, 0.205, 0.7]]);
  });
  m.part('cables', -1.1, 0.3, 0, () => { for (const [z, to, r] of [[0.5, 0.26, 0.075], [0.28, 0.06, 0.075], [0.04, -0.14, 0.06]]) cable(m, [-1.27, 0.3, z], [-0.5, 0.36, to], r, -0.08, C.rubber); }, 'base');
  m.part('table', 0, 0, 0, () => {
    // The neck: high enough for the rails to pass over whatever stands on the walls beside it.
    m.lathe(0, 0, 0, [[0.5, 0.4, 1], [0.5, 0.66, 1], [0.62, 0.74, 1], [0.84, 0.78, 1], [0, 0.78]], 28, C.low);
    m.box(-0.1, 0.8, 0, 1.6, 0.05, 0.56, C.hole, { bevel: 0 });
    for (const s of [-1, 1]) half(m, C, s);
    // Over the breech the two halves are joined by one plate, bent like a roof, and closed behind.
    const z = 0.29, a = [[-0.12, 1.53], [-0.3, 1.66], [-0.62, 1.66], [-1.1, 1.17], [-0.98, 0.78]];
    for (let i = 0; i + 1 < a.length; i++) {
      const [p, q] = [a[i], a[i + 1]], out = [[1, 1, 0], [0, 1, 0], [-1, 1, 0], [-1, -0.2, 0]][i];
      plate(m, [[p[0], p[1], -z], [q[0], q[1], -z], [q[0], q[1], z], [p[0], p[1], z]], [C.hull, C.roof, C.hull, C.low][i], out);
      if (i < 3) m.tube([[q[0], q[1], -z, 0.012], [q[0], q[1], z, 0.012]], 4, C.worn, { cap: false });
      if (i < 3) for (const s of [-1, 1]) m.tube([[p[0], p[1], s * z, 0.011], [q[0], q[1], s * z, 0.011]], 4, C.worn, { cap: false });
    }
    for (const s of [-1, 1]) plate(m, [[-0.12, 1.53, s * z], [-0.3, 1.66, s * z], [-0.62, 1.66, s * z], [-0.7, 1.56, s * z]], C.hull, [0, 0, s]);
  });
  m.part('gun', 0, Y, 0, () => {
    for (const s of [-1, 1]) rail(m, C, s);
    // The breech, in the cleft of the house; nothing joins the rails further out.
    m.box(-0.42, Y, 0, 0.26, 0.5, 0.5, C.low, { bevel: 0.05, top: C.hull, bottom: true });
    m.box(-0.27, Y + 0.1, 0, 0.05, 0.16, 0.26, C.breech, { bevel: 0.01 });
  }, 'table');
  // What burns between the rails has a body of its own in every cell, so that it is blue over bright sand as well: a thread
  // that swells with its light, and is nothing at rest.
  for (let i = 0; i < N; i++) {
    const x0 = along(i / N) - 0.002, x1 = along((i + 1) / N) + 0.002;
    m.part(`fire${i}`, (x0 + x1) / 2, Y - 0.08, 0, () => m.box((x0 + x1) / 2, Y - 0.08, 0, x1 - x0, 0.02, 2 * (GUN.gap - 0.11), cell(i, 0.55), { bevel: 0 }), 'gun');
  }
  // The slug lies in sight, pointed, until it is gone.
  m.part('slug', 0, Y, 0, () => { m.cyl(0.02, Y + 0.12, 0, 0.09, 0.46, 14, C.slug, { axis: 'x', bevel: 0.012, capStart: true }); m.cyl(0.4, Y + 0.12, 0, 0.09, 0.3, 14, C.worn, { axis: 'x', r2: 0.012, bevel: 0 }); m.cyl(0.14, Y + 0.12, 0, 0.098, 0.06, 14, C.band, { axis: 'x', bevel: 0.01, capStart: true }); }, 'gun');
  return m;
}
/** `rounds`: on trial, a cassette of six; the shot takes one out of it. */
export const buildGun = (cap = 2, { rounds = false } = {}) => Object.assign(new Rig('railgun', model(rounds), { cap, glows: SEAMS, tints: BREECH + 1 }), { six: rounds });

// ---- how it moves

/** Thrown back within two pictures, held there for a moment, then let forward. */
export const thrown = (since) => (since < 0 ? 0 : since < 0.05 ? clamp01(since / 0.05 + 0.4) : 1 - smooth(clamp01((since - 0.22) / 1.1)));
/** What the block under it takes of the blow: pressed back once, one swing, still. */
export const jarred = (since) => (since < 0 ? 0 : Math.exp(-since * 7) * Math.cos(since * 20));
/** Deep electric blue, and the blue-white of its core. */
const BLUE = [0.01, 0.17, 1.0], WHITE = [0.55, 0.82, 1.1];
/** From here on the light gathers at the root and runs to the mouth: the shot leaves as it arrives. */
const GATHER = 0.64;
/** 0..1 of the ribs: where the gathered light is; slow at first, faster and faster. */
export const front = (charge) => clamp01((charge - GATHER) / (1 - GATHER)) ** 2.4;
/**
 * How bright the gap burns at `u` (0 = root, 1 = mouth): 0..about 6. It fills from the root and burns over its whole length,
 * brightest at the root; then it runs forward. After the shot it dies from the mouth back to the root, and ticks as it cools.
 */
export function burning(u, charge, since) {
  if (since >= 0) {
    const t = since - 0.3 * (1 - u) ** 1.2, i = Math.round(u * N), beat = since * 7 + noise(i, 3) * 5;
    const tick = since > 0.35 && noise(i, Math.floor(beat)) > 0.86 ? 0.5 * Math.exp(-3 * (beat % 1)) * Math.exp(-(since - 0.35) / 0.7) : 0;
    return (t < 0 ? 2.6 : 2.6 * Math.exp(-t / 0.09) + 0.22 * Math.exp(-t / 0.5)) + tick;
  }
  if (charge <= 0) return 0;
  const on = smooth(clamp01((charge / 0.34 - u) * 2)), still = on * (0.25 + 1.75 * smooth(clamp01(charge / GATHER))) * (1 - 0.55 * u);
  const f = front(charge), late = smooth(clamp01((charge - GATHER) / 0.1)), d = f - u;
  const run = d > 0 ? 1.5 + 4.5 * Math.exp(-d / 0.22) : 6 * Math.exp(d / 0.05);
  return still * (1 - 0.35 * late) + late * run * (0.35 + 0.65 * smooth(clamp01((charge - GATHER) / 0.3)));
}

export function poseGun(o, s) {
  const r = o.put(s), { charge = 0, since = -1, turn = 0, store = 1, left = 6 } = s, j = jarred(since), c = Math.cos(turn), d = Math.sin(turn);
  // The block gives a little toward where it was pushed; the turret a little more.
  r.move('base', -0.055 * j * c, 0, 0.055 * j * d);
  r.turn('table', 0, turn, 0).move('table', -0.1 * j * c, -0.02 * Math.max(0, j), 0.1 * j * d);
  r.move('gun', -GUN.back * thrown(since), 0, 0);
  for (let i = 0; i < N; i++) {
    const b = burning((i + 0.5) / N, charge, since), white = clamp01((b - 2.2) * 0.16);
    r.size(`fire${i}`, b > 0.03 ? 1 : 0, 1, smooth(clamp01(b / 0.9)));
    // At rest a faint cold blue is left on the dark metal.
    r.glow(i + 1, 1).tint(i + 1, ...BLUE.map((v, k) => [0.012, 0.022, 0.045][k] + 0.95 * b * lerp(v, WHITE[k], white)));
  }
  const b = since >= 0 ? 3 * Math.exp(-since / 0.3) : charge > 0 ? 0.4 + 2.4 * charge : 0;
  r.glow(BREECH, 1).tint(BREECH, ...BLUE.map((v, k) => 0.03 + b * lerp(v, WHITE[k], 0.5 * charge)));
  r.glow(CHIPS, store * (0.9 - 0.75 * (since < 0 ? smooth(charge) : Math.exp(-since / 0.6))));
  r.glow(SEAMS, since >= 0 ? 0.04 + 1.9 * Math.exp(-since / 0.25) : 0.04 + 1.9 * charge ** 1.4);
  if (o.six) for (let i = 0; i < 6; i++) r.show(`chip${i}`, i < left);
  // The next slug is pushed in from the breech while the rails come home.
  const ready = left <= 0 ? 0 : since < 0 ? 1 : smooth(clamp01((since - 1.5) / 0.4));
  r.show('slug', ready > 0.02).move('slug', -0.5 * (1 - ready), 0, 0);
  return r.done();
}
