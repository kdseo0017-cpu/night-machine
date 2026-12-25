// The old bunker, second drawing: the last module of an older machine, a closed hull of rusted plates. It has sunk in on one
// side, a track lies thrown beside it, and a plate of its roof is gone. See bunkerparts.js for its places and its state.
import { Mesher, mixPaint, own, Rig, rng, tone } from './kit.js';
import { DARK, EARTH, heap, IRON, rubble, RUST, stain, swing, wayIn } from './bunkerparts.js';

const PLATE = own('#68695f', 0.62, 0.15), EDGE = own('#8b897d', 0.5, 0.3), FRAME = own('#3a3835', 0.7, 0.2), SHOE = own('#55504a', 0.6, 0.35), RAG = own('#6d6450', 0.95);
/** How far the hull leans: forward, and down on its right. */
const LEAN = { x: 0.03, z: -0.055 };
const [W, D, H] = [4.5, 3.0, 1.12];
/** The middle of the hull lies so far back: before it is its ramp. */
const MID = -0.4;
let SLANT = 0;

/** One of its track units: a block with thick plates around it, lying along z. */
function track(m, x, y, z, len, turn, worn) {
  m.at(x, y, z, turn, () => {
    m.box(0, 0.2, 0, 0.62, 0.46, len - 0.2, FRAME, { bevel: 0.06 });
    const n = Math.round(len / 0.3);
    for (let i = 0; i < n; i++) if (!worn.includes(i)) m.box(0, 0.44, (i + 0.5 - n / 2) * (len / n), 0.86, 0.12, len / n - 0.06, SHOE, { bevel: 0.035, top: tone(SHOE, 1.2) });
    for (const e of [-1, 1]) for (const h of [0.08, 0.3]) m.box(0, h, e * (len / 2 - 0.02), 0.86, 0.17, 0.12, SHOE, { bevel: 0.035 });
  });
}

