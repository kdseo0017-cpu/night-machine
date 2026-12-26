/** How far one walks in a base for what is done every day, by the game's own ways (`reachOf`), and what stays covered when a gun is lost. */
import type { Board } from '../../../src/sim/battle/battle';
import { frontOf } from '../../../src/sim/battle/derive';
import { otterFloor } from '../../../src/sim/battle/placement';
import { reachOf } from '../../../src/sim/battle/ways';
import { STRAIGHT_STEP } from '../../../src/sim/pathfinding/types';
import { greatGuns } from './build';
import { coverOf, siteOf } from './cover';
import { legal } from './legal';
import type { Base } from './plans';

const FOUR = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);

export interface Chain { id: string; parts: { what: string; tiles: number }[]; sum: number }
export function walks(base: Base): { chains: Chain[]; stuck: string[]; ways: Record<string, (readonly [number, number])[]> } {
  let world: Board | null = null;
  const { plan } = legal(base, 0, true, (g) => { world = g; });
  if (!world) throw new Error('no world');
  const g: Board = world, { d, b } = g, W = d.width, tile = (x: number, y: number): number => (b.deck.y + y) * W + b.deck.x + x;
  const spot = (t: number): readonly [number, number] => [(t % W) - b.deck.x, Math.floor(t / W) - b.deck.y];
  const open = (t: number): boolean => otterFloor(g, t, 'ordered');
  const beside = (tiles: readonly number[]): number[] => [...new Set(tiles.flatMap((t) => FOUR.map(([dx, dy]) => t + dy * W + dx)))].filter((t) => !tiles.includes(t) && open(t));
  const cache = new Map<number, (t: number) => number>();
  const from = (t: number): ((to: number) => number) => {
    let f = cache.get(t);
    if (!f) { const r = reachOf(g, { ...b.otters[0]!, x: t % W, y: Math.floor(t / W) }, 'ordered'); cache.set(t, f = (to) => r.of(to) / STRAIGHT_STEP); }
    return f;
  };
  const near = (a: readonly number[], z: readonly number[]): number => Math.min(...a.map((t) => Math.min(...z.map((q) => from(t)(q)))));
  /** From each of the one to the nearest of the other. */
  const each = (a: readonly (readonly number[])[], z: readonly number[]): number => mean(a.map((t) => near(t, z)));
  const things = (def: string): number[][] => plan.room!.filter((o) => o.def === def).map((o) => {
    const c = g.cfg.objects[def]!, tiles = Array.from({ length: c.w * c.h }, (_, i) => tile(o.x + (o.turned ? Math.floor(i / c.w) : i % c.w), o.y + (o.turned ? i % c.w : Math.floor(i / c.w)))), front = frontOf(c, { tile: tile(o.x, o.y), turned: o.turned === true, flipped: o.flipped === true }, W);
    return front ? [front.tile] : c.blocksMove === false ? tiles : beside(tiles);
  });
  const stock = (item: string): number[][] => [...plan.stock].filter(([k, v]) => v[item] && plan.room!.some((o) => o.def === 'materialRack' && `${o.x},${o.y}` === k)).map(([k]) => { const [x, y] = k.split(',').map(Number); return [tile(x!, y!)]; });
  const raw = new Set([...stock('ore'), ...stock('stone'), ...stock('steel'), ...stock('component')].flat());
  const racks = things('materialRack'), shells = base.draft ? racks.filter(([t]) => !raw.has(t!)) : racks;
  const doors = base.doors.map(([x, y]) => [tile(x, y)]), smelters = things('smelter'), benches = things('workbench'), ore = base.draft ? stock('ore') : racks, steel = base.draft ? stock('steel') : racks;
  const rim: number[] = [];
  for (let t = 0; t < d.deck.length; t++) if (d.deck[t] === 1 && open(t) && FOUR.some(([dx, dy]) => d.outer[t + dy * W + dx] === 1)) rim.push(t);
  const beds = things('bed'), freezers = things('freezerRack'), stoves = things('stove'), crops = plan.crops!.map(({ x, y }) => [tile(x, y)]), tanks = things('fuelTank'), heart = things('heart').flat(), refineries = things('refinery');
  const mounts = [...plan.turrets, ...plan.flames].map(([x, y]) => beside([tile(x, y)])).filter((t) => t.length > 0);
  const great = greatGuns(base).filter((x) => x.w > 1 && x.id !== 'light').map((x) => beside(Array.from({ length: x.w * x.h }, (_, i) => tile(x.x + (i % x.w), x.y + Math.floor(i / x.w)))));
  const chain = (id: string, parts: [string, number][]): Chain => ({ id, parts: parts.map(([what, tiles]) => ({ what, tiles })), sum: parts.reduce((s, [, n]) => s + n, 0) });
  const chains = [
    chain('ore', [['door to ore rack', each(doors, ore.flat())], ['ore to smelter', each(smelters, ore.flat())], ['smelter to steel rack', each(smelters, steel.flat())], ['steel to bench', each(benches, steel.flat())]]),
    chain('turret', [['bench to a turret, middle of all', mean(mounts.map((m) => near(m, benches.flat())))]]),
    chain('meal', [['crop to freezer', each(crops, freezers.flat())], ['freezer to stove', each(stoves, freezers.flat())], ['stove to bed', each(beds, stoves.flat())]]),
    chain('fuel', [['refinery to tank', each(refineries, tanks.flat())], ['tank to generator', each(tanks, heart)]]),
    chain('alarm', [['bed to the nearest place at a wall', each(beds, rim)]]),
    chain('alarmAll', [['bed to a place at a wall, middle of all', mean(beds.map((t) => mean(rim.map((r) => near(t, [r])))))]]),
    chain('shells', [['rack to a great gun', each(great, shells.flat())]]),
    chain('shellsWorst', [['rack to the worst placed great gun', Math.max(...great.map((t) => near(t, shells.flat())))]]),
    chain('repair', [['wall to the nearest steel or stone, middle of all', mean(rim.map((r) => near([r], [...steel, ...(base.draft ? stock('stone') : [])].flat())))]]),
    chain('sick', [['wall to hospital bed, middle of all', mean(rim.map((r) => near([r], things('hospital').flat())))]]),
  ];
  /** One way, tile by tile. */
  const way = (a: readonly number[], z: readonly number[]): (readonly [number, number])[] => {
    let best = [a[0]!, z[0]!];
    for (const t of a) for (const q of z) if (from(t)(q) < from(best[0]!)(best[1]!)) best = [t, q];
    const [s, e] = best as [number, number], f = from(s), out = [e];
    for (let t = e, i = 0; t !== s && i < 200; i++) {
      let n = t;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = t + dy * W + dx; if ((dx === 0 || dy === 0 || (open(t + dx) && open(t + dy * W))) && open(q) && f(q) < f(n)) n = q; }
      out.push(t = n);
    }
    return out.reverse().map(spot);
  };
  const pick = (list: number[][], i: number): number[] => list[Math.min(i, list.length - 1)] ?? [];
  const ways = {
    ore: [...way(pick(doors, 1), ore.flat()), ...way(ore.flat(), pick(smelters, 1)), ...way(pick(smelters, 1), steel.flat()), ...way(steel.flat(), pick(benches, 0))],
    meal: [...way(pick(crops, 9), freezers.flat()), ...way(freezers.flat(), stoves.flat()), ...way(stoves.flat(), pick(beds, 2))],
    fuel: [...way(pick(refineries, 0), tanks.flat()), ...way(pick(tanks, 8), heart)],
  };
  // In every room one walks from door to door without stepping over furniture or a field; firing steps are floor.
  const full = new Set([...plan.crops!.map(({ x, y }) => tile(x, y)), ...plan.room!.filter((o) => o.def !== 'rig').flatMap((o) => { const c = g.cfg.objects[o.def]!; return Array.from({ length: c.w * c.h }, (_, i) => tile(o.x + (o.turned ? Math.floor(i / c.w) : i % c.w), o.y + (o.turned ? i % c.w : Math.floor(i / c.w)))); })]);
  const isDoor = (t: number): boolean => g.map.base[String(t)]?.door != null, spread = (s: number, ok: (t: number) => boolean): Set<number> => { const seen = new Set([s]), todo = [s]; for (let t = todo.pop(); t !== undefined; t = todo.pop()) for (const [dx, dy] of FOUR) { const n = t + dy * W + dx; if (!seen.has(n) && d.deck[n] === 1 && open(n) && !isDoor(n) && ok(n)) { seen.add(n); todo.push(n); } } return seen; };
  const stuck: string[] = [], all = Object.keys(g.map.base).map(Number).filter(isDoor);
  for (const one of all) { const room = spread(one, () => true), clear = spread(one, (t) => !full.has(t)); for (const two of all) if (two > one && beside([two]).some((t) => room.has(t) && !isDoor(t))) if (!beside([two]).some((t) => clear.has(t) && !isDoor(t))) stuck.push(`${spot(one)} to ${spot(two)}`); }
  return { chains, stuck, ways };
}

