/** Helpers for the battle tests. Not game code. */
import { groundKey, standingAt } from './terrain';
import { battleConfig, type BattleConfig, type DeckObjectDef, type GameConfig, type GrowthConfig, type StartDef } from '../../config';
import type { Sim, World } from '../../core/types';
import { createGameSim } from '..';
import type { GameCommand, GameEvent } from '../types';
import { IdleWatch, StuckWatch, checkBattle, checkBattleStep, checkFaults, checkHeat, checkMaking, checkPower, checkStrikes, markBattle, type BattleMark } from './invariants';
import { makeObject } from './jobs';
import { checkHome, checkShares, homeInRaid } from './invariants.skills';
import { readBattle, type Battle, type Board } from './battle';
import { newCrop } from './crops';
import { footprint, frontOf, objectDef } from './derive';
import { amountOf, change, lay, lift, objectAt, putDown, rackAt, total } from './goods';
import { placeBuilding } from '../map/edit';
import { spanOf } from '../map/tiles';
import type { TileIndex } from '../map/types';
import { makeMonster } from './monsters';
import { sideOf } from './raid';
import { ammoOf, fillStores } from './rounds';
import type { BattleState, DeckObject, Monster, Otter } from './types';

export interface Bench {
  sim: Sim;
  config: GameConfig;
  world: World;
  /** The battle state of `world`. */
  b: BattleState;
  /** Map tile of deck coordinates (0, 0 = the module's top-left tile; negative = outside). */
  at(x: number, y: number): number;
  /** One tick; throws on a rejected command or a broken invariant. */
  step(...commands: GameCommand[]): GameEvent[];
  /** Many ticks; returns all events. Stops when the run is over. */
  run(ticks: number): GameEvent[];
  /** Ticks until `done` says so (after each tick); throws after `limit`. */
  until(done: () => boolean, limit: number): GameEvent[];
  /** The rejection reason of a command, or null when it was accepted. */
  reason(command: GameCommand): string | null;
  seconds(s: number): number;
}

/** The start of the game without what stands there for the first raid: for rules that want its two modules and an empty floor. */
export const HOLLOW: StartDef = { ...battleConfig.battle.start, turrets: [], objects: battleConfig.battle.start.objects.filter((o) => ['heart', 'rig'].includes(o.def)) };

/**
 * One closed module with everything a small base has. Most rules are looked at here, so that the start of the game can
 * change without a test in the way.
 */
export const HOUSE: StartDef = {
  hour: 7,
  modules: [],
  outerWall: 'wall',
  gaps: [],
  wrecks: [],
  doors: [{ def: 'door', x: 6, y: 8 }],
  turrets: [
    { def: 'turret', x: 8, y: 0 },
    { def: 'turret', x: 0, y: 8 },
  ],
  objects: [
    { def: 'heart', x: 3, y: 3, turned: false },
    { def: 'firingStep', x: 4, y: 1, turned: false },
    { def: 'firingStep', x: 7, y: 4, turned: false },
    { def: 'firingStep', x: 5, y: 7, turned: false },
    { def: 'firingStep', x: 1, y: 4, turned: false },
    { def: 'gearRack', x: 1, y: 7, turned: false },
    { def: 'bed', x: 1, y: 1, turned: false },
    { def: 'bed', x: 2, y: 1, turned: false },
    { def: 'bed', x: 3, y: 1, turned: false },
    { def: 'rig', x: 8, y: 6, turned: false },
    { def: 'fuelTank', x: 6, y: 4, turned: true },
    { def: 'materialRack', x: 6, y: 1, turned: false },
    { def: 'materialRack', x: 7, y: 1, turned: false },
    { def: 'materialRack', x: 7, y: 2, turned: false },
    { def: 'stove', x: 5, y: 2, turned: true },
    { def: 'freezerRack', x: 4, y: 2, turned: false },
  ],
  otters: [
    { name: 'otter.name.0', x: 5, y: 1 },
    { name: 'otter.name.1', x: 7, y: 5 },
    { name: 'otter.name.2', x: 3, y: 6 },
  ],
  crops: [
    { def: 'mushroom', x: 1, y: 3 },
    { def: 'mushroom', x: 2, y: 3 },
    { def: 'mushroom', x: 2, y: 4 },
    { def: 'mushroom', x: 1, y: 5 },
    { def: 'mushroom', x: 2, y: 5 },
    { def: 'mushroom', x: 1, y: 6 },
  ],
  goods: { stone: 60, steel: 60, preservedMeal: 15 },
  piles: [],
  fuel: 100,
  // What a kitchen and a bench of the tests keep in stock.
  targets: { simpleMeal: 6, component: 6 },
  // Everything is found out, so that every thing can stand anywhere; ./research.test.ts looks at the rest.
  research: Object.keys(battleConfig.battle.research),
  signal: 30,
  firstRaid: { from: 24, to: 48, monsters: null },
};

