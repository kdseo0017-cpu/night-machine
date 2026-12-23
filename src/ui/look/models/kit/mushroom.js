// The laboratory shelf in dark earth-brown steel, its trays full of peat, with thick heads of mushrooms. No lamp, no power.
//   state: { x, z, yaw, grow: 0..1, hurt }
import { breakShelf, END, shelf } from './growshelf.js';
import { clamp01, Mesher, mixPaint, own, Rig, rng, slots, tone } from './kit.js';

/**
 * The flush: bed, x, z behind the front of the bed, radius, bare stem, lean toward the front, lean to the left. The
 * first two stand apart on a long stem and lie over, as they do at the edge of a clump: there the mushroom shows from
 * the side. Then the heads, four things to a bed at most, behind the board, so that it stays one long line.
 */
const CAPS = [
  [0, 0.145, 0.134, 0.098, 0.125, 0.55, -1.02],
  [2, 0.115, 0.137, 0.08, 0.105, 0.55, -1.02],
  [0, -0.2, 0.105, 0.115, 0, -0.006, 0.004],
  [0, -0.021, 0.09, 0.101, 0, 0.128, -0.228],
  [0, -0.375, 0.083, 0.09, 0, 0.016, 0.239],
  [1, 0.108, 0.105, 0.112, 0, 0.002, -0.001],
  [1, -0.088, 0.087, 0.1, 0, 0.025, 0.223],
  [1, 0.35, 0.087, 0.094, 0, 0.02, -0.2],
  [1, -0.232, 0.127, 0.073, 0, -0.05, 0.2],
  [2, -0.185, 0.091, 0.097, 0, -0.015, -0.01],
  [2, -0.34, 0.095, 0.085, 0, -0.017, 0.187],
  [2, -0.048, 0.069, 0.072, 0, 0.3, -0.167],
];

/** A mushroom standing at the origin, its cap on `long` of bare stem; `side` = it is seen from the side, its cut foot too. */
function mushroom(m, q, long, side, W) {
  const seg = q > 0.082 ? 12 : 9, high = side ? 1.4 : 1.2;
  const cap = [[q * 0.3, long + q * 0.42], [q * 0.92, long + q * 0.3], [q, long + q * 0.54], [q * 0.8, long + q * (high - 0.24)], [q * 0.42, long + q * (high - 0.05)], [0, long + q * high]];
  const paints = [W.gill, W.rim, W.side, W.top, W.top];
  if (q < 0.082) cap.splice(4, 1);
  const from = side ? 0 : 1;
  m.lathe(0, 0, 0, cap.slice(from), seg, W.top, { paintFn: (i) => paints[i + from] });
  if (side) m.lathe(0, 0, 0, [[0, 0], [q * 0.5, 0, true], [q * 0.42, long + q * 0.4]], 7, W.stem);
}
/** The peat in a tray: a low loaf, a little uneven, dark at the foot of its walls. */
function peat(m, { y, z0, z1 }, P, seed) {
  const r = rng(seed), rows = [], along = [-END, -0.22, 0.08, 0.3, END];
  for (const [at, h, k] of [[0, 0, 0.55], [0.16, 0.8, 0.8], [0.5, 1, 1.1], [0.84, 0.8, 1.15], [1, 0, 0.8]]) {
    rows.push(along.map((x, i) => {
      const any = i === 0 || i === along.length - 1 ? 0 : r() - 0.5;
      return m.v(x, y - 0.062 + h * (0.036 + 0.014 * any), z0 + (z1 - z0) * at, any * 0.3, 1, (at - 0.5) * 1.1, tone(P, k * (1 + 0.25 * any)));
    }));
  }
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < along.length; i++) m.q(rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1], rows[j][i]);
}

export function build({ cap = 1 } = {}) {
  const C = slots('mushroom');
  const white = { ...own('#c3b59d', 0.75), t: 1 }, shade = { ...own('#6f5c47', 0.85), t: 1 };
  const W = { top: white, side: mixPaint(white, shade, 0.14), rim: mixPaint(white, shade, 0.55), gill: shade, stem: mixPaint(white, shade, 0.34) };
  const earth = { ...tone(mixPaint(C.soil, C.frame, 0.62), 0.95), r: 0.42, m: 0.35 };
  const m = new Mesher();
  shelf(m, C, { steel: earth, bed: tone(C.dark, 0.6), bar: () => tone(C.copper, 0.8) }, (i, tray) => {
    m.part(`peat${i}`, 0, tray.y, tray.mid, () => peat(m, tray, mixPaint(tone(C.soil, 0.62), C.dark, 0.25), i + 5), `tray${i}`);
    CAPS.forEach(([bed, x, behind, q, long], n) => {
      if (bed !== i) return;
      // It rests on the peat: a head with the rim of its cap, one that lies over with the foot of its stem.
      const y = tray.y - 0.022, z = tray.z1 + 0.004 - behind;
      m.part(`cap${n}`, x, y, z, () => m.at(x, n < 2 ? y : y - q * 0.3, z, n * 1.3, () => mushroom(m, q, long, n < 2, W)), `tray${i}`);
    });
  });
  return new Rig('mushroom', m, { cap, tints: 2 });
}

export function pose(o, s) {
  const g = clamp01(s.grow ?? 1), r = o.put(s);
  // Every second rack has its flush the other way round, so that a row of them makes no pattern.
  const side = (Math.floor(s.x || 0) + Math.floor(s.z || 0)) % 2 === 0 ? 1 : -1;
  const swell = 0.44 + 0.56 * g * g;
  CAPS.forEach(([bed, x, , q, , lx, lz], i) => {
    // One or two heads to a tray first, the others in the second third, those that lie over in the last. As in a real
    // flush they swell most at the end: single heads until then, only what is ripe closes to a white clump.
    const from = i < 2 ? 0.68 : q > 0.095 ? 0.06 : 0.36, k = clamp01((g - from) * 8) * swell;
    r.move(`cap${i}`, (side - 1) * x).turn(`cap${i}`, lx * k, 0, side * lz * k).size(`cap${i}`, k);
    // Under the fallen tray, and in its upper end, nothing is left.
    if (s.hurt && ((bed === 1 && side * x < 0.2) || (bed === 2 && side * x < 0.05))) r.hide(`cap${i}`);
  });
  // Young heads are still half in the peat and take its colour; only what is ripe is pale.
  const pale = 0.65 + 0.35 * g * g;
  r.tint(1, pale, pale * 0.97, pale * 0.92);
  breakShelf(r, s.hurt);
  r.done();
}
