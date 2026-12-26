/**
 * Looks for the places of all guns together: every gun may move to any place its kind may stand on, and a move stays when the
 * ground round the ship is held better by it. What is held: every tile by several guns and several kinds, near ground first; a
 * second gun of a kind on the same tile is worth less than the first, so no quarter hangs on one gun alone.
 * Places: autocannon and railgun in the second row, touching the outer wall from inside; launchers and thermite guns inside;
 * the small ones on the outer wall. No rule of the game: weights and counts are a thought for the picture.
 */
import { greatReach, smallReach, siteOf, type Kind, type Site, type Small } from './cover';
import { overWalls } from './legal';
import type { Base } from './plans';
import { seesTile } from '../../../src/sim/battle/sight';
import { REACH } from './cover';

export type Name = 'rail' | 'autocannon' | 'rockets' | 'thermite' | 'turret' | 'flame' | 'mortar' | 'pulse';
export interface Spot { x: number; y: number; w: number; h: number; tiles: number[]; reach: Int32Array; lane: number }
/** What one, two, three guns of a kind on a tile are worth; and the worth of near, middle and far ground. */
const WORTH: Record<Name, readonly number[]> = {
  turret: [1, 1.7, 2.1, 2.3], autocannon: [1.2, 1.7, 1.9, 2], rail: [0.9, 1.1, 1.15, 1.2], flame: [0.9, 1.2, 1.3, 1.3],
  rockets: [0.9, 1.2, 1.3, 1.3], thermite: [0.9, 1.2, 1.3, 1.3], mortar: [0.7, 0.9, 1, 1], pulse: [0.6, 0.75, 0.8, 0.8],
};
const BANDS = [0, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1];
/** For the railgun alone: ground farther out, up to its reach. */
const FAR = 0.6;

