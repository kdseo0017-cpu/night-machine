/**
 * Flow field: the walking cost from every tile to the nearest goal, computed once and shared by a whole crowd
 * (director 2026-12-20, "three tricks make crowds move naturally"). Dijkstra from the goals outward with whole
 * costs (10 straight, 14 diagonal, no corner cutting) in cost-indexed buckets.
 *
 * The values are a pure function of the passability and the goals. The search may stop early, once every tile
 * in `needs` is settled; that changes only which tiles are known, never a value. Callers make sure a tile is
 * covered (`covers`) before a tick reads it, so a loaded game walks exactly as the original.
 */
import { DIAGONAL_STEP, STRAIGHT_STEP } from '../pathfinding/types';
import type { TileIndex } from '../map/types';

/** Cost of a tile no goal can be reached from. */
export const UNREACHABLE = 0x3fffffff;

export interface FlowField {
  width: number;
  cost: Int32Array;
  /** `settled[t] === version` = the cost of t is final. */
  settled: Int32Array;
  version: number;
  /** Every reachable tile was settled, so an unsettled tile is unreachable. */
  complete: boolean;
  /** Tiles written by the last search. */
  touched: TileIndex[];
  buckets: TileIndex[][];
}

/** For fields in which nothing can be broken. */
export const NO_BREAKING = (): number => 0;

export interface FieldInput {
  /** 1 = walkable. */
  walk: Uint8Array;
  /**
   * 1 = not walkable, but a monster can break through it (a wall or closed door) at the `breakCost` of its tile; only
   * by a straight step. Null = nothing can be broken.
   */
  breakable: Uint8Array | null;
  breakCost: (tile: TileIndex) => number;
  goals: readonly TileIndex[];
  /** What it costs to stop at each goal, in the order of the goals; without it nothing. */
  startCosts?: readonly number[];
  /** Tiles whose cost the caller will read; null = settle everything. */
  needs: readonly TileIndex[] | null;
  /** With `needs` null: tiles that cost more than this may stay unsettled. */
  upTo?: number;
}

export function createField(width: number, height: number): FlowField {
  const n = width * height;
  return {
    width,
    cost: new Int32Array(n).fill(UNREACHABLE),
    settled: new Int32Array(n),
    version: 0,
    complete: false,
    touched: [],
    buckets: [],
  };
}

export interface StepOffset {
  offset: number;
  dx: number;
  dy: number;
  cost: number;
}

/** The 8 steps as index offsets, straight ones first; walkers pick among equal steps in this order. */
export function stepOffsets(width: number): readonly StepOffset[] {
  const all = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const;
  return all.map(([dx, dy]) => ({ offset: dy * width + dx, dx, dy, cost: dx !== 0 && dy !== 0 ? DIAGONAL_STEP : STRAIGHT_STEP }));
}

/**
 * Computes the field. The map's frame must not be walkable, so neighbours never leave the grid or wrap around.
 */
export function computeField(f: FlowField, input: FieldInput): void {
  const { walk, breakable, breakCost, goals, needs, upTo = UNREACHABLE } = input;
  const { cost, settled, buckets } = f;
  for (const t of f.touched) cost[t] = UNREACHABLE;
  f.touched.length = 0;
  const touched = f.touched;
  const version = ++f.version;
  goals.forEach((t, i) => {
    const start = input.startCosts?.[i] ?? 0;
    if ((cost[t] as number) <= start || walk[t] !== 1) return;
    if (cost[t] === UNREACHABLE) touched.push(t);
    cost[t] = start;
    (buckets[start] ??= []).push(t);
  });
  const wanted = new Set(needs ?? []);
  let stopAt = needs === null ? upTo : wanted.size > 0 ? UNREACHABLE : -1;
  const steps = stepOffsets(f.width);
  f.complete = true;
  for (let c = 0; c < buckets.length; c++) {
    const bucket = buckets[c];
    if (bucket === undefined || bucket.length === 0) continue;
    if (c > stopAt) {
      f.complete = false;
      for (let k = c; k < buckets.length; k++) if (buckets[k] !== undefined) (buckets[k] as TileIndex[]).length = 0;
      break;
    }
    for (let i = 0; i < bucket.length; i++) {
      const u = bucket[i] as TileIndex;
      if (cost[u] !== c || settled[u] === version) continue;
      settled[u] = version;
      if (needs !== null && wanted.delete(u) && wanted.size === 0) stopAt = c + DIAGONAL_STEP;
      const uWalk = walk[u] === 1;
      const through = uWalk ? 0 : breakCost(u);
      for (const s of steps) {
        const n = u + s.offset;
        const nWalk = walk[n] === 1;
        const diagonal = s.dx !== 0 && s.dy !== 0;
        if (!nWalk && !(breakable !== null && !diagonal && breakable[n] === 1)) continue;
        if (diagonal && (!uWalk || walk[u + s.dx] !== 1 || walk[n - s.dx] !== 1)) continue;
        // Walking from n into u: breaking u open takes a monster's time, everything else its step.
        const next = c + (uWalk ? s.cost : through);
        if (next >= (cost[n] as number)) continue;
        if (cost[n] === UNREACHABLE) touched.push(n);
        cost[n] = next;
        (buckets[next] ??= []).push(n);
      }
    }
    bucket.length = 0;
  }
}

/** Makes `into` the same field as `from`, which stays as it is. Both are of one size. */
export function copyField(into: FlowField, from: FlowField): void {
  into.cost.set(from.cost);
  into.settled.set(from.settled);
  into.version = from.version;
  into.complete = from.complete;
  into.touched = from.touched.slice();
}

/** Is the cost of this tile known (settled, or known to be unreachable)? */
export function covers(f: FlowField, tile: TileIndex): boolean {
  return f.complete || f.settled[tile] === f.version;
}

/** Cost of a covered tile, `UNREACHABLE` when no goal can be reached from it (or it is not covered). */
export function costAt(f: FlowField, tile: TileIndex): number {
  return f.settled[tile] === f.version ? (f.cost[tile] as number) : UNREACHABLE;
}
