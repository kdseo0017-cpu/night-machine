/**
 * State of build 1 (dig, hold out, run): one module with its otters, goods and devices, the ground passing under
 * it, the raids and the dark era.
 *
 * Rules come from docs/DECISIONS.md (monster behaviour, crowd push, first strike, breach entry, sight, lever,
 * turret power, repair and refunds); readings of Claude's are listed in docs/OPEN_QUESTIONS.md ("First playable", "Build 1").
 * Everything here is plain JSON data. Lists keep their order; nothing iterates over an object whose key order
 * could differ after a save (objects keyed by tile index always iterate in ascending order).
 */
import type { Activity, Column, Diet, Goods, JobId, MakeWay, Mark, Shift, Skill } from '../../config';
import type { TileIndex } from '../map/types';
import type { Coat } from './crew';

export type { Goods };

/** Where goods can lie or go: a deck tile (floor or rack), a deck object (a device, the heart), the site of a job, or the store of a turret. */
export interface Place {
  at: 'tile' | 'object' | 'job' | 'mount';
  /** Tile, object id, job id, or the turret's top-left tile. */
  id: number;
}

/** The one thing the player has told an otter to do first: a plan, a machine to work at, a marked tile to dig, or a turret to load. */
export interface Errand {
  at: 'job' | 'object' | 'dig' | 'mount';
  /** Job id, object id, tile, or the turret's top-left tile. */
  id: number;
}

export interface Load {
  item: string;
  amount: number;
}

/** What an otter has in its paws. */
export interface Carried extends Load {
  /** Freshness of food, 1 = just made; 1 for everything that never spoils. */
  fresh: number;
}

/** One piece of food on its way into somebody: the otter's own mouth, or that of one who is down. It is the reservation of the piece too. */
export interface Meal {
  eater: number;
  item: string;
  /** Tile it lies on, or -1 once it is in the paws. */
  from: TileIndex;
  /** Ticks of eating left, 0 = not begun. */
  left: number;
  /** Freshness of the piece in the paws. */
  fresh: number;
}

/** Help for another otter: its bleeding is stopped, or, when it is down, a bed or food (the food itself is `Otter.meal`). */
export interface Care {
  kind: 'stop' | 'carry' | 'feed';
  patient: number;
  /** The patient is in its arms. */
  holding: boolean;
  /** Told by the player: past locked doors and monsters. */
  ordered: boolean;
  /** stop: ticks of work left, 0 = not begun. */
  left: number;
}

export interface Memory {
  id: string;
  /** Calendar tick at which it is over. */
  until: number;
  /** How many times it counts. */
  count: number;
}

/** A rack for a crop on a tile, and what grows in it. */
export interface Crop {
  def: string;
  sown: boolean;
  /** Hours it has grown. */
  grown: number;
  /** Ticks of work done on sowing or harvesting it. */
  work: number;
  // Skills and food
  /** The most hours it had grown since it was sown. */
  peak: number;
  /** Are its lamps switched on? One without lamps is always on. */
  on: boolean;
  /** The player wants it harvested as it is, ripe or not, wanted or not. */
  now?: true;
}

/** How a product is ordered for the base, beside what plans wait for. Each way keeps its number while another one is set. */
export interface Target {
  way: MakeWay;
  /** The target of a stock. */
  amount: number;
  /** Pieces still to make of an order for so many: one less with each that is finished and that no plan waits for. */
  count: number;
  /** Its place in the line of orders: the one given first has the lowest. 0 = as the run began. */
  turn: number;
  /** The target of the stock was reached, and it has not yet fallen below the share at which work starts again. */
  resting: boolean;
  /** Laid aside by the player: nothing is made for the stock, and the number is kept. Not there = it runs. */
  paused?: true;
}

/** A module joined to the first one. */
export interface Joined {
  x: number;
  y: number;
  /** Walls and doors have closed it all around once: from then on it is part of the inside. */
  closed: boolean;
}

/**
 * One trip of an otter. It is the reservation too: the goods stay promised at `from` until they are picked up, and
 * the room stays promised at `to` until they are put down. Picked up = the otter carries them (`Otter.carry`).
 */
export interface Haul extends Load {
  /** Where the rest of it still has to be picked up, in this order; empty once the otter has everything. */
  picks: Pick[];
  to: Place;
  /** The plan out of whose way it is carried (./clearing.ts). */
  clears?: number;
  /** To a turret: ticks it still stands there until what it has brought is in. Left out until it is there. */
  loading?: number;
}

export interface Pick {
  from: Place;
  amount: number;
}

