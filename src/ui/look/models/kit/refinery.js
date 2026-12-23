// Refinery, 1 x 2: an open kettle that is stirred, and what it makes in the tray in front: drums of fuel or blocks of polymer.
//   state: { mode: idle/work/nopower, product: 'chemfuel' | 'polymer', fill: 0..1 = the tray, hurt }
import { clamp01, crack, mixPaint, Mesher, own, Rig, rng, slots, statusLight, TAU, tone } from './kit.js';
import { cabinet, lamp, shutter, soot, TOP, TRAY, tray } from './cabinet.js';

const Z = { back: -0.95, front: 0.3, end: 0.94, kettle: -0.325 };
const IN = 0.36; // the kettle's radius
const PACKS = 6;

export function build({ cap = 1 } = {}) {
  const C = slots('refinery');
  const m = new Mesher();
  const rim = 0.065, brew = TOP - 0.1, z = Z.kettle;
  cabinet(m, C, Z.back, Z.front, z, () => IN + rim, []);
  tray(m, C, Z.front, Z.end);

  // The kettle: a round pot of pale steel, wide open.
  m.lathe(0, 0, z, [[IN + rim, TOP, 1], [IN + rim, TOP + 0.03], [IN + rim - 0.02, TOP + 0.05, 1], [IN, TOP + 0.05, 1], [IN - 0.02, brew - 0.02], [IN - 0.1, brew - 0.17], [0, brew - 0.22]], 28, C.light, { paintFn: (i) => (i < 3 ? C.light : tone(C.metal, i === 3 ? 0.6 : 0.75)) });
  // What grew and goes in: cut stalks and leaves at the bottom of the pot.
  const r = rng(8), straw = own('#8f8656', 0.85), green = mixPaint(straw, C.plant, 0.3);
  m.part('crop', 0, brew, z, () => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU * 2.62, d = 0.09 + 0.16 * Math.sqrt(i / 9);
      m.at(Math.cos(a) * d, brew - 0.09 + 0.02 * (i % 3), z + Math.sin(a) * d, r() * TAU, () => m.box(0, 0, 0, 0.21, 0.08, 0.1, i % 2 ? straw : green, { bevel: 0.03 }));
    }
  });
  // The brew: darker toward the wall, with the wake of the arms in it.
  for (const [key, light, dark] of [['chem', C.chem, C.chemDark], ['poly', C.polymer, C.polymerDark]]) {
    m.part(key, 0, brew, z, () => {
      m.lathe(0, 0, z, [[IN, brew, 1], [IN - 0.07, brew, 1], [0, brew]], 28, light, { paintFn: (i) => mixPaint(dark, light, i === 0 ? 0.25 : 0.66) });
      for (const s of [0, Math.PI]) wake(m, z, brew + 0.004, s, tone(light, 1.15));
    });
  }
  // The stirrer, driven from below: a hub and two bent arms that wipe the wall.
  m.part('stir', 0, brew, z, () => {
    m.cyl(0, brew + 0.01, z, 0.08, 0.08, 12, C.metal, { top: C.light, bevel: 0.025 });
    for (const s of [0, Math.PI]) {
      const pts = [];
      for (let i = 0; i <= 5; i++) { const u = i / 5, a = s + u * u * 1.0, d = 0.05 + u * 0.26; pts.push([Math.cos(a) * d, brew + 0.02, z + Math.sin(a) * d, 0.034]); }
      m.tube(pts, 6, C.light);
    }
  });

  // What comes out: round drums of fuel, square blocks of polymer.
  const deep = Z.end - Z.front - 0.08;
  for (let i = 0; i < PACKS; i++) {
    const x = (i % 3 - 1) * 0.205, pz = Z.end - 0.07 - (Math.floor(i / 3) + 0.5) * (deep / 2);
    m.part(`chem${i}`, 0, 0, 0, () => {
      m.cyl(x, TRAY.floor + 0.09, pz, 0.094, 0.18, 18, C.chemDark, { top: C.chem, bevel: 0.02 });
      m.cyl(x, TRAY.floor + 0.19, pz, 0.035, 0.03, 8, C.light, { bevel: 0.01 });
    }, 'tray');
    m.part(`poly${i}`, 0, 0, 0, () => m.box(x, TRAY.floor + 0.08, pz, 0.175, 0.16, 0.2, C.polymerDark, { top: C.polymer, bevel: 0.03 }), 'tray');
  }

  shutter(m, C, z, IN);
  lamp(m, C, Z.front);
  m.part('hurt', 0, 0, 0, () => {
    soot(m, C, -0.17, Z.back + 0.14, 0.22, 0.09);
    crack(m, [[-0.4, 0.02], [-0.3, 0.12], [-0.31, 0.18], [-0.18, 0.25]], 0.055, TOP + 0.004);
  });
  return new Rig('refinery', m, { cap, glows: 1, tints: 2 });
}

/** The pale wake behind an arm of the stirrer. */
function wake(m, z, y, from, P) {
  const at = (u, d) => { const a = from + 0.6 - u * 1.5; return [Math.cos(a) * d, y, z + Math.sin(a) * d]; };
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n, w = (u) => 0.055 * (1 - u);
    m.quad(at(a, 0.2 - w(a)), at(b, 0.2 - w(b)), at(b, 0.2 + w(b)), at(a, 0.2 + w(a)), [0, 1, 0], P);
  }
}

export function pose(o, s, t) {
  const r = o.put(s), work = s.mode === 'work' && !s.hurt, off = s.mode === 'nopower', id = (s.x || 0) * 1.7 + (s.z || 0);
  const poly = s.product === 'polymer', brew = s.mode === 'work' && !!s.product;
  const fill = clamp01(s.fill ?? (!s.product ? 0 : s.mode === 'work' ? 0.67 : 0.33)), packs = fill > 0 ? Math.max(1, Math.round(fill * PACKS)) : 0;
  for (let i = 0; i < PACKS; i++) r.show(`chem${i}`, !poly && i < packs).show(`poly${i}`, poly && i < packs);
  r.show('crop', !brew).show('chem', brew && !poly).show('poly', brew && poly);
  const turn = work ? -(t * 1.5 + id) : 0.5;
  r.turn('stir', 0, turn).turn('chem', 0, turn).turn('poly', 0, turn);
  r.show('shutter', off).show('hurt', !!s.hurt);
  if (s.hurt) r.turn('tray', 0, 0.13, 0);
  statusLight(r, s, t);
  r.done();
}
