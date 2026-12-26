/**
 * Balance runs: bots play the game headless, to the end of the first dark era.
 *   node dist/tools/selfplay.mjs [games=100] [bots=sensible,noCook,noShale,overwork] [firstSeed=1] [start=beginning]
 *   Any argument `path=value` changes a number of the battle config for the run, e.g. raids.signal.perMonster=6.
 *   `all` instead of a list of bots runs every bot of tools/bots/battlebots.ts; start is `beginning` or `lastDay`.
 *   With `workers=2` it computes on that many threads at most.
 *   With `days=25` the bots play on to that day, and the report says how many are alive at the end of each day.
 *   With `raids=2` a game ends with its second raid.
 *   With `flame=2` the turret nearest to the side the second raid comes from is a flame turret from its alarm on: the
 *   same games as without it up to there.
 *   With `concrete=30` the walls of the last step cost that much steel in all instead of the config's; `pace=`, `fades=`
 *   and `signal=` (the signal at the start) are short for the numbers of the raids.
 *
 * In parts, to be added up: `from=1 seeds=15 out=a.json` plays these seeds (instead of [games] and [firstSeed]) and writes
 * the games to a file as well;
 *   node dist/tools/selfplay.mjs sum a.json b.json ...
 * prints the report of all of them together. The parts must have been run with the same options.
 *   Exits 1 when a raid got stuck or an otter or a monster stood idle in any game.
 *   node dist/tools/selfplay.mjs record <bot> <seed> <file.json> [start]
 *   writes one game as a record, to watch in the game ("Open record") or with tools/replay.ts.
 *
 * Goals (docs/OPEN_QUESTIONS.md, "Build 1"): the sensible bot lives through the first dark era in 60-80% of its games,
 * the one whose rig is off never, and those that only build turrets or only dig clearly less often.
 */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { START_CONFIGS, type GameConfig, type StartId } from '../src/config';
import { Recorder, hashWorld } from '../src/core';
import { createGameSim } from '../src/sim';
import { openHoles } from '../src/sim/battle/breach';
import { isOuterTile } from '../src/sim/battle/derive';
import { stepOf } from '../src/sim/battle/raise';
import { calendarTick, dutyOf, hourTicks, skyAt } from '../src/sim/battle/calendar';
import { readBattle } from '../src/sim/battle/battle';
import { beyond, deviceStatus, engineRate, readFuel, standingRate, tankLevel, tanksOf } from '../src/sim/battle/devices';
import { foodDays } from '../src/sim/battle/food';
import { IdleWatch, StuckWatch, checkFaults } from '../src/sim/battle/invariants';
import { total, volumeOf } from '../src/sim/battle/goods';
import { fillStores } from '../src/sim/battle/rounds';
import { isOutside } from '../src/sim/battle/outside';
import { onField, overField } from '../src/sim/battle/rig';
import { leftInField } from '../src/sim/battle/terrain';
import { hasWork } from '../src/sim/battle/mind';

import type { World } from '../src/core/types';
import type { BattleState, RaidRecord } from '../src/sim/battle/types';
import { BOTS, battleBot, type BotName } from './bots/battlebots';
import { ROOM } from './bots/grow';
import { WAIT_HOURS, Waits, type Wait } from './bench/waits';
import { Watchman, warnings } from './bench/watchman';
import { LEAVES } from './bots/leaves';

const option = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
/** Options that are not numbers of the battle config by their path. */
const OPTIONS = ['days', 'raids', 'flame', 'from', 'seeds', 'out', 'concrete', 'workers'];
const SHORT: Record<string, string> = { pace: 'raids.signal.pace', fades: 'raids.signal.fades', signal: 'start.signal' };
/** Raids the tables tell of one by one. */
const TOLD = 6;

/** End with this raid; 0 = play on. */
const LAST_RAID = Number(process.argv.find((a) => a.startsWith('raids='))?.slice(6) ?? 0);
/** At the alarm of this raid one turret becomes a flame turret; 0 = never. */
const FLAME_AT = Number(process.argv.find((a) => a.startsWith('flame='))?.slice(6) ?? 0);
/** Play on to the end of this day; 0 = only through the first dark era. */
let LAST_DAY = Number(process.argv.find((a) => a.startsWith('days='))?.slice(5) ?? 0);

/** Threads at most; 0 = as many as there are cores. */
const WORKERS = Number(process.argv.find((a) => a.startsWith('workers='))?.slice(8) ?? 0);

/** From this share on racks count as full. */
const NEARLY_FULL = 0.95;
/** Below this much there is no stone to speak of. */
const NO_STONE = 10;
/** What the table by day shows. */
const GOODS = ['stone', 'steel', 'ore', 'shale'] as const;

/** What was aboard when the warning came. */
interface Warning {
  shale: number;
  steel: number;
  turrets: number;
  mortars: number;
  wrecks: number;
  /** Hours of running on all fuel aboard, and days of food. */
  hours: number;
  food: number;
  /** Shale that is out of reach on the road, now and at most since the day before. */
  cut: number;
  cutMost: number;
}

/** How the otters fared: sums over otter-hours, looked at a few times an hour outside raids. */
interface Life {
  looks: number;
  /** Looks in working hours at otters that are not down, and at those of them with nothing to do. */
  work: number;
  idle: number;
  /** Looks at otters in a bed at any hour, those of them in working hours, and looks at otters that are down. */
  abed: number;
  abedAtWork: number;
  down: number;
  /** Looks in working hours at otters that carry goods to a rack. */
  hauling: number;
  /** Looks at otters that are out to dig or on their way back, and at those of them with the drill at a rock. */
  out: number;
  digging: number;
  /** Looks at the rig while the machine stands in the light, by what it says; and at it over a field. */
  rig: Record<string, number>;
  field: number;
  hunger: number;
  starving: number;
  malnutrition: number;
  exhaustion: number;
  wornOut: number;
  mood: number;
  /** Looks at each step of mood, from the lowest. */
  steps: number[];
  /** Days of food at each look, and looks at less than a day of it. */
  food: number;
  short: number;
  /** Looks at the whole machine: how full its racks are, how often they are as good as full, and the stone aboard. */
  racks: { looks: number; share: number; full: number; stone: number };
  /** The same, light and dark apart: working hours, those with nothing to do, looks, those with hardly any stone, and full racks that hold mostly ore or mostly stone. */
  parts: Record<'light' | 'dark', { work: number; idle: number; looks: number; noStone: number; oreFull: number; stoneFull: number }>;
  /** Sums of what is aboard, by day. */
  days: Record<number, Record<string, number>>;
  downs: Record<string, number>;
  meals: Record<string, number>;
  spoiled: number;
  worstMalnutrition: number;
  worstExhaustion: number;
}

/** What a game tells of its walls. */
interface Defence {
  /** At each alarm: outer tiles with a wall or door of each step, and last those that are open or in rubble. */
  alarms: number[][];
  /** Steel that went into walls and doors that were finished. */
  steel: number;
  /** Was a wall or door of the last step ever finished? */
  top: boolean;
}

