/**
 * Balance runs: bots play build 1 headless, to the end of the first dark era.
 *   node dist/tools/selfplay.mjs [games=100] [bots=sensible,noShale,turrets,digger] [firstSeed=1] [start=beginning]
 *   Any argument `path=value` changes a number of the battle config for the run, e.g. raids.signal.perMonster=6.
 *   `all` instead of a list of bots runs every bot of tools/bots/battlebots.ts; start is `beginning` or `lastDay`.
 *   With `days=25` the bots play on to that day, and the report says how many are alive at the end of each day.
 *   Exits 1 when a raid got stuck or an otter or a monster stood idle in any game.
 *   node dist/tools/selfplay.mjs record <bot> <seed> <file.json> [start]
 *   writes one game as a record, to watch in the game ("Open record") or with tools/replay.ts.
 *
 * Goals (docs/OPEN_QUESTIONS.md, "Build 1"): the sensible bot lives through the first dark era in 60-80% of its games,
 * the one that never digs shale never, and those that only build turrets or only dig clearly less often.
 */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { START_CONFIGS, type GameConfig, type StartId } from '../src/config';
import { Recorder, hashWorld } from '../src/core';
import { createGameSim } from '../src/sim';
import { calendarTick, hourTicks, skyAt } from '../src/sim/battle/calendar';
import { StuckWatch, checkFaults } from '../src/sim/battle/invariants';
import { total } from '../src/sim/battle/goods';
import type { RaidRecord } from '../src/sim/battle/types';
import { BOTS, battleBot, type BotName } from './bots/battlebots';

/** Play on to the end of this day; 0 = only through the first dark era. */
const LAST_DAY = Number(process.argv.find((a) => a.startsWith('days='))?.slice(5) ?? 0);

/** What was aboard when the warning came. */
interface Warning {
  shale: number;
  steel: number;
  turrets: number;
  mortars: number;
  drills: number;
  wrecks: number;
}

interface Game {
  bot: BotName;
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
  /** What the checks of every run found. */
  faults: string[];
  seconds: number;
}

function play(bot: BotName, seed: number, config: GameConfig): Game {
  const sim = createGameSim(config);
  const world = sim.createWorld(seed);
  const act = battleBot(bot, config);
  const from = performance.now();
  const b = world.state.battle;
  if (!b) throw new Error('no battle');
  const count = (def: string): number => Object.values(world.state.map.mount).filter((m) => m.def === def && !m.wrecked).length;
  let warning: Warning | null = null;
  const day = config.battle.time.hoursPerDay * hourTicks(config);
  // Raids stop the calendar, so the real clock may take a little longer.
  const limit = Math.max(12, 1.5 * LAST_DAY) * day;
  const over = (): boolean => (LAST_DAY > 0 ? calendarTick(b, world.clock) >= LAST_DAY * day : b.era.survived > 0);
  const watch = new StuckWatch(config);
  const faults = new Set<string>();
  while (!world.over && !over() && world.clock.tick < limit) {
    const { events } = sim.step(world, act(world));
    for (const fault of [...checkFaults(events), ...watch.check(world)]) faults.add(fault);
    if (!events.some((e) => e.type === 'era.warning')) continue;
    warning = {
      shale: total(b, 'shale'),
      steel: total(b, 'steel'),
      turrets: count('turret'),
      mortars: count('mortar'),
      drills: b.objects.filter((o) => o.def === 'drill').length,
      wrecks: Object.values(world.state.map.base).filter((x) => x.wrecked).length,
    };
  }
  return {
    bot,
    seed,
    survived: b.era.survived > 0,
    reason: world.over?.reason ?? (b.era.survived > 0 ? '' : 'time'),
    day: skyAt(config, calendarTick(b, world.clock)).day,
    warning,
    dug: b.dug,
    spentSteel: b.used.steel ?? 0,
    fuelLeft: total(b, 'shale') / config.battle.fuel.perHour,
    records: b.records,
    faults: [...faults],
    seconds: (performance.now() - from) / 1000,
  };
}

const mean = (xs: number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, x) => a + x, 0) / xs.length);
const percent = (x: number): string => `${(100 * x).toFixed(0)}%`;
const spread = (xs: number[]): string => {
  const s = [...xs].sort((a, b) => a - b);
  const at = (q: number): string => (s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0).toFixed(0);
  return s.length === 0 ? '-' : `${mean(xs).toFixed(0)} (${at(0.1)}-${at(0.9)})`;
};

