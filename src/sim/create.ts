import type { SimDefinition } from '../core/types';
import type { GameState } from './types';

/** The state a new run starts in. */
export const initialState: SimDefinition['initialState'] = (): GameState => ({
  journey: { drive: 'cruise', distance: 0, zone: 0 },
  combat: false,
});
