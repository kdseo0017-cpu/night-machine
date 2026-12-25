/**
 * Which walls are about to give way [director 2026-12-25]: at most three thin bars in a raid, over those that will be
 * through first at the pace they lose health now. Only the page measures that; the rules know nothing of it.
 */

/** A wall or a door that has taken damage. */
export interface Hurt {
  tile: number;
  x: number;
  y: number;
  /** Health left, and all it can have. */
  left: number;
  whole: number;
}

export interface Bar extends Hurt {
  /** How strong it is drawn, 0-1. */
  strength: number;
}

/** [Claude, for testing] */
export const BREACH = {
  /** Bars at a time. */
  most: 3,
  /** Seconds of the game over which the loss is measured. A wall that was not struck in them is in no danger. */
  measure: 6,
  /** Only a wall that has lost this share of its health is told, and that would be through in so many seconds of the game. */
  worn: 0.25,
  soon: 60,
  /** Within so many tiles only the most urgent one is told. */
  apart: 3,
  /** Another one takes a bar's place when it would be through in this share of its time. */
  ahead: 0.7,
  /** Seconds in front of the screen: a bar stays at least so long, comes up and fades within these. */
  least: 2.5,
  rise: 0.2,
  fade: 1.2,
} as const;

/** Seconds of the game until it is through, by what it lost in the last `seconds`; Infinity = it is not in danger. */
export function timeLeft(wall: Hurt, lost: number, seconds: number): number {
  if (lost <= 0 || seconds <= 0 || 1 - wall.left / wall.whole < BREACH.worn) return Infinity;
  const time = (wall.left / lost) * seconds;
  return time <= BREACH.soon ? time : Infinity;
}

/**
 * The walls to tell of, the most urgent first. `held` = tiles that keep their bar in any case, `shown` = those that have
 * one now and give it up only to one that is clearly ahead.
 */
export function pick(walls: readonly (Hurt & { time: number })[], shown: ReadonlySet<number>, held: ReadonlySet<number>): Hurt[] {
  const rank = (w: Hurt & { time: number }): number => (held.has(w.tile) ? -1 : shown.has(w.tile) ? w.time * BREACH.ahead : w.time);
  const out: Hurt[] = [];
  for (const w of walls.filter((x) => x.time < Infinity || held.has(x.tile)).sort((p, q) => rank(p) - rank(q) || p.time - q.time || p.tile - q.tile)) {
    if (out.length === BREACH.most) break;
    if (out.every((o) => Math.max(Math.abs(o.x - w.x), Math.abs(o.y - w.y)) > BREACH.apart)) out.push(w);
  }
  return out;
}

export class Breach {
  /** What was left of each wall at some moments of the game, the oldest first. */
  private readonly past = new Map<number, { tick: number; left: number }[]>();
  private readonly bars = new Map<number, Bar & { since: number; on: boolean }>();
  private world: unknown = null;
  private tick = -1;

  /** `now` = seconds in front of the screen, `raid` = is there one? A pause changes nothing but that bars finish fading. */
  update(world: unknown, walls: readonly Hurt[], raid: boolean, tick: number, tickRate: number, now: number): Bar[] {
    // Another game, or one that was loaded: nothing is known of what it lost before.
    if (world !== this.world || tick < this.tick) {
      this.past.clear();
      this.bars.clear();
      this.world = world;
    }
    const span = BREACH.measure * tickRate;
    const standing = new Map(walls.map((w) => [w.tile, w]));
    for (const tile of this.past.keys()) if (!standing.has(tile)) this.past.delete(tile);
    const timed = walls.map((w) => {
      let past = this.past.get(w.tile);
      if (!past) this.past.set(w.tile, (past = [{ tick, left: w.left }]));
      else if (tick !== this.tick) past.push({ tick, left: w.left });
      // The last one before the span stays, so that the whole span is measured.
      while (past.length > 1 && (past[1]?.tick ?? tick) <= tick - span) past.shift();
      const from = past[0] ?? { tick, left: w.left };
      return { ...w, time: raid ? timeLeft(w, from.left - w.left, Math.min(span, tick - from.tick) / tickRate) : Infinity };
    });
    this.tick = tick;

    const on = [...this.bars.values()].filter((bar) => bar.on && standing.has(bar.tile));
    const held = new Set(raid ? on.filter((bar) => now - bar.since < BREACH.least).map((bar) => bar.tile) : []);
    const chosen = pick(timed, new Set(on.map((bar) => bar.tile)), held);
    for (const bar of this.bars.values()) {
      const wall = standing.get(bar.tile);
      if (!wall) this.bars.delete(bar.tile);
      else if (bar.on !== chosen.some((w) => w.tile === bar.tile)) Object.assign(bar, { on: !bar.on, since: now });
      if (wall) Object.assign(bar, { left: wall.left, whole: wall.whole });
    }
    for (const w of chosen) if (!this.bars.has(w.tile)) this.bars.set(w.tile, { ...w, strength: 0, since: now, on: true });
    for (const bar of this.bars.values()) {
      bar.strength = bar.on ? Math.min(1, (now - bar.since) / BREACH.rise) : 1 - (now - bar.since) / BREACH.fade;
      if (bar.strength <= 0 && !bar.on) this.bars.delete(bar.tile);
    }
    // One that fades makes room for one that comes.
    const fading = [...this.bars.values()].filter((bar) => !bar.on).sort((p, q) => q.since - p.since);
    return [...[...this.bars.values()].filter((bar) => bar.on), ...fading].slice(0, BREACH.most).map(({ since: _since, on: _on, ...bar }) => bar);
  }
}

/** The part of the screen that no panel covers, in pixels. */
export interface Free {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * For walls that are not in view: at which edge of the free part of the screen, and where along it, a sign stands. One
 * for each edge, for the first wall that lies that way.
 */
export function edgeSigns<T extends { sx: number; sy: number }>(walls: readonly T[], free: Free): (T & { x: number; y: number; side: number })[] {
  const midX = (free.left + free.right) / 2;
  const midY = (free.top + free.bottom) / 2;
  const out: (T & { x: number; y: number; side: number })[] = [];
  for (const w of walls) {
    if (w.sx >= free.left && w.sx <= free.right && w.sy >= free.top && w.sy <= free.bottom) continue;
    const [dx, dy] = [w.sx - midX, w.sy - midY];
    const across = Math.abs(dx) / Math.max(1, midX - free.left);
    const down = Math.abs(dy) / Math.max(1, midY - free.top);
    const side = across > down ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
    if (out.some((o) => o.side === side)) continue;
    const k = 1 / Math.max(across, down);
    out.push({ ...w, side, x: midX + dx * k, y: midY + dy * k });
  }
  return out;
}