/** What a base that grows is measured by (docs/orders/build-3-stage-2.md, 6). */
interface Growth {
  /** Day of each step, 0 = never. */
  tier: number;
  third: number;
  fourth: number;
  second: number;
  room: number;
  /** Looks at the machine in the light, and by the number of its modules: all, anchored over a field with any rig, the rigs on it then and all its rigs then; `by[n]` = looks with n rigs on a field. */
  field: Record<number, { looks: number; on: number; over: number; rigs: number; by: Record<number, number> }>;
  /** The same looks with a rig on a field, in the first light era. */
  firstEra: number;
  emptied: number;
  /** Hours of fuel aboard when a dark era came and when the light came, with the number of modules. */
  atDark: { modules: number; hours: number }[];
  atLight: { modules: number; hours: number }[];
  /** Goods in the walls and the door of the research room that stand at the end. */
  roomStone: number;
  roomSteel: number;
  /** At each alarm: the base then; `joined` = the first alarm after a module was joined. */
  alarms: { modules: number; tier: number; turrets: number; joined: boolean }[];
}

interface Game {
  /** Why this was no game (bench/watchman.ts); empty = it was one. */
  invalid: string[];
  /** Plans that nobody got on with although everything was there (bench/waits.ts). */
  waits: Wait[];
  defence: Defence;
  bot: BotName;
  growth: Growth;
  seed: number;
  survived: boolean;
  /** Why it ended, '' when it lived. */
  reason: string;
  day: number;
  warning: Warning | null;
  dug: Record<string, number>;
  spentSteel: number;
  /** Hours the machine could still have run when the light came. */
  fuelLeft: number;
  records: RaidRecord[];
  life: Life;
  /** Day the first module that was bought was joined, and the day all that were bought were closed; 0 = never. */
  joined: number;
  closed: number;
  /** Hours from the start until there was a closed place with the generator in it, and until there was a bed for each otter; 0 = never. */
  shut: number;
  beds: number;
  /** Ore aboard when each dark era came and when it went, and the steel made in between. */
  darks: { before: number; after: number; steel: number }[];
  /** Places stood at in each light era that ended, fuel in hours when the dark came, alarms with otters outside, and otters struck or brought down out there. */
  stops: number[];
  fuelAtDark: number[];
  /** How full the tanks were at each of those moments, 0-1, how many stood, and all the fuel aboard when the light came. */
  tanks: { share: number; count: number }[];
  shaleAfter: number[];
  alarmsOut: number;
  lateIn: number;
  struckOut: number;
  downOut: number;
  /** Day each project was done, components made by each day, steel aboard at its end, and pieces of better fuel made. */
  found: Record<string, number>;
  parts: Record<number, number>;
  steel: Record<number, number>;
  refined: number;
  /** Dark eras it lived through, and whether it was there after the first raid. */
  eras: number;
  raided: boolean;
  /** Turrets of any kind that stood at each alarm, and hours from the start until the first one was made; 0 = never. */
  armed: number[];
  firstGun: number;
  /** Day on which the first of each kind of turret stood, by its id. */
  stood: Record<string, number>;
  /** Turrets of any kind that stood at the end of each day, the day of the first component, and how many raids it has come through. */
  guns: Record<number, number>;
  firstPart: number;
  held: number;
  /** Raw pieces that the generator and the engine burnt by the end of each day, hours that the machine stood at a fuel field and hours without power by then, and how often the generator stopped. */
  power: { days: Record<number, { generator: number; engine: number; field: number; dead: number }>; stops: number };
  /** What the checks of every run found. */
  faults: string[];
  seconds: number;
}

/** For the comparison only, past all commands: the standing turret farthest toward the raid becomes a flame turret. */
function swapOne(world: World, b: BattleState, battle: GameConfig['battle']): void {
  const { map } = world.state;
  const { raid, deck } = b;
  if (!raid) return;
  const mid = (deck.size - 1) / 2;
  const toward = (key: string): number => ((Number(key) % map.width) - deck.x - mid) * raid.dirX + (Math.floor(Number(key) / map.width) - deck.y - mid) * raid.dirY;
  const [key] = Object.keys(map.mount).filter((k) => map.mount[k]?.def === 'turret' && !map.mount[k]?.wrecked).sort((p, q) => toward(q) - toward(p) || Number(p) - Number(q));
  const mount = key === undefined ? undefined : map.mount[key];
  if (!mount) return;
  mount.def = 'flame';
  // Loaded, as every turret is before the comparison begins.
  fillStores(battle, map.mount, b);
  map.rev++;
}

