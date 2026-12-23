// Smelter, 1 x 2: a square hearth of brick in which red ore floats on the melt, and the bars cast into the tray in front.
//   state: { mode: idle/work/nopower, fill: 0..1 = the tray, hurt }
import { addFaces, clamp01, crack, mixPaint, Mesher, Rig, rng, shardFaces, slots, statusLight, TAU, tone } from './kit.js';
import { cabinet, lamp, shutter, soot, TOP, TRAY, tray } from './cabinet.js';

/** A broken lump, dark on its flanks so that one is seen beside the other. */
const lump = (m, r, x, y, z, s, P) => m.at(x, y, z, r() * TAU, () => addFaces(m, shardFaces(r, s, s * 0.8, s, 6, { depth: [0.6, 0.95] }), P, { paintFn: (nx, ny) => tone(P, 0.5 + 0.62 * Math.max(0, ny)) }));

const Z = { back: -0.95, front: 0.3, end: 0.94, hearth: -0.325 };
const IN = 0.3, CUT = 0.07; // the hearth: half its width, its cut corners
const BARS = 4;

/** A square with cut corners, half its width h, its corners cut by c. */
const square = (h, c) => [[h, -h + c], [h, h - c], [h - c, h], [-h + c, h], [-h, h - c], [-h, -h + c], [-h + c, -h], [h - c, -h]];
/** A band between two such outlines at two heights. */
function band(m, z, a, ya, b, yb, P) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    m.fan([[a[i][0], ya, z + a[i][1]], [b[i][0], yb, z + b[i][1]], [b[j][0], yb, z + b[j][1]], [a[j][0], ya, z + a[j][1]]], P);
  }
}

export function build({ cap = 1 } = {}) {
  const C = slots('smelter');
  const m = new Mesher();
  const brick = tone(C.mark, 0.66), rim = 0.1, shade = mixPaint(brick, C.dark, 0.85); // the refractory
  const outer = square(IN + rim, CUT + 0.04), corners = outer.map(([x, z]) => Math.atan2(z, x));
  // How far the hole reaches at an angle: to the straight edges of the outline.
  const hole = (a) => {
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), h = IN + rim, k = CUT + 0.04;
    return Math.min(h / Math.max(c, 1e-9), h / Math.max(s, 1e-9), (2 * h - k) / (c + s));
  };
  cabinet(m, C, Z.back, Z.front, Z.hearth, hole, corners);
  tray(m, C, Z.front, Z.end);

  // The hearth: a thick collar of brick, its walls falling to the melt.
  const lip = TOP + 0.05, melt = TOP - 0.24;
  band(m, Z.hearth, outer, TOP, square(IN + rim - 0.03, CUT + 0.03), lip, tone(brick, 0.95));
  band(m, Z.hearth, square(IN + rim - 0.03, CUT + 0.03), lip, square(IN + 0.02, CUT + 0.01), lip, tone(brick, 1.1));
  band(m, Z.hearth, square(IN + 0.02, CUT + 0.01), lip, square(IN - 0.04, CUT), melt, shade);
  m.plane(0, melt, Z.hearth, 2 * IN, 2 * IN, C.fire);
  // The lip: a channel of the same brick, over which the melt runs into the tray.
  const from = Z.hearth + IN - 0.02, to = Z.front + 0.02, long = to - from, at = (from + to) / 2;
  m.box(0, TOP + 0.011, (Z.hearth + IN + rim + to) / 2 - 0.02, 0.24, 0.08, to - Z.hearth - IN - rim + 0.04, tone(brick, 0.95), { top: tone(brick, 1.1), bevel: 0.025 });
  m.plane(0, lip + 0.003, at, 0.12, long, shade);
  m.plane(0, lip + 0.006, at, 0.07, long, tone(C.fire, 0.5));
  // The charge: lumps of ore that float on the melt.
  const red = { ...tone(mixPaint(C.ore, C.oreHot, 0.4), 0.86), m: 0, r: 0.8 }, r = rng(5);
  const lumps = [[-0.15, -0.14, 0.12, 0], [0.12, -0.06, 0.13, 0], [-0.1, 0.13, 0.115, 0], [0.05, -0.19, 0.1, 1], [0.15, 0.17, 0.1, 0], [-0.19, 0.0, 0.1, 1], [0.0, 0.02, 0.11, 1], [0.2, -0.17, 0.09, 1]];
  lumps.forEach(([x, z, s, some]) => m.part(`ore${some}`, 0, melt, Z.hearth, () => lump(m, r, x, melt + 0.02 + 0.03 * some, Z.hearth + z, s, red)));

  // The bars, cast across the tray.
  const pitch = (Z.end - Z.front - 0.1) / BARS;
  for (let i = 0; i < BARS; i++) m.part(`bar${i}`, 0, TRAY.floor, 0, () => m.box(0, TRAY.floor + 0.06, Z.end - 0.07 - (i + 0.5) * pitch, 0.56, 0.12, pitch - 0.03, C.steel, { bevel: 0.03 }), 'tray');

  shutter(m, C, Z.hearth, IN + 0.04);
  lamp(m, C, Z.front);
  m.part('hurt', 0, 0, 0, () => {
    soot(m, C, -0.17, Z.back + 0.14, 0.22, 0.09);
    crack(m, [[-0.24, -0.09], [-0.27, 0.02], [-0.22, 0.09]], 0.05, TOP + 0.054);
    crack(m, [[-0.24, 0.06], [-0.19, 0.15], [-0.26, 0.25]], 0.045, TOP + 0.004);
  });
  return new Rig('smelter', m, { cap, glows: 2, tints: 2 });
}

export function pose(o, s, t) {
  const r = o.put(s), work = s.mode === 'work' && !s.hurt, off = s.mode === 'nopower', id = (s.x || 0) * 1.7 + (s.z || 0);
  const fill = clamp01(s.fill ?? 0);
  for (let i = 0; i < BARS; i++) r.show(`bar${i}`, fill > 0 && i < Math.max(1, Math.round(fill * BARS)));
  // While it melts, part of the charge has gone down and the rest floats.
  r.show('ore1', !work);
  if (work) r.move('ore0', 0, -0.02 + 0.012 * Math.sin(t * 1.6 + id), 0).turn('ore0', 0.05 * Math.sin(t * 1.1 + id), 0.05 * Math.sin(t * 0.7 + id), 0.05 * Math.cos(t * 1.3 + id));
  r.glow(2, work ? 0.6 + 0.1 * Math.sin(t * 2.2 + id) : 0);
  r.show('shutter', off).show('hurt', !!s.hurt);
  if (s.hurt) r.turn('tray', 0, 0.13, 0);
  statusLight(r, s, t);
  r.done();
}
