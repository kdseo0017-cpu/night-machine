/**
 * One run on screen: turns real time into simulation ticks, sends the player's commands and records them, or plays
 * a record back. The only place in the UI that steps the world; nothing in the UI writes to it.
 */
import { readDiary, write, type Entry } from './diary';
import { faults, type Fault } from './faults';
import type { HowItRan, Stretch } from './howItRan';
import { START_CONFIGS, type StartId } from '../config';
import { Recorder, hashWorld, loadWorld, saveWorld, type CommandLog } from '../core';
import type { Sim, World } from '../core/types';
import { createGameSim } from '../sim';
import { readBattle, type Board } from '../sim/battle/battle';
import { calendarTick, hourTicks, skyAt, type Sky } from '../sim/battle/calendar';
import { lengthOf, onGround } from '../sim/battle/travel';
import { DIAGONAL_STEP, STRAIGHT_STEP } from '../sim/pathfinding/types';
import type { BattleState, Monster, Stride } from '../sim/battle/types';
import type { Newcomer } from '../sim/battle/crew';
import type { GameCommand, GameEvent } from '../sim/types';

/**
 * A record file: the command log, and the hash of the world it ends in, to prove that a replay matches. The hash is empty
 * when a fault broke the run off: its world was left in the middle of a tick.
 */
export interface RecordFile extends CommandLog {
  endHash: string;
  /** How it ran on the player's computer. A replay does not look at it. */
  ran?: HowItRan;
  /** Faults of the game since the page was opened (./faults.ts). A replay does not look at them either. */
  faults?: Fault[];
}

/** The save slot: the world, and the record that led to it, so that a loaded run can still be saved as a record. */
export interface SlotFile {
  format: 'night-machine-slot';
  world: string;
  log: CommandLog;
  /** Grows with every save: tells the newest from the oldest. */
  number: number;
  /** What the log says; an older save has none. */
  diary?: Entry[];
}

/** A fresh run. */
export interface NewRun {
  seed: number;
  start: StartId;
  /** The otters chosen for it; without them the fixed ones. */
  crew?: Newcomer[];
}

/** One simulation for each way to start: they differ only in their config. */
export const SIMS: Record<StartId, Sim> = { beginning: createGameSim(START_CONFIGS.beginning), lastDay: createGameSim(START_CONFIGS.lastDay), bigRaid: createGameSim(START_CONFIGS.bigRaid), dayBefore: createGameSim(START_CONFIGS.dayBefore) };
const START_IDS = Object.keys(SIMS) as StartId[];

export function startOf(configHash: string): StartId | undefined {
  return START_IDS.find((id) => SIMS[id].configHash === configHash);
}

/**
 * Configs of earlier pages that differ from the present ones in numbers alone, or in how a new game begins: whatever a save holds means the same here,
 * so it opens, and the run goes on with the present numbers. Only what is listed opens. A change of what the state means
 * gets a new `version` instead, and leaves this list empty.
 */
export const EARLIER: ReadonlyMap<string, StartId> = new Map<string, StartId>([]);

/** Between the configs that a run was played with, one after the other, in its log. No page has such a config: its orders alone do not lead to the same run again, so it cannot be watched. */
const THEN = '+';

/** The config a run was played with last, by its log. */
const lastConfig = ({ configHash }: Pick<CommandLog, 'configHash'>): string => configHash.slice(configHash.lastIndexOf(THEN) + 1);

export interface Spot {
  x: number;
  y: number;
}

/** How far the machine has driven, in tiles: east and south of where it began, and in all. */
export interface Driven extends Spot {
  gone: number;
}

interface Track extends Spot {
  px: number;
  py: number;
  /** How far the ground has carried it past its tile: gone in a moment when it takes hold of the machine. */
  slip: { x: number; y: number };
}

/**
 * At these moments a faster speed drops to 1x, and nothing brings it back (docs/design/raids-screen.md, 1.6): the alarm,
 * its first strike, food that will not last until the light, the warning before the dark, every start of the grace, fuel that will not last, the light and the
 * notice of it.
 */
