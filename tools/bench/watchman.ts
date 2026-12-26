/**
 * The watchman of all bot runs. A bot that has stopped playing gives numbers like any other, and nobody sees it in them: so
 * each game is watched, and the report of a bot whose games were none opens with INVALID and why.
 * - Quiet: it ordered nothing that would change its base for two days, while goods to build with piled up. Only hours in
 *   which one can build count: the machine stands and no raid is on.
 * - Idle: for two days of the shift in such hours most otters on their feet had nothing to do.
 * - Unused: a thing was open to it (researched, or free from the start) and paid for in such hours for two days in all, and
 *   it never had one. A bot that means to do without says so (`leaves`); a thing that is new in the rules is on nobody's
 *   list, so it shows up here until the bots know it or somebody writes down that they need not.
 */
import type { GameConfig, Goods } from '../../src/config';
import type { World } from '../../src/core/types';
import { calendarTick, dutyOf, hourTicks, skyAt } from '../../src/sim/battle/calendar';
import { materials, total } from '../../src/sim/battle/goods';
import { hasWork } from '../../src/sim/battle/mind';
import { moduleCap } from '../../src/sim/battle/tier';
import type { BattleState } from '../../src/sim/battle/types';
import type { GameCommand } from '../../src/sim/types';

const QUIET_DAYS = 2;
const OPEN_DAYS = 2;
/** Goods to build with, and how many pieces more of one than at the last order are a pile. */
const TO_BUILD = ['steel', 'stone', 'component'] as const;
const PILE = 50;
/** Shift hours in a row that are looked at, and the share of them without work that makes a base idle. */
const IDLE_DAYS = 2;
const IDLE = 2 / 3;
/** Working hours of an otter in a day. */
const SHIFT_HOURS = 12;

/** Orders by which a base becomes another one. Levers, driving, digging and repairs keep it as it is. */
const MAKES = new Set<GameCommand['type']>(['build.place', 'crop.mark', 'module.place', 'generator.upgrade', 'research.choose', 'research.line', 'target.set', 'mount.move', 'object.move', 'demolish.order']);

interface Thing {
  id: string;
  cost: Goods;
  open: (b: BattleState) => boolean;
  has: (b: BattleState) => boolean;
}

/** Everything that can be ordered: buildings, furniture, racks for crops, a module, the next tier of the generator. */
function thingsOf({ battle }: GameConfig): Thing[] {
  const found = (needs: string | undefined) => (b: BattleState): boolean => !needs || b.research.done.includes(needs);
  const planned = (id: string) => (b: BattleState): boolean => b.jobs.some((j) => j.def === id);
  return [
    ...Object.entries(battle.structures).filter(([, x]) => !x.undecided).map(([id, x]): Thing => ({ id, cost: materials(battle, x.cost), open: found(x.needs), has: planned(id) })),
    ...Object.entries(battle.objects).filter(([, x]) => x.buildable).map(([id, x]): Thing => ({ id, cost: materials(battle, x.cost), open: found(x.needs), has: (b) => planned(id)(b) || b.objects.some((o) => o.def === id) })),
    ...Object.entries(battle.day.crops).map(([id, x]): Thing => ({ id, cost: x.cost, open: found(x.needs), has: (b) => planned(id)(b) || Object.values(b.crops).some((c) => c.def === id) })),
    { id: 'module', cost: battle.day.module.cost, open: (b) => battle.growth !== undefined && 1 + b.joined.length < moduleCap({ b, cfg: battle }), has: (b) => b.joined.length > battle.start.modules.length || b.jobs.some((j) => j.layer === 'deck') },
    // Rules from before the tiers have none.
    ...((battle.growth as GameConfig['battle']['growth'] | undefined)?.tiers ?? []).slice(1).map((t, i): Thing => ({ id: `generator tier ${i + 2}`, cost: t.cost, open: (b) => b.tier === i + 1 && found(t.needs)(b), has: (b) => b.tier >= i + 2 || b.jobs.some((j) => j.kind === 'upgrade') })),
  ];
}

export class Watchman {
  private readonly things: Thing[];
  private readonly every: number;
  private readonly had = new Set<string>();
  /** Hours in which a thing was open and could be paid. */
  private readonly open = new Map<string, number>();
  private still = 0;
  private from = 0;
  private stock: Record<string, number> | null = null;
  private readonly quiet: string[] = [];
  /** Hours of the shift in a row, the last days of them: otters on their feet, and those without work. */
  private shifts: { otters: number; idle: number }[] = [];

