/**
 * Numbers and content records of build 1, "dig, hold out, run" (director 2026-12-22).
 *
 * Provenance tags:
 * - [director] a value the director decided (docs/DECISIONS.md);
 * - [approved, for testing] a starting value the director approved, to be tuned by play;
 * - [test] a starting value set for testing, tuned against the bots of tools/selfplay.ts;
 * - [Claude, for testing] a value or a small rule nobody had set yet (docs/OPEN_QUESTIONS.md, "Build 1").
 * Everything not tagged [director] may be tuned freely; rules may not.
 */

import { dayNumbers, type Column, type DayConfig } from './day';
import { growthNumbers, type GrowthConfig } from './growth';
import { rescueNumbers, type RescueConfig } from './rescue';
import { projects, type ProjectDef } from './research';
import { walls, wallStructures, type WallsConfig } from './walls';
import { skillNumbers, type SkillsConfig } from './skills';
import { woundNumbers, type WoundsConfig } from './wounds';

/** Amounts of goods by item id. Only what is there: no zero entries in the state. */
export type Goods = Record<string, number>;

/** A kind of goods. */
export interface ItemDef {
  /** Room one piece takes. */
  volume: number;
  /**
   * How far a piece drives the machine, counted in pieces of shale; 0 = it does not burn. What burns is kept in fuel
   * tanks and never in racks [director 2026-12-24].
   */
  fuel: number;
  /**
   * A finished part that bears the id of the building it becomes: a plan takes one, it needs the same research, and it
   * comes back whole when the building is taken down. A wreck is worth only what the part was made of.
   */
  piece: boolean;
}

/** What one piece of a product takes, and how many seconds of work it is. */
export interface RecipeDef {
  takes: Goods;
  /** What it takes instead when there is not enough of `takes` aboard, and there is of this: raw fuel first, else refined fuel worth the same heat. */
  or?: Goods;
  /** Pieces that come out at a time; absent = one. */
  gives?: number;
  seconds: number;
  /** The research project that opens it; absent = none of its own (a `piece` has that of its building). */
  needs?: string;
  /** It is only begun in a room of this use; anywhere if left out. */
  room?: string;
}

/** A device that makes goods, or at which otters do research. */
export interface DeviceDef {
  /** When it can run: only anchored, or while the machine drives as well. */
  runs: 'anchored' | 'always';
  /** It works only while an otter stands at it. */
  crewed: boolean;
  /** The otter at it works hard; otherwise lightly. */
  heavy: boolean;
  /** Power drawn while it works, in kW. */
  draw: number;
  /** What it can make. The first is the start setting. */
  makes: string[];
  /** With more than one product: it takes one that is wanted by itself, what plans wait for first, in the order of `makes`. Otherwise the player chooses. */
  picks: boolean;
  /**
   * What it makes is a dish: the otter at it sets out to make one that is wanted, the first of `makes` before the next,
   * lays it down at its feet and chooses again. Everything else goes into the tray, one piece after the other.
   */
  dishes: boolean;
  /** Work at it goes into the project the player has chosen; it makes no goods. */
  researches: boolean;
  /** Pieces made in a game hour at full power and speed 1. */
  perHour: number;
  /** How many times as fast as `perHour` a product comes; 1 for those not named here. */
  pace: Record<string, number>;
  /** Products made differently from `perHour` and `takes`: what one piece takes and how many seconds of work. */
  recipes: Record<string, RecipeDef> | null;
  /** The table's column whose otters work at it; '' = it runs by itself. */
  column: Column | '';
  /** A piece past half is finished before the place is given up to somebody else. */
  keepsHalf: boolean;
  /** What it uses up: `per` pieces of `item` for each piece made; it holds up to `room` pieces, or as many as a piece takes that it makes, that a plan waits for or that is ordered, when that is more. Null = nothing. */
  takes: { item: string; per: number; room: number } | null;
  /** Further kinds that its recipes take, and how many pieces of each it holds, or as many as a piece takes that it makes, that a plan waits for or that is ordered, when that is more. */
  parts: Goods;
  /** Room for what it has made; it stops when the next piece does not fit. */
  outVolume: number;
  /** How many times as fast it works while the machine stands on a field of shale; 1 = the ground makes no difference. */
  fieldPace: number;
}

/** Health and price of a building of `GameConfig.buildings`. */
export interface StructureDef {
  /** Damage an intact building takes before it is wrecked. 0 for mounts: hits go to the wall under them. */
  hp: number;
  /** Goods carried to the site before the work starts. */
  cost: Goods;
  /** Seconds one otter works to build it, or to fix it from a wreck when it has no hp of its own. */
  buildSeconds: number;
  /** The research project that opens it; '' = it can be built from the start. */
  needs: string;
  /**
   * Share of each kind of goods that taking it down gives back while it is intact; `work.demolishRefund` for a kind not
   * named here. Of a wreck comes `work.rubbleRefund`, and never more than this.
   */
  back?: Record<string, number>;
}

/** A gun. Turret kinds are keyed by their building id; the otters' gun by `BattleConfig.otter.weapon`. */
export interface WeaponDef {
  /**
   * 'line' needs its own line of sight; 'arc' fires over walls at what any turret or otter sees; 'flame' burns at the
   * nearest it sees, for a time and with a rest after it, and heats everything it sees in a cone around that: it does no
   * damage of its own.
   */
  fire: 'line' | 'arc' | 'flame';
  /** Can the player send this turret to a monster of their choice? It aims by itself all the same without such an order. */
  byHand: boolean;
  /**
   * Line fire and flames only: it stands high enough to see and fire over the outer wall that its block touches, along the
   * whole straight line of that wall, doors in it too. A gun in a corner touches two. Every other wall blocks it like everyone.
   */
  overLine: boolean;
  /** From shot to shot; it need not be a whole number of ticks. A flame is counted in bursts of this length. */
  shotSeconds: number;
  /** Line fire only. */
  hitChance: number;
  damage: number;
  /** What it is worth against a shell: as much as the shell is, and a little over half of the damage gets through. */
  penetration: number;
  /** Arc fire only: the penetration of its splinters, for all that is hit but not on the tile where it lands. */
  splinters: number;
  /** Flame only: degrees a second that a monster of size 1 warms up in it. */
  heat: number;
  /** Flame only: squared cosine of the angle between the middle of the cone and its edge. */
  coneCosSquared: number;
  /** Flame only: seconds it burns in one go, and seconds without fire after which it burns again. */
  burnSeconds: number;
  restSeconds: number;
  /** Tiles within which it looks for a target. */
  range: number;
  /** Flame only: tiles as far as it heats what stands in its cone, whether it looked for it there or not. */
  heatRange: number;
  minRange: number;
  /** Arc fire: every monster within this many tiles in x and in y of the landing tile is hit. */
  blast: number;
  flightSeconds: number;
  /** Power drawn while it has a target and is on, in kW; without one it draws nothing. 0 for hand guns. */
  draw: number;
  /**
   * What it fires, out of a store of its own (`BattleState.magazines`): the item, how many pieces of it the store holds,
   * and how many shots one piece gives, for a flame how many bursts. null = it needs none.
   */
  ammo: { item: string; holds: number; shots: number } | null;
}

