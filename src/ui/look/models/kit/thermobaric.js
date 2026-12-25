// The thermobaric gun, on trial (tools/range/packs/fire.ts): three forms, each 2 x 2 tiles, half on the wall and half
// behind it. Forward is +x.
//   pot    a short fat mortar: from above one looks into its bore, in which the great shell rises
//   long   a long gun that hangs out over the wall and recoils on a sled; its shell travels on a tray
//   ramp   a launcher for one great rocket, which an arm lifts from its bed
//   state: { x, y, z, yaw, load: 0..1, since: seconds since it fired, aim: turn against yaw }
import { clamp01, lerp, Mesher, own, Rig, RigSet, slots, smooth, TAU, tone } from './kit.js';

const DOWN = -1.0;
function colours() {
  const C = slots('thermobaric');
  return {
    bed: tone(C.frame, 0.95), bedTop: tone(C.metal, 0.5), edge: tone(C.metal, 0.86), iron: tone(C.metal, 0.56), ironLight: tone(C.metal, 0.8), lip: tone(C.light, 0.86), beam: tone(C.frame, 1.2),
    dark: tone(C.dark, 0.6), hole: tone(C.dark, 0.13), rod: tone(C.light, 1.15),
    // The one colour: the dull red lead of the great shell.
    shell: own('#8a4a34', 0.48, 0.15), band: own('#c08a4c', 0.35, 0.6), nose: own('#cfc7b2', 0.36, 0.35), tail: own('#1c1c1d', 0.7, 0.2),
  };
}
const eight = (a, b, k) => [[a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k], [-a + k, -b], [a - k, -b]];
function bed(m, C) {
  const A = 0.955;
  m.prism(eight(A, A, 0.34), DOWN, 0.13, C.bed, { bevel: 0.05, top: C.bedTop });
}

// ---- the pot

export const POT = { lean: 0.2, foot: [-0.02, 0.1, 0], high: 1.0, bore: 0.47 };
function pot(cap) {
  const m = new Mesher(), C = colours(), [fx, fy] = POT.foot, H = POT.high, B = POT.bore;
  bed(m, C);
  m.lathe(0, 0, 0, [[0.93, 0.12, 1], [0.93, 0.2, 1], [0.88, 0.25, 1], [0.76, 0.25, 1], [0.74, 0.14, 1]], 44, C.edge);
  m.cyl(0, 0.13, 0, 0.75, 0.02, 40, C.hole, { bevel: 0 });
  // Two cheeks as thick as a wall, in which it hangs.
  for (const s of [-1, 1]) {
    m.prism([[-0.34, s * 0.86 - 0.085], [0.34, s * 0.86 - 0.085], [0.34, s * 0.86 + 0.085], [-0.34, s * 0.86 + 0.085]], 0.12, 0.5, C.beam, { bevel: 0.04 });
    m.cyl(0, 0.52, s * 0.86, 0.2, 0.19, 18, C.ironLight, { axis: 'z', bevel: 0.035, capStart: true });
  }
  m.part('barrel', fx, 0.45, 0, () => {
    m.lathe(fx, fy, 0, [[0.5, 0.0, 1], [0.66, 0.08], [0.73, 0.26], [0.735, 0.5], [0.68, 0.72, 1], [0.68, 0.74, 1], [0.735, 0.77, 1], [0.735, H - 0.05, 1], [0.69, H, 1], [B + 0.045, H, 1], [B, H - 0.04, 1]], 48, C.iron, { paintFn: (i) => (i >= 8 ? C.lip : i >= 5 ? C.ironLight : C.iron) });
    m.lathe(fx, fy, 0, [[B, H - 0.04, 1], [B, 0.22, 1], [0, 0.22]], 36, C.hole);
  });
  m.part('shell', fx, fy, 0, () => {
    m.lathe(fx, fy, 0, [[0.4, 0.24, 1], [B - 0.02, 0.27, 1], [B - 0.02, 0.36, 1], [B - 0.045, 0.37, 1], [B - 0.045, 0.6], [0.37, 0.75], [0.24, 0.87], [0.13, 0.93, 1], [0.12, 0.98, 1], [0.08, 1.02, 1], [0, 1.02]], 32, C.shell, { paintFn: (i) => (i < 2 ? C.band : i >= 6 ? C.nose : C.shell) });
  }, 'barrel');
  return new Rig('thermoPot', m, { cap });
}

