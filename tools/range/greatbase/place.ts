/**
 * Finds places for the guns of a base (cover.ts says what each reaches). Guns of one kind share the round: together they are to
 * reach as much of it as they can, and two of a kind the same ground as little as possible; different kinds may well look at the
 * same. What fires in an arc stands inward, on the walls between rooms, so that its blind ring lies on the ship and not on the monsters at its wall.
 */
import type { Place } from '../pack';
import { greatGuns, planOf, SIZE } from './build';
import { greatReach, REACH, smallReach, type Ground, type Kind, type Site } from './cover';
import type { Base } from './plans';

type Spot = readonly [number, number];
export interface Slot extends Place { kind: Kind; reach: Ground; tiles: Set<string>; rim: Set<string> }
export const deckOf = (base: Base) => (x: number, y: number): boolean => base.modules.some(({ at: [mx, my] }) => x >= mx && y >= my && x < mx + SIZE && y < my + SIZE);
const FOUR = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
const key = (x: number, y: number): string => `${x},${y}`;
/** Two great guns keep this many tiles between their middles: each is to be seen by itself. */
const APART = 4.6;

/** The walls of the empty base: outer ones, and those between two rooms. */
export function wallsOf(base: Base): { outer: Set<string>; inner: Set<string> } {
  const has = deckOf(base), bare: Base = { ...base, rockets: [], thermite: [], autocannon: [], pulse: [], rails: [], mortars: [], flames: [], turrets: [], solid: [], beam: { ...base.beam, prisms: [], spare: [] } };
  const outer = new Set<string>(), inner = new Set<string>();
  for (const { x, y } of planOf(bare, 0, true).built ?? []) ([-1, 0, 1].some((i) => [-1, 0, 1].some((j) => !has(x + i, y + j))) ? outer : inner).add(key(x, y));
  return { outer, inner };
}
/** Tiles on which no block may stand: the machines, the doors, and the way past them. */
function kept(base: Base): Set<string> {
  const out = new Set<string>(), [bx, by] = base.beam.at;
  const area = (x: number, y: number, w: number, h: number): void => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) out.add(key(x + i, y + j)); };
  area(2, 2, 5, 5);
  area(bx - 2.5, by - 2.5, 5, 5);
  for (const [x, y] of base.doors) { area(x - 1, y, 3, 1); area(x, y - 2, 1, 5); }
  return out;
}