function play(bot: BotName, seed: number, config: GameConfig): Game {
  const sim = createGameSim(config);
  const world = sim.createWorld(seed);
  const act = battleBot(bot, config);
  const watchman = new Watchman(config, LEAVES(bot));
  const waits = new Waits(sim);
  const from = performance.now();
  const b = world.state.battle;
  if (!b) throw new Error('no battle');
  const count = (def: string): number => Object.values(world.state.map.mount).filter((m) => m.def === def && !m.wrecked).length;
  let warning: Warning | null = null;
  const stores = (): { hours: number; food: number } => {
    const g = readBattle(sim, world);
    const fuel = g && readFuel(g);
    return { hours: fuel ? fuel.store + fuel.elsewhere : 0, food: g ? foodDays(g) : 0 };
  };
  const day = config.battle.time.hoursPerDay * hourTicks(config);
  const limit = Math.max(config.battle.era.lightDays + config.battle.era.darkDays + 2, 1.5 * LAST_DAY) * day;
  const over = (): boolean => (LAST_RAID > 0 && b.records.length >= LAST_RAID && !b.raid ? true : LAST_DAY > 0 ? calendarTick(b, world.clock) >= LAST_DAY * day : b.era.survived > 0);
  const watch = new StuckWatch(config);
  const idle = new IdleWatch();
  const { day: rules } = config.battle;
  const life: Life = { looks: 0, work: 0, idle: 0, abed: 0, abedAtWork: 0, down: 0, hauling: 0, out: 0, digging: 0, rig: {}, field: 0, hunger: 0, starving: 0, malnutrition: 0, exhaustion: 0, wornOut: 0, mood: 0, steps: rules.mood.steps.map(() => 0), food: 0, short: 0, racks: { looks: 0, share: 0, full: 0, stone: 0 }, parts: { light: { work: 0, idle: 0, looks: 0, noStone: 0, oreFull: 0, stoneFull: 0 }, dark: { work: 0, idle: 0, looks: 0, noStone: 0, oreFull: 0, stoneFull: 0 } }, days: {}, downs: {}, meals: {}, spoiled: 0, worstMalnutrition: 0, worstExhaustion: 0 };
  const every = Math.round(hourTicks(config) / 6);
  let joined = 0;
  let closed = 0;
  // Whether the part it began with was ever closed is the bot's choice.
  const boughtShut = (): boolean => (world.state.battle?.joined ?? []).slice(config.battle.start.modules.length).every((m) => m.closed);
  let shut = 0;
  let beds = 0;
  let cutMost = 0;
  const cut = (): number => {
    const g = readBattle(sim, world);
    return g ? beyond(g, config.battle.fuel.item).amount : 0;
  };
  const growth: Growth = { tier: 0, third: 0, fourth: 0, second: 0, room: 0, field: {}, firstEra: 0, emptied: 0, atDark: [], atLight: [], roomStone: 0, roomSteel: 0, alarms: [] };
  const dayNow = (): number => skyAt(config, calendarTick(b, world.clock)).day;
  let justJoined = false;
  const look = (): void => {
    const { toDark } = skyAt(config, calendarTick(b, world.clock));
    if (toDark <= (config.battle.era.noticeHours + 1) * hourTicks(config)) cutMost = Math.max(cutMost, cut());
    const g = readBattle(sim, world);
    if (!g || b.raid || b.leverDown) return;
    const gone = world.clock.tick / hourTicks(config);
    if (shut === 0 && openHoles(g).length === 0) shut = gone;
    if (beds === 0 && b.objects.filter((o) => config.battle.objects[o.def]?.bed && !config.battle.objects[o.def]?.forPatients).length >= b.otters.length) beds = gone;
    const food = foodDays(g);
    const racks = b.objects.filter((o) => (config.battle.objects[o.def]?.rackVolume ?? 0) > 0);
    const held = racks.reduce((n, o) => n + volumeOf(config.battle, b.stock[String(o.tile)]), 0) / Math.max(1, racks.reduce((n, o) => n + (config.battle.objects[o.def]?.rackVolume ?? 0), 0));
    life.racks.looks++;
    life.racks.share += held;
    life.racks.full += held >= NEARLY_FULL ? 1 : 0;
    life.racks.stone += total(b, 'stone');
    const { day: today, dark } = skyAt(config, calendarTick(b, world.clock));
    const part = life.parts[dark ? 'dark' : 'light'];
    part.looks++;
    part.noStone += total(b, 'stone') - b.jobs.reduce((n, j) => n + (j.got.stone ?? 0), 0) < NO_STONE ? 1 : 0;
    const inRacks = (item: string): number => racks.reduce((n, o) => n + (b.stock[String(o.tile)]?.[item] ?? 0) * (config.battle.items[item]?.volume ?? 0), 0);
    const inAll = racks.reduce((n, o) => n + volumeOf(config.battle, b.stock[String(o.tile)]), 0);
    if (held >= NEARLY_FULL && 2 * inRacks('ore') > inAll) part.oreFull++;
    const byStone = held >= NEARLY_FULL && 2 * inRacks('stone') > inAll;
    if (byStone) part.stoneFull++;
    const sums = (life.days[today] ??= { looks: 0 });
    sums.looks = (sums.looks ?? 0) + 1;
    if (byStone) sums.stoneFull = (sums.stoneFull ?? 0) + 1;
    for (const item of GOODS) sums[item] = (sums[item] ?? 0) + total(b, item);
    const rigs = b.objects.filter((o) => config.battle.objects[o.def]?.onHull);
    const rig = rigs[0];
    if (growth.second === 0 && rigs.length > 1) growth.second = today;
    if (growth.room === 0 && g.d.rooms.some((r) => r.use === 'research')) growth.room = today;
    if (!dark) {
      const at = (growth.field[1 + b.joined.length] ??= { looks: 0, on: 0, over: 0, rigs: 0, by: {} });
      at.looks++;
      const over = b.travel.phase === 'anchored' ? rigs.filter((o) => overField(g, o)).length : 0;
      if (over > 0) {
        at.on++;
        at.over += over;
        at.rigs += rigs.length;
        at.by[over] = (at.by[over] ?? 0) + 1;
        if (b.era.survived === 0) growth.firstEra++;
      }
    }
    if (rig && !dark && b.travel.phase === 'anchored') {
      const status = deviceStatus(g, rig);
      life.rig[status] = (life.rig[status] ?? 0) + 1;
      life.field += onField(g) ? 1 : 0;
    }
    for (const o of b.otters) {
      life.looks++;
      if (!o.down && (o.dig || (isOutside(g, o) && (!o.haul || o.haul.to.at === 'tile')))) {
        life.out++;
        life.digging += o.dig && o.cost === 0 && o.y * g.d.width + o.x === o.post ? 1 : 0;
      }
      life.hunger += o.hunger;
      life.starving += o.hunger === 0 ? 1 : 0;
      life.malnutrition += o.malnutrition;
      life.exhaustion += o.exhaustion;
      life.wornOut += o.exhaustion >= rules.exhaustion.wornOutFrom ? 1 : 0;
      life.mood += o.mood;
      const step = rules.mood.steps.reduce((at, x, i) => (o.mood >= x.from ? i : at), 0);
      life.steps[step] = (life.steps[step] ?? 0) + 1;
      life.food += food;
      life.short += food < 1 ? 1 : 0;
      life.worstMalnutrition = Math.max(life.worstMalnutrition, o.malnutrition);
      life.worstExhaustion = Math.max(life.worstExhaustion, o.exhaustion);
      const working = dutyOf(config, calendarTick(b, world.clock), o) === 'work';
      const abed = !o.down && o.bed >= 0;
      life.down += o.down ? 1 : 0;
      life.abed += abed ? 1 : 0;
      life.abedAtWork += abed && working ? 1 : 0;
      sums.abedAtWork = (sums.abedAtWork ?? 0) + (abed && working ? 1 : 0);
      sums.down = (sums.down ?? 0) + (o.down ? 1 : 0);
      if (o.down || !working) continue;
      life.work++;
      life.hauling += o.haul?.to.at === 'tile' ? 1 : 0;
      const free = hasWork(o) || o.meal || o.care || o.bed >= 0 || o.asleep ? 0 : 1;
      life.idle += free;
      part.work++;
      part.idle += free;
      sums.work = (sums.work ?? 0) + 1;
      sums.idle = (sums.idle ?? 0) + free;
    }
  };
  const faults = new Set<string>();
  const found: Record<string, number> = {};
  const parts: Record<number, number> = {};
  const steel: Record<number, number> = {};
  const darks: Game['darks'] = [];
  const outside = { stops: [] as number[], fuelAtDark: [] as number[], tanks: [] as Game['tanks'], shaleAfter: [] as number[], alarmsOut: 0, lateIn: 0, struckOut: 0, downOut: 0 };
  let stops = 1;
  const armed: number[] = [];
  let firstGun = 0;
  const stood: Record<string, number> = {};
  const guns: Record<number, number> = {};
  let firstPart = 0;
  const isOut = (id: number): boolean => {
    const g = readBattle(sim, world);
    const o = b.otters.find((x) => x.id === id);
    return g !== null && o !== undefined && isOutside(g, o);
  };
  const { walls } = config.battle;
  const defence: Defence = { alarms: [], steel: 0, top: false };
  const outerNow = (): number[] => {
    const { width, base } = world.state.map;
    const out = Array.from({ length: walls.steps.length + 1 }, () => 0);
    for (const part of [b.deck, ...b.joined]) {
      for (let i = 0; i < b.deck.size * b.deck.size; i++) {
        const tile = (part.y + Math.floor(i / b.deck.size)) * width + part.x + (i % b.deck.size);
        if (!isOuterTile(b, width, tile)) continue;
        const what = base[String(tile)];
        const step = what && !what.wrecked ? stepOf(config.battle, what.def) : -1;
        const k = step < 0 ? walls.steps.length : step;
        out[k] = (out[k] ?? 0) + 1;
      }
    }
    return out;
  };
  const power: Game['power'] = { days: {}, stops: 0 };
  const burnt = { generator: 0, engine: 0, field: 0, dead: 0 };
  while (!world.over && !over() && world.clock.tick < limit) {
    const commands = act(world);
    // What the plans on walls had cost, before one of them is finished and off the list.
    const planned = b.jobs.filter((j) => j.layer === 'base' && j.kind !== 'demolish').map((j) => ({ kind: j.kind, tile: j.tile, steel: j.cost.steel ?? 0 }));
    const { events, rejected } = sim.step(world, commands);
    watchman.see(world, commands, rejected);
    waits.see(world);
    for (const e of events) {
      if (e.type === 'raid.alarm') defence.alarms.push(outerNow());
      else if (e.type === 'job.done') {
        const done = planned.find((j) => j.kind === e.kind && j.tile === e.tile);
        const step = stepOf(config.battle, world.state.map.base[String(e.tile)]?.def ?? '');
        if (!done || step < 0) continue;
        defence.steel += done.steel;
        if (step === walls.steps.length - 1) defence.top = true;
      }
    }
    const g = readBattle(sim, world);
    if (g) {
      burnt.generator += (b.fuel.running ? standingRate(g) : 0) / hourTicks(config);
      burnt.engine += (b.travel.phase === 'moving' ? engineRate(g) : 0) / hourTicks(config);
      burnt.field += (b.travel.phase === 'anchored' && onField(g) ? 1 : 0) / hourTicks(config);
      burnt.dead += (b.fuel.running ? 0 : 1) / hourTicks(config);
    }
    power.stops += events.filter((e) => e.type === 'generator.stopped').length;
    if (world.clock.tick % every === 0) {
      look();
      const today = skyAt(config, calendarTick(b, world.clock)).day;
      power.days[today] = { ...burnt };
      parts[today] = b.made.component ?? 0;
      steel[today] = total(b, 'steel');
      guns[today] = Object.values(world.state.map.mount).filter((m) => !m.wrecked).length;
      if (firstPart === 0 && (b.made.component ?? 0) > 0) firstPart = today;
    }
    for (const e of events) {
      if (e.type === 'era.dark') {
        outside.stops.push(stops);
        outside.fuelAtDark.push(stores().hours);
        const g = readBattle(sim, world);
        const levels = g ? tanksOf(g).map((o) => tankLevel(g, o)) : [];
        outside.tanks.push({ share: mean(levels), count: levels.length });
        stops = 0;
      } else if (e.type === 'travel.changed' && e.phase === 'anchored' && !b.era.dark) stops++;
      else if (e.type === 'device.made' && firstGun === 0 && config.battle.items[e.item]?.piece) firstGun = world.clock.tick / hourTicks(config);
      if (e.type === 'job.done') for (const { def } of Object.values(world.state.map.mount)) stood[def] ??= dayNow();
      if (e.type === 'raid.alarm' && b.records.length === FLAME_AT) swapOne(world, b, config.battle);
      if (e.type === 'raid.alarm') armed.push(Object.values(world.state.map.mount).filter((m) => !m.wrecked).length);
      if (e.type === 'raid.alarm') {
        growth.alarms.push({ modules: 1 + b.joined.length, tier: b.tier, turrets: armed.at(-1) ?? 0, joined: justJoined });
        justJoined = false;
      }
      if (e.type === 'generator.upgraded') growth.tier = dayNow();
      if (e.type === 'module.joined') {
        justJoined = true;
        if (b.joined.length === config.battle.start.modules.length + 1) growth.third = dayNow();
        else if (b.joined.length === config.battle.start.modules.length + 2) growth.fourth = dayNow();
      }
      if (e.type === 'era.dark') growth.atDark.push({ modules: 1 + b.joined.length, hours: stores().hours });
      if (e.type === 'era.light') growth.atLight.push({ modules: 1 + b.joined.length, hours: stores().hours });
      if (e.type === 'raid.alarm') outside.alarmsOut += b.otters.some((o) => isOut(o.id)) ? 1 : 0;
      else if (e.type === 'raid.contact') outside.lateIn += b.otters.filter((o) => isOut(o.id)).length;
      else if (e.type === 'otter.struck' && isOut(e.otter)) outside.struckOut++;
      if (e.type === 'otter.down' && isOut(e.otter)) outside.downOut++;
      if (e.type === 'research.done') found[e.project] = calendarTick(b, world.clock) / day + 1;
      if (e.type === 'era.dark') darks.push({ before: total(b, 'ore'), after: -1, steel: b.made.steel ?? 0 });
      const last = darks.at(-1);
      if (e.type === 'era.light') outside.shaleAfter.push(total(b, 'shale') + total(b, 'chemfuel') * (config.battle.items.chemfuel?.fuel ?? 0));
      if (e.type === 'era.light' && last) Object.assign(last, { after: total(b, 'ore'), steel: (b.made.steel ?? 0) - last.steel });
      if (e.type === 'otter.down') life.downs[e.cause] = (life.downs[e.cause] ?? 0) + 1;
      else if (e.type === 'otter.ate') life.meals[e.item] = (life.meals[e.item] ?? 0) + 1;
      else if (e.type === 'food.spoiled') life.spoiled += e.amount;
      else if (e.type === 'module.joined') {
        joined = skyAt(config, calendarTick(b, world.clock)).day;
        if (boughtShut()) closed = joined;
      } else if (e.type === 'module.closed' && joined > 0 && closed === 0 && boughtShut()) closed = skyAt(config, calendarTick(b, world.clock)).day;
    }
    for (const fault of [...checkFaults(events), ...watch.check(world)]) faults.add(fault);
    const seen = world.clock.tick % config.tickRate === 0 ? readBattle(sim, world) : null;
    if (seen) for (const fault of idle.check(seen)) faults.add(fault);
    // The first one only: the second comes ten days later, with a base of another size.
    if (warning || !events.some((e) => e.type === 'era.warning')) continue;
    warning = {
      shale: total(b, 'shale'),
      steel: total(b, 'steel'),
      turrets: count('turret'),
      mortars: count('mortar'),
      wrecks: Object.values(world.state.map.base).filter((x) => x.wrecked).length,
      ...stores(),
      cut: cut(),
      cutMost,
    };
    cutMost = 0;
  }
  // Whoever is swallowed was told before: by then the reading had fallen short of the light.
  if (world.over?.reason === 'battle.lose.swallowed' && (outside.fuelAtDark.at(-1) ?? 0) >= config.battle.era.darkDays * config.battle.time.hoursPerDay) faults.add(`swallowed although ${(outside.fuelAtDark.at(-1) ?? 0).toFixed(0)} hours of fuel were shown when the dark began`);
  growth.emptied = Object.keys(b.land.pumped).filter((key) => leftInField(config.battle, b, key) <= 0).length;
  for (const [def, x, y] of ROOM) {
    const stands = world.state.map.base[String((b.deck.y + y) * world.state.map.width + b.deck.x + x)];
    if (stands?.def !== def || !bot.startsWith('grower')) continue;
    growth.roomStone += config.battle.structures[def]?.cost.stone ?? 0;
    growth.roomSteel += config.battle.structures[def]?.cost.steel ?? 0;
  }
  return {
    invalid: watchman.verdict(),
    waits: waits.list,
    defence,
    bot,
    growth,
    seed,
    survived: b.era.survived > 0,
    reason: world.over?.reason ?? (b.era.survived > 0 ? '' : 'time'),
    day: skyAt(config, calendarTick(b, world.clock)).day,
    warning,
    dug: b.dug,
    spentSteel: b.used.steel ?? 0,
    fuelLeft: stores().hours,
    records: b.records,
    life,
    joined,
    closed,
    shut,
    beds,
    darks: darks.filter((x) => x.after >= 0),
    ...outside,
    found,
    parts,
    steel,
    refined: b.made.chemfuel ?? 0,
    eras: b.era.survived,
    raided: b.records.length > 1 || (b.records.length === 1 && b.raid === null && !world.over),
    armed,
    firstGun,
    stood,
    guns,
    firstPart,
    held: b.records.length - (b.raid || world.over ? 1 : 0),
    power,
    faults: [...faults],
    seconds: (performance.now() - from) / 1000,
  };
}