export function search(base: Base, counts: Record<Name, number>, opts: { steps: number; seed: number; fixed?: Partial<Record<Name, readonly (readonly [number, number, number, number])[]>>; only?: Partial<Record<Name, (x: number, y: number, w: number, h: number) => boolean>>; busy?: readonly (readonly [number, number])[] }) {
  const site: Site = siteOf(base), { g, tile, away } = site, { d, b } = g, W = d.width;
  let s = opts.seed;
  const rnd = (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const on = (x: number, y: number): boolean => d.deck[tile(x, y)] === 1, outer = (x: number, y: number): boolean => d.outer[tile(x, y)] === 1;
  const xs = base.modules.map((m) => m.at[0]), ys = base.modules.map((m) => m.at[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 9, Math.max(...ys) + 9] as const;
  const all: [number, number][] = [];
  for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) if (on(x, y)) all.push([x, y]);
  const depth = (x: number, y: number): number => { let r = 1; while (r < 9) { for (let i = -r; i <= r; i++) for (const [a, c] of [[i, r], [i, -r], [r, i], [-r, i]] as const) if (!on(x + a, y + c)) return r; r++; } return r; };
  const tilesOf = (x: number, y: number, w: number, h: number): number[] => Array.from({ length: w * h }, (_, i) => tile(x + (i % w), y + Math.floor(i / w)));
  const weight = new Float32Array(d.ground.length);
  for (let t = 0; t < weight.length; t++) if (d.ground[t] === 1) weight[t] = away.has(t) ? BANDS[away.get(t)!]! : 0;
  const reachOf = (name: Name, x: number, y: number, w: number, h: number): Int32Array => {
    if (name === 'turret' || name === 'flame' || name === 'mortar') return Int32Array.from(smallReach(site, name as Small, x, y));
    if (name !== 'rail' && name !== 'autocannon') return Int32Array.from(greatReach(site, { x, y, w, h, cx: x + w / 2, cy: y + h / 2 }, name as Kind));
    // Rooms are not drawn yet: over more than three tiles of the ship nothing is counted.
    const block = tilesOf(x, y, w, h), over = overWalls(g, block), mx = b.deck.x + x + w / 2 - 0.5, my = b.deck.y + y + h / 2 - 0.5, far = REACH[name].far, out: number[] = [];
    const stops = (tx: number, ty: number): boolean => over(tx, ty) || (d.deck[ty * W + tx] === 1 && d.outer[ty * W + tx] !== 1 && Math.hypot(tx - mx, ty - my) > 3.2);
    const own = [Math.floor(mx), Math.ceil(mx)].flatMap((ex) => [Math.floor(my), Math.ceil(my)].map((ey) => [ex, ey] as const));
    for (let ty = Math.floor(my - far); ty <= my + far; ty++) for (let tx = Math.floor(mx - far); tx <= mx + far; tx++) if (Math.hypot(tx - mx, ty - my) <= far && d.ground[ty * W + tx] === 1 && own.some(([ex, ey]) => seesTile(stops, ex, ey, tx, ty))) out.push(ty * W + tx);
    return Int32Array.from(out);
  };
  const sizes: Record<Name, readonly (readonly [number, number])[]> = { rail: [[2, 3], [3, 2]], rockets: [[2, 3], [3, 2]], autocannon: [[2, 2]], thermite: [[2, 2]], turret: [[1, 1]], flame: [[1, 1]], mortar: [[1, 1]], pulse: [[1, 1]] };
  const names = Object.keys(counts) as Name[], places = {} as Record<Name, Spot[]>;
  const busy = new Set((opts.busy ?? []).map(([x, y]) => tile(x, y)));
  for (const name of names) {
    places[name] = [];
    for (const [x, y] of all) for (const [w, h] of sizes[name]) {
      const cells: [number, number][] = Array.from({ length: w * h }, (_, i) => [x + (i % w), y + Math.floor(i / w)]);
      if (!cells.every(([a, c]) => on(a, c) && !busy.has(tile(a, c)))) continue;
      const rim = cells.some(([a, c]) => outer(a, c)), deep = Math.min(...cells.map(([a, c]) => depth(a, c)));
      // A mortar fires over walls: it leaves the outer wall to those that have to see.
      if (name === 'mortar' ? rim : w * h === 1 ? !rim : rim) continue;
      if ((name === 'rail' || name === 'autocannon') && deep !== 2) continue;
      if (name === 'thermite' && (deep < 3 || deep > 4)) continue;
      if (name === 'rockets' && deep < 5) continue;
      if (opts.only?.[name] && !opts.only[name]!(x, y, w, h)) continue;
      const reach = reachOf(name, x, y, w, h);
      places[name].push({ x, y, w, h, tiles: tilesOf(x, y, w, h), reach, lane: reach.length });
    }
  }
  // Straight guns first drop the places that see little.
  for (const name of ['rail', 'autocannon'] as const) if (places[name]) { const best = Math.max(...places[name].map((p) => p.lane)); places[name] = places[name].filter((p) => p.lane > best * 0.45); }
  const count = Object.fromEntries(names.map((n) => [n, new Uint8Array(weight.length)])) as Record<Name, Uint8Array>, used = new Map<number, number>();
  const change = (name: Name, p: Spot, by: 1 | -1): number => {
    const c = count[name], worth = WORTH[name];
    let sum = 0;
    for (const t of p.reach) {
      const w = weight[t]! || (name === 'rail' ? FAR : 0), was = c[t]!, now = was + by;
      c[t] = now;
      sum += w * ((now ? worth[Math.min(now, 4) - 1]! : 0) - (was ? worth[Math.min(was, 4) - 1]! : 0));
    }
    for (const t of p.tiles) { const n = (used.get(t) ?? 0) + by; if (n) used.set(t, n); else used.delete(t); }
    return sum;
  };
  /** Great blocks keep a tile between each other, so that one can walk and load. */
  const free = (p: Spot): boolean => p.tiles.every((t) => !used.has(t)) && (p.w === 1 || p.tiles.every((t) => [1, -1, W, -W].every((n) => !used.has(t + n) || d.outer[t + n] === 1)));
  const stand: { name: Name; p: Spot; fixed: boolean }[] = [];
  let score = 0;
  for (const name of names) for (const [x, y, w, h] of opts.fixed?.[name] ?? []) { const p: Spot = { x, y, w, h, tiles: tilesOf(x, y, w, h), reach: reachOf(name, x, y, w, h), lane: 0 }; score += change(name, p, 1); stand.push({ name, p, fixed: true }); }
  for (const name of names) for (let i = opts.fixed?.[name]?.length ?? 0; i < counts[name]; i++) for (let k = 0; k < 500; k++) { const p = places[name][Math.floor(rnd() * places[name].length)]; if (p && free(p)) { score += change(name, p, 1); stand.push({ name, p, fixed: false }); break; } }
  let best = score, kept = stand.map((q) => q.p);
  const moving = stand.filter((q) => !q.fixed);
  for (let i = 0; i < opts.steps && moving.length > 0; i++) {
    const q = moving[Math.floor(rnd() * moving.length)]!, was = q.p, list = places[q.name];
    let next = list[Math.floor(rnd() * list.length)]!;
    if (rnd() < 0.5) { const near = list.filter((p) => Math.abs(p.x - was.x) + Math.abs(p.y - was.y) <= 4); next = near[Math.floor(rnd() * near.length)] ?? next; }
    const heat = 60 * (1 - i / opts.steps) ** 2 + 0.01;
    let gain = change(q.name, was, -1);
    if (!free(next)) { change(q.name, was, 1); continue; }
    gain += change(q.name, next, 1);
    if (gain >= 0 || rnd() < Math.exp(gain / heat)) { q.p = next; score += gain; if (score > best) { best = score; kept = stand.map((o) => o.p); } } else { change(q.name, next, -1); change(q.name, was, 1); }
  }
  stand.forEach((q, i) => { change(q.name, q.p, -1); q.p = kept[i]!; });
  stand.forEach((q) => change(q.name, q.p, 1));
  /** `worth` = what is lost when this gun alone is taken away. */
  return { score: best, guns: stand.map((q) => { const worth = -change(q.name, q.p, -1); change(q.name, q.p, 1); return { name: q.name, x: q.p.x, y: q.p.y, w: q.p.w, h: q.p.h, sees: q.p.reach.length, worth }; }) };
}
