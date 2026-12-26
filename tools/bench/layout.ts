/**
 * A base as a raid meets it, and nothing else: hull, inner walls, turrets, furniture, firing steps, the generator and the otters. A
 * layout comes from a short setup (`layoutFrom`) or out of a world of the whole game (`layoutOf`), and `stage` puts it into
 * a fresh world. Only the state at the start is made here; every rule and number is the game's own.
 */
import { battleConfig, type GameConfig } from '../../src/config';
import type { Sim, World } from '../../src/core/types';
import { createGameSim } from '../../src/sim';
import { footprint, isOuterTile } from '../../src/sim/battle/derive';
import { materials } from '../../src/sim/battle/goods';
import { makeObject } from '../../src/sim/battle/jobs';
import { sideOf } from '../../src/sim/battle/raid';
import { stepOf } from '../../src/sim/battle/raise';
import { fillStores } from '../../src/sim/battle/rounds';
import type { BattleState } from '../../src/sim/battle/types';
import { placeBuilding, wreckTile } from '../../src/sim/map/edit';
import type { MapState } from '../../src/sim/map/types';

/** The order in which the game counts them (src/sim/battle/raid.ts, `sideOf`). */
export const SIDES = ['east', 'south', 'west', 'north'] as const;
export type Side = (typeof SIDES)[number];
export type Spot = readonly [x: number, y: number];
export type Counts = Record<string, number>;

/** What a person writes down. Everything may be left out: a preset or `PLAIN` fills it in. */
export interface Setup {
  /** Closed modules, 1 to 4, or where the others lie, counted from the first: the first, one west of it, one south, and the fourth between those two. */
  modules: number | readonly Spot[];
  /** Tier of the generator. */
  tier: number;
  /** Step of the outer walls, 1 to 3, for all or by side. */
  walls: number | Partial<Record<Side, number>>;
  /** Walls raised one by one, a step above what `walls` says: this share of the hull, in one stretch from the top left corner clockwise, or these tiles. */
  raised: number | readonly Spot[];
  /** The same for every second, third... tile of the hull; 0 = none. */
  raisedEvery: number;
  /** Doors in the outer walls, counted from the top left tile of the first module; a number = that many, one a side. */
  doors: number | readonly Spot[];
  /** Does the wall between two modules stand, with a door in its middle, as in the game? */
  inner: boolean;
  /**
   * Turrets by kind: how many (put by `place`), or on which wall tiles. A kind that takes a block of walls stands right
   * behind the hull, by its top-left tile, and brings the walls of its block with it.
   */
  turrets: Record<string, number | readonly Spot[]>;
  /** 'even' = at equal distances around the hull, kinds mixed evenly; 'corners' = corners first, then the middles, then between. */
  place: 'even' | 'corners';
  /**
   * What stands inside: machines are in the way of monsters that got in, and without them a base falls much more often
   * (docs/BENCH.md). 'typical' = what the bots have in their first two modules, as far as there is room for it.
   */
  furniture: 'typical' | 'none' | Layout['objects'];
  /** 'blocked' = a tank stands right behind each outer door, so that nobody gets in where it broke. It decides whole raids (docs/BENCH.md). */
  doorways: 'free' | 'blocked';
  /** Firing steps: on the four corners of the hull, or where. */
  steps: 'corners' | readonly Spot[];
  /**
   * `arms`: 'steps' = in combat gear on a firing step from the start; 'rack' = in work clothes beside the generator, with a
   * combat rack; 'none' = no gear to be had: they hide. `retreat`: the share of its health below which an otter is sent
   * inside, once in a raid; 0 = never. `posts`: 'lever' = where the lever sends them; 'oneInside' = the one furthest from
   * the raid is kept in the middle; 'oneAway' = that one goes to the step furthest from the raid; 'inside' = all in the middle.
   */
  otters: { count: number; arms: 'steps' | 'rack' | 'none'; shooting: number; mood: number; retreat: number; posts: 'lever' | 'oneInside' | 'oneAway' | 'inside' };
  monsters: Counts;
  /** Where the raid comes from; 'all' = each seed another side, in turn. A raid of the game always comes from one side. */
  side: Side | 'all';
  /** Seconds from the alarm to the lever. */
  lever: number;
}

export const PLAIN: Setup = {
  modules: 1,
  tier: 1,
  walls: 1,
  raised: 0,
  raisedEvery: 0,
  doors: 1,
  inner: true,
  furniture: 'typical',
  doorways: 'free',
  turrets: { turret: 4 },
  place: 'even',
  steps: 'corners',
  otters: { count: 3, arms: 'steps', shooting: 1, mood: 50, retreat: 0, posts: 'lever' },
  monsters: { shard: 20 },
  side: 'all',
  lever: 2,
};

