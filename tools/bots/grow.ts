/**
 * The bot that grows (docs/orders/build-3-stage-2.md, 6): it plays like `sensible`, from whose code it runs
 * (./battlebots.ts), and here is only what comes on top of that. It has the refinery and then tier 2 of the generator
 * researched, orders the upgrade at once, joins a third and a fourth module, as near to a square as it can, and hangs a
 * rig on every module once the components of the upgrade are secured. `grower` also walls its research bench into a
 * room of its own; `growerNoRoom` is the same without the walls (with the same furniture in the same places).
 * `cannoneer` is `grower` that finds out about the autocannon right after tier 2 and puts one on a corner of the core; the
 * turret that stands there goes somewhere else.
 */
import type { World } from '../../src/core';
import type { GameConfig } from '../../src/config';
import { createGameSim } from '../../src/sim';
import { readBattle, type Board } from '../../src/sim/battle/battle';
import { calendarTick, hourTicks, skyAt } from '../../src/sim/battle/calendar';
import { materials, total } from '../../src/sim/battle/goods';
import { footprint } from '../../src/sim/battle/derive';
import { moduleProblem } from '../../src/sim/battle/modules';
import { buildProblem, demolishTarget, priceOf } from '../../src/sim/battle/placement';
import { hangsAt, outward } from '../../src/sim/battle/rig';
import { moduleCap } from '../../src/sim/battle/tier';
import type { BattleState } from '../../src/sim/battle/types';
import type { GameCommand } from '../../src/sim/types';

export interface Grows {
  room: boolean;
  /** The large gun that it wants, a building that takes a block of walls. */
  gun?: string;
  /** Only from this day on, with nothing moved for it from the start, and no more modules or rigs than it has. */
  from?: number;
  /** A second bench, and whoever knows most of research beside the smith at it. */
  second?: boolean;
}

type Entry = readonly [def: string, x: number, y: number, turned?: boolean, flipped?: boolean];

/** The door and the walls that make the south-east corner of the first module a room (deck coordinates); the door first. */
export const ROOM: readonly (readonly ['door' | 'wall', number, number])[] = [
  ['door', 7, 5],
  ['wall', 6, 5],
  ['wall', 5, 6],
  ['wall', 5, 7],
];
/** Corners for a large gun, by the place of the core's corner tile and the way to its inside (deck coordinates): the first of them that can be had. */
const CORNERS = [[8, 0, -1, 1], [0, 0, 1, 1], [8, 8, -1, -1], [0, 8, 1, -1]] as const;
/** Stone to have over what the room takes, before it orders it. */
const SPARE_STONE = 40;
/** As the sensible bot: no module in the last days before the dark. */
const LATE_DAYS = 3;
/** How far a module may be pushed along a face. */
const SHIFTS = [0, 1, -1, 2, -2, 3, -3] as const;

/** What has to stand elsewhere so that the corner is free, and the bench in it. */
const MOVED: Record<string, Entry> = {
  'workbench,5,7': ['workbench', 6, 2, true, true],
  'bed,7,2': ['bed', 7, 3],
  'bed,6,2': ['bed', 2, 3],
  'bed,7,4': ['bed', 1, 5],
  'mushroom,2,3': ['mushroom', 1, 4],
  'mushroom,2,4': ['mushroom', 2, 5],
  'mushroom,1,6': ['mushroom', 2, 6],
  // What the free tiles before the machines leave no room for stands on the part behind the core.
  'materialRack,7,6': ['materialRack', -2, 4],
  'materialRack,6,5': ['materialRack', -2, 3],
  'freezerRack,6,6': ['freezerRack', -2, 5],
};

export function growOpening(list: readonly Entry[]): Entry[] {
  return [...list.map((e): Entry => MOVED[`${e[0]},${e[1]},${e[2]}`] ?? e), ['researchBench', 6, 6, true, true]];
}

/** Map tiles that nothing else is to be put on. */
export function reserved(world: World, grows: Grows | undefined): number[] {
  const b = world.state.battle;
  return b && grows?.room ? ROOM.map(([, x, y]) => (b.deck.y + y) * world.state.map.width + b.deck.x + x) : [];
}

/** Does it stand, or is it planned? */
export const hasGun = (world: World, gun: string): boolean => Object.values(world.state.map.mount).some((m) => m.def === gun) || (world.state.battle?.jobs ?? []).some((j) => j.def === gun);

