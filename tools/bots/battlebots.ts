/**
 * Bots that play the game through the player's commands. A bot is a plain function of the world plus a little memory of
 * its own; it draws no random numbers and never looks at what the screen would not show (the hidden adjustment, the
 * time of the next raid).
 *
 * All of them pull the lever at the alarm, raise it afterwards, have everything repaired, leave a little before the
 * dark if there is fuel, and anchor again in the light. They differ in what they dig and build, and in how they treat
 * their otters. From the bare start they first build a base (`OPENING`), all but the last two:
 * - sensible: it closes the cut, then beds, a workbench, plans for two turrets, a stove, mushrooms, racks, a smelter and
 *   a fuel tank; after that turrets, racks, tanks and a mortar, but no more turrets than the generator can make use of. It has
 *   the nearest veins dug, or rocks when stone runs short, and nothing while there is enough of both. When a place is
 *   empty, or its rig alone would not bring up the shale for the dark in time, it drives to the nearest shale field it has
 *   not been on, whichever way that is; in the dark it takes another direction every time. As
 *   soon as it has the steel it buys another module, and puts a door through the old hull.
 *   With two turrets up it has the refinery researched, then the mortar: its smith does nothing else meanwhile. The
 *   refinery makes shale into better fuel as soon as it stands.
 * - mortarFirst: the same, but the mortar is researched first, and the refinery after it.
 * - noResearch: the same without a research bench, and so without mortar and refinery.
 * - wraps: the same, but it puts walls around both modules instead of closing the cut.
 * - shutOut: it closes the cut with plain walls, no door, and has its racks on the bare deck behind them.
 * - halves: walls around both modules and between them; a bed and the racks are in the half without the generator.
 * - noCook: the same, but its stock targets for both meals stay 0.
 * - noTargets: the same, but it never sets a stock target: what the start gives is all it ever keeps.
 * - noShale: the same, but its rig is off.
 * - overwork: the same, with every otter on overwork all the time.
 * - gourmet: the same, but it has grow lights researched first, then six potato tiles, and cooks luxury meals for everybody
 *   in a kitchen it has walled off.
 * - oneModule: the same, but it never buys a module; everything else on its list follows at once.
 * - stays: the same, but it never drives in the light (for reference).
 * - runs: the same, but at the alarm it drives away from the monsters, and pulls the lever only when they strike.
 * - zigzags, circles: the same, but it turns all the time, and drives on for a while after the first strike.
 * - hops, hopsSeldom: it runs, and then goes to and fro, a few tiles each time, between stretches with the lever down.
 * - turrets: a smelter, and every other piece of steel goes into turrets.
 * - guns: the same, but the workbench and four turrets come right after the walls: turrets as fast as the bench allows.
 * - noTurrets: the sensible one, but it plans no turret: it has the one of the start, and its otters.
 * - grower, growerNoRoom: the sensible one, grown to tier 2, four modules and a rig on each (./grow.ts).
 * - digger: has everything dug that it can, and builds nothing.
 * - idle: gives no order but the lever, repairs and the departure (for reference).
 * All that roam answer a call for help (./rescue.ts).
 * - banded, concrete, wallsOnly, bound, twoGuns, threeGuns: the bots of the defence, described in ./defence.ts.
 * - novice, standard, standardTurrets, standardWalls, exploiter: people with their habits, described in ./people.ts.
 */
import type { World } from '../../src/core';
import type { DeckObjectDef, GameConfig, Goods } from '../../src/config';
import { footprint, frontOf } from '../../src/sim/battle/derive';
import type { BattleState } from '../../src/sim/battle/types';
import { eachStanding, fieldKey, fieldsOnMap, leftInField, tileOfGround } from '../../src/sim/battle/terrain';
import { lengthOf } from '../../src/sim/battle/travel';
import { calendarTick, hourTicks, skyAt } from '../../src/sim/battle/calendar';
import { materials, total } from '../../src/sim/battle/goods';
import { groundBefore, onField, overField } from '../../src/sim/battle/rig';
import { moduleCap } from '../../src/sim/battle/tier';
import type { Board } from '../../src/sim/battle/battle';
import type { GameCommand } from '../../src/sim/types';
import { defencePlans, withDefence, type DefenceBot } from './defence';
import { boardOf, grow, growFinds, growOpening, hasGun, largeGun, makeWay, reserved, type Grows } from './grow';
import { peoplePlans, pullStanding, seat, withPeople, type Person } from './people';
import { isCalled, lacksBed, toRescue } from './rescue';

export type BotName = 'sensible' | 'mortarFirst' | 'noResearch' | 'wraps' | 'shutOut' | 'halves' | 'noCook' | 'noTargets' | 'noShale' | 'overwork' | 'gourmet' | 'oneModule' | 'stays' | 'runs' | 'zigzags' | 'circles' | 'hops' | 'hopsSeldom' | 'turrets' | 'guns' | 'noTurrets' | 'grower' | 'growerNoRoom' | 'cannoneer' | 'digger' | 'idle' | DefenceBot | Person;

export type Buy = 'smelter' | 'materialRack' | 'fuelTank' | 'pebbleBoard' | 'turret' | 'mortar' | 'flame' | 'module' | 'researchBench' | 'refinery' | 'bed';

export interface Plan {
  /** Bought in this order. */
  buys: readonly Buy[];
  /** Goes on buying the last one for good. */
  more?: boolean;
  /** Pieces of shale to have aboard when the dark begins. 0 = its rig stays off. */
  shale: number;
  /** Its stock targets for meals are 0. */
  noMeals?: boolean;
  /** It sets no stock target of any kind. */
  noTargets?: boolean;
  overwork?: boolean;
  /** Potatoes, a kitchen, and luxury meals for all. */
  gourmet?: boolean;
  /** What it has researched, in this order; the mortar and the refinery are bought as soon as they are open. */
  finds?: readonly string[];
  /** Drives on in the light, to fresh ground and shale fields. */
  roams: boolean;
  /**
   * How it uses the engine in a raid: it drives off at the alarm, straight on (0), turning round and round (1) or to and
   * fro (2), for `rides` seconds after the first strike. `hops` = then it goes a few tiles each time the lever has been
   * down for so many seconds.
   */
  fights?: { turn: 0 | 1 | 2; rides: number; hops: number };
  /** Turrets it plans before anything but walls and a workbench; -1 = it never plans one. */
  guns?: number;
  /** Walls around both modules of the start. */
  wraps?: boolean;
  /** Plain walls between them, no door; racks stand behind them. */
  parts?: boolean;
  /** What comes on top in ./grow.ts. */
  grows?: Grows;
  // For ./people.ts
  /** Bought round and round when the list is done, as far as research has opened it. */
  then?: readonly Buy[];
  /** No more turrets once all of them together would draw so many times what the generator gives. */
  load?: number;
  /** Where turrets go; without it by a list of places on the core. */
  seats?: 'spread' | 'bunched';
  /** Firing steps along the walls of the second module, after the first turrets. */
  posts?: boolean;
  /** The turrets of its opening come last. */
  late?: boolean;
  /** false = it leaves the table of work as it comes. */
  table?: false;
}