interface Standing {
  x: number;
  y: number;
  def: string;
  wrecked: boolean;
}

export interface Layout {
  /** Counted from the first module, which is not in the list. */
  joined: { x: number; y: number; closed: boolean }[];
  tier: number;
  base: (Standing & { damage: number; locked: boolean })[];
  mount: Standing[];
  /** Deck objects other than the generator. */
  objects: { def: string; x: number; y: number; turned: boolean; flipped?: boolean }[];
  otters: { x: number; y: number; geared: boolean; shooting: number; mood: number; hp: number; hunger: number; malnutrition: number; exhaustion: number; down: boolean }[];
}

let { battle } = battleConfig;
const { size, margin } = battle.deck;
const HALF = Math.floor(size / 2);
/** Counted over the bases of bot games at their alarms (`npm run arena -- trust`): what at least half of them have, less the steps. */
type Thing = readonly [def: string, x: number, y: number, turned?: boolean, flipped?: boolean];
const things = (list: readonly Thing[]): Layout['objects'] => list.map(([def, x, y, turned = false, flipped = false]) => ({ def, x, y, turned, flipped }));
const TYPICAL = things([
    ['gearRack', 2, 1], ['stove', 1, 2], ['fuelTank', 3, 2], ['smelter', 2, 7, true, true], ['workbench', 5, 7, false, true], ['bed', 7, 2], ['bed', 6, 2], ['bed', 7, 4], ['materialRack', 6, 1], ['materialRack', 6, 4],
    ['materialRack', 6, 5], ['materialRack', 7, 6], ['freezerRack', 3, 6], ['materialRack', -3, 1], ['materialRack', -3, 4], ['materialRack', -3, 5], ['materialRack', -2, 6], ['materialRack', -6, 6], ['refinery', -8, 2],
]);
/**
 * The same for bases of three and four modules, which have the second generator: what at least half of the 26 bases of the
 * bot `grower` had from day 15 on. Its third and fourth module hold hardly anything. One bed is moved: machines have a front since.
 */
const TYPICAL_LATE = things([
  ['gearRack', 2, 1], ['stove', 1, 2], ['fuelTank', 3, 2], ['smelter', 2, 7, true], ['workbench', 6, 2, true, true], ['researchBench', 6, 6, true], ['bed', -7, 1], ['bed', 4, 6], ['bed', 1, 4, true],
  ['materialRack', 6, 1], ['materialRack', 7, 4], ['materialRack', 5, 2], ['materialRack', 6, 4], ['materialRack', 7, 6], ['freezerRack', 3, 6],
  ['fuelTank', -6, 2], ['refinery', -8, 2], ['pebbleBoard', -4, 2], ['smelter', -7, 7, true, true], ['materialRack', -3, 1], ['materialRack', -3, 4], ['materialRack', -3, 5], ['materialRack', -2, 6],
  ['materialRack', -2, 7], ['materialRack', -6, 6], ['materialRack', 6, 10],
]);
const typicalFor = (layout: Pick<Layout, 'joined'>): Layout['objects'] => (layout.joined.length >= 2 ? TYPICAL_LATE : TYPICAL);

/** The config that is played: the game's own, unless `changeRules` has changed a number of it. */
export const rulesNow = (): GameConfig => ({ ...battleConfig, battle });

/** Changes numbers of the battle config for this run, by their path; the start is made anew for every raid and is not among them. */
export function changeRules(changes: Readonly<Record<string, number>>): void {
  if (Object.keys(changes).length === 0) return;
  const changed = structuredClone(battle);
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split('.');
    const last = keys.pop() ?? '';
    let at: unknown = changed;
    for (const key of keys) at = (at as Record<string, unknown> | undefined)?.[key];
    if (typeof (at as Record<string, unknown> | undefined)?.[last] !== 'number' || !Number.isFinite(value) || path.startsWith('start.')) throw new Error(`no number to change at '${path}'`);
    (at as Record<string, unknown>)[last] = value;
  }
  battle = changed;
  sims.clear();
}