/** The same with a turret on every corner and no door in the outer walls: the same from all sides. */
export const CORNERS: StartDef = {
  ...HOUSE,
  doors: [],
  turrets: [[0, 0], [8, 0], [0, 8], [8, 8]].map(([x, y]) => ({ def: 'turret', x: x as number, y: y as number })),
  crops: [],
  objects: [
    { def: 'heart', x: 3, y: 3, turned: false },
    { def: 'firingStep', x: 4, y: 1, turned: false },
    { def: 'firingStep', x: 7, y: 4, turned: false },
    { def: 'firingStep', x: 5, y: 7, turned: false },
    { def: 'firingStep', x: 1, y: 4, turned: false },
    { def: 'gearRack', x: 1, y: 7, turned: false },
    { def: 'bed', x: 2, y: 2, turned: true },
    { def: 'bed', x: 4, y: 2, turned: true },
    { def: 'bed', x: 2, y: 3, turned: false },
    { def: 'mill', x: 6, y: 4, turned: false },
    { def: 'fuelTank', x: 7, y: 6, turned: true },
    { def: 'materialRack', x: 6, y: 1, turned: false },
    { def: 'materialRack', x: 7, y: 1, turned: false },
    { def: 'materialRack', x: 7, y: 2, turned: false },
  ],
};

const B = battleConfig.battle;

/**
 * A machine only the tests have: it needs nothing, an otter works it, and it can make several things. On it they look at
 * what all such machines have in common. Its work is in a column of its own, which the first otter has marked first.
 */
export const MILL: DeckObjectDef = {
  ...B.objects.smelter!,
  h: 1,
  front: null, // what all machines share is looked at from any side
  cost: { steel: 40 },
  roomTag: 'mill',
  device: { ...B.objects.smelter!.device!, runs: 'anchored', heavy: true, column: 'research', draw: 15, makes: ['shale', 'ore', 'stone'], perHour: 15, pace: { stone: 2 }, picks: false, takes: null, parts: {}, outVolume: 75 },
};

/** Steel for a turret that only the tests have: a plan on a wall that takes raw goods, for all that plans have in common. */
export const RAW = 40;
export const RAW_GUNS: Pick<BattleConfig, 'structures'> = { structures: { ...B.structures, turret: { ...B.structures.turret!, cost: { steel: RAW } } } };

/** Ground with nothing on it. */
export const BARE: Pick<BattleConfig, 'land'> = { land: { ...B.land, scatter: [] } };

/** The generator is at this tier already, with all that it carries. */
export function raised(t: Bench, tier = t.config.battle.growth.tiers.length): Bench {
  t.b.tier = tier;
  return t;
}

/** A generator that gives this much at every tier. */
export function giving(output: number): GrowthConfig {
  return { ...B.growth, tiers: B.growth.tiers.map((x) => ({ ...x, output })) };
}

/** Turns every machine of a start round whose front would not be free, unless the start says how it stands. */
function faced(start: StartDef, objects: Record<string, DeckObjectDef>, size: number): StartDef {
  const wide = 1000; // tiles of a row in these sums: more than any deck has
  const at = (x: number, y: number): number => (y + 100) * wide + x + 100;
  const onDeck = [{ x: 0, y: 0 }, ...start.modules];
  const taken = new Set([...start.crops.map((c) => at(c.x, c.y)), ...start.objects.flatMap((o) => footprint(objects[o.def]!, at(o.x, o.y), o.turned, wide))]);
  const free = (t: number): boolean => !taken.has(t) && onDeck.some((m) => t % wide > m.x + 100 && t % wide < m.x + 99 + size && Math.floor(t / wide) > m.y + 100 && Math.floor(t / wide) < m.y + 99 + size);
  return {
    ...start,
    objects: start.objects.map((o) => {
      const front = o.flipped === undefined ? frontOf(objects[o.def]!, { tile: at(o.x, o.y), turned: o.turned, flipped: false }, wide) : null;
      return front && !free(front.tile) ? { ...o, flipped: true } : o;
    }),
  };
}

