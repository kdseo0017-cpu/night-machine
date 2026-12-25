/**
 * How much luck lies in the first three otters: a bot plays the same games with otters that were drawn weak, usual and strong,
 * with otters for which somebody pressed "draw anew" until all of them were a genius, and with the fixed three.
 *   node dist/tools/crewplay.mjs odds [sets=100000]
 *   Counts drawn sets without playing: talents, geniuses, how often nobody can do a job, and how often one has to press.
 *   node dist/tools/crewplay.mjs play [sets=10] [days=30] [groups=fixed,weak,usual,strong,genius,dream] [bot=sensible] [from=0] [workers=4] [out=file.json]
 *   Plays the sets from `from` up to, not including, `sets`: `from=10 sets=20` are ten games a group on new grounds.
 *   Set number n of every group plays on the ground of seed n + 1, so the groups differ in their otters alone.
 *   node dist/tools/crewplay.mjs sum a.json b.json ...
 *   Prints the tables of all parts together.
 *
 * A set counts for as much as the sum of all its levels, and for each talent the levels by which it raises the limit.
 * weak, usual and strong are sets out of the lowest tenth, the middle tenth and the highest tenth of many draws. For `genius`
 * whoever has a genius is locked and the rest drawn anew; for `dream` only whoever has it in the main skill of its trade, and
 * a skill that nobody locked before has, out of mining, crafting and construction.
 */
import { availableParallelism } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { battleConfig as config, crewNumbers, JOBS, SKILLS, type Skill } from '../src/config';
import { createGameSim } from '../src/sim';
import { calendarTick, hourTicks } from '../src/sim/battle/calendar';
import { drawAgain, firstDraw, type Newcomer } from '../src/sim/battle/crew';
import { checkFaults } from '../src/sim/battle/invariants';
import { battleBot, type BotName } from './bots/battlebots';

const GROUPS = ['fixed', 'weak', 'usual', 'strong', 'genius', 'dream'] as const;
type Group = (typeof GROUPS)[number];
const option = (name: string, or: string): string => process.argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? or;
const { battle } = config;
const CREW = battle.start.otters.length;
const { talents, talent } = battle.skills;
const { best } = crewNumbers.talents;
/** Sets out of which weak, usual and strong ones are taken. */
const POOL = 2000;
/** What the early game is made of. */
const WANTED: readonly Skill[] = ['mining', 'crafting', 'construction'];

const worth = (crew: readonly Newcomer[]): number =>
  crew.reduce((sum, o) => sum + SKILLS.reduce((n, s) => n + o.levels[s] + (talents[o.talents[s] ?? talent]?.most ?? 0) - (talents[talent]?.most ?? 0), 0), 0);
const isGenius = (o: Newcomer): boolean => Object.values(o.talents).includes(best);

/** Presses "draw anew" until every otter is one to keep. */
function hunt(seed: number, keeps: (o: Newcomer, kept: readonly Newcomer[]) => boolean): { crew: Newcomer[]; presses: number } {
  const draw = firstDraw(seed, CREW);
  const kept = (): boolean[] => {
    const locked: Newcomer[] = [];
    return draw.crew.map((o) => keeps(o, locked) && locked.push(o) > 0);
  };
  let presses = 0;
  for (let locked = kept(); locked.includes(false); locked = kept(), presses++) drawAgain(draw, locked);
  return { crew: draw.crew, presses };
}
const anyGenius = (seed: number): ReturnType<typeof hunt> => hunt(seed, isGenius);
const dreamTeam = (seed: number): ReturnType<typeof hunt> =>
  hunt(seed, (o, kept) => {
    const main = JOBS[o.job]?.[0];
    return main !== undefined && WANTED.includes(main) && o.talents[main] === best && !kept.some((x) => JOBS[x.job]?.[0] === main);
  });

