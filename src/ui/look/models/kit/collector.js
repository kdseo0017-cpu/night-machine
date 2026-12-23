// Collector, 1 x 1: the same steel cabinet, one tile of it. In its open top a belt with steel chevrons brings stone up out
// of the ground and drops it into the tray in front. It draws no power.
//   state: { mode: idle/work, fill: 0..1 = the tray, hurt }
import { clamp01, crack, frac, Mesher, Rig, rng, slots, statusLight, tone } from './kit.js';
import { cabinet, lamp, lump, soot, TOP, TRAY, tray } from './cabinet.js';

const Z = { back: -0.47, front: 0.1, end: 0.46, lift: -0.195 };
const IN = [0.3, 0.215]; // half the opening, to the side and to the front
const PITCH = 0.15, ROWS = 3, STONES = 8;
/** How high the belt lies at z: it climbs to the front. */
const belt = (z) => 0.5 + z * 0.35;

export function build({ cap = 1 } = {}) {
  const C = slots('collector');
  const m = new Mesher();
  const z = Z.lift, corners = [];
  for (const x of [-1, 1]) for (const d of [-1, 1]) corners.push(Math.atan2(d * IN[1], x * IN[0]));
  cabinet(m, C, Z.back, Z.front, z, (a) => Math.min(IN[0] / Math.max(Math.abs(Math.cos(a)), 1e-9), IN[1] / Math.max(Math.abs(Math.sin(a)), 1e-9)), corners);
  tray(m, C, Z.front, Z.end);

  // The shaft: dark walls, and in it the belt that climbs out of the ground to the tray.
  const [w, d] = IN, D = C.dark, low = 0.3;
  for (const s of [-1, 1]) m.quad([s * w, low, z + s * d], [s * w, TOP, z + s * d], [s * w, TOP, z - s * d], [s * w, low, z - s * d], [-s, 0, 0], D);
  m.quad([-w, low, z - d], [w, low, z - d], [w, TOP, z - d], [-w, TOP, z - d], [0, 0, 1], D);
  m.quad([-w, belt(0.08), 0.08], [w, belt(0.08), 0.08], [w, belt(-0.45), -0.45], [-w, belt(-0.45), -0.45], [0, 1, -0.35], C.rubber);

  // On it chevrons of steel, their points to the tray, and the stones that ride in the middle. All modelled at z = 0.
  const r = rng(4), y0 = belt(0);
  for (let i = 0; i < ROWS; i++) {
    m.part(`row${i}`, 0, y0, 0, () => {
      for (const s of [-1, 1]) m.at(s * 0.135, y0 + 0.02, -0.05, s * 0.36, () => m.box(0, 0, 0, 0.3, 0.05, 0.05, C.metal, { top: tone(C.light, 0.88), bevel: 0.012 }));
    });
    m.part(`load${i}`, 0, y0, 0, () => {
      [[-0.075, -0.045, 0.064], [0.07, -0.04, 0.058]].forEach(([x, at, s], k) => lump(m, r, x + 0.02 * (i - 1), y0 + 0.05, at, s, (i + k) % 2 ? C.stoneDark : C.stone));
    }, `row${i}`);
  }

  // The stones in the tray, one after another.
  for (let i = 0; i < STONES; i++) {
    const row = i % 2, col = i >> 1;
    m.part(`stone${i}`, 0, 0, 0, () => lump(m, r, (col - 1.5) * 0.162 + (row - 0.5) * 0.02, TRAY.floor + 0.07, Z.end - 0.145 - row * 0.12, 0.078 + 0.01 * r(), i % 3 === 1 ? C.stoneDark : C.stone), 'tray');
  }

  lamp(m, C, Z.front);
  m.part('hurt', 0, 0, 0, () => {
    soot(m, C, -0.385, -0.1, 0.06, 0.15);
    crack(m, [[0.31, -0.1], [0.36, -0.2], [0.33, -0.3], [0.4, -0.4]], 0.05, TOP + 0.004);
  });
  return new Rig('collector', m, { cap, glows: 1, tints: 2 });
}

export function pose(o, s, t) {
  const r = o.put(s), work = s.mode === 'work' && !s.hurt, id = (s.x || 0) * 1.7 + (s.z || 0), fill = clamp01(s.fill ?? 0);
  const step = work ? frac(t * 0.55 + id) : 0.5;
  for (let i = 0; i < ROWS; i++) {
    const at = -0.425 + (i + step) * PITCH, k = Math.min(1, (at + 0.425) / 0.08, (0.03 - at) / 0.05);
    r.move(`row${i}`, 0, belt(at) - belt(0), at).size(`row${i}`, k).show(`load${i}`, work);
  }
  for (let i = 0; i < STONES; i++) r.show(`stone${i}`, fill > 0 && i < Math.max(1, Math.round(fill * STONES)));
  r.show('hurt', !!s.hurt);
  if (s.hurt) r.turn('tray', 0, 0.15, 0);
  statusLight(r, s, t);
  r.done();
}
