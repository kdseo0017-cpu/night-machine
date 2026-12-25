// A rack of a seed-potato laboratory: three shallow pale trays of water in one dark frame, a slim warm lamp low in both ends of each.
//   state: { x, z, yaw, grow: 0..1, below 0 = nothing is sown yet, wither: 0..1 = how far it has died without light, mode: 'nopower' = its lamps are out, hurt }
import { breakShelf, END, shelf } from './growshelf.js';
import { clamp01, lerp, Mesher, mixPaint, own, Rig, slots, statusLight, tone } from './kit.js';

/** The plants of a tray stand at one distance. */
const PITCH = 0.287;
/** Tint channels: 1 is the status light; the broad leaves and the young ones die in different browns. */
const LEAF = 2, YOUNG = 3;

/** A broad leaf from the point (X, y, Z) outwards, folded along its rib, its tip hanging. */
function leaf(m, X, Z, y, turn, long, wide, up, paint, rib, under) {
  const c = Math.cos(turn), s = Math.sin(turn), w = wide / 2, rise = long * up;
  const at = (d, side, h) => [X + c * d * long + s * side * w, y + h, Z - s * d * long + c * side * w];
  const B = at(0, 0, 0), M1 = at(0.34, 0, rise * 0.8), M2 = at(0.74, 0, rise), T = at(1, 0, rise * 0.62);
  const half = (k) => [at(0.3, k * 0.8, rise * 0.8 + w * 0.26), at(0.66, k, rise + w * 0.16), at(0.91, k * 0.55, rise * 0.8)];
  const [L1, L2, L3] = half(-1), [R1, R2, R3] = half(1), mid = new Set([B, M1, M2]);
  // Each half has one normal: the fold is the only edge in a leaf.
  const side = (nx, ny, nz, P, list) => {
    const seen = new Map();
    const id = (p) => {
      if (!seen.has(p)) seen.set(p, m.v(p[0], p[1], p[2], nx, ny, nz, mid.has(p) ? rib : P));
      return seen.get(p);
    };
    for (const f of list) m.t(...f.map(id));
  };
  side(-s * 0.32, 1, -c * 0.32, paint, [[B, M1, L1], [M1, M2, L2], [M1, L2, L1], [M2, L3, L2], [M2, T, L3]]);
  side(s * 0.32, 1, c * 0.32, tone(paint, 0.88), [[B, R1, M1], [M1, R1, R2], [M1, R2, M2], [M2, R2, R3], [M2, R3, T]]);
  const [b, l1, l2, l3, e, r3, r2, r1] = [B, L1, L2, L3, T, R3, R2, R1].map(([x, h, z]) => [x, h - 0.012, z]);
  side(0, -1, 0, under, [[b, l1, l2], [b, l2, l3], [b, l3, e], [b, e, r3], [b, r3, r2], [b, r2, r1]]);
}