const mean = (xs: number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, x) => a + x, 0) / xs.length);
/** Where the true share lies with 95% certainty when `hits` of `n` came out (Wilson). */
const interval = (hits: number, n: number): [number, number] => {
  const z = 1.96;
  const p = hits / n;
  const middle = p + (z * z) / (2 * n);
  const wide = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(middle - wide) / (1 + (z * z) / n), (middle + wide) / (1 + (z * z) / n)];
};
const percent = (x: number): string => `${(100 * x).toFixed(0)}%`;
const spread = (xs: number[]): string => {
  const s = [...xs].sort((a, b) => a - b);
  const at = (q: number): string => (s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0).toFixed(0);
  return s.length === 0 ? '-' : `${mean(xs).toFixed(0)} (${at(0.1)}-${at(0.9)})`;
};

/** What the growth of the base and its raids are measured by when a rule changes how much a crew gets done. */
function paceOf(games: Game[]): void {
  const came = (n: number): Game[] => games.filter((g) => g.records.length >= n);
  const held = [1, 2, 3, 4, 5].map((n) => `${n}: ${games.filter((g) => g.held >= n).length} of ${came(n).length}`);
  const walls = (n: number): string => mean(came(n).map((g) => g.records[n - 1]?.wallsWrecked ?? 0)).toFixed(1);
  const on = (day: number): string => mean(games.flatMap((g) => g.guns[day] ?? [])).toFixed(1);
  const days = (xs: number[]): string => `${mean(xs.filter((x) => x > 0)).toFixed(1)} (${xs.filter((x) => x > 0).length})`;
  console.log(`  raids held         ${held.join(', ')}; walls lost in the first ${walls(1)}, in the second ${walls(2)}`);
  console.log(`  turrets            day 4: ${on(4)}, day 8: ${on(8)}, day 12: ${on(12)}`);
  console.log(`  day of             the first component ${days(games.map((g) => g.firstPart))}, refinery ${days(games.map((g) => g.found.refinery ?? 0))}, mortar ${days(games.map((g) => g.found.mortar ?? 0))}, grow lights ${days(games.map((g) => g.found.growLights ?? 0))} (games)`);
}