const SENSIBLE: readonly Buy[] = ['turret', 'turret', 'researchBench', 'refinery', 'materialRack', 'fuelTank', 'module', 'turret', 'turret', 'materialRack', 'pebbleBoard', 'mortar', 'materialRack', 'turret', 'turret', 'smelter', 'materialRack', 'turret', 'turret', 'turret', 'turret'];

const PLANS: Record<BotName, Plan | null> = {
  sensible: { buys: SENSIBLE, shale: 500, roams: true },
  mortarFirst: { buys: SENSIBLE, shale: 500, roams: true, finds: ['mortar', 'refinery'] },
  noResearch: { buys: SENSIBLE.filter((x) => x !== 'researchBench' && x !== 'refinery' && x !== 'mortar'), shale: 500, roams: true, finds: [] },
  wraps: { buys: SENSIBLE, shale: 500, roams: true, wraps: true },
  shutOut: { buys: SENSIBLE, shale: 500, roams: true, parts: true },
  halves: { buys: SENSIBLE, shale: 500, roams: true, wraps: true, parts: true },
  noCook: { buys: SENSIBLE, shale: 500, roams: true, noMeals: true },
  noTargets: { buys: SENSIBLE, shale: 500, roams: true, noTargets: true },
  overwork: { buys: SENSIBLE, shale: 500, roams: true, overwork: true },
  gourmet: { buys: SENSIBLE.filter((x) => x !== 'researchBench'), shale: 500, roams: true, gourmet: true, finds: ['growLights', 'refinery', 'mortar'] },
  oneModule: { buys: SENSIBLE.filter((x) => x !== 'module'), shale: 500, roams: true },
  stays: { buys: SENSIBLE, shale: 500, roams: false },
  runs: { buys: SENSIBLE, shale: 500, roams: true, fights: { turn: 0, rides: 0, hops: 0 } },
  zigzags: { buys: SENSIBLE, shale: 500, roams: true, fights: { turn: 2, rides: 20, hops: 0 } },
  circles: { buys: SENSIBLE, shale: 500, roams: true, fights: { turn: 1, rides: 20, hops: 0 } },
  hops: { buys: SENSIBLE, shale: 500, roams: true, fights: { turn: 0, rides: 0, hops: 15 } },
  hopsSeldom: { buys: SENSIBLE, shale: 500, roams: true, fights: { turn: 0, rides: 0, hops: 45 } },
  noShale: { buys: SENSIBLE, shale: 0, roams: true },
  turrets: { buys: ['turret'], more: true, shale: 500, roams: true },
  guns: { buys: ['turret'], more: true, shale: 500, roams: true, guns: 4 },
  noTurrets: { buys: SENSIBLE.filter((x) => x !== 'turret' && x !== 'mortar'), shale: 500, roams: true, finds: ['refinery'], guns: -1 },
  // Its bench is part of its opening, and modules are ordered by ./grow.ts.
  grower: { buys: SENSIBLE.filter((x) => x !== 'module' && x !== 'researchBench'), shale: 500, roams: true, grows: { room: true } },
  growerNoRoom: { buys: SENSIBLE.filter((x) => x !== 'module' && x !== 'researchBench'), shale: 500, roams: true, grows: { room: false } },
  cannoneer: { buys: SENSIBLE.filter((x) => x !== 'module' && x !== 'researchBench'), shale: 500, roams: true, grows: { room: true, gun: 'autocannon' } },
  digger: { buys: [], shale: 500, roams: true },
  idle: null,
  ...defencePlans(SENSIBLE),
  ...peoplePlans(SENSIBLE),
};
/** What a bot has researched when its plan does not say. */
const FINDS: readonly string[] = ['refinery', 'mortar'];

export const BOTS = Object.keys(PLANS) as readonly BotName[];

/** Machines have a front: `turned` and `flipped` say where it looks (src/sim/battle/derive.ts, `frontOf`). */
type Spot = readonly [x: number, y: number, turned?: boolean, flipped?: boolean];

/** What it builds first from the bare start, in this order (deck coordinates). The walls come before all of it. */
const OPENING: readonly (readonly [def: string, ...Spot])[] = [
  ['bed', 7, 2],
  ['bed', 6, 2],
  ['bed', 7, 4],
  ['workbench', 5, 7, false, true],
  ['turret', 0, 0],
  ['turret', 8, 8],
  ['stove', 1, 2],
  ['mushroom', 2, 3],
  ['mushroom', 2, 4],
  ['mushroom', 1, 6],
  ['mushroom', 3, 6],
  ['mushroom', 4, 6],
  ['mushroom', 6, 4],
  ['materialRack', 6, 1],
  ['materialRack', 7, 6],
  ['smelter', 2, 7, true, true],
  ['fuelTank', 3, 2],
  ['materialRack', 6, 5],
  // The rack takes a component.
  ['freezerRack', 6, 6],
  ['materialRack', 5, 2],
];
/** The same with the stove in a corner of its own, behind a door. */
const KITCHEN: typeof OPENING = [
  ['bed', 7, 2],
  ['bed', 6, 2],
  ['bed', 7, 4],
  ['workbench', 5, 7, false, true],
  ['turret', 0, 0],
  ['turret', 8, 8],
  ['wall', 1, 5],
  ['wall', 3, 6],
  ['wall', 3, 7],
  ['door', 2, 5],
  ['stove', 1, 6],
  ['mushroom', 2, 2],
  ['mushroom', 2, 3],
  ['mushroom', 4, 6],
  ['mushroom', 2, 4],
  ['mushroom', 3, 2],
  ['mushroom', 4, 2],
  ['materialRack', 6, 1],
  ['materialRack', 7, 6],
  ['smelter', 1, 2],
  ['materialRack', 6, 5],
  ['freezerRack', -2, 5],
  // Beside the kitchen it would cut off the workbench.
  ['researchBench', -5, 6],
  ['fuelTank', -2, 7],
  ['materialRack', 6, 4],
];
/** Where its potatoes grow, on the open part, once there are lights for them. */
const POTATOES: typeof OPENING = [
  ['potato', -2, 2],
  ['potato', -3, 2],
  ['potato', -4, 2],
  ['potato', -2, 3],
  ['potato', -3, 3],
  ['potato', -4, 3],
];
/** Tiles for firing steps in the module behind the core, which has none at the start: corners first. */
const POSTS: readonly Spot[] = [[-8, 1], [-8, 7], [-8, 4], [-5, 1], [-5, 7], [-2, 1], [-2, 7], [-7, 1], [-7, 7]];
/** Times it gives an order of the opening that comes to nothing, before it goes on to the next. */
const TRIES = 5;
/** Simple meals it keeps in stock as soon as it has a stove. */
const MEALS = 6;
/** Components it keeps in stock as soon as it has a workbench: as many as a mortar takes. */
const COMPONENTS = 6;