/** Modules in the order in which a base of the arena has them. */
const MODULES: readonly Spot[] = [[0, 0], [-size, 0], [0, size], [-size, size]];
const TURNS: readonly Spot[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const within = (mods: readonly Spot[], x: number, y: number): boolean => mods.some(([mx, my]) => x >= mx && y >= my && x < mx + size && y < my + size);

/** The hull tiles in one round, clockwise from the corner at the top left, each with its outer side. */
export function ringOf(mods: readonly Spot[]): { x: number; y: number; side: Side; corner: boolean }[] {
  const tiles = new Map<string, { x: number; y: number; side: Side; corner: boolean }>();
  // Along the outline with the hull on the right hand; a tile at an inner corner is not on the hull.
  let [x, y] = [...mods].sort((p, q) => p[1] - q[1] || p[0] - q[0])[0] as Spot;
  const from = `${x},${y},0`;
  let way = 0;
  do {
    const [dx, dy] = TURNS[way] as Spot;
    const [ox, oy] = [dy, -dx];
    const side = SIDES[ox > 0 ? 0 : oy > 0 ? 1 : ox < 0 ? 2 : 3] as Side;
    const known = tiles.get(`${x},${y}`);
    if (known) known.corner ||= known.side !== side;
    else tiles.set(`${x},${y}`, { x, y, side, corner: false });
    if (within(mods, x + dx + ox, y + dy + oy)) {
      // The outline turns away from the hull here.
      [x, y] = [x + dx + ox, y + dy + oy];
      way = (way + 3) % 4;
    } else if (within(mods, x + dx, y + dy)) [x, y] = [x + dx, y + dy];
    else way = (way + 1) % 4;
  } while (`${x},${y},${way}` !== from);
  return [...tiles.values()];
}

const stepAt = (walls: Setup['walls'], side: Side): number => (typeof walls === 'number' ? walls : (walls[side] ?? 1));

/** The kinds in one row, so that each is spread through it as evenly as its number allows. */
function mixed(kinds: Counts): string[] {
  const all = Object.values(kinds).reduce((n, k) => n + k, 0);
  const given: Counts = {};
  return Array.from({ length: all }, (_, i) => {
    const behind = (def: string): number => ((kinds[def] ?? 0) * (i + 1)) / all - (given[def] ?? 0);
    const def = Object.keys(kinds).filter((k) => (given[k] ?? 0) < (kinds[k] ?? 0)).sort((p, q) => behind(q) - behind(p))[0] as string;
    given[def] = (given[def] ?? 0) + 1;
    return def;
  });
}

/** Wall tiles for so many turrets by the fixed rules; never a door. */
export function spotsFor(mods: readonly Spot[], count: number, place: Setup['place'], taken: (x: number, y: number) => boolean): Spot[] {
  const ring = ringOf(mods);
  const free = (i: number): boolean => {
    const t = ring[i % ring.length];
    return t !== undefined && !taken(t.x, t.y);
  };
  if (ring.filter((_, i) => free(i)).length < count) throw new Error(`no room for ${count} turrets on ${mods.length} module(s)`);
  const used: number[] = [];
  if (place === 'corners') {
    // The one farthest from all that have one, corners before everything else.
    while (used.length < count) {
      const far = (i: number): number => Math.min(ring.length, ...used.map((u) => Math.min(Math.abs(u - i), ring.length - Math.abs(u - i))));
      const best = ring.map((_, i) => i).filter((i) => free(i) && !used.includes(i)).sort((p, q) => Number(ring[q]?.corner) - Number(ring[p]?.corner) || far(q) - far(p) || p - q)[0] as number;
      used.push(best);
    }
  } else {
    for (let k = 0; k < count; k++) {
      let i = Math.round((k * ring.length) / count) % ring.length;
      while (!free(i) || used.includes(i)) i = (i + 1) % ring.length;
      used.push(i);
    }
  }
  return used.map((i) => [ring[i]?.x ?? 0, ring[i]?.y ?? 0]);
}

/** The tiles that a turret of this kind takes from its top-left one. */
function blockOf(def: string, [x, y]: Spot): Spot[] {
  const { w = 1, h = 1 } = battleConfig.buildings[def] ?? {};
  return Array.from({ length: w * h }, (_, i): Spot => [x + (i % w), y + Math.floor(i / w)]);
}

/**
 * Places for a kind that takes a block of walls, right behind the hull: in 'corners' those that touch two of its walls come
 * first, then as far from each other as they can; else at equal distances round the hull. `taken` = tiles that must stay free.
 */
export function blocksFor(mods: readonly Spot[], def: string, count: number, place: Setup['place'], taken: (x: number, y: number) => boolean): Spot[] {
  const ring = ringOf(mods);
  const ringAt = new Map(ring.map((t, i) => [`${t.x},${t.y}`, i]));
  const { w = 1, h = 1 } = battleConfig.buildings[def] ?? {};
  const all: { spot: Spot; along: number; walls: number }[] = [];
  for (const [mx, my] of mods) {
    for (let k = 0; k < size * size; k++) {
      const spot: Spot = [mx + (k % size), my + Math.floor(k / size)];
      const block = blockOf(def, spot);
      if (block.some(([x, y]) => !within(mods, x, y) || ringAt.has(`${x},${y}`) || taken(x, y))) continue;
      const touched = [...new Set(block.flatMap(([x, y]) => TURNS.flatMap(([dx, dy]) => ringAt.get(`${x + dx},${y + dy}`) ?? [])))];
      if (touched.length === 0) continue;
      const [cx, cy] = [spot[0] + (w - 1) / 2, spot[1] + (h - 1) / 2];
      const far = (i: number): number => Math.hypot((ring[i]?.x ?? 0) - cx, (ring[i]?.y ?? 0) - cy);
      const along = touched.sort((p, q) => far(p) - far(q) || p - q)[0] as number;
      all.push({ spot, along, walls: new Set(touched.map((i) => ring[i]?.side)).size });
    }
  }
  const used: typeof all = [];
  const apart = (p: number, q: number): number => Math.min(Math.abs(p - q), ring.length - Math.abs(p - q));
  const free = (): typeof all => all.filter((a) => !used.some((u) => blockOf(def, u.spot).some(([x, y]) => blockOf(def, a.spot).some(([p, q]) => p === x && q === y))));
  for (let k = 0; k < count; k++) {
    const far = (a: (typeof all)[number]): number => Math.min(ring.length, ...used.map((u) => apart(u.along, a.along)));
    const want = Math.round((k * ring.length) / count);
    const [best] = place === 'corners' ? free().sort((p, q) => q.walls - p.walls || far(q) - far(p) || p.along - q.along) : free().sort((p, q) => apart(p.along, want) - apart(q.along, want) || p.along - q.along);
    if (!best) throw new Error(`no room for ${count} of ${def} on ${mods.length} module(s)`);
    used.push(best);
  }
  return used.map((u) => u.spot);
}

export function layoutFrom(setup: Setup): Layout {
  const { modules, walls, turrets, otters } = setup;
  if (typeof modules === 'number' && (!Number.isInteger(modules) || modules < 1 || modules > MODULES.length)) throw new Error(`modules: 1 to ${MODULES.length}`);
  if (!battle.growth.tiers[setup.tier - 1]) throw new Error(`tier: 1 to ${battle.growth.tiers.length}`);
  const mods = typeof modules === 'number' ? MODULES.slice(0, modules) : [[0, 0] as Spot, ...modules];
  const ring = ringOf(mods);
  const base: Layout['base'] = [];
  const put = (x: number, y: number, step: number, door: boolean): void => {
    const record = battle.walls.steps[step - 1];
    if (!record) throw new Error(`walls: steps 1 to ${battle.walls.steps.length}`);
    base.push({ x, y, def: door ? record.door : record.wall, wrecked: false, damage: 0, locked: false });
  };
  // On each side the wall tile nearest to the middle of the first module; the first is where a new game has its door.
  const off = (t: { x: number; y: number; side: Side }): number => Math.abs((t.side === 'east' || t.side === 'west' ? t.y : t.x) - HALF);
  const middles = SIDES.map((side) => ring.filter((t) => t.side === side && !t.corner).sort((p, q) => off(p) - off(q))[0]);
  const doors: readonly Spot[] = typeof setup.doors === 'number' ? middles.slice(0, setup.doors).map((t) => [t?.x ?? 0, t?.y ?? 0]) : setup.doors;
  const isDoor = (x: number, y: number): boolean => doors.some((d) => d[0] === x && d[1] === y);
  for (const [x, y] of doors) if (!ring.some((t) => t.x === x && t.y === y)) throw new Error(`doors: ${x},${y} is not on the hull`);
  const { raised, raisedEvery } = setup;
  const higher = (t: { x: number; y: number }, i: number): boolean =>
    (typeof raised === 'number' ? i < raised * ring.length : raised.some(([x, y]) => x === t.x && y === t.y)) || (raisedEvery > 0 && i % raisedEvery === 0);
  ring.forEach((t, i) => put(t.x, t.y, stepAt(walls, t.side) + Number(higher(t, i)), isDoor(t.x, t.y)));
  if (setup.inner) {
    mods.forEach(([mx, my], i) => {
      for (let k = 0; k < size * size; k++) {
        const [x, y] = [mx + (k % size), my + Math.floor(k / size)];
        const to = TURNS.find(([dx, dy]) => !within([[mx, my]], x + dx, y + dy) && within(mods.slice(i + 1), x + dx, y + dy));
        if (to && !ring.some((t) => t.x === x && t.y === y)) put(x, y, 1, (to[0] !== 0 ? y - my : x - mx) === HALF);
      }
    });
  }
  const corners = ring.filter((t) => t.corner).map((t): Spot => {
    // One tile in from the corner of the hull.
    const [ix, iy] = [within(mods, t.x - 1, t.y) ? -1 : 1, within(mods, t.x, t.y - 1) ? -1 : 1];
    return [t.x + ix, t.y + iy];
  });
  const steps = setup.steps === 'corners' ? corners : setup.steps;
  const mount: Standing[] = [];
  const counts: Counts = {};
  /** The blocks of large guns keep off steps and the way to them, the generator, other blocks and whatever lies before a door. */
  const heart = battle.start.objects.filter((o) => battle.objects[o.def]?.fuelStore).flatMap((o) => footprint(battle.objects[o.def]!, (o.y + 100) * 1000 + o.x + 100, o.turned, 1000).map((t): Spot => [(t % 1000) - 100, Math.floor(t / 1000) - 100]));
  const is = (list: readonly Spot[], x: number, y: number): boolean => list.some(([p, q]) => p === x && q === y);
  const taken = (x: number, y: number): boolean =>
    is(steps, x, y) || TURNS.some(([dx, dy]) => is(steps, x + dx, y + dy)) || is(heart, x, y) || base.some((b) => b.x === x && b.y === y) || TURNS.some(([dx, dy]) => is(doors, x + dx, y + dy)) || mount.some((m) => is(blockOf(m.def, [m.x, m.y]), x, y));
  const onBlock = (def: string, spot: Spot): void => {
    for (const [x, y] of blockOf(def, spot)) {
      if (!within(mods, x, y)) throw new Error(`turrets: ${def} at ${spot.join()} is not all on the deck`);
      // As strong as the hull beside it.
      const near = [...ring].sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0];
      if (!base.some((b) => b.x === x && b.y === y)) put(x, y, stepAt(walls, near?.side ?? 'north'), false);
    }
    mount.push({ x: spot[0], y: spot[1], def, wrecked: false });
  };
  for (const [def, where] of Object.entries(turrets)) {
    if (!battle.weapons[def] || !battle.structures[def]) throw new Error(`turrets: no kind '${def}'`);
    if (blockOf(def, [0, 0]).length > 1) for (const spot of typeof where === 'number' ? blocksFor(mods, def, where, setup.place, taken) : where) onBlock(def, spot);
    else if (typeof where === 'number') {
      if (where > 0) counts[def] = where;
    } else for (const [x, y] of where) mount.push({ x, y, def, wrecked: false });
  }
  const kinds = mixed(counts);
  // The order along the hull and not the order of choosing, so that the kinds are spread as well.
  const spots = spotsFor(mods, kinds.length, setup.place, (x, y) => isDoor(x, y) || mount.some((m) => is(blockOf(m.def, [m.x, m.y]), x, y)));
  const round = (s: Spot): number => ring.findIndex((t) => t.x === s[0] && t.y === s[1]);
  [...spots].sort((p, q) => round(p) - round(q)).forEach(([x, y], i) => mount.push({ x, y, def: kinds[i] as string, wrecked: false }));
  const objects: Layout['objects'] = steps.map(([x, y]) => ({ def: 'firingStep', x, y, turned: false }));
  // Where the block of a large gun has taken their usual place, the rack and the otters stand at the next free one.
  const inner = Array.from({ length: (size - 2) ** 2 }, (_, i): Spot => [1 + (i % (size - 2)), 1 + Math.floor(i / (size - 2))]);
  const free = (list: readonly Spot[]): Spot[] => [...list, ...inner].filter(([x, y], i, all) => !is(steps, x, y) && !is(heart, x, y) && !base.some((b) => b.x === x && b.y === y) && all.findIndex(([p, q]) => p === x && q === y) === i);
  if (otters.arms === 'rack') {
    const [x, y] = free([[2, 1]])[0] as Spot;
    objects.push({ def: 'gearRack', x, y, turned: false });
  }
  const joined = mods.slice(1).map(([x, y]) => ({ x, y, closed: true }));
  if (setup.doorways !== 'free' && setup.doorways !== 'blocked') throw new Error("doorways: 'free' or 'blocked'");
  if (setup.doorways === 'blocked') {
    for (const [x, y] of doors) {
      const [ox, oy] = TURNS[SIDES.indexOf(ring.find((t) => t.x === x && t.y === y)?.side ?? 'east')] as Spot;
      const [bx, by] = [x - ox, y - oy];
      const tank = ([[bx, by, false], [bx - 1, by, false], [bx, by, true], [bx, by - 1, true]] as const)
        .map(([tx, ty, turned]) => ({ def: 'fuelTank', x: tx, y: ty, turned }))
        .find((o) => layoutProblem({ base, objects: [...objects, o], joined }) === null);
      if (!tank) throw new Error(`doorways: no room for a tank behind the door at ${x},${y}`);
      objects.push(tank);
    }
  }
  if (setup.furniture !== 'none') objects.push(...(setup.furniture === 'typical' ? fitting(typicalFor({ joined }), { base, objects, joined }) : setup.furniture));
  if (otters.arms === 'steps' && steps.length < otters.count) throw new Error(`otters: ${otters.count} of them and ${steps.length} firing steps`);
  const under = (x: number, y: number): boolean => objects.some((o) => {
    const record = battle.objects[o.def];
    if (!record?.blocksMove) return false;
    const [w, h] = o.turned ? [record.h, record.w] : [record.w, record.h];
    return x >= o.x && x < o.x + w && y >= o.y && y < o.y + h;
  });
  const around: readonly Spot[] = [[2, 2], [6, 2], [2, 6], [6, 6], [2, 4], [6, 4], [2, 3], [2, 5], [6, 3], [6, 5]];
  const beside = free(around).filter(([x, y]) => !under(x, y));
  return {
    joined,
    tier: setup.tier,
    base,
    mount,
    objects,
    otters: Array.from({ length: otters.count }, (_, i) => {
      const [x, y] = (otters.arms === 'steps' ? steps[Math.floor((i * steps.length) / otters.count)] : beside[i % beside.length]) as Spot;
      return { x, y, geared: otters.arms === 'steps', shooting: otters.shooting, mood: otters.mood, hp: battle.otter.hp, hunger: 100, malnutrition: 0, exhaustion: 0, down: false };
    }),
  };
}