/** The middle one, and from the least to the most. */
const median = (xs: number[]): string => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = ((s[(s.length - 1) >> 1] ?? 0) + (s[s.length >> 1] ?? 0)) / 2;
  return s.length === 0 ? '-' : `${mid} (${s[0]}-${s[s.length - 1]})`;
};

/** The readings of a base that grows. */
function reportGrowth(games: Game[], config: GameConfig): void {
  const n = games.length;
  const reached = (name: string, of: (x: Growth) => number): void => {
    const days = games.map((g) => of(g.growth)).filter((d) => d > 0);
    console.log(`  ${name.padEnd(19)}in ${percent(days.length / n)} of the games, on day ${median(days)}`);
  };
  reached('generator tier 2', (x) => x.tier);
  reached('third module', (x) => x.third);
  reached('fourth module', (x) => x.fourth);
  reached('second rig', (x) => x.second);
  reached('research room', (x) => x.room);
  const day = config.battle.time.hoursPerDay * 6;
  console.log(`  first light era    ${(mean(games.map((g) => g.growth.firstEra)) / day).toFixed(1)} of ${config.battle.era.lightDays} light days with a rig on a field (${median(games.map((g) => Math.round((10 * g.growth.firstEra) / day) / 10))})`);
  for (const modules of [...new Set(games.flatMap((g) => Object.keys(g.growth.field)))].map(Number).sort((a, b) => a - b)) {
    const at = games.flatMap((g) => (g.growth.field[modules] ? [g.growth.field[modules]] : []));
    const sum = (of: (x: Growth['field'][number]) => number): number => at.reduce((s, x) => s + of(x), 0);
    const by = [...new Set(at.flatMap((x) => Object.keys(x.by)))].sort().map((k) => `${k}: ${percent(sum((x) => x.by[Number(k)] ?? 0) / Math.max(1, sum((x) => x.on)))}`);
    console.log(`  ${modules} modules in light `.padEnd(21) + `on a field ${percent(sum((x) => x.on) / Math.max(1, sum((x) => x.looks)))} of the time; while on one, ${percent(sum((x) => x.over) / Math.max(1, sum((x) => x.rigs)))} of the rigs stand on it (rigs on a field: ${by.join(', ') || '-'}); ${(sum((x) => x.looks) / day / n).toFixed(1)} light days a game`);
  }
  console.log(`  fields emptied     ${(mean(games.map((g) => g.growth.emptied))).toFixed(1)} a game`);
  for (const [name, of] of [['fuel into the dark', (x: Growth) => x.atDark], ['fuel at the light', (x: Growth) => x.atLight]] as const) {
    const all = games.flatMap((g) => of(g.growth));
    const sizes = [...new Set(all.map((x) => x.modules))].sort((a, b) => a - b);
    if (sizes.length > 0) console.log(`  ${name.padEnd(19)}${sizes.map((m) => `${m} modules: ${spread(all.filter((x) => x.modules === m).map((x) => x.hours))} h (${all.filter((x) => x.modules === m).length})`).join(', ')}`);
  }
  if (games.some((g) => g.growth.roomStone > 0)) console.log(`  room walls         ${mean(games.map((g) => g.growth.roomStone)).toFixed(0)} stone and ${mean(games.map((g) => g.growth.roomSteel)).toFixed(1)} steel a game`);
  // The raid that ended a game is its last record, and never cleared.
  const raids = games.flatMap((g) => g.records.flatMap((r, i) => (g.growth.alarms[i] ? [{ n: i, record: r, ...g.growth.alarms[i], fell: g.reason !== '' && i === g.records.length - 1 && r.clearTick < 0 }] : [])));
  const after = raids.filter((r) => r.joined);
  if (after.length > 0) console.log(`  raid after a module ${after.length} raids, the base fell in ${after.filter((r) => r.fell).length}; ${mean(after.map((r) => r.turrets)).toFixed(1)} turrets at the alarm`);
  for (const [name, grown] of [['4 modules, tier 2', true], ['smaller bases', false]] as const) {
    const rs = raids.filter((r) => r.n >= 2 && (r.modules >= 4 && r.tier >= 2) === grown);
    if (rs.length > 0) console.log(`  raid 3 on, ${name}: ${rs.length} raids, held ${percent(rs.filter((r) => !r.fell).length / rs.length)}; walls ${mean(rs.map((r) => r.record.wallsWrecked)).toFixed(1)}, turrets ${mean(rs.map((r) => r.record.turretsWrecked)).toFixed(1)}, otters down ${mean(rs.map((r) => r.record.downed.length)).toFixed(1)}, against ${mean(rs.map((r) => r.turrets)).toFixed(1)} turrets`);
  }
}