/** Wall tiles for new turrets, in the order they are filled (deck coordinates): corners, middles, then around. */
const WALLS: readonly Spot[] = [
  [0, 0],
  [8, 0],
  [0, 8],
  [8, 8],
  [4, 0],
  [8, 4],
  [4, 8],
  [0, 4],
  [2, 0],
  [8, 2],
  [0, 6],
  [6, 0],
  [8, 6],
  [2, 8],
  [0, 2],
];

/** Floor for what stands on it. */
const FLOORS: Record<string, readonly Spot[]> = {
  smelter: [[2, 7, true, true]],
  researchBench: [
    [1, 5, false, true],
    [5, 6],
  ],
  refinery: [
    [6, 4],
    [1, 2],
    [4, 6, true],
  ],
  materialRack: [
    [6, 1],
    [7, 6],
    [6, 5],
    [5, 2],
    [6, 4],
    [3, 6],
    [4, 2],
    [7, 7],
  ],
  pebbleBoard: [
    [5, 2],
    [4, 6],
    [6, 5],
  ],
  bed: [
    [6, 2],
    [7, 4],
    [6, 6],
    [2, 2],
    [2, 5],
  ],
  fuelTank: [
    [3, 2],
    [3, 7],
    [1, 1],
    [1, 4],
    [5, 3],
    // The dark takes four of them, and more things stand about than when the ones above were chosen.
    [6, 3],
    [1, 7],
    [5, 7],
    [3, 1],
    [5, 1],
    [1, 6],
    [6, 2],
    [1, 3],
    [6, 5],
  ],
};

/** How far along a face the second module may be pushed, in the order in which it is tried. */
const SHIFTS = [0, 1, -1, 2, -2, 3, -3] as const;
const SIDES = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/** Seconds a person takes to react to the alarm and to the end of a raid. */
const REACT = 2;
/** How many tiles a hopping bot goes, and seconds after which a turning one turns. */
const HOP = 4;
const TURN = 4;
/** All directions in turn. */
const ROUND = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const;
/** Seconds before the dark at which it leaves: folding takes five of them. */
const LEAVE = 20;
/** Stone to have aboard for repairs and a door, over what plans still take; it has rocks dug until there is this much again as well. */
const STONE = 40;
/** Ore aboard that is enough while there is not shale enough; */
const MUCH_ORE = 60;
/** and with that aboard: what one smelter gets through in a day of the dark. */
const DARK_ORE = 120;
/** Hours for which it leaves a place alone where the game refused what it ordered. */
const REFUSED = 12;
/** Room in the tanks below which it builds another. */
const TANK_SPARE = 25;
/** Rocks or veins it keeps marked. */
const MARKED = 4;
/** Refined fuel it keeps while its generator takes none: as much as a flame turret needs. */
const FLAME_FUEL = 20;

/** As many basic turrets a growing base wants before tier 2: what it has by day 4 when no steel goes into rounds. */
const EARLY_TURRETS = 7;

/** This share of what the stores of the turrets hold lies ready beside them. */
const READY = 1 / 2;

/** The order for ammunition that a bench can make and that is not as it should be, or null. */
function ammoToOrder(world: World, { battle }: GameConfig): GameCommand | null {
  const b = world.state.battle;
  if (!b) return null;
  const holds: Record<string, number> = {};
  // Those that are planned count too, so that shells are ordered together with the mortar.
  for (const { def } of [...Object.values(world.state.map.mount), ...b.jobs.filter((j) => j.kind === 'build')]) {
    const ammo = battle.weapons[def]?.ammo;
    if (ammo) holds[ammo.item] = (holds[ammo.item] ?? 0) + ammo.holds;
  }
  const bench = b.objects.map((o) => battle.objects[o.def]?.device?.recipes).find((recipes) => recipes && Object.keys(holds).some((item) => recipes[item]));
  for (const item of Object.keys(holds).sort()) {
    const gives = bench?.[item]?.gives;
    const target = b.targets[item];
    const amount = Math.min(battle.day.targets[item]?.most ?? 0, gives ? Math.ceil(((holds[item] ?? 0) * READY) / gives) * gives : 0);
    if (gives && target && b.research.done.includes(bench?.[item]?.needs ?? '') === (bench?.[item]?.needs !== undefined) && (target.way !== 'stock' || target.amount !== amount)) return { type: 'target.set', item, way: 'stock', amount };
  }
  return null;
}

/** Is less aboard of something a bench makes for the turrets than their stores have room for? */
function ammoShort(world: World, { battle }: GameConfig): boolean {
  const b = world.state.battle;
  if (!b) return false;
  const lack: Record<string, number> = {};
  for (const [key, { def, wrecked }] of Object.entries(world.state.map.mount)) {
    const ammo = battle.weapons[def]?.ammo;
    if (ammo && !wrecked && b.targets[ammo.item]?.resting === false) lack[ammo.item] = (lack[ammo.item] ?? 0) + ammo.holds - (b.magazines[key]?.holds[ammo.item] ?? 0);
  }
  const made = b.objects.flatMap((o) => Object.keys(battle.objects[o.def]?.device?.recipes ?? {}));
  return Object.keys(lack).some((item) => made.includes(item) && (lack[item] ?? 0) > Object.values(b.stock).reduce((sum, x) => sum + (x[item] ?? 0), 0));
}

/** Hours before the dark from which on it does not drive to another place any more; */
const LATE = 8;
/** and shale it must have to drive in the light, for the way to the next field and back. */
const ROAM_FUEL = 60;
/** The directions it takes in the dark, one after the other. */
const COURSES = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [0, -1],
  [-1, 0],
  [1, 1],
  [1, -1],
  [-1, -1],
] as const;

export function battleBot(name: BotName, config: GameConfig): (world: World) => GameCommand[] {
  return withPower(config, withPeople(name, config, withDefence(name, config, planBot(name, config))));
}

/** Every bot starts a generator that has stopped as soon as there is fuel in it, and has the better fuel burnt once it can be. */
function withPower({ battle }: GameConfig, act: (world: World) => GameCommand[]): (world: World) => GameCommand[] {
  return (world) => {
    const commands = act(world);
    const b = world.state.battle;
    if (!b || world.over) return commands;
    const inside = b.objects.find((o) => battle.objects[o.def]?.fuelStore)?.holds ?? {};
    const out: GameCommand[] = [];
    if (!b.fuel.running && (b.fuel.fire > 0 || Object.values(inside).some((n) => n > 0))) out.push({ type: 'generator.start' });
    if (fuelsOf(b, battle).length > 1 && b.fuel.choice === 'rawOnly') out.push({ type: 'fuel.choose', choice: 'refinedFirst' });
    return out.length > 0 ? [...out, ...commands] : commands;
  };
}

/** The fuels that its generator takes, and what that burns in an hour. */
const fuelsOf = (b: BattleState, { growth }: GameConfig['battle']): readonly string[] => growth.tiers[b.tier - 1]?.fuels ?? [];
const burnsOf = (b: BattleState, { growth }: GameConfig['battle']): number => growth.tiers[b.tier - 1]?.burns ?? 0;

