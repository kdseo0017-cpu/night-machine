/**
 * Three people instead of thirty bots: one way to play with numbers in it (`Policy`), and three settings of them. They dig,
 * drive and cook with the code of the sensible bot (./battlebots.ts); what is here is how they defend their base, when they
 * look at it, and when they pull the lever.
 * - novice: pulls the lever at the alarm and loses the work until the raid is over; looks at the base every two hours only,
 *   so that a machine that has stopped stands until then; turrets come after everything else, one beside the other; leaves
 *   the table of work as it comes.
 * - standard: set by hand to what the director did in a recorded game (docs/BENCH.md), which makes it the upper middle and
 *   not the average player. Walls around both modules, firing steps all along them, eight turrets by day 3 spread
 *   around the hull, then a mortar and flames; an otter that is badly hurt goes inside. When the defence is ready at the alarm it lets the otters work on until the monsters are near.
 *   standardLate is the same with the lever up until some seconds after the first hit, as the director does it.
 *   standardTurrets and standardWalls lean to one side: basic turrets alone, or fewer of them behind better walls.
 * - exploiter: no delays, and whatever is cheapest: three basic turrets, then flames alone, a tank behind a door, the lever as
 *   late as it goes without loss.
 * They see what a player sees. The settings are looked at again at milestones, against `npm run compare`, and not in between.
 *
 * This file takes no value from ./battlebots.ts while it is loaded: that one calls `peoplePlans` while it is.
 */
import type { World } from '../../src/core';
import type { DeckObjectDef, GameConfig } from '../../src/config';
import { calendarTick, hourTicks, skyAt } from '../../src/sim/battle/calendar';
import { total } from '../../src/sim/battle/goods';
import { footprint } from '../../src/sim/battle/derive';
import type { BattleState } from '../../src/sim/battle/types';
import type { GameCommand } from '../../src/sim/types';
import { awaitsFuel, isBound } from '../../src/sim/battle/travel';
import { nearest } from '../bench/near';
import { draw, ringOf } from './defence';
import { drawOf, type Buy, type Plan } from './battlebots';

export type Person = 'novice' | 'standard' | 'standardLate' | 'directorNow' | 'directorGun' | 'directorTwo' | 'standardTurrets' | 'standardWalls' | 'exploiter';

export interface Policy {
  /** Hours between two looks at the base; 0 = always there. */
  looks: number;
  /** -1 = the lever goes down at the alarm. Otherwise the tiles from the machine at which the nearest monster makes it pull. */
  lever: number;
  /** Instead of `lever`: seconds after the first hit on a monster at which it pulls, with the lever up until then. */
  afterHit?: number;
  /** With `lever`: pulls at once unless turrets and walls stand and nobody is down. */
  ready: boolean;
  /** Steps of the wall it draws over the hull, in this order: 1 = bound stone, 2 = concrete. */
  walls: readonly number[];
  /** It raises the walls only once it has all the turrets it means to have (`Plan.load`): what becomes of steel that is left. */
  wallsLast: boolean;
  /** Share of its health below which an otter is sent away from the walls; 0 = never. */
  retreat: number;
}

export const PEOPLE: Record<Person, Policy> = {
  novice: { looks: 2, lever: -1, ready: false, walls: [], wallsLast: false, retreat: 0 },
  standard: { looks: 0, lever: 40, ready: true, walls: [1], wallsLast: true, retreat: 0.4 },
  // The director's own habit: turrets fire for a while before the lever goes down.
  standardLate: { looks: 0, lever: 0, afterHit: 8, ready: false, walls: [1], wallsLast: true, retreat: 0.4 },
  directorNow: { looks: 0, lever: 40, ready: true, walls: [1], wallsLast: false, retreat: 0.4 },
  directorGun: { looks: 0, lever: 40, ready: true, walls: [1], wallsLast: false, retreat: 0.4 },
  directorTwo: { looks: 0, lever: 40, ready: true, walls: [1], wallsLast: false, retreat: 0.4 },
  standardTurrets: { looks: 0, lever: 40, ready: true, walls: [1], wallsLast: true, retreat: 0.4 },
  standardWalls: { looks: 0, lever: 40, ready: true, walls: [1, 2], wallsLast: false, retreat: 0.4 },
  // The latest that cost nothing one could measure (docs/BENCH.md, the lever).
  exploiter: { looks: 0, lever: 30, ready: false, walls: [1], wallsLast: true, retreat: 0.4 },
};
/** Tiles around the middle of a module, where it sends an otter that is hurt. */
const AWAY = 3;

/** Stone lying about at which it raises walls although turrets are still to come. */
const STONE = 100;
/** Hours for which somebody who looks at the base stays with it. */
const STAYS = 0.5;
/** Hours before the dark from which on nobody looks away. */
const EVENING = 3;
/** Seconds to see the alarm and find the lever. */
const REACT = 2;

