import { defaultConfig, type GameConfig } from '../config';
import { createSim } from '../core/sim';
import type { Sim, System } from '../core/types';
import { battleSystem, colonySystem } from './battle/system';
import { handlers } from './commands';
import { battleInitialState, deriveGame, initialState } from './create';
import { journeySystem } from './systems/journey';

/** Systems run in exactly this order every tick. Keep the order meaningful and documented. */
export const SYSTEMS: readonly System[] = [journeySystem];

/** Systems of build 1. */
export const BATTLE_SYSTEMS: readonly System[] = [colonySystem, battleSystem];

/** The game simulation. Pure: no DOM, no timers, no wall clock. */
export function createGameSim(config: GameConfig = defaultConfig): Sim {
  const battle = config.scenario === 'battle';
  return createSim({
    config,
    systems: battle ? BATTLE_SYSTEMS : SYSTEMS,
    handlers,
    initialState: battle ? battleInitialState : initialState,
    derive: deriveGame,
  });
}

export type * from './types';