function setsOf(group: Group, n: number): (Newcomer[] | null)[] {
  if (group === 'fixed') return Array.from({ length: n }, () => null);
  if (group === 'genius' || group === 'dream') return Array.from({ length: n }, (_, i) => (group === 'genius' ? anyGenius : dreamTeam)(i + 1).crew);
  const all = Array.from({ length: POOL }, (_, i) => firstDraw(i + 1, CREW).crew).sort((p, q) => worth(p) - worth(q));
  const low = { weak: 0, usual: 0.45, strong: 0.9 }[group] * POOL;
  return Array.from({ length: n }, (_, i) => all[Math.floor(low + ((i + 0.5) / n) * 0.1 * POOL)] as Newcomer[]);
}

interface Task {
  group: Group;
  set: number;
  crew: Newcomer[] | null;
  days: number;
  bot: BotName;
}
interface Game extends Task {
  /** Day on which it was over, or the last one it was played to; and why. */
  lived: number;
  reason: string;
  eras: number;
  raids: number;
  /** Days, with their fraction, from the start until something stood or was done; 0 = never. */
  first: Record<string, number>;
  turrets: Record<number, number>;
  faults: string[];
  seconds: number;
}

function play(task: Task): Game {
  const began = performance.now();
  const sim = createGameSim(config);
  const world = sim.createWorld(task.set + 1);
  if (task.crew && sim.order(world, [{ type: 'crew.choose', crew: task.crew }]).rejected.length > 0) throw new Error('the game does not take these otters');
  const b = world.state.battle;
  if (!b) throw new Error('no battle');
  const act = battleBot(task.bot, config);
  const day = battle.time.hoursPerDay * hourTicks(config);
  const gone = (): number => calendarTick(b, world.clock) / day;
  const start = gone();
  const guns = (): number => Object.values(world.state.map.mount).filter((m) => !m.wrecked).length;
  const had = guns();
  const first: Game['first'] = {};
  const turrets: Game['turrets'] = {};
  const faults = new Set<string>();
  const mark = (what: string): void => void (first[what] ??= gone() - start);
  const every = Math.round(hourTicks(config) / 6);
  // Raids stop the calendar, so the real clock may take a little longer.
  while (!world.over && gone() < task.days && world.clock.tick < 1.5 * task.days * day) {
    const { events } = sim.step(world, act(world));
    for (const fault of checkFaults(events)) faults.add(fault);
    for (const e of events) if (e.type === 'research.done') mark(`research:${e.project}`);
    if (world.clock.tick % every !== 0) continue;
    const now = guns();
    turrets[Math.floor(gone()) + 1] = now;
    for (const more of [1, 2, 4]) if (now >= had + more) mark(`turrets+${more}`);
    for (const o of b.objects) if (['workbench', 'smelter', 'researchBench', 'refinery'].includes(o.def)) mark(o.def);
  }
  return { ...task, lived: gone(), reason: world.over?.reason ?? '', eras: b.era.survived, raids: b.records.length - (world.over || b.raid ? 1 : 0), first, turrets, faults: [...faults], seconds: (performance.now() - began) / 1000 };
}

const mean = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0) / Math.max(1, xs.length);
const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((p, q) => p - q);
  return s.length === 0 ? Number.NaN : ((s[(s.length - 1) >> 1] as number) + (s[s.length >> 1] as number)) / 2;
};

