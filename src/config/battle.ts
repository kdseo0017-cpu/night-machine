/**
 * Numbers and content records of the first playable (one battle of five raids, director 2026-12-22).
 *
 * Provenance tags:
 * - [director] a value the director decided (docs/DECISIONS.md);
 * - [test] a starting value set for testing, tuned against the bots of tools/selfplay.ts.
 * Everything not tagged [director] may be tuned freely; rules may not.
 */

/** Health and price of a building of `GameConfig.buildings`. */
export interface StructureDef {
  /** Damage an intact building takes before it is wrecked. 0 for mounts: hits go to the wall under them. */
  hp: number;
  /** Materials. */
  cost: number;
  /** Seconds one otter works to build it, or to fix it from a wreck when it has no hp of its own. */
  buildSeconds: number;
}

/** A gun. Turret kinds are keyed by their building id; the otters' gun by `BattleConfig.otter.weapon`. */
export interface WeaponDef {
  /** 'line' needs its own line of sight; 'arc' fires over walls at what any turret or otter sees. */
  fire: 'line' | 'arc';
  shotSeconds: number;
  /** Line fire only. */
  hitChance: number;
  damage: number;
  /** Tiles. */
  range: number;
  minRange: number;
  /** Arc fire: every monster within this many tiles in x and in y of the landing tile is hit. */
  blast: number;
  flightSeconds: number;
  /** Power drawn while firing, standby included. A basic turret draws 100 [director], so that shares stay whole numbers. 0 for hand guns. */
  draw: number;
}

/** Something that stands on deck tiles without being a wall: furniture, the rack, firing steps, the heart. */
export interface DeckObjectDef {
  /** Footprint in tiles before turning. */
  w: number;
  h: number;
  blocksMove: boolean;
  blocksSight: boolean;
  /** The player may move it between raids. */
  movable: boolean;
  /** The player may build and demolish it. */
  buildable: boolean;
  cost: number;
  buildSeconds: number;
  /** Must stand just inside an outer wall; an otter on it sees and shoots over the outer walls it touches. */
  firingStep: boolean;
  /** Otters change into and out of combat gear along its long sides. */
  gearRack: boolean;
  /** Wounded otters are brought here after a raid. */
  bed: boolean;
}

/** Terrain outside the machine. Movement and sight are separate properties [director 2026-12-22]. */
export interface TerrainDef {
  blocksMove: boolean;
  blocksSight: boolean;
}