/** Into how many parts walls and things divide the firing steps: nobody walks from one part to another. */
function stepsApart({ base, objects, joined }: Pick<Layout, 'base' | 'objects' | 'joined'>): number {
  const mods: Spot[] = [[0, 0], ...joined.map((m): Spot => [m.x, m.y])];
  const key = (x: number, y: number): number => (y + 100) * 1000 + x + 100;
  const closed = new Set(base.filter((b) => !battleConfig.buildings[b.def]?.door).map((b) => key(b.x, b.y)));
  for (const o of objects) if (battle.objects[o.def]?.blocksMove) for (const t of footprint(battle.objects[o.def]!, key(o.x, o.y), o.turned, 1000)) closed.add(t);
  const seen = new Set<number>();
  let parts = 0;
  for (const step of objects.filter((o) => battle.objects[o.def]?.firingStep)) {
    if (seen.has(key(step.x, step.y))) continue;
    parts++;
    const open: Spot[] = [[step.x, step.y]];
    for (const [x, y] of open) {
      if (seen.has(key(x, y)) || closed.has(key(x, y)) || !within(mods, x, y)) continue;
      seen.add(key(x, y));
      for (const [dx, dy] of TURNS) open.push([x + dx, y + dy]);
    }
  }
  return parts;
}

/** Those of a list of things that find room on the deck between what stands there already, and leave the way to every firing step open. */
function fitting(things: Layout['objects'], layout: Pick<Layout, 'base' | 'objects' | 'joined'>): Layout['objects'] {
  const out: Layout['objects'] = [];
  for (const o of things) {
    const next = { ...layout, objects: [...layout.objects, ...out, o] };
    if (layoutProblem(next) === null && stepsApart(next) <= stepsApart({ ...layout, objects: [...layout.objects, ...out] })) out.push(o);
  }
  return out;
}

