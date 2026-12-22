/**
 * State of the first playable: one battle of five raids on a finished one-module base.
 *
 * Rules come from docs/DECISIONS.md (monster behaviour, crowd push, first strike, breach entry, sight, lever,
 * turret power, repair and refunds); readings of Claude's are listed in docs/OPEN_QUESTIONS.md ("First playable").
 * Everything here is plain JSON data. Lists keep their order; nothing iterates over an object whose key order
 * could differ after a save (objects keyed by tile index always iterate in ascending order).
 */
import type { TileIndex } from '../map/types';

/** A piece of furniture, a firing step, the rack or the heart. Its record is `config.battle.objects[def]`. */
export interface DeckObject {
  id: number;
  def: string;
  /** Top-left tile of its footprint. */
  tile: TileIndex;
  /** Turned by 90 degrees (width and height swapped). */
  turned: boolean;
}

/**
 * - walk: on its way (outside: to the nearest place at a wall; inside: to the nearest otter)
 * - stepUp: a pusher taking over the strike place of a dead striker
 * - strike: standing on a strike place, hitting the wall in front of it
 * - push: standing in the crowd behind a striker
 * - toCrowd: inside only, on its way to a place in the crowd before a wall or door that is in the way
 * - otter: standing next to an otter, hitting it
 */
export type MonsterRole = 'walk' | 'stepUp' | 'strike' | 'push' | 'toCrowd' | 'otter';

/** One walking step in progress. `cost` 0 = standing; the mover is on (x, y) until the step completes. */
export interface Stride {
  x: number;
  y: number;
  toX: number;
  toY: number;
  /** 10 straight, 14 diagonal, 0 = no step in progress. */
  cost: number;
  /** Progress in thousandths of a cost unit. */
  progress: number;
}

export interface Monster extends Stride {
  id: number;
  def: string;
  hp: number;
  role: MonsterRole;
  /** Thousandths of a cost unit walked per tick. */
  pace: number;
  /** It does nothing before this tick (late start, or a change of mind takes effect next tick). */
  wake: number;
  /** Id of its strike place (`StrikePlace.id`), or '' when it has none. */
  place: string;
  /** Its position in the crowd behind the striker, or -1. */
  slot: number;
  /** toCrowd: the tile it is heading for, or -1. */
  crowdTile: TileIndex;
  /** otter: tick of its next strike. */
  due: number;
  /** Went in through a hole: it goes for the otters. */
  inside: boolean;
  /** otter: the otter it strikes, or -1. */
  target: number;
  /** No way to go right now. */
  waiting: boolean;
  /** Has not yet rolled for the holes that were already open when its raid started. */
  rollOnArrival: boolean;
}

/** A tile from which a wall or door is being struck, with its crowd. Exists only while a striker holds it. */
export interface StrikePlace {
  /** `${tile}:${wall}` */
  id: string;
  tile: TileIndex;
  wall: TileIndex;
  /** The striker, or the pusher stepping up. */
  striker: number;
  pushers: number[];
  /** Tick of the place's next strike: it keeps running while a pusher steps up. */
  due: number;
}

export interface Otter extends Stride {
  id: number;
  /** String key. */
  name: string;
  hp: number;
  /** Incapacitated until the raid ends. Otters never die (director 2026-12-22). */
  down: boolean;
  outfit: 'work' | 'gear';
  /** Ticks left of the change of clothes in progress, 0 = none. */
  swapping: number;
  /** Ticks left in bed. */
  resting: number;
  /** Tile the player sent it to, or -1. */
  order: TileIndex;
  /** Tile it chose by itself (firing step, shelter, rack spot), or -1. */
  post: TileIndex;
  /** The job it works on, or -1. */
  job: number;
  /** Ticks until its gun is ready. */
  reload: number;
}

export type JobKind = 'build' | 'repair' | 'demolish' | 'move';

/** Work for the otters: done only with the lever up, by an otter in work clothes standing next to it. */
export interface Job {
  id: number;
  kind: JobKind;
  /** What it works on. 'object' = a deck object (or the tile where one goes). */
  layer: 'base' | 'mount' | 'object';
  tile: TileIndex;
  /** build: the record to build. */
  def: string;
  turned: boolean;
  /** move: the tile of the mount to bring here, or the id of the object; -1 otherwise. */
  from: number;
  /** Materials paid, given back in full when the job is cancelled. */
  paid: number;
  /**
   * Ticks of work done and needed (a wreck's are counted at the speed of a raid; between raids `done` grows
   * faster). A partial repair works on the damage itself and leaves `needed` 0.
   */
  done: number;
  needed: number;
  otter: number;
}

/** A turret that has a target. It aims, fires and reloads only while it is on. */
export interface TurretAim {
  /** Ticks with power until its next shot. */
  reload: number;
  /** Tick at which it was switched on, or -1 while it is off for want of power. */
  onSince: number;
}

export interface Shell {
  /** Mount id that fired it. */
  weapon: string;
  /** Tick on which it lands. */
  land: number;
  x: number;
  y: number;
}

/** What happened in one raid, kept for the result screen. */
export interface RaidRecord {
  count: number;
  /** Kills by weapon id. */
  kills: Record<string, number>;
  wallsWrecked: number;
  turretsWrecked: number;
  /** Ids of the otters that went down, in order. */
  downed: number[];
  alarmTick: number;
  /** -1 until it happens. */
  leverTick: number;
  contactTick: number;
  clearTick: number;
}

export interface RaidState {
  /** 0-based raid number. */
  index: number;
  /** The side the monsters come from: a whole-number direction vector (x right, y down). */
  dirX: number;
  dirY: number;
  /** Holes that stood open at the alarm: monsters look at these when they arrive, not when a wall falls. */
  oldHoles: TileIndex[];
}

export interface BattleState {
  /** The module on the map. */
  deck: { x: number; y: number; size: number };
  /** Terrain records by tile (`config.battle.terrain`). Never changes during a battle. */
  terrain: Record<string, string>;
  objects: DeckObject[];
  /** +1 whenever an object changes; derived data remembers the value it matches. */
  objectsRev: number;
  /** Damage taken by intact walls and doors, by tile; absent = none. */
  damage: Record<string, number>;
  materials: number;
  powerLevel: number;
  leverDown: boolean;
  /** Set from the alarm until the last monster is dead. */
  raid: RaidState | null;
  /** One per raid so far, the running one included. */
  records: RaidRecord[];
  monsters: Monster[];
  places: StrikePlace[];
  otters: Otter[];
  /** What otters in combat gear do without an order of their own. */
  stance: 'post' | 'inside';
  jobs: Job[];
  shells: Shell[];
  /** The turrets that have a target, by tile. Empty with the lever up and between raids. */
  aiming: Record<string, TurretAim>;
  /** Ticks until an open door closes, by tile. */
  doors: Record<string, number>;
  /** Next id for monsters, objects and jobs. */
  nextId: number;
}