export function build({ cap = 1 } = {}) {
  const m = new Mesher();
  const r = rng(14);
  const worn = () => tone(mixPaint(PLATE, RUST, 0.1 + 0.55 * r() * r()), 0.88 + 0.22 * r());
  track(m, -2.12, -0.06, -1.16, 1.7, 0, []);
  track(m, -2.12, -0.02, 0.92, 1.6, 0.06, [2]);
  track(m, 2.14, -0.26, -1.1, 1.7, -0.03, []);

  m.at(0, 0, 0, 0, () => {
    m.box(0, 0.56, MID, W - 0.3, 1.02, D - 0.2, FRAME, { bevel: 0.05 });
    // Plates all around, each with a seam.
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.box(s * (W / 2 - 0.1), 0.62, MID + (i - 1) * (D / 3), 0.2, 0.98, D / 3 - 0.05, worn(), { bevel: 0.06, top: EDGE });
    for (let i = 0; i < 4; i++) m.box((i - 1.5) * (W / 4), 0.62, MID - D / 2 + 0.08, W / 4 - 0.05, 0.98, 0.2, worn(), { bevel: 0.06, top: EDGE });
    for (const s of [-1, 1]) {
      m.box(s * 1.58, 0.62, MID + D / 2 - 0.08, 1.24, 0.98, 0.2, worn(), { bevel: 0.06, top: EDGE });
      m.box(s * 1.58, 0.36, MID + D / 2 + 0.05, 1.0, 0.12, 0.08, FRAME, { bevel: 0.03 });
    }
    // The roof: six heavy plates on a frame. One of them is gone, and one has slipped.
    const [pw, pd] = [(W - 0.24) / 3, (D - 0.24) / 2];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const [x, z] = [(i - 1) * pw, MID + (j - 0.5) * pd];
      if (i === 2 && j === 0) {
        m.plane(x, H + 0.01, z, pw - 0.12, pd - 0.12, DARK);
        for (const k of [-0.26, 0.26]) m.box(x + k * pw, H + 0.06, z, 0.12, 0.12, pd, tone(RUST, 1.1), { bevel: 0.03 });
        m.box(x, H + 0.05, z + 0.1, pw, 0.1, 0.12, tone(RUST, 0.9), { bevel: 0.03 });
      } else {
        const slip = i === 2 ? 0.1 : 0;
        const P = worn();
        m.at(x + slip * 0.6, H + 0.09 + slip * 0.4, z + slip, slip * 0.9, () => {
          m.box(0, 0, 0, pw - 0.05, 0.18, pd - 0.05, P, { bevel: 0.07, top: tone(P, 1.06) });
          for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.cyl(a * (pw / 2 - 0.17), 0.1, b * (pd / 2 - 0.17), 0.055, 0.04, 6, EDGE, { bevel: 0.01 });
        });
      }
    }
    // Canvas that somebody drew over a part of the hole, held down with iron.
    m.fan([[1.0, H + 0.2, -1.62], [1.02, H + 0.2, -0.86], [1.62, H + 0.13, -0.98], [1.74, H + 0.14, -1.6]], RAG);
    m.box(1.06, H + 0.25, -1.2, 0.14, 0.1, 0.62, SHOE, { bevel: 0.03 });
    // A hood of the engine it had, and the stump of its exhaust.
    m.box(-1.42, H + 0.3, -0.92, 1.02, 0.28, 0.86, tone(mixPaint(PLATE, RUST, 0.55), 0.9), { bevel: 0.07 });
    for (let k = 0; k < 4; k++) m.box(-1.42, H + 0.455, -1.2 + k * 0.19, 0.74, 0.05, 0.08, FRAME, { bevel: 0.015 });
    m.cyl(-0.42, H + 0.4, -1.2, 0.19, 0.5, 10, RUST, { cap: false });
    m.cyl(-0.42, H + 0.63, -1.2, 0.16, 0.02, 10, DARK, { bevel: 0 });
    m.cyl(-0.42, H + 0.24, -1.2, 0.27, 0.1, 10, SHOE, { bevel: 0.03 });
    for (const [x, z, a, b, k] of [[0.2, 0.42, 0.2, 0.16, 1], [-0.32, 0.12, 0.13, 0.2, 2], [1.75, 0.5, 0.14, 0.22, 3], [0.36, -0.6, 0.16, 0.12, 4]]) stain(m, x, H + 0.186, z, a, b, k, tone(mixPaint(PLATE, RUST, 0.6), 0.85));
    stain(m, -1.72, H + 0.187, 0.3, 0.32, 0.4, 9, mixPaint(PLATE, EARTH, 0.6));
    m.box(0, 1.14, MID + D / 2 - 0.06, 2.0, 0.2, 0.3, EDGE, { bevel: 0.06 });
    SLANT = wayIn(m, 1.3, [0.12, 1.92], [1.1, MID + D / 2 + 0.06], tone(mixPaint(PLATE, RUST, 0.75), 1.5), tone(SHOE, 1.1), { cheek: 0.22 });
  }, LEAN.x, LEAN.z);

  // The track it lost, link after link, and what else came off.
  for (let i = 0; i < 6; i++) m.at(1.3 + i * 0.21, 0.015 + 0.02 * (i % 2), 1.62 - 0.015 * i * i, -0.12 * i - 0.1, () => m.box(0, 0.05, 0, 0.17, 0.1, 0.62, tone(SHOE, 0.9 + 0.2 * r()), { bevel: 0.03 }));
  rubble(m, [[-1.35, 1.6, 0.13], [-1.1, 1.8, 0.09], [-1.62, 1.85, 0.07]], 6, RUST);
  heap(m, [[2.55, 1.35, 0.25, 0.35], [2.5, 0.5, 0.5, 0.4], [2.52, -0.6, 0.46, 0.42], [2.4, -1.7, 0.5, 0.45], [1.5, -1.92, 0.62, 0.45], [0.3, -1.9, 0.4, 0.4], [-0.9, -1.9, 0.26, 0.35], [-1.6, -1.9, 0.1, 0.3]], 33, EARTH);
  return new Rig('bunker', m, { cap });
}

export function pose(o, s) {
  swing(o.put(s), s, SLANT).done();
}