function report(bot: BotName, games: Game[], config: GameConfig): void {
  const lived = games.filter((g) => g.survived);
  console.log(`\n${bot}: lives through the first dark era in ${percent(lived.length / games.length)} of ${games.length} games`);
  const why: Record<string, number> = {};
  for (const g of games) if (g.reason) why[`${g.reason} on day ${g.day}`] = (why[`${g.reason} on day ${g.day}`] ?? 0) + 1;
  if (Object.keys(why).length > 0) console.log(`  lost               ${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join(', ')}`);
  if (LAST_DAY > 0) {
    const alive = (day: number): number => games.filter((g) => !g.reason || g.day > day).length;
    console.log(`  alive after day    ${Array.from({ length: LAST_DAY }, (_, i) => `${i + 1}: ${alive(i + 1)}`).join(', ')}`);
  }
  paceOf(games);
  for (const g of games) for (const fault of g.faults) console.log(`  FAULT seed ${g.seed}: ${fault}`);
  const w = games.flatMap((g) => (g.warning ? [g.warning] : []));
  if (w.length > 0) {
    console.log(`  at the warning     ${w.length} games: shale ${spread(w.map((x) => x.shale))} = ${spread(w.map((x) => x.hours))} hours, food for ${mean(w.map((x) => x.food)).toFixed(1)} days (least ${Math.min(...w.map((x) => x.food)).toFixed(1)}), steel ${spread(w.map((x) => x.steel))}, turrets ${mean(w.map((x) => x.turrets)).toFixed(1)}, mortars ${mean(w.map((x) => x.mortars)).toFixed(1)}, broken walls ${mean(w.map((x) => x.wrecks)).toFixed(1)}; shale out of reach on the road ${spread(w.map((x) => x.cut))}, the day before ${spread(w.map((x) => x.cutMost))}`);
  }
  if (lived.length > 0) console.log(`  fuel at the light  ${spread(lived.map((g) => g.fuelLeft))} hours`);
  const byDay = (day: number): string => {
    const at = games.flatMap((g) => g.power.days[day] ?? []);
    return `day ${day} (${at.length} games): generator ${spread(at.map((x) => x.generator))}, driving ${spread(at.map((x) => x.engine))}, hours at a field ${spread(at.map((x) => x.field))}, without power ${mean(at.map((x) => x.dead)).toFixed(1)} h`;
  };
  for (const day of [8, 16, 24, 25, 28, 29, 32, 33]) if (games.some((g) => g.power.days[day])) console.log(`  fuel burnt by      ${byDay(day)}`);
  console.log(`  generator stopped  ${mean(games.map((g) => g.power.stops)).toFixed(1)} times a game, in ${games.filter((g) => g.power.stops > 0).length} of ${games.length} games`);
  console.log(`  dug                shale ${mean(games.map((g) => g.dug.shale ?? 0)).toFixed(0)}, ore ${mean(games.map((g) => g.dug.ore ?? 0)).toFixed(0)}; steel used ${mean(games.map((g) => g.spentSteel)).toFixed(0)}`);
  const sum = (of: (x: Life) => number): number => games.reduce((n, g) => n + of(g.life), 0);
  const share = (of: (x: Life) => number, all: (x: Life) => number = (x) => x.looks): string => `${((100 * sum(of)) / Math.max(1, sum(all))).toFixed(1)}%`;
  const average = (of: (x: Life) => number): string => (sum(of) / Math.max(1, sum((x) => x.looks))).toFixed(1);
  const counts = (of: (x: Life) => Record<string, number>): string => [...new Set(games.flatMap((g) => Object.keys(of(g.life))))].map((k) => `${k} ${(sum((x) => of(x)[k] ?? 0) / games.length).toFixed(1)}`).join(', ');
  console.log(`  working hours      nothing to do ${share((x) => x.idle, (x) => x.work)}, carrying to racks ${share((x) => x.hauling, (x) => x.work)}`);
  const rig = (x: Life): number => Object.values(x.rig).reduce((n, k) => n + k, 0);
  console.log(`  out to dig         ${share((x) => x.out)} of all otter time; of it on the way ${share((x) => x.out - x.digging, (x) => x.out)}`);
  console.log(`  rig while standing ${[...new Set(games.flatMap((g) => Object.keys(g.life.rig)))].sort().map((k) => `${k} ${share((x) => x.rig[k] ?? 0, rig)}`).join(', ')}; over a field ${share((x) => x.field, rig)}`);
  console.log(`  stops a light era  ${spread(games.flatMap((g) => g.stops))}; fuel when the dark came ${spread(games.flatMap((g) => g.fuelAtDark))} hours`);
  console.log(`  raids              ${games.reduce((n, g) => n + g.records.length, 0)}, with otters outside at the alarm ${games.reduce((n, g) => n + g.alarmsOut, 0)}; still outside at the first strike ${games.reduce((n, g) => n + g.lateIn, 0)} otters, struck out there ${games.reduce((n, g) => n + g.struckOut, 0)} times, brought down ${games.reduce((n, g) => n + g.downOut, 0)}`);
  const rack = (of: (x: Life['racks']) => number): number => sum((x) => of(x.racks)) / Math.max(1, sum((x) => x.racks.looks));
  console.log(`  racks              ${percent(rack((x) => x.share))} full on average, as good as full ${(100 * rack((x) => x.full)).toFixed(1)}% of the time; ${rack((x) => x.stone).toFixed(0)} stone aboard on average`);
  const part = (of: (x: Life['parts']['light']) => number, all: (x: Life['parts']['light']) => number, when: 'light' | 'dark'): string => share((x) => of(x.parts[when]), (x) => all(x.parts[when]));
  const both = (of: (x: Life['parts']['light']) => number, all: (x: Life['parts']['light']) => number): string => `${part(of, all, 'light')} in the light, ${part(of, all, 'dark')} in the dark`;
  console.log(`  nothing to do      ${both((x) => x.idle, (x) => x.work)}`);
  console.log(`  no stone (< ${NO_STONE})    ${both((x) => x.noStone, (x) => x.looks)}, without what lies at plans`);
  console.log(`  racks full of ore  ${both((x) => x.oreFull, (x) => x.looks)}`);
  console.log(`  racks full of stone ${both((x) => x.stoneFull, (x) => x.looks)}`);
  const tanks = games.flatMap((g) => g.tanks.slice(0, 1));
  if (tanks.length > 0) console.log(`  first dark         ${tanks.length} games: ${mean(tanks.map((x) => x.count)).toFixed(1)} tanks, ${spread(tanks.map((x) => 100 * x.share))}% full when it came; shale left after it ${spread(games.flatMap((g) => g.shaleAfter.slice(0, 1)))}`);
  const darks = games.flatMap((g) => g.darks);
  if (darks.length > 0) console.log(`  in the dark        ${darks.length} eras lived through: ore ${spread(darks.map((x) => x.before))} when it came, ${spread(darks.map((x) => x.after))} when it went; steel made ${spread(darks.map((x) => x.steel))}`);
  console.log(`  aboard by day      ${GOODS.join(' / ')}; nothing to do; racks full of stone`);
  const last = Math.max(...games.flatMap((g) => Object.keys(g.life.days).map(Number)));
  for (let day = 1; day <= last; day++) {
    const looks = sum((x) => x.days[day]?.looks ?? 0);
    if (looks > 0) console.log(`    day ${String(day).padStart(2)}           ${GOODS.map((item) => (sum((x) => x.days[day]?.[item] ?? 0) / looks).toFixed(0).padStart(4)).join(' / ')}; ${percent(sum((x) => x.days[day]?.idle ?? 0) / Math.max(1, sum((x) => x.days[day]?.work ?? 0)))}; ${percent(sum((x) => x.days[day]?.stoneFull ?? 0) / looks)}`);
  }
  const lives = games.reduce((n, g) => n + g.day, 0);
  console.log(`  dug a day          ${Object.keys(games[0]?.dug ?? {}).sort().map((k) => `${k} ${(games.reduce((n, g) => n + (g.dug[k] ?? 0), 0) / lives).toFixed(1)}`).join(', ')}`);
  console.log(`  hunger             mean ${average((x) => x.hunger)}, at 0 ${share((x) => x.starving)} of the time; malnutrition mean ${share((x) => x.malnutrition)}, worst ${spread(games.map((g) => 100 * g.life.worstMalnutrition))}%`);
  console.log(`  exhaustion         mean ${share((x) => x.exhaustion)}, worst ${spread(games.map((g) => 100 * g.life.worstExhaustion))}%, worn out ${share((x) => x.wornOut)} of the time`);
  const aDay = (f: (x: Life) => number): string => ((config.battle.time.hoursPerDay * games.reduce((n, g) => n + f(g.life), 0)) / games.reduce((n, g) => n + g.life.looks, 0)).toFixed(1);
  console.log(`  in bed             ${aDay((x) => x.abed)} h a day for each otter, ${aDay((x) => x.abedAtWork)} of them in working hours; down ${aDay((x) => x.down)} h a day`);
  console.log(`  mood               mean ${average((x) => x.mood)}; from listless to thrilled ${(games[0]?.life.steps ?? []).map((_, i) => share((x) => x.steps[i] ?? 0)).join(', ')}`);
  console.log(`  food               ${average((x) => x.food)} days on average, under one day ${share((x) => x.short)} of the time; eaten a game: ${counts((x) => x.meals)}; spoiled ${(sum((x) => x.spoiled) / games.length).toFixed(1)}`);
  console.log(`  down a game        ${counts((x) => x.downs) || 'nobody'}`);
  const base = games.filter((g) => g.shut > 0);
  console.log(`  start closed       in ${percent(base.length / games.length)} of the games, after ${mean(base.map((g) => g.shut)).toFixed(1)} hours (longest ${Math.max(0, ...base.map((g) => g.shut)).toFixed(1)}); a bed for each after ${mean(games.filter((g) => g.beds > 0).map((g) => g.beds)).toFixed(1)}`);
  for (const project of [...new Set(games.flatMap((g) => Object.keys(g.found)))]) {
    const days = games.flatMap((g) => (g.found[project] === undefined ? [] : [g.found[project]]));
    console.log(`  researched         ${project} in ${days.length} of ${games.length} games, on day ${mean(days).toFixed(1)} (${Math.min(...days).toFixed(1)}-${Math.max(...days).toFixed(1)})`);
  }
  for (const day of [5, 10, 20]) {
    const there = games.filter((g) => g.parts[day] !== undefined);
    if (there.length > 0) console.log(`  by day ${String(day).padStart(2)}          ${there.length} games: components made ${spread(there.map((g) => g.parts[day] ?? 0))}, steel aboard ${spread(there.map((g) => g.steel[day] ?? 0))}`);
  }
  if (games.some((g) => g.refined > 0)) console.log(`  refined            ${spread(games.map((g) => g.refined))} pieces a game`);
  for (const n of [0, 1]) {
    const hours = games.flatMap((g) => (g.fuelAtDark[n] === undefined ? [] : [g.fuelAtDark[n]]));
    if (hours.length > 0) console.log(`  departure ${n + 1}        ${hours.length} games: ${spread(hours)} hours of fuel`);
  }
  console.log(`  lived through      the first raid ${games.filter((g) => g.raided).length}, the first dark era ${games.filter((g) => g.eras > 0).length}, the second ${games.filter((g) => g.eras > 1).length} of ${games.length} games`);
  const joined = games.filter((g) => g.joined > 0);
  const closed = games.filter((g) => g.closed > 0);
  console.log(`  bought module      joined in ${percent(joined.length / games.length)} of the games on day ${spread(joined.map((g) => g.joined))}, closed in ${percent(closed.length / games.length)} on day ${spread(closed.map((g) => g.closed))}`);
  if (LAST_DAY > 0) {
    const [low, high] = interval(games.filter((g) => !g.reason).length, games.length);
    console.log(`  alive at the end   ${games.filter((g) => !g.reason).length} of ${games.length}, 95% sure between ${percent(low)} and ${percent(high)}`);
  }
  const all = games.flatMap((g) => g.records);
  const each = (of: (r: RaidRecord) => number): string => mean(all.map(of)).toFixed(2);
  console.log(`  lost a raid        walls ${each((r) => r.wallsWrecked)}, turrets ${each((r) => r.turretsWrecked)}, otters down ${each((r) => r.downed.length)} (${all.length} raids, ${(all.length / games.length).toFixed(1)} a game)`);
  const guns = games.filter((g) => g.firstGun > 0).map((g) => g.firstGun);
  if (guns.length > 0) console.log(`  first turret made  in ${guns.length} of ${games.length} games, after ${mean(guns).toFixed(1)} hours (${Math.min(...guns).toFixed(1)}-${Math.max(...guns).toFixed(1)})`);
  for (const def of [...new Set(games.flatMap((g) => Object.keys(g.stood)))]) {
    const days = games.flatMap((g) => g.stood[def] ?? []);
    const after = games.flatMap((g) => g.records.filter((r) => r.day > (g.stood[def] ?? Infinity)));
    console.log(`  first ${def}`.padEnd(21) + `stood in ${days.length} of ${games.length} games, on day ${mean(days).toFixed(1)} (${Math.min(...days).toFixed(1)}-${Math.max(...days).toFixed(1)}); of the kills after it ${percent(after.reduce((n, r) => n + (r.kills[def] ?? 0), 0) / Math.max(1, after.reduce((n, r) => n + Object.values(r.kills).reduce((x, y) => x + y, 0), 0)))}`);
  }
  for (const n of Array.from({ length: TOLD }, (_, i) => i)) {
    const met = games.filter((g) => g.records[n]);
    if (met.length === 0) continue;
    // A raid that the last record of a lost game tells of was the one that ended it.
    const held = met.filter((g) => g.records.length > n + 1 || !g.reason || g.records[n]?.clearTick !== -1);
    const rs = met.map((g) => g.records[n] as RaidRecord);
    console.log(`  raid ${n + 1}`.padEnd(21) + `held in ${held.length} of ${met.length} games, on day ${mean(rs.map((r) => r.day)).toFixed(1)}; ${spread(rs.map((r) => r.count))} monsters against ${mean(met.map((g) => g.armed[n] ?? 0)).toFixed(1)} turrets; walls ${mean(rs.map((r) => r.wallsWrecked)).toFixed(1)}, turrets ${mean(rs.map((r) => r.turretsWrecked)).toFixed(1)}, otters down ${mean(rs.map((r) => r.downed.length)).toFixed(1)}; no wall or turret lost in ${rs.filter((r) => r.wallsWrecked + r.turretsWrecked === 0).length}`);
  }
  const days = [...new Set(games.flatMap((g) => g.records.map((r) => r.day)))].sort((a, b) => a - b);
  for (const day of days) {
    const rs = games.flatMap((g) => g.records.filter((r) => r.day === day));
    console.log(
      `  raids on day ${day}`.padEnd(21) +
        `${rs.length} with ${spread(rs.map((r) => r.count))} monsters; walls ${mean(rs.map((r) => r.wallsWrecked)).toFixed(1)}, turrets ${mean(rs.map((r) => r.turretsWrecked)).toFixed(1)}, otters down ${mean(rs.map((r) => r.downed.length)).toFixed(1)}, not cleared ${rs.filter((r) => r.clearTick < 0).length}`,
    );
  }
  reportDefence(games);
  reportGrowth(games, config);
  console.log(`  computing          ${mean(games.map((g) => g.seconds)).toFixed(1)} s a game, ${(mean(games.map((g) => g.seconds / g.day)) * 1000).toFixed(0)} ms a day`);
}