export function build({ cap = 1 } = {}) {
  const C = slots('potato');
  const pale = tone(mixPaint(C.light, C.mark, 0.3), 0.76), water = mixPaint(C.water, C.light, 0.08);
  const green = { ...own('#4c9440', 0.62), t: LEAF }, young = { ...own('#7fb24b', 0.6), t: YOUNG }, tuber = own('#cfa978', 0.8);
  const under = tone(green, 0.3), lamp = tone(C.sun, 0.75);
  const m = new Mesher();
  shelf(m, C, { steel: pale, bed: tone(pale, 0.42), bar: (i) => ({ ...lamp, g: i === 2 ? 3 : 2 }) }, (i, { y, mid, z0, z1 }) => {
    const floor = y - 0.055, z = mid - 0.01;
    m.part(`water${i}`, 0, floor, mid, () => m.plane(0, floor, mid, 2 * END, z1 - z0, water), `tray${i}`);
    // The leaves over the tubers stay short, so that each tuber lies whole under the sky.
    const bare = (k, n) => (n === 5 && k < 2) || (n === 4 && k > 0);
    for (let k = 0; k < 3; k++) {
      const x = (k - 1) * PITCH, id = i * 3 + k, spin = 0.09 * Math.sin(id * 2.4);
      m.part(`plant${id}`, x, floor, z, () => m.cyl(x, floor + 0.012, z, 0.05, 0.024, 7, C.dark, { bevel: 0 }), `tray${i}`);
      m.part(`crown${id}`, x, floor + 0.03, z, () => {
        for (let n = 0; n < 4; n++) leaf(m, x, z, floor + 0.085, id * 0.61 + n * 1.571, n % 2 ? 0.09 : 0.108, 0.085, 0.5, n % 2 ? young : tone(young, 0.9), tone(young, 1.18), under);
      }, `plant${id}`);
      m.part(`skirt${id}`, x, floor + 0.03, z, () => {
        for (let n = 0; n < 6; n++) leaf(m, x, z, floor + 0.03, spin + n * 1.0472, bare(k, n) ? 0.115 : n % 2 ? 0.165 : 0.152, 0.138, 0.42, n % 2 ? green : tone(green, 0.84), tone(green, 1.22), under);
      }, `plant${id}`);
    }
    // The crop: tubers in the open water at the front lip, between the plants.
    for (const k of [-1, 1]) {
      const x = k * PITCH * 0.5, zt = z1 - 0.045;
      m.part(`tuber${i}${k}`, x, floor, zt, () => m.at(x, floor + 0.035, zt, k * 0.12, () => m.ball(0, 0, 0, 0.082, 0.06, 0.056, tuber, { seg: 10, rings: 3, half: true })), `tray${i}`);
    }
  });
  // The status light on the end frame.
  m.ball(0.465, 0.38, -0.462, 0.03, 0.024, 0.03, C.status, { seg: 8, rings: 2, half: true });
  return new Rig('potato', m, { cap, glows: 3, tints: 4 });
}

export function pose(o, s, t) {
  const g = clamp01(s.grow ?? 1), dry = clamp01(s.wither ?? 0), on = s.mode !== 'nopower', r = o.put(s);
  // The crown is there from the first day; the broad leaves come after it and close the row; the tubers swell last.
  const crown = (s.grow ?? 1) < 0 ? 0 : lerp(0.55, 1, g ** 0.7), skirt = clamp01((g - 0.1) / 0.9) ** 0.45, crop = clamp01((g - 0.67) / 0.33) ** 0.6 * (1 - dry);
  for (let id = 0; id < 9; id++) {
    const wide = crown * (1 - 0.25 * dry), out = skirt * (1 - 0.27 * dry);
    r.size(`crown${id}`, wide, crown * (1 - 0.7 * dry), wide).turn(`crown${id}`, 0.5 * dry * Math.cos(id * 2.1), 0, 0.5 * dry * Math.sin(id * 2.1));
    r.size(`skirt${id}`, out, skirt * (1 - 0.8 * dry), out);
  }
  for (let i = 0; i < 3; i++) for (const k of [-1, 1]) r.size(`tuber${i}${k}`, crop);
  // Green to dead brown.
  r.tint(LEAF, lerp(1, 1.7, dry), lerp(1, 0.27, dry), lerp(1, 0.75, dry)).tint(YOUNG, lerp(1, 0.95, dry), lerp(1, 0.3, dry), lerp(1, 0.7, dry));
  r.glow(2, on ? 1 : 0).glow(3, on && !s.hurt ? 1 : 0);
  statusLight(r, s, t);
  breakShelf(r, s.hurt);
  // The top tray has run dry, its lamps are out; what stood under it is crushed.
  if (s.hurt) r.hide('water2').hide('plant6').hide('plant7').hide('tuber2-1').hide('tuber21').hide('plant3').hide('plant4').hide('tuber1-1').hide('tuber11');
  r.done();
}
