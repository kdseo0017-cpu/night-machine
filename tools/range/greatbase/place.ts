/**
 * Finds places for the guns of a base (cover.ts says what each reaches). The great ones first: together they are to reach as much
 * ground all round as they can, and two of a kind the same ground as little as possible. Then the small ones close what is thin.
 */
import { greatGuns, SIZE } from './build';
import { greatReach, REACH, smallReach, type Ground, type Kind, type Site } from './cover';
import type { Place } from '../pack';
import type { Base } from './plans';

export interface Slot extends Place { kind: Kind; reach: Ground; tiles: Set<string>; rim: Set<string> }
type Has = (x: number, y: number) => boolean;
export const deckOf = (base: Base): Has => (x, y) => base.modules.some(({ at: [mx, my] }) => x >= mx && y >= my && x < mx + SIZE && y < my + SIZE);
const FOUR = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
const key = (x: number, y: number): string => `${x},${y}`;

/** All places along the outer wall for a gun of this kind: its block, and one tile of floor behind it to load it from. */
export function slots(site: Site, base: Base, kind: Kind): Slot[] {
  const has = deckOf(base), out: Slot[] = [], deep = kind === 'rail' || kind === 'rockets' ? 3 : 2;
  const inside = (x: number, y: number): boolean => base.modules.some(({ at: [mx, my] }) => x > mx && y > my && x < mx + SIZE - 1 && y < my + SIZE - 1);
  // The pulse emitter takes one tile of wall and is not loaded from beside its block.
  if (kind === 'pulse') return rim(base).map(([x, y]) => {
    const [dx, dy] = FOUR.find(([ex, ey]) => !has(x + ex, y + ey))!;
    return { x: x + 0.5, y: y + 0.5, angle: Math.atan2(dy, dx), kind, reach: greatReach(site, { x, y, w: 1, h: 1, cx: x + 0.5, cy: y + 0.5 }, kind), tiles: new Set([key(x, y)]), rim: new Set(FOUR.map(([ex, ey]) => key(x + ex, y + ey))) };
  });
  const doors = new Set(base.doors.flatMap(([x, y]) => [key(x, y), ...FOUR.flatMap(([dx, dy]) => [key(x + dx, y + dy), key(x + 2 * dx, y + 2 * dy)])]));
  for (const [dx, dy] of FOUR) for (const { at: [mx, my] } of base.modules) for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const [x, y] = [mx + i, my + j], [ax, ay] = [Math.abs(dy), Math.abs(dx)];
    if (has(x + dx, y + dy) || has(x + ax + dx, y + ay + dy)) continue;
    const angle = Math.atan2(dy, dx), cx = dx < 0 ? x + 1 : dx > 0 ? x : x + 1, cy = dy < 0 ? y + 1 : dy > 0 ? y : y + 1;
    const block = Array.from({ length: deep }, (_, k) => [0, 1].map((n) => [x + ax * n - dx * k, y + ay * n - dy * k] as const)).flat();
    if (!block.every(([bx, by]) => has(bx, by)) || block.some(([bx, by]) => doors.has(key(bx, by)))) continue;
    if (![0, 1].some((n) => inside(x + ax * n - dx * deep, y + ay * n - dy * deep))) continue;
    const xs = block.map((q) => q[0]), ys = block.map((q) => q[1]), [lx, ly] = [Math.min(...xs), Math.min(...ys)];
    const reach = greatReach(site, { x: lx, y: ly, w: Math.max(...xs) - lx + 1, h: Math.max(...ys) - ly + 1, cx, cy }, kind);
    out.push({ x: cx, y: cy, angle, kind, reach, tiles: new Set(block.map(([bx, by]) => key(bx, by))), rim: new Set(block.flatMap(([bx, by]) => FOUR.map(([ex, ey]) => key(bx + ex, by + ey)))) });
  }
  return out;
}
/** Two great guns keep this many tiles between their middles: each is to be seen by itself. */
const APART = 4.6;
const clash = (a: Slot, b: Slot): boolean => (a.kind !== 'pulse' && b.kind !== 'pulse' && Math.hypot(a.x - b.x, a.y - b.y) < APART) || [...a.rim].some((t) => b.tiles.has(t)) || [...a.tiles].some((t) => b.tiles.has(t));