/** How turrets are loaded. */
export interface AmmoConfig {
  /** An otter is wanted at a turret whose store is less full than this share: between raids and in one. */
  callBelow: number;
  raidCallBelow: number;
  /** This share of a store is held back for every other turret that stands empty, or that is planned and will come empty. */
  scarceShare: number;
  /** What a turret fires is made before all that plans and other orders want while its store is no fuller than this share, and none is aboard for it. */
  firstBelow: number;
  /** In a raid no more than this share of the otters on their feet are away for it at a time, but always one. */
  crewShare: number;
  /** Seconds an otter stands at the turret until what it has brought is in. */
  loadSeconds: number;
  /** Does a turret that is built or raised again come with a full store? */
  newIsFull: boolean;
}

/** Something that stands on deck tiles without being a wall: furniture, the rack, firing steps, the heart. */
export interface DeckObjectDef {
  /** Damage it takes before it is wrecked. Nothing strikes machines yet, so only the design's own number stands here; 0 = none is given. */
  hp: number;
  /** Footprint in tiles before turning. */
  w: number;
  h: number;
  /**
   * The one tile before it on which an otter stands to work [director 2026-12-25], counted from its top left tile before
   * turning and just outside its footprint. It turns with the machine and stays free. null = it has no front, any side serves.
   */
  front: { x: number; y: number } | null;
  blocksMove: boolean;
  blocksSight: boolean;
  /** The player may move it between raids. */
  movable: boolean;
  /** The player may build and demolish it. */
  buildable: boolean;
  cost: Goods;
  /** What it costs while the machine has none of its kind; absent = the same. */
  firstCost?: Goods;
  buildSeconds: number;
  /** The research project that opens it; '' = it can be built from the start. */
  needs: string;
  /** Must stand just inside an outer wall; an otter on it sees and shoots over the outer walls it touches. */
  firingStep: boolean;
  /** Otters change into and out of combat gear along its long sides. */
  gearRack: boolean;
  /** Otters sleep here, and wounded ones are brought here after a raid. */
  bed: boolean;
  /** Health an hour for whoever lies in it; 0 = it is no bed. */
  healPerHour: number;
  /** A bed for patients alone: the Medicine of whoever stopped their bleeding counts in it. */
  forPatients: boolean;
  /** Goods it holds as a storage rack; 0 = it is no rack. */
  rackVolume: number;
  /** Fuel it holds as a tank, in volume; 0 = it is no tank. */
  tankVolume: number;
  /** A rack that keeps food from spoiling while it is cold: the power it draws for that all the time; 0 = none does. */
  coolDraw: number;
  /** This many otters play at it, on the tiles beside it; 0 = it is no game. */
  players: number;
  /** What it counts as when the use of a room is worked out; '' = it does not count. */
  roomTag: string;
  /** The machine must keep at least one of them. */
  needed: boolean;
  /** The heart: it holds the machine's fuel. */
  fuelStore: boolean;
  /**
   * It hangs on the outside of the hull and takes no tile: `DeckObject.tile` is the wall it hangs on. What it makes goes
   * into the fuel tanks by itself, wherever they stand on the deck; the tray of its device is its own small store.
   */
  onHull: boolean;
  device: DeviceDef | null;
}

/** Terrain outside the machine. Movement and sight are separate properties [director 2026-12-22]. */
export interface TerrainDef {
  /** It stands up from the ground: nobody walks there, and the machine crushes it. What does not lies flush, and the machine passes over it. */
  blocksMove: boolean;
  blocksSight: boolean;
  /** What a hand drill gets out of one tile of it, and pieces an otter digs in a game hour. */
  item: string;
  amount: number;
  perHour: number;
}

/** Small groups of one kind of terrain, scattered over the ground: it is made in squares, each holds a group with a chance. */
export interface ScatterDef {
  /** Id of a `BattleConfig.terrain` record. */
  def: string;
  square: number;
  chance: number;
  minTiles: number;
  maxTiles: number;
}

/** A field of shale: a bent row of round lobes, as long and about as broad as it says, with bays in its long sides (`fieldOfSquare`). Tiles. */
export interface FieldDef {
  square: number;
  free: number;
  long: { from: number; to: number };
  half: { from: number; to: number };
  lobes: number;
  /** Half the breadth times this is the radius of a lobe. */
  round: { from: number; to: number };
  /** How far the ends may lie off the line, to one side or to both. */
  bend: number;
  bays: { from: number; to: number };
  /** Radius of a bay, and how deep it bites. */
  bay: { from: number; to: number };
  bite: { from: number; to: number };
}

/** A great lode: a bent band of joined tiles with a side arm (`lodeOfSquare`). */
export interface LodeDef {
  /** Id of a `BattleConfig.terrain` record. */
  def: string;
  square: number;
  free: number;
  minTiles: number;
  maxTiles: number;
  /** It begins at least this far from the edges of its square, so that it never leaves it. */
  margin: number;
  /** Share of the tiles that lie in the main band; the rest are the side arm. */
  main: number;
  /** Chances for each step along it: to turn the way it bends, to turn the other way, and to be a tile wider. */
  bends: number;
  strays: number;
  wider: number;
  /** So many places are tried in a square before it stays without one. */
  tries: number;
}

export interface MonsterDef {
  hp: number;
  /** How hard its shell is while it is cold; 0 = it has none. */
  shell: number;
  /**
   * How large its body is: a third value beside health and shell, and never derived from either [director 2026-12-25]. It
   * warms and cools so many times more slowly than one of size 1, so that something small with a hard shell is hot soon and
   * something huge with a thin one is not. Nothing else asks for it.
   */
  size: number;
  /** Tiles per second; the slowest monster of a raid walks at (1 - slowMax) of it. */
  speed: number;
  slowMax: number;
  /** Damage per strike. */
  wallDamage: number;
  otterDamage: number;
  strikeSeconds: number;
  /** From taking a fresh strike place to the first strike. */
  windupSeconds: number;
}

/** The base a run starts with; coordinates count from the top-left tile of the first module. */
export interface StartDef {
  /** Game hours on the calendar at the start: 0 = midnight before day 1. */
  hour: number;
  /** Modules joined to the first one from the start. A closed one has its outer walls and belongs to the inside. */
  modules: { x: number; y: number; closed: boolean }[];
  /** Stands all around the closed part, */
  outerWall: string;
  /** but for these tiles, where nothing stands, */
  gaps: { x: number; y: number }[];
  /** and these, where it lies in rubble. */
  wrecks: { x: number; y: number }[];
  /** Outer wall tiles that hold a door instead. */
  doors: { def: string; x: number; y: number }[];
  /** With full stores. */
  turrets: { def: string; x: number; y: number }[];
  /** `turned` and `flipped` as in `DeckObject`. */
  objects: { def: string; x: number; y: number; turned: boolean; flipped?: boolean }[];
  otters: { name: string; x: number; y: number }[];
  /** Racks for a crop, still empty. */
  crops: { def: string; x: number; y: number }[];
  /** Put into the racks, in rack order. */
  goods: Goods;
  /** Lying on the floor: as many tiles as it takes, row by row, `wide` tiles in each. */
  piles: { item: string; amount: number; x: number; y: number; wide: number }[];
  /** Pieces of shale in the generator's store. */
  fuel: number;
  /** What is kept in stock from the start, beside or instead of what `DayConfig.targets` says. */
  targets: Record<string, number>;
  /** Projects that are done already. */
  research: string[];
  signal: number;
  /** The first raid comes at a random time between these two hours on the calendar; `monsters` = just these, by kind. */
  firstRaid: { from: number; to: number; monsters: Record<string, number> | null };
}