const SLOWS: ReadonlySet<GameEvent['type']> = new Set(['raid.alarm', 'raid.contact', 'food.short', 'era.warning', 'era.grace', 'era.short', 'era.lightSoon', 'era.light']);

/** Longest stretch of real time one frame may catch up on. */
const MAX_FRAME = 0.1;

export class Session {
  readonly sim: Sim;
  readonly start: StartId;
  readonly world: World;
  /** The record being watched, or null while the player plays. */
  readonly playback: RecordFile | null;
  speed = 1;
  paused = false;
  /** A fault broke the rules off in the middle, so the world may be half changed: nothing goes on from it, and nothing saves it. */
  broken: Fault | null = null;
  /** What has happened in the last day. */
  readonly diary: Entry[];
  /** How it ran on this page. The page fills it in; nothing in the run looks at it, and no save keeps it. */
  readonly ran: Stretch[] = [];
  /** For how many ticks of the working day a machine, by its id, has waited for an otter, and when that was counted last (./waits.ts). No save keeps it. */
  readonly waits = new Map<number, { waited: number; seen: number }>();

  private readonly recorder: Recorder;
  /** What the log says of its config: more than one for a run from an earlier page. */
  private readonly configs: string;
  private queue: GameCommand[] = [];
  private entry = 0;
  /** Ticks owed, as a fraction: also how far the picture is between the last two ticks. */
  private owed = 0;
  /** How often the world was changed, and the board as it was read since. */
  private steps = 0;
  private known: { tick: number; steps: number; board: Board } | null = null;
  private readonly monsters = new Map<number, Track>();
  private readonly otters = new Map<number, Track>();
  /** Where the machine has driven to, at the last two ticks. */
  private driven: Driven = { x: 0, y: 0, gone: 0 };
  private drivenBefore = this.driven;
  /** The way the picture was on at the last tick, how far it was beside the stair, and what is left of the last change of ways. */
  private line = { way: '', x: 0, y: 0, restX: 0, restY: 0 };

  constructor(from: NewRun | RecordFile | SlotFile) {
    this.playback = 'entries' in from ? from : null;
    this.start = 'start' in from ? from.start : (startOf('log' in from ? lastConfig(from.log) : from.configHash) ?? ('log' in from ? EARLIER.get(lastConfig(from.log)) : undefined) ?? 'beginning');
    this.sim = SIMS[this.start];
    this.diary = 'log' in from ? readDiary(structuredClone(from.diary)) : [];
    if ('log' in from) {
      const { configHash } = this.sim;
      this.world = loadWorld(from.world, this.sim.config.version);
      const { meta } = this.world;
      const earlier = EARLIER.get(meta.configHash) === this.start && meta.configHash === lastConfig(from.log);
      this.configs = earlier ? `${from.log.configHash}${THEN}${configHash}` : from.log.configHash;
      if (earlier) meta.configHash = configHash;
      this.recorder = new Recorder(this.sim, this.world, { ...from.log, configHash: lastConfig({ configHash: this.configs }) });
    } else {
      this.world = this.sim.createWorld(from.seed);
      this.configs = this.sim.configHash;
      this.recorder = new Recorder(this.sim, this.world);
      // The first order of the run, so that its record and its saves hold them.
      if ('start' in from && from.crew) this.recorder.order([{ type: 'crew.choose', crew: from.crew }]);
    }
    this.track();
    this.drivenBefore = this.driven;
  }

  /** The otters that were chosen for this run, or undefined when it has the fixed ones. */
  get crew(): Newcomer[] | undefined {
    const first = (this.playback ?? this.recorder.log).entries[0];
    const chosen = first?.tick === 0 ? first.commands.find((c) => c.type === 'crew.choose') : undefined;
    return chosen && structuredClone(chosen.crew);
  }

  /** What the save slot keeps. */
  slot(number = 0): SlotFile {
    return { format: 'night-machine-slot', number, world: saveWorld(this.world), log: this.log(), diary: structuredClone(this.diary) };
  }