/** The layout with the typical furniture instead of its own. */
export const furnished = (layout: Layout): Layout => ({ ...layout, objects: [...layout.objects, ...fitting(typicalFor(layout), layout)] });

/** The layout with only that furniture that is in the way. */
export const blocking = (layout: Layout): Layout => ({ ...layout, objects: layout.objects.filter((o) => battle.objects[o.def]?.blocksMove || battle.objects[o.def]?.firingStep || battle.objects[o.def]?.gearRack) });

/** Those things that stand right behind a door and let nobody through it. They belong to a base like its doors. */
function inDoorways(objects: Layout['objects'], base: Layout['base']): Layout['objects'] {
  const doors = base.filter((x) => Object.values(battle.walls.steps).some((s) => s.door === x.def));
  return objects.filter((o) => {
    const record = battle.objects[o.def];
    if (!record?.blocksMove) return false;
    const [w, h] = o.turned ? [record.h, record.w] : [record.w, record.h];
    return doors.some((d) => TURNS.some(([dx, dy]) => d.x + dx >= o.x && d.x + dx < o.x + w && d.y + dy >= o.y && d.y + dy < o.y + h));
  });
}

/** What a raid finds in a world of the whole game. Of the deck objects only firing steps, combat racks and what blocks a door are kept, or all with `furniture`. */
export function layoutOf(world: World, furniture = false): Layout {
  const { map, battle: b } = world.state;
  if (!b) throw new Error('no battle');
  const xy = (key: string | number): { x: number; y: number } => ({ x: (Number(key) % map.width) - b.deck.x, y: Math.floor(Number(key) / map.width) - b.deck.y });
  const base = Object.entries(map.base).map(([key, x]) => ({ ...xy(key), def: x.def, wrecked: x.wrecked, damage: b.damage[key] ?? 0, locked: x.door?.locked ?? false }));
  const all = b.objects.filter((o) => battle.objects[o.def] && !battle.objects[o.def]?.fuelStore && !battle.objects[o.def]?.onHull).map((o) => ({ def: o.def, ...xy(o.tile), turned: o.turned, flipped: o.flipped }));
  const kept = inDoorways(all, base);
  return {
    joined: b.joined.map((m) => ({ x: m.x - b.deck.x, y: m.y - b.deck.y, closed: m.closed })),
    tier: b.tier,
    base,
    mount: Object.entries(map.mount).map(([key, x]) => ({ ...xy(key), def: x.def, wrecked: x.wrecked })),
    objects: all.filter((o) => furniture || kept.includes(o) || battle.objects[o.def]?.firingStep || battle.objects[o.def]?.gearRack),
    otters: b.otters.map((o) => ({ x: o.x - b.deck.x, y: o.y - b.deck.y, geared: o.outfit === 'gear', shooting: o.skills.shooting.level, mood: o.mood, hp: o.hp, hunger: o.hunger, malnutrition: o.malnutrition, exhaustion: o.exhaustion, down: o.down })),
  };
}