export interface BattleConfig {
  deck: {
    /** Side of a square module. */
    size: number;
    /** Open ground kept around the module on the map (must exceed the walking distance of the alarm). */
    margin: number;
  };
  start: StartDef;
  /** Build 2: needs, mood, food, the work table, rooms, the second module. */
  day: DayConfig;
  /** Build 3: what the otters can do well, and what they learn. */
  skills: SkillsConfig;
  /** Build 4: health, bleeding, wounds and pain. */
  wounds: WoundsConfig;
  /** Build 3: the tiers of the generator. */
  growth: GrowthConfig;
  time: {
    /** Seconds of play in one game hour. */
    hourSeconds: number;
    hoursPerDay: number;
    /** The otters' day, in hours of the clock: up, start of work, no new work, to bed. */
    wake: number;
    workFrom: number;
    workTo: number;
    bed: number;
  };
  era: {
    /** Off = it never gets dark (tests). */
    on: boolean;
    lightDays: number;
    darkDays: number;
    /** Hours before the dark at which the quiet notice may come, and the alarm. */
    noticeHours: number;
    warningHours: number;
    /** Seconds the machine may stand still in the dark in one stretch. */
    graceSeconds: number;
    /** Seconds it may stand still in one dark era, all stretches together. */
    creditSeconds: number;
    /** With too little fuel whatever it does, the machine is told to leave this many seconds before the last moment. */
    lastCallSeconds: number;
    /** Hours of fuel to spare with which the advice to leave is content. With less it says that the fuel only just suffices. */
    spareHours: number;
    /** The warning that fuel will not last may come again only after there were this many hours more than needed. */
    shortAgainHours: number;
    /** The watch in its nights: from this hour on one otter goes to bed early for it, and nobody keeps it with less rest than `keep`. */
    watch: { early: number; keep: number };
  };
  items: Record<string, ItemDef>;
  goods: {
    /** Volume a floor tile holds. */
    floorVolume: number;
    /** Volume an otter carries. */
    carryVolume: number;
    /** A running device hands out what it has made in lots of this volume; one that stands still, all of it. */
    lotVolume: number;
    /** On one trip an otter also picks up what lies within this many tiles of the first place. */
    gatherTiles: number;
  };
  /** What there is to find out, in the order in which it is listed. */
  research: Record<string, ProjectDef>;
  /** Fuel is counted in pieces of this item; what else burns counts for so many of them (`ItemDef.fuel`). */
  fuel: {
    item: string;
    capacity: number;
    perHour: number;
    /** What each module after the first adds to it. */
    perModule: number;
    /** Otters start filling up below this share of the store. */
    refillBelow: number;
    /** Below this many hours, refuelling comes before all other work and wakes an otter. */
    urgentHours: number;
    /** A base that ran dry is called to start its generator when there is fuel for the way to a field and for so many hours of standing: nobody drives off in the same moment. */
    idleHours: number;
    /** One line of notice when the generator could run less than this many hours on all the fuel that it holds or can be brought. */
    noticeHours: number;
  };
  travel: {
    /** Tiles per second. */
    speed: number;
    foldSeconds: number;
    lowerSeconds: number;
    /**
     * What is left of the chance to hit of whatever fires straight, turrets and otters alike: at the anchor; while the machine
     * drives, at a monster that comes along with it (at the wall or inside); while it drives, at one on the ground.
     */
    accuracy: { anchored: number; held: number; ground: number };
  };
  /** The steps of walls and doors; their records in `structures` are worked out from it. */
  walls: WallsConfig;
  structures: Record<string, StructureDef>;
  weapons: Record<string, WeaponDef>;
  ammo: AmmoConfig;
  objects: Record<string, DeckObjectDef>;
  terrain: Record<string, TerrainDef>;
  /** The ground outside, worked out from the seed and the coordinates. */
  land: {
    /** What stands in the way is crushed by the machine, and what stands within this many tiles of it. */
    clearance: number;
    /** A kind with a chance of 1 is in every square, so that no stop is without it. */
    scatter: ScatterDef[];
    /** One field of shale in every square of ground, along or across, but none within `free` tiles of the first module at the start. */
    fields: FieldDef;
    /** One great lode of ore in every square of ground, but none within `free` tiles of the machine at the start and none on a field of shale. */
    lodes: LodeDef;
    /** What otters dig out of the bare ground, wherever nothing else stands: pieces in a game hour, and how many times as fast on a field that still holds some. It never runs out, but for what the field held. */
    bare: { item: string; perHour: number; fieldPace: number };
    /** Rocks, veins and bare ground can be marked for digging up to this many tiles from the machine. */
    digTiles: number;
    /** Tiles around the farthest place to dig at that a way outside may still use. */
    detourTiles: number;
  };
  monsters: Record<string, MonsterDef>;
  shell: {
    /** Share of the damage that gets through any shell. */
    least: number;
  };
  /** Temperatures are degrees above the ground's, seconds are real. */
  heat: {
    /** Between these two a shell softens evenly, by up to this share of its value. */
    softens: { from: number; to: number; by: number };
    /** From here on the body burns: health it loses in a second. Deaths by it count for `weapon`. */
    burns: { from: number; damage: number; weapon: string };
    /** Share of its heat that a monster of size 1 loses in a second. */
    cooling: number;
    /** Nothing gets hotter. */
    most: number;
  };
  raids: {
    /** Off = none comes by itself (tests). */
    on: boolean;
    monster: string;
    /**
     * From raid number `fromRaid` on this share of the monsters are of another kind. Each takes the room of so many
     * ordinary ones, so there are fewer of them all.
     */
    mix: { monster: string; fromRaid: number; share: number; room: number };
    /** Days from one alarm to the next: any time between the two. */
    gapDays: { from: number; to: number };
    /** Hours after the dark era, and before it, in which none starts. */
    quietHours: number;
    quietBeforeHours: number;
    /** What the base signal gains a day, and the share of it that fades a day. */
    signal: { outputPer: number; perModule: number; perOtter: number; /** The whole gain is multiplied by this. */ pace: number; fades: number; perMonster: number };
    /** The hidden adjustment: factors after a raid held without a loss, and after one with an otter down or a turret lost. */
    adjust: { stronger: number; weaker: number; min: number; max: number };
    /** Chance adds or takes up to this share. */
    chance: number;
    /** A monster that has done nothing for this long forgets what it was after and chooses again. */
    idleSeconds: number;
    /** No monster has done anything for this long: the raid is stuck. It ends, and that is a fault. */
    stuckSeconds: number;
  };
  /** The fourth otter calls for help (./rescue.ts). */
  rescue: RescueConfig;
  alarm: {
    /** Walking time from the alarm to the first contact. */
    seconds: number;
    /** Monsters start spread over this arc to each side of the alarm direction, as its cosine squared. */
    halfArcCosSquared: number;
    /** Each monster sets off up to this much later. */
    startDelayMaxSeconds: number;
  };
  /** Where a raid strikes: each monster draws a place at the wall (gate.ts; docs/OPEN_QUESTIONS.md, B3-D17). */
  gate: {
    /** From so many tiles to each side of where it arrives; 0 = off, it takes the nearest place. */
    window: number;
    /** It draws when the hull is so near. */
    nearTiles: number;
    /** Tickets beyond the one that every place has: at the point across from the generator, falling off to none so many tiles from it; for a door; for a wall of a lower step than most on its stretch. */
    axis: number;
    axisTiles: number;
    door: number;
    lower: number;
    /** A monster draws only on a straight stretch of hull with at least so many places; on a shorter one it takes the nearest. */
    leastPlaces: number;
    /** No place has more than this share of the tickets. */
    cap: number;
    /** Health of a door of the hull as a share of that of its wall: monsters outside do so much more damage to it. */
    doorHealth: number;
  };
  push: {
    /** Tiles in each row behind a striker. */
    rows: number[];
    /** Highest strike multiplier. The multiplier is the square root of the crowd. */
    cap: number;
    /** A pusher looks this often whether a place nearer the wall has fallen free, each in its own time. */
    closeUpSeconds: number;
  };
  breach: {
    /** Walking distance (tiles) up to which every monster goes in through a new hole. */
    certain: number;
    /** Walking distance at which nobody does; the chance falls in a straight line in between. */
    zero: number;
  };
  power: {
    /** A turret that is switched on keeps its power at least this long while it has a target. */
    holdSeconds: number;
  };
  otter: {
    hp: number;
    speed: number;
    weapon: string;
    /** Ticks between two looks around for work. */
    thinkTicks: number;
    /** Game hours at a drill before an otter looks for other work again. */
    stintHours: number;
    /** Changing into combat gear, or out of it. */
    swapSeconds: number;
  };
  work: {
    /** Repair speed while a raid is on, as a share of one monster's wall damage per second. */
    repairRatio: number;
    /** How many times as fast repairs of wrecks and dents go when no raid is on. */
    calmRepairFactor: number;
    /** Share of the price to fix a wreck (rounded up). */
    wreckRepairShare: number;
    /** Does a run begin with wrecks being raised again without an order? */
    autoRebuild: boolean;
    /** Share paid back for demolishing, and for clearing a wreck (rounded down). */
    demolishRefund: number;
    rubbleRefund: number;
    /** Taking down and moving take this share of the building time, and at least so many seconds. */
    demolishShare: number;
    demolishLeast: number;
    moveShare: number;
    moveLeast: number;
    /** How far away one may stand from what one reaches for. */
    reachTiles: number;
  };
  door: { closeSeconds: number };
}

