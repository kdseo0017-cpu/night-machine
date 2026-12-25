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

import { battleNumbers, bigRaid, lastDay, type BattleConfig } from './battle';

export type * from './battle';
export { COLUMNS, MARKS } from './day';
export type * from './day';
export type * from './growth';
export type * from './research';
export { SKILLS } from './skills';
export type * from './skills';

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
  map: {
    /**
     * Largest width and largest height `debug.map` accepts (a guard against commands that would need
     * more memory than the machine has, not a game rule). Claude's choice 2026-12-20, docs/OPEN_QUESTIONS.md.
     */
    maxSide: number;
  };
}

export const defaultConfig: GameConfig = {
  // Reserved: 19 for the growing base, 20 for the defences, 21 for skills and food (build 3, stages 2 to 4).
  version: 21,
  scenario: 'foundation',
  tickRate: 30,
  journey: {
    length: 600,
    zoneLength: 300,
    speeds: { stop: 0, cruise: 0.5, flank: 0.95 },
  },
  // Director decisions 2026-12-19 (docs/DECISIONS.md, "Turrets, walls, doors, wrecks"):
  buildings: {
    // One wall type for rooms and defense lines alike. Turrets are built on top of walls.
    wall: { layer: 'base', blocksMove: true, blocksSight: true, roomBoundary: true, door: false, mountable: true },
    // Otters pass a door they may open; closed doors block sight, open doors do not. Doors cannot hold a turret.
    door: { layer: 'base', blocksMove: false, blocksSight: true, roomBoundary: true, door: true, mountable: false },
    // Sits on a wall; the wall under it already blocks movement and sight.
    turret: { layer: 'mount', blocksMove: false, blocksSight: false, roomBoundary: false, door: false, mountable: false },
    // Every turret kind stands on walls only (director 2026-12-20).
    mortar: { layer: 'mount', blocksMove: false, blocksSight: false, roomBoundary: false, door: false, mountable: false },
    flame: { layer: 'mount', blocksMove: false, blocksSight: false, roomBoundary: false, door: false, mountable: false },
  },
  battle: battleNumbers,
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
} satisfies Record<string, GameConfig>;

export type StartId = keyof typeof START_CONFIGS;