/** A piece of furniture, a device, a rack, a firing step or the heart. Its record is `config.battle.objects[def]`. */
export interface DeckObject {
  id: number;
  def: string;
  /** Top-left tile of its footprint. */
  tile: TileIndex;
  /** Turned clockwise by 90 degrees (width and height swapped). */
  turned: boolean;
  /** And by another 180: a machine with a front has four directions (`frontOf`). Always false for everything else. */
  flipped: boolean;
  /** Racks: the items it takes. */
  accepts: string[];
  /** Devices: what it makes now ('' for everything else). */
  makes: string;
  /** Devices: thousandths of a tick at full power worked on the next piece. */
  progress: number;
  /** Devices, tanks and the heart: goods inside, both what waits to be used and what was made. */
  holds: Goods;
  /** Devices: freshness of the food inside, by item. */
  fresh: Record<string, number>;
  /** Devices: switched on by the player. */
  on: boolean;
  /** Freezer racks: 1 = fully cold, 0 = warm. */
  cold: number;
}

/**
 * - walk: on its way (outside: to the nearest place at a wall; inside: to the nearest otter)
 * - stepUp: a pusher taking over the strike place of a dead striker
 * - strike: standing on a strike place, hitting the wall in front of it
 * - push: standing in the crowd behind a striker
 * - toCrowd: on its way to a place in a crowd: inside from where it met the wall or door, anywhere to a place nearer the wall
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
  /** Degrees above the ground's temperature. */
  heat: number;
  role: MonsterRole;
  /** Thousandths of a cost unit walked per tick. */
  pace: number;
  /** It does nothing before this tick (late start, or a change of mind takes effect next tick). */
  wake: number;
  /** Id of its strike place (`StrikePlace.id`), or '' when it has none. */
  place: string;
  /** The place it has drawn and is on its way to, '' = it has not drawn yet, '-' = done with it (gate.ts). */
  aim: string;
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
  /** Tick on which it last walked, struck, pushed, or stood by because every place was taken. */
  did: number;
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

/** What an otter does with nothing to do: a pastime, or a post on the road (`DayConfig.idle`). */
export interface Idle {
  act: string;
  spot: TileIndex;
  /** The tile it looks at from there, or -1. */
  face: TileIndex;
  /** Whom it does it with, or -1. */
  mate: number;
  /** Tick at which it goes somewhere else; -1 = not there yet, or no end. */
  until: number;
}

export interface Otter extends Stride {
  id: number;
  /** String key. */
  name: string;
  /** Health, from `wounds.least` to `otter.hp`. */
  hp: number;
  /** Health it loses a second, 0 = it does not bleed. */
  bleeding: number;
  /** Its major injury (`wounds.injuries`), '' = none. */
  injury: string;
  /** Ticks left of stopping its own bleeding, 0 = it is not at it. */
  stopping: number;
  /** Lying helpless. Otters never die (director 2026-12-22). */
  down: boolean;
  outfit: 'work' | 'gear';
  /** Ticks left of the change of clothes in progress, 0 = none. */
  swapping: number;
  /** Medicine of whoever stopped its bleeding last, 0 again with the next wound. */
  nursed: number;
  /** Tile the player sent it to, or -1. */
  order: TileIndex;
  /** Tile it chose by itself (firing step, shelter, rack spot), or -1. */
  post: TileIndex;
  /** The job it works on, or -1. */
  job: number;
  /** Id of the device whose place it holds, or -1. With a `haul` it is fetching what that device needs. */
  device: number;
  /** The rock, the vein or the bare ground outside it digs at, or is on its way to: its map tile, and thousandths of a tick worked on the next piece. */
  dig: { tile: TileIndex; progress: number } | null;
  /** Crop tile it works on, or -1. */
  plot: TileIndex;
  /** Tick at which it sat down at its device; -1 = not yet. */
  since: number;
  /** Ticks of work it may still do at one thing before it chooses again. */
  stint: number;
  haul: Haul | null;
  carry: Carried | null;
  meal: Meal | null;
  care: Care | null;
  idle: Idle | null;
  /** It lies in bed, or on the floor when `bed` is -1. */
  asleep: boolean;
  /** Object id of the bed it lies in or is on its way to, or -1. */
  bed: number;
  /** It lay down because it could not go on: no warning and no free hour gets it up. */
  forced: boolean;
  /** Its sleep was cut in its own bedtime: it goes back when it can. */
  sleepCut: boolean;
  /** Tick from which it looks for something to do again. */
  lookAt: number;
  /** Gauges, 0 to 100. */
  hunger: number;
  rest: number;
  mood: number;
  /** 0 to 1. */
  malnutrition: number;
  exhaustion: number;
  /** Overwork went too far: it has to sleep it off. */
  wornOut: boolean;
  memories: Memory[];
  /** Colony ticks of free time it has had since it last worked or slept by the clock. */
  leisure: number;
  errand: Errand | null;
  /** Calendar tick at which its last meal began, or -1. */
  lastMeal: number;
  shift: Shift;
  diet: Diet;
  activity: Activity;
  marks: Record<Column, Mark>;
  /** Notices that have been given and are not ready again yet. */
  told: string[];
  /** Told to wear combat gear whatever the lever. */
  armed: boolean;
  /** Ticks until its gun is ready. */
  reload: number;
  /** Id of the monster the player has it shoot at; -1 = it aims by itself. Only in combat gear, on its feet and called to fight. */
  sentAt: number;
  // Skills and food
  /** Level of each skill, and experience since it was reached: points times the ticks of a game hour. */
  skills: Record<Skill, { level: number; xp: number }>;
  /** Its talent in each skill it has one for. The fixed otters have none, nor trade and age. */
  talents?: Partial<Record<Skill, string>>;
  /** What it has learnt to be (`job` is what it does now). */
  trade?: JobId;
  age?: number;
  /** What it looks like; absent = as the otter of its place has always looked. */
  coat?: Coat;
  /** Shots of its gun that missed since the last hit. */
  misses: number;
}

