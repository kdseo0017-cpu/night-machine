// The old bunker, first drawing: a low fort of poured concrete with leaning walls and a thick roof slab, its back dug into
// the earth. One corner of the slab is broken off and shows its bars. See bunkerparts.js for its places and its state.
import { crack, Mesher, mixPaint, own, Rig, tone } from './kit.js';
import { DARK, EARTH, heap, IRON, rubble, RUST, stain, swing, wayIn } from './bunkerparts.js';

/** 0.93 is the mark of poured concrete for the shader (../../gl/rock.ts). */
const CAST = 0.93;
const TOP = own('#77746d', CAST), RIM = own('#8d8a82', CAST), SIDE = own('#98907f', CAST), RAW = own('#5d5a55', 1);
const [HIGH, SLAB] = [1.02, 1.36];

/** An outline with cut corners: half its width, its back and its front, and how much each corner loses (back left, back right, front right, front left). */
const outline = (w, back, front, [bl, br, fr, fl]) => [[-w, back + bl], [-w + bl, back], [w - br, back], [w, back + br], [w, front - fr], [w - fr, front], [-w + fl, front], [-w, front - fl]];
/** Walls that lean: from one outline up to another with as many corners. */
function lean(m, foot, head, y0, y1, P) {
  foot.forEach((a, i) => {
    const j = (i + 1) % foot.length, [b, c, d] = [foot[j], head[j], head[i]];
    const Q = tone(P, 0.94 + 0.07 * ((i * 5) % 3));
    m.fan([[a[0], y0, a[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], [b[0], y0, b[1]]], Q);
  });
}

/** How steep its door lies. */
let SLANT = 0;

export function build({ cap = 1 } = {}) {
  const m = new Mesher();
  lean(m, outline(2.46, -1.95, 1.5, [0.8, 0.8, 0.8, 0.8]), outline(2.14, -1.68, 1.2, [0.72, 0.72, 0.72, 0.72]), -0.05, HIGH, SIDE);
  // The slab lies over the walls; its corner on the right is gone.
  m.prism(outline(2.3, -1.8, 1.3, [0.75, 0.75, 1.15, 0.75]), HIGH - 0.02, SLAB, TOP, { bevel: 0.11, rim: RIM, side: SIDE, flat: true });
  // A step in the slab, and on it the low tower one looked out from.
  m.prism(outline(1.5, -1.45, 0.62, [0.4, 0.4, 0.4, 0.4]), SLAB - 0.02, SLAB + 0.16, tone(TOP, 0.95), { bevel: 0.07, rim: RIM, side: SIDE, flat: true });
  const [tx, tz, ty] = [-0.62, -0.5, SLAB + 0.14];
  m.cyl(tx, ty + 0.08, tz, 0.66, 0.16, 12, SIDE, { smooth: false, bevel: 0.03, top: TOP });
  m.cyl(tx, ty + 0.2, tz, 0.5, 0.12, 12, DARK, { cap: false });
  m.cyl(tx, ty + 0.36, tz, 0.64, 0.24, 12, tone(SIDE, 1.03), { smooth: false, r2: 0.56, bevel: 0.08, top: tone(TOP, 1.06) });
  // Air for whoever is inside, and the iron lid it came with.
  m.cyl(0.85, SLAB + 0.3, -0.72, 0.17, 0.36, 10, RUST, { bevel: 0.02 });
  m.cyl(0.85, SLAB + 0.5, -0.72, 0.29, 0.12, 10, IRON, { r2: 0.2, bevel: 0.05, top: tone(RUST, 1.3) });
  m.cyl(0.55, SLAB + 0.17, 0.12, 0.27, 0.07, 12, IRON, { bevel: 0.025, top: mixPaint(IRON, RUST, 0.6) });
  m.box(0.55, SLAB + 0.225, 0.12, 0.3, 0.05, 0.06, tone(IRON, 1.3), { bevel: 0.015 });

  // The way in, before the leaning wall.
  SLANT = wayIn(m, 1.36, [0.12, 1.98], [1.12, 1.16], tone(mixPaint(IRON, RUST, 0.45), 1.9), SIDE);
  m.box(0, 1.2, 1.1, 2.2, 0.3, 0.3, SIDE, { bevel: 0.08, top: RIM });
  // Where the corner broke off: a raw face, the bars bent out of it, and what fell.
  m.fan([[1.13, HIGH - 0.02, 1.31], [2.31, HIGH - 0.02, 0.13], [2.2, SLAB - 0.08, 0.16], [1.16, SLAB - 0.08, 1.2]], RAW);
  for (const [k, up, out] of [[0.12, 0.1, 0.34], [0.36, -0.12, 0.5], [0.6, 0.16, 0.3], [0.84, -0.05, 0.46]]) {
    const [x, z] = [1.13 + k * 1.18, 1.31 - k * 1.18];
    m.tube([[x - 0.1, 1.2, z - 0.1, 0.03], [x + out * 0.4, 1.2 + up * 0.3, z + out * 0.35, 0.03], [x + out * 0.7, 1.2 + up, z + out * 0.75, 0.026]], 5, RUST);
  }
  rubble(m, [[1.98, 1.36, 0.3], [2.34, 0.98, 0.2], [1.62, 1.74, 0.17], [2.42, 1.6, 0.13], [1.98, 1.86, 0.1], [2.2, 1.25, 0.14]], 5, RAW);
  // What the weather did to the roof.
  const y = SLAB + 0.006;
  crack(m, [[-2.05, 0.55], [-1.7, 0.72], [-1.6, 0.94], [-1.2, 1.12]], 0.06, y, tone(RAW, 0.4));
  crack(m, [[1.36, 0.92], [1.66, 0.5], [1.6, 0.14], [1.97, -0.3]], 0.07, y, tone(RAW, 0.4));
  stain(m, 1.86, y - 0.002, -0.95, 0.3, 0.45, 3, tone(TOP, 0.78));
  stain(m, -1.85, y - 0.002, 0.1, 0.24, 0.62, 8, tone(TOP, 0.82));
  stain(m, 0.95, SLAB + 0.146, -0.55, 0.42, 0.34, 12, mixPaint(TOP, RUST, 0.35));

  // Earth that the wind left on it.
  stain(m, -1.75, y - 0.001, -1.2, 0.42, 0.34, 17, mixPaint(TOP, EARTH, 0.6));
  stain(m, 0.55, SLAB + 0.147, 0.42, 0.5, 0.12, 19, mixPaint(TOP, EARTH, 0.55));
  // It is dug in: earth up to the slab behind it, less and less toward the front.
  heap(m, [[2.5, 0.5, 0.08, 0.2], [2.42, 0.1, 0.45, 0.42], [2.4, -0.9, 0.85, 0.55], [1.85, -1.8, 1.05, 0.5], [0.8, -1.95, 1.12, 0.45], [-0.4, -1.95, 1.02, 0.45], [-1.7, -1.85, 1.1, 0.5], [-2.4, -1.0, 0.9, 0.55], [-2.44, 0.1, 0.6, 0.45], [-2.45, 0.8, 0.25, 0.35], [-1.8, 1.5, 0.2, 0.3], [-1.2, 1.62, 0.1, 0.22]], 21, EARTH);
  return new Rig('bunker', m, { cap });
}

export function pose(o, s) {
  swing(o.put(s), s, SLANT).done();
}
