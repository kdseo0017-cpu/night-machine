/**
 * A person beside the bots: plays a record without a picture and prints, day by day, what was there, what was built when and
 * how the raids went, beside bots on the same seed under the same rules. docs/BENCH.md tells how to use it.
 *   npm run compare -- <record.json> [rules=dist/rules] [bots=sensible,guns,turrets] [workers=3] [out=result.json]
 * A record is played by the rules it was made with: this version's, or a file that `npm run rules -- <commit>` has made. One that
 * went on in a later version (config "a+b") is played by a up to the save it was opened from, and then by b. The record
 * does not say where that was: every save the game makes by itself is tried until the end is the recorded one;
 * `switch=<tick>` says it. `bots=` plays the record alone.
 * Exits 1 when the end is not the recorded one.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { hourTicks } from '../src/sim/battle/calendar';
import { print } from './bench/bookPrint';
import { Keeper, past, type Book } from './bench/book';
import { inThread, pool, serve, threads } from './bench/pool';
import { openRules, playRecord, rulesFor, savesOf, triesFrom, type Part, type Played, type RecordLog } from './bench/rules';
import { Watchman, warnings } from './bench/watchman';
import type { BotName } from './bots/battlebots';
import { LEAVES } from './bots/leaves';

const option = (name: string): string | undefined => process.argv.slice(2).find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);

type Job =
  | { what: 'record'; log: RecordLog; parts: Part[] }
  | { what: 'bot'; bot: string; seed: number; part: Part; hours: number }
  | { what: 'saves'; log: RecordLog; part: Part }
  | { what: 'try'; log: RecordLog; save: { tick: number; world: string }; part: Part };

async function work(job: Job): Promise<unknown> {
  if (job.what === 'record') return playRecord(job.log, job.parts, 'person');
  if (job.what === 'saves') return savesOf(job.log, job.part);
  if (job.what === 'try') return triesFrom(job.log, job.save, job.part);
  const rules = await openRules(job.part.file);
  const sim = rules.sims.find((s) => s.configHash === job.part.config);
  if (!sim) throw new Error('no such rules');
  const world = sim.createWorld(job.seed);
  if (!rules.bots.includes(job.bot)) throw new Error(`that version has no bot '${job.bot}' (${rules.bots.join(', ')})`);
  const act = rules.bot(job.bot, sim);
  const keeper = new Keeper(job.bot, sim, world);
  const watchman = new Watchman(sim.config, LEAVES(job.bot as BotName));
  while (!world.over && !past(sim, world, job.hours / sim.config.battle.time.hoursPerDay)) {
    const commands = act(world);
    keeper.before(commands);
    const { events, rejected } = sim.step(world, commands);
    keeper.after(events, rejected);
    watchman.see(world, commands, rejected);
  }
  return { ...keeper.close(), invalid: watchman.verdict() };
}

/** Which files play each of the configs of the record, and where one takes over from the other. */
async function partsOf(log: RecordLog, dir: string): Promise<Part[]> {
  const configs = log.configHash.split('+');
  const files: string[] = [];
  for (const config of configs) {
    const found = await rulesFor(config, dir);
    if (found.length === 0) throw new Error(`No rules for config ${config} in ${dir}: make them with "npm run rules -- <commit>" from the commit of the version that was handed out`);
    if (found.length > 1) console.log(`Config ${config} is played by ${found.join(', ')}: the same numbers, perhaps other rules. Taken: the first. If the end is not the recorded one, leave only the right file there.`);
    files.push(found[0] as string);
  }
  const given = (option('switch') ?? '').split(',').filter((x) => x !== '').map(Number);
  const ends = [...given];
  while (ends.length < configs.length - 1) {
    const k = ends.length;
    if (configs.length > 2) throw new Error(`${configs.length} versions: say with switch=<tick>,<tick> where each took over`);
    const [before, part] = [k, k + 1].map((i): Part => ({ file: files[i] as string, config: configs[i] as string, until: log.endTick })) as [Part, Part];
    const [saves] = await pool<Job, { tick: number; world: string }[]>(import.meta.url, [{ what: 'saves', log, part: before }], 1);
    // The newest first, since people stop playing at the end; and only as many at once as there are threads.
    const tries = [...(saves ?? [])].reverse();
    const wide = threads(Number(option('workers') ?? 0));
    let found: { tick: number } | undefined;
    for (let i = 0; i < tries.length && !found; i += wide) {
      const some = tries.slice(i, i + wide);
      const same = await pool<Job, boolean>(import.meta.url, some.map((save): Job => ({ what: 'try', log, save, part })), wide);
      found = some[same.indexOf(true)];
    }
    if (!found) throw new Error(`None of the ${tries.length} saves the game made by itself leads to the recorded end. Say with switch=<tick> where the new version took over.`);
    const { tick } = found;
    console.log(`The later version took over at tick ${tick} (switch=${tick} saves looking for it next time)`);
    ends.push(tick);
  }
  return configs.map((config, i) => ({ config, file: files[i] as string, until: ends[i] ?? log.endTick }));
}

async function main(): Promise<void> {
  const file = process.argv.slice(2).find((a) => !a.includes('='));
  if (!file) throw new Error('compare <record.json> [rules=dir] [bots=a,b] [switch=tick] [workers=n] [out=file.json]');
  const from = performance.now();
  const log = JSON.parse(readFileSync(file, 'utf8')) as RecordLog;
  if (log.format !== 'night-machine-log') throw new Error(`${file} is not a record`);
  const dir = option('rules') ?? 'dist/rules';
  if (option('rules') !== undefined && !existsSync(dir)) throw new Error(`${dir} is not there`);
  const parts = await partsOf(log, dir);
  const last = parts.at(-1) as Part;
  const { config } = (await openRules(last.file)).sims.find((s) => s.configHash === last.config)!;
  // Nobody's day is longer than all the time that passed; fights stop the calendar, so the bots stop with the person's last hour.
  const hours = config.battle.start.hour + log.endTick / hourTicks(config);
  const bots = (option('bots') ?? 'sensible,guns,turrets').split(',').filter((x) => x !== '');
  const jobs: Job[] = [{ what: 'record', log, parts }, ...bots.map((bot): Job => ({ what: 'bot', bot, seed: log.seed, part: last, hours }))];
  const [played, ...others] = (await pool<Job, Played | Book>(import.meta.url, jobs, Number(option('workers') ?? 0))) as [Played, ...Book[]];
  console.log(`Seed ${log.seed}, ${log.entries.reduce((n, e) => n + e.commands.length, 0)} orders, played by ${parts.map((p) => `${p.config} (${p.file}) to tick ${p.until}`).join(', then ')}`);
  console.log(log.endHash ? (played.same ? `Its end is the recorded one (${played.hash}).` : `ITS END IS NOT THE RECORDED ONE: ${played.hash} instead of ${log.endHash}. These are not the rules it was made with; do not trust what follows.`) : `The record does not say how it ended; this end is ${played.hash}.`);
  console.log(`The bots play by the same rules (${last.config}), with the code they had in that version, and stop at the hour at which the record ends.`);
  for (const book of others) for (const line of warnings(book.name, [book.invalid ?? []])) console.log(line);
  print([played.book, ...others]);
  console.log(`\n${((performance.now() - from) / 1000).toFixed(0)} s`);
  const out = option('out');
  if (out) writeFileSync(out, JSON.stringify({ seed: log.seed, parts, same: played.same, hash: played.hash, books: [played.book, ...others] }, null, 1));
  if (log.endHash && !played.same) process.exitCode = 1;
}

if (inThread) serve(work);
else await main();