/** The game with another start. */
export function configWith(start: StartDef): GameConfig {
  return { ...battleConfig, battle: { ...B, start } };
}

/** Every skill works at the speed of the tables and shoots as the guns say, so that a test of something else can count on both. */
export const EVEN: Pick<BattleConfig, 'skills'> = { skills: { ...B.skills, speed: B.skills.speed.map(() => 1), shooting: { ...B.skills.shooting, perLevel: 0, faster: 0 } } };

export function bench(seed = 1, over: Partial<BattleConfig> = {}): Bench {
  // Raids come only when a test calls them, and nobody calls for help.
  const plain: BattleConfig = { ...B, start: CORNERS, raids: { ...B.raids, on: false }, rescue: { ...B.rescue, on: false }, ...EVEN, ...over };
  const all: BattleConfig = { ...plain, start: faced(plain.start, { mill: MILL, ...plain.objects }, plain.deck.size) };
  const config: GameConfig = { ...battleConfig, battle: { ...all, objects: { mill: MILL, ...all.objects } } };
  const sim = createGameSim(config);
  const world = sim.createWorld(seed);
  const b = world.state.battle;
  if (!b) throw new Error('no battle state');
  // The miner also works the mill.
  const miner = b.otters.find((o) => o.marks.mining === 'first');
  if (miner) miner.marks.research = miner.marks.mining;
  const stuck = new StuckWatch(config);
  const idle = new IdleWatch();
  const guard = (mark: BattleMark, home: number | null, events: GameEvent[]): void => {
    const g = world.clock.tick % 30 === 0 ? readBattle(sim, world) : null;
    const broken = [...stuck.check(world), ...(g ? idle.check(g) : []), ...checkBattle(world, config, true, stuck.known), ...checkBattleStep(mark, world, config), ...checkFaults(events), ...checkMaking(mark, events, world, config), ...checkHeat(mark, events, world, config), ...checkStrikes(events, config), ...checkPower(events, world, config), ...checkHome(mark, readBattle(sim, world) as Board), ...checkShares(home, readBattle(sim, world))];
    if (broken.length > 0) throw new Error(`tick ${world.clock.tick}: ${broken.join('; ')}`);
  };
  const step = (...commands: GameCommand[]): GameEvent[] => {
    const mark = markBattle(b, world, config);
    const home = homeInRaid(readBattle(sim, world));
    const r = sim.step(world, commands);
    if (r.rejected.length > 0) throw new Error(`rejected: ${r.rejected.map((x) => `${x.command.type} ${x.reason}`).join(', ')}`);
    guard(mark, home, r.events);
    return r.events;
  };
  const until = (done: () => boolean, limit: number): GameEvent[] => {
    const out: GameEvent[] = [];
    for (let i = 0; i < limit; i++) {
      out.push(...step());
      if (done()) return out;
    }
    throw new Error(`not reached within ${limit} ticks`);
  };
  return {
    sim,
    config,
    world,
    b,
    at: (x, y) => (b.deck.y + y) * world.state.map.width + b.deck.x + x,
    step,
    run: (ticks) => {
      const out: GameEvent[] = [];
      for (let i = 0; i < ticks && !world.over; i++) out.push(...step());
      return out;
    },
    until,
    reason: (command) => {
      const mark = markBattle(b, world, config);
      const home = homeInRaid(readBattle(sim, world));
      const r = sim.step(world, [command]);
      guard(mark, home, r.events);
      return r.rejected[0]?.reason ?? null;
    },
    seconds: (s) => Math.round(s * config.tickRate),
  };
}

/** The start without its racks and devices, for tests that build all over the floor. */
export const NO_RACKS: Partial<BattleConfig> = {
  start: {
    ...CORNERS,
    objects: CORNERS.objects.filter(({ def }) => {
      const o = B.objects[def];
      return def !== 'mill' && !o?.device && !o?.rackVolume && !o?.tankVolume;
    }),
    goods: {},
  },
};

/** Puts a raid on the table with exactly the given monsters (deck coordinates), all awake. */
export function stageRaid(t: Bench, spots: [number, number][], hp?: number, def = t.config.battle.raids.monster): Monster[] {
  t.step({ type: 'debug.raid', count: 1 });
  t.b.monsters.length = 0;
  for (const [x, y] of spots) {
    const m = makeMonster(t.config, t.b.nextId++, def, t.b.deck.x + x, t.b.deck.y + y);
    if (hp !== undefined) m.hp = hp;
    t.b.monsters.push(m);
    // No rock where it is put.
    clearGround(t, m.y * t.world.state.map.width + m.x);
  }
  t.b.records.at(-1)!.count = spots.length;
  t.sim.dropDerived(t.world);
  return t.b.monsters.slice();
}