export interface MonsterDef {
  hp: number;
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

export interface RaidDef {
  monster: string;
  count: number;
  /** Materials paid when the last monster dies. */
  reward: number;
}

export interface BattleConfig {
  deck: {
    /** Side of the one square module. */
    size: number;
    /** Open ground kept around the module on the map (must exceed the walking distance of the alarm). */
    margin: number;
  };
  /** The finished base the battle starts with; coordinates count from the module's top-left tile. */
  start: {
    materials: number;
    outerWall: string;
    turrets: { def: string; x: number; y: number }[];
    objects: { def: string; x: number; y: number; turned: boolean }[];
    otters: { name: string; x: number; y: number }[];
  };
  structures: Record<string, StructureDef>;
  weapons: Record<string, WeaponDef>;
  objects: Record<string, DeckObjectDef>;
  terrain: Record<string, TerrainDef>;
  /** Tall rocks scattered around the machine: groups of `minTiles`-`maxTiles` tiles. */
  rocks: {
    def: string;
    /** No rock tile stands within this many tiles of the machine. */
    clearance: number;
    /** Groups per ring; a ring runs from its `from` to its `to` distance (tiles from the machine). */
    rings: { from: number; to: number; groups: number }[];
    minTiles: number;
    maxTiles: number;
  };
  monsters: Record<string, MonsterDef>;
  raids: RaidDef[];
  alarm: {
    /** Walking time from the alarm to the first contact. */
    seconds: number;
    /** Monsters start spread over this arc to each side of the alarm direction, as its cosine squared. */
    halfArcCosSquared: number;
    /** Each monster sets off up to this much later. */
    startDelayMaxSeconds: number;
  };
  push: {
    /** Tiles in each row behind a striker. */
    rows: number[];
    /** Highest strike multiplier. The multiplier is the square root of the crowd. */
    cap: number;
  };
  breach: {
    /** Walking distance (tiles) up to which every monster goes in through a new hole. */
    certain: number;
    /** Walking distance at which nobody does; the chance falls in a straight line in between. */
    zero: number;
  };
  power: {
    /** Generator output in the unit of `WeaponDef.draw`, and what one upgrade adds. */
    output: number;
    perLevel: number;
    maxLevel: number;
    /** Materials for each level (the last value repeats). */
    upgradeCosts: number[];
    /** Share of its `draw` a turret takes all the time with the lever down; it needs the rest only to fire. */
    standbyShare: number;
    /** A turret that is switched on keeps its power at least this long while it has a target. */
    holdSeconds: number;
  };
  otter: {
    hp: number;
    speed: number;
    weapon: string;
    /** Changing into combat gear, or out of it. */
    swapSeconds: number;
    /** Share of full health with which an otter that was down enters the next raid. */
    recoveredShare: number;
    /** Time in bed after a raid before a downed otter gets up. */
    bedSeconds: number;
  };
  work: {
    /** Repair speed while a raid is on, as a share of one monster's wall damage per second. */
    repairRatio: number;
    /** How many times as fast repairs of wrecks and dents go when no raid is on. */
    calmRepairFactor: number;
    /** Share of the price to fix a wreck (rounded up). */
    wreckRepairShare: number;
    /** Share paid back for demolishing, and for clearing a wreck (rounded down). */
    demolishRefund: number;
    rubbleRefund: number;
    demolishSeconds: number;
    moveSeconds: number;
  };
  door: { closeSeconds: number };
}

const FURNITURE = {
  blocksMove: true,
  blocksSight: false,
  movable: true,
  buildable: false,
  cost: 0,
  buildSeconds: 0,
  firingStep: false,
  gearRack: false,
  bed: false,
} as const;

export const battleNumbers: BattleConfig = {
  deck: { size: 9 /* [director 2026-12-22] */, margin: 96 },
  start: {
    materials: 60, // [test]
    outerWall: 'wall',
    turrets: [
      { def: 'turret', x: 0, y: 0 },
      { def: 'turret', x: 8, y: 0 },
      { def: 'turret', x: 0, y: 8 },
      { def: 'turret', x: 8, y: 8 },
    ],
    // The heart is built in at the centre [director]. The rest is [test]. The 1 x 4 rack does not fit beside a
    // step in the middle of a face (7 inner tiles), so the south step stands one tile off the middle.
    objects: [
      { def: 'heart', x: 3, y: 3, turned: false },
      { def: 'firingStep', x: 4, y: 1, turned: false },
      { def: 'firingStep', x: 7, y: 4, turned: false },
      { def: 'firingStep', x: 5, y: 7, turned: false },
      { def: 'firingStep', x: 1, y: 4, turned: false },
      { def: 'gearRack', x: 1, y: 7, turned: false },
      { def: 'bed', x: 2, y: 2, turned: true },
      { def: 'bed', x: 4, y: 2, turned: true },
      { def: 'bed', x: 2, y: 3, turned: false },
      { def: 'stove', x: 2, y: 5, turned: false },
      { def: 'researchBench', x: 6, y: 2, turned: false },
      { def: 'workbench', x: 6, y: 4, turned: false },
      // Racks [director 2026-12-22]; their places are [test]: along the outer walls, off the corners, the steps
      // and the free side of the gear rack.
      { def: 'materialRack', x: 6, y: 1, turned: false },
      { def: 'materialRack', x: 7, y: 2, turned: false },
      { def: 'materialRack', x: 7, y: 3, turned: false },
      { def: 'freezerRack', x: 1, y: 5, turned: false },
    ],
    otters: [
      { name: 'otter.name.0', x: 5, y: 1 },
      { name: 'otter.name.1', x: 7, y: 5 },
      { name: 'otter.name.2', x: 3, y: 6 },
    ],
  },
  structures: {
    wall: { hp: 500, cost: 10, buildSeconds: 2 }, // [test] tuned with the bots (lab REF4: 300)
    door: { hp: 500, cost: 15, buildSeconds: 2 }, // a door is as strong as a wall [director]
    turret: { hp: 0, cost: 60, buildSeconds: 4 }, // [test]
    mortar: { hp: 0, cost: 200, buildSeconds: 6 }, // [test] tuned: below this, mortars alone beat every mix
  },
  weapons: {
    // Lab BASIC3 [test].
    turret: { fire: 'line', shotSeconds: 0.5, hitChance: 0.8, damage: 6.25, range: 10, minRange: 0, blast: 0, flightSeconds: 0, draw: 100 },
    // [director 2026-12-20]
    mortar: { fire: 'arc', shotSeconds: 4, hitChance: 1, damage: 15, range: 16, minRange: 3, blast: 1, flightSeconds: 1, draw: 200 },
    // Lab OTTER_GUN [test].
    otterGun: { fire: 'line', shotSeconds: 1, hitChance: 0.8, damage: 6.25, range: 8, minRange: 0, blast: 0, flightSeconds: 0, draw: 0 },
  },
  objects: {
    heart: { ...FURNITURE, w: 3, h: 3, blocksSight: true, movable: false },
    firingStep: { ...FURNITURE, w: 1, h: 1, blocksMove: false, buildable: true, cost: 10, buildSeconds: 2, firingStep: true },
    gearRack: { ...FURNITURE, w: 4, h: 1, gearRack: true },
    bed: { ...FURNITURE, w: 1, h: 2, bed: true },
    researchBench: { ...FURNITURE, w: 1, h: 2 },
    workbench: { ...FURNITURE, w: 1, h: 2 },
    stove: { ...FURNITURE, w: 1, h: 1 },
    // Scenery for now: they store nothing and draw no power, and anyone walks over them [test].
    materialRack: { ...FURNITURE, w: 1, h: 1, blocksMove: false },
    freezerRack: { ...FURNITURE, w: 1, h: 1, blocksMove: false },
  },
  terrain: {
    tallRock: { blocksMove: true, blocksSight: true },
  },
  rocks: {
    def: 'tallRock',
    clearance: 3,
    rings: [
      { from: 4, to: 9, groups: 4 },
      { from: 10, to: 18, groups: 7 },
      { from: 19, to: 40, groups: 14 },
    ],
    minTiles: 1,
    maxTiles: 4,
  },
  monsters: {
    shard: { hp: 50, speed: 3, slowMax: 0.15, wallDamage: 10, otterDamage: 10, strikeSeconds: 1, windupSeconds: 0.3 },
  },
  // [test] tuned with the bots of tools/selfplay.ts (the brief's first guess: 6, 10, 16, 26, 40).
  raids: [
    { monster: 'shard', count: 8, reward: 60 },
    { monster: 'shard', count: 14, reward: 80 },
    { monster: 'shard', count: 22, reward: 100 },
    { monster: 'shard', count: 40, reward: 150 },
    { monster: 'shard', count: 60, reward: 0 },
  ],
  alarm: { seconds: 30, halfArcCosSquared: 0.75 /* 30 degrees */, startDelayMaxSeconds: 8 },
  push: { rows: [3, 5], cap: 3 }, // cap [director]
  breach: { certain: 2, zero: 10 }, // [director]
  power: {
    output: 500, // [test]
    perLevel: 200, // [test]
    maxLevel: 5, // [test]
    upgradeCosts: [40, 50, 60, 70], // [test]
    standbyShare: 0.1, // [director 2026-12-22]
    holdSeconds: 1.5, // [test]
  },
  otter: {
    hp: 100,
    speed: 3, // [director]
    weapon: 'otterGun',
    swapSeconds: 4, // [director]
    recoveredShare: 0.6, // [test]
    bedSeconds: 8, // [test]
  },
  work: {
    repairRatio: 0.75, // [director]
    calmRepairFactor: 4, // [test] faster repairs between raids [director 2026-12-22]
    wreckRepairShare: 0.25, // [director]
    demolishRefund: 0.5, // [director]
    rubbleRefund: 0.25, // [director]
    demolishSeconds: 1, // [test]
    moveSeconds: 2, // [test]
  },
  door: { closeSeconds: 0.6 }, // [director]
};
