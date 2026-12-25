/**
 * The arena: one raid against a base of one's choice, from the alarm to its end, many times over. Every shot, step, wall
 * and watt is the game's own (src/sim); only the start is made here. docs/BENCH.md tells how to use it.
 *   npm run arena -- day10 [seeds=40] [workers=3] [out=result.json]
 *   npm run arena -- plan.json
 *   npm run arena -- day10 "turrets=turret:6|turret:4,flame:2|flame:6" "monsters=shard:30|shard:24,shelled:4"
 * A plan is a file { "base": "day10", "set": { path: value }, "axes": { path: [values] }, "seeds": 40 }; `path=value` changes
 * it on the command line, and `path=a|b|c` makes an axis of a sweep (four at most).
 *   npm run arena -- day10 rules.weapons.flame.range=7      tries another number of the config; the output says so.
 *   npm run arena -- trust [seeds=6] [days=25] [bots=sensible,guns] [times=4] [sizes=1,1.5,2] [ways=typical,all] [bank=dir]
 * plays raids of whole bot games in the game and in the arena and tells how far the two are apart (bench/trust.ts). In the
 * folder of `bank` it keeps the worlds before the alarms, and takes them from there the next time. With
 * `lever=-1,40,20,10` it plays them in the game alone, and pulls the lever when the nearest monster is that near.
 * With the word `bases` it prints the bases of the bank and plays nothing.
 * Exits 1 when a raid got stuck or never ended.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { battleConfig } from '../src/config';
import { configHash, loadWorld } from '../src/core';
import { calendarTick, skyAt } from '../src/sim/battle/calendar';
import { SIDES, changeRules, layoutFrom, layoutOf, rulesNow, stage, steelOf, stepsOf, worth, type Counts, type Layout, type Setup, type Side } from './bench/layout';
import { ordersOf } from './bench/orders';
import { readPlan, rowsOf, say, type Row } from './bench/plan';
import { inThread, pool, serve, threads } from './bench/pool';
import { drawOf, playRaid, type Arm, type RaidResult } from './bench/raid';
import { Z90, apart, leastStep, mean, range90, table } from './bench/stats';
import { WAYS, harvest, pulls, trust, type BankJob, type LeverJob, type Moment, type Pull, type Pair, type TrustJob, type Way } from './bench/trust';
import type { BotName } from './bots/battlebots';

const OPTIONS = ['seeds', 'workers', 'out', 'from'];
/** `rules.weapons.flame.range=7`: numbers of the battle config that are other than the game's in this run. */
const CHANGES = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('rules.') && a.includes('=')).map((a) => [a.slice(6, a.indexOf('=')), Number(a.slice(a.indexOf('=') + 1))]));
const TRUST = process.argv[2] === 'trust';
const option = (name: string): string | undefined => process.argv.slice(2).find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);

const LEFT_OUT =
  'Left out of the base: the rig, goods, food, crops and plans; furniture is a typical set (furniture=none leaves it out, and the base falls far more often). ' +
  'The otters are fed, rested and healthy, and stand on firing steps in combat gear at the alarm (arms=rack: they fetch it; arms=none: they hide). ' +
  'Nobody repairs or gives an order in the raid but the lever, unless otters.retreat or otters.posts says so. A raid comes from one side, as in the game; side=all takes them in turn.';

interface Job {
  setup: Setup;
  seed: number;
}

function work({ setup, seed }: Job): RaidResult {
  const side = setup.side === 'all' ? (SIDES[seed % SIDES.length] as Side) : setup.side;
  if (!SIDES.includes(side)) throw new Error(`side: all or ${SIDES.join(', ')}`);
  const { sim, world } = stage(layoutFrom(setup), setup.monsters, side, seed);
  return playRaid(sim, world, setup.lever, [{ type: 'debug.raid', count: 1 }], ordersOf(setup, sim.config));
}

