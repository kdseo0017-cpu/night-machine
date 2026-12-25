/**
 * What the fourth otter is worth, and how its rescue goes: one bot plays the same games without it, with the call for help and
 * the fight (src/config/rescue.ts), and with an otter of the same kind that is simply there from the morning of a day on.
 *   node dist/tools/rescueplay.mjs play [sets=20] [days=20] [groups=none,rescue,day6,day12] [bot=grower] [from=0] [workers=4] [out=file.json]
 *   Set number n of every group plays on the ground of seed n + 1. `from=10 sets=20` are ten games a group on new grounds.
 *   node dist/tools/rescueplay.mjs sum a.json b.json ...
 *   Prints the tables of all parts together.
 *
 * Idle = in its working hours, on its feet, with the lever up and outside raids, an otter that has nothing to do; in hours a day
 * for each otter. `before` and `after` part at the moment at which the fourth one is aboard, and for `none` at the same day
 * as in the game with the rescue on the same ground, or else in the middle of day 12.
 */
import { availableParallelism } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { battleConfig, type GameConfig } from '../src/config';
import { createGameSim } from '../src/sim';
import { readBattle } from '../src/sim/battle/battle';
import { calendarTick, dutyOf, hourTicks } from '../src/sim/battle/calendar';
import { become, drawRescued, newOtter } from '../src/sim/battle/crew';
import { checkFaults, StuckWatch } from '../src/sim/battle/invariants';
import { hasWork } from '../src/sim/battle/mind';
import { otterFloor } from '../src/sim/battle/placement';
import { startSkills } from '../src/sim/battle/skills';
import { bindRng } from '../src/core/rng';
import type { Sim, World } from '../src/core/types';
import { battleBot, type BotName } from './bots/battlebots';

const option = (name: string, or: string): string => process.argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? or;
/** Looks at the crew in an hour. */
const LOOKS = 6;
/** Where the games without a fourth otter are parted when there is nothing to go by. */
const MIDDLE = 11.5;

interface Task {
  group: string;
  set: number;
  days: number;
  bot: BotName;
}
/** Looks at otters in working hours, and those of them with nothing to do; by tenths of a day. */
type Idle = { looks: number; idle: number }[];
interface Game extends Task {
  lived: number;
  reason: string;
  /** Days, with their fraction: the first and the last call, the alarm at the bunker, and the otter aboard; 0 = never. */
  called: number;
  fought: number;
  joined: number;
  missed: number;
  won: boolean;
  /** The fight, and the ordinary raid before it: monsters by room, turrets and walls lost, otters down, seconds. */
  fights: { size: number; turrets: number; walls: number; downed: number; seconds: number }[];
  tier2: number;
  /** By day: steel made so far, projects done, hours of research done. */
  steel: number[];
  found: number[];
  idle: Idle;
  faults: string[];
  seconds: number;
}

/** An otter like the one from the bunker, on any free floor. */
function give(sim: Sim, world: World): void {
  const b = world.state.battle;
  const g = readBattle(sim, world);
  if (!b || !g) return;
  const { rng } = world;
  const seed = world.meta.seed;
  const who = drawRescued(bindRng(rng, seed, 'crew.rescue'), bindRng(rng, seed, 'crew.rescue.looks'), b.otters, g.cfg.rescue.otter);
  const { size } = b.deck;
  const spots = Array.from({ length: size * size }, (_, i) => ({ x: b.deck.x + (i % size), y: b.deck.y + Math.floor(i / size) }));
  const spot = spots.find(({ x, y }) => g.d.outer[y * g.d.width + x] !== 1 && otterFloor(g, y * g.d.width + x, 'auto') && !g.map.base[String(y * g.d.width + x)]);
  if (!spot) throw new Error('no floor for the fourth otter');
  const o = newOtter(g.cfg, b.nextId++, who.name, spot, startSkills(g.cfg, b.otters.length));
  become(g.cfg, o, who, who.trade);
  o.mood = g.cfg.rescue.otter.mood;
  b.otters.push(o);
  // As if it had come aboard, so that the bot gives it a bed.
  b.rescue.next = -1;
  b.rescue.joined = { otter: o.id, tick: calendarTick(b, world.clock) };
  sim.dropDerived(world);
}