/** Everybody on a firing step in combat gear, as far as there are steps: how the arena begins. */
export function onSteps(layout: Layout): Layout {
  const steps = layout.objects.filter((o) => battle.objects[o.def]?.firingStep);
  let next = 0;
  return { ...layout, otters: layout.otters.map((o) => (o.down || !steps[next] ? o : { ...o, x: steps[next]?.x ?? o.x, y: steps[next++]?.y ?? o.y, geared: true })) };
}

/** The side the raid that is on comes from. */
export const raidSide = (world: World): Side => SIDES[sideOf(world.state.battle?.raid ?? { dirX: 1, dirY: 0 })] as Side;

/** An hour in the light, far from the time without raids. */
const HOUR = 4 * 24 + 10;

/** The config of the game with another start. Nothing but the start differs, and no value of it that a rule reads later on. */
function configFor(layout: Layout, monsters: Counts): GameConfig {
  const beginning = battle.start;
  return {
    ...battleConfig,
    battle: {
      ...battle,
      start: {
        ...beginning,
        hour: HOUR,
        modules: layout.joined,
        gaps: [],
        wrecks: [],
        doors: [],
        turrets: [],
        objects: beginning.objects.filter((o) => battle.objects[o.def]?.fuelStore),
        otters: layout.otters.map((o, i) => ({ name: `otter.name.${i}`, x: o.x, y: o.y })),
        crops: [],
        goods: {},
        piles: [],
        // Whatever stands there has been found out.
        research: Object.keys(battle.research),
        // In the order in which the game lists them: whoever comes first starts nearest.
        firstRaid: { from: HOUR + 48, to: HOUR + 48, monsters: Object.fromEntries(Object.entries(monsters).sort(([p], [q]) => Number(p === battle.raids.monster) - Number(q === battle.raids.monster))) },
      },
    },
  };
}

