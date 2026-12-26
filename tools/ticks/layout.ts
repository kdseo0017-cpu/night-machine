/**
 * What stands where in a base, what lies in it and what is planned: enough to set the same base up again with the rules
 * of any version, as a scene for `npm run ticks`. Only places, numbers and the ids of the content: no names, no dates.
 */
import { START_CONFIGS, type GameConfig } from '../../src/config';
import type { World } from '../../src/core/types';
import { total } from '../../src/sim/battle/goods';
import { hourTicks } from '../../src/sim/battle/calendar';
import { fillStores } from '../../src/sim/battle/rounds';
import { placeBuilding, wreckTile } from '../../src/sim/map/edit';
import type { GameCommand } from '../../src/sim/types';

type Goods = Record<string, number>;
/** East and south of the first module's corner. */
type Spot = [x: number, y: number];
interface Order {
  /** `move` and `mountMove` have where it comes from: the place of an object in the list, or a spot. */
  is: 'build' | 'demolish' | 'move' | 'mountMove' | 'crop' | 'module' | 'upgrade';
  at: Spot;
  def: string;
  turned: boolean;
  more: boolean;
  from?: number | Spot;
  got: Goods;
  done: number;
}

export interface Layout {
  /** In whole game hours since midnight before day 1. */
  hour: number;
  seed: number;
  /** What it cost where it was played, on that computer: ms a tick in the hour that follows. */
  was?: { mean: number; p99: number };
  tier: number;
  modules: { at: Spot; closed: boolean }[];
  walls: { at: Spot; def: string; mount: string; wrecked: boolean; damage: number }[];
  objects: { at: Spot; def: string; turned: boolean; on: boolean; makes: string; progress: number; accepts: string[]; holds: Goods; fresh: Goods }[];
  stock: { at: Spot; goods: Goods; fresh: Goods }[];
  crops: { at: Spot; def: string; sown: boolean; grown: number; work: number }[];
  /** As the version had it that took it down: older ones knew `noLimit` in place of a way. */
  targets: Record<string, { way: string; amount: number; count: number } | { amount: number; noLimit: boolean }>;
  research: { done: string[]; line: string[] };
  otters: { at: Spot; hunger: number; rest: number; mood: number; shift: string; diet: string; activity: string; marks: Record<string, string> }[];
  /** Where the machine is, and the ground around it that is not as it was. */
  travel: { x: number; y: number; moving: boolean };
  land: { left: Goods; marked: string[] };
  orders: Order[];
}

const round = (n: number): number => Math.round(n * 1000) / 1000;
const rounded = (goods: Goods | undefined): Goods => Object.fromEntries(Object.entries(goods ?? {}).filter(([, n]) => n !== 0).map(([k, n]) => [k, round(n)]));

type Wanted = Layout['targets'][string];
/** What is wanted of a product, in the words of the versions with ways and of those before them. */
export const wayOf = (t: Wanted): object => ('way' in t ? t : { way: t.noLimit ? 'endless' : 'stock', amount: t.amount });
export const limitOf = (t: Wanted): object => ('way' in t ? { amount: t.way === 'stock' ? t.amount : 0, noLimit: t.way === 'endless' } : t);