/** Turrets that would draw so many times what the generator gives, all together, are as many as the director had on day 15. A function, because ./battlebots.ts asks while this file is not loaded yet. */
function fullLoad(): number {
  return 2.6;
}

export function peoplePlans(sensible: readonly Buy[]): Record<Person, Plan> {
  const calm = sensible.filter((x) => x !== 'turret' && x !== 'mortar' && x !== 'module');
  const standard: Plan = { buys: ['researchBench', 'pebbleBoard', 'refinery', 'materialRack', 'fuelTank', 'mortar', 'materialRack'], then: ['flame', 'mortar', 'turret'], load: fullLoad(), shale: 500, roams: true, wraps: true, posts: true, guns: 7, seats: 'spread', finds: ['mortar', 'refinery'] };
  const directorNow: Plan = { ...standard, guns: 4, buys: ['researchBench', 'pebbleBoard', 'materialRack', 'fuelTank', 'refinery', 'mortar', 'materialRack'], then: ['mortar', 'flame', 'flame'], load: 2, finds: ['mortar', 'refinery'] };
  return {
    novice: { buys: [...calm, 'turret'], then: ['turret'], shale: 500, roams: true, late: true, seats: 'bunched', table: false },
    standard,
    standardLate: standard,
    // The director's newest record: few basic turrets, walls and research early, a mortar and two flames late, no more after that.
    directorNow,
    // The same with tier 2 and the autocannon as its goal from day 8 on.
    directorGun: { ...directorNow, grows: { room: false, gun: 'autocannon', from: 8 } },
    directorTwo: { ...directorNow, grows: { room: false, gun: 'autocannon', from: 8, second: true } },
    standardTurrets: { ...standard, then: ['turret'], load: undefined },
    standardWalls: { ...standard, guns: 4, then: ['turret'], load: 1.4, finds: ['concrete', 'mortar', 'refinery'] },
    // Flames alone were the best mix for the steel (docs/BENCH.md), and the second tank comes to stand behind a door.
    exploiter: { ...standard, buys: ['pebbleBoard', 'fuelTank', 'researchBench', 'refinery', 'fuelTank', 'materialRack', 'materialRack', 'smelter'], guns: 3, then: ['flame'], finds: ['refinery'] },
  };
}

/** The outline of all modules, closed or not yet, corners first. */
function outline(b: BattleState, width: number): number[] {
  const parts = [b.deck, ...b.joined];
  const { size } = b.deck;
  const within = (x: number, y: number): boolean => parts.some((d) => x >= d.x && y >= d.y && x < d.x + size && y < d.y + size);
  const rim = parts.flatMap((p) => Array.from({ length: size * size }, (_, i) => [p.x + (i % size), p.y + Math.floor(i / size)] as const)).flatMap(([x, y]) => {
    const [across, along] = [!within(x - 1, y) || !within(x + 1, y), !within(x, y - 1) || !within(x, y + 1)];
    return across || along ? [{ tile: y * width + x, corner: across && along }] : [];
  });
  return rim.sort((p, q) => Number(q.corner) - Number(p.corner)).map((t) => t.tile);
}

/**
 * The hull tile for the next turret. `spread` = the one farthest from all turrets there are or are planned; `bunched` = the
 * nearest to one of them. With `whole` the walls that are not up yet count as well, and -1 = it is the turn of one of those:
 * otherwise all turrets of the first days crowd on the half that was there first.
 */
export function seat(world: World, b: BattleState, how: 'spread' | 'bunched', weapons: GameConfig['battle']['weapons'], whole = false): number | null {
  const { width, base, mount } = world.state.map;
  const taken = [...Object.keys(mount).map(Number), ...b.jobs.filter((j) => weapons[j.def]).map((j) => j.tile)];
  const away = (tile: number): number => Math.min(...taken.map((t) => Math.hypot((t % width) - (tile % width), Math.floor(t / width) - Math.floor(tile / width))));
  // A thing on the hull, such as a rig, keeps its tile.
  const things = new Set(b.objects.map((o) => o.tile));
  const free = (whole ? outline(b, width) : ringOf(b, width)).filter((tile) => {
    if (things.has(tile)) return false;
    const stands = base[String(tile)];
    if (whole && !stands) return !taken.includes(tile);
    return stands && !stands.wrecked && !stands.door && !taken.includes(tile) && !b.jobs.some((j) => j.tile === tile);
  });
  // `ringOf` begins with the corners, and the sort is stable.
  const best = free.sort((p, q) => (how === 'spread' ? away(q) - away(p) : away(p) - away(q)))[0] ?? null;
  return best === null || base[String(best)] ? best : -1;
}