  private log(): CommandLog {
    return { ...structuredClone(this.recorder.log), configHash: this.configs };
  }

  /**
   * Is this save an earlier moment of this very run? The same start and seed with the same orders up to then lead to the
   * same world, so nothing has to be written down to tell runs apart.
   */
  cameFrom({ log }: SlotFile): boolean {
    const mine = this.playback ?? this.recorder.log;
    const configs = this.playback ? this.playback.configHash : this.configs;
    if (log.seed !== mine.seed || !`${configs}${THEN}`.startsWith(`${log.configHash}${THEN}`) || log.endTick > this.world.clock.tick) return false;
    const { endTick } = log;
    const until = (entries: CommandLog['entries']): string => JSON.stringify(entries.filter((e) => e.tick < endTick));
    // Orders given in the pause in which it was saved: this run may have had more of them since.
    const last = (entries: CommandLog['entries']): GameCommand[] => entries.find((e) => e.tick === endTick)?.commands ?? [];
    const then = last(log.entries);
    return until(log.entries) === until(mine.entries) && JSON.stringify(then) === JSON.stringify(last(mine.entries).slice(0, then.length));
  }

  /** Where the run stands on the calendar. */
  get sky(): Sky {
    return skyAt(this.sim.config, calendarTick(this.battle, this.world.clock));
  }

  get hourTicks(): number {
    return hourTicks(this.sim.config);
  }

  private get battle(): BattleState {
    const b = this.world.state.battle;
    if (!b) throw new Error('no battle');
    return b;
  }

  get seed(): number {
    return this.world.meta.seed;
  }

  /** The end of the battle, or of the record. */
  get ended(): boolean {
    return this.world.over !== null || (this.playback !== null && this.world.clock.tick >= this.playback.endTick);
  }

  /** Nothing changes between two ticks, so it is read once after each. */
  board(): Board {
    const { state, clock } = this.world;
    const { known } = this;
    if (known && known.tick === clock.tick && known.steps === this.steps && known.board.d === this.sim.derived(this.world).battle && known.board.b === state.battle && known.board.map === state.map && known.board.d.mapRev === state.map.rev && known.board.d.objectsRev === state.battle?.objectsRev) return known.board;
    const board = readBattle(this.sim, this.world);
    if (!board) throw new Error('no battle');
    // Whoever draws or writes something counts it once, too (../sim/battle/battle.ts, `counted`).
    board.d.counts ??= new Map();
    this.known = { tick: clock.tick, steps: this.steps, board };
    return board;
  }

  /** The player's order. While paused it takes effect at once, and no time passes (docs/design/raids-screen.md, 1.7.2). */
  send(command: GameCommand): void {
    if (this.playback || this.ended || this.broken) return;
    this.queue.push(command);
  }

  /** Advances by `seconds` of real time and returns what happened. */
  frame(seconds: number): GameEvent[] {
    const events: GameEvent[] = [];
    if (this.broken) return events;
    if (!this.paused) this.owed += Math.min(seconds, MAX_FRAME) * this.speed * this.sim.config.tickRate;
    while (this.owed >= 1 && !this.ended && !this.broken) {
      this.owed -= 1;
      const now = this.tick();
      events.push(...now);
      if (this.playback) continue;
      this.slow(now);
      // The dark has begun and the machine still stands: one pause, so that a moment of looking away does not end the game.
      if (now.some((e) => e.type === 'era.dark' && e.standing)) {
        this.paused = true;
        this.owed = 0;
      }
    }
    if ((this.paused || this.playback) && !this.broken) {
      const now = this.order();
      events.push(...now);
      if (!this.playback) this.slow(now);
    }
    // A lost run stands still, and nothing sets it going again (docs/design/raids-screen.md, 1.11).
    if (this.world.over && !this.playback && !this.paused) {
      this.speed = 1;
      this.paused = true;
    }
    if (this.ended) this.owed = Math.min(this.owed, 1);
    return events;
  }

