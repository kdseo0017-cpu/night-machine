// What the bed (bed.js) and the hospital bed (hospital.js) have in common: where one lies, and how they break.
import { blot, mixPaint, smooth, tone } from './kit.js';

/** Where an otter lies: its middle, and the height of the mattress. */
export const LIE = { x: 0, z: 0.05, y: 0.27 };
/** The top of the mattress. */
export const lie = LIE.y;

// ---- the wreck: a bed has failed at the waist. Its two halves lie askew to each other, the mattress is torn through
// between them, the blanket is dragged off to the floor.

/** What fire leaves on a paint: k = 0 nothing, 1 black. */
export const sooty = (P, k) => mixPaint(P, { c: [0.007, 0.006, 0.005], r: 1, m: 0, g: 0, t: 0 }, Math.max(0, Math.min(1, k)));

/** The two halves: [x, y, z of the pivot, turn, pitch, roll]. Modelled in place, as in the whole bed, and then turned. */
const UPPER = [0, 0.22, -0.67, -0.055, 0.17, 0.05], LOWER = [0.01, 0.165, 0.455, 0.2, -0.13, -0.1], MID = 0.5;
export const upper = (m, fn) => m.at(...UPPER.slice(0, 4), () => m.at(0, -0.2, 0.67, 0, fn), UPPER[4], UPPER[5]);
export const lower = (m, fn) => m.at(...LOWER.slice(0, 4), () => m.at(0, -0.2, -MID, 0, fn), LOWER[4], LOWER[5]);

/** A skin of cloth over rows of points [x, y, z, paint]; its outside is up. */
function skin(m, rows) {
  const d = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]], J = rows.length - 1, I = rows[0].length - 1;
  const normal = (j, i) => {
    const a = d(rows[j][Math.max(0, i - 1)], rows[j][Math.min(I, i + 1)]), b = d(rows[Math.max(0, j - 1)][i], rows[Math.min(J, j + 1)][i]);
    return [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]];
  };
  const k = normal(J >> 1, I >> 1)[1] < 0 ? -1 : 1;
  const at = rows.map((row, j) => row.map(([x, y, z, P], i) => { const n = normal(j, i); return m.v(x, y, z, n[0] * k, n[1] * k, n[2] * k, P); }));
  for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) {
    const c = [at[j][i], at[j + 1][i], at[j + 1][i + 1], at[j][i + 1]];
    m.q(...(k > 0 ? c : c.reverse()));
  }
}

/** How the tear runs across the two halves: a few large bites, no teeth. */
const TEARS = [
  [0.02, 0.02, 0.03, 0.09, 0.1, 0.03, -0.03, -0.045, 0.02, 0.05, 0.0, -0.03, -0.03],
  [-0.05, -0.05, -0.03, 0.02, 0.09, 0.1, 0.05, -0.02, -0.04, 0.0, 0.05, 0.03, 0.03],
];
/** Half a mattress, `w` wide, from its whole end at z0 to the tear at z1: ragged there, burnt and dark inside. */
export function halfMattress(m, w, z0, z1, top, P, tear) {
  const b = 0.035, low = top - 0.14, k = Math.sign(z1 - z0), long = Math.abs(z1 - z0);
  const xs = [-1, -1, -0.9, -0.66, -0.42, -0.2, 0.04, 0.28, 0.5, 0.7, 0.9, 1, 1], rag = TEARS[tear];
  const row = (off, y, torn, black) => xs.map((x, i) => {
    const edge = i === 0 || i === xs.length - 1, side = Math.abs(x) === 1, away = long - off + rag[i] * torn;
    return [(x * w) / 2, edge ? low : Math.min(y, side ? top - b : top), z0 + k * away, sooty(P, black)];
  });
  skin(m, [row(long, low, 0, 0), row(long, top - b, 0, 0), row(long - b, top, 0, 0), row(0.34, top, 0.1, 0), row(0.22, top, 0.4, 0.2), row(0.12, top, 0.8, 0.72), row(0.05, top, 1, 1), row(0, low, 1, 1)]);
}

/** The stuffing that comes out of the tear: x, y, z, size, turn. */
const STUFFING = [[-0.25, 0.14, 0.13, 0.085, 0.3], [-0.13, 0.15, 0.09, 0.1, -0.5], [0.01, 0.13, 0.12, 0.07, 0.4], [0.2, 0.16, 0.01, 0.06, 0.9], [0.27, 0.15, 0.05, 0.045, 0]];
export const stuffing = (m, P) => { for (const [x, y, z, r, turn] of STUFFING) m.at(x, y, z, turn, () => m.ball(0, 0, 0, r * 1.25, r * 0.7, r, P, { seg: 7, rings: 4 })); };
/** The burnt floor under the break. */
export const charred = (m) => blot(m, -0.05, 0.012, 0.07, 0.38, 0.26, 4, sooty({ c: [0, 0, 0], r: 1, m: 0, g: 0, t: 0 }, 1));

/** Its corners [x, z] on the lower half as modelled: head left, head right, foot left, foot right. */
const DRAGGED = [[-0.47, 0.2], [0.31, 0.36], [-0.44, 0.7], [0.32, 0.85]];
/** The blanket, pulled off sideways: over the lower half (`half` = half its width), over the rail on the left (its top at `rail`) and down to the floor. */
export function dragged(m, P, half, rail) {
  const nx = 14, nz = 8, [, y, , , pitch, roll] = LOWER, cp = Math.cos(pitch), sp = Math.sin(pitch), sr = Math.sin(roll), cr = Math.cos(roll), rows = [];
  // How high the point (x, z) of the lower half has to be so that it is `up` above the floor.
  const local = (x, z, up) => 0.2 + (up - y - cp * sr * x + sp * (z - MID)) / (cp * cr);
  for (let j = -1; j <= nz + 1; j++) {
    const v = Math.max(0, Math.min(1, j / nz)), rim = j < 0 || j > nz;
    rows.push(Array.from({ length: nx + 1 }, (_, i) => {
      const u = i / nx, c = DRAGGED, mix = (k) => (c[0][k] * (1 - u) + c[1][k] * u) * (1 - v) + (c[2][k] * (1 - u) + c[3][k] * u) * v;
      const x = mix(0), z = mix(1) + 0.02 * Math.sin(u * 9 + v * 2), fold = 0.5 + 0.5 * Math.sin(v * v * 9 + u * 4.2 + 0.6);
      const off = smooth((-half - 0.03 - x) / 0.08), over = smooth((0.07 - Math.abs(x + half)) / 0.04), floor = local(x, z, 0.015);
      const h = (lie + 0.012 + Math.max(0, rail - lie) * over) * (1 - off) + floor * off + fold * (0.028 + 0.03 * (1 - u));
      return [x, rim ? Math.max(h - 0.05, local(x, z, 0)) : h, z, sooty(tone(P, 0.84 + 0.2 * fold), rim ? 0.45 : 0.75 * (1 - smooth((v + 0.1) / 0.3)) * smooth(1.2 - Math.abs(u - 0.62) * 2.6))];
    }));
  }
  skin(m, rows);
}
