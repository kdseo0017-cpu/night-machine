/** Keeps the book of one game, whoever plays it: what was there each day, what was built when, and how each raid went. */
import type { Sim, World } from '../../src/core/types';
import { calendarTick, dayTicks, dutyOf, hourTicks, skyAt } from '../../src/sim/battle/calendar';
import { isOuterTile, modulesOf } from '../../src/sim/battle/derive';
import { total } from '../../src/sim/battle/goods';
import { hasWork } from '../../src/sim/battle/mind';
import { sideOf } from '../../src/sim/battle/raid';
import type { GameCommand, GameEvent } from '../../src/sim/types';
import { nearest } from './near';
import { SIDES, type Counts, type Side } from './layout';

export const GOODS = ['ore', 'stone', 'steel', 'shale', 'component'] as const;

/** One day, as it stood at its end. */
export interface Day {
  day: number;
  goods: Counts;
  /** Working turrets by kind, and the outer tiles by the step of their wall, the open or broken ones last. */
  turrets: Counts;
  walls: number[];
  modules: number;
  tier: number;
  /** Hours of the shift in which an otter on its feet had nothing to do, and all of them. */
  idle: number;
  shift: number;
  /** Orders given in it, by type. */
  orders: Counts;
}

export interface Built {
  def: string;
  kind: string;
  /** Hours since midnight before day 1. */
  hour: number;
  x: number;
  y: number;
}

export interface RaidStory {
  day: number;
  hour: number;
  side: Side;
  monsters: Counts;
  turrets: Counts;
  /** Working turrets by the side of the hull they stand on; one on a corner counts for both. */
  toward: number;
  walls: number[];
  modules: number;
  lever: number;
  contact: number;
  seconds: number;
  wallsLost: number;
  turretsLost: number;
  downed: number;
  held: boolean;
  kills: Counts;
  /** Orders from the alarm to the end, by type. */
  orders: Counts;
  /**
   * What waiting with the lever brought: hours of work the otters did between the alarm and the lever. And what it was
   * risked for: tiles from the nearest monster to the machine when the lever went down, and seconds for which a monster had
   * then been in range of a turret that had no power; -1 and 0 = the lever never went down.
   */
  gained: number;
  near: number;
  bare: number;
  /** Wrecks and dented tiles at the alarm, and hours until all wrecks were raised again; -1 = never. */
  wrecks: number;
  dents: number;
  mended: number;
}

export interface Book {
  name: string;
  days: Day[];
  built: Built[];
  research: { project: string; hour: number }[];
  raids: RaidStory[];
  /** Where it ended: '' = it still lives. */
  end: string;
  endHour: number;
  /** Goods made, used up and dug in all. */
  made: Counts;
  used: Counts;
  /** Every order that was refused, by type and reason. */
  refused: Counts;
  /** What the watchman says of a bot (./watchman.ts). */
  invalid?: string[];
}

const bump = (counts: Counts, key: string, by = 1): void => {
  counts[key] = (counts[key] ?? 0) + by;
};

export class Keeper {
  readonly book: Book;
  private readonly every: number;
  private today: Day | null = null;
  private jobs: { kind: string; tile: number; def: string }[] = [];
  private hurt: RaidStory | null = null;
  /** The doors and walls of each step; rules from before the steps have one of each. */
  private readonly walls: readonly { wall: string; door: string }[];

  /** `book` = what was kept of the same game so far, when other rules take it over. */
  constructor(name: string, private readonly sim: Sim, private readonly world: World, book?: Book) {
    this.today = book?.days.at(-1) ?? null;
    const last = book?.raids.at(-1);
    if (last?.held && last.mended < 0) this.hurt = last;
    this.book = book ?? { name, days: [], built: [], research: [], raids: [], end: '', endHour: 0, made: {}, used: {}, refused: {} };
    this.walls = (sim.config.battle.walls as { steps: { wall: string; door: string }[] } | undefined)?.steps ?? [{ wall: 'wall', door: 'door' }];
    this.every = Math.round(hourTicks(sim.config) / 6);
  }

  private get hour(): number {
    const b = this.world.state.battle!;
    return calendarTick(b, this.world.clock) / hourTicks(this.sim.config);
  }

  private dayNow(): Day {
    const { day } = skyAt(this.sim.config, calendarTick(this.world.state.battle!, this.world.clock));
    if (this.today?.day !== day) {
      this.today = { day, goods: {}, turrets: {}, walls: [], modules: 0, tier: 0, idle: 0, shift: 0, orders: {} };
      this.book.days.push(this.today);
    }
    return this.today;
  }

  private turretsNow(): Counts {
    const out: Counts = {};
    for (const m of Object.values(this.world.state.map.mount)) if (!m.wrecked) bump(out, m.def);
    return out;
  }

  /** Outer tiles of the closed part by the step of what stands there. */
  private wallsNow(): number[] {
    const { map, battle: b } = this.world.state;
    const out = this.walls.map(() => 0).concat(0);
    for (const m of modulesOf(b!)) {
      for (let i = 0; m.closed && i < b!.deck.size ** 2; i++) {
        const tile = (m.y + Math.floor(i / b!.deck.size)) * map.width + m.x + (i % b!.deck.size);
        if (!isOuterTile(b!, map.width, tile)) continue;
        const what = map.base[String(tile)];
        const k = what && !what.wrecked ? this.walls.findIndex((s) => s.wall === what.def || s.door === what.def) : -1;
        const at = k < 0 ? this.walls.length : k;
        out[at] = (out[at] ?? 0) + 1;
      }
    }
    return out;
  }