function report(bot: BotName, games: Game[]): void {
  const lived = games.filter((g) => g.survived);
  console.log(`\n${bot}: lives through the first dark era in ${percent(lived.length / games.length)} of ${games.length} games`);
  const why: Record<string, number> = {};
  for (const g of games) if (!g.survived) why[`${g.reason} on day ${g.day}`] = (why[`${g.reason} on day ${g.day}`] ?? 0) + 1;
  if (Object.keys(why).length > 0) console.log(`  lost               ${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join(', ')}`);
  if (LAST_DAY > 0) {
    const alive = (day: number): number => games.filter((g) => !g.reason || g.day > day).length;
    console.log(`  alive after day    ${Array.from({ length: LAST_DAY }, (_, i) => `${i + 1}: ${alive(i + 1)}`).join(', ')}`);
  }
  for (const g of games) for (const fault of g.faults) console.log(`  FAULT seed ${g.seed}: ${fault}`);
  const w = games.flatMap((g) => (g.warning ? [g.warning] : []));
  if (w.length > 0) {
    console.log(`  at the warning     ${w.length} games: shale ${spread(w.map((x) => x.shale))}, steel ${spread(w.map((x) => x.steel))}, turrets ${mean(w.map((x) => x.turrets)).toFixed(1)}, mortars ${mean(w.map((x) => x.mortars)).toFixed(1)}, drills ${mean(w.map((x) => x.drills)).toFixed(1)}, broken walls ${mean(w.map((x) => x.wrecks)).toFixed(1)}`);
  }
  if (lived.length > 0) console.log(`  fuel at the light  ${spread(lived.map((g) => g.fuelLeft))} hours`);
  console.log(`  dug                shale ${mean(games.map((g) => g.dug.shale ?? 0)).toFixed(0)}, ore ${mean(games.map((g) => g.dug.ore ?? 0)).toFixed(0)}; steel used ${mean(games.map((g) => g.spentSteel)).toFixed(0)}`);
  const days = [...new Set(games.flatMap((g) => g.records.map((r) => r.day)))].sort((a, b) => a - b);
  for (const day of days) {
    const rs = games.flatMap((g) => g.records.filter((r) => r.day === day));
    console.log(
      `  raids on day ${day}`.padEnd(21) +
        `${rs.length} with ${spread(rs.map((r) => r.count))} monsters; walls ${mean(rs.map((r) => r.wallsWrecked)).toFixed(1)}, turrets ${mean(rs.map((r) => r.turretsWrecked)).toFixed(1)}, otters down ${mean(rs.map((r) => r.downed.length)).toFixed(1)}, not cleared ${rs.filter((r) => r.clearTick < 0).length}`,
    );
  }
  console.log(`  computing          ${mean(games.map((g) => g.seconds)).toFixed(1)} s a game, ${(mean(games.map((g) => g.seconds / g.day)) * 1000).toFixed(0)} ms a day`);
}

const args = process.argv.slice(2).filter((a) => !a.includes('='));
const changes = process.argv.slice(2).filter((a) => a.includes('=') && !a.startsWith('days='));

function configOf(start: string | undefined): GameConfig {
  const found = START_CONFIGS[(start ?? 'beginning') as StartId];
  if (!found) throw new Error(`unknown start '${start}' (${Object.keys(START_CONFIGS).join(', ')})`);
  const config = structuredClone(found);
  for (const change of changes) {
    const [path = '', value] = change.split('=');
    const keys = path.split('.');
    const last = keys.pop() ?? '';
    let at = config.battle as unknown as Record<string, unknown>;
    for (const key of keys) at = at[key] as Record<string, unknown>;
    if (typeof at?.[last] !== 'number') throw new Error(`no number at '${path}'`);
    at[last] = Number(value);
  }
  return config;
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
  const games = Number(args[0] ?? 100);
  const list = args[1] ?? 'sensible,noShale,turrets,digger';
  const first = Number(args[2] ?? 1);
  const start = args[3];
  configOf(start);
  const bots = list === 'all' ? [...BOTS] : (list.split(',') as BotName[]);
  for (const bot of bots) if (!BOTS.includes(bot)) throw new Error(`unknown bot '${bot}' (${BOTS.join(', ')})`);
  const queue: Task[] = bots.flatMap((bot) => Array.from({ length: games }, (_, i) => ({ bot, seed: first + i, start })));
  const done: Game[] = [];
  const workers = Math.min(availableParallelism(), queue.length);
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
  if (done.some((g) => g.faults.length > 0)) process.exitCode = 1;
  for (const bot of bots) report(bot, done.filter((g) => g.bot === bot).sort((a, b) => a.seed - b.seed));
}

if (isMainThread) await main();
else for (const job of workerData as Task[]) parentPort?.postMessage(play(job.bot, job.seed, configOf(job.start)));