const FURNITURE = {
  front: null,
  blocksMove: true,
  blocksSight: false,
  movable: true,
  buildable: false,
  cost: {},
  buildSeconds: 0,
  needs: '',
  firingStep: false,
  gearRack: false,
  bed: false,
  healPerHour: 0,
  forPatients: false,
  hp: 0,
  rackVolume: 0,
  tankVolume: 0,
  players: 0,
  coolDraw: 0,
  roomTag: '',
  needed: false,
  fuelStore: false,
  onHull: false,
  device: null,
} satisfies Omit<DeckObjectDef, 'w' | 'h'>;

/** The side of module 1 that was torn open. */
const CUT = Array.from({ length: 9 }, (_, y) => ({ x: 0, y }));

/** What every machine has from the start: the heart, built in at the centre [director], and the rig on the hull. */
const HULL: StartDef['objects'] = [
  { def: 'heart', x: 3, y: 3, turned: false },
  { def: 'rig', x: 8, y: 6, turned: false },
];

/**
 * From the beginning [director 2026-12-23]: two modules torn off a big base. The core has its walls on three sides; the
 * cut, toward the bare cargo deck behind it, is open. Which sides, the door, the wrecks, the goods and the places are for
 * testing [ops, Claude].
 */
export const beginning: StartDef = {
  hour: 7, // [Claude, for testing] day 1, when work begins
  modules: [{ x: -9, y: 0, closed: false }],
  outerWall: 'wall',
  gaps: CUT.filter(({ y }) => y % 4 !== 0),
  // Both ways to close the machine need the two at the ends; the one in the middle is a door [ops, for testing].
  wrecks: [CUT[0]!, CUT[4]!, CUT[8]!],
  doors: [
    { def: 'door', x: 8, y: 4 }, // halfway along the side across from the cut [director 2026-12-25]
    { def: 'door', ...CUT[4]! },
  ],
  // The basic guns, a step at every corner and one turret [director 2026-12-24]; where the rack and the turret stand [Claude, for testing].
  turrets: [{ def: 'turret', x: 8, y: 0 }],
  objects: [
    ...HULL,
    { def: 'gearRack', x: 2, y: 1, turned: false },
    { def: 'firingStep', x: 1, y: 1, turned: false },
    { def: 'firingStep', x: 7, y: 1, turned: false },
    { def: 'firingStep', x: 1, y: 7, turned: false },
    { def: 'firingStep', x: 7, y: 7, turned: false },
  ],
  otters: [
    { name: 'otter.name.0', x: 2, y: 2 },
    { name: 'otter.name.1', x: 1, y: 4 },
    { name: 'otter.name.2', x: 2, y: 6 },
  ],
  crops: [],
  goods: {},
  // The meals last three otters until what is sown on day 2 is ripe, and a day longer [ops].
  piles: [
    { item: 'stone', amount: 400, x: -4, y: 1, wide: 4 },
    { item: 'steel', amount: 300, x: -8, y: 1, wide: 3 },
    { item: 'steelRound', amount: 200, x: -4, y: 6, wide: 1 }, // [ops 2026-12-26, for testing]
    { item: 'preservedMeal', amount: 29, x: -8, y: 6, wide: 3 },
  ],
  fuel: 300, // [director]
  targets: {},
  research: [],
  signal: 42, // [lab, for testing], with `raids.signal`
  firstRaid: { from: 42, to: 46, monsters: null }, // the evening of day 2 [director]; between 18:00 and 22:00 [ops, for testing]
};

/** The first dark era comes at the end of this day: later than on day 25 [director 2026-12-26], by one raid more [the day: ops, for testing]. */
const LIGHT_DAYS = 28;
/** When work begins on it. */
const LAST_MORNING = 24 * (LIGHT_DAYS - 1) + 7;

