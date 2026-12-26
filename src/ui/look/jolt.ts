/**
 * How the camera is knocked: one heavy push, back past the middle once, at rest after about a second, with a short
 * tremble on top. It hangs on one spring. Of several blows at once only the strongest counts; with weapons on trial the others
 * count for a quarter (limits.ts). In all it never goes further than `JOLT.most`.
 *
 * It is slow on purpose. The base is bright and full of edges: a shake of more than three swings a second counts as
 * flashing (tools/flash-check.mjs).
 */
import { shaken } from './limits';

/** Tiles; seconds; radians a second. [Claude, for testing] */
export const JOLT = {
  /** Never further than this, whatever happens. */
  most: 0.25,
  /** How fast the big push swings, and how much of each swing is lost. */
  swing: 7.5, damping: 0.5,
  tremble: 0.022, trembleFall: 0.16,
  /** A shaking that goes on (`quake`): how far it goes at 1, how fast its slow and its small part swing, and how soon it follows.
   *  Both stay below three swings a second: a lit wall that shakes faster flashes at its edge. */
  quake: 0.1, slow: 10.5, small: 16, follow: 26,
  /** What is left with "reduce flashing". */
  calm: 0.12,
  push: { strike: 0.15, wall: 0.2, blast: 0.13, anchor: 0.1, lever: 0.08, wave: 0.09, start: 0.08, mortar: 0.035 },
};
export type Blow = keyof typeof JOLT.push;

const w = JOLT.swing;
const z = JOLT.damping;
const wd = w * Math.sqrt(1 - z * z);
/** The speed that carries the spring one tile far. */
const KICK = w * Math.exp((z * Math.acos(z)) / Math.sqrt(1 - z * z));

export class Jolt {
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;
  /** The strength and age of the last blow, for its tremble. */
  private last = 0;
  private age = 10;
  private readonly quakes: number[] = [];
  /** How hard the ground goes on shaking for `who`, as long as they say so: 1 = heavy. Unlike a blow it comes back to nothing at once. */
  tremor(who: number, k: number): void {
    this.quakes[who] = k;
  }
  /** Weapons on trial are there: the weaker of several blows count for a share, too. The game itself does without. */
  joint = false;
  private felt = 0;
  private clock = 0;

  /** `blow` = a known one, or how many tiles it pushes; `dx`, `dy` = which way. */
  hit(blow: Blow | number, dx: number, dy: number): void {
    const far = typeof blow === 'number' ? blow : JOLT.push[blow];
    const long = Math.hypot(dx, dy);
    const ux = long > 0.01 ? dx / long : 0;
    const uy = long > 0.01 ? dy / long : 1;
    // How far the spring would still go by itself.
    const has = Math.hypot(this.x, this.y) + Math.hypot(this.vx, this.vy) / KICK;
    const more = ((this.joint ? shaken([has, far]) : Math.max(has, far)) - has) * KICK;
    this.vx += ux * more;
    this.vy += uy * more;
    // A small blow does not end the tremble of a great one.
    if (more > 0 && (!this.joint || far >= this.last * Math.exp(-this.age / JOLT.trembleFall))) {
      this.last = far;
      this.age = 0;
    }
  }

  update(dt: number): void {
    if (dt <= 0) return;
    this.age += dt;
    this.clock += dt;
    this.felt += (shaken(Object.values(this.quakes)) - this.felt) * (1 - Math.exp(-dt * JOLT.follow));
    const e = Math.exp(-z * w * dt);
    const c = Math.cos(wd * dt);
    const s = Math.sin(wd * dt) / wd;
    const step = (x: number, v: number): [number, number] => [e * (x * c + (v + z * w * x) * s), e * (v * c - (w * w * x + z * w * v) * s)];
    [this.x, this.vx] = step(this.x, this.vx);
    [this.y, this.vy] = step(this.y, this.vy);
  }

  /** How far the camera stands off its place, in tiles. */
  offset(calm: boolean): readonly [number, number] {
    const small = (JOLT.tremble * this.last) / JOLT.push.wall * Math.exp(-this.age / JOLT.trembleFall);
    const a = this.age;
    const q = JOLT.quake * this.felt, c = this.clock;
    const x = this.x + (calm ? 0 : Math.sin(a * 61) * small) + q * (0.75 * Math.sin(c * JOLT.slow) + 0.25 * Math.sin(c * JOLT.small + 1));
    const y = this.y + (calm ? 0 : Math.sin(a * 53 + 1) * small) + q * (0.75 * Math.sin(c * JOLT.slow * 0.83 + 2) + 0.25 * Math.sin(c * JOLT.small * 1.13));
    const k = (calm ? JOLT.calm : 1) * Math.min(1, JOLT.most / Math.max(1e-6, Math.hypot(x, y)));
    return [x * k, y * k];
  }

  /** Nobody shakes the ground any more. */
  still(): void {
    this.quakes.length = 0;
  }

  rest(): void {
    this.x = this.y = this.vx = this.vy = this.last = this.felt = 0;
    this.still();
  }
}