/** The tile nearest to the middle that nothing stands on and nobody is at; null = there is none. */
export function away(world: World, { battle }: GameConfig, hurt: { x: number; y: number }): number | null {
  const { width, base } = world.state.map;
  const b = world.state.battle;
  if (!b) return null;
  const covered = new Set(b.objects.flatMap((o) => (battle.objects[o.def]?.blocksMove ? footprint(battle.objects[o.def] as DeckObjectDef, o.tile, o.turned, width) : [])));
  // In its own module: the way to another may be shut.
  const { size } = b.deck;
  const part = [b.deck, ...b.joined].find((m) => hurt.x >= m.x && hurt.y >= m.y && hurt.x < m.x + size && hurt.y < m.y + size) ?? b.deck;
  const mid = { x: part.x + (size - 1) / 2, y: part.y + (size - 1) / 2 };
  const free = Array.from({ length: (2 * AWAY + 1) ** 2 }, (_, i) => ({ x: mid.x - AWAY + (i % (2 * AWAY + 1)), y: mid.y - AWAY + Math.floor(i / (2 * AWAY + 1)) }))
    .map((t) => ({ ...t, tile: t.y * width + t.x, out: Math.max(Math.abs(t.x - mid.x), Math.abs(t.y - mid.y)), far: Math.hypot(t.x - hurt.x, t.y - hurt.y) }))
    .filter((t) => !covered.has(t.tile) && !base[String(t.tile)] && !b.otters.some((o) => Math.round(o.x) === t.x && Math.round(o.y) === t.y));
  return free.sort((p, q) => p.out - q.out || p.far - q.far)[0]?.tile ?? null;
}

/** Does everything on the hull stand, and is everybody on their feet? Who works outside is no reason to hurry: there is time to come in. */
function isReady(world: World, b: BattleState): boolean {
  const { map } = world.state;
  return !Object.values(map.mount).some((x) => x.wrecked) && !ringOf(b, map.width).some((tile) => map.base[String(tile)]?.wrecked !== false) && b.otters.every((o) => !o.down);
}

/** Has any monster of this raid been hit? */
function isHit({ monsters, records }: BattleState, { battle }: GameConfig): boolean {
  return Object.values(records.at(-1)?.kills ?? {}).some((n) => n > 0) || monsters.some((m) => m.hp < (battle.monsters[m.def]?.hp ?? 0));
}

/** Pulls the lever, and has the machine stand for the fight: the bots do not fight on the move yet. */
export function pullStanding({ travel, era }: BattleState): GameCommand[] {
  const pull: GameCommand = { type: 'lever.set', down: true };
  // In the dark a machine that stands is swallowed.
  if (era.dark) return [pull];
  return isBound(travel, true) || awaitsFuel(travel) ? [pull, { type: 'travel.set', moving: false }] : [pull];
}

/** The bot with the habits of a person on top; any other bot comes back as it is. */
export function withPeople(name: string, config: GameConfig, inner: (world: World) => GameCommand[]): (world: World) => GameCommand[] {
  if (!Object.prototype.hasOwnProperty.call(PEOPLE, name)) return inner;
  const policy = PEOPLE[name as Person];
  const asked = new Map<number, number>();
  const hour = hourTicks(config);
  /** Otters it has sent away in this raid. */
  const sent = new Set<number>();
  /** Tick at which it saw the first hit of this raid, or -1. */
  let hit = -1;
  return (world) => {
    const b = world.state.battle;
    if (!b) return [];
    if (b.raid) {
      const seen = world.clock.tick - (b.records.at(-1)?.alarmTick ?? 0) >= REACT * config.tickRate;
      if (b.leverDown) {
        const at = b.otters.findIndex((o) => !o.down && !sent.has(o.id) && o.hp < policy.retreat * config.battle.otter.hp);
        const hurt = b.otters[at];
        if (!hurt) return [];
        sent.add(hurt.id);
        const tile = away(world, config, hurt);
        return tile === null ? [] : [{ type: 'otter.move', otter: hurt.id, tile }];
      }
      if (!seen) return [];
      if (policy.afterHit !== undefined) {
        if (hit < 0 && isHit(b, config)) hit = world.clock.tick;
        return hit >= 0 && world.clock.tick - hit >= policy.afterHit * config.tickRate ? pullStanding(b) : [];
      }
      return policy.lever < 0 || (policy.ready && !isReady(world, b)) || nearest(world, config).near <= policy.lever ? pullStanding(b) : [];
    }
    sent.clear();
    hit = -1;
    const now = calendarTick(b, world.clock);
    const { dark, toDark } = skyAt(config, now);
    const pressing = b.leverDown || dark || toDark <= EVENING * hour || b.travel.phase !== 'anchored';
    if (policy.looks > 0 && !pressing && now % (policy.looks * hour) >= STAYS * hour) return [];
    const own = inner(world);
    const more = policy.walls.length > 0 && (!policy.wallsLast || total(b, 'stone') >= STONE || drawOf(world, config) >= (fullLoad() * (config.battle.growth.tiers[b.tier - 1]?.output ?? 0))) && world.clock.tick % 30 === 15 ? draw(world, config, policy.walls, asked) : null;
    return more ? [...own, more] : own;
  };
}