/** One row a raid: what the walls were at its alarm. */
function reportDefence(games: Game[]): void {
  const one = (xs: number[]): string => mean(xs).toFixed(1);
  console.log(`  steel on walls     ${spread(games.map((g) => g.defence.steel))} a game; a wall of the last step was built in ${percent(games.filter((g) => g.defence.top).length / games.length)} of the games (${games.filter((g) => g.defence.top).length} of ${games.length})`);
  console.log('  defence by raid    met, held; walls / turrets lost; otters down; outer tiles of step 1, 2, 3 and open');
  for (let n = 0; n < TOLD; n++) {
    const met = games.filter((g) => g.records[n]);
    if (met.length === 0) continue;
    const held = met.filter((g) => g.records.length > n + 1 || !g.reason || g.records[n]?.clearTick !== -1).length;
    const rs = met.map((g) => g.records[n] as RaidRecord);
    const tiles = (met[0]?.defence.alarms[n] ?? []).map((_, k) => one(met.map((g) => g.defence.alarms[n]?.[k] ?? 0)));
    console.log(
      `    raid ${n + 1}           ${met.length}, ${held}; ${one(rs.map((r) => r.wallsWrecked))} / ${one(rs.map((r) => r.turretsWrecked))}; ${one(rs.map((r) => r.downed.length))}; ${tiles.join(', ')}`,
    );
  }
}

