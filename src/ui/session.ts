/**
 * One battle on screen: turns real time into simulation ticks, sends the player's commands and records them, or
 * plays a record back. The only place in the UI that steps the world; nothing in the UI writes to it.
 */
import { battleConfig } from '../config';
import { Recorder, hashWorld, type CommandLog } from '../core';
import type { Sim, World } from '../core/types';
import { createGameSim } from '../sim';
import { readBattle, type Board } from '../sim/battle/battle';
import type { Stride } from '../sim/battle/types';
import type { GameCommand, GameEvent } from '../sim/types';

/** A record file: the command log, and the hash of the world it ends in, to prove that a replay matches. */
export interface RecordFile extends CommandLog {
  endHash: string;
}

export interface Spot {
  x: number;
  y: number;
}

interface Track extends Spot {
  px: number;
  py: number;
}

/** Longest stretch of real time one frame may catch up on. */
const MAX_FRAME = 0.1;

export class Session {
  readonly sim: Sim = createGameSim(battleConfig);
  readonly world: World;
  /** The record being watched, or null while the player plays. */
  readonly playback: RecordFile | null;
  speed = 1;
  paused = false;

  private readonly recorder: Recorder;
  private queue: GameCommand[] = [];
  private entry = 0;
  /** Ticks owed, as a fraction: also how far the picture is between the last two ticks. */
  private owed = 0;
  private readonly monsters = new Map<number, Track>();
  private readonly otters = new Map<number, Track>();

  constructor(start: number | RecordFile) {
    this.playback = typeof start === 'number' ? null : start;
    this.world = this.sim.createWorld(typeof start === 'number' ? start : start.seed);
    this.recorder = new Recorder(this.sim, this.world);
    this.track();
  }

  get seed(): number {
    return this.world.meta.seed;
  }

  /** The end of the battle, or of the record. */
  get ended(): boolean {
    return this.world.over !== null || (this.playback !== null && this.world.clock.tick >= this.playback.endTick);
  }

  board(): Board {
    const board = readBattle(this.sim, this.world);
    if (!board) throw new Error('no battle');
    return board;
  }

  /** The player's order. While paused it takes effect at once: the world moves on by a single tick. */
  send(command: GameCommand): void {
    if (this.playback || this.ended) return;
    this.queue.push(command);
  }

  /** Advances by `seconds` of real time and returns what happened. */
  frame(seconds: number): GameEvent[] {
    const events: GameEvent[] = [];
    if (!this.paused) this.owed += Math.min(seconds, MAX_FRAME) * this.speed * this.sim.config.tickRate;
    else if (this.queue.length > 0) this.owed = Math.max(this.owed, 1);
    while (this.owed >= 1 && !this.ended) {
      this.owed -= 1;
      events.push(...this.tick());
    }
    if (this.ended) this.owed = Math.min(this.owed, 1);
    return events;
  }

  private tick(): GameEvent[] {
    let commands = this.queue;
    this.queue = [];
    if (this.playback) {
      const entry = this.playback.entries[this.entry];
      commands = entry && entry.tick === this.world.clock.tick ? entry.commands : [];
      if (commands.length > 0) this.entry++;
    }
    const events = this.recorder.step(commands);
    this.track();
    return events;
  }

  /** Watching a record: skips to just before the next alarm. */
  skipToNextRaid(): void {
    if (!this.playback) return;
    const lead = 2 * this.sim.config.tickRate;
    const now = this.world.clock.tick;
    const next = this.playback.entries.find((e) => e.tick > now + lead + 1 && e.commands.some((c) => c.type === 'raid.call'));
    const until = next ? next.tick - lead : this.playback.endTick;
    while (this.world.clock.tick < until && !this.ended) this.tick();
  }

  record(): RecordFile {
    return this.playback ?? { ...structuredClone(this.recorder.log), endHash: hashWorld(this.world) };
  }

  /** Where a monster or an otter is drawn: between its places of the last two ticks. */
  spot(kind: 'monster' | 'otter', id: number): Spot | undefined {
    const track = (kind === 'monster' ? this.monsters : this.otters).get(id);
    if (!track) return undefined;
    const k = Math.min(1, this.owed);
    return { x: track.px + (track.x - track.px) * k, y: track.py + (track.y - track.py) * k };
  }

  private track(): void {
    const b = this.world.state.battle;
    if (!b) return;
    follow(this.monsters, b.monsters);
    follow(this.otters, b.otters);
  }
}

function follow(tracks: Map<number, Track>, movers: readonly (Stride & { id: number })[]): void {
  const alive = new Set<number>();
  for (const m of movers) {
    alive.add(m.id);
    const k = m.cost > 0 ? m.progress / (m.cost * 1000) : 0;
    const x = m.x + (m.toX - m.x) * k;
    const y = m.y + (m.toY - m.y) * k;
    const old = tracks.get(m.id);
    // A jump of more than a tile is not a walk (an otter carried to bed).
    const near = old && Math.abs(old.x - x) <= 1 && Math.abs(old.y - y) <= 1;
    tracks.set(m.id, { px: near ? old.x : x, py: near ? old.y : y, x, y });
  }
  for (const id of tracks.keys()) if (!alive.has(id)) tracks.delete(id);
}

/** Reads a record file. Null when it is not a record this version can play. */
export function parseRecord(text: string, sim: Sim): RecordFile | null {
  try {
    const data = JSON.parse(text) as Partial<RecordFile> | null;
    if (!data || data.format !== 'night-machine-log' || data.version !== sim.config.version || data.configHash !== sim.configHash) return null;
    if (!Number.isInteger(data.seed) || !Number.isInteger(data.endTick) || !Array.isArray(data.entries)) return null;
    let last = -1;
    for (const e of data.entries) {
      if (!Number.isInteger(e?.tick) || e.tick <= last || !Array.isArray(e.commands)) return null;
      if (!e.commands.every((c) => typeof c === 'object' && c !== null)) return null;
      last = e.tick;
    }
    return { ...(data as RecordFile), endHash: typeof data.endHash === 'string' ? data.endHash : '' };
  } catch {
    return null;
  }
}