/** One line of the table, for programs. */
export interface Line {
  labels: string[];
  setup: Setup;
  n: number;
  held: number;
  share: number;
  /** Held, and nobody went down. */
  clean: number;
  range90: [number, number];
  seconds: number;
  walls: number;
  turretsLost: number;
  downed: number;
  entered: number;
  steel: { turrets: number; walls: number };
  /** Full draw of all turrets, and what the generator gives. */
  draw: number;
  output: number;
  killsPer100Steel: number;
  killsPer100Power: number;
  arms: Record<string, Arm & { powered: number | null; killsPer100Steel: number | null; killsPer100Power: number | null }>;
  faults: string[];
}

function lineOf(labels: string[], setup: Setup, results: RaidResult[]): Line {
  const layout = layoutFrom(setup);
  const n = results.length;
  const held = results.filter((r) => r.held).length;
  const kinds = [...new Set(results.flatMap((r) => Object.keys(r.arms)))];
  const { weapon } = battleConfig.battle.otter;
  const { sim } = stage(layout, setup.monsters, 'east', 1);
  const of = (id: string, what: (a: Arm) => number): number => mean(results.map((r) => (r.arms[id] ? what(r.arms[id]) : 0)));
  const steel = steelOf(layout);
  const counts: Record<string, number> = {};
  for (const m of layout.mount) counts[m.def] = (counts[m.def] ?? 0) + 1;
  const draw = drawOf(sim, counts);
  const gunKills = kinds.filter((id) => id !== weapon).reduce((k, id) => k + of(id, (a) => a.kills), 0);
  const per = (kills: number, all: number): number => (all > 0 ? (100 * kills) / all : 0);
  return {
    labels, setup, n, held, share: held / n, clean: results.filter((r) => r.held && r.downed === 0).length / n, range90: range90(held, n),
    seconds: mean(results.map((r) => r.seconds)),
    walls: mean(results.map((r) => r.walls)),
    turretsLost: mean(results.map((r) => r.turrets)),
    downed: mean(results.map((r) => r.downed)),
    entered: mean(results.map((r) => r.entered)),
    steel, draw, output: rulesNow().battle.growth.tiers[setup.tier - 1]?.output ?? 0,
    killsPer100Steel: per(gunKills, steel.turrets),
    killsPer100Power: per(gunKills, draw),
    arms: Object.fromEntries(kinds.map((id) => {
      const count = of(id, (a) => a.count);
      const asked = of(id, (a) => a.asked);
      const kills = of(id, (a) => a.kills);
      const gun = id !== weapon;
      return [id, {
        count, kills, damage: of(id, (a) => a.damage), opened: of(id, (a) => a.opened), asked, on: of(id, (a) => a.on), lost: of(id, (a) => a.lost),
        powered: gun && asked > 0 ? of(id, (a) => a.on) / asked : null,
        killsPer100Steel: gun ? per(kills, count * worth(id).steel) : null,
        killsPer100Power: gun ? per(kills, drawOf(sim, { [id]: count })) : null,
      }];
    })),
    faults: [...new Set(results.flatMap((r) => (r.fault ? [r.fault] : [])))],
  };
}

const percent = (x: number): string => (100 * x).toFixed(0);

/** The lines that meet the same raid belong together: only they are measured against each other. */
const fightOf = (axes: readonly string[], line: Line): string => line.labels.filter((_, i) => /^(monsters|side)/.test(axes[i] ?? '')).join(', ');