/** `n` of the places, far from what stands already: what they reach together counts, what two reach is taken off again by `twice`. */
export function spread(all: readonly Slot[], n: number, stands: readonly Slot[], weigh: (t: number) => number, twice = 0.7, must?: (s: Slot, i: number) => boolean): Slot[] {
  const free = all.filter((s) => !stands.some((q) => clash(q, s)));
  const worth = (set: readonly Slot[]): number => {
    const seen = new Map<number, number>();
    for (const s of set) for (const t of s.reach) seen.set(t, (seen.get(t) ?? 0) + 1);
    let sum = 0;
    for (const [t, k] of seen) sum += weigh(t) * (1 - twice * (k - 1));
    return sum;
  };
  let best: Slot[] = [], most = -Infinity;
  // From several beginnings, then one after the other to a better place until nothing helps.
  for (let from = 0; from < free.length; from += Math.max(1, Math.floor(free.length / 8))) {
    const set: Slot[] = must ? [] : [free[from]!];
    const fits = (s: Slot, i: number): boolean => (!must || must(s, i)) && set.every((q, k) => k === i || !clash(q, s));
    while (set.length < n) {
      let top: Slot | null = null, w = -Infinity;
      for (const s of free) if (fits(s, set.length)) { const v = worth([...set, s]); if (v > w) [w, top] = [v, s]; }
      if (!top) break;
      set.push(top);
    }
    for (let better = true, now = worth(set); better;) {
      better = false;
      for (let i = 0; i < set.length; i++) for (const s of free) if (fits(s, i)) {
        const v = worth(set.map((q, k) => (k === i ? s : q)));
        if (v > now + 1e-6) { now = v; set[i] = s; better = true; }
      }
    }
    const v = worth(set);
    if (set.length === n && v > most) [most, best] = [v, [...set]];
  }
  return best;
}

/** Tiles of wall on which a small gun can stand: at the edge, and nothing greater on or beside it. */
export function rim(base: Base): [number, number][] {
  const has = deckOf(base), taken = new Set(greatGuns(base).filter((g) => g.on === 'wall').flatMap((g) => Array.from({ length: g.w * g.h }, (_, i) => key(g.x + (i % g.w), g.y + Math.floor(i / g.w))))), out: [number, number][] = [];
  for (const { at: [mx, my] } of base.modules) for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const [x, y] = [mx + i, my + j];
    if (FOUR.some(([dx, dy]) => !has(x + dx, y + dy)) && !taken.has(key(x, y)) && !base.doors.some(([a, b]) => a === x && b === y)) out.push([x, y]);
  }
  return out;
}

/** Small guns, one after the other where most is missing: `need` = how many are to reach a tile, `have` = what reaches it already. */
export function close(site: Site, def: 'turret' | 'flame', where: readonly (readonly [number, number])[], have: Map<number, number>, need: (t: number) => number, most: number, least: number, apart: number, stands: readonly (readonly [number, number])[] = []): [number, number][] {
  const reach = where.map(([x, y]) => smallReach(site, def, x, y)), out: [number, number][] = [], now = new Map(have);
  while (out.length < most) {
    let top = -1, w = least;
    where.forEach(([x, y], i) => {
      if (out.some(([a, b]) => Math.hypot(a - x, b - y) < apart) || stands.some(([a, b]) => Math.hypot(a - x, b - y) < 1.5)) return;
      let v = 0;
      for (const t of reach[i]!) v += Math.max(0, Math.min(1, need(t) - (now.get(t) ?? 0)));
      if (v > w) [w, top] = [v, i];
    });
    if (top < 0) break;
    out.push([where[top]![0], where[top]![1]]);
    for (const t of reach[top]!) now.set(t, (now.get(t) ?? 0) + 1);
  }
  return out;
}
export { REACH };
