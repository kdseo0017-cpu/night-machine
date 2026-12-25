/**
 * What raids cost the crew: bots play the same seeds to the end of a day, and every otter is looked at six times an hour.
 *   node dist/tools/recovery.mjs [bots=standard,sensible] [from=1] [seeds=6] [days=20] [stops=0] [out=a.json]
 *   node dist/tools/recovery.mjs sum a.json b.json ...
 * `stops=50`: whoever bleeds on its feet with less health than that is told to see to itself, as a player would do; the bots never do.
 * Parts with other seeds can run side by side and be summed. It only looks: no rule is changed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { battleConfig } from '../src/config';
import { createGameSim } from '../src/sim';
import { calendarTick, dutyOf, hourTicks } from '../src/sim/battle/calendar';
import { hasWork } from '../src/sim/battle/mind';
import { BOTS, battleBot, type BotName } from './bots/battlebots';

interface Game {
  bot: string;
  seed: number;
  /** Day on which it ended, and whether it was still going then. */
  day: number;
  alive: boolean;
  raids: number;
  cleared: number;
  downs: number;
  /** Otter-hours of the colony clock: in a bed, down, on rest cure, and of those lying in bed in what would be hours of work. */
  bed: number;
  down: number;
  cure: number;
  bedByDay: number;
  /** Hours of work of the day shift between raids in which nobody at all worked, and the longest run of them. */
  dayHours: number;
  still: number;
  longest: number;
  /** Health of each otter at each alarm. */
  health: number[];
}

const option = (name: string, other: string): string => process.argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? other;

function play(bot: BotName, seed: number, days: number, stops: number): Game {
  const sim = createGameSim(battleConfig);
  const world = sim.createWorld(seed);
  const act = battleBot(bot, battleConfig);
  const b = world.state.battle;
  if (!b) throw new Error('no battle');
  const hour = hourTicks(battleConfig);
  const every = Math.round(hour / 6);
  const day = hour * battleConfig.battle.time.hoursPerDay;
  const game: Game = { bot, seed, day: 0, alive: true, raids: 0, cleared: 0, downs: 0, bed: 0, down: 0, cure: 0, bedByDay: 0, dayHours: 0, still: 0, longest: 0, health: [] };
  let run = 0;
  let looked = -1;
  while (!world.over && calendarTick(b, world.clock) < days * day && world.clock.tick < 2 * days * day) {
    const { events } = sim.step(world, [...act(world), ...b.otters.filter((o) => !o.down && o.bleeding > 0 && o.stopping === 0 && o.hp < stops).map((o) => ({ type: 'otter.stop', otter: o.id }) as const)]);
    for (const e of events) {
      if (e.type === 'raid.alarm') game.health.push(...b.otters.map((o) => o.hp));
      else if (e.type === 'raid.cleared') game.cleared++;
      else if (e.type === 'otter.down' && e.cause === 'hurt') game.downs++;
    }
    const now = calendarTick(b, world.clock);
    if (now % every !== 0 || now === looked) continue;
    looked = now;
    const work = b.otters.filter((o) => dutyOf(battleConfig, now, o) === 'work');
    for (const o of b.otters) {
      const lies = o.bed >= 0 && !o.care && (o.down || o.asleep);
      if (lies) game.bed += 1 / 6;
      if (lies && work.includes(o)) game.bedByDay += 1 / 6;
      if (o.down) game.down += 1 / 6;
      if (o.activity === 'cure') game.cure += 1 / 6;
    }
    if (b.raid || work.length === 0) continue;
    game.dayHours += 1 / 6;
    // Nobody at anything, and somebody lies there for it: that is what a crew that never recovers looks like.
    const stopped = !b.otters.some((o) => !o.down && !o.asleep && (hasWork(o) || o.care !== null)) && b.otters.some((o) => o.down || o.asleep);
    run = stopped ? run + 1 / 6 : 0;
    if (stopped) game.still += 1 / 6;
    game.longest = Math.max(game.longest, run);
  }
  game.day = calendarTick(b, world.clock) / day;
  game.alive = !world.over;
  game.raids = b.records.length;
  return game;
}

function report(games: Game[]): void {
  const sum = (list: Game[], of: (g: Game) => number): number => list.reduce((n, g) => n + of(g), 0);
  for (const bot of [...new Set(games.map((g) => g.bot))]) {
    const mine = games.filter((g) => g.bot === bot);
    const raids = sum(mine, (g) => g.raids);
    const health = mine.flatMap((g) => g.health);
    const mean = health.reduce((n, h) => n + h, 0) / Math.max(1, health.length);
    const per = (n: number): string => (n / Math.max(1, raids)).toFixed(2);
    console.log(`${bot}: ${mine.length} games, alive ${mine.filter((g) => g.alive).length}, ended on day ${mine.map((g) => g.day.toFixed(1)).join(' ')}`);
    console.log(`  raids ${raids}, cleared ${sum(mine, (g) => g.cleared)}; beaten down a raid ${per(sum(mine, (g) => g.downs))}`);
    console.log(`  otter-hours a raid: in bed ${per(sum(mine, (g) => g.bed))} (in hours of work ${per(sum(mine, (g) => g.bedByDay))}), down ${per(sum(mine, (g) => g.down))}, rest cure ${per(sum(mine, (g) => g.cure))}`);
    console.log(`  hours of work in which nobody works because somebody lies there: ${((100 * sum(mine, (g) => g.still)) / Math.max(1, sum(mine, (g) => g.dayHours))).toFixed(1)}%, longest run ${Math.max(...mine.map((g) => g.longest)).toFixed(1)} h (by game ${mine.map((g) => g.longest.toFixed(1)).join(' ')})`);
    console.log(`  health at the alarm: mean ${mean.toFixed(0)}, below 50 ${((100 * health.filter((h) => h < 50).length) / Math.max(1, health.length)).toFixed(0)}%, down ${((100 * health.filter((h) => h <= 0).length) / Math.max(1, health.length)).toFixed(0)}%`);
  }
}

if (process.argv[2] === 'sum') report(process.argv.slice(3).flatMap((file) => JSON.parse(readFileSync(file, 'utf8')) as Game[]));
else {
  const bots = option('bots', 'standard,sensible').split(',').filter((x): x is BotName => (BOTS as readonly string[]).includes(x));
  const from = Number(option('from', '1'));
  const games = bots.flatMap((bot) => Array.from({ length: Number(option('seeds', '6')) }, (_, i) => play(bot, from + i, Number(option('days', '20')), Number(option('stops', '0')))));
  const out = option('out', '');
  if (out) writeFileSync(out, JSON.stringify(games));
  report(games);
}
