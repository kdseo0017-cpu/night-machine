/**
 * The light that burns between the rails: a white core in deep electric blue, all the way from the root to the mouth. It lies
 * lower than the upper ends of the ribs, so that these stand dark in front of it. [Claude, for testing]
 */
import type { Strokes } from '../../../src/ui/look/strokes';
import { hash2 } from '../../../src/ui/look/noise';
import { along, burning, front, GUN, thrown } from './guns';

export interface Slot {
  x: number;
  z: number;
  /** The height of the wall's top. */
  y: number;
  /** Which way the rails point, on the map. */
  aim: number;
  charge: number;
  since: number;
}
const PARTS = 14;

export function burnSlot(s: Strokes, g: Slot, soft: number): void {
  if (g.since > 1.2 || (g.since < 0 && g.charge <= 0)) return;
  const c = Math.cos(g.aim);
  const d = Math.sin(g.aim);
  const y = g.y + GUN.up - 0.02;
  // It goes back with the rails.
  const back = GUN.back * thrown(g.since);
  const beat = Math.floor((g.since >= 0 ? g.since : g.charge) * 40);
  for (let i = 0; i < PARTS; i++) {
    const b = burning((i + 0.5) / PARTS, g.charge, g.since) * (0.9 + 0.2 * hash2(beat, i, 5)) * soft;
    if (b < 0.05) continue;
    // They lap over each other: no beads.
    const a0 = along(i / PARTS) - 0.12 - back;
    const a1 = along((i + 1) / PARTS) + (i + 1 < PARTS ? 0.12 : 0) - back;
    const [x0, z0, x1, z1] = [g.x + c * a0, g.z + d * a0, g.x + c * a1, g.z + d * a1];
    s.streak(x0, y - 0.1, z0, x1, y - 0.1, z1, 0.3, 0.004 * b, 0.1 * b, 0.62 * b);
    const w = Math.max(0, b - 0.5);
    s.streak(x0, y, z0, x1, y, z1, 0.07 + 0.012 * Math.min(6, b), 0.34 * w, 0.62 * w, 1.05 * w);
  }
  if (g.since >= 0 || g.charge < 0.6) return;
  // The gathered light itself: one point too bright to look at.
  const f = front(g.charge);
  const at = along(f);
  const v = (0.6 + 2.6 * f) * soft;
  s.disc(g.x + c * at, y + 0.12, g.z + d * at, 0.17 + 0.16 * f, 1.4 * v, 2.2 * v, 3.4 * v);
}
