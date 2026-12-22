/**
 * Balance runs: bots play whole battles headless.
 *   node dist/tools/selfplay.mjs [games=200] [bots=weak,normal,saver] [firstSeed=1]
 *   `all` instead of a list of bots runs every bot of tools/bots/battlebots.ts.
 *   node dist/tools/selfplay.mjs record <bot> <seed> <file.json>
 *   writes one game as a record, to watch in the game ("Open record") or with tools/replay.ts.
 *
 * Goals of the first playable (docs/OPEN_QUESTIONS.md, "First playable"): weak and normal beat the first raid in at
 * least 95% of the games; the saver beats all five in 50-65%, the normal bot clearly less often, the weak one in at
 * most 20%; a won game takes 10 to 15 minutes at normal speed; putting everything into one thing does not beat mixing.
 */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { battleConfig } from '../src/config';
import { Recorder, hashWorld } from '../src/core';
import { createGameSim } from '../src/sim';
import type { RaidRecord } from '../src/sim/battle/types';
import { BOTS, battleBot, type BotName } from './bots/battlebots';

interface Game {
  bot: BotName;
  seed: number;
  beaten: number;
  minutes: number;
  /** Highest generator level and turret count reached. */
  level: number;
  turrets: number;
  records: RaidRecord[];
}

const LIMIT_MINUTES = 40;

function play(bot: BotName, seed: number): Game {
  const sim = createGameSim(battleConfig);
  const world = sim.createWorld(seed);
  const act = battleBot(bot, battleConfig);
  const limit = LIMIT_MINUTES * 60 * battleConfig.tickRate;
  while (!world.over && world.clock.tick < limit) sim.step(world, act(world));
  const b = world.state.battle;
  if (!b) throw new Error('no battle');
  return {
    bot,
    seed,
    beaten: b.records.filter((r) => r.clearTick >= 0).length,
    minutes: world.clock.time / 60,
    level: b.powerLevel,
    turrets: Object.keys(world.state.map.mount).length,
    records: b.records,
  };
}

const mean = (xs: number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, x) => a + x, 0) / xs.length);
const sum = (o: Record<string, number>): number => Object.values(o).reduce((a, x) => a + x, 0);
const percent = (x: number): string => `${(100 * x).toFixed(1)}%`;

function report(bot: BotName, games: Game[]): void {
  const raids = battleConfig.battle.raids.length;
  const won = games.filter((g) => g.beaten === raids);
  const stuck = games.filter((g) => g.beaten < raids && g.minutes >= LIMIT_MINUTES);
  console.log(`\n${bot}: all ${raids} raids beaten in ${percent(won.length / games.length)} of ${games.length} games`);
  const reached = battleConfig.battle.raids.map((_, i) => games.filter((g) => g.beaten > i).length / games.length);
  console.log(`  raids beaten       ${reached.map((x, i) => `${i + 1}: ${percent(x)}`).join('   ')}`);
  const minutes = games.map((g) => g.minutes).sort((a, b) => a - b);
  const wonMinutes = won.map((g) => g.minutes);
  console.log(`  minutes at 1x      mean ${mean(minutes).toFixed(1)}, won games ${mean(wonMinutes).toFixed(1)} (${wonMinutes.length ? `${Math.min(...wonMinutes).toFixed(1)}-${Math.max(...wonMinutes).toFixed(1)}` : '-'})`);
  console.log(`  turrets / level    ${mean(games.map((g) => g.turrets)).toFixed(1)} / ${mean(games.map((g) => g.level)).toFixed(1)}`);
  for (let i = 0; i < raids; i++) {
    const rs = games.flatMap((g) => g.records[i] ?? []);
    if (rs.length === 0) continue;
    const kills = rs.reduce((a, r) => a + sum(r.kills), 0);
    const share = (id: string): string => percent(rs.reduce((a, r) => a + (r.kills[id] ?? 0), 0) / Math.max(1, kills));
    const fight = rs.filter((r) => r.clearTick >= 0 && r.contactTick >= 0).map((r) => (r.clearTick - r.contactTick) / battleConfig.tickRate);
    console.log(
      `  raid ${i + 1} (n=${rs.length})`.padEnd(21) +
        `walls ${mean(rs.map((r) => r.wallsWrecked)).toFixed(2)}, turrets lost ${mean(rs.map((r) => r.turretsWrecked)).toFixed(2)}, otters down ${mean(rs.map((r) => r.downed.length)).toFixed(2)}, ` +
        `fight ${mean(fight).toFixed(0)} s, kills ${Object.keys(battleConfig.battle.weapons).map((w) => `${w} ${share(w)}`).join(' ')}`,
    );
  }
  if (stuck.length > 0) console.log(`  STUCK after ${LIMIT_MINUTES} minutes: seeds ${stuck.map((g) => g.seed).join(', ')}`);
}

function record(bot: BotName, seed: number, file: string): void {
  if (!BOTS.includes(bot) || !Number.isInteger(seed) || !file) throw new Error('record <bot> <seed> <file.json>');
  const sim = createGameSim(battleConfig);
  const world = sim.createWorld(seed);
  const recorder = new Recorder(sim, world);
  const act = battleBot(bot, battleConfig);
  while (!world.over && world.clock.time < LIMIT_MINUTES * 60) recorder.step(act(world));
  writeFileSync(file, JSON.stringify({ ...recorder.log, endHash: hashWorld(world) }));
  console.log(`${bot} ${seed}: ${world.over?.result ?? 'not over'} after ${(world.clock.time / 60).toFixed(1)} minutes -> ${file}`);
}

async function main(): Promise<void> {
  if (process.argv[2] === 'record') return record(process.argv[3] as BotName, Number(process.argv[4]), process.argv[5] ?? '');
  const games = Number(process.argv[2] ?? 200);
  const list = process.argv[3] ?? 'weak,normal,saver';
  const first = Number(process.argv[4] ?? 1);
  const bots = list === 'all' ? [...BOTS] : (list.split(',') as BotName[]);
  for (const bot of bots) if (!BOTS.includes(bot)) throw new Error(`unknown bot '${bot}' (${BOTS.join(', ')})`);
  const queue = bots.flatMap((bot) => Array.from({ length: games }, (_, i) => ({ bot, seed: first + i })));
  const done: Game[] = [];
  const workers = Math.min(availableParallelism(), queue.length);
  await Promise.all(
    Array.from({ length: workers }, (_, k) => {
      const mine = queue.filter((_, i) => i % workers === k);
      return new Promise<void>((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: mine });
        worker.on('message', (g: Game) => done.push(g));
        worker.on('error', reject);
        worker.on('exit', () => resolve());
      });
    }),
  );
  if (done.length !== queue.length) throw new Error(`${queue.length - done.length} games did not finish`);
  for (const bot of bots) report(bot, done.filter((g) => g.bot === bot).sort((a, b) => a.seed - b.seed));
}

if (isMainThread) await main();
else for (const job of workerData as { bot: BotName; seed: number }[]) parentPort?.postMessage(play(job.bot, job.seed));
