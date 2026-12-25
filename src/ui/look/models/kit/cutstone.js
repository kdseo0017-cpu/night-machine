// Blocks cut from the granite of the first walls (wall.js), for what is built of stone indoors: the bed and the stone bin.
// Square, with a dressed face: not smooth, but slightly uneven, and its edges are finely chipped, as a chisel leaves them.
//   cut(m, n, x0, x1, z0, z1, high, how) lays block number `n` on the floor; every number is another piece of the same rock.
//     how = { low: what it lies on, pale: how light its face is against the usual one, sides: the same for what stands upright }
import { mixPaint, paint, tone } from './geo.js';
import { granite, freshGranite } from './wall.js';
import { hash2, vnoise } from '../core/rng.js';

/** The cool grey veins of the rock: under the warm lamps of a room the brown ones look like the floor. */
const VEIN = paint('#5b6168', 0.94);
/** How much paler a dressed face is than a wall left rough. */
const DRESSED = 1.72;
/** How far apart the points lie along an edge, and where they lie across it. */
const STEP = 0.075, RIM = [0, 0.014, 0.036];

/** The rock of block `n` at a point of its face: large patches, and finer grain in them. */
export function stone(n, x, z) {
  const u = x + n * 3.7, v = z + n * 2.9, patch = vnoise(u * 4.5, v * 4.5, 61), grain = vnoise(u * 17, v * 17, 62);
  return { ...tone(mixPaint(granite(u, v), VEIN, 0.78), DRESSED * (0.92 + 0.05 * (n % 4)) * (0.78 + 0.26 * patch + 0.2 * grain)), r: 0.94 };
}
/** How uneven its face is. */
const face = (n, x, z) => 0.011 * vnoise((x + n) * 7, z * 7, 63) + 0.007 * vnoise(x * 19, (z + n) * 19, 64);

/** The points along one side of a face, from a to b: close together at both ends. */
function cuts(a, b) {
  const l = b - a, rim = RIM.filter((r) => r < l * 0.4), last = rim[rim.length - 1], parts = Math.max(1, Math.round((l - 2 * last) / STEP));
  return [...rim, ...Array.from({ length: parts - 1 }, (_, i) => last + ((l - 2 * last) * (i + 1)) / parts), ...rim.map((r) => l - r).reverse()].map((r) => a + r);
}

export function cut(m, n, x0, x1, z0, z1, high, { low = 0, pale = 1, sides = 1 } = {}) {
  const xs = cuts(x0, x1), zs = cuts(z0, z1), I = xs.length - 1, J = zs.length - 1;
  /** How much has chipped off the edge here: a little everywhere, and a real chip now and then. */
  const chip = (x, z) => { const k = vnoise((x + n * 1.3) * 11, (z - n) * 11, 65); return 0.004 + 0.008 * vnoise(x * 23, z * 23, 66) + 0.13 * Math.max(0, k - 0.64); };
  const points = zs.map((z, j) => xs.map((x, i) => {
    const d = Math.min(x - x0, x1 - x, z - z0, z1 - z), c = chip(x, z), k = Math.max(0, 1 - d / (0.02 + c));
    // The outline follows the chips, too.
    const sx = i === 0 ? 1 : i === I ? -1 : 0, sz = j === 0 ? 1 : j === J ? -1 : 0;
    return { x: x + sx * c * 0.7, z: z + sz * c * 0.7, y: high - 0.012 + face(n, x, z) - (0.012 + c) * k * k, k, c, i, j, ix: x, iz: z };
  }));
  const e = 0.02, top = points.map((row) => row.map((p) => {
    const hx = face(n, p.ix + e, p.iz) - face(n, p.ix - e, p.iz), hz = face(n, p.ix, p.iz + e) - face(n, p.ix, p.iz - e);
    const ox = p.ix - x0 < 0.03 ? -1 : x1 - p.ix < 0.03 ? 1 : 0, oz = p.iz - z0 < 0.03 ? -1 : z1 - p.iz < 0.03 ? 1 : 0;
    // What has just been broken is paler.
    const P = mixPaint(tone(stone(n, p.ix, p.iz), pale), tone(freshGranite, 1.05 * pale), Math.min(0.85, p.k * (0.22 + 20 * Math.max(0, p.c - 0.012))));
    return m.v(p.x, p.y, p.z, (-hx / (2 * e)) * 1.6 + ox * p.k, 1, (-hz / (2 * e)) * 1.6 + oz * p.k, P);
  }));
  for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) {
    // The diagonal goes this way or that, or it shows as a pattern.
    const [a, b, c, d] = [top[j + 1][i], top[j + 1][i + 1], top[j][i + 1], top[j][i]];
    if (hash2(i + n * 31, j, 67) < 0.5) m.q(a, b, c, d); else m.q(b, c, d, a);
  }
  // The four upright faces get less light, as the front of a wall does, and least at the floor.
  const row = (list, dx, dz) => {
    const ids = list.map((p) => { const P = tone(stone(n, p.ix + p.iz, 0.3), 0.56 * sides); return [m.v(p.x, p.y, p.z, dx, 0.3, dz, P), m.v(p.x, low, p.z, dx, 0, dz, tone(P, 0.55))]; });
    for (let i = 0; i + 1 < ids.length; i++) m.q(ids[i][1], ids[i + 1][1], ids[i + 1][0], ids[i][0]);
  };
  row(points[J], 0, 1);
  row([...points[0]].reverse(), 0, -1);
  row(points.map((r) => r[I]).reverse(), 1, 0);
  row(points.map((r) => r[0]), -1, 0);
}