function planBot(name: BotName, config: GameConfig): (world: World) => GameCommand[] {
  const { battle } = config;
  // The shale a plan names is for the two dark days it was tuned with.
  const set = PLANS[name];
  const plan = set && { ...set, shale: (set.shale * battle.era.darkDays) / 2 };
  const buys = [...(plan?.buys ?? [])];
  let bought = 0;
  let since = 0;
  let phase = '';
  let tried = 0;
  let stony = false;
  const opening = plan && plan.buys.length > 0 && battle.start.gaps.length > 0 ? openingOf(config, plan) : [];
  let lights = !plan?.gourmet;
  let opened = 0;
  let orders = 0;
  let side = HOP;
  let hopped = false;
  let turned = 0;
  let course = 0;
  const refused: { def: string; tile: number; until: number }[] = [];
  let asked: { def: string; tile: number } | null = null;
  const been = new Set<string>();
  const owned = new Set<string>();
  return (world) => {
    const b = world.state.battle;
    if (!b) return [];
    const now = `${b.raid ? 'raid' : 'calm'} ${b.leverDown ? 'down' : 'up'}`;
    if (now !== phase) {
      phase = now;
      since = world.clock.tick;
    }
    const waited = (world.clock.tick - since) / config.tickRate;
    if (b.raid && plan?.fights && fuelAboard(b, config) > ROAM_FUEL) {
      const { turn, rides, hops } = plan.fights;
      const { phase: way, leaving } = b.travel;
      const off = way === 'moving' || way === 'folding' || leaving;
      if (waited < REACT) return [];
      const contact = b.records[b.records.length - 1]?.contactTick ?? -1;
      if (b.leverDown) return hops > 0 && waited >= hops ? [{ type: 'lever.set', down: false }] : [];
      if (contact < 0 || world.clock.tick - contact < rides * config.tickRate) {
        if (off && (turn === 0 || (world.clock.tick - turned) / config.tickRate < TURN)) return [];
        // Away from where they come from, and then to and fro or round and round.
        const away = ROUND.map(([x, y], k) => ({ k, far: (x * (b.raid?.dirX ?? 0) + y * (b.raid?.dirY ?? 0)) / Math.hypot(x, y) })).sort((x, y) => x.far - y.far || x.k - y.k)[0]?.k ?? 0;
        course = off ? (turn === 1 ? course + 1 : away + (course === away + 1 ? ROUND.length - 1 : 1)) : away;
        turned = world.clock.tick;
        const [dx, dy] = ROUND[course % ROUND.length] as readonly [number, number];
        return [{ type: 'travel.steer', dx, dy }];
      }
      if (hops === 0) return pullStanding(b);
      // A few tiles to the other side, and then the lever again.
      if (off) return b.travel.way?.on ? [{ type: 'travel.go', x: b.travel.x, y: b.travel.y + (side = -side) }] : [];
      hopped = !hopped && way === 'anchored';
      return hopped ? [{ type: 'travel.go', x: b.travel.x, y: b.travel.y + (side = -side) }] : pullStanding(b);
    }
    if (b.raid) return !b.leverDown && waited >= REACT ? pullStanding(b) : [];
    if (b.leverDown) return waited >= REACT ? [{ type: 'lever.set', down: false }] : [];
    const sky = skyAt(config, calendarTick(b, world.clock));
    const { phase: drive } = b.travel;
    if (drive === 'anchored' && (sky.dark || sky.toDark <= LEAVE * config.tickRate) && fuelAboard(b, config) > 0) {
      const [dx, dy] = COURSES[(b.era.survived + world.meta.seed) % COURSES.length] as readonly [number, number];
      return [{ type: 'travel.steer', dx, dy }];
    }
    if (drive === 'moving' && !sky.dark && sky.toDark > LEAVE * config.tickRate) {
      if (b.travel.way && !b.travel.way.on) return [];
      // It is light again: to a field, unless the fuel runs low.
      const go = plan?.roams && fuelAboard(b, config) >= ROAM_FUEL / 2 ? toField(world, config, been) : null;
      return [go ?? { type: 'travel.set', moving: false }];
    }
    if (plan?.noMeals) {
      const item = Object.keys(battle.day.targets).find((x) => battle.day.items[x] && b.targets[x]?.amount !== 0);
      if (item) return [{ type: 'target.set', item, way: 'stock', amount: 0 }];
    }
    if (plan?.overwork) {
      const fresh = b.otters.find((o) => !o.down && o.activity !== 'overwork');
      if (fresh) return [{ type: 'otter.activity', otter: fresh.id, activity: 'overwork' }];
    }
    if (!plan || world.clock.tick % 30 !== 0) return [];
    // No plan stands where it ordered one a moment ago: the game would not have it there, and the next place gets its turn.
    const last = asked;
    asked = null;
    if (last && ![...b.jobs, ...b.objects].some((x) => x.tile === last.tile && x.def === last.def)) refused.push({ ...last, until: world.clock.tick + REFUSED * hourTicks(config) });
    const buyAt = (def: Buy, parts = plan.parts, kept: readonly number[] = [], seats?: Plan['seats']): GameCommand | null => {
      const command = purchase(world, config, def, parts, [...kept, ...refused.filter((x) => x.def === def && x.until > world.clock.tick).map((x) => x.tile)], seats);
      if (command?.type === 'build.place' && battle.objects[def]) asked = { def, tile: command.tile };
      return command;
    };
    if (!lights && b.research.done.includes('growLights')) {
      lights = true;
      opening.push(...POTATOES);
    }
    if (plan.gourmet && lights) {
      const plain = b.otters.find((o) => o.diet !== 'luxury');
      if (plain) return [{ type: 'otter.diet', otter: plain.id, diet: 'luxury' }];
      if (b.targets.luxuryMeal && b.targets.luxuryMeal.amount < MEALS) return [{ type: 'target.set', item: 'luxuryMeal', way: 'stock', amount: MEALS }];
    }
    // Steel is made as long as there is ore: in the dark there is little else to do.
    if (plan.buys.length > 0 && !plan.noTargets && b.targets.steel && b.targets.steel.way !== 'endless') return [{ type: 'target.set', item: 'steel', way: 'endless', amount: 0 }];
    if (!plan.noMeals && !plan.noTargets && b.targets.simpleMeal && b.targets.simpleMeal.amount < MEALS && b.objects.some((o) => battle.objects[o.def]?.device?.dishes)) return [{ type: 'target.set', item: 'simpleMeal', way: 'stock', amount: MEALS }];
    if (!plan.noTargets && b.targets.component && (b.targets.component.way !== 'stock' || b.targets.component.amount < COMPONENTS) && b.objects.some((o) => battle.objects[o.def]?.device?.makes.includes('component'))) return [{ type: 'target.set', item: 'component', way: 'stock', amount: COMPONENTS }];
    // Rounds and shells for the turrets that stand: a share of what their stores hold lies ready beside what is in them.
    const ammo = plan.noTargets ? null : ammoToOrder(world, config);
    if (ammo) return [ammo];
    // Research, once there is a bench: the smith does it before everything else, and goes back to its smelter afterwards.
    const grows = plan.grows && sky.day >= (plan.grows.from ?? 0) ? plan.grows : undefined;
    const finds = grows ? growFinds(b, grows) : (plan.finds ?? FINDS);
    const next = finds.find((x) => !b.research.done.includes(x));
    if (b.objects.some((o) => battle.objects[o.def]?.device?.researches)) {
      if (next && b.research.line[0] !== next) return [{ type: 'research.choose', project: next }];
      const smith = b.otters[1];
      // Rounds for the turrets go before research.
      const [research, crafting] = !next ? (['helping', 'first'] as const) : ammoShort(world, config) ? (['normal', 'first'] as const) : (['first', 'normal'] as const);
      if (plan.table !== false && smith && smith.marks.research !== research) return [{ type: 'otter.mark', otter: smith.id, column: 'research', mark: research }];
      if (plan.table !== false && smith && smith.marks.crafting !== crafting) return [{ type: 'otter.mark', otter: smith.id, column: 'crafting', mark: crafting }];
      if (grows?.second) {
        const other = b.otters.filter((o) => o !== smith && !o.down).sort((p, q) => q.skills.research.level - p.skills.research.level)[0];
        if (other && other.marks.research !== (next ? 'first' : 'helping')) return [{ type: 'otter.mark', otter: other.id, column: 'research', mark: next ? 'first' : 'helping' }];
        const benches = b.objects.filter((o) => battle.objects[o.def]?.device?.researches).length + b.jobs.filter((j) => battle.objects[j.def]?.device?.researches && j.kind === 'build').length;
        const place = next && benches < 2 && drive === 'anchored' && Object.entries(costOf(config, 'researchBench')).every(([item, n]) => spare(b, config, item) >= n) ? buyAt('researchBench') : null;
        if (place) return [place];
      }
    }
    // With each module that was bought the same drive takes half as much again.
    const added = b.joined.length - battle.start.modules.length;
    // The generator burns its share through the dark as well.
    const wanted = plan.shale > 0 ? plan.shale * (1 + added / 2) + burnsOf(b, battle) * battle.era.darkDays * battle.time.hoursPerDay : 0;
    // A generator that does not take the better fuel leaves it to the flame turrets.
    const refined = fuelsOf(b, battle).includes('chemfuel') ? Math.ceil(wanted / (battle.items.chemfuel?.fuel ?? 1)) : plan.shale > 0 ? FLAME_FUEL : 0;
    if (!plan.noTargets && b.targets.chemfuel && b.targets.chemfuel.amount !== refined && refined > 0) return [{ type: 'target.set', item: 'chemfuel', way: 'stock', amount: refined }];
    const first = opening[opened];
    if (first && drive === 'anchored') {
      const [def, x, y, turned = false, flipped = false] = first;
      const seated = plan.seats && battle.weapons[def] ? seat(world, b, plan.seats, battle.weapons, plan.seats === 'spread') : null;
      if (seated === -1) {
        // Its wall is not up yet: the rest of the opening goes first.
        opening.push(...opening.splice(opened, 1));
        return [];
      }
      const tile = seated ?? (b.deck.y + y) * world.state.map.width + b.deck.x + x;
      const { base, mount } = world.state.map;
      const key = String(tile);
      const stands = b.jobs.some((j) => j.tile === tile && j.def === def) || b.objects.some((o) => o.tile === tile) || b.crops[key] || (def === base[key]?.def && !base[key].wrecked) || mount[key];
      if (stands || orders >= (seated === null ? TRIES : 1)) {
        opened++;
        orders = 0;
        return [];
      }
      const cost = costOf(config, def);
      if (Object.keys(cost).every((item) => spare(b, config, item) >= (cost[item] ?? 0))) {
        orders++;
        if (battle.day.crops[def]) return [{ type: 'crop.mark', tiles: [tile], def, more: false }];
        const board = boardOf(world, config);
        return [...((board && makeWay(board, def, tile, turned, flipped)) ?? []), { type: 'build.place', def, tile, turned, flipped }];
      }
    }
    const wall = closeModule(world, config);
    if (wall) return [wall];

    const rigs = b.objects.filter((o) => battle.objects[o.def]?.onHull);
    const rig = rigs[0];
    if (rig && rig.on !== plan.shale > 0) return [{ type: 'device.power', object: rig.id, on: plan.shale > 0 }];
    const lacking = wanted - fuelAboard(b, config);
    // Stone for the plans first, then for repairs.
    const lacks = b.jobs.reduce((n, j) => n + (j.cost.stone ?? 0), 0) - total(b, 'stone');
    if (lacks > -STONE) stony = true;
    else if (lacks <= -2 * STONE) stony = false;
    const dig = plan.buys.length === 0 ? (total(b, 'ore') <= total(b, 'stone') ? 'ore' : 'stone') : stony ? 'stone' : total(b, 'ore') < (lacking > 0 ? MUCH_ORE : DARK_ORE * battle.era.darkDays) ? 'ore' : '';
    if (drive === 'anchored' && !b.travel.leaving) {
      const { mark, clear, empty } = whatToMark(world, config, dig);
      if (clear.length > 0) return [{ type: 'dig.mark', tiles: clear, on: false }];
      if (mark.length > 0) return [{ type: 'dig.mark', tiles: mark, on: true }];
      const hoursLeft = sky.toDark / hourTicks(config);
      const pace = rigs.length * (battle.objects[rig?.def ?? '']?.device?.perHour ?? 0) - burnsOf(b, battle);
      const dry = lacking > 0 && plan.shale > 0 && lacking > 0.8 * pace * hoursLeft && !onField(looking(world, config));
      const may = plan.roams && !sky.dark && hoursLeft > LATE && fuelAboard(b, config) >= ROAM_FUEL && !b.jobs.some((j) => j.layer === 'deck');
      const help = plan.roams ? toRescue(world, config, fuelAboard(b, config), ROAM_FUEL) : null;
      if (help) return [help];
      // While somebody calls it goes to another field only for want of shale.
      const go = may && (dry || (empty && !isCalled(b))) ? toField(world, config, been) : null;
      if (go) return [go];
    }
    const bed = plan.buys.length > 0 && lacksBed(b, config) ? purchase(world, config, 'bed') : null;
    if (bed) return [bed];

    // The base comes first.
    if (opened < opening.length) return [];
    // A turret that a growing base missed while steel was short is planned all the same, and has its steel before parts have theirs.
    if (grows && grows.from === undefined && b.records.length > 0 && b.tier < 2) {
      const turrets = Object.values(world.state.map.mount).filter((m) => m.def === 'turret').length + b.jobs.filter((j) => j.def === 'turret' && j.kind === 'build').length;
      const missed = turrets < EARLY_TURRETS ? purchase(world, config, 'turret', plan.parts, [], plan.seats, true) : null;
      if (missed) return [missed];
    }
    // Full tanks stop the rig, and full racks the digging.
    const tank = plan.shale > 0 && plan.buys.length > 0 && lacking > 0 && tanksFull(world, config) && !b.jobs.some((j) => j.def === 'fuelTank') ? buyAt('fuelTank', false) : null;
    if (tank) return [tank];
    const rack = plan.buys.length > 0 && racksFull(world, config) && !b.jobs.some((j) => j.def === 'materialRack') ? buyAt('materialRack') : null;
    if (rack) return [rack];
    // The large gun is planned before more modules and rigs, and gets all steel from then on: racks that are full would never hold enough for it.
    const gun = grows?.gun;
    if (gun && !owned.has(gun) && b.research.done.includes(battle.structures[gun]?.needs ?? '')) {
      if (hasGun(world, gun)) owned.add(gun);
      else if (b.travel.phase !== 'anchored') return [];
      else return largeGun(world, config, gun);
    }
    // The turret that made room for it goes up again elsewhere.
    if (gun && owned.has(gun) && total(b, 'turret') > b.jobs.filter((j) => (j.cost.turret ?? 0) > 0).length) {
      const again = purchase(world, config, 'turret', plan.parts, [], plan.seats, true);
      if (again) return [again];
    }
    const grown = grows ? grow(world, config, grows, (item) => spare(b, config, item)) : null;
    if (grown?.command) return [...(grown.before ?? []), grown.command];
    // What research has opened comes before the list.
    for (const def of ['refinery', 'mortar'] as const) {
      if (!plan.buys.includes(def) || !b.research.done.includes(def) || owned.has(def)) continue;
      const command = buyAt(def, plan.parts, reserved(world, plan.grows), plan.seats);
      const cost = costOf(config, def);
      // It waits for the goods, but not for a place where there is none.
      if (command || Object.keys(cost).every((item) => spare(b, config, item) >= (cost[item] ?? 0))) owned.add(def);
      return command ? [command] : [];
    }
    while (buys[bought] === 'refinery' || buys[bought] === 'mortar') bought++;
    if (plan.then && bought >= buys.length) {
      if (grown?.hold) return [];
      if (drawOf(world, config) >= (plan.load ?? Infinity) * (battle.growth.tiers[b.tier - 1]?.output ?? 0)) return [];
      const open = plan.then.filter((x) => !battle.structures[x]?.needs || b.research.done.includes(battle.structures[x].needs));
      const next = open[(bought - buys.length) % Math.max(1, open.length)];
      const command = next && buyAt(next, plan.parts, [], plan.seats);
      if (command) bought++;
      return command ? [command] : [];
    }
    // Too late for a module before the dark: what comes after it on the list goes first.
    const late = sky.toDark <= 3 * 24 * hourTicks(config);
    // Nor does it wait for one that the generator cannot carry yet.
    const full = 1 + b.joined.length >= (battle.growth.tiers[b.tier - 1]?.modules ?? 0);
    if ((late || full) && buys[bought] === 'module' && added === 0 && !b.jobs.some((j) => j.layer === 'deck')) {
      const other = buys.findIndex((x, i) => i > bought && !['module', 'refinery', 'mortar'].includes(x));
      if (other < 0) return [];
      buys.splice(bought, 0, ...buys.splice(other, 1));
    }
    if (grown?.hold) return [];
    // At the generator's cap no module can be had: the list goes on.
    if (buys[bought] === 'module' && 1 + b.joined.length >= moduleCap({ b, cfg: battle })) bought++;
    const buy = buys[plan.more ? Math.min(bought, buys.length - 1) : bought];
    if (buy === 'module') {
      // While it is being built the list goes on.
      if (added > 0 || b.jobs.some((j) => j.layer === 'deck')) bought++;
      // From the bare start not before the first raid: beds and turrets would wait for it.
      else if (drive === 'anchored' && (opening.length === 0 || b.records.length > 0) && spare(b, config, 'steel') >= (battle.day.module.cost.steel ?? 0) && !late) {
        // Red under the pointer (a rock) means the next place.
        const [dx, dy] = SIDES[Math.floor(tried / SHIFTS.length) % SIDES.length] as readonly [number, number];
        const shift = SHIFTS[tried % SHIFTS.length] as number;
        tried++;
        return [{ type: 'module.place', tile: (b.deck.y + dy * b.deck.size + shift * dx * dx) * world.state.map.width + b.deck.x + dx * b.deck.size + shift * dy * dy }];
      }
      return [];
    }
    const command = buy && buyAt(buy, plan.parts, reserved(world, plan.grows), plan.seats);
    if (!command) {
      // Those that buy on after the list do not wait for a place where there is none.
      const cost = buy ? costOf(config, buy) : {};
      if (plan.then && buy && Object.keys(cost).every((item) => spare(b, config, item) >= (cost[item] ?? 0))) bought++;
      return [];
    }
    bought++;
    return [command];
  };
}