/** Of the ground up to six tiles from the wall in eight quarters: how much two guns that see hold, and what is left when the best gun of the quarter is gone. */
export function hold(base: Base): { quarter: string; two: number; area: number; kinds: number; without: number }[] {
  const site = siteOf(base), { great, small } = coverOf(site, base), { g, away } = site, W = g.d.width;
  const direct = [...small.turret, ...great.autocannon, ...great.rail], area = [...great.rockets, ...great.thermite, ...small.mortar], kinds = [small.turret, small.flame, great.autocannon, great.rail, great.rockets, great.thermite, small.mortar, great.pulse];
  const all = [...away].filter(([, n]) => n <= 6).map(([t]) => t), cx = mean(all.map((t) => t % W)), cy = mean(all.map((t) => Math.floor(t / W)));
  const xs = all.map((t) => t % W), half = (Math.max(...xs) - Math.min(...xs)) / 2;
  const NAMES = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  const of = (t: number): number => (Math.round(Math.atan2((Math.floor(t / W) - cy) / 0.5, ((t % W) - cx) / 1) / (Math.PI / 4)) + 8) % 8;
  void half;
  return NAMES.map((quarter, i) => {
    const tiles = all.filter((t) => of(t) === i), share = (ok: (t: number) => boolean): number => tiles.filter(ok).length / Math.max(1, tiles.length);
    const n = new Map(tiles.map((t) => [t, direct.filter((s) => s.has(t)).length]));
    const without = Math.min(...direct.map((s) => share((t) => n.get(t)! - (s.has(t) ? 1 : 0) >= 1)));
    return { quarter, two: share((t) => n.get(t)! >= 2), area: share((t) => area.some((s) => s.has(t))), kinds: mean(tiles.map((t) => kinds.filter((k) => k.some((s) => s.has(t))).length)), without };
  });
}