/** The base as it is now. */
export function layoutOf(world: World, config: GameConfig): Layout {
  const { map, battle: b } = world.state;
  if (!b) throw new Error('no battle');
  const spot = (t: number): Spot => [(t % map.width) - b.deck.x, Math.floor(t / map.width) - b.deck.y];
  /** Of the ground only what can be seen on the map. */
  const near = (key: string): boolean => {
    const [x, y] = key.split(',').map(Number) as [number, number];
    return x >= b.travel.x && y >= b.travel.y && x < b.travel.x + map.width && y < b.travel.y + map.height;
  };
  const orders = b.jobs.flatMap((j): Order[] => {
    // Repairs come by themselves.
    if (j.kind === 'repair') return [];
    const order = { at: spot(j.tile), def: j.def, turned: j.turned, more: j.stroke !== undefined && j.stroke !== j.id, got: rounded(j.got), done: round(j.done) };
    if (j.kind === 'demolish') return [{ is: 'demolish', ...order }];
    if (j.kind === 'upgrade') return [{ is: 'upgrade', ...order }];
    if (j.kind === 'move') return j.layer === 'mount' ? [{ is: 'mountMove', from: spot(j.from), ...order }] : [{ is: 'move', from: b.objects.findIndex((o) => o.id === j.from), ...order }];
    return [{ is: j.layer === 'crop' ? 'crop' : j.layer === 'deck' ? 'module' : 'build', ...order }];
  });
  return {
    hour: Math.round((b.startTick + world.clock.tick) / hourTicks(config)),
    seed: world.meta.seed,
    tier: b.tier ?? 1,
    modules: b.joined.map((m) => ({ at: [m.x - b.deck.x, m.y - b.deck.y], closed: m.closed })),
    walls: Object.entries(map.base).map(([t, w]) => ({ at: spot(Number(t)), def: w.def, mount: map.mount[t]?.def ?? '', wrecked: w.wrecked, damage: round(b.damage[t] ?? 0) })),
    objects: b.objects.map((o) => ({ at: spot(o.tile), def: o.def, turned: o.turned, on: o.on, makes: o.makes, progress: o.progress, accepts: [...o.accepts], holds: rounded(o.holds), fresh: rounded(o.fresh) })),
    stock: Object.entries(b.stock).map(([t, goods]) => ({ at: spot(Number(t)), goods: rounded(goods), fresh: rounded(b.fresh[t]) })),
    crops: Object.entries(b.crops).map(([t, c]) => ({ at: spot(Number(t)), def: c.def, sown: c.sown, grown: round(c.grown), work: c.work })),
    targets: Object.fromEntries(Object.entries(b.targets).map(([item, t]) => [item, { way: t.way, amount: t.amount, count: t.count }])),
    research: { done: [...b.research.done], line: [...b.research.line] },
    otters: b.otters.map((o) => ({ at: [o.x - b.deck.x, o.y - b.deck.y], hunger: round(o.hunger), rest: round(o.rest), mood: round(o.mood), shift: o.shift, diet: o.diet, activity: o.activity, marks: { ...o.marks } })),
    travel: { x: b.travel.x, y: b.travel.y, moving: b.travel.phase === 'moving' },
    land: { left: Object.fromEntries(Object.entries(b.land.left).filter(([key]) => near(key))), marked: Object.keys(b.land.marked).filter(near) },
    orders,
  };
}

/** The start of a game with that base, as far as a start can say it. */
export function startFrom(layout: Layout): GameConfig {
  const config = START_CONFIGS.beginning;
  const { size } = config.battle.deck;
  const spots = [[0, 0], ...layout.modules.map((m) => m.at)].flatMap(([x, y]) => Array.from({ length: size * size }, (_, i) => ({ x: (x as number) + (i % size), y: (y as number) + Math.floor(i / size) })));
  const start = {
    ...config.battle.start,
    hour: layout.hour,
    modules: layout.modules.map(({ at: [x, y], closed }) => ({ x, y, closed })),
    // No walls: they come one by one, for they are of many kinds.
    gaps: spots,
    wrecks: [],
    doors: [],
    turrets: [],
    objects: layout.objects.map(({ at: [x, y], def, turned }) => ({ def, x, y, turned })),
    otters: layout.otters.map(({ at: [x, y] }, i) => ({ name: `otter.name.${i % 3}`, x, y })),
    crops: layout.crops.map(({ at: [x, y], def }) => ({ def, x, y })),
    goods: {},
    piles: [],
    fuel: 0,
    targets: {},
    research: layout.research.done,
  };
  return { ...config, battle: { ...config.battle, start, raids: { ...config.battle.raids, on: false } } };
}

