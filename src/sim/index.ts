import { defaultConfig, type GameConfig } from '../config';
import { createSim } from '../core/sim';
import type { Sim, System } from '../core/types';
import { handlers } from './commands';
import { deriveGame, initialState } from './create';
import { journeySystem } from './systems/journey';

/** Systems run in exactly this order every tick. Keep the order meaningful and documented. */
export const SYSTEMS: readonly System[] = [journeySystem];

/** The game simulation. Pure: no DOM, no timers, no wall clock. */
export function createGameSim(config: GameConfig = defaultConfig): Sim {
  return createSim({ config, systems: SYSTEMS, handlers, initialState, derive: deriveGame });
}

export type * from './types';