/** 'upgrade' = the generator gets its next tier; its tile and record are the generator's. */
export type JobKind = 'build' | 'repair' | 'demolish' | 'move' | 'upgrade';

/** Ordered work: done only with the lever up, by an otter in work clothes standing next to it. */
export interface Job {
  id: number;
  kind: JobKind;
  /** What it works on. 'object' = a deck object (or the tile where one goes); 'crop' = a rack for a crop, 'deck' = a new module. */
  layer: 'base' | 'mount' | 'object' | 'crop' | 'deck';
  tile: TileIndex;
  /** The first plan of the stroke of the mouse in which it was placed, when that was another one. */
  stroke?: number;
  /** build: the record to build. */
  def: string;
  turned: boolean;
  flipped: boolean;
  /** move: the tile of the mount to bring here, or the id of the object; -1 otherwise. */
  from: number;
  /** Goods it needs, and those already brought. The work starts when all are there. */
  cost: Goods;
  got: Goods;
  /**
   * Ticks of work done and needed (a wreck's are counted at the speed of a raid; between raids `done` grows
   * faster). A partial repair works on the damage itself and leaves `needed` 0.
   */
  done: number;
  needed: number;
  otter: number;
}

/** A plan that was called off: what it takes to order it again. */
export type CalledOff = Omit<Job, 'id' | 'cost' | 'got' | 'done' | 'needed' | 'otter'>;

/** A turret that has a target. It aims, fires and reloads only while it is on. */
export interface TurretAim {
  /** Ticks with power until its next shot. */
  reload: number;
  /** Tick at which it was switched on, or -1 while it is off for want of power. */
  onSince: number;
}

/** A flame turret that has burned a moment ago. */
export interface Fire {
  /** Ticks it has burned in this go. */
  burnt: number;
  /** Tick of its last burst. */
  last: number;
}

/**
 * The store of a turret that needs ammunition (`WeaponDef.ammo`). It moves with its turret, falls with it, and comes out as
 * goods when it is taken down.
 */
export interface Magazine {
  /** Whole pieces in it, in the books like all goods; empty = none. Only of the item that the weapon takes. */
  holds: Goods;
  /** Shots left of the piece that is in use, which is off the books already; always 0 for a weapon that fires whole pieces. */
  begun: number;
}

export interface Shell {
  /** Mount id that fired it. */
  weapon: string;
  /** Tick on which it lands. */
  land: number;
  /** Where on the map it lands. The machine stands still there, so this is a place on or beside the hull. */
  x: number;
  y: number;
  /** Most of those it was fired at stood on the ground: it stays with the ground, and with every step that the machine drives it falls one tile farther behind. */
  ground: boolean;
}