/** The next orders for a large gun on a corner: what stands in the way goes, then come the walls that its block lacks, then the gun. */
export function largeGun(world: World, config: GameConfig, gun: string): GameCommand[] {
  const g = boardOf(world, config);
  const { w = 1, h = 1 } = config.buildings[gun] ?? {};
  if (!g) return [];
  const { map } = world.state;
  for (const [cx, cy, dx, dy] of CORNERS) {
    const [left, top] = [g.b.deck.x + cx + Math.min(0, dx * (w - 1)), g.b.deck.y + cy + Math.min(0, dy * (h - 1))];
    const block = Array.from({ length: w * h }, (_, i) => (top + Math.floor(i / w)) * map.width + left + (i % w));
    const corner = (g.b.deck.y + cy) * map.width + g.b.deck.x + cx;
    // A module that was joined there has taken the view.
    if (g.d.outer[corner] !== 1 || block.some((t) => map.base[String(t)]?.door)) continue;
    const bare = block.filter((t) => !map.base[String(t)] && !g.b.jobs.some((j) => j.tile === t && j.def === 'wall'));
    const ways = bare.map((tile) => makeWay(g, 'wall', tile));
    if (ways.includes(null)) continue;
    // What is to be taken down first.
    if (block.some((t) => g.b.jobs.some((j) => j.kind === 'demolish' && j.tile === t))) return [];
    const small = block.filter((t) => map.mount[String(t)]);
    if (small.length > 0) return small.map((tile) => ({ type: 'demolish.order', tile }));
    const first = block[0] as number;
    if (buildProblem(g, gun, first, false) === null) return [{ type: 'build.place', def: gun, tile: first, turned: false }];
    if (bare.length > 0) return bare.flatMap((tile, i): GameCommand[] => [...(ways[i] ?? []), { type: 'build.place', def: 'wall', tile, turned: false }]);
  }
  return [];
}

/**
 * Nothing while a plan waits for a turret that is not made yet: tier 2 keeps the smith for days, and the turrets of the
 * second raid would not be there.
 */
export function growFinds(b: BattleState, { gun, from }: Grows): readonly string[] {
  // Whoever turns to it later ends what is begun first.
  if (from !== undefined) return ['mortar', 'generator2', ...(gun ? [gun] : []), 'refinery'];
  if (total(b, 'turret') === 0 && b.jobs.some((j) => (j.cost.turret ?? 0) > (j.got.turret ?? 0))) return [];
  return b.tier >= 2 ? ['refinery', 'generator2', ...(gun ? [gun] : []), 'mortar'] : ['refinery', 'generator2'];
}

export function boardOf(world: World, config: GameConfig): Board | null {
  // A simulation of its own, so that the derived data are fresh: it is asked only when something is about to be ordered.
  return readBattle(createGameSim(config), world);
}

/** The orders that clear a place where building is refused because something stands there; null = it is refused for another reason. */
export function makeWay(g: Board, def: string, tile: number, turned = false, flipped = false): GameCommand[] | null {
  const problem = buildProblem(g, def, tile, turned, flipped);
  if (problem === null) return [];
  if (!problem.startsWith('stands:')) return null;
  const thing = g.cfg.objects[def];
  const things = (thing ? footprint(thing, tile, turned, g.d.width) : [tile]).map((x) => demolishTarget(g, x)).filter((x) => typeof x !== 'string');
  return [...new Set(things.map((x) => x.tile))].map((x) => ({ type: 'demolish.order', tile: x }));
}