  private slow(events: readonly GameEvent[]): void {
    // Food that will not last is told quietly the day before; only in the dark does it slow the game.
    if (this.speed <= 1 || !events.some((e) => SLOWS.has(e.type) && !(e.type === 'food.short' && !e.dark))) return;
    this.speed = 1;
    this.owed = Math.min(this.owed, 1);
  }

  private tick(): GameEvent[] {
    let commands = this.queue;
    this.queue = [];
    if (this.playback) {
      const entry = this.playback.entries[this.entry];
      commands = entry && entry.tick === this.world.clock.tick ? entry.commands : [];
      if (commands.length > 0) this.entry++;
    }
    this.steps++;
    const events = this.rules(() => this.recorder.step(commands));
    if (this.broken) return [];
    faults.during('picture', () => this.track());
    this.note(events);
    return events;
  }

  /** The only door to the rules. What they throw ends the run here; the page then says so. */
  private rules(act: () => GameEvent[]): GameEvent[] {
    try {
      return act();
    } catch (e) {
      this.broken = faults.note('rules', e, { seed: this.seed, tick: this.world.clock.tick });
      this.paused = true;
      this.owed = 0;
      return [];
    }
  }

  /** What is ordered while the clock stands still, and at the end of a record what was ordered then: carried out without a tick. */
  private order(): GameEvent[] {
    let commands = this.queue;
    this.queue = [];
    if (this.playback) {
      const entry = this.ended ? this.playback.entries[this.entry] : undefined;
      commands = entry && entry.tick === this.world.clock.tick ? entry.commands : [];
      this.entry += commands.length > 0 ? 1 : 0;
    }
    if (commands.length === 0) return [];
    this.steps++;
    const events = this.rules(() => this.recorder.order(commands));
    if (this.broken) return [];
    faults.during('picture', () => this.meet());
    this.note(events);
    return events;
  }

  private note(events: readonly GameEvent[]): void {
    if (events.length === 0) return;
    // A line of the diary that fails costs that line, not the run.
    for (const e of events) faults.during('panels', () => write(this.diary, e, this.board(), this.world.clock.tick, this.sky));
  }

  /** Watching a record: skips to the next alarm. */
  skipToNextRaid(): void {
    if (!this.playback) return;
    // Raids come by themselves, so the way there is to play on without a picture.
    const raids = this.battle.records.length;
    const first = this.world.clock.tick;
    while (!this.ended && !this.broken && (this.battle.records.length === raids || this.world.clock.tick === first)) this.tick();
    if (!this.broken) this.order();
  }

  /** The game's clock as the picture sees it, between the last two ticks. */
  get tickNow(): number {
    return this.world.clock.tick - 1 + Math.min(1, this.owed);
  }