/** What happened in one raid, kept for the result screen. */
export interface RaidRecord {
  /** Day of the calendar on which it came. */
  day: number;
  count: number;
  /** The same in ordinary monsters: others take the room of several. */
  size: number;
  /** The fight at a bunker (`Rescue`) and no ordinary raid: it counts for nothing that goes by the raids before. */
  rescue: boolean;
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
  /** 0-based raid number, its place in `BattleState.records`. */
  index: number;
  /** The side the monsters come from: a whole-number direction vector (x right, y down). */
  dirX: number;
  dirY: number;
  /** Holes that stood open at the alarm: monsters look at these when they arrive, not when a wall falls. */
  oldHoles: TileIndex[];
  /** Tick on which a monster last walked, struck, pushed or lost health. */
  lively: number;
  /** The fight has begun: a turret has had a target, or a monster has gone for a wall. Left out until then. */
  begun?: true;
  /** As in its record. */
  rescue: boolean;
}

/** A place on the ground, by ground and not by map tile (`groundKey`). */
export interface Ground {
  x: number;
  y: number;
}

/** An otter in an old bunker calls for help (src/config/rescue.ts). */
export interface Rescue {
  /** Calendar tick from which the next call may come; -1 = none is to come. */
  next: number;
  /** The bunker it calls from, by its top-left tile. */
  signal: (Ground & {
    /** It calls; the fight is on; the fight is over, and the otter comes out as soon as the machine stands. */
    phase: 'calls' | 'fight' | 'open';
    /** Calendar tick at which the call goes out. */
    until: number;
    /** Calendar tick from which the monsters turn to the machine: not right after an ordinary raid. */
    calm: number;
    /** The monsters around it, as long as it calls. Once they turn to the machine they are a raid (`BattleState.raid`). */
    guards: (Ground & { def: string })[];
  }) | null;
  /** Bunkers that stand open and empty, by their top-left tiles, until the machine drives over them. */
  empty: Ground[];
  /** The otter that has come out and is not inside yet, or -1. */
  comes: number;
  /** Who has come aboard, and at which calendar tick. */
  joined: { otter: number; tick: number } | null;
}

/** The machine's drive. It stands on fixed map tiles; the ground passes under it, the other way than it drives. */
export interface Travel {
  phase: 'anchored' | 'folding' | 'moving' | 'lowering';
  /** Ticks left of folding or lowering, 0 otherwise. */
  left: number;
  /** Whole tiles between where the run began and where the machine is now, east and south. */
  x: number;
  y: number;
  /** Thousandths of a tile driven in all. */
  gone: number;
  /** The step from tile to tile under way: its direction, which stays the machine's while it stands, and the thousandths of a tile done of it (0 = it is on whole tiles). */
  step: { dx: number; dy: number; done: number };
  /** Where it is going, or null: `made` steps done of the straight way `dx, dy` that began at `x, y`. `on` = it goes on beyond the end. */
  way: { x: number; y: number; dx: number; dy: number; made: number; on: boolean } | null;
  /** The player has pressed depart, and somebody is still outside: the anchors fold once the last one is aboard. */
  leaving: boolean;
  /** It waits with a way still to go, the fuel for it is aboard again, and the player has been told: in a raid the machine goes on only at their order. Left out otherwise. */
  fueled?: true;
  /** The way it last had: "depart" without a goal goes on along it. */
  course: { dx: number; dy: number };
}

/**
 * For a generator that takes both fuels [director 2026-12-26]: refined fuel is brought and burnt first, and raw fuel when
 * there is none; or only raw fuel is brought, and refined fuel that is in it already burns last.
 */
export type FuelChoice = 'refinedFirst' | 'rawOnly';

/** What can be broken on a tile: a fallen wall or door, a fallen turret, a dented wall or door. */
export type Repair = 'base' | 'mount' | 'dents';

