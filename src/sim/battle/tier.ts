/** The tier of the generator: what it gives and how many modules it carries. Everything that asks for either asks here. */
import type { TierDef } from '../../config';
import type { Board } from './battle';

/** What these readings need of a board. */
type Tiered = Pick<Board, 'b' | 'cfg'>;

export function tierOf(g: Tiered): TierDef {
  return g.cfg.growth.tiers[0] as TierDef;
}

/** Generator output in the unit of `WeaponDef.draw`. */
export function outputOf(g: Tiered): number {
  return tierOf(g).output;
}

/** Modules the generator can carry, the first one included. */
export function moduleCap(g: Tiered): number {
  return tierOf(g).modules;
}
