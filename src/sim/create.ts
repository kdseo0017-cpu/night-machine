import type { SimDefinition } from '../core/types';
import { buildBattleDerived } from './battle/derive';
import { setUpBattle } from './battle/setup';
import { buildMapDerived } from './map/derive';
import { emptyMap } from './map/edit';
import type { GameState } from './types';

/** The state a new run starts in. */
export const initialState: SimDefinition['initialState'] = (): GameState => ({
  journey: { drive: 'cruise', distance: 0, zone: 0 },
  combat: false,
  map: emptyMap(),
  battle: null,
});

/** The state the first playable starts in: a finished base, with rocks scattered from the seed. */
export const battleInitialState: SimDefinition['initialState'] = (ctx): GameState => ({
  ...initialState(ctx),
  ...setUpBattle(ctx.config, ctx.rng),
});

/** Builds the derived data of a world from scratch (engine hook, see SimDefinition.derive). */
export const deriveGame: SimDefinition['derive'] = (world, config) => ({
  map: buildMapDerived(world.state.map, config),
  battle: world.state.battle ? buildBattleDerived(world.state.map, world.state.battle, config) : null,
});