/** One day before the dark era: a base as it may look by then, both modules wrapped. All of it is [Claude, for testing]. */
export const lastDay: StartDef = {
  ...beginning,
  hour: LAST_MORNING,
  modules: [{ x: -9, y: 0, closed: true }],
  gaps: [],
  wrecks: [],
  doors: [
    { def: 'door', x: 4, y: 8 },
    { def: 'door', x: -5, y: 8 },
  ],
  turrets: [
    { def: 'turret', x: -9, y: 0 },
    { def: 'turret', x: 8, y: 0 },
    { def: 'turret', x: -9, y: 8 },
    { def: 'turret', x: 8, y: 8 },
    { def: 'turret', x: -1, y: 0 },
    { def: 'turret', x: 8, y: 4 },
    { def: 'turret', x: -1, y: 8 },
    { def: 'turret', x: -9, y: 4 },
    { def: 'mortar', x: 2, y: 0 },
  ],
  objects: [
    ...HULL,
    { def: 'firingStep', x: 0, y: 1, turned: false },
    { def: 'firingStep', x: 7, y: 3, turned: false },
    { def: 'firingStep', x: 0, y: 7, turned: false },
    { def: 'firingStep', x: -8, y: 4, turned: false },
    { def: 'gearRack', x: -1, y: 4, turned: false },
    { def: 'bed', x: -8, y: 1, turned: false },
    { def: 'bed', x: -7, y: 1, turned: false },
    { def: 'bed', x: -6, y: 1, turned: false },
    { def: 'fuelTank', x: 1, y: 1, turned: false },
    { def: 'fuelTank', x: -8, y: 3, turned: false },
    { def: 'fuelTank', x: 3, y: 1, turned: false },
    { def: 'fuelTank', x: -4, y: 7, turned: false },
    { def: 'materialRack', x: 5, y: 1, turned: false },
    { def: 'materialRack', x: 6, y: 1, turned: false },
    { def: 'materialRack', x: 5, y: 7, turned: false },
    { def: 'materialRack', x: 6, y: 7, turned: false },
    { def: 'stove', x: -4, y: 1, turned: true },
    { def: 'freezerRack', x: -2, y: 1, turned: false },
    { def: 'smelter', x: 1, y: 6, turned: true, flipped: true }, // its front away from the wall
  ],
  otters: [
    { name: 'otter.name.0', x: 2, y: 2 },
    { name: 'otter.name.1', x: 7, y: 5 },
    { name: 'otter.name.2', x: -3, y: 6 },
  ],
  crops: [
    { def: 'mushroom', x: -8, y: 6 },
    { def: 'mushroom', x: -7, y: 6 },
    { def: 'mushroom', x: -6, y: 6 },
    { def: 'mushroom', x: -8, y: 7 },
    { def: 'mushroom', x: -7, y: 7 },
    { def: 'mushroom', x: -6, y: 7 },
  ],
  goods: { shale: 832 /* with the store a little short of four dark days, for the engine and the generator: some hours of pumping on a field [ops, for testing; 640 before the generator burnt its own] */, ore: 20, stone: 60, steel: 25, steelRound: 400, explosiveShell: 12 /* [Claude, for testing] */, mushroom: 10, fineMeal: 3, simpleMeal: 2, preservedMeal: 4 },
  piles: [],
  fuel: 300,
  targets: { simpleMeal: 6 }, // its kitchen has been at work for days [Claude, for testing]
  research: ['mortar'], // one stands there
  signal: 125, // a little below what the rule gives by then: the base has had its losses
  firstRaid: { from: LAST_MORNING + 3, to: LAST_MORNING + 11, monsters: null },
};

/** The same base a day earlier: a night in which raids still come. No menu has it; "Measure speed" plays it. */
export const dayBefore: StartDef = { ...lastDay, hour: LAST_MORNING - 24 };

/** A closed base with a big raid a minute away, to look at the fight at once. All of it is [Claude, for testing]. */
export const bigRaid: StartDef = {
  ...beginning,
  hour: 58, // day 3, in the morning
  modules: [],
  gaps: [],
  wrecks: [],
  doors: [{ def: 'door', x: 4, y: 8 }],
  // With the flame turrets on two corners across from each other every side has one, wherever the raid comes from.
  turrets: [
    { def: 'flame', x: 0, y: 0 },
    { def: 'flame', x: 8, y: 8 },
    { def: 'turret', x: 8, y: 0 },
    { def: 'turret', x: 0, y: 8 },
    { def: 'turret', x: 4, y: 0 },
    { def: 'turret', x: 5, y: 8 },
    // So that the lever alone holds it in about two games of three, 64% of 200 [ops 2026-12-25, for testing].
    { def: 'mortar', x: 0, y: 4 },
    { def: 'turret', x: 8, y: 4 },
    { def: 'flame', x: 2, y: 0 },
    { def: 'flame', x: 6, y: 8 },
  ],
  objects: [
    ...beginning.objects,
    { def: 'bed', x: 1, y: 3, turned: false },
    { def: 'bed', x: 1, y: 5, turned: false },
    { def: 'bed', x: 7, y: 3, turned: false },
    { def: 'materialRack', x: 5, y: 7, turned: false },
    { def: 'materialRack', x: 6, y: 7, turned: false },
    { def: 'materialRack', x: 3, y: 7, turned: false },
  ],
  otters: [
    { name: 'otter.name.0', x: 2, y: 3 },
    { name: 'otter.name.1', x: 6, y: 4 },
    { name: 'otter.name.2', x: 2, y: 6 },
  ],
  piles: [],
  goods: { stone: 60, steel: 60, steelRound: 400, explosiveShell: 24, preservedMeal: 15 }, // the ammunition [Claude, for testing]
  research: ['refinery', 'mortar'], // the flame turrets and the mortar need it
  signal: 125,
  // The alarm after half a minute, and half a minute of walking after that.
  firstRaid: { from: 59, to: 59, monsters: { shelled: 7, shard: 41 } }, // [ops, for testing]
};

const NO_FLAME = { heatRange: 0, heat: 0, coneCosSquared: 1, burnSeconds: 0, restSeconds: 0 };

/**
 * Monsters gather at the wall across from the generator and at gates: the numbers with which that was measured. The rule, about
 * six of ten strikes in the best 7 tiles, and the door [director 2026-12-25, for testing]; the numbers that bring that about
 * [Claude, for testing], as is that a side of one module, 9 places, is too short for it.
 */
export const gathering: BattleConfig['gate'] = { window: 17, nearTiles: 10, leastPlaces: 10, axis: 6, axisTiles: 5, door: 5, lower: 3, cap: 0.15, doorHealth: 0.95 };