  /** Tiles driven so far, east, south and in all, smoothly between two ticks. */
  get ground(): Driven {
    const k = Math.min(1, this.owed);
    const { drivenBefore: p, driven: q } = this;
    return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, gone: p.gone + (q.gone - p.gone) * k };
  }

  /** `card` = the name of the graphics card, where it is known. */
  record(card = ''): RecordFile {
    // It has to be had in any state: of a world that cannot be hashed the orders still tell the way there.
    const endHash = (): string => (this.broken ? '' : (faults.during('saving', () => hashWorld(this.world)) ?? ''));
    const file: RecordFile = this.playback ?? { ...this.log(), endHash: endHash(), ...(this.ran.length > 0 ? { ran: { card, stretches: structuredClone(this.ran) } } : {}) };
    return faults.list.length > 0 ? { ...file, faults: [...(this.playback?.faults ?? []), ...structuredClone(faults.list)] } : file;
  }

  /** Where a monster or an otter is drawn: between its places of the last two ticks. */
  spot(kind: 'monster' | 'otter', id: number): Spot | undefined {
    const track = (kind === 'monster' ? this.monsters : this.otters).get(id);
    if (!track) return undefined;
    const k = Math.min(1, this.owed);
    return { x: track.px + (track.x - track.px) * k, y: track.py + (track.y - track.py) * k };
  }

  /** How far the ground has passed in the picture since the last whole tile. */
  private shown(b: BattleState): Spot {
    const { line } = this;
    const { way } = b.travel;
    const beside = besideStair(b);
    const key = way && way.made > 0 ? `${way.x},${way.y},${way.dx},${way.dy}` : '';
    // A new way begins where the picture is, and what lies between the two is gone within a second.
    if (key !== line.way) [line.restX, line.restY] = [line.x - beside.x, line.y - beside.y];
    else [line.restX, line.restY] = [line.restX, line.restY].map((v) => (Math.abs(v) < 0.002 ? 0 : v * 0.88)) as [number, number];
    line.way = key;
    line.x = beside.x + line.restX;
    line.y = beside.y + line.restY;
    const { x, y } = shiftOf(b);
    return { x: x + line.x, y: y + line.y };
  }

  /** Whoever an order has brought (a raid called by a debug command) has a place in the picture; nobody else is touched. */
  private meet(): void {
    for (const [tracks, movers] of [[this.monsters, this.battle.monsters], [this.otters, this.battle.otters]] as const) {
      for (const { id, x, y } of movers) if (!tracks.has(id)) tracks.set(id, { px: x, py: y, x, y, slip: { x: 0, y: 0 } });
    }
  }

  private track(): void {
    const { battle: b } = this;
    const d = this.sim.derived(this.world).battle;
    this.drivenBefore = this.driven;
    const { x, y } = this.shown(b);
    this.driven = { x: b.travel.x + x, y: b.travel.y + y, gone: b.travel.gone / 1000 };
    // One that stands before the bow is pushed along: the ground slides away under it.
    const pushed = (m: Stride): boolean => !d || d.deck[(m.y - b.travel.step.dy) * d.width + m.x - b.travel.step.dx] === 1;
    follow(this.monsters, b.monsters, (m) => (d && onGround({ b, d }, m as Monster) && !pushed(m) ? { x, y } : null));
    follow(this.otters, b.otters, () => null);
  }
}

/**
 * A slanting way is a stair of straight and slanting steps. The picture takes the line between its ends instead, at one
 * speed: this is how far that line lies beside the stair now, half a tile at most.
 */
export function besideStair({ travel }: Pick<BattleState, 'travel'>): Spot {
  const { way, x, y, step } = travel;
  // Until the first step of a new way the machine still ends the last one of the old.
  if (!way || way.made < 1 || (way.dx === 0 && way.dy === 0)) return { x: 0, y: 0 };
  const share = (lengthOf(x - way.x, y - way.y) + step.done) / lengthOf(way.dx, way.dy);
  const done = shiftOf({ travel });
  return { x: way.x + way.dx * share - x - done.x, y: way.y + way.dy * share - y - done.y };
}

/** The part of a tile the machine has done of the step under way: so far the ground has passed, though its tiles still lie where they were. */
export function shiftOf({ travel: { step } }: Pick<BattleState, 'travel'>): { x: number; y: number } {
  const long = step.dx !== 0 && step.dy !== 0 ? DIAGONAL_STEP / STRAIGHT_STEP : 1;
  const part = step.done / 1000 / long;
  return { x: step.dx * part, y: step.dy * part };
}

function follow<T extends Stride & { id: number }>(tracks: Map<number, Track>, movers: readonly T[], carried: (m: T) => { x: number; y: number } | null): void {
  const alive = new Set<number>();
  for (const m of movers) {
    alive.add(m.id);
    const k = m.cost > 0 ? m.progress / (m.cost * 1000) : 0;
    const old = tracks.get(m.id);
    // Whoever takes hold of the machine glides the last bit instead of jumping.
    const slip = carried(m) ?? (old && Math.hypot(old.slip.x, old.slip.y) > 0.03 ? { x: old.slip.x * 0.85, y: old.slip.y * 0.85 } : { x: 0, y: 0 });
    const x = m.x + (m.toX - m.x) * k - slip.x;
    const y = m.y + (m.toY - m.y) * k - slip.y;
    // A jump of more than a tile is not a walk (an otter carried to bed).
    const near = old && Math.abs(old.x - x) <= 1 && Math.abs(old.y - y) <= 1;
    tracks.set(m.id, { px: near ? old.x : x, py: near ? old.y : y, x, y, slip });
  }
  for (const id of tracks.keys()) if (!alive.has(id)) tracks.delete(id);
}