/** Places along the outer wall, for what fires straight. */
export function atWall(site: Site, base: Base, kind: Kind): Slot[] {
  const has = deckOf(base), no = kept(base);
  if (kind === 'pulse') return rim(base).map(([x, y]) => {
    const [dx, dy] = FOUR.find(([ex, ey]) => !has(x + ex, y + ey))!;
    return slot(site, kind, x + 0.5, y + 0.5, Math.atan2(dy, dx), [[x, y]]);
  });
  const out: Slot[] = [], deep = kind === 'rail' ? 3 : 2;
  for (const [dx, dy] of FOUR) for (const { at: [mx, my] } of base.modules) for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const [x, y] = [mx + i, my + j], [ax, ay] = [Math.abs(dy), Math.abs(dx)];
    if (has(x + dx, y + dy) || has(x + ax + dx, y + ay + dy)) continue;
    const block = Array.from({ length: deep }, (_, k) => [0, 1].map((n) => [x + ax * n - dx * k, y + ay * n - dy * k] as const)).flat();
    if (!block.every(([bx, by]) => has(bx, by) && !no.has(key(bx, by)))) continue;
    out.push(slot(site, kind, dx < 0 ? x + 1 : dx > 0 ? x : x + 1, dy < 0 ? y + 1 : dy > 0 ? y : y + 1, Math.atan2(dy, dx), block));
  }
  return out;
}
/** Places inside, for what fires in an arc: a block that touches a wall, and takes in at least so many tiles of one between two rooms. */
export function inside(site: Site, base: Base, kind: 'rockets' | 'thermite' | 'mortar', least = 2): Slot[] {
  const { outer, inner } = wallsOf(base), has = deckOf(base), no = kept(base), out: Slot[] = [], box = new Set(base.modules.flatMap(({ at: [mx, my] }) => Array.from({ length: SIZE * SIZE }, (_, i) => key(mx + (i % SIZE), my + Math.floor(i / SIZE)))));
  if (kind === 'mortar') return [...inner].map((k) => k.split(',').map(Number) as [number, number]).map(([x, y]) => slot(site, kind, x + 0.5, y + 0.5, 0, [[x, y]]));
  for (const k of box) for (const [dx, dy] of kind === 'rockets' ? FOUR : FOUR.slice(0, 1)) {
    const [cx, cy] = k.split(',').map(Number) as [number, number], block: Spot[] = [[cx - 1, cy - 1], [cx, cy - 1], [cx - 1, cy], [cx, cy]];
    if (kind === 'rockets') block.push(...(dx !== 0 ? [[cx - 1 - (dx > 0 ? 1 : -2), cy - 1], [cx - 1 - (dx > 0 ? 1 : -2), cy]] : [[cx - 1, cy - 1 - (dy > 0 ? 1 : -2)], [cx, cy - 1 - (dy > 0 ? 1 : -2)]]) as Spot[]);
    if (!block.every(([x, y]) => has(x, y) && !no.has(key(x, y)) && !outer.has(key(x, y))) || block.filter(([x, y]) => inner.has(key(x, y))).length < least || !block.some(([x, y]) => FOUR.some(([ex, ey]) => inner.has(key(x + ex, y + ey)) || outer.has(key(x + ex, y + ey))))) continue;
    out.push(slot(site, kind, cx, cy, Math.atan2(dy, dx), block));
  }
  return out;
}
function slot(site: Site, kind: Kind, x: number, y: number, angle: number, block: readonly Spot[]): Slot {
  const xs = block.map((q) => q[0]), ys = block.map((q) => q[1]), [lx, ly] = [Math.min(...xs), Math.min(...ys)];
  return {
    x, y, angle, kind, reach: greatReach(site, { x: lx, y: ly, w: Math.max(...xs) - lx + 1, h: Math.max(...ys) - ly + 1, cx: x, cy: y }, kind),
    tiles: new Set(block.map(([bx, by]) => key(bx, by))), rim: new Set(block.flatMap(([bx, by]) => FOUR.map(([ex, ey]) => key(bx + ex, by + ey)))),
  };
}
const small = (s: Slot): boolean => s.kind === 'pulse' || s.kind === 'mortar';
const clash = (a: Slot, b: Slot): boolean => (!small(a) && !small(b) && Math.hypot(a.x - b.x, a.y - b.y) < APART) || (a.kind === 'pulse' && b.kind === 'pulse' && Math.hypot(a.x - b.x, a.y - b.y) < 6) || [...a.rim].some((t) => b.tiles.has(t)) || [...a.tiles].some((t) => b.tiles.has(t));