export interface BattleState {
  /** The first module on the map, and the side of every module. */
  deck: { x: number; y: number; size: number };
  /** The modules joined to it. */
  joined: Joined[];
  /** Tier of the generator, 1 = as it was at the start. */
  tier: number;
  /**
   * What was done to the ground, by ground and not by map tile (./terrain.ts, `groundKey`): pieces left in rocks and
   * veins that somebody has dug at (0 = dug out or crushed, flat ground now), those the player has marked for digging (bare ground, too), and the goods that lie on the ground while the machine drives.
   * `pumped` = pieces taken out of the field of shale in a square of ground (`fieldKey`); absent = none.
   */
  land: { left: Record<string, number>; pumped: Record<string, number>; marked: Record<string, true>; heaps: Record<string, { goods: Goods; fresh: Record<string, number> }> };
  objects: DeckObject[];
  /** +1 whenever an object changes; derived data remembers the value it matches. */
  objectsRev: number;
  /** Damage taken by intact walls and doors, by tile; absent = none. */
  damage: Record<string, number>;
  /** Goods on the floor and in racks, by tile. */
  stock: Record<string, Goods>;
  /** Freshness of the food among them, by tile and item: 1 = just made. */
  fresh: Record<string, Record<string, number>>;
  /** Racks for crops, by tile. */
  crops: Record<string, Crop>;
  /** Pieces of each raw crop that the player wants aboard, -2 = without end; a crop that is not in here goes by the number of otters. */
  cropLimits: Record<string, number>;
  /** How each product is ordered. */
  targets: Record<string, Target>;
  /** Last trip from rack to rack: of any kind, and by item. */
  shifted: { any: number; items: Record<string, number> };
  /** The word about food was given: for less than a day, and for not lasting to the light. */
  foodTold: { crisis: boolean; short: '' | 'soon' | 'dark' };
  /** Books: every piece that ever came to be, and every piece used up. What exists is the difference. */
  made: Goods;
  used: Goods;
  /** Pieces dug by the rig and by hand, for the result screen. */
  dug: Goods;
  /** What has been found out: hours of work by project, in thousandths of a tick at speed 1. */
  research: {
    /** Projects in line. The first is worked at; empty = nobody has anything to look into. */
    line: string[];
    /** Work done on those begun and not finished, in line or put aside. */
    progress: Record<string, number>;
    /** Finished, in the order in which that happened. */
    done: string[];
  };
  /** Generator and engine burn from the generator's store, one piece after the other. */
  fuel: {
    /** What is left of the piece on the fire: raw pieces times the ticks of a game hour. Each tick takes from it as much as burns in an hour. */
    fire: number;
    /** The generator runs. It stops by itself when nothing is left to burn, and starts only by `generator.start`. */
    running: boolean;
    /** What the player wants burnt, once the tier takes both fuels. */
    choice: FuelChoice;
    /** Below the refill mark; stays on until the store is full. */
    filling: boolean;
    /** The player asked for a full store now. */
    ordered: boolean;
  };
  travel: Travel;
  /** Calendar ticks (midnight before day 1 = 0) at which the run began; the colony clock adds to it. */
  startTick: number;
  era: {
    /** Ticks left of this stretch of standing in the dark, or -1 while the machine moves or it is light. */
    grace: number;
    /** Ticks left for all standing in this dark era; driving gives none back. 0 in the light. */
    credit: number;
    /** The dark has begun and has not ended. */
    dark: boolean;
    /** The player was told that the fuel will not last, and there has not been clearly enough since. */
    short: boolean;
    /** Who keeps the watch this night, and who goes to bed early in the evening for it; -1 = nobody. */
    keeper: number;
    early: number;
    /** Dark eras lived through. */
    survived: number;
  };
  signal: number;
  /** The signal at each dawn so far. */
  signalLog: number[];
  /** The hidden adjustment of raids. Never shown. */
  adjust: number;
  /** Calendar tick of the next alarm. */
  nextRaid: number;
  /** The sides raids are still to come from in this round of four (raid.ts, sideOf), the next one first; empty = the next raid draws a new order. Never shown. */
  sides: number[];
  rescue: Rescue;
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
  /** Wrecks are raised again without an order. */
  rebuild: boolean;
  /** Repairs the player called off, until that part is whole again: they wait for a word. */
  spared: { tile: TileIndex; part: Repair }[];
  /** The last orders placed, for undo: ids of their jobs. */
  batch: number[];
  /** The plans the last orders called off, for undo. Left out when they called off none. */
  off?: CalledOff[];
  shells: Shell[];
  /** The stores of the turrets, by the top-left tile: one for each that stands and needs ammunition, none for a wreck. */
  magazines: Record<string, Magazine>;
  /** The turrets that have a target, by tile. Empty between raids, and while the anchor folds or is lowered. */
  aiming: Record<string, TurretAim>;
  /** Ticks each turret still has to reload, by tile, while the anchor folds or is lowered in a raid: they fire at once when it is over. Left out otherwise. */
  loading?: Record<string, number>;
  /** The flame turrets that have burned within their rest time, by tile. Left out when there is none. */
  fires?: Record<string, Fire>;
  /** Turrets that the player has sent to a monster, by tile: its id. Only in a raid. Left out when there is none. */
  byHand?: Record<string, number>;
  /** Flame turrets that the player has pointed at a place on the ground, by tile: the tile it is. None of them is in `byHand` too. The place is one beside the hull, not one on the ground that passes: it is a direction. Only in a raid. Left out when there is none. */
  byPlace?: Record<string, TileIndex>;
  /** Ticks until an open door closes, by tile. */
  doors: Record<string, number>;
  /** Next id for monsters, objects and jobs. */
  nextId: number;
}