/** Flat ground on this map tile, whatever stood there. */
export function clearGround(t: Bench, tile: TileIndex): void {
  const { width, height } = t.world.state.map;
  if (standingAt(t.config.battle, t.world.meta.seed, t.b, tile, width) && tile < width * height) t.b.land.left[groundKey(t.b, tile, width)] = 0;
}

/** The machine is on the road already, east and without an end. */
export function rolling(t: Bench): void {
  const { travel } = t.b;
  Object.assign(travel, { phase: 'moving', left: 0, leaving: false, way: { x: travel.x, y: travel.y, dx: 1, dy: 0, made: 0, on: true } });
}

/** Puts goods straight into a place of the state (a deck tile, or beside what is built there, or an object), and into the books. */
export function give(t: Bench, where: { tile: number } | { object: number }, item: string, amount: number): void {
  if ('tile' in where) {
    const g = readBattle(t.sim, t.world)!;
    lay(g, where.tile, item, amount, 1);
    if (g.b.crops[String(where.tile)] || objectAt(g, where.tile)) aside(t, [where.tile]);
  }
  else change(t.b.objects.find((o) => o.id === where.object)!.holds, item, amount);
  change(t.b.made, item, amount);
}

/** Stone and steel for whatever a test builds. */
export function supplies(t: Bench): void {
  t.step({ type: 'debug.goods', item: 'stone', amount: 75 }, { type: 'debug.goods', item: 'steel', amount: 75 });
}

/** Pieces of an item on the machine. */
export function have(t: Bench, item: string): number {
  return total(t.b, item);
}

/** Goods that lie where a test puts something are out of the way: a tile holds goods or a building, never both. */
function aside(t: Bench, tiles: readonly TileIndex[]): void {
  t.sim.dropDerived(t.world);
  const g = readBattle(t.sim, t.world) as Battle;
  for (const tile of tiles) {
    if (!t.b.stock[String(tile)] || rackAt(g, tile)) continue;
    const pile = lift(g, tile);
    putDown(g, tile, pile.goods, pile.fresh);
  }
}

/** Sets the store of a turret to so many pieces, with the books; `begun` = shots left of one in use. */
export function setAmmo(t: Bench, tile: TileIndex, pieces: number, begun = 0): void {
  const { item } = ammoOf(t.config.battle, t.world.state.map.mount[String(tile)]!.def)!;
  change(t.b.made, item, pieces - amountOf(t.b.magazines[String(tile)]?.holds, item));
  t.b.magazines[String(tile)] = { holds: pieces > 0 ? { [item]: pieces } : {}, begun };
}

/** Puts a finished wall, door or turret on the deck; a turret with a full store. */
export function putBuilding(t: Bench, def: string, x: number, y: number): void {
  const r = placeBuilding(t.world.state.map, t.config, null, t.at(x, y), def);
  if (!r.ok) throw new Error(`no ${def} at ${x}, ${y}: ${r.reason}`);
  const ammo = ammoOf(t.config.battle, def);
  if (ammo) setAmmo(t, t.at(x, y), ammo.holds);
  aside(t, [t.at(x, y)]);
}

/** Puts a finished gun on the deck, on walls of its own where none stand yet; (x, y) = its top-left tile. */
export function putGun(t: Bench, def: string, x: number, y: number): TileIndex {
  const { map } = t.world.state;
  for (const tile of spanOf(map, t.config, def, t.at(x, y))) if (!map.base[String(tile)]) putBuilding(t, t.config.battle.start.outerWall, (tile % map.width) - t.b.deck.x, Math.floor(tile / map.width) - t.b.deck.y);
  putBuilding(t, def, x, y);
  return t.at(x, y);
}