export function print(axes: readonly string[], lines: readonly Line[]): void {
  const { weapon } = battleConfig.battle.otter;
  const best = new Map<string, Line>();
  for (const l of lines) {
    const fight = fightOf(axes, l);
    if (l.share > (best.get(fight)?.share ?? -1)) best.set(fight, l);
  }
  const names = axes.length > 0 ? [...axes] : ['base'];
  const head = [...names, 'held %', '90% range', ' ', 'nobody down %', 'seconds', 'walls', 'turrets', 'down', 'got in', 'steel', 'on walls', 'power', 'kills/100 steel', 'kills/100 power', 'by kind: number: kills, damage, time with power'];
  const rows = lines.map((l) => {
    const top = best.get(fightOf(axes, l)) as Line;
    return [
      ...(axes.length > 0 ? l.labels : [say(l.setup.turrets)]),
      percent(l.share), `${percent(l.range90[0])}-${percent(l.range90[1])}`,
      l === top ? 'best' : apart(l.held, l.n, top.held, top.n) ? '' : '~', percent(l.clean),
      l.seconds.toFixed(0), l.walls.toFixed(1), l.turretsLost.toFixed(1), l.downed.toFixed(1), l.entered.toFixed(1),
      String(l.steel.turrets), String(l.steel.walls), `${l.draw}/${l.output}`, l.killsPer100Steel.toFixed(1), l.killsPer100Power.toFixed(1),
      Object.entries(l.arms).sort(([p], [q]) => Number(p === weapon) - Number(q === weapon)).map(([id, a]) => `${id} ${a.count.toFixed(0)}: ${a.kills.toFixed(1)}, ${a.damage.toFixed(0)}${a.opened >= 1 ? ` (+${a.opened.toFixed(0)} opened)` : ''}${a.powered === null ? '' : `, ${percent(a.powered)}%`}`).join('; '),
    ];
  });
  // The last column is text.
  const text = table(head.slice(0, -1), rows.map((r) => r.slice(0, -1)), names.length).split('\n');
  console.log(text.map((t, i) => (i === 1 ? t : `${t.padEnd(text[1]?.length ?? 0)}  ${i === 0 ? head.at(-1) : rows[i - 2]?.at(-1)}`)).join('\n'));
  const n = lines[0]?.n ?? 0;
  if (lines.length > 1) {
    const pairs = lines.flatMap((p, i) => lines.slice(i + 1).filter((q) => fightOf(axes, p) === fightOf(axes, q)).map((q) => apart(p.held, p.n, q.held, q.n)));
    console.log(`\n'~' = with ${n} seeds not to be told apart from the best row against the same raid; two rows need about ${leastStep(n).toFixed(0)} points between them.`);
    if (pairs.length > 0 && !pairs.includes(true)) console.log(`${n} SEEDS ARE TOO FEW: no two rows of this table can be told apart. Take more, or a raid that is held about half of the time.`);
  }
  for (const l of lines) for (const fault of l.faults) console.log(`FAULT ${l.labels.join(', ')}: ${fault}`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length === 0) throw new Error('arena <preset or plan.json> [path=value] [path=a|b|c] [seeds=40] [from=1] [workers=n] [out=file.json]');
  const plan = readPlan(args.filter((a) => !a.startsWith('rules.')), OPTIONS);
  const { axes, rows } = rowsOf(plan);
  const seeds = Number(option('seeds') ?? plan.seeds ?? 40);
  const first = Number(option('from') ?? 1);
  const workers = Number(option('workers') ?? 0);
  const jobs = rows.flatMap(({ setup }) => Array.from({ length: seeds }, (_, i): Job => ({ setup, seed: first + i })));
  const from = performance.now();
  const results = await pool<Job, RaidResult>(import.meta.url, jobs, workers, (done) => {
    if (process.stderr.isTTY && done % 20 === 0) process.stderr.write(`\r${done} of ${jobs.length} raids `);
  });
  const lines = rows.map(({ labels, setup }, i) => lineOf(labels, setup, results.slice(i * seeds, (i + 1) * seeds)));
  const { setup } = rows[0] as Row;
  if (Object.keys(CHANGES).length > 0) console.log(`THESE ARE NOT THE RULES OF THE GAME: ${Object.entries(CHANGES).map(([path, x]) => `${path} = ${x}`).join(', ')}`);
  console.log(`Arena, rules ${configHash(battleConfig)}, ${plan.base ?? 'plain base'}, ${seeds} seeds a row from ${first} on`);
  const fixed = (Object.keys(setup) as (keyof Setup)[]).filter((k) => !axes.some((a) => a.split('.')[0] === k));
  console.log(`The same in every row: ${fixed.map((k) => `${k} ${say(setup[k])}`).join('; ')}`);
  console.log(`${LEFT_OUT}\n`);
  print(axes, lines);
  console.log(`\n${jobs.length} raids in ${((performance.now() - from) / 1000).toFixed(0)} s on ${Math.min(threads(workers), jobs.length)} threads`);
  const out = option('out');
  if (out) writeFileSync(out, JSON.stringify({ rules: configHash(battleConfig), changes: CHANGES, base: plan.base ?? null, axes, seeds, from: first, leftOut: LEFT_OUT, rows: lines }, null, 1));
  if (lines.some((l) => l.faults.length > 0)) process.exitCode = 1;
}