/** What it orders next to grow; `hold` = it saves its steel, and buys nothing else from its list. */
export function grow(world: World, config: GameConfig, grows: Grows, spare: (item: string) => number): { command?: GameCommand; before?: GameCommand[]; hold?: boolean } {
  const b = world.state.battle;
  if (!b) return {};
  const { battle } = config;
  const upgrade = b.jobs.find((j) => j.kind === 'upgrade');
  if (b.tier < 2 && !upgrade && b.research.done.includes(battle.growth.tiers[1]?.needs ?? '')) return { command: { type: 'generator.upgrade' } };
  if (grows.from !== undefined) return { hold: b.tier < 2 || (grows.gun !== undefined && !hasGun(world, grows.gun)) };
  if (b.travel.phase !== 'anchored' || b.travel.leaving) return {};
  const { width, base } = world.state.map;
  const rigs = b.objects.filter((o) => battle.objects[o.def]?.onHull);
  const planned = b.jobs.filter((j) => battle.objects[j.def]?.onHull);

  if (grows.room && b.objects.some((o) => battle.objects[o.def]?.device?.researches)) {
    const want = ROOM.map(([def, x, y]) => ({ def, tile: (b.deck.y + y) * width + b.deck.x + x })).filter(({ tile }) => !base[String(tile)] && !b.jobs.some((j) => j.tile === tile));
    const cost = (item: string): number => want.reduce((n, { def }) => n + (battle.structures[def]?.cost[item] ?? 0), 0);
    // All of it or nothing: half a room is none.
    const first = want[0];
    if (first && (want.length < ROOM.length || (spare('stone') >= cost('stone') + SPARE_STONE && spare('steel') >= cost('steel')))) {
      const g = boardOf(world, config);
      const before = g && makeWay(g, first.def, first.tile);
      if (before) return { before, command: { type: 'build.place', def: first.def, tile: first.tile, turned: false } };
    }
  }

  const tierParts = materials(battle, battle.growth.tiers[1]?.cost ?? {}).component ?? 0;
  const secured = b.tier >= 2 || (upgrade !== undefined && total(b, 'component') + (upgrade.got.component ?? 0) >= tierParts);
  const modules = [b.deck, ...b.joined];
  const size = b.deck.size;
  const holds = (m: { x: number; y: number }, tile: number): boolean => {
    const [x, y] = [tile % width, Math.floor(tile / width)];
    return x >= m.x && y >= m.y && x < m.x + size && y < m.y + size;
  };
  const bare = modules.filter((m) => !rigs.some((o) => holds(m, o.tile)) && !planned.some((j) => holds(m, j.tile)));
  let hold = false;
  // One rig is ordered at a time.
  if (secured && planned.length === 0 && bare.length > 0 && b.objects.some((o) => battle.objects[o.def]?.device?.recipes?.component)) {
    const g = boardOf(world, config);
    if (g) {
      const price = priceOf(g, 'rig');
      // The components are made for the plan.
      if (spare('steel') >= (price.steel ?? 0) && spare('stone') >= (price.stone ?? 0)) {
        const tile = rigPlace(g, bare, rigs.map((o) => hangsAt(g, o)));
        if (tile !== null) return { command: { type: 'build.place', def: 'rig', tile, turned: false } };
      } else hold = spare('steel') < (price.steel ?? 0);
    }
  }

  const sky = skyAt(config, calendarTick(b, world.clock));
  const late = sky.toDark <= LATE_DAYS * config.battle.time.hoursPerDay * hourTicks(config);
  if (1 + b.joined.length < moduleCap({ b, cfg: battle }) && !b.jobs.some((j) => j.layer === 'deck') && b.records.length > 0 && !late) {
    if (spare('steel') < (battle.day.module.cost.steel ?? 0)) return { hold: true };
    const g = boardOf(world, config);
    const tile = g && modulePlace(g);
    if (tile !== null) return { command: { type: 'module.place', tile } };
  }
  return { hold };
}

/** A tile of the hull of a module without a rig, the nearest to the rigs there are, so that they stand together. */
function rigPlace(g: Board, bare: readonly { x: number; y: number }[], near: readonly number[]): number | null {
  const { width } = g.d;
  const size = g.b.deck.size;
  const far = (t: number): number => near.reduce((n, o) => n + Math.hypot((t % width) - (o % width), Math.floor(t / width) - Math.floor(o / width)), 0);
  for (const m of bare) {
    const tiles = Array.from({ length: size * size }, (_, i) => (m.y + Math.floor(i / size)) * width + m.x + (i % size))
      .filter((t) => outward(g, t) !== null && !g.map.base[String(t)]?.door)
      .sort((p, q) => far(p) - far(q) || p - q);
    const tile = tiles.find((t) => buildProblem(g, 'rig', t, false) === null);
    if (tile !== undefined) return tile;
  }
  return null;
}

/**
 * Where the next module goes: beside the core or a module that is closed, so that a door leads into it; of those places
 * the one that keeps the machine's longer side shortest, then its area smallest.
 */
function modulePlace(g: Board): number | null {
  const { b, d } = g;
  const { width } = d;
  const size = b.deck.size;
  const all = [b.deck, ...b.joined];
  const inner = [b.deck, ...b.joined.filter((m) => m.closed)];
  const found: { tile: number; long: number; area: number }[] = [];
  for (const p of inner) {
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      for (const shift of SHIFTS) {
        const x = p.x + dx * size + shift * dy * dy;
        const y = p.y + dy * size + shift * dx * dx;
        if (x < 0 || y < 0 || x >= width) continue;
        const tile = y * width + x;
        if (moduleProblem(g, tile) !== null) continue;
        const xs = [...all.map((m) => m.x), x];
        const ys = [...all.map((m) => m.y), y];
        const w = Math.max(...xs) - Math.min(...xs) + size;
        const h = Math.max(...ys) - Math.min(...ys) + size;
        found.push({ tile, long: Math.max(w, h), area: w * h });
      }
    }
  }
  // The sort is stable: the order of trying decides between equals.
  return found.sort((p, q) => p.long - q.long || p.area - q.area)[0]?.tile ?? null;
}