/** The walls it begins with, and then the rest. The door in the cut is raised by itself, unless a wall takes its place. */
function openingOf(config: GameConfig, { wraps, parts, gourmet, guns = 0, grows, late, posts }: Plan): (readonly [def: string, ...Spot])[] {
  const { start, deck } = config.battle;
  const { size } = deck;
  const within = (x: number, y: number): boolean => [{ x: 0, y: 0 }, ...start.modules].some((m) => x >= m.x && y >= m.y && x < m.x + size && y < m.y + size);
  // The wall in place of the door comes first, or the door is raised before.
  const cut = [...(parts ? start.doors.filter((d) => start.gaps.some((p) => p.x === d.x)) : []), ...start.gaps].map((p): [string, number, number] => ['wall', p.x, p.y]);
  // Cut off from the core the other half needs a door of its own to the ground.
  const door = Math.floor(size / 2);
  const rim = start.modules.flatMap((m) =>
    Array.from({ length: size * size }, (_, i): [string, number, number] => [parts && i === size * (size - 1) + door ? 'door' : 'wall', m.x + (i % size), m.y + Math.floor(i / size)]).filter(([, x, y]) => SIDES.some(([dx, dy]) => !within(x + dx, y + dy))),
  );
  const [behind] = start.modules;
  const early = WALLS.slice(0, Math.max(0, guns)).map(([x, y]) => ['turret', x, y] as const);
  const list = gourmet ? [...KITCHEN] : guns === 0 ? [...OPENING] : [...OPENING.filter(([def]) => guns > 0 && def === 'workbench'), ...early, ...OPENING.filter(([def]) => def !== 'turret' && (guns < 0 || def !== 'workbench'))];
  if (late) list.sort((p, q) => Number(p[0] === 'turret') - Number(q[0] === 'turret'));
  const rest = !parts || !behind ? list : list.map(([def, x, y, ...way]): readonly [string, ...Spot] => [def, def === 'materialRack' || (wraps && def === 'bed' && x === 6) ? x + behind.x : x, y, ...way]);
  const steps = posts ? POSTS.map(([x, y]): readonly [string, ...Spot] => ['firingStep', x, y]) : [];
  return [...(wraps ? rim : []), ...(!wraps || parts ? cut : []), ...(grows && grows.from === undefined ? growOpening(rest) : rest), ...steps];
}