export interface Stage {
  sim: Sim;
  world: World;
}

/** Simulations by their config: making one takes as long as a good part of a raid. */
const sims = new Map<string, Sim>();

/** A fresh world with this base in it and the raid still to be called: the first command is `debug.raid`. */
export function stage(layout: Layout, monsters: Counts, side: Side, seed: number): Stage {
  const config = configFor(layout, monsters);
  const id = JSON.stringify(config.battle.start);
  let sim = sims.get(id);
  if (!sim) {
    if (sims.size > 50) sims.clear();
    sims.set(id, (sim = createGameSim(config)));
  }
  const world = sim.createWorld(seed);
  const { map } = world.state;
  const b = world.state.battle as BattleState;
  const tileOf = (p: { x: number; y: number }): number => (margin + p.y) * map.width + margin + p.x;
  // The hull that the start put up gives way to the one of the layout.
  map.base = {};
  map.mount = {};
  const must = (r: { ok: true } | { ok: false; reason: string }, what: string): void => {
    if (!r.ok) throw new Error(`${what}: ${r.reason}`);
  };
  for (const x of layout.base) {
    must(placeBuilding(map, config, null, tileOf(x), x.def), `${x.def} at ${x.x},${x.y}`);
    const door = map.base[String(tileOf(x))]?.door;
    if (door) door.locked = x.locked;
    if (x.damage > 0) b.damage[String(tileOf(x))] = x.damage;
  }
  for (const x of layout.mount) must(placeBuilding(map, config, null, tileOf(x), x.def), `${x.def} at ${x.x},${x.y}`);
  for (const x of layout.base) if (x.wrecked) must(wreckTile(map, config, null, tileOf(x)), 'wreck');
  for (const x of layout.mount) {
    const mount = map.mount[String(tileOf(x))];
    if (mount) mount.wrecked = x.wrecked || mount.wrecked;
  }
  fillStores(battle, map.mount, b);
  map.rev++;
  sortByTile(map);
  for (const o of layout.objects) b.objects.push(makeObject(battle, b.nextId++, o.def, tileOf(o), o.turned, o.flipped));
  b.objectsRev++;
  b.tier = layout.tier;
  b.sides = [SIDES.indexOf(side), ...[0, 1, 2, 3].filter((s) => s !== SIDES.indexOf(side))];
  b.otters.forEach((o, i) => {
    const from = layout.otters[i];
    if (!from) return;
    o.skills.shooting.level = from.shooting;
    o.mood = from.mood;
    o.hp = from.hp;
    o.hunger = from.hunger;
    o.malnutrition = from.malnutrition;
    o.exhaustion = from.exhaustion;
    o.down = from.down;
    if (!from.geared) return;
    o.outfit = 'gear';
    o.armed = true;
  });
  return { sim, world };
}

