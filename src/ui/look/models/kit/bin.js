// The material rack: a bin of four upright granite slabs, as old coal bunkers and grain stores are built [director 2026-12-25].
// Its thick rim is pale and its inside deep and dark, so that it stands out from the floor. No metal, no ornament.
// Bins that touch share the slab between them. The game does not use it yet: the director chooses between two drawings, open at the top (`bin`), or with a thin lid of stone (`lidBin`).
//   state: { x, z, yaw, open: 0..1, joins: { left, right, front, back } = another one stands there, hurt }
import { cut, stone } from './cutstone.js';
import { clamp01, Mesher, Rig, smooth, tone } from './kit.js';

/** Its outer face, how thick a slab is, how high it stands, and how high its floor lies. */
const OUT = 0.497, THICK = 0.115, HIGH = 0.5, FLOOR = 0.06;
const IN = OUT - THICK;
/** Two bundles in each quarter, one on the other, not quite in line. [x, height, z, turn], from the back to the front. */
export const shelves = [[-0.185, -0.185, 0.1], [0.185, -0.18, -0.07], [-0.18, 0.185, -0.09], [0.185, 0.185, 0.06]].flatMap(([x, z, turn]) => [0, 0.16].map((up) => [x, FLOOR + up, z, turn]));

/** The lid: how thick it is, how far below the rim it lies, and how much room it has on every side. */
const LID = { thick: 0.035, deep: 0.022, gap: 0.014 };

function bin(m) {
  m.plane(0, FLOOR, 0, 1, 1, tone(stone(9, 0, 0), 0.2));
  // The slabs at the front and the back lie on over those of the sides, or their corners would shine through one another.
  const inside = { pale: 1.34, sides: 0.42 }, side = { ...inside, sides: 0.5 };
  m.part('left', -OUT, 0, 0, () => cut(m, 3, -OUT, -IN, -OUT + 0.004, OUT - 0.004, HIGH - 0.012, side));
  m.part('right', OUT, 0, 0, () => cut(m, 4, IN, OUT, -OUT + 0.004, OUT - 0.004, HIGH - 0.012, side));
  m.part('back', 0, 0, -OUT, () => cut(m, 1, -OUT, OUT, -OUT, -IN, HIGH, inside));
  m.part('front', 0, 0, OUT, () => cut(m, 2, -OUT, OUT, IN, OUT, HIGH, { pale: 1.34 }));
}

/** Of two that touch only one has the slab between them, and it stands on the border: so it is as thick as any other. */
function slabs(r, { joins: j = {}, hurt }) {
  const half = 0.5 - (OUT + IN) / 2;
  r.show('left', !j.left).show('back', !j.back);
  if (j.right) r.move('right', half, 0, 0);
  if (j.front) r.move('front', 0, 0, half);
  if (hurt) r.turn('front', 0.25, 0.08, 0).move('front', 0.02, 0, 0.02);
  return r;
}

export function build({ cap = 1 } = {}) {
  const m = new Mesher();
  bin(m);
  return new Rig('bin', m, { cap });
}
export const pose = (o, s) => void slabs(o.put(s), s).done();

const HALF = IN - LID.gap, TOP = HIGH - LID.deep, DEG = Math.PI / 180;
export function buildLid({ cap = 1 } = {}) {
  const m = new Mesher();
  bin(m);
  m.part('lid', 0, TOP, -HALF, () => {
    cut(m, 6, -HALF, HALF, -HALF, HALF, TOP, { low: TOP - LID.thick, pale: 0.98 });
    m.quad([-HALF, TOP - LID.thick, -HALF], [HALF, TOP - LID.thick, -HALF], [HALF, TOP - LID.thick, HALF], [-HALF, TOP - LID.thick, HALF], [0, -1, 0], tone(stone(6, 0, 0), 0.7));
  });
  return new Rig('lidBin', m, { cap });
}
export function poseLid(o, s) {
  const r = slabs(o.put(s), s), { joins: j = {} } = s, half = 0.5 - (OUT + IN) / 2, k = (half * ((j.left ? -1 : 0) + (j.right ? 1 : 0))) / 2, q = clamp01(s.open ?? 0);
  // Where a neighbour stands the opening is a little wider, and so is the lid.
  const wide = 1 + (half * ((j.left ? 1 : 0) + (j.right ? 1 : 0))) / (2 * HALF), long = 1 + (half * ((j.back ? 1 : 0) + (j.front ? 1 : 0))) / (2 * HALF);
  r.size('lid', wide, 1, long).move('lid', k, 0, j.back ? -half : 0);
  // It is tipped up, sinks into the bin and leans on the slab at the back: it never hangs over what stands beside or behind it.
  const up = smooth(clamp01(q / 0.7)), down = smooth(clamp01((q - 0.45) / 0.55));
  r.turn('lid', -101 * DEG * up).move('lid', 0, -0.4 * down + 0.05 * up * (1 - down), 0.1 * down);
  r.done();
}
