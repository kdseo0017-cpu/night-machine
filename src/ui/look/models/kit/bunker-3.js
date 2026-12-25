// The old bunker, third drawing: a long vault of ribbed steel, closed in front by a wall of squared timber, with earth thrown
// over its flanks and its back. See bunkerparts.js for its places and its state.
import { Mesher, mixPaint, own, Rig, rng, tone } from './kit.js';
import { DARK, EARTH, heap, IRON, rubble, RUST, swing, wayIn } from './bunkerparts.js';

const ZINC = own('#7b7f80', 0.5, 0.35), WOOD = own('#6a5139', 0.85), SACK = own('#82745a', 0.96);
/** Half its width, its height, where it ends behind and in front. */
const [R, HIGH, BACK, FRONT] = [2.24, 1.62, -1.9, 0.96];
const RIBS = 8;
let SLANT = 0;
const ROUND = 16;

/** A place on the vault: `u` = 0 on the left foot, 1 on the right one. */
const arch = (u, more = 0) => { const a = Math.PI * (1 - u); return [Math.cos(a) * (R + more), Math.max(-0.05, Math.sin(a) * (HIGH + more))]; };

export function build({ cap = 1 } = {}) {
  const m = new Mesher();
  const r = rng(27);
  // The sheets between the ribs, and the ribs: thick bands that stand out.
  const step = (FRONT - BACK) / RIBS;
  const band = (z0, z1, more, paintOf) => {
    for (let i = 0; i < ROUND; i++) {
      const [a, b] = [arch(i / ROUND, more), arch((i + 1) / ROUND, more)];
      const P = paintOf(i);
      const n = (p) => { const l = Math.hypot(p[0] / (R * R), p[1] / (HIGH * HIGH)) || 1; return [p[0] / (R * R) / l, p[1] / (HIGH * HIGH) / l]; };
      const [na, nb] = [n(a), n(b)];
      const v = [[a, z1, na], [b, z1, nb], [b, z0, nb], [a, z0, na]].map(([p, z, q]) => m.v(p[0], p[1], z, q[0], q[1], 0, P));
      m.q(v[0], v[1], v[2], v[3]);
    }
  };
  /** The two edges of a rib. */
  const edge = (z, face, P) => {
    for (let i = 0; i < ROUND; i++) {
      const [a, b, c, d] = [arch(i / ROUND), arch((i + 1) / ROUND), arch((i + 1) / ROUND, 0.1), arch(i / ROUND, 0.1)].map(([x, y]) => [x, y, z]);
      m.quad(...(face > 0 ? [a, b, c, d] : [b, a, d, c]), [0, 0, face], P);
    }
  };
  for (let k = 0; k < RIBS; k++) {
    const [z0, z1] = [BACK + k * step, BACK + (k + 1) * step];
    const old = 0.3 + 0.6 * r();
    // Rust runs down from the crown.
    const spots = Array.from({ length: ROUND }, () => r());
    const sheet = (i) => tone(mixPaint(ZINC, RUST, Math.min(0.92, old * 0.75 + 0.6 * spots[i] ** 2)), 0.78 + 0.12 * spots[(i + 5) % ROUND]);
    band(z0, z1, 0, sheet);
    const rib = (i) => tone(mixPaint(ZINC, RUST, Math.min(0.8, old * 0.5 + 0.5 * spots[(i + 3) % ROUND] ** 3)), 1.12);
    band(z0 + step * 0.3, z0 + step * 0.72, 0.1, rib);
    edge(z0 + step * 0.72, 1, tone(ZINC, 0.7));
    edge(z0 + step * 0.3, -1, tone(ZINC, 0.7));
  }
  // The front: squared timber, one beam on the other, inside a steel hoop.
  const face = FRONT - 0.12;
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const [y0, y1] = [i * 0.25, i * 0.25 + 0.235];
    const out = R * Math.sqrt(Math.max(0, 1 - (y1 / (HIGH - 0.04)) ** 2)) - 0.04;
    const from = i < 5 ? 0.78 : 0;
    if (out > from + 0.1) m.box(s * (from + out) / 2, (y0 + y1) / 2, face, out - from, y1 - y0, 0.2, tone(WOOD, 0.82 + 0.36 * r()), { bevel: 0.035 });
  }
  band(FRONT - 0.02, FRONT + 0.16, 0.12, () => tone(mixPaint(IRON, RUST, 0.5), 1.15));
  edge(FRONT + 0.16, 1, tone(IRON, 0.9));
  m.box(0, 1.2, FRONT + 0.12, 2.1, 0.24, 0.34, tone(WOOD, 1.12), { bevel: 0.05 });
  SLANT = wayIn(m, 1.3, [0.12, 1.96], [1.14, FRONT + 0.2], tone(mixPaint(IRON, RUST, 0.5), 1.9), tone(WOOD, 1.1), { cheek: 0.26 });
  // A stove pipe through the crown, a hatch beside it, and a sheet that was nailed over a hole.
  m.cyl(-0.5, HIGH + 0.16, -0.62, 0.15, 0.62, 10, RUST, { bevel: 0.01 });
  m.cyl(-0.5, HIGH + 0.52, -0.62, 0.26, 0.12, 10, IRON, { r2: 0.12, bevel: 0.03, top: tone(IRON, 1.2) });
  m.cyl(-0.5, HIGH - 0.02, -0.62, 0.27, 0.16, 10, IRON, { bevel: 0.03 });
  m.at(0.86, HIGH * 0.955, 0.1, 0.12, () => {
    m.box(0, 0.06, 0, 0.92, 0.07, 0.8, mixPaint(ZINC, WOOD, 0.45), { bevel: 0.02 });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.cyl(a * 0.38, 0.11, b * 0.32, 0.045, 0.03, 6, IRON, { bevel: 0.008 });
  }, 0, -0.32);
  // Sacks of earth on both sides of the way in.
  for (const s of [-1, 1]) for (const [x, y, z, turn] of [[1.22, 0, 1.62, 0.1], [1.68, 0, 1.56, -0.12], [2.12, 0, 1.42, 0.24], [1.34, 0, 1.3, 0.1], [1.8, 0, 1.24, 0.2], [1.44, 0.2, 1.46, -0.06], [1.9, 0.2, 1.38, 0.16]]) {
    m.at(s * x, y, z, s * turn, () => m.ball(0, 0.12, 0, 0.25, 0.14, 0.17, tone(SACK, 0.82 + 0.3 * r()), { seg: 8, rings: 5 }));
  }
  rubble(m, [[2.42, 1.1, 0.15], [-2.42, 1.2, 0.12]], 8, tone(EARTH, 0.9));
  // Earth over its flanks; behind, it lies up to the crown.
  heap(m, [[2.2, 0.95, 0.4, 0.3], [2.05, 0.4, 0.8, 0.45], [1.9, -0.3, 1.0, 0.65], [1.75, -0.9, 1.15, 0.8], [1.3, -1.25, 1.34, 1.0], [0.6, -1.3, 1.6, 1.05], [-0.2, -1.45, 1.68, 0.95], [-1.0, -1.4, 1.5, 1.0], [-1.6, -1.2, 1.2, 0.95], [-1.9, -0.6, 1.02, 0.66], [-2.0, 0.0, 0.85, 0.52], [-2.12, 0.5, 0.6, 0.4], [-2.22, 0.95, 0.3, 0.3]], 45, EARTH);
  return new Rig('bunker', m, { cap });
}

export function pose(o, s) {
  swing(o.put(s), s, SLANT).done();
}