/** Reads a record file. Null when it is not a record this version can play. */
export function parseRecord(text: string): RecordFile | null {
  try {
    const record = readLog(JSON.parse(text));
    // Its orders lead to the same run only with the very numbers it was played with.
    return record && startOf(record.configHash) !== undefined && opens(record) ? record : null;
  } catch {
    return null;
  }
}

/** `old` = whole, but made by another version; `fault` = whole and of this version, but our own code fails on it. */
export type SlotState = 'damaged' | 'old' | 'fault' | 'good';

/** What a save slot holds. `file` and `sky` only when it is good; `number` also when the save is whole and we fail. */
export interface ReadSlot {
  state: SlotState;
  file: SlotFile | null;
  sky: Sky | null;
  number: number;
}

export function readSlot(text: string): ReadSlot {
  const not = (state: SlotState, number = -1): ReadSlot => ({ state, file: null, sky: null, number });
  let slot: SlotFile;
  try {
    const data = JSON.parse(text) as Partial<SlotFile> | null;
    if (data?.format !== 'night-machine-slot' || typeof data.world !== 'string') return not('damaged');
    if (!opens(data.log)) return not('old');
    const log = readLog(data.log);
    if (!log) return not('damaged');
    const { endHash: _, ...rest } = log;
    slot = { format: data.format, number: typeof data.number === 'number' ? data.number : 0, world: data.world, log: rest, diary: readDiary(data.diary) };
    const { meta, clock, state } = loadWorld(slot.world, log.version);
    if (meta.seed !== log.seed || meta.configHash !== lastConfig(log) || clock.tick !== log.endTick || !state.battle || !state.map) return not('damaged');
  } catch {
    return not('damaged');
  }
  // It is whole, and its parts belong together: whatever fails from here on is our own doing, and the save is kept.
  try {
    const session = new Session(slot);
    session.board();
    return { state: 'good', file: slot, sky: session.sky, number: slot.number };
  } catch (e) {
    faults.note('opening', e, { seed: slot.log.seed, tick: slot.log.endTick });
    return not('fault', slot.number);
  }
}

/** The save in a slot. Null when there is none, or none this version can go on with. */
export function parseSlot(text: string | null): SlotFile | null {
  return text === null ? null : readSlot(text).file;
}

/** Can a run with this log be gone on with here: was it written under these rules, and under these numbers or others that are known? */
export function opens(input: unknown): boolean {
  const data = input as Partial<RecordFile> | null;
  if (typeof data?.configHash !== 'string') return false;
  const config = lastConfig({ configHash: data.configHash });
  const start = startOf(config) ?? EARLIER.get(config);
  return start !== undefined && data.version === SIMS[start].config.version;
}

function readLog(input: unknown): RecordFile | null {
  const data = input as Partial<RecordFile> | null;
  if (!data || data.format !== 'night-machine-log' || typeof data.configHash !== 'string') return null;
  if (!Number.isInteger(data.seed) || !Number.isInteger(data.endTick) || !Array.isArray(data.entries)) return null;
  let last = -1;
  for (const e of data.entries) {
    if (!Number.isInteger(e?.tick) || e.tick <= last || !Array.isArray(e.commands)) return null;
    if (!e.commands.every((c) => typeof c === 'object' && c !== null)) return null;
    last = e.tick;
  }
  return { ...(data as RecordFile), endHash: typeof data.endHash === 'string' ? data.endHash : '' };
}