/** `n` of the places, clear of what stands already: what they reach together counts, what two of them reach is taken off again by `twice`. `gain`: stops when the next one adds less than this share of the whole. */
export function spread(all: readonly Slot[], n: number, stands: readonly Slot[], weigh: (t: number) => number, twice = 0.5, gain = 0): Slot[] {
  const free = all.filter((s) => !stands.some((q) => clash(q, s))), ids = new Map<number, number>(), weight: number[] = [];
  const reach = free.map((s) => Int32Array.from([...s.reach].filter((t) => weigh(t) > 0).map((t) => { let i = ids.get(t); if (i === undefined) { i = ids.size; ids.set(t, i); weight.push(weigh(t)); } return i; })));
  const near = free.map((a) => free.map((b) => a !== b && clash(a, b))), count = new Uint8Array(ids.size), whole = weight.reduce((a, b) => a + b, 0);
  const put = (i: number, by: 1 | -1): void => { for (const t of reach[i]!) count[t]! += by; };
  const adds = (i: number): number => { let v = 0; for (const t of reach[i]!) v += count[t] === 0 ? weight[t]! : -twice * weight[t]!; return v; };
  let best: number[] = [], most = -Infinity;
  // From several beginnings, one after the other, then each to a better place until nothing helps.
  for (let from = 0; from < free.length; from += Math.max(1, Math.floor(free.length / 10))) {
    count.fill(0);
    const set = [from];
    put(from, 1);
    const top = (skip: number): [number, number] => {
      let [at, w] = [-1, -Infinity];
      for (let i = 0; i < free.length; i++) if (!set.some((q, k) => k !== skip && (q === i || near[q]![i]))) { const v = adds(i); if (v > w) [at, w] = [i, v]; }
      return [at, w];
    };
    while (set.length < n) {
      const [at, w] = top(-1);
      if (at < 0 || w < gain * whole) break;
      set.push(at);
      put(at, 1);
    }
    for (let moved = true, turn = 0; moved && turn < 12; turn++) {
      moved = false;
      for (let k = 0; k < set.length; k++) {
        const old = set[k]!;
        put(old, -1);
        const was = adds(old), [at, w] = top(k), to = at >= 0 && w > was + 1e-6 ? at : old;
        moved ||= to !== old;
        set[k] = to;
        put(to, 1);
      }
    }
    let v = 0;
    for (let t = 0; t < count.length; t++) if (count[t]! > 0) v += weight[t]! * (1 - twice * (count[t]! - 1));
    if (v > most) [most, best] = [v, [...set]];
  }
  return best.map((i) => free[i]!);
}
/** Tiles from the middle of a gun to the nearest open ground. */
export function depth(site: Site, s: Place): number {
  const { d, b } = site.g;
  let least = Infinity;
  for (const [t, r] of site.away) if (r === 1) least = Math.min(least, Math.hypot((t % d.width) - b.deck.x + 0.5 - s.x, Math.floor(t / d.width) - b.deck.y + 0.5 - s.y) - 0.5);
  return least;
}
/** The same place with the deck on another side, so that the launcher looks to where most of what it reaches lies. */
export function turned(site: Site, all: readonly Slot[], set: readonly Slot[], stands: readonly Slot[], weigh: (t: number) => number): Slot[] {
  const out = [...set];
  const worth = (s: Slot): number => { const { d, b } = site.g; let v = 0; for (const t of s.reach) { const [x, y] = [(t % d.width) - b.deck.x + 0.5 - s.x, Math.floor(t / d.width) - b.deck.y + 0.5 - s.y]; if (x * Math.cos(s.angle) + y * Math.sin(s.angle) > 0.5 * Math.hypot(x, y)) v += weigh(t); } return v; };
  set.forEach((s, i) => { out[i] = all.filter((q) => q.x === s.x && q.y === s.y && ![...stands, ...out.filter((_, k) => k !== i)].some((o) => clash(o, q))).sort((a, b) => worth(b) - worth(a))[0] ?? s; });
  return out;
}
/** To which side a gun that turns all round looks in the picture: where most of what it reaches lies. */
export function facing(site: Site, s: Slot, weigh: (t: number) => number): number {
  const { d, b } = site.g, sides = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const worth = sides.map((a) => { let v = 0; for (const t of s.reach) { const [x, y] = [(t % d.width) - b.deck.x + 0.5 - s.x, Math.floor(t / d.width) - b.deck.y + 0.5 - s.y]; if (x * Math.cos(a) + y * Math.sin(a) > 0.8 * Math.hypot(x, y)) v += weigh(t); } return v; });
  return sides[worth.indexOf(Math.max(...worth))]!;
}

/** Tiles of wall at the edge on which a small gun can stand. */
export function rim(base: Base): [number, number][] {
  const has = deckOf(base), taken = new Set(greatGuns(base).filter((g) => g.on === 'wall').flatMap((g) => Array.from({ length: g.w * g.h }, (_, i) => key(g.x + (i % g.w), g.y + Math.floor(i / g.w))))), out: [number, number][] = [];
  for (const { at: [mx, my] } of base.modules) for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const [x, y] = [mx + i, my + j];
    if (FOUR.some(([dx, dy]) => !has(x + dx, y + dy)) && !taken.has(key(x, y)) && !base.doors.some(([a, b]) => a === x && b === y)) out.push([x, y]);
  }
  return out;
}

/** Small guns, one after the other where most is missing: `need` = how many are to reach a tile, `have` = what reaches it already. */
export function close(site: Site, def: 'turret' | 'flame', where: readonly Spot[], have: Map<number, number>, need: (t: number) => number, most: number, least: number, apart: number, stands: readonly Spot[] = []): [number, number][] {
  const reach = where.map(([x, y]) => smallReach(site, def, x, y)), out: [number, number][] = [], now = new Map(have);
  while (out.length < most) {
    let top = -1, w = least;
    where.forEach(([x, y], i) => {
      if (out.some(([a, b]) => Math.hypot(a - x, b - y) < apart) || stands.some(([a, b]) => a === x && b === y)) return;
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
