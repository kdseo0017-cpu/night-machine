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
 *   standardTurrets and standardWalls lean to one side: basic turrets alone, or fewer of them behind better walls.
 * - exploiter: no delays, and whatever is cheapest: one kind of turret alone, no more of them than it thinks it needs, the lever as late as
 *   it goes without loss.
 * They see what a player sees. The settings are looked at again at milestones, against `npm run compare`, and not in between.
 *
 * This file takes no value from ./battlebots.ts while it is loaded: that one calls `peoplePlans` while it is.
 */
import type { World } from '../../src/core';
import type { GameConfig } from '../../src/config';
import { calendarTick, hourTicks, skyAt } from '../../src/sim/battle/calendar';
import type { BattleState } from '../../src/sim/battle/types';
import type { GameCommand } from '../../src/sim/types';
import { awaitsFuel, isBound } from '../../src/sim/battle/travel';
import { nearest } from '../bench/near';
import { draw, ringOf } from './defence';
import type { Buy, Plan } from './battlebots';

export type Person = 'novice' | 'standard' | 'standardTurrets' | 'standardWalls' | 'exploiter';

export interface Policy {
  /** Hours between two looks at the base; 0 = always there. */
  looks: number;
  /** -1 = the lever goes down at the alarm. Otherwise the tiles from the machine at which the nearest monster makes it pull. */
  lever: number;
  /** With `lever`: pulls at once unless turrets stand, walls are whole and everybody is inside and on its feet. */
  ready: boolean;
  /** Steps of the wall it draws over the hull, in this order: 1 = bound stone, 2 = concrete. */
  walls: readonly number[];
  /** Share of its health below which an otter is sent away from the walls; 0 = never. */
  retreat: number;
}

export const PEOPLE: Record<Person, Policy> = {
  novice: { looks: 2, lever: -1, ready: false, walls: [], retreat: 0 },
  standard: { looks: 0, lever: 40, ready: true, walls: [], retreat: 0.4 },
  standardTurrets: { looks: 0, lever: 40, ready: true, walls: [], retreat: 0.4 },
  standardWalls: { looks: 0, lever: 40, ready: true, walls: [1, 2], retreat: 0.4 },
  exploiter: { looks: 0, lever: 25, ready: false, walls: [], retreat: 0.4 },
};
/** Beside the generator, where it sends an otter that is hurt (deck coordinates). */
const AWAY = [[2, 4], [6, 4], [2, 6]] as const;

/** Hours for which somebody who looks at the base stays with it. */
const STAYS = 0.5;
/** Hours before the dark from which on nobody looks away. */
const EVENING = 3;
/** Seconds to see the alarm and find the lever. */
const REACT = 2;

export function peoplePlans(sensible: readonly Buy[]): Record<Person, Plan> {
  const calm = sensible.filter((x) => x !== 'turret' && x !== 'mortar' && x !== 'module');
  const standard: Plan = { buys: ['researchBench', 'refinery', 'materialRack', 'fuelTank', 'mortar', 'pebbleBoard', 'materialRack', 'smelter'], then: ['flame', 'mortar', 'turret'], load: 2.6, shale: 500, roams: true, wraps: true, posts: true, guns: 7, seats: 'spread', finds: ['mortar', 'refinery'] };
  return {
    novice: { buys: [...calm, 'turret'], then: ['turret'], load: 1.6, shale: 500, roams: true, late: true, seats: 'bunched', table: false },
    standard,
    standardTurrets: { ...standard, then: ['turret'], load: 3 },
    standardWalls: { ...standard, guns: 4, then: ['turret'], load: 1.4, finds: ['concrete', 'mortar', 'refinery'] },
    exploiter: { ...standard, buys: ['researchBench', 'refinery', 'materialRack', 'fuelTank', 'materialRack', 'smelter'], guns: 3, then: ['turret'], load: 1.6, finds: ['refinery'] },
  };
}

/**
 * The hull tile for the next turret. `spread` = the one farthest from all turrets there are or are planned; `bunched` = the
 * nearest to one of them.
 */
export function seat(world: World, b: BattleState, how: 'spread' | 'bunched', weapons: GameConfig['battle']['weapons']): number | null {
  const { width, base, mount } = world.state.map;
  const taken = [...Object.keys(mount).map(Number), ...b.jobs.filter((j) => weapons[j.def]).map((j) => j.tile)];
  const away = (tile: number): number => Math.min(...taken.map((t) => Math.hypot((t % width) - (tile % width), Math.floor(t / width) - Math.floor(tile / width))));
  const free = ringOf(b, width).filter((tile) => {
    const stands = base[String(tile)];
    // A thing that stands on the hull itself, such as a rig, leaves no room for one.
    return stands && !stands.wrecked && !stands.door && !taken.includes(tile) && !b.jobs.some((j) => j.tile === tile) && !b.objects.some((o) => o.tile === tile);
  });
  // `ringOf` begins with the corners, and the sort is stable.
  return free.sort((p, q) => (how === 'spread' ? away(q) - away(p) : away(p) - away(q)))[0] ?? null;
}

/** Is everything where it should be when the monsters come? */
function isReady(world: World, b: BattleState): boolean {
  const { map } = world.state;
  const parts = [b.deck, ...b.joined.filter((m) => m.closed)];
  return (
    !Object.values(map.mount).some((m) => m.wrecked) &&
    !Object.values(map.base).some((x) => x.wrecked) &&
    b.otters.every((o) => !o.down && parts.some((m) => o.x >= m.x && o.y >= m.y && o.x < m.x + b.deck.size && o.y < m.y + b.deck.size))
  );
}

/** Pulls the lever, and has the machine stand for the fight: the bots do not fight on the move yet. */
export function pullStanding({ travel }: BattleState): GameCommand[] {
  const pull: GameCommand = { type: 'lever.set', down: true };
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
        const [x, y] = AWAY[at % AWAY.length] as readonly [number, number];
        return [{ type: 'otter.move', otter: hurt.id, tile: (b.deck.y + y) * world.state.map.width + b.deck.x + x }];
      }
      if (!seen) return [];
      return policy.lever < 0 || (policy.ready && !isReady(world, b)) || nearest(world, config).near <= policy.lever ? pullStanding(b) : [];
    }
    sent.clear();
    const now = calendarTick(b, world.clock);
    const { dark, toDark } = skyAt(config, now);
    const pressing = b.leverDown || dark || toDark <= EVENING * hour || b.travel.phase !== 'anchored';
    if (policy.looks > 0 && !pressing && now % (policy.looks * hour) >= STAYS * hour) return [];
    const own = inner(world);
    const more = policy.walls.length > 0 && world.clock.tick % 30 === 15 ? draw(world, config, policy.walls, asked) : null;
    return more ? [...own, more] : own;
  };
}
