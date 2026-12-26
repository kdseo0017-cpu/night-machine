/**
 * The limits of the whole picture, whatever fires together: how many great flashes a second, how far the camera shakes, how
 * bright many lights make it, how many particles there are. No weapon knows of another; each asks here. A limit never takes
 * a hit away: it dims, delays or joins what is seen of it. For the firing range (tools/range); the game does not use it yet.
 */
export const LIMITS = {
  flash: {
    /** Great flashes in any one second: the most that WCAG 2.3.1 allows, and with "reduce flashing". */
    most: 3, calm: 1,
    /** What goes off within so many seconds is one flash. */
    together: 0.05,
    /** A second, and what those that join may lie to either side of it. */
    window: 1.1,
    /** Under this power it is a lesser one, and leaves the last place in a second to a great one. */
    great: 0.5,
    /** How bright is what found no place, and everything with "reduce flashing". [Claude, for testing] */
    weak: 0.2, calmLight: 0.35,
  },
  /** The strongest shaking counts whole, the others for this share; in all never further than so many tiles. */
  shake: { rest: 0.25, most: 0.25 },
  /** Seconds in which a particle that has to go fades. [Claude, for testing] */
  fade: 0.15,
} as const;

export interface Answer {
  /** 0-1, how bright it may be. */
  k: number;
  /** Seconds until it may light up. The hit itself does not wait. */
  after: number;
}

/** All great flashes of the picture ask here. */
export class Flashes {
  /** When they light up, in order; some of them are still to come. */
  private given: number[] = [];
  calm = false;
  /** How many times its normal speed the game runs at. */
  rush = 1;

  private get most(): number {
    return this.rush > 6 ? 0 : this.calm || this.rush > 3 ? LIMITS.flash.calm : LIMITS.flash.most;
  }

  /** Whether one more at `t` leaves every second, wherever it begins, with no more than `most`. */
  private room(t: number, most: number): boolean {
    const near = [...this.given.filter((at) => Math.abs(at - t) < LIMITS.flash.window), t].sort((a, b) => a - b);
    return near.every((from) => near.filter((at) => at >= from && at < from + LIMITS.flash.window).length <= most);
  }

  /** `power` = 0-1, how great it is; `mayWait` = seconds that its light may come after the hit. */
  ask(now: number, power = 1, mayWait = 0): Answer {
    const { together, window, great, weak, calmLight } = LIMITS.flash;
    // A clock that was set back (another scene) makes the old ones void.
    this.given = this.given.filter((at) => at > now - window && at <= now + window);
    const bright = this.calm ? calmLight : 1;
    const { most } = this;
    if (most === 0) return { k: weak * bright, after: 0 };
    const joins = (t: number): boolean => this.given.some((at) => Math.abs(at - t) < together);
    if (joins(now)) return { k: bright, after: 0 };
    const mine = power < great && most > 1 ? most - 1 : most;
    const times = [now, ...this.given, ...this.given.map((at) => at + window)].filter((t) => t >= now && t <= now + mayWait).sort((a, b) => a - b);
    for (const t of times) {
      if (joins(t)) return { k: bright, after: t - now };
      if (!this.room(t, mine)) continue;
      this.given = [...this.given, t].sort((a, b) => a - b);
      return { k: bright, after: t - now };
    }
    return { k: weak * bright, after: 0 };
  }

  clear(): void {
    this.given = [];
  }
}

/** How far several shakings push together. */
export function shaken(strengths: readonly number[]): number {
  const strongest = Math.max(0, ...strengths);
  const all = strengths.reduce((n, k) => n + Math.max(0, k), 0);
  return Math.min(LIMITS.shake.most, strongest + LIMITS.shake.rest * (all - strongest));
}

export interface Particle {
  age: number;
  life: number;
  size: number;
  /** Seconds since it was told to go; undefined = it stays. */
  going?: number;
}

/** Particles of one kind for all weapons. When there are too many, the oldest and smallest go first, softly. */
export class Pool<T extends Particle> {
  readonly all: T[] = [];
  /** `most` = how many stay; `spare` = room for those that fade meanwhile. */
  constructor(
    readonly most: number,
    private readonly spare = Math.ceil(most / 4),
  ) {}

  add(p: T): void {
    this.all.push(p);
    const staying = this.all.filter((q) => q.going === undefined);
    if (staying.length > this.most) this.last(staying).going = 0;
    // So many at once that there is no time to fade: the one that is faintest already.
    if (this.all.length > this.most + this.spare) {
      const gone = this.all.reduce((a, b) => ((b.going ?? -1) > (a.going ?? -1) ? b : a));
      this.all.splice(this.all.indexOf(gone), 1);
    }
  }

  private last(of: readonly T[]): T {
    const big = Math.max(1e-6, ...of.map((p) => p.size));
    const worth = (p: T): number => 1 - p.age / p.life + p.size / big;
    return of.reduce((a, b) => (worth(b) < worth(a) ? b : a));
  }

  update(dt: number): void {
    let n = 0;
    for (const p of this.all) {
      p.age += dt;
      if (p.going !== undefined) p.going += dt;
      if (p.age < p.life && (p.going ?? 0) < LIMITS.fade) this.all[n++] = p;
    }
    this.all.length = n;
  }

  /** 0-1, how much of it is still to be seen. */
  static left(p: Particle): number {
    return p.going === undefined ? 1 : Math.max(0, 1 - p.going / LIMITS.fade);
  }
}
