/**
 * What a body on trial (gates.js) needs of the great beam (great.ts) so that it is seen as in the pictures of 2026-12-27: the
 * living line in its slot, the full root of the beam at its prism, the small lamps on its high iron, and the calm air round
 * it. For looking only; all numbers: [Claude, for testing].
 */
import * as THREE from 'three';
import { WALL_H } from '../../../src/ui/look/dims';
import type { Way } from '../../../src/ui/look/fx/glare';
import { LINE, RAZOR, type Ribbons } from '../../../src/ui/look/fx/ribbon';
import type { Cool } from '../../../src/ui/look/gl/post';
import type { LightRig } from '../../../src/ui/look/lights';
import type { Rig } from '../../../src/ui/look/models';
import { smoothstep } from '../../../src/ui/look/noise';
import type { Crystal } from './crystal';
import { aimed, GATES, HOME, poseGate, posePrismGate, prismTurn, slotOf } from './gates';

type Vec = readonly [number, number, number];
const smooth = (v: number): number => smoothstep(0, 1, v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const unit = (v: Vec): Vec => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const WHITE = new THREE.Color(0.94, 0.97, 1);
/** Tiles: how far around the body the air stands still. */
const CALM = 3.6;
/** How far up the picture a tile of height is seen, in tiles of the ground (the camera looks down at 80 degrees). */
const LEANS = 0.176;

export class Trial {
  /** Where the first glass is, seen from the foot of the body. */
  private far = 5;
  private high = 8.7;
  private aim = HOME;
  private load = 0;
  private out = 0;
  private up = 0;
  private x = 0;
  private y = 0;
  /** Which way the great beam leaves the glass in the picture. */
  readonly way: Way = { x: 0, y: 0 };

  /** `crystal`: the glass of its prism tower as a clear crystal, or null = the first one. */
  constructor(readonly kind: number, readonly crystal: Crystal | null = null) {}

  see(x: number, y: number, glass: { x: number; y: number } | undefined, head: number): void {
    [this.x, this.y] = [x, y];
    if (!glass) return;
    this.far = Math.hypot(glass.x - x, glass.y - y);
    this.high = head;
    this.aim = Math.atan2(glass.y - y, glass.x - x);
  }
  /** The middle of its mirror when it stands ready, in the world. */
  get mouth(): { x: number; y: number; h: number } {
    const [ahead, h] = aimed(this.kind, this.far, this.high, this.aim - HOME).at;
    return { x: this.x + Math.cos(HOME) * ahead, y: this.y + Math.sin(HOME) * ahead, h };
  }
  pose(o: Rig, s: { open: number; up: number; load: number; out: number; chips: readonly number[]; time: number }): void {
    [this.load, this.out, this.up] = [s.load, s.out, s.up];
    poseGate(this.kind, o, { ...s, x: this.x, y: 0, z: this.y, aim: this.aim, far: this.far, high: this.high });
  }
  posePrism(o: Rig, here: Vec, before: Vec, then: Vec, s: { open: number; load: number; out: number; level: number }): void {
    const come = unit([here[0] - before[0], here[1] - before[1], here[2] - before[2]]), go = unit([then[0] - here[0], then[1] - here[1], then[2] - here[2]]);
    const up = LEANS * go[1] - go[2], l = Math.hypot(go[0], up) || 1;
    this.way.x = go[0] / l;
    this.way.y = up / l;
    const aim = Math.atan2(come[2] + go[2], come[0] + go[0]), { crystal } = this;
    posePrismGate(this.kind, o, { ...s, x: here[0], y: WALL_H, z: here[2], aim, go, root: false, clear: crystal !== null });
    crystal?.put({ x: here[0], y: here[1], z: here[2], turn: prismTurn({ aim, open: s.open }), come, go, near: smooth((s.load - 0.7) / 0.3), out: s.out, level: s.level });
  }
  /** The air stands still round it. */
  get cool(): Cool {
    return { x: this.x, y: 3, z: this.y - 1.4, r: CALM };
  }

  /** The high iron stands above the lamps of the floor: what the glass sheds on it is a few small lamps of its own. */
  light(rig: LightRig, soft: number, prisms: readonly { x: number; y: number; k: number }[]): void {
    if (this.out <= 0 && this.load <= 0) return;
    const { x, y, kind } = this, k = Math.max(this.out, 0.16 * this.load) * soft;
    rig.flash(x + 1.2, 8.6, y + 1.6, 7.6, WHITE, 120 * k);
    rig.flash(x - 1.8, 5.5, y + 2.6, 5, WHITE, 45 * k);
    // the light in the slot grazes what lies beside it
    if (GATES[kind]?.rails) {
      const { slope, at } = aimed(kind, this.far, this.high, 0), sn = Math.sin(slope), cs = Math.cos(slope);
      for (const q of [0.9, 2.6, 4.2]) rig.flash(x, at[1] - q * sn + 1.5 * cs, y - at[0] + q * cs + 1.5 * sn, 3.4, WHITE, 17 * k);
    } else {
      for (const e of [-1, 1]) rig.flash(x + e * 1.1, 7.6, y + 0.4, 3.2, WHITE, 24 * k);
      for (const h of [1.6, 3.4]) rig.flash(x, h, y + 2.6, 3.2, WHITE, 16 * k);
    }
    for (const p of prisms) {
      rig.flash(p.x + 0.6, this.high + 1.5, p.y + 1.6, 5, WHITE, 170 * k * p.k);
      rig.flash(p.x + 0.5, 5.2, p.y + 2, 4.2, WHITE, 90 * k * p.k);
    }
  }

  /** The living light in the slot, of the same kind as the ray it throws. `top`: the height that a ray counts as high. */
  slot(ribbons: Ribbons, calm: boolean, top: number): void {
    const line = slotOf(this.kind, { x: this.x, z: this.y, up: this.up });
    if (!line || (this.load <= 0.05 && this.out <= 0)) return;
    const [p, q] = line, g = smooth(this.load / 0.22), c = Math.max(0.5 * Math.min(1, this.load * 1.4), this.out) * (calm ? 0.6 : 1), w = RAZOR * (0.8 + this.load + 0.8 * this.out);
    ribbons.put(LINE.razor, p[0], p[1], p[2], mix(p[0], q[0], g), mix(p[1], q[1], g), mix(p[2], q[2], g), 0.75 * w, w, c, c, c, 0.25, p[1] / top, 44, q[1] / top);
  }
  /** The great beam leaves its glass as one body as wide as the gap between the blades. */
  root(ribbons: Ribbons, from: Vec, to: Vec, k: number): void {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1, at = (d: number): [number, number, number] => [mix(from[0], to[0], d / l), mix(from[1], to[1], d / l), mix(from[2], to[2], d / l)];
    ribbons.put(LINE.razor, ...at(-0.25), ...at(2.6), 3.3 * RAZOR, 3.3 * RAZOR, k, k, k, 0.3, 1, 45, 1);
  }
}