type Thread = { bank: BankJob } | { raid: TrustJob } | { lever: LeverJob };

async function mainTrust(): Promise<void> {
  const list = (name: string, else_: string): string[] => (option(name) ?? else_).split(',');
  const workers = Number(option('workers') ?? 0);
  const bank = option('bank');
  const kept = bank === undefined ? '' : `${bank}/${configHash(battleConfig)}.json`;
  let moments: Moment[];
  if (kept && existsSync(kept)) moments = JSON.parse(readFileSync(kept, 'utf8')) as Moment[];
  else {
    const seeds = Array.from({ length: Number(option('seeds') ?? 6) }, (_, i) => Number(option('from') ?? 1) + i);
    const games = seeds.flatMap((seed) => (list('bots', 'sensible,guns,turrets,banded') as BotName[]).map((bot): Thread => ({ bank: { bot, seed, days: Number(option('days') ?? 25) } })));
    moments = (await pool<Thread, Moment[]>(import.meta.url, games, workers)).flat();
    if (bank !== undefined) {
      mkdirSync(bank, { recursive: true });
      writeFileSync(kept, JSON.stringify(moments));
    }
  }
  if (process.argv.includes('bases')) {
    printBases(moments);
    return;
  }
  if (option('lever') !== undefined) {
    const jobs = list('lever', '').flatMap((near) => moments.map((moment): Thread => ({ lever: { moment, times: Number(option('times') ?? 4), near: Number(near) } })));
    printPulls((await pool<Thread, Pull[]>(import.meta.url, jobs, workers)).flat(), moments.length);
    return;
  }
  const ways = list('ways', 'typical') as Way[];
  for (const way of ways) if (!WAYS.includes(way)) throw new Error(`ways: ${WAYS.join(', ')}`);
  const raids = list('sizes', '1,1.5,2').flatMap((size) => moments.map((moment): Thread => ({ raid: { moment, times: Number(option('times') ?? 4), size: Number(size), ways } })));
  const pairs = (await pool<Thread, Pair[]>(import.meta.url, raids, workers)).flat();
  const out = option('out');
  if (out) writeFileSync(out, JSON.stringify(pairs));
  printTrust(pairs, ways);
}

/** The bases the raids of the bank met, one a row: what the presets (bench/presets.ts) are set by. */
function printBases(moments: readonly Moment[]): void {
  const rows = moments.map((m) => {
    const world = loadWorld(m.world, battleConfig.version);
    const b = world.state.battle!;
    const layout = layoutOf(world);
    const guns: Counts = {};
    for (const x of layout.mount) if (!x.wrecked) guns[x.def] = (guns[x.def] ?? 0) + 1;
    const of = (what: (o: Layout['otters'][number]) => number): string => mean(layout.otters.map(what)).toFixed(0);
    return { day: skyAt(battleConfig, calendarTick(b, world.clock)).day, cells: [m.bot, String(m.seed), String(1 + layout.joined.filter((x) => x.closed).length), String(layout.tier), say(guns), stepsOf(layout).join('/'), String(layout.objects.filter((o) => o.def === 'firingStep').length), of((o) => o.shooting), of((o) => o.mood), of((o) => o.hp), String(Math.round((b.signal * b.adjust) / battleConfig.battle.raids.signal.perMonster))] };
  }).sort((p, q) => p.day - q.day);
  console.log(table(['day', 'bot', 'seed', 'closed modules', 'tier', 'turrets', 'walls 1/2/3/broken', 'steps', 'shooting', 'mood', 'health', 'monsters to come'], rows.map((r) => [String(r.day), ...r.cells]), 2));
}

