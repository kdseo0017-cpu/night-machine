/**
 * How the weapons on trial share the light (fx.ts, `Guest`). Each of them was made to look right alone; together they must
 * neither burn the picture white nor flash more often than an eye can bear. A weapon that is alone is not touched at all.
 *
 *   adding up   lights of one weapon add as its maker wanted. Lights of different weapons at one place add like the sides
 *               of a right angle: 1 and 1 are 1.4, 1 and 0.2 are 1.02. The brightest one stays what it is.
 *   flashes     all of them have one budget of great flashes a second. Whoever comes when it is spent still strikes, and
 *               lights the place, but its light swells to a part of its height only.
 *   lines       lights as long as a line: the strongest eight win a place.
 *   shadows     there is one lamp that throws the shadows of a blast. Who has it keeps it, unless another is clearly
 *               stronger; the others light the place without shadows.
 */

/** A light that somebody asks for. `r`, `g`, `b` = colour times strength. */
export interface Asked {
  x: number;
  y: number;
  z: number;
  reach: number;
  r: number;
  g: number;
  b: number;
  score: number;
  owner: number;
}
export type Budget = () => 'new' | 'same' | 'none';

/** [All numbers: Claude, for testing] */
export const SHARING = {
  /** How bright all lights of one weapon together must be (strength of the brightest colour), and how much brighter than just before, to be a great flash. */
  great: 26,
  rises: 1.45,
  /** Seconds in which the eye gets used to what is lit. */
  settles: 0.25,
  /** How far above what was there before a flash may go when the budget is spent. */
  spent: 1.25,
  /** The lamp with the shadows changes hands when another one is so many times stronger; without it a blast is so strong. */
  takes: 1.6,
  without: 0.45,
} as const;

/** What is left of a light of the strength `own` where others shine with `others`: together the root of the sum of the squares. */
export function besides(own: number, others: number): number {
  return others <= 0 || own <= 0 ? 1 : Math.hypot(own, others) / (own + others);
}
const strong = (c: Asked): number => Math.max(c.r, c.g, c.b);

export class Sharing {
  /** Per weapon: what the eye is used to, and how far its light is held down now. */
  private readonly eyes = new Map<number, { used: number; flashing: boolean; held: boolean }>();
  /** Who has all of the budget to itself for now. */
  first = 0;

  clear(): void {
    this.eyes.clear();
  }

  /** Works on the lights of one picture before the strongest are chosen; `dt` = seconds since the last one, 0 while paused. */
  settle(lights: readonly Asked[], count: number, dt: number, budget: Budget): void {
    const sum = new Map<number, number>();
    for (let i = 0; i < count; i++) {
      const c = lights[i] as Asked;
      if (c.owner > 0) sum.set(c.owner, (sum.get(c.owner) ?? 0) + strong(c));
    }
    for (const owner of this.eyes.keys()) if (!sum.has(owner)) sum.set(owner, 0);
    if (sum.size === 0) return;
    for (const [owner, now] of sum) {
      let eye = this.eyes.get(owner);
      if (!eye) this.eyes.set(owner, (eye = { used: 0, flashing: false, held: false }));
      const great = now > SHARING.great && now > eye.used * SHARING.rises;
      if (great && !eye.flashing) {
        eye.flashing = true;
        // Alone it has its own budget, as its maker has set it.
        eye.held = owner !== this.first && sum.size > 1 && budget() === 'none';
      }
      if (eye.held) {
        const most = Math.max(SHARING.great, eye.used) * SHARING.spent;
        if (now > most) this.scale(lights, count, owner, most / now);
      }
      if (dt > 0) eye.used += (now - eye.used) * (1 - Math.exp(-dt / SHARING.settles));
      if (now < Math.max(SHARING.great * 0.6, eye.used * 1.1)) eye.flashing = eye.held = false;
    }
    if (sum.size < 2) return;
    this.add(lights, count);
  }

  private scale(lights: readonly Asked[], count: number, owner: number, k: number): void {
    for (let i = 0; i < count; i++) {
      const c = lights[i] as Asked;
      if (c.owner !== owner) continue;
      c.r *= k;
      c.g *= k;
      c.b *= k;
      c.score *= k;
    }
  }

  private readonly left: number[] = [];
  private add(lights: readonly Asked[], count: number): void {
    const { left } = this;
    for (let i = 0; i < count; i++) {
      const c = lights[i] as Asked;
      let others = 0;
      if (c.owner > 0) for (let j = 0; j < count; j++) {
        const o = lights[j] as Asked;
        if (o.owner === c.owner || o.owner === 0) continue;
        const near = 1 - Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z) / (0.5 * (o.reach + c.reach));
        if (near > 0) others += strong(o) * near;
      }
      left[i] = besides(strong(c), others);
    }
    for (let i = 0; i < count; i++) {
      const c = lights[i] as Asked, k = left[i] as number;
      if (k === 1) continue;
      c.r *= k;
      c.g *= k;
      c.b *= k;
      c.score *= k;
    }
  }
}