// ---- the long gun

export const GUN = { lean: 0.13, axis: 0.62, mouth: 2.18, recoil: 0.62 };
function long(cap) {
  const m = new Mesher(), C = colours(), Y = GUN.axis;
  bed(m, C);
  // The sled's two rails and the four feet of the mount.
  for (const s of [-1, 1]) {
    m.box(0.02, 0.19, s * 0.5, 1.8, 0.13, 0.17, C.beam, { bevel: 0.03 });
    m.box(0.02, 0.27, s * 0.5, 1.8, 0.03, 0.07, C.rod, { bevel: 0.008 });
  }
  m.box(-0.88, 0.2, 0, 0.12, 0.16, 1.2, C.beam, { bevel: 0.03 });
  m.part('cradle', 0, Y, 0, () => {
    for (const s of [-1, 1]) m.prism([[-0.3, s * 0.45 - 0.07], [0.5, s * 0.45 - 0.07], [0.5, s * 0.45 + 0.07], [-0.3, s * 0.45 + 0.07]], 0.26, Y + 0.12, C.beam, { bevel: 0.035 });
    m.at(0, Y, 0, 0, () => {
      m.box(0.2, -0.14, 0, 1.15, 0.16, 0.66, C.ironLight, { bevel: 0.04, bottom: true });
      // The two recoil cylinders beside the barrel.
      for (const s of [-1, 1]) m.cyl(0.42, 0.02, s * 0.29, 0.085, 0.92, 14, C.edge, { axis: 'x', bevel: 0.02, capStart: true });
    }, 0, GUN.lean);
  });
  m.part('barrel', 0, Y, 0, () => m.at(0, Y, 0, 0, () => {
    // The breech: one great block, open at the back.
    m.box(-0.2, 0.0, 0, 0.42, 0.5, 0.52, C.iron, { bevel: 0.06, bottom: true });
    m.fan(Array.from({ length: 16 }, (_, i) => [-0.412, Math.cos((i / 16) * TAU) * 0.15, -Math.sin((i / 16) * TAU) * 0.15]), C.hole);
    m.at(0, 0, 0, 0, () => m.lathe(0, 0, 0, [[0.25, 0.0, 1], [0.25, 0.34, 1], [0.215, 0.38, 1], [0.205, 0.95, 1], [0.175, 0.99, 1], [0.155, 1.72, 1], [0.225, 1.74, 1], [0.235, 1.8, 1], [0.235, 2.12, 1], [0.21, 2.18, 1], [0.125, 2.18, 1], [0.12, 2.1, 1]], 24, C.iron, { paintFn: (i) => (i >= 9 ? C.lip : i >= 6 ? C.ironLight : C.iron) }), 0, -TAU / 4);
    m.at(0, 0, 0, 0, () => m.cyl(0, 2.1, 0, 0.12, 0.02, 20, C.hole, { bevel: 0 }), 0, -TAU / 4);
    // Two slots on either side of the muzzle brake let the gas out.
    for (const s of [-1, 1]) for (const x of [1.87, 2.02]) m.box(x, 0.0, s * 0.215, 0.075, 0.2, 0.05, C.hole, { bevel: 0.005, bottom: true });
    for (const x of [1.87, 2.02]) m.box(x, 0.218, 0, 0.075, 0.04, 0.2, C.hole, { bevel: 0.005 });
  }, 0, GUN.lean), 'cradle');
  // The breech block slides in from the side.
  m.part('wedge', 0, Y, 0, () => m.at(0, Y, 0, 0, () => m.box(-0.33, 0.045, 0.0, 0.17, 0.5, 0.36, C.edge, { bevel: 0.03, bottom: true }), 0, GUN.lean), 'barrel');
  // The tray, and on it the shell, lying along the gun.
  m.part('tray', 0, 0.45, 0, () => {
    m.box(-0.68, 0.43, 0, 0.5, 0.05, 0.34, C.ironLight, { bevel: 0.015, bottom: true });
    for (const s of [-1, 1]) m.box(-0.68, 0.48, s * 0.165, 0.5, 0.1, 0.035, C.edge, { bevel: 0.01 });
  }, 'cradle');
  m.part('shell', -0.68, 0.56, 0, () => m.at(-0.92, 0.565, 0, 0, () => m.lathe(0, 0, 0, [[0, 0, 1], [0.1, 0.0, 1], [0.132, 0.03, 1], [0.132, 0.07, 1], [0.12, 0.08, 1], [0.12, 0.27], [0.095, 0.38], [0.045, 0.47, 1], [0.03, 0.5, 1], [0, 0.5]], 18, C.shell, { paintFn: (i) => (i < 4 ? C.band : i >= 7 ? C.nose : C.shell) }), 0, -TAU / 4), 'cradle');
  return new Rig('thermoLong', m, { cap });
}

