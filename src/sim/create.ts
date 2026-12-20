import type { SimDefinition } from '../core/types';
import { buildMapDerived } from './map/derive';
import { emptyMap } from './map/edit';
import type { GameState } from './types';

/** The state a new run starts in. */
export const initialState: SimDefinition['initialState'] = (): GameState => ({
  journey: { drive: 'cruise', distance: 0, zone: 0 },
  combat: false,
  map: emptyMap(),
});

/** Builds the derived data of a world from scratch (engine hook, see SimDefinition.derive). */
export const deriveGame: SimDefinition['derive'] = (world, config) => ({
  map: buildMapDerived(world.state.map, config),
});
