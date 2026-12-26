// Combat gear: its colours and the rifle, used on the otters and on the combat rack. It faces +x and is built at the origin.
import { paint, tone } from './geo.js';

export const ARMOR = paint('#68893f', 0.55), ARMOR_D = paint('#475d2f', 0.6), HELMET = paint('#86a852', 0.42), STRIPE = paint('#f4e6a4', 0.5);
export const GUN = paint('#26282c', 0.4, 0.5), GUN_L = paint('#626870', 0.35, 0.6), STOCK = paint('#9a643a', 0.7);

/** The rifle: chunky, short; the muzzle ends at x = 0.42. */
export function rifle(m) {
  m.box(0.05, 0, 0, 0.36, 0.085, 0.085, GUN, { bottom: true, bevel: 0.022 });
  m.cyl(0.32, 0.01, 0, 0.026, 0.22, 7, GUN_L, { axis: 'x', bevel: 0.006 });
  m.cyl(0.41, 0.01, 0, 0.037, 0.05, 7, GUN, { axis: 'x', bevel: 0.008 });
  m.box(-0.19, -0.012, 0, 0.17, 0.1, 0.075, STOCK, { bottom: true, bevel: 0.025 });
  m.box(0.09, 0.055, 0, 0.13, 0.035, 0.05, GUN_L, { bevel: 0.012 });
  m.box(0.06, -0.06, 0, 0.07, 0.09, 0.06, GUN_L, { bevel: 0.015, bottom: true });
}