function play(task: Task): Game {
  const began = performance.now();
  const config: GameConfig = structuredClone(battleConfig);
  config.battle.rescue.on = task.group === 'rescue';
  const given = Number(/^day(\d+)$/.exec(task.group)?.[1] ?? 0);
  const sim = createGameSim(config);
  const world = sim.createWorld(task.set + 1);
  const b = world.state.battle;
  if (!b) throw new Error('no battle');
  const act = battleBot(task.bot, config);
  const watch = new StuckWatch(config);
  const day = config.battle.time.hoursPerDay * hourTicks(config);
  const gone = (): number => calendarTick(b, world.clock) / day;
  const out: Game = { ...task, lived: 0, reason: '', called: 0, fought: 0, joined: 0, missed: 0, won: false, fights: [], tier2: 0, steel: [], found: [], idle: [], faults: [], seconds: 0 };
  const faults = new Set<string>();
  const every = Math.round(hourTicks(config) / LOOKS);
  while (!world.over && gone() < task.days && world.clock.tick < 1.5 * task.days * day) {
    if (given > 0 && out.joined === 0 && gone() >= given - 1 + config.battle.time.wake / config.battle.time.hoursPerDay && !b.raid) {
      give(sim, world);
      out.joined = gone();
    }
    const { events } = sim.step(world, act(world));
    for (const fault of [...checkFaults(events), ...(world.clock.tick % 5 === 0 ? watch.check(world) : [])]) faults.add(fault);
    for (const e of events) {
      if (e.type === 'rescue.called') out.called ||= gone();
      else if (e.type === 'rescue.missed') out.missed++;
      else if (e.type === 'rescue.opened') out.won = true;
      else if (e.type === 'rescue.joined') out.joined = gone();
      else if (e.type === 'raid.alarm' && b.raid?.rescue) out.fought = gone();
      else if (e.type === 'generator.upgraded' && e.tier === 2) out.tier2 = gone();
    }
    if (world.clock.tick % every !== 0) continue;
    const today = Math.floor(gone());
    out.steel[today] = b.made.steel ?? 0;
    out.found[today] = b.research.done.length - config.battle.start.research.length;
    if (b.raid || b.leverDown) continue;
    const at = Math.floor(gone() * 10);
    const looks = (out.idle[at] ??= { looks: 0, idle: 0 });
    for (const o of b.otters) {
      if (o.down || o.activity === 'cure' || dutyOf(config, calendarTick(b, world.clock), o) !== 'work') continue;
      looks.looks++;
      if (!hasWork(o) && !o.carry && !o.meal && !o.care && !o.asleep && o.bed < 0) looks.idle++;
    }
  }
  const index = b.records.findIndex((r) => r.rescue);
  const before = b.records.slice(0, Math.max(0, index)).filter((r) => !r.rescue).at(-1);
  for (const r of index < 0 ? [] : [before, b.records[index]]) if (r) out.fights.push({ size: r.size, turrets: r.turretsWrecked, walls: r.wallsWrecked, downed: r.downed.length, seconds: (r.clearTick - r.alarmTick) / config.tickRate });
  return { ...out, lived: gone(), reason: world.over?.reason ?? '', faults: [...faults], seconds: (performance.now() - began) / 1000 };
}

const mean = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0) / Math.max(1, xs.length);
const spread = (xs: readonly number[]): string => {
  const s = [...xs].sort((p, q) => p - q);
  return s.length === 0 ? '-' : `${(((s[(s.length - 1) >> 1] as number) + (s[s.length >> 1] as number)) / 2).toFixed(1)} (${(s[0] as number).toFixed(1)}-${(s.at(-1) as number).toFixed(1)})`;
};