/** The game keeps what stands on the map in the order of its tiles. */
function sortByTile(map: MapState): void {
  const sorted = <T>(of: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(of).sort(([p], [q]) => Number(p) - Number(q)));
  map.base = sorted(map.base);
  map.mount = sorted(map.mount);
}

/** Steel in one piece of a building, its finished part and the components in it taken apart; and the shale in its fuel. */
export function worth(def: string): { steel: number; stone: number; shale: number } {
  const out = { steel: 0, stone: 0, shale: 0 };
  const recipes = Object.values(battle.objects).flatMap((o) => Object.entries(o.device?.recipes ?? {}));
  const add = (goods: Counts, times: number): void => {
    for (const [item, n] of Object.entries(goods)) {
      const made = recipes.find(([x]) => x === item)?.[1];
      if (item === 'steel' || item === 'stone' || item === 'shale') out[item] += n * times;
      else if (made) add(made.takes, n * times);
    }
  };
  add(materials(battle, battle.structures[def]?.cost ?? {}), 1);
  return out;
}

/** What the hull and the turrets of a layout took: walls and doors between modules are not counted. */
export function steelOf(layout: Layout): { turrets: number; walls: number } {
  const hull = { deck: { x: 0, y: 0, size }, joined: layout.joined.map((m) => ({ ...m })) };
  const width = 1000;
  const shift = { deck: { ...hull.deck, x: 100, y: 100 }, joined: hull.joined.map((m) => ({ ...m, x: m.x + 100, y: m.y + 100 })) };
  const outer = layout.base.filter((x) => isOuterTile(shift, width, (x.y + 100) * width + x.x + 100));
  const sum = (list: readonly { def: string }[]): number => list.reduce((n, x) => n + worth(x.def).steel, 0);
  return { turrets: sum(layout.mount), walls: sum(outer) };
}

/** How the hull is built, for reports: tiles by step, and the open or broken ones last. */
export function stepsOf(layout: Layout): number[] {
  const out = battle.walls.steps.map(() => 0).concat(0);
  for (const x of layout.base) {
    const k = x.wrecked ? battle.walls.steps.length : stepOf(battle, x.def);
    if (k >= 0) out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** Are two things on one tile, or one off the deck? What a wrong setup says before anything is played. */
export function layoutProblem(layout: Pick<Layout, 'base' | 'objects' | 'joined'>): string | null {
  const width = 1000;
  const mods: Spot[] = [[0, 0], ...layout.joined.map((m): Spot => [m.x, m.y])];
  const seen = new Map<number, string>();
  const things = [...layout.objects.map((o) => ({ ...o })), ...battle.start.objects.filter((o) => battle.objects[o.def]?.fuelStore)];
  for (const x of layout.base) seen.set((x.y + 100) * width + x.x + 100, x.def);
  for (const o of things) {
    const record = battle.objects[o.def];
    if (!record) return `no object '${o.def}'`;
    for (const t of footprint(record, (o.y + 100) * width + o.x + 100, o.turned, width)) {
      const [x, y] = [(t % width) - 100, Math.floor(t / width) - 100];
      if (!within(mods, x, y)) return `${o.def} at ${x},${y} is off the deck`;
      if (seen.has(t)) return `${o.def} at ${x},${y} stands on ${seen.get(t)}`;
      seen.set(t, o.def);
    }
  }
  return null;
}
