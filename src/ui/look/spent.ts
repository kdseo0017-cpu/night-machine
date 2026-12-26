/**
 * Empty cases that stay where they fell, inside the base (docs/DECISIONS.md, 2026-12-26, "Traces and details of battle"): a few
 * on the wall by the gun, and more and more on the tile of floor behind it. Only an amount for each tile is kept, never a case,
 * and only in the picture: after loading a save they are gone. The amount grows with every shot that the show has seen a gun
 * fire (`MountView.shots`), and it fades when nothing has fallen there for a day. To hand this to the simulation one day,
 * `lying` is all that the picture asks for.
 */
import type { Board } from '../../sim/battle/battle';
import { lookOf } from '../looks';
import { awayFrom, quarter, type Show } from '../show';
import { turretSpot, turretTiles } from '../parts';
import { smoothstep } from './noise';

/**
 * Shots on one tile after which the floor behind a gun has a few scattered cases, a layer, a heap (in a raid of 60 an
 * autocannon leaves 92 to 145 on each of the two tiles behind it); the share of them that stays on the wall,
 * and the most that lies there; hours they lie, and hours in which they fade; places drawn at most. [Claude, for testing]
 */
export const SPENT = { steps: [12, 60, 180] as const, wall: 0.3, wallMost: 1, under: 1, hours: 24, fades: 4, most: 32 };

interface Lot {
  shots: number;
  /** When the last one fell there: tick of the world. */
  at: number;
}

/** 0-3: how much is seen of so many. */
export function step(shots: number): number {
  let from = 0;
  for (const [i, to] of SPENT.steps.entries()) {
    if (shots < to) return i + (shots - from) / (to - from);
    from = to;
  }
  return SPENT.steps.length;
}

export class Spent {
  private readonly lots = new Map<number, Lot>();
  private readonly seen = new Map<number, number>();

  clear(): void {
    this.lots.clear();
    this.seen.clear();
  }

  /** Counts what the guns have thrown out since the last picture. */
  update(board: Board, show: Show, tick: number): void {
    for (const key of Object.keys(board.map.mount)) {
      const mount = board.map.mount[key];
      const tile = Number(key);
      const shots = show.mounts.get(tile)?.shots ?? 0;
      const n = shots - (this.seen.get(tile) ?? 0);
      this.seen.set(tile, shots);
      if (n <= 0 || !mount || lookOf(mount.def).cases !== true) continue;
      const under = turretTiles(board, tile);
      for (const t of under) this.add(t, (n * SPENT.wall) / under.length, tick);
      const floor = this.behind(board, tile, under);
      for (const t of floor) this.add(t, n / floor.length, tick);
    }
  }

  private add(tile: number, shots: number, tick: number): void {
    const lot = this.lots.get(tile);
    if (!lot) this.lots.set(tile, { shots, at: tick });
    else {
      lot.shots = Math.min(lot.shots + shots, (SPENT.steps[2] as number) * 1.2);
      lot.at = tick;
    }
  }

  /** The tiles of floor that lie right behind the gun, seen from outside; behind one on a corner, the tile across the corner. */
  private behind(board: Board, tile: number, under: readonly number[]): number[] {
    const { d, map } = board;
    const { x, y } = turretSpot(board, tile);
    const away = awayFrom(board, x, y);
    const out = quarter(away);
    const free = (dx: number, dy: number): number[] => under.map((t) => t + dy * d.width + dx).filter((t) => !under.includes(t) && d.deck[t] === 1 && !map.base[String(t)]);
    const straight = free(-Math.round(Math.cos(out)), -Math.round(Math.sin(out)));
    return straight.length > 0 ? straight : free(-Math.sign(Math.round(2 * Math.cos(away))), -Math.sign(Math.round(2 * Math.sin(away)))).slice(0, 1);
  }

  /** What lies where: 0-3 for each tile, the fullest first, no more than can be drawn. */
  lying(board: Board, tick: number, hour: number): { tile: number; amount: number; wall: boolean }[] {
    const { d, map, b } = board;
    const all: { tile: number; amount: number; wall: boolean }[] = [];
    for (const [tile, { shots, at }] of this.lots) {
      const left = 1 - smoothstep(SPENT.hours, SPENT.hours + SPENT.fades, (tick - at) / hour);
      const base = map.base[String(tile)];
      if (left <= 0 || d.deck[tile] !== 1) {
        this.lots.delete(tile);
        continue;
      }
      // Nothing lies on broken stone, and nothing hides the cracks of a wall that is hurt.
      if (base && (base.wrecked || (b.damage[String(tile)] ?? 0) > 0)) continue;
      // By a bed or a rack only a few lie about.
      const most = base ? SPENT.wallMost : (d.objectOn[tile] ?? -1) >= 0 ? SPENT.under : SPENT.steps.length;
      const amount = Math.min(most, step(shots)) * left;
      if (amount > 0.1) all.push({ tile, amount, wall: base !== undefined });
    }
    return all.sort((p, q) => q.amount - p.amount).slice(0, SPENT.most);
  }
}