function printPulls(pulls: readonly Pull[], moments: number): void {
  console.log(`What a late lever is worth: ${moments} raids of bot games in the whole game, ${pulls.length / moments / new Set(pulls.map((p) => p.near)).size} times each. Work = hours of all otters together between the alarm and the lever.`);
  console.log(table(['lever when the nearest is at', 'seconds', 'work done', 'held %', 'walls lost', 'turrets lost', 'otters down', 'raids without a loss %'], [...new Set(pulls.map((p) => p.near))].map((near) => {
    const all = pulls.filter((p) => p.near === near);
    const of = (what: (p: Pull) => number, digits: number): string => mean(all.map(what)).toFixed(digits);
    return [near < 0 ? 'the alarm' : `${near} tiles`, of((p) => p.wait, 1), of((p) => p.work, 2), of((p) => (p.raid.held ? 100 : 0), 1), of((p) => p.raid.walls, 2), of((p) => p.raid.turrets, 2), of((p) => p.raid.downed, 2), of((p) => (p.raid.walls + p.raid.turrets + p.raid.downed === 0 ? 100 : 0), 0)];
  })));
}

/** The game and the arena side by side; `apart` = the mean difference with its own 90% range, over raids and not over throws of the dice. */
function printTrust(pairs: readonly Pair[], ways: readonly Way[]): void {
  const raids = (list: readonly Pair[]): Pair[][] => {
    const by = new Map<string, Pair[]>();
    for (const p of list) {
      const key = `${p.bot} ${p.seed} ${p.raid} ${p.size}`;
      by.set(key, [...(by.get(key) ?? []), p]);
    }
    return [...by.values()];
  };
  const READ: [string, (r: RaidResult) => number, number][] = [
    ['held %', (r) => (r.held ? 100 : 0), 1], ['killed % of the monsters', (r) => (100 * r.killed) / r.monsters, 1], ['seconds', (r) => r.seconds, 1], ['first strike after s', (r) => r.contact, 1],
    ['walls lost', (r) => r.walls, 2], ['turrets lost', (r) => r.turrets, 2], ['otters down', (r) => r.downed, 2], ['monsters got in', (r) => r.entered, 1],
    ['kills of the otters %', (r) => (100 * (r.arms.otterGun?.kills ?? 0)) / Math.max(1, r.killed), 1],
  ];
  const tell = (name: string, list: readonly Pair[]): void => {
    if (list.length === 0) return;
    const each = raids(list);
    console.log(`\n${name}: ${each.length} raids, ${list.length} times each in the game and in the arena`);
    console.log(table(['', 'game', ...ways.flatMap((way) => [way, 'apart', '90% range'])], READ.map(([what, of, digits]) => [
      what,
      mean(list.map((p) => of(p.game))).toFixed(digits),
      ...ways.flatMap((way) => {
        const there = (p: Pair): number => of(p.arena[way] as RaidResult);
        const gaps = each.map((r) => mean(r.map((p) => there(p) - of(p.game))));
        const gap = mean(gaps);
        const error = Math.sqrt(gaps.reduce((n, x) => n + (x - gap) ** 2, 0) / Math.max(1, gaps.length - 1) / gaps.length);
        return [mean(list.map(there)).toFixed(digits), gap.toFixed(digits), `${(gap - Z90 * error).toFixed(digits)} to ${(gap + Z90 * error).toFixed(digits)}`];
      }),
    ])));
  };
  tell('All', pairs);
  for (const size of [...new Set(pairs.map((p) => p.size))]) tell(`${size} times the size of the raid`, pairs.filter((p) => p.size === size));
  tell('Raids that are held sometimes and sometimes not, in either of the two', raids(pairs).filter((r) => { const h = r.flatMap((p) => [p.game.held, ...Object.values(p.arena).map((x) => x.held)]); return h.includes(true) && h.includes(false); }).flat());
  for (const p of pairs) for (const [where, r] of [['game', p.game] as const, ...Object.entries(p.arena)]) if (r.fault) console.log(`FAULT ${p.bot} ${p.seed}, raid ${p.raid + 1}, ${where}: ${r.fault}`);
}

changeRules(CHANGES);
if (inThread) TRUST ? serve((job: Thread) => ('bank' in job ? harvest(job.bank) : 'lever' in job ? pulls(job.lever) : trust(job.raid))) : serve(work);
else await (TRUST ? mainTrust() : main());
