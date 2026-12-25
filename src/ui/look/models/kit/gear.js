// Combat gear: helmet, vest and rifle, used on the otters and on the combat rack. All face +x and are built at the origin.
import { paint, tone } from './geo.js';

export const ARMOR = paint('#68893f', 0.55), ARMOR_D = paint('#475d2f', 0.6), HELMET = paint('#86a852', 0.42), STRIPE = paint('#f4e6a4', 0.5);
export const GUN = paint('#26282c', 0.4, 0.5), GUN_L = paint('#626870', 0.35, 0.6), STOCK = paint('#9a643a', 0.7);

/** r: how big (0.17 fits an otter's head). */
export function helmet(m, k = 1) {
  const dark = tone(HELMET, 0.68);
  m.ball(0, 0, 0, 0.185 * k, 0.15 * k, 0.175 * k, HELMET, { seg: 11, rings: 4, half: true });
  m.ball(-0.003 * k, 0, 0, 0.193 * k, 0.168 * k, 0.038 * k, STRIPE, { seg: 8, rings: 4, half: true });
  m.cyl(0, 0.002, 0, 0.197 * k, 0.032, 11, tone(HELMET, 0.55), { cap: false });
  m.box(0.17 * k, 0.03, 0, 0.09, 0.04, 0.2 * k, dark, { bevel: 0.015 }); // the peak
}
export function vest(m) {
  m.box(0, 0.02, 0, 0.26, 0.1, 0.24, ARMOR, { bevel: 0.035, top: ARMOR });
  m.box(0, 0.075, 0, 0.06, 0.014, 0.2, STRIPE, { bevel: 0 });
  for (const s of [-1, 1]) m.box(0.0, 0.05, s * 0.11, 0.18, 0.08, 0.06, ARMOR_D, { bevel: 0.02 });
}
/** A charge for the launcher, lying along x: the same short canister that sits on it, with a dark band at each end. r = how thick, long = how long. */
export function charge(m, x, y, z, r, long) {
  m.cyl(x, y, z, r, long, 9, STRIPE, { axis: 'x', bevel: r * 0.24 });
  for (const e of [-1, 1]) m.cyl(x + e * long * 0.33, y, z, r * 1.04, long * 0.1, 9, GUN_L, { axis: 'x', bevel: 0 });
}
/** The shockwave launcher: a short fat tube that opens like a bell, one charge on top. */
export function launcher(m) {
  m.box(-0.02, 0, 0, 0.26, 0.12, 0.12, GUN, { bottom: true, bevel: 0.028 });
  m.box(-0.2, -0.012, 0, 0.13, 0.12, 0.09, STOCK, { bottom: true, bevel: 0.025 });
  m.cyl(0.02, 0.1, 0, 0.05, 0.17, 9, STRIPE, { axis: 'x', bevel: 0.012 });
  m.cyl(0.18, 0.01, 0, 0.085, 0.16, 11, GUN_L, { axis: 'x', bevel: 0 });
  m.cyl(0.34, 0.01, 0, 0.08, 0.18, 12, GUN, { axis: 'x', r2: 0.175, cap: false });
  m.cyl(0.42, 0.01, 0, 0.15, 0.01, 12, tone(GUN, 0.3), { axis: 'x', bevel: 0 });
  m.cyl(0.445, 0.01, 0, 0.19, 0.035, 12, GUN_L, { axis: 'x', bevel: 0, cap: false });
}
/** The rifle: chunky, short; the muzzle ends at x = 0.42. */
export function rifle(m) {
  m.box(0.05, 0, 0, 0.36, 0.085, 0.085, GUN, { bottom: true, bevel: 0.022 });
  m.cyl(0.32, 0.01, 0, 0.026, 0.22, 7, GUN_L, { axis: 'x', bevel: 0.006 });
  m.cyl(0.41, 0.01, 0, 0.037, 0.05, 7, GUN, { axis: 'x', bevel: 0.008 });
  m.box(-0.19, -0.012, 0, 0.17, 0.1, 0.075, STOCK, { bottom: true, bevel: 0.025 });
  m.box(0.09, 0.055, 0, 0.13, 0.035, 0.05, GUN_L, { bevel: 0.012 });
  m.box(0.06, -0.06, 0, 0.07, 0.09, 0.06, GUN_L, { bevel: 0.015, bottom: true });
}