export const battleNumbers: BattleConfig = {
  deck: { size: 9 /* [director 2026-12-22] */, margin: 96 },
  start: beginning,
  day: dayNumbers,
  skills: skillNumbers,
  wounds: woundNumbers,
  growth: growthNumbers,
  time: { hourSeconds: 30, hoursPerDay: 24, wake: 6, workFrom: 7, workTo: 19, bed: 22 }, // [approved, for testing]
  era: {
    on: true,
    lightDays: LIGHT_DAYS,
    darkDays: 4, // [on trial, accepted by the director 2026-12-24]
    noticeHours: 24, // [approved]
    warningHours: 2, // [director]
    graceSeconds: 15, // [director]
    creditSeconds: 30, // [director]
    lastCallSeconds: 5, // [Claude, for testing] pressing too late costs nothing: the dark stops the clock once
    spareHours: 1, // [ops 2026-12-26, for testing]
    shortAgainHours: 2, // [Claude, for testing]
    watch: { early: 18, keep: 50 }, // [Claude, for testing]; what came of it: docs/OPEN_QUESTIONS.md, B2-R94
  },
  // Volumes [approved, for testing].
  items: {
    shale: { volume: 1, fuel: 1, piece: false },
    chemfuel: { volume: 1, fuel: 3, piece: false }, // [director]
    ore: { volume: 2, fuel: 0, piece: false },
    stone: { volume: 1, fuel: 0, piece: false },
    steel: { volume: 1, fuel: 0, piece: false },
    component: { volume: 1, fuel: 0, piece: false },
    // One fills a tile of floor, four a rack [Claude, for testing].
    // Small, so that one load fills any turret [ops, for testing]; eighths, which add up without a rest [Claude, for testing].
    steelRound: { volume: 0.125, fuel: 0, piece: false },
    explosiveShell: { volume: 2, fuel: 0, piece: false },
    turret: { volume: 25, fuel: 0, piece: true },
    mortar: { volume: 25, fuel: 0, piece: true },
    flame: { volume: 25, fuel: 0, piece: true },
    autocannon: { volume: 25, fuel: 0, piece: true },
    luxuryMeal: { volume: 10, fuel: 0, piece: false },
    fineMeal: { volume: 10, fuel: 0, piece: false },
    simpleMeal: { volume: 10, fuel: 0, piece: false },
    preservedMeal: { volume: 5, fuel: 0, piece: false },
    mushroom: { volume: 4, fuel: 0, piece: false },
    potato: { volume: 4, fuel: 0, piece: false },
  },
  goods: {
    floorVolume: 25, // [approved, for testing]
    carryVolume: 75, // [approved, for testing]
    lotVolume: 25, // [Claude, for testing]
    gatherTiles: 3, // [Claude, for testing]
  },
  research: projects,
  fuel: { item: 'shale', capacity: 300, perHour: 10, perModule: 5 /* for each one beyond those of the start [director] */, refillBelow: 0.5, urgentHours: 5, idleHours: 5 /* [ops 2026-12-26, for testing: with none 5 of 8 dry bases reached a field, with these all 8] */, noticeHours: 24 /* [director 2026-12-26, for testing] */ }, // [approved, for testing]
  travel: { speed: 1.5 /* [director] */, foldSeconds: 5, lowerSeconds: 5 /* [director] */, accuracy: { anchored: 1, held: 0.9, ground: 0.5 } /* the three steps [director 2026-12-26], the numbers [ops, for testing] */ },
  walls,
  structures: {
    ...wallStructures,
    // Made at a workbench and only mounted here [director 2026-12-24]; what they are made of stands there.
    turret: { hp: 0, cost: { turret: 1 }, buildSeconds: 4, needs: '' },
    mortar: { hp: 0, cost: { mortar: 1 }, buildSeconds: 6, needs: 'mortar' },
    flame: { hp: 0, cost: { flame: 1 }, buildSeconds: 4, needs: 'refinery' }, // [director 2026-12-25]
    // Its block of walls is built and paid for by itself [director 2026-12-26]; 20 minutes to mount [ops, for testing].
    autocannon: { hp: 0, cost: { autocannon: 1 }, buildSeconds: 10, needs: 'autocannon' },
  },
  weapons: {
    // Lab BASIC3 [test].
    turret: { fire: 'line', byHand: true /* [ops, for testing] */, overLine: false, shotSeconds: 0.5, hitChance: 0.8, damage: 6.25, penetration: 25 /* [director, for testing] */, splinters: 0, ...NO_FLAME, range: 10, minRange: 0, blast: 0, flightSeconds: 0, draw: 10, ammo: { item: 'steelRound', holds: 150 /* [director 2026-12-26] */, shots: 1 } },
    // [director 2026-12-20]
    mortar: { fire: 'arc', byHand: true /* [ops, for testing] */, overLine: false, shotSeconds: 4, hitChance: 1, damage: 15, penetration: 40 /* [Claude, for testing] */, splinters: 20 /* [director 2026-12-25] */, ...NO_FLAME, range: 16, minRange: 3, blast: 1, flightSeconds: 1, draw: 20, ammo: { item: 'explosiveShell', holds: 12 /* [ops, for testing] */, shots: 1 } },
    // Eight times a basic turret's damage a second for four times its power [director 2026-12-22]; rate, damage of a shot (4/3 of a basic turret's), penetration and range [ops, for testing].
    autocannon: { fire: 'line', byHand: true, overLine: true /* [director 2026-12-26] */, shotSeconds: 1 / 12, hitChance: 0.8, damage: 25 / 3, penetration: 50, splinters: 0, ...NO_FLAME, range: 15, minRange: 0, blast: 0, flightSeconds: 0, draw: 40, ammo: { item: 'steelRound', holds: 450 /* [director 2026-12-26, for testing] */, shots: 1 } },
    // The bullet and reach of a basic turret at four fifths of its rate [director 2026-12-26, for testing]; skills.test.ts holds the two together. How well it is aimed is the skill's: an otter at level 6 is worth a basic turret.
    otterGun: { fire: 'line', byHand: false, overLine: false, shotSeconds: 0.625, hitChance: 0.8, damage: 6.25, penetration: 25 /* [Claude, for testing] */, splinters: 0, ...NO_FLAME, range: 10, minRange: 0, blast: 0, flightSeconds: 0, draw: 0, ammo: null /* not in this file [ops, for testing] */ },
    // Range and power [director 2026-12-25, for testing]; how far it heats [director 2026-12-26: 9 or 10; ops, for testing: from the middle of a side of 18 tiles 10 covers all of it]; heat and cone the best of those measured [Claude, for testing]: with `heat.cooling` a shell on a body of size 2 is soft after a second. Burning and resting [director 2026-12-25, for testing].
    flame: { fire: 'flame', byHand: true /* [director 2026-12-25] */, overLine: false, shotSeconds: 0.25, hitChance: 1, damage: 0, penetration: 0, splinters: 0, heat: 1800, coneCosSquared: 0.671 /* 35 degrees */, burnSeconds: 3, restSeconds: 3, range: 7, heatRange: 10, minRange: 0, blast: 0, flightSeconds: 0, draw: 5, ammo: { item: 'chemfuel', holds: 10, shots: 24 } /* a store burns for 60 seconds [ops, for testing] */ },
  },
  // [ops 2026-12-26, for testing]; the seconds [Claude, for testing].
  // Between raids every turret that is not full is loaded: with two thirds as the bound 80 of 100 raids were held, with full stores 93 [Claude, for testing].
  ammo: { callBelow: 1, raidCallBelow: 1 / 3, scarceShare: 1 / 3 /* [ops 2026-12-26, for testing] */, firstBelow: 1 / 3 /* [ops 2026-12-26, for testing] */, crewShare: 1 / 3, loadSeconds: 3, newIsFull: false /* [director 2026-12-26] */ },
  objects: {
    heart: { ...FURNITURE, w: 3, h: 3, blocksSight: true, movable: false, fuelStore: true },
    firingStep: { ...FURNITURE, w: 1, h: 1, blocksMove: false, buildable: true, cost: { stone: 10 }, buildSeconds: 2, firingStep: true }, // price [Claude, for testing]
    // Beds, racks and steps are walked over; machines are in the way [Claude, for testing].
    // The gear for its places comes with it. Its price [ops, for testing].
    gearRack: { ...FURNITURE, w: 4, h: 1, blocksMove: false, buildable: true, cost: { steel: 25 }, buildSeconds: 6, gearRack: true, needed: true },
    // Price [director 2026-12-25; amount for testing].
    bed: { ...FURNITURE, w: 1, h: 2, blocksMove: false, buildable: true, cost: { stone: 20 }, buildSeconds: 20, bed: true, healPerHour: 8 /* [design, for testing] */, roomTag: 'bed' },
    // Pace [director 2026-12-25, for testing], in the proportions planned for wounds; price and time [Claude, for testing].
    hospital: { ...FURNITURE, w: 1, h: 2, blocksMove: false, buildable: true, cost: { steel: 20, component: 2 }, buildSeconds: 20, needs: 'hospitalBed', bed: true, healPerHour: 10 /* [design, for testing] */, forPatients: true, roomTag: 'hospital' },
    // Anyone walks over it. Price and volume [approved, for testing].
    materialRack: { ...FURNITURE, w: 1, h: 1, blocksMove: false, buildable: true, cost: { stone: 10 }, buildSeconds: 6, rackVolume: 100 }, // price [director 2026-12-25; amount for testing]
    // Price [director]; draw [director, for testing].
    freezerRack: { ...FURNITURE, w: 1, h: 1, blocksMove: false, buildable: true, cost: { steel: 10, component: 1 }, buildSeconds: 12, rackVolume: 100, coolDraw: 1 },
    stove: {
      ...FURNITURE,
      w: 1,
      h: 2,
      front: { x: 1, y: 0 },
      buildable: true,
      cost: { stone: 20, steel: 10 }, // [director 2026-12-25: far less steel; amounts for testing] and no component: it has to stand on the first day
      buildSeconds: 30,
      hp: 150, // docs/design/otters-day.md, 12.6
      roomTag: 'stove',
      device: {
        runs: 'always',
        crewed: true,
        heavy: false,
        column: 'cooking',
        keepsHalf: true,
        draw: 5, // [director, for testing]
        makes: ['luxuryMeal', 'fineMeal', 'simpleMeal'], // looked at in this order
        picks: true,
        dishes: true,
        researches: false,
        perHour: 0,
        pace: {},
        recipes: { luxuryMeal: { takes: { mushroom: 2, potato: 1 }, seconds: 24, room: 'kitchen' }, fineMeal: { takes: { mushroom: 2 }, seconds: 18 }, simpleMeal: { takes: { mushroom: 1 }, seconds: 12 } }, // [director]
        takes: { item: 'mushroom', per: 1, room: 18 }, // as much as an otter carries: for several dishes in one go [director 2026-12-24]
        parts: { potato: 9 }, // for as many dishes as the mushrooms are enough [Claude, for testing]
        outVolume: 0, // the dish falls at the cook's feet
        fieldPace: 1,
      },
    },
    pebbleBoard: { ...FURNITURE, w: 1, h: 1, buildable: true, cost: { stone: 10 }, buildSeconds: 4, players: 2 }, // [director]; its time [Claude, for testing]
    // Only for goods that burn; no pipes, no power [director 2026-12-24]. Price and volume [director, for testing]; the time [Claude, for testing].
    fuelTank: { ...FURNITURE, w: 2, h: 1, buildable: true, cost: { steel: 20 }, buildSeconds: 10, tankVolume: 240 },
    // The derrick outside the hull, one for each module [director]: its price, both paces and what a field gives [director, for testing], its own store (`outVolume`) [ops, for testing]; its time, and the first one's price [Claude, for testing].
    rig: {
      ...FURNITURE,
      w: 0,
      h: 0,
      blocksMove: false,
      movable: false,
      buildable: true,
      cost: { stone: 80, steel: 60, component: 6 },
      firstCost: { stone: 80, steel: 60 },
      buildSeconds: 30,
      needed: true,
      onHull: true,
      device: { runs: 'anchored', crewed: false, heavy: false, column: '', keepsHalf: false, recipes: null, draw: 15, makes: ['shale'], picks: false, dishes: false, researches: false, perHour: 1, pace: {}, takes: null, parts: {}, outVolume: 75, fieldPace: 8 /* [ops 2026-12-26, for testing: with 6 a base with one rig had to stand on fields for 57 % of days 1 to 24, with 8 for 40 %] */ }, // draw [approved, for testing]
    },
    smelter: {
      ...FURNITURE,
      w: 1, // size and trays [Claude, for testing]
      h: 2,
      front: { x: 0, y: 2 }, // at its narrow end, where the tray is [Claude, for testing]
      buildable: true,
      cost: { stone: 30, ore: 20 }, // [director 2026-12-25: stone and ore, never steel; amounts for testing]
      buildSeconds: 6,
      needed: true,
      roomTag: 'smelter',
      device: { runs: 'always', crewed: true, heavy: false, column: 'crafting', keepsHalf: false, recipes: null, draw: 10, makes: ['steel'], picks: false, dishes: false, researches: false, perHour: 5 /* [trial, director] */, pace: {}, takes: { item: 'ore', per: 2, room: 40 }, parts: {}, outVolume: 50, fieldPace: 1 },
    },
    // Prices, sizes, times and trays of the three [Claude, for testing], after docs/design/power-research-craft-skills.md, 6 to 8; draws [director].
    workbench: {
      ...FURNITURE,
      w: 2,
      h: 1,
      front: { x: 1, y: 1 },
      buildable: true,
      cost: { stone: 20, steel: 10 }, // never a component, since it is what makes them
      buildSeconds: 30,
      roomTag: 'workbench',
      device: {
        runs: 'always',
        crewed: true,
        heavy: false,
        column: 'crafting',
        keepsHalf: true,
        draw: 5,
        makes: ['turret', 'mortar', 'flame', 'autocannon', 'component', 'steelRound', 'explosiveShell'],
        picks: true,
        dishes: false,
        researches: false,
        perHour: 0,
        pace: {},
        // What turrets and mortars take [director 2026-12-24, for testing]; their times [design, for testing]: a turret is two hours at the bench.
        recipes: {
          turret: { takes: { steel: 40 }, seconds: 60 },
          mortar: { takes: { steel: 80, component: 6 }, seconds: 120 },
          // Cheap, so that one stands beside every two basic turrets; as a building it needs the refinery's research [director 2026-12-25].
          flame: { takes: { steel: 30, component: 1, chemfuel: 20 }, seconds: 90 }, // the time [for testing]
          autocannon: { takes: { steel: 160, component: 12 }, seconds: 240 }, // [director 2026-12-26, for testing]; the time, a working day [ops, for testing]
          component: { takes: { steel: 3 /* [director] */ }, seconds: 30 },
          // Ten and twenty minutes of the clock. Of rounds and shells the director set the goods and that a batch of rounds takes ten minutes at most [2026-12-26]; how many come of it [ops, for testing].
          steelRound: { takes: { steel: 2 }, gives: 100, seconds: 5 },
          explosiveShell: { takes: { steel: 2, shale: 6 }, or: { steel: 2, chemfuel: 2 }, gives: 5, seconds: 10, needs: 'mortar' },
        },
        takes: { item: 'steel', per: 3, room: 80 },
        parts: { component: 6, chemfuel: 20 },
        outVolume: 25,
        fieldPace: 1,
      },
    },
    refinery: {
      ...FURNITURE,
      w: 1,
      h: 2,
      front: { x: 0, y: 2 }, // at its narrow end, where the tray is [Claude, for testing]
      buildable: true,
      cost: { steel: 40, component: 2 },
      buildSeconds: 30,
      needs: 'refinery', // its research and nothing else [director]
      roomTag: 'refinery',
      device: {
        runs: 'always',
        crewed: true,
        heavy: false,
        column: 'crafting',
        keepsHalf: false,
        draw: 10,
        makes: ['chemfuel'],
        picks: false,
        dishes: false,
        researches: false,
        perHour: 0,
        pace: {},
        recipes: { chemfuel: { takes: { shale: 2 /* [director] */ }, seconds: 1.5 } },
        takes: { item: 'shale', per: 2, room: 75 },
        parts: {},
        outVolume: 50,
        fieldPace: 1,
      },
    },
    researchBench: {
      ...FURNITURE,
      w: 2,
      h: 1,
      front: { x: 1, y: 1 },
      buildable: true,
      cost: { stone: 20, steel: 10 },
      buildSeconds: 30,
      roomTag: 'researchBench',
      device: { runs: 'always', crewed: true, heavy: false, column: 'research', keepsHalf: false, recipes: null, draw: 5, makes: [], picks: false, dishes: false, researches: true, perHour: 0, pace: {}, takes: null, parts: {}, outVolume: 0, fieldPace: 1 },
    },
  },
  // Amounts and paces [ops, for testing]; stone comes quicker than ore [director 2026-12-25; amount for testing].
  terrain: {
    tallRock: { blocksMove: true, blocksSight: true, item: 'stone', amount: 30, perHour: 60 },
    oreVein: { blocksMove: false, blocksSight: false, item: 'ore', amount: 40, perHour: 15 },
    richVein: { blocksMove: false, blocksSight: false, item: 'ore', amount: 45, perHour: 25 }, // [ops for the director, for testing]
  },
  land: {
    clearance: 3, // [director]
    // Tuned to about 300 ore and 400 stone within 25 tiles of a stop [ops, for testing].
    scatter: [
      { def: 'tallRock', square: 22, chance: 1, minTiles: 2, maxTiles: 3 },
      { def: 'oreVein', square: 23, chance: 1, minTiles: 1, maxTiles: 2 },
    ],
    fields: { square: 100, free: 10, long: { from: 25, to: 35 }, half: { from: 6, to: 9 }, // one in 100 tiles, and how long [ops, for testing]; the rest [Claude, for testing]
      lobes: 5, round: { from: 0.93, to: 1.23 }, bend: 4, bays: { from: 2, to: 4 }, bay: { from: 2, to: 4 }, bite: { from: 2, to: 3.5 } },
    // How many there are, how large, and how far from the start [ops for the director, for testing]; the rest [Claude, for testing].
    lodes: { def: 'richVein', square: 110, free: 35, minTiles: 16, maxTiles: 24, margin: 16, main: 0.68, bends: 0.33, strays: 0.1, wider: 0.12, tries: 12 },
    bare: { item: 'shale', perHour: 2, fieldPace: 3 }, // [director 2026-12-26]
    digTiles: 30, // [ops, for testing]
    detourTiles: 4, // [Claude, for testing]
  },
  monsters: {
    // Wall damage was 10, the lab's number; less since no place at a wall stays free and more of them strike [Claude, for testing].
    shard: { hp: 50, shell: 0, size: 1, speed: 3, slowMax: 0.15, wallDamage: 9, otterDamage: 10, strikeSeconds: 1, windupSeconds: 0.3 },
    // Its shell [director, for testing]; the rest [Claude, for testing].
    shelled: { hp: 80, shell: 45, size: 2, speed: 3, slowMax: 0.15, wallDamage: 9, otterDamage: 10, strikeSeconds: 1, windupSeconds: 0.3 },
  },
  shell: { least: 0.1 }, // [director]
  heat: {
    softens: { from: 400, to: 800, by: 0.75 }, // [director, for testing]
    burns: { from: 600, damage: 1, weapon: 'flame' }, // little: a flame turret softens shells, the others kill [director 2026-12-25, for testing]
    cooling: 0.45, // [ops 2026-12-25, for testing]
    most: 1000, // [Claude, for testing]
  },
  raids: {
    on: true,
    monster: 'shard',
    mix: { monster: 'shelled', fromRaid: 2, share: 0.125, room: 3 }, // [Claude, for testing]
    gapDays: { from: 3, to: 5 }, // four on average [director, on trial]; the spread [approved, for testing]
    quietHours: 12, // [approved, for testing]
    quietBeforeHours: 6, // [director 2026-12-26]
    // The director chose the numbers of monsters 2026-12-25 and, with otters that shoot like a basic turret, a few more 2026-12-26; how many more [lab, for testing]: as hard as before that. growth.test.ts holds them.
    signal: { outputPer: 2.5, perModule: 3, perOtter: 3.5, pace: 0.55, fades: 0.04, perMonster: 5 },
    adjust: { stronger: 1.08, weaker: 0.85, min: 0.8, max: 1.3 }, // [approved, for testing]
    chance: 0.15, // [approved, for testing]
    idleSeconds: 6, // [approved, for testing]
    stuckSeconds: 30, // [approved, for testing]
  },
  rescue: rescueNumbers,
  alarm: { seconds: 30, halfArcCosSquared: 0.75 /* 30 degrees */, startDelayMaxSeconds: 8 },
  gate: gathering, // on trial [director 2026-12-26]
  push: { rows: [3, 5], cap: 3, closeUpSeconds: 0.5 }, // cap [director], closeUp [test]
  breach: { certain: 2, zero: 10 }, // [director]
  power: {
    holdSeconds: 1.5, // [test]
  },
  otter: {
    hp: 100,
    speed: 3, // [director]
    weapon: 'otterGun',
    thinkTicks: 10, // no rule, only how often an idle otter looks around
    stintHours: 2, // [Claude, for testing]
    swapSeconds: 4, // [director]
  },
  work: {
    repairRatio: 0.75, // [director]
    calmRepairFactor: 5, // [Claude, for testing] faster repairs between raids [director 2026-12-22]; 4 until walls went up quicker
    wreckRepairShare: 0.25, // [director]
    autoRebuild: true, // [director 2026-12-23]
    demolishRefund: 0.5, // [director]
    rubbleRefund: 0.25, // [director]
    demolishShare: 0.5,
    demolishLeast: 1,
    moveShare: 0.5,
    moveLeast: 2, // [for testing]
    reachTiles: 2, // [Claude, for testing]
  },
  door: { closeSeconds: 0.6 }, // [director]
};
