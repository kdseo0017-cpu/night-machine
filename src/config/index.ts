/**
 * Every balance number lives here (or in a file next to this one), never inline in systems.
 * Systems receive the config through the step context. Tests derive expected values from the config,
 * so tuning a number does not break unrelated tests.
 *
 * FOUNDATION STATE (2026-12-18): only engine-level settings and the demo journey exist. Game rules are
 * added layer by layer once the director answers the open questions (docs/OPEN_QUESTIONS.md).
 * 2026-12-22: the numbers of build 1 live in ./battle.ts.
 * 2026-12-19: building records for the base grid (walls, doors, turrets). Properties only, no numbers:
 * health, costs and work amounts are not decided yet.
 */

import { battleNumbers, bigRaid, dayBefore, lastDay, type BattleConfig } from './battle';
import { crewTables } from './crew';
import { wallBuildings } from './walls';

export type * from './battle';
export { COLUMNS, MARKS } from './day';
export type * from './day';
export type * from './growth';
export type * from './rescue';
export type * from './research';
export type * from './walls';
export type * from './wounds';
export { SKILLS } from './skills';
export type * from './skills';
export { crewNumbers, crewTables, FURS, JOBS, MARKINGS, OTTER_NAMES, PATCHES } from './crew';
export type * from './crew';

/**
 * A building content record. Systems read these properties, never the record's id. The rules apply only
 * while the building is intact: a wrecked building is passable, blocks no sight and is no room boundary.
 */
export interface BuildingDef {
  /** 'base' takes the tile; 'mount' attaches on top of a base building whose def is `mountable`. */
  layer: 'base' | 'mount';
  /** Walkers cannot enter the tile. */
  blocksMove: boolean;
  /** Blocks sight. A door blocks sight only while closed. */
  blocksSight: boolean;
  /** The tile is part of a room's wall: rooms do not extend across it. */
  roomBoundary: boolean;
  /** Has door state (open/closed, locked). Only 'base' buildings can be doors. */
  door: boolean;
  /** A 'mount' building may be attached on top of it. */
  mountable: boolean;
  /**
   * Tiles it takes, from its top-left one to the right and down. Only a 'mount' may take more than one: it stands on a whole
   * block of mountable buildings, and falls with any of them. A 'mount' itself blocks nothing, the walls under it do.
   */
  w: number;
  h: number;
}

export interface GameConfig {
  /** Bumped whenever the meaning of saved state changes. Stored in saves and command logs. */
  version: number;
  /**
   * What a new run starts as. 'foundation' = the engine's demo journey with an empty map; 'battle' = build 1
   * (dig, hold out, run through the dark era). Part of the config hash, so a log never replays in the other scenario.
   */
  scenario: 'foundation' | 'battle';
  /** Simulation ticks per second of game time. Fixed; never derive it from the frame rate. */
  tickRate: number;
  journey: {
    /** Total length of the journey in tiles. Reaching it wins the run. */
    length: number;
    /** Length of one zone in tiles. */
    zoneLength: number;
    /** Tiles per second at each drive setting. */
    speeds: { stop: number; cruise: number; flank: number };
  };
  /** Building content by id. */
  buildings: Record<string, BuildingDef>;
  battle: BattleConfig;
  /** What otters are drawn by (./crew.ts). Here so that it is part of the hash; the draw reads the tables themselves. */
  crew: typeof crewTables;
  map: {
    /**
     * Largest width and largest height `debug.map` accepts (a guard against commands that would need
     * more memory than the machine has, not a game rule). Claude's choice 2026-12-20, docs/OPEN_QUESTIONS.md.
     */
    maxSide: number;
  };
}

export const defaultConfig: GameConfig = {
  // Build 3: stage 2, the growing base, wrote 19; stage 3, the defences, 20; stage 4, skills and food, 21; all together 22. Build 4: chosen otters 26, wounds and care 27, the rescue of a fourth otter 28; where a monster strikes 29; the fronts of machines 30; monsters gather at a long side 31; otters told whom to shoot at 32; no goods on what is built 33; the otters' gun a basic turret's 34; the time to an otter's next shot has parts of a tick 35; nothing is taken down for a plan 36; flame turrets pointed at the ground 37; crops ordered to be harvested now, and a rack for a crop planned over another 38. The 14th file: fuel makes the power, a generator that can stop, one clock 39; fighting on the move, shells that stay with the ground 40; bare ground marked for digging 41; the otters' shockwave launcher taken out 42; a crop to be harvested now goes before other work 43. The 15th file: guns that stand on a block of walls, the autocannon 44. The file for the morning of the 27th: turrets have a store of ammunition 46. After it: bare ground is dug after all other work of the same mark 47; rounds are held back only for a turret that is sure to come and lie behind the walls first 48.
  version: 48,
  scenario: 'foundation',
  tickRate: 30,
  journey: {
    length: 600,
    zoneLength: 300,
    speeds: { stop: 0, cruise: 0.5, flank: 0.95 },
  },
  // Director decisions 2026-12-19 (docs/DECISIONS.md, "Turrets, walls, doors, wrecks"):
  buildings: {
    ...wallBuildings,
    // Sits on a wall; the wall under it already blocks movement and sight.
    turret: { layer: 'mount', blocksMove: false, blocksSight: false, roomBoundary: false, door: false, mountable: false, w: 1, h: 1 },
    // Every turret kind stands on walls only (director 2026-12-20).
    mortar: { layer: 'mount', blocksMove: false, blocksSight: false, roomBoundary: false, door: false, mountable: false, w: 1, h: 1 },
    flame: { layer: 'mount', blocksMove: false, blocksSight: false, roomBoundary: false, door: false, mountable: false, w: 1, h: 1 },
    // On a block of 2 by 2 walls [director 2026-12-26].
    autocannon: { layer: 'mount', blocksMove: false, blocksSight: false, roomBoundary: false, door: false, mountable: false, w: 2, h: 2 },
  },
  battle: battleNumbers,
  crew: crewTables,
  map: {
    // Claude's choice (docs/OPEN_QUESTIONS.md, CMD-R1): 5x the side of the 200 x 200 benchmark map.
    maxSide: 1000,
  },
};

/** Build 1, from the beginning (director 2026-12-22). */
export const battleConfig: GameConfig = { ...defaultConfig, scenario: 'battle' };

/** The ways to start. The start is part of the config, so a record or a save always knows which one it was. */
export const START_CONFIGS = {
  beginning: battleConfig,
  lastDay: { ...battleConfig, battle: { ...battleNumbers, start: lastDay } },
  bigRaid: { ...battleConfig, battle: { ...battleNumbers, start: bigRaid } },
  dayBefore: { ...battleConfig, battle: { ...battleNumbers, start: dayBefore } },
} satisfies Record<string, GameConfig>;

export type StartId = keyof typeof START_CONFIGS;