/** Puts a finished object on the deck, turned round when its front would not be free. */
export function putObject(t: Bench, def: string, x: number, y: number, turned = false, round?: boolean): number {
  const id = t.b.nextId++;
  const { width } = t.world.state.map;
  const taken = new Set(t.b.objects.flatMap((o) => footprint(objectDef(t.config.battle, o), o.tile, o.turned, width)));
  const own = footprint(t.config.battle.objects[def]!, t.at(x, y), turned, width);
  const { d, map } = readBattle(t.sim, t.world)!;
  const before = frontOf(t.config.battle.objects[def]!, { tile: t.at(x, y), turned, flipped: false }, width);
  const flipped = round ?? (before !== null && (taken.has(before.tile) || own.includes(before.tile) || map.base[String(before.tile)] !== undefined || t.b.crops[String(before.tile)] !== undefined || d.deck[before.tile] !== 1));
  t.b.objects.push(makeObject(t.config.battle, id, def, t.at(x, y), turned, flipped));
  t.b.objectsRev++;
  aside(t, own);
  // Whoever passes its time just there makes room.
  for (const o of t.b.otters) {
    if (!o.idle || !(own.includes(o.y * width + o.x) || own.includes(o.toY * width + o.toX))) continue;
    const size = t.b.deck.size - 2;
    const free = Array.from({ length: size * size }, (_, i) => t.at(1 + (i % size), 1 + Math.floor(i / size))).find((f) => !taken.has(f) && !own.includes(f) && !t.world.state.map.base[String(f)] && t.b.otters.every((q) => q.y * width + q.x !== f))!;
    Object.assign(o, { idle: null, post: -1, x: free % width, y: Math.floor(free / width), toX: free % width, toY: Math.floor(free / width), cost: 0, progress: 0, lookAt: 0 });
  }
  return id;
}

/** The first object of a kind. */
/** A finished rack for a crop, or null = away with it. */
export function setCrop(t: Bench, tile: number, def: string | null): void {
  if (def) t.b.crops[String(tile)] = newCrop(def);
  else delete t.b.crops[String(tile)];
  t.b.objectsRev++;
  aside(t, [tile]);
}

export function objectOf(t: Bench, def: string): DeckObject {
  return t.b.objects.find((o) => o.def === def)!;
}

/** An otter without anything to do, as the state has it. */
export function free(t: Bench, o: Otter): void {
  for (const j of t.b.jobs) if (j.otter === o.id) j.otter = -1;
  Object.assign(o, { job: -1, device: -1, dig: null, plot: -1, since: -1, haul: null, meal: null, care: null, idle: null, bed: -1, asleep: false, order: -1, post: -1, swapping: 0, toX: o.x, toY: o.y, cost: 0, progress: 0, lookAt: 0 });
}

/** Lays an otter down where it stands. */
export function fell(t: Bench, o: Otter): void {
  free(t, o);
  Object.assign(o, { hp: 0, down: true, armed: false });
}

/** The same gauge for the whole crew. */
export function setAll(t: Bench, values: Partial<Otter>): void {
  for (const o of t.b.otters) Object.assign(o, values);
}

/** Fuel in the generator. */
export function store(t: Bench): number {
  return amountOf(t.b.objects.find((o) => t.config.battle.objects[o.def]!.fuelStore)!.holds, t.config.battle.fuel.item);
}

/** All that was used up, but for what the generator burnt: it burns all the time. */
export function spent(t: Bench): Record<string, number> {
  const { [B.fuel.item]: _burnt, ...rest } = t.b.used;
  return rest;
}

/** Pieces of raw fuel that burn in an hour of driving with one module at the first tier: the engine's and the generator's. */
export const DRIVING = B.fuel.perHour + B.growth.tiers[0]!.burns;

/** Sets the calendar so that it is this hour now (0 = midnight before day 1). */
export function setHour(t: Bench, hour: number): void {
  const perHour = t.config.battle.time.hourSeconds * t.config.tickRate;
  t.b.startTick = Math.round(hour * perHour) - t.world.clock.tick;
}

/** Full stores for all turrets that stand on the map now, for a test that has put them there or felled them itself. */
export function arm(t: Bench): void {
  fillStores(t.config.battle, t.world.state.map.mount, t.b);
}

/** Takes every turret and otter out of the fight, so monsters can work undisturbed. */
export function disarm(t: Bench): void {
  for (const key of Object.keys(t.world.state.map.mount)) {
    if (t.b.magazines[key]) setAmmo(t, Number(key), 0);
    delete t.b.magazines[key];
    delete t.world.state.map.mount[key];
  }
  t.world.state.map.rev++;
}

export function eventsOf<T extends GameEvent['type']>(events: GameEvent[], type: T): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
}

/** The raid that is on comes from this direction instead, as if its side had been the next in turn. */
export function fromSide(t: Bench, dirX: number, dirY: number): void {
  Object.assign(t.b.raid!, { dirX, dirY });
  const side = sideOf({ dirX, dirY });
  t.b.sides = t.b.sides.filter((s) => s !== side);
}