  constructor(private readonly config: GameConfig, private readonly leaves: readonly string[] = []) {
    this.things = thingsOf(config);
    this.every = hourTicks(config);
  }

  /** After each step, with its orders and those of them that were refused. */
  see(world: World, commands: readonly GameCommand[], rejected: readonly { command: GameCommand }[]): void {
    const b = world.state.battle;
    if (!b) return;
    if (!this.stock || commands.some((c) => MAKES.has(c.type) && !rejected.some((r) => r.command === c))) this.begin(world, b);
    if (world.clock.tick % this.every !== 0 || b.raid || b.leverDown || b.travel.phase !== 'anchored') return;
    if (++this.still >= QUIET_DAYS * this.config.battle.time.hoursPerDay) {
      const more = TO_BUILD.filter((item) => total(b, item) >= (this.stock?.[item] ?? 0) + PILE);
      if (more.length > 0) this.quiet.push(`no order to build, make or find out anything from day ${this.from} to day ${this.today(world, b)}, while ${more.map((item) => `${item} went from ${this.stock?.[item] ?? 0} to ${total(b, item)}`).join(' and ')}`);
      // Told once for each stretch.
      this.begin(world, b);
    }
    this.lookAtOtters(world, b);
    for (const { id, cost, open, has } of this.things) {
      if (this.had.has(id)) continue;
      if (has(b) || [world.state.map.base, world.state.map.mount].some((of) => Object.values(of).some((x) => x.def === id))) this.had.add(id);
      else if (open(b) && Object.keys(cost).every((item) => total(b, item) >= (cost[item] ?? 0))) this.open.set(id, (this.open.get(id) ?? 0) + 1);
    }
  }

  private lookAtOtters(world: World, b: BattleState): void {
    const now = calendarTick(b, world.clock);
    const on = b.otters.filter((o) => !o.down && dutyOf(this.config, now, o) === 'work');
    if (on.length === 0) return;
    this.shifts.push({ otters: on.length, idle: on.filter((o) => !hasWork(o) && !o.meal && !o.care && o.bed < 0 && !o.asleep).length });
    // As many hours as the shifts of these days have, whoever works in them.
    const hours = IDLE_DAYS * SHIFT_HOURS;
    if (this.shifts.length < hours) return;
    const sum = (of: (x: { otters: number; idle: number }) => number): number => this.shifts.reduce((n, x) => n + of(x), 0);
    if (sum((x) => x.idle) > IDLE * sum((x) => x.otters)) {
      this.quiet.push(`otters with nothing to do in ${Math.round((100 * sum((x) => x.idle)) / sum((x) => x.otters))}% of their shift for two days up to day ${this.today(world, b)}`);
      this.shifts = [];
    } else this.shifts.shift();
  }

  private begin(world: World, b: BattleState): void {
    this.still = 0;
    this.from = this.today(world, b);
    this.stock = Object.fromEntries(TO_BUILD.map((item) => [item, total(b, item)]));
  }

  private today(world: World, b: BattleState): number {
    return skyAt(this.config, calendarTick(b, world.clock)).day;
  }

  /** Why these numbers are none; empty = it was a game. */
  verdict(): string[] {
    const hours = OPEN_DAYS * this.config.battle.time.hoursPerDay;
    const unused = [...this.open].filter(([id, n]) => n >= hours && !this.had.has(id) && !this.leaves.includes(id)).map(([id]) => `never had a ${id}, though it was open and paid for`);
    return [...this.quiet, ...unused];
  }
}

/** The first lines of a report: how many of the games were none, and why; nothing when all of them were games. */
export function warnings(name: string, verdicts: readonly (readonly string[])[]): string[] {
  const bad = verdicts.filter((v) => v.length > 0);
  if (bad.length === 0) return [];
  // Days and amounts differ from game to game; the kind of fault is what counts.
  const kinds = new Map<string, { n: number; first: string }>();
  for (const v of bad) {
    const seen = new Set<string>();
    for (const why of v) {
      const kind = why.startsWith('no order') ? 'no order' : why.startsWith('otters with') ? 'idle' : why;
      if (seen.has(kind)) continue;
      seen.add(kind);
      const known = kinds.get(kind);
      if (known) known.n++;
      else kinds.set(kind, { n: 1, first: why });
    }
  }
  return [`INVALID: ${name}, ${bad.length} of ${verdicts.length} games. Do not read its numbers as those of a player.`, ...[...kinds.values()].sort((p, q) => q.n - p.n).map(({ n, first }) => `  in ${n}: ${first}`)];
}