/** Puts in all that a start has no word for, and gives the orders. `order` = carries out commands, the clock standing still. */
export function furnish(world: World, config: GameConfig, layout: Layout, order: (...commands: GameCommand[]) => void): void {
  const { map, battle: b } = world.state;
  if (!b) throw new Error('no battle');
  const tile = ([x, y]: Spot): number => (b.deck.y + y) * map.width + b.deck.x + x;
  const must = (r: { ok: boolean; reason?: string }): void => {
    if (!r.ok) throw new Error(`the layout does not fit these rules: ${r.reason}`);
  };
  for (const w of layout.walls) {
    must(placeBuilding(map, config, null, tile(w.at), w.def));
  }
  // A large gun needs all of its walls first.
  for (const w of layout.walls) if (w.mount) must(placeBuilding(map, config, null, tile(w.at), w.mount));
  for (const w of layout.walls) {
    if (w.wrecked) must(wreckTile(map, config, null, tile(w.at)));
    if (w.damage > 0) b.damage[String(tile(w.at))] = w.damage;
  }
  fillStores(config.battle, map.mount, b);
  if ('tier' in b) b.tier = layout.tier;
  layout.objects.forEach(({ on, makes, progress, accepts, holds, fresh }, i) => Object.assign(b.objects[i] as object, { on, makes, progress, accepts: [...accepts], holds: { ...holds }, fresh: { ...fresh } }));
  b.objectsRev++;
  for (const { at, goods, fresh } of layout.stock) {
    b.stock[String(tile(at))] = { ...goods };
    if (Object.keys(fresh).length > 0) b.fresh[String(tile(at))] = { ...fresh };
  }
  for (const { at, sown, grown, work } of layout.crops) Object.assign(b.crops[String(tile(at))] as object, { sown, grown, work, ...('peak' in (b.crops[String(tile(at))] as object) ? { peak: grown } : {}) });
  for (const [item, t] of Object.entries(layout.targets)) {
    const target = b.targets[item];
    if (target) Object.assign(target, 'way' in target ? wayOf(t) : limitOf(t));
  }
  b.research.line = [...layout.research.line];
  layout.otters.forEach(({ hunger, rest, mood, shift, diet, activity, marks }, i) => {
    const o = b.otters[i] as (typeof b.otters)[number];
    Object.assign(o, { hunger, rest, mood, shift, diet, activity });
    for (const [column, mark] of Object.entries(marks)) if (column in o.marks) Object.assign(o.marks, { [column]: mark });
  });
  Object.assign(b.travel, { x: layout.travel.x, y: layout.travel.y });
  b.land.left = { ...layout.land.left };
  b.land.marked = Object.fromEntries(layout.land.marked.map((key) => [key, true]));

  for (const o of layout.orders) {
    const known = new Set(b.jobs.map((j) => j.id));
    const at = tile(o.at);
    const more = o.more;
    if (o.is === 'build') order({ type: 'build.place', def: o.def, tile: at, turned: o.turned, more });
    else if (o.is === 'demolish') order({ type: 'demolish.order', tile: at, more });
    else if (o.is === 'crop') order({ type: 'crop.mark', tiles: [at], def: o.def, more });
    else if (o.is === 'module') order({ type: 'module.place', tile: at });
    else if (o.is === 'upgrade') order({ type: 'generator.upgrade' });
    else if (o.is === 'mountMove') order({ type: 'mount.move', from: tile(o.from as Spot), to: at });
    else order({ type: 'object.move', object: b.objects[o.from as number]?.id ?? -1, tile: at, turned: o.turned });
    const job = b.jobs.find((j) => !known.has(j.id) && j.tile === at);
    if (job) Object.assign(job, { got: { ...o.got }, done: o.done });
  }
  if (layout.travel.moving) order({ type: 'travel.set', moving: true });
  // The books: all there is came to be at some time.
  for (const item of Object.keys(config.battle.items)) {
    const made = total(b, item) + (b.used[item] ?? 0);
    if (made > 0) b.made[item] = made;
  }
}