// ---- the ramp

export const RAMP = { hinge: [-0.6, 0.3, 0], up: 0.74, tail: -0.26, high: 0.3 };
/** Length of the great rocket. */
export const GREAT = 1.86;
function great(m, C) {
  m.lathe(0, 0, 0, [[0, 0], [0.1, 0, 1], [0.125, 0.07, 1], [0.165, 0.12, 1], [0.165, 1.02, 1], [0.24, 1.14, 1], [0.25, 1.2], [0.25, 1.46], [0.19, 1.64], [0.09, 1.78, 1], [0.05, GREAT, 1], [0, GREAT]], 22, C.shell, { paintFn: (i) => (i < 3 ? C.tail : i < 4 ? C.ironLight : i < 5 ? C.band : i >= 8 ? C.nose : C.shell) });
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i / 4) * TAU + TAU / 8, () => m.box(0.24, 0.2, 0, 0.22, 0.32, 0.03, C.edge, { bevel: 0.008, bottom: true }));
}
function ramp(cap) {
  const m = new Mesher(), C = colours(), [hx, hy] = RAMP.hinge;
  bed(m, C);
  m.plane(0.02, 0.134, 0, 1.6, 0.72, C.hole);
  for (const s of [-1, 1]) {
    m.box(0.02, 0.2, s * 0.5, 1.72, 0.17, 0.2, C.beam, { bevel: 0.035 });
    // The bearings of the arm, and the rams that push it up.
    m.prism([[hx - 0.17, s * 0.5 - 0.09], [hx + 0.19, s * 0.5 - 0.09], [hx + 0.19, s * 0.5 + 0.09], [hx - 0.17, s * 0.5 + 0.09]], 0.2, 0.45, C.edge, { bevel: 0.035 });
  }
  // The thick plate that takes the fire.
  m.box(-0.87, 0.19, 0, 0.12, 0.2, 1.3, C.iron, { bevel: 0.03 });
  m.part('arm', hx, hy, 0, () => {
    m.cyl(hx, hy, 0, 0.095, 1.2, 14, C.rod, { axis: 'z', capStart: true, bevel: 0.015 });
    for (const s of [-1, 1]) m.box(hx + 0.66, hy - 0.02, s * 0.2, 1.62, 0.13, 0.09, C.ironLight, { bevel: 0.02, bottom: true });
    for (const x of [0.08, 0.6, 1.12, 1.4]) m.box(hx + x, hy - 0.03, 0, 0.1, 0.11, 0.5, C.edge, { bevel: 0.02, bottom: true });
  });
  for (const s of [-1, 1]) m.part(`ram${s}`, 0.5, 0.05, s * 0.33, () => m.cyl(0.5, 0.3, s * 0.33, 0.055, 0.5, 12, C.rod, { bevel: 0.01 }));
  m.part('rocket', hx, hy, 0, () => m.at(hx + RAMP.tail, hy + RAMP.high, 0, 0, () => great(m, C), 0, -TAU / 4));
  return new Rig('thermoRamp', m, { cap });
}
/** What flies, pointing along +x, its tail at the origin. */
function shell(cap) {
  const m = new Mesher(), C = colours();
  m.at(0, 0, 0, 0, () => m.lathe(0, 0, 0, [[0, 0, 1], [0.3, 0.0, 1], [0.34, 0.03, 1], [0.34, 0.12, 1], [0.32, 0.13, 1], [0.32, 0.5], [0.26, 0.72], [0.14, 0.9, 1], [0.08, 1.0, 1], [0, 1.0]], 20, C.shell, { paintFn: (i) => (i < 4 ? C.band : i >= 7 ? C.nose : C.shell) }), 0, -TAU / 4);
  return new Rig('thermoShell', m, { cap });
}
function flying(cap) {
  const m = new Mesher(), C = colours();
  m.at(0, 0, 0, 0, () => great(m, C), 0, -TAU / 4);
  return new Rig('thermoRocket', m, { cap });
}