/** What the readings of the rigs need of a board (src/sim/battle/rig.ts), without the derived data. */
function looking(world: World, config: GameConfig): Board {
  return { b: world.state.battle, cfg: config.battle, d: { width: world.state.map.width, seed: world.meta.seed } } as unknown as Board;
}

/** How far from the stop that puts the middle of the rigs over the middle of a field it looks for a better one, and in what steps. */
const AROUND = 12;
const STEP = 3;

/**
 * The order to drive to a stop where as many rigs as possible stand over fields that still give something, the nearest
 * of those, at a field it has not been on; or null when there is none on the map.
 */
function toField(world: World, config: GameConfig, been: Set<string>): GameCommand | null {
  const { map, battle: b } = world.state;
  if (!b) return null;
  const { x, y } = b.travel;
  const g = looking(world, config);
  const rigs = b.objects.filter((o) => config.battle.objects[o.def]?.onHull);
  if (rigs.length === 0) return null;
  // Where the rigs are, counted from the machine's stop.
  const at = rigs.map((o) => groundBefore(g, o));
  const mean = (of: number[]): number => of.reduce((n, v) => n + v, 0) / of.length;
  const [mx, my] = [mean(at.map((p) => p.x - x)), mean(at.map((p) => p.y - y))];
  const stops: { key: string; x: number; y: number; on: number; far: number }[] = [];
  for (const f of fieldsOnMap(config.battle, world.meta.seed, b, map.width, map.height)) {
    const key = fieldKey(config.battle, Math.floor(f.midX / 2), Math.floor(f.midY / 2));
    if (been.has(key) || leftInField(config.battle, b, key) <= 0) continue;
    const [cx, cy] = [Math.round(f.midX / 2 - mx), Math.round(f.midY / 2 - my)];
    let best = { x: cx, y: cy, on: 0, off: Infinity };
    for (let dy = -AROUND; dy <= AROUND; dy += STEP) {
      for (let dx = -AROUND; dx <= AROUND; dx += STEP) {
        const on = rigs.filter((o) => overField(g, o, cx + dx - x, cy + dy - y)).length;
        const off = Math.abs(dx) + Math.abs(dy);
        if (on > best.on || (on === best.on && off < best.off)) best = { x: cx + dx, y: cy + dy, on, off };
      }
    }
    if (best.on > 0) stops.push({ key, x: best.x, y: best.y, on: best.on, far: lengthOf(best.x - x, best.y - y) });
  }
  const goal = stops.sort((p, q) => q.on - p.on || p.far - q.far)[0];
  if (!goal) return null;
  been.add(goal.key);
  return { type: 'travel.go', x: goal.x, y: goal.y };
}

