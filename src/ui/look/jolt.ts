/**
 * How the camera is knocked: one heavy push, back past the middle once, at rest after about a second, with a short
 * tremble on top. It hangs on one spring. A new blow only makes up what the spring still lacks of that blow's own
 * push, so that ten blasts at once push no further than the strongest of them.
 *
 * It is slow on purpose. The base is bright and full of edges: a shake of more than three swings a second counts as
 * flashing (tools/flash-check.mjs).
 */

/** Tiles; seconds; radians a second. [Claude, for testing] */
export const JOLT = {
  /** Never further than this, whatever happens. */
  most: 0.25,
  /** How fast the big push swings, and how much of each swing is lost. */
  swing: 7.5, damping: 0.5,
  tremble: 0.022, trembleFall: 0.16,
  /** What is left with "reduce flashing". */
  calm: 0.12,
  push: { wall: 0.2, blast: 0.13, anchor: 0.1, lever: 0.08, wave: 0.09, start: 0.08, mortar: 0.035 },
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

  /** `blow` = a known one, or how many tiles it pushes; `dx`, `dy` = which way. */
  hit(blow: Blow | number, dx: number, dy: number): void {
    const far = typeof blow === 'number' ? blow : JOLT.push[blow];
    const long = Math.hypot(dx, dy);
    const ux = long > 0.01 ? dx / long : 0;
    const uy = long > 0.01 ? dy / long : 1;
    // How far the spring would still go by itself.
    const has = Math.hypot(this.x, this.y) + Math.hypot(this.vx, this.vy) / KICK;
    const more = Math.max(0, far - has) * KICK;
    this.vx += ux * more;
    this.vy += uy * more;
    if (more > 0) {
      this.last = far;
      this.age = 0;
    }
  }

  update(dt: number): void {
    if (dt <= 0) return;
    this.age += dt;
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
    const x = this.x + (calm ? 0 : Math.sin(a * 61) * small);
    const y = this.y + (calm ? 0 : Math.sin(a * 53 + 1) * small);
    const k = (calm ? JOLT.calm : 1) * Math.min(1, JOLT.most / Math.max(1e-6, Math.hypot(x, y)));
    return [x * k, y * k];
  }

  rest(): void {
    this.x = this.y = this.vx = this.vy = this.last = 0;
  }
}
