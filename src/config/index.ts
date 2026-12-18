/**
 * Every balance number lives here (or in a file next to this one), never inline in systems.
 * Systems receive the config through the step context. Tests derive expected values from the config,
 * so tuning a number does not break unrelated tests.
 *
 * FOUNDATION STATE (2026-12-18): only engine-level settings and the demo journey exist. Game rules are
 * added layer by layer once the director answers the open questions (docs/OPEN_QUESTIONS.md).
 */

export interface GameConfig {
  /** Bumped whenever the meaning of saved state changes. Stored in saves and command logs. */
  version: number;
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
}

export const defaultConfig: GameConfig = {
  version: 1,
  tickRate: 30,
  journey: {
    length: 600,
    zoneLength: 300,
    speeds: { stop: 0, cruise: 0.5, flank: 0.95 },
  },
};