const args = process.argv.slice(2).filter((a) => !a.includes('='));
const changes = process.argv.slice(2).filter((a) => a.includes('=') && !OPTIONS.includes(a.split('=')[0] ?? ''));

function configOf(start: string | undefined): GameConfig {
  const found = START_CONFIGS[(start ?? 'beginning') as StartId];
  if (!found) throw new Error(`unknown start '${start}' (${Object.keys(START_CONFIGS).join(', ')})`);
  const config = structuredClone(found);
  for (const change of changes) {
    const [name = '', value] = change.split('=');
    const path = SHORT[name] ?? name;
    const keys = path.split('.');
    const last = keys.pop() ?? '';
    let at = config.battle as unknown as Record<string, unknown>;
    for (const key of keys) at = at[key] as Record<string, unknown>;
    if (typeof at?.[last] !== 'number') throw new Error(`no number at '${path}'`);
    at[last] = Number(value);
  }
  if (option('concrete') !== undefined) priceTop(config, Number(option('concrete')));
  return config;
}

/** The walls and doors of the last step cost `steel` in all; the records of the buildings were worked out from the list. */
function priceTop({ battle }: GameConfig, steel: number): void {
  const top = battle.walls.steps.at(-1);
  const more = steel - (battle.structures[top?.wall ?? '']?.cost.steel ?? 0);
  if (!top || !Number.isInteger(steel) || (top.adds.steel ?? 0) + more < 0) throw new Error(`concrete=${steel}: not a price`);
  top.adds.steel = (top.adds.steel ?? 0) + more;
  for (const def of [top.wall, top.door]) {
    const cost = battle.structures[def]?.cost;
    if (cost) cost.steel = (cost.steel ?? 0) + more;
  }
}

function record(bot: BotName, seed: number, file: string, start: string | undefined): void {
  if (!BOTS.includes(bot) || !Number.isInteger(seed) || !file) throw new Error('record <bot> <seed> <file.json> [start]');
  const config = configOf(start);
  const sim = createGameSim(config);
  const world = sim.createWorld(seed);
  const recorder = new Recorder(sim, world);
  const act = battleBot(bot, config);
  while (!world.over && world.state.battle?.era.survived === 0) recorder.step(act(world));
  writeFileSync(file, JSON.stringify({ ...recorder.log, endHash: hashWorld(world) }));
  console.log(`${bot} ${seed}: ${world.over?.reason ?? 'lived'} -> ${file}`);
}

interface Task {
  bot: BotName;
  seed: number;
  start: string | undefined;
}

async function main(): Promise<void> {
  if (args[0] === 'record') return record(args[1] as BotName, Number(args[2]), args[3] ?? '', args[4]);
  if (args[0] === 'sum') return sum(args.slice(1));
  // With `seeds=` or `from=` the two numbers are not given by their places: the bots come first then.
  const named = option('seeds') !== undefined || option('from') !== undefined;
  const words = named && !/^\d+$/.test(args[0] ?? '') ? ['', args[0], '', args[1]] : args;
  const games = Number(option('seeds') ?? (words[0] || 100));
  const list = words[1] ?? 'sensible,noCook,noShale,overwork';
  const first = Number(option('from') ?? (words[2] || 1));
  const start = words[3];
  const config = configOf(start);
  const bots = list === 'all' ? [...BOTS] : (list.split(',') as BotName[]);
  for (const bot of bots) if (!BOTS.includes(bot)) throw new Error(`unknown bot '${bot}' (${BOTS.join(', ')})`);
  const queue: Task[] = bots.flatMap((bot) => Array.from({ length: games }, (_, i) => ({ bot, seed: first + i, start })));
  const done: Game[] = [];
  const workers = Math.min(WORKERS || availableParallelism(), queue.length);
  await Promise.all(
    Array.from({ length: workers }, (_, k) => {
      const mine = queue.filter((_, i) => i % workers === k);
      return new Promise<void>((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: mine, argv: process.argv.slice(2) });
        worker.on('message', (g: Game) => done.push(g));
        worker.on('error', reject);
        worker.on('exit', () => resolve());
      });
    }),
  );
  if (done.length !== queue.length) throw new Error(`${queue.length - done.length} games did not finish`);
  const out = option('out');
  if (out) writeFileSync(out, JSON.stringify({ lastDay: LAST_DAY, games: done }));
  tell(bots, done, config);
}

function tell(bots: readonly BotName[], done: Game[], config: GameConfig): void {
  if (done.some((g) => g.faults.length > 0)) process.exitCode = 1;
  // Before everything else: whose numbers are none.
  for (const bot of bots) for (const line of warnings(bot, done.filter((g) => g.bot === bot).map((g) => g.invalid ?? []))) console.log(line);
  for (const bot of bots) {
    const games = done.filter((g) => g.bot === bot);
    const all = games.flatMap((g) => (g.waits ?? []).map((w) => ({ ...w, seed: g.seed }))).sort((p, q) => q.hours - p.hours);
    if (all.length === 0) continue;
    console.log(`STALLED PLANS: ${bot}, ${new Set(all.map((w) => w.seed)).size} of ${games.length} games, ${all.length} plans waited more than ${WAIT_HOURS} hours of work with everything there. The longest:`);
    for (const w of all.slice(0, 5)) console.log(`  seed ${w.seed}, day ${w.day}: ${w.def}, ${w.hours} h${w.open ? ' and still waiting at the end' : ''} (${w.why})`);
  }
  for (const bot of bots) if (LEAVES(bot).length > 0) console.log(`${bot} does without, on purpose: ${LEAVES(bot).join(', ')}.`);
  for (const bot of bots) report(bot, done.filter((g) => g.bot === bot).sort((a, b) => a.seed - b.seed), config);
}

/** The report of games written by earlier runs. */
function sum(files: string[]): void {
  const parts = files.map((file) => JSON.parse(readFileSync(file, 'utf8')) as { lastDay: number; games: Game[] });
  if (parts.length === 0 || parts.some((p) => p.lastDay !== parts[0]?.lastDay)) throw new Error('sum <file.json> ...: parts of runs with the same days=');
  LAST_DAY = parts[0]?.lastDay ?? 0;
  const done = parts.flatMap((p) => p.games);
  if (new Set(done.map((g) => `${g.bot} ${g.seed}`)).size !== done.length) throw new Error('a game is in two of the files');
  tell([...new Set(done.map((g) => g.bot))], done, configOf(undefined));
}

if (isMainThread) await main();
else for (const job of workerData as Task[]) parentPort?.postMessage(play(job.bot, job.seed, configOf(job.start)));