/** The nearest rocks or veins that give the item, up to a handful; marks to take off; and whether nothing of it is left here. */
function whatToMark(world: World, config: GameConfig, item: string): { mark: number[]; clear: number[]; empty: boolean } {
  const { map, battle: b } = world.state;
  const { terrain, land } = config.battle;
  if (!b) return { mark: [], clear: [], empty: false };
  const marked = Object.keys(b.land.marked).map((key) => tileOfGround(b, key, map.width, map.height));
  // Looked at again only when some of it is dug out.
  const near: { tile: number; far: number }[] = [];
  const gives = new Map<number, string>();
  const middle = (at: number): number => at + (b.deck.size - 1) / 2;
  eachStanding(config.battle, world.meta.seed, b, map.width, map.height, (tile, def) => {
    const [x, y] = [tile % map.width, Math.floor(tile / map.width)];
    if (Math.abs(x - middle(b.deck.x)) > 2 * land.digTiles || Math.abs(y - middle(b.deck.y)) > 2 * land.digTiles) return;
    gives.set(tile, terrain[def]?.item ?? '');
  });
  for (const [tile, what] of gives) {
    const [x, y] = [tile % map.width, Math.floor(tile / map.width)];
    const far = Math.min(...[b.deck, ...b.joined].map((d) => Math.hypot(Math.max(d.x - x, 0, x - d.x - b.deck.size + 1), Math.max(d.y - y, 0, y - d.y - b.deck.size + 1))));
    // A vein under the machine is out of reach until it drives on.
    if (what === item && far > 0 && far <= land.digTiles) near.push({ tile, far });
  }
  near.sort((p, q) => p.far - q.far || p.tile - q.tile);
  // With enough of everything what is marked is still dug out, and nothing more is marked.
  // Bare ground that is marked is not the plan's business.
  const rocks = marked.filter((tile) => gives.has(tile));
  const clear = item === '' ? [] : rocks.filter((tile) => gives.get(tile) !== item);
  const good = rocks.length - clear.length;
  const mark = good >= MARKED / 2 ? [] : near.filter(({ tile }) => !marked.includes(tile)).slice(0, MARKED - good).map(({ tile }) => tile);
  return { mark, clear, empty: item !== '' && near.length === 0 };
}

/** A door through the old hull into each module that was bought, and walls where its own are missing. */
function closeModule(world: World, config: GameConfig): GameCommand | null {
  const b = world.state.battle;
  if (!b || b.travel.phase !== 'anchored') return null;
  for (let k = config.battle.start.modules.length; k < b.joined.length; k++) {
    const command = closeOne(world, config, k);
    if (command) return command;
  }
  return null;
}

function closeOne(world: World, config: GameConfig, k: number): GameCommand | null {
  const b = world.state.battle;
  const m = b?.joined[k];
  if (!b || !m) return null;
  const { width, base } = world.state.map;
  const { size } = b.deck;
  const inside = (x: number, y: number): boolean => [b.deck, ...b.joined].some((d) => x >= d.x && y >= d.y && x < d.x + size && y < d.y + size);
  const { structures } = config.battle;
  const buy = (def: 'wall' | 'door', tile: number): GameCommand | null => (spare(b, config, 'stone') >= (structures[def]?.cost.stone ?? 0) ? { type: 'build.place', def, tile, turned: false } : null);
  const planned = (tile: number): boolean => b.jobs.some((j) => j.tile === tile);
  // The way in: where the inner tiles of both parts face each other, nearest to the middle.
  // From the core or a closed module beside it, the core first.
  const beside = (p: { x: number; y: number }): boolean => {
    const [ax, ay] = [Math.abs(m.x - p.x), Math.abs(m.y - p.y)];
    return (ax === size && ay < size) || (ay === size && ax < size);
  };
  const p = [b.deck, ...b.joined.slice(0, k).filter((x) => x.closed), ...b.joined.slice(0, k)].find(beside) ?? b.deck;
  const dx = Math.sign(Math.abs(m.x - p.x) >= size ? m.x - p.x : 0);
  const dy = dx === 0 ? Math.sign(m.y - p.y) : 0;
  const { mount } = world.state.map;
  const joint: number[] = [];
  for (let i = 1; i < size - 1; i++) {
    const x = dx > 0 ? p.x + size - 1 : dx < 0 ? p.x : p.x + i;
    const y = dy > 0 ? p.y + size - 1 : dy < 0 ? p.y : p.y + i;
    if (inside(x + 2 * dx, y + 2 * dy) && inside(x + 2 * dx + dy, y + 2 * dy + dx) && inside(x + 2 * dx - dy, y + 2 * dy - dx)) joint.push(y * width + x);
  }
  const far = (t: number): number => Math.abs(2 * joint.indexOf(t) - joint.length + 1);
  // A wall that carries a turret stays one, and a door before furniture or the wall of a room is none.
  const filled = new Set(b.objects.flatMap((o) => (config.battle.objects[o.def]?.blocksMove ? footprint(config.battle.objects[o.def]!, o.tile, o.turned, width) : [])));
  const blocked = (t: number): boolean => filled.has(t) || (base[String(t)] !== undefined && !base[String(t)]?.door) || b.jobs.some((j) => j.tile === t && j.layer === 'base' && j.kind === 'build' && j.def === 'wall');
  const usable = (t: number): boolean => !blocked(t - dy * width - dx) && !blocked(t + dy * width + dx);
  const open = joint.some((t) => (base[String(t)]?.door || planned(t)) && usable(t));
  const gate = joint.filter((t) => !mount[String(t)]).sort((p, q) => Number(usable(q)) - Number(usable(p)) || far(p) - far(q) || p - q)[0];
  if (!open && gate !== undefined && !base[String(gate)]?.door && !planned(gate)) return buy('door', gate);
  // The game shuts nothing up behind a door that is only planned.
  if (b.jobs.length > 15 || m.closed || !joint.some((t) => base[String(t)]?.door && usable(t))) return null;
  // Beside deck that lies outside, such as the second module of the start, it needs walls as well.
  const walled = (x: number, y: number): boolean => [b.deck, ...b.joined.filter((o) => o.closed), m].some((d) => x >= d.x && y >= d.y && x < d.x + size && y < d.y + size);
  for (let i = 0; i < size * size; i++) {
    const [tx, ty] = [m.x + (i % size), m.y + Math.floor(i / size)];
    const tile = ty * width + tx;
    if (base[String(tile)] || planned(tile)) continue;
    if (SIDES.some(([ax, ay]) => !walled(tx + ax, ty + ay))) return buy('wall', tile);
  }
  return null;
}