export function build({ cap = 4 } = {}) {
  return new RigSet('thermobaric', { pot: pot(cap), long: long(cap), ramp: ramp(cap), shell: shell(cap * 2), rocket: flying(cap * 2) });
}

/** Back at once, a moment of rest, slowly forward again. */
const back = (since, rest, seconds) => (since < 0 ? 0 : since < 0.05 ? since / 0.05 : 1 - smooth(clamp01((since - rest) / seconds)));
export function pose(o, form, s) {
  const r = o.put(form, s), { load, since } = s, part = (a, b) => smooth(clamp01((load - a) / (b - a)));
  if (form === 'pot') {
    const k = back(since, 0.35, 2.6);
    r.turn('barrel', 0, 0, -POT.lean).move('barrel', -0.05 * k, -0.3 * k, 0);
    // The shell comes up from below the gun until its nose stands in the rim.
    r.show('shell', load > 0.02).move('shell', 0, lerp(-0.86, 0.0, clamp01(load / 0.96)), 0).size('shell', 0.985);
  }
  if (form === 'long') {
    r.turn('cradle', 0, s.aim || 0, 0);
    const k = back(since, 0.4, 2.2);
    r.move('barrel', -GUN.recoil * k * Math.cos(GUN.lean), -GUN.recoil * k * Math.sin(GUN.lean), 0);
    // Up out of the side, over behind the breech, rammed home, shut.
    const rise = part(0.02, 0.4), over = part(0.44, 0.7), ram = part(0.76, 0.88), shut = part(0.9, 1);
    r.move('tray', 0, -0.36 * (1 - rise), 0.56 * (1 - over)).move('shell', 0.62 * ram, -0.36 * (1 - rise) + 0.06 * over, 0.56 * (1 - over));
    r.show('shell', load > 0.01 && ram < 0.98);
    r.move('wedge', 0, 0, -0.34 * (1 - shut) * (since >= 0 && since < 0.7 ? 0 : 1));
  }
  if (form === 'ramp') {
    const come = part(0.02, 0.3), up = part(0.34, 0.96), a = RAMP.up * (since >= 0 && since < 6 ? Math.max(up, 1 - smooth(clamp01((since - 1.6) / 2.6))) : up);
    r.turn('arm', 0, 0, a).turn('rocket', 0, 0, a).show('rocket', load > 0.02 && (since < 0 || since > 1.5)).move('rocket', 0, -0.62 * (1 - come), 0);
    for (const g of [-1, 1]) r.turn(`ram${g}`, 0, 0, 0.55 * a).size(`ram${g}`, 1, 0.45 + 1.75 * a, 1);
  }
  return r.done();
}
export const poseFlying = (o, kind, s) => o.put(kind, s).done();