function report(games: Game[]): void {
  const of = (g: Group): Game[] => games.filter((x) => x.group === g);
  const groups = GROUPS.filter((g) => of(g).length > 0);
  const row = (name: string, cell: (xs: Game[]) => string): void => console.log(`${name.padEnd(26)}${groups.map((g) => cell(of(g)).padStart(17)).join('')}`);
  row('', (xs) => xs[0]?.group ?? '');
  row('games', (xs) => String(xs.length));
  row('worth of the otters', (xs) => (xs[0]?.crew ? mean(xs.map((x) => worth(x.crew ?? []))).toFixed(0) : '-'));
  const spread = (xs: number[]): string => (xs.length === 0 ? '-' : `${median(xs).toFixed(1)} (${Math.min(...xs).toFixed(1)}-${Math.max(...xs).toFixed(1)})`);
  row('days lived', (xs) => spread(xs.map((x) => x.lived)));
  row('played to the end', (xs) => String(xs.filter((x) => x.reason === '').length));
  row('through the dark', (xs) => String(xs.filter((x) => x.eras > 0).length));
  row('raids held', (xs) => spread(xs.map((x) => x.raids)));
  const marks = [...new Set(games.flatMap((x) => Object.keys(x.first)))].sort();
  for (const m of marks) row(`${m}, days`, (xs) => `${spread(xs.flatMap((x) => x.first[m] ?? []))} ${xs.filter((x) => x.first[m] === undefined).length ? `-${xs.filter((x) => x.first[m] === undefined).length}` : ''}`.trim());
  for (const d of [5, 10, 15, 20, 25]) row(`turrets on day ${d}`, (xs) => (xs.some((x) => x.turrets[d] !== undefined) ? mean(xs.flatMap((x) => x.turrets[d] ?? [])).toFixed(1) : '-'));
  for (const g of groups) console.log(`${g}: lived ${of(g).map((x) => `${x.lived.toFixed(1)}${x.reason ? `(${x.reason.split('.').pop()})` : ''}`).join(' ')}`);
  console.log(`seconds a game: ${mean(games.map((x) => x.seconds)).toFixed(0)}`);
  const faults = games.flatMap((x) => x.faults.map((f) => `${x.group} ${x.set}: ${f}`));
  if (faults.length > 0) console.log(faults.join('\n'));
}

function odds(n: number): void {
  const sets = Array.from({ length: n }, (_, i) => firstDraw(i + 1, CREW).crew);
  const share = (of: (crew: Newcomer[]) => boolean): string => `${((100 * sets.filter(of).length) / n).toFixed(1)}%`;
  const top = (crew: Newcomer[], s: Skill): number => Math.max(...crew.map((o) => o.levels[s]));
  for (const k of [1, 2, 3]) console.log(`${k} or more of three have a genius  ${share((c) => c.filter(isGenius).length >= k)}`);
  for (const s of SKILLS) console.log(`${s.padEnd(13)} the best has 0: ${share((c) => top(c, s) === 0)}  at most 1: ${share((c) => top(c, s) <= 1)}  4 or more: ${share((c) => top(c, s) >= 4)}  nobody has a talent: ${share((c) => c.every((o) => !o.talents[s]))}`);
  const sorted = sets.map(worth).sort((p, q) => p - q);
  console.log(`worth of a set: ${[0.05, 0.25, 0.5, 0.75, 0.95].map((q) => sorted[Math.floor(q * n)]).join(' / ')} (5, 25, 50, 75, 95%)`);
  for (const [name, find] of [['a genius each', anyGenius], ['dream', dreamTeam]] as const) {
    const presses = Array.from({ length: Math.min(n, 3000) }, (_, i) => find(i + 1).presses).sort((p, q) => p - q);
    console.log(`presses until ${name}: ${median(presses)} in the middle, ${presses[Math.floor(0.9 * presses.length)]} at nine in ten`);
  }
}

if (!isMainThread) {
  parentPort?.on('message', (task: Task) => parentPort?.postMessage(play(task)));
} else if (process.argv[2] === 'odds') {
  odds(Number(option('sets', '100000')));
} else if (process.argv[2] === 'sum') {
  report(process.argv.slice(3).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Game[]));
} else {
  const [sets, from, days] = [Number(option('sets', '10')), Number(option('from', '0')), Number(option('days', '30'))];
  const bot = option('bot', 'sensible') as BotName;
  const groups = option('groups', GROUPS.join(',')).split(',') as Group[];
  // Set by set, so that what is there after a while is a fair part of every group.
  const pools = groups.map((g) => setsOf(g, sets));
  const tasks = Array.from({ length: sets - from }, (_, i) => groups.map((group, k): Task => ({ group, set: from + i, crew: pools[k]?.[from + i] ?? null, days, bot }))).flat();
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
      if (tasks.length === 0 && games.length === sets * groups.length - from * groups.length) report(games);
      next();
    });
    worker.on('error', (e) => {
      throw e;
    });
    next();
  }
}