/** Is there no more than a little room left in the tanks? */
function tanksFull(world: World, config: GameConfig): boolean {
  const { objects, items } = config.battle;
  const free = (world.state.battle?.objects ?? []).reduce((sum, o) => {
    const volume = objects[o.def]?.tankVolume ?? 0;
    return volume === 0 ? sum : sum + volume - Object.entries(o.holds).reduce((n, [item, amount]) => n + amount * (items[item]?.volume ?? 0), 0);
  }, 0);
  return free < TANK_SPARE;
}

/** Is there less room in the racks together than one load takes? */
function racksFull(world: World, config: GameConfig): boolean {
  const { b, items, objects, goods } = { b: world.state.battle, ...config.battle };
  if (!b) return false;
  const volume = (tile: number): number => Object.entries(b.stock[String(tile)] ?? {}).reduce((sum, [item, n]) => sum + n * (items[item]?.volume ?? 0), 0);
  const free = b.objects.reduce((sum, o) => {
    const def = objects[o.def];
    return sum + (def && def.rackVolume > 0 && def.coolDraw === 0 ? def.rackVolume - volume(o.tile) : 0);
  }, 0);
  return free < goods.carryVolume;
}

/** All fuel aboard that its generator takes, in pieces of shale. */
function fuelAboard(b: BattleState, { battle }: GameConfig): number {
  return fuelsOf(b, battle).reduce((sum, item) => sum + total(b, item) * (battle.items[item]?.fuel ?? 0), 0);
}

/** What a building takes, a turret what its finished part is made of. */
function costOf({ battle }: GameConfig, def: string): Goods {
  return materials(battle, battle.structures[def]?.cost ?? battle.objects[def]?.cost ?? battle.day.crops[def]?.cost ?? {});
}

/** Pieces nobody has plans for yet. What has gone into a finished turret is not asked for again. */
export function spare(b: BattleState, { battle }: GameConfig, item: string): number {
  const cost: Goods = {};
  for (const j of b.jobs) for (const x of Object.keys(j.cost)) cost[x] = (cost[x] ?? 0) + (j.cost[x] ?? 0);
  for (const x of Object.keys(cost)) if (battle.items[x]?.piece) cost[x] = Math.max(0, (cost[x] ?? 0) - total(b, x));
  return total(b, item) - (materials(battle, cost)[item] ?? 0);
}

/** What all turrets would draw together, those that are planned too. */
export function drawOf(world: World, { battle }: GameConfig): number {
  const kinds = [...Object.values(world.state.map.mount), ...(world.state.battle?.jobs ?? [])].map((x) => x.def);
  return kinds.reduce((n, def) => n + (battle.weapons[def]?.draw ?? 0), 0);
}

/** The order that builds it now, or null while the goods do not reach or there is no place left. */
function purchase(world: World, config: GameConfig, buy: Buy, parts = false, kept: readonly number[] = [], seats?: Plan['seats'], paid = false): GameCommand | null {
  const b = world.state.battle;
  if (!b) return null;
  const { objects } = config.battle;
  const cost = costOf(config, buy);
  // Components are made for a plan that waits for them, once there is a workbench.
  const made = b.objects.flatMap((o) => (objects[o.def]?.device?.dishes ? [] : Object.keys(objects[o.def]?.device?.recipes ?? {})));
  if (!paid && Object.keys(cost).some((item) => !made.includes(item) && spare(b, config, item) < (cost[item] ?? 0))) return null;
  const seated = seats && config.battle.weapons[buy] ? seat(world, b, seats, config.battle.weapons) : null;
  if (seated !== null) return { type: 'build.place', def: buy, tile: seated, turned: false, flipped: false };
  const { map } = world.state;
  const spots = (parts && buy === 'materialRack' ? b.joined : [b.deck, ...b.joined]).flatMap((part) => (FLOORS[buy] ?? WALLS).map(([x, y, turned = false, flipped = false]) => ({ tile: (part.y + y) * map.width + part.x + x, turned, flipped })));
  const before = (x: { def: string; tile: number; turned: boolean; flipped: boolean }): number[] => {
    const front = objects[x.def] && frontOf(objects[x.def] as DeckObjectDef, x, map.width);
    return front ? [front.tile] : [];
  };
  const fronts = new Set([...b.objects, ...b.jobs.filter((j) => j.layer === 'object')].flatMap(before));
  const covered = new Set([...b.objects, ...b.jobs].flatMap((o) => (objects[o.def] ? footprint(objects[o.def] as DeckObjectDef, o.tile, o.turned, map.width) : [o.tile])).concat(Object.keys(b.crops).map(Number), kept));
  for (const { tile, turned, flipped } of spots) {
    if (b.jobs.some((j) => j.tile === tile)) continue;
    const thing = objects[buy];
    const taken = thing ? [...footprint(thing, tile, turned, map.width), ...before({ def: buy, tile, turned, flipped })].some((x) => covered.has(x) || fronts.has(x) || map.base[String(x)] !== undefined) : map.mount[String(tile)] !== undefined || map.base[String(tile)]?.wrecked !== false || map.base[String(tile)]?.door != null;
    if (!taken) return { type: 'build.place', def: buy, tile, turned, flipped };
  }
  return null;
}