function report(all: Game[]): void {
  const groups = [...new Set(all.map((x) => x.group))];
  const of = (g: string): Game[] => all.filter((x) => x.group === g).sort((p, q) => p.set - q.set);
  const row = (name: string, cell: (xs: Game[]) => string): void => console.log(`${name.padEnd(34)}${groups.map((g) => cell(of(g)).padStart(20)).join('')}`);
  const { hoursPerDay, workFrom, workTo } = battleConfig.battle.time;
  const parts = (x: Game): number => (x.joined || all.find((y) => y.group === 'rescue' && y.set === x.set)?.joined || MIDDLE) * 10;
  const idle = (xs: Game[], after: boolean): string => {
    const seen = xs.flatMap((x) => x.idle.flatMap((i, at) => (i && at >= parts(x) === after ? [i] : [])));
    const looks = seen.reduce((n, i) => n + i.looks, 0);
    return looks === 0 ? '-' : ((seen.reduce((n, i) => n + i.idle, 0) / looks) * Math.min(hoursPerDay, workTo - workFrom)).toFixed(2);
  };
  row('', (xs) => xs[0]?.group ?? '');
  row('games', (xs) => String(xs.length));
  row('played to the end', (xs) => String(xs.filter((x) => x.reason === '').length));
  row('days lived', (xs) => spread(xs.map((x) => x.lived)));
  // Days are told as the game counts them: the first day is day 1.
  const daysOf = (pick: (x: Game) => number) => (xs: Game[]): string => {
    const there = xs.map(pick).filter((d) => d > 0);
    return `${spread(there.map((d) => d + 1))} ${there.length}/${xs.length}`;
  };
  row('first call, day', daysOf((x) => x.called));
  row('fight at the bunker, day', daysOf((x) => x.fought));
  row('fourth otter aboard, day', daysOf((x) => x.joined));
  row('calls missed', (xs) => String(xs.reduce((n, x) => n + x.missed, 0)));
  row('fights won', (xs) => `${xs.filter((x) => x.won).length}/${xs.filter((x) => x.fought > 0).length}`);
  row('tier 2, day', daysOf((x) => x.tier2));
  for (const d of [10, 15, 20]) row(`steel made by the end of day ${d}`, (xs) => mean(xs.flatMap((x) => x.steel[d - 1] ?? [])).toFixed(0));
  for (const d of [10, 15, 20]) row(`projects done by day ${d}`, (xs) => mean(xs.flatMap((x) => x.found[d - 1] ?? [])).toFixed(1));
  row('idle hours a day, before', (xs) => idle(xs, false));
  row('idle hours a day, after', (xs) => idle(xs, true));
  for (const [i, what] of ['raid before', 'at the bunker'].entries()) {
    const f = (pick: (x: Game['fights'][number]) => number) => (xs: Game[]): string => {
      const there = xs.flatMap((x) => x.fights[i] ?? []);
      return there.length === 0 ? '-' : mean(there.map(pick)).toFixed(1);
    };
    row(`${what}: size`, f((x) => x.size));
    row(`${what}: turrets lost`, f((x) => x.turrets));
    row(`${what}: walls lost`, f((x) => x.walls));
    row(`${what}: otters down`, f((x) => x.downed));
    // A fight that was lost has no end.
    row(`${what}: seconds, where it was won`, (xs) => f((x) => x.seconds)(xs.map((x) => ({ ...x, fights: x.fights.map((y) => (y.seconds > 0 ? y : undefined)) as Game['fights'] }))));
  }
  for (const g of groups) console.log(`${g}: ${of(g).map((x) => `${x.set + 1}:${x.joined ? (x.joined + 1).toFixed(1) : '-'}${x.reason ? `(over ${x.lived.toFixed(1)}, ${x.reason.split('.').pop()})` : ''}`).join(' ')}`);
  console.log(`seconds a game: ${mean(all.map((x) => x.seconds)).toFixed(0)}`);
  const faults = all.flatMap((x) => x.faults.map((f) => `${x.group} ${x.set + 1}: ${f}`));
  if (faults.length > 0) {
    console.log(faults.join('\n'));
    process.exitCode = 1;
  }
}

if (!isMainThread) {
  parentPort?.on('message', (task: Task) => parentPort?.postMessage(play(task)));
} else if (process.argv[2] === 'sum') {
  report(process.argv.slice(3).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Game[]));
} else {
  const [sets, from, days] = [Number(option('sets', '20')), Number(option('from', '0')), Number(option('days', '20'))];
  const bot = option('bot', 'grower') as BotName;
  const groups = option('groups', 'none,rescue,day6,day12').split(',');
  // Set by set, so that what is there after a while is a fair part of every group.
  const tasks = Array.from({ length: sets - from }, (_, i) => groups.map((group): Task => ({ group, set: from + i, days, bot }))).flat();
  const all = tasks.length;
  const games: Game[] = [];
  const out = option('out', '');
  const workers = Math.min(tasks.length, Number(option('workers', String(availableParallelism()))));
  for (let i = 0; i < workers; i++) {
    const worker = new Worker(new URL(import.meta.url), { workerData });
    const next = (): void => {
      const task = tasks.shift();
      if (task) worker.postMessage(task);
      else void worker.terminate();
    };
    worker.on('message', (game: Game) => {
      games.push(game);
      if (out) writeFileSync(out, JSON.stringify(games));
      if (games.length === all) report(games);
      next();
    });
    worker.on('error', (e) => {
      throw e;
    });
    next();
  }
}