  /** Before each step, with the orders that it will carry out. */
  before(commands: readonly GameCommand[]): void {
    const b = this.world.state.battle!;
    const day = this.dayNow();
    const raid = b.raid ? this.book.raids.at(-1) : undefined;
    for (const c of commands) {
      bump(day.orders, c.type);
      if (raid) bump(raid.orders, c.type);
    }
    if (raid && !b.leverDown) {
      raid.gained += b.otters.filter((o) => !o.down && hasWork(o)).length / hourTicks(this.sim.config);
      const { near, inRange } = nearest(this.world, this.sim.config);
      raid.near = near;
      if (inRange) raid.bare += 1 / this.sim.config.tickRate;
    }
    this.jobs = b.jobs.map((j) => ({ kind: j.kind, tile: j.tile, def: j.layer === 'deck' ? 'module' : j.def }));
  }

  after(events: readonly GameEvent[], rejected: readonly { command: GameCommand; reason: string }[]): void {
    const { config } = this.sim;
    const { map } = this.world.state;
    const b = this.world.state.battle!;
    const day = this.dayNow();
    for (const r of rejected) bump(this.book.refused, `${r.command.type} ${r.reason}`);
    for (const e of events) {
      if (e.type === 'job.done') {
        const job = this.jobs.find((j) => j.kind === e.kind && j.tile === e.tile);
        const def = job?.def || map.base[String(e.tile)]?.def || '';
        this.book.built.push({ def, kind: e.kind, hour: this.hour, x: (e.tile % map.width) - b.deck.x, y: Math.floor(e.tile / map.width) - b.deck.y });
      } else if (e.type === 'research.done') this.book.research.push({ project: e.project, hour: this.hour });
      else if (e.type === 'raid.alarm') this.alarm(e.dirX, e.dirY);
    }
    const raid = this.book.raids.at(-1);
    const r = b.records.at(-1);
    if (raid && r && raid.seconds < 0) {
      const at = (tick: number): number => (tick < 0 ? -1 : (tick - r.alarmTick) / config.tickRate);
      if (!b.raid || this.world.over) {
        Object.assign(raid, { lever: at(r.leverTick), contact: at(r.contactTick), seconds: at(this.world.clock.tick), wallsLost: r.wallsWrecked, turretsLost: r.turretsWrecked, downed: r.downed.length, held: !this.world.over, kills: { ...r.kills } });
        this.hurt = raid;
      }
    }
    if (this.hurt && !Object.values(map.base).some((x) => x.wrecked) && !Object.values(map.mount).some((x) => x.wrecked)) {
      this.hurt.mended = this.hour - this.hurt.hour;
      this.hurt = null;
    }
    if (this.world.clock.tick % this.every === 0 || this.world.over) {
      if (!b.raid && !b.leverDown) {
        for (const o of b.otters) {
          if (o.down || dutyOf(config, calendarTick(b, this.world.clock), o) !== 'work') continue;
          day.shift += 1 / 6;
          if (!(hasWork(o) || o.meal || o.care || o.bed >= 0 || o.asleep)) day.idle += 1 / 6;
        }
      }
      day.goods = Object.fromEntries(GOODS.map((item) => [item, total(b, item)]));
      day.turrets = this.turretsNow();
      day.walls = this.wallsNow();
      day.modules = 1 + b.joined.length;
      day.tier = b.tier ?? 1;
    }
    this.book.endHour = this.hour;
    if (this.world.over) this.book.end = this.world.over.reason;
  }

  private alarm(dirX: number, dirY: number): void {
    const { map } = this.world.state;
    const b = this.world.state.battle!;
    const monsters: Counts = {};
    for (const m of b.monsters) bump(monsters, m.def);
    const side = SIDES[sideOf({ dirX, dirY })] as Side;
    const [dx, dy] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[SIDES.indexOf(side)] as readonly [number, number];
    const inside = (t: number): boolean => modulesOf(b).some((m) => m.closed && t % map.width >= m.x && t % map.width < m.x + b.deck.size && Math.floor(t / map.width) >= m.y && Math.floor(t / map.width) < m.y + b.deck.size);
    this.book.raids.push({
      day: this.dayNow().day, hour: this.hour, side, monsters, turrets: this.turretsNow(),
      toward: Object.entries(map.mount).filter(([key, m]) => !m.wrecked && !inside(Number(key) + dy * map.width + dx)).length,
      walls: this.wallsNow(), modules: 1 + b.joined.length, lever: -1, contact: -1, seconds: -1, wallsLost: 0, turretsLost: 0, downed: 0, held: false, kills: {}, orders: {}, gained: 0, near: -1, bare: 0,
      wrecks: Object.values(map.base).filter((x) => x.wrecked).length, dents: Object.keys(b.damage).length, mended: -1,
    });
  }

  close(): Book {
    const b = this.world.state.battle!;
    this.book.made = { ...b.made };
    this.book.used = { ...b.used };
    return this.book;
  }
}

/** Has the calendar come to the end of this day? */
export const past = (sim: Sim, world: World, days: number): boolean => calendarTick(world.state.battle!, world.clock) >= days * dayTicks(sim.config);
