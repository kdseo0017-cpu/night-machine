/**
 * How many turrets can fire together with what the generator gives (director, 2026-12-26). The two ends of the span come
 * from `givePower` (src/sim/battle/power.ts), with the turrets that need the most power served first, and those that need
 * the least; in a raid the targets decide, and it lies between. The examples are for reading only: the game does not
 * choose among them.
 */
import type { GameConfig } from '../config';
import { atOnce, givePower, turretDraw } from '../sim/battle/power';
import type { Building } from '../sim/map/types';
import { t } from './i18n';

type Mounts = Readonly<Record<string, Building>>;

export interface Span {
  least: number;
  most: number;
  /** All that work. */
  all: number;
}

export interface Together extends Span {
  /** What all draw standing by, and what is left of the output to fire with. */
  standby: number;
  spare: number;
}

export function together(config: GameConfig, output: number, mounts: Mounts): Together {
  const working = Object.entries(mounts).filter(([, m]) => !m.wrecked).map(([key, m]) => ({ tile: Number(key), ...turretDraw(config, m.def) }));
  const standby = working.reduce((sum, x) => sum + x.standby, 0);
  const spare = Math.max(0, output - standby);
  const { can, all } = atOnce(config, output, mounts);
  return { least: can, most: givePower(spare, working.map(({ tile, firing }) => ({ tile, firing, held: false, away: 0, worth: -firing }))).size, all, standby, spare };
}

/** So many of a kind. */
type Some = { def: string; count: number };

/** How many examples there are at most. */
const EXAMPLES = 3;

/**
 * Examples of turrets that fill the power left for firing, the kinds that need the most power first. Only sets to which no
 * further turret could be added are looked at, so none is part of another. Of each number of turrets the one that uses the
 * most power is taken; of more than three numbers the smallest, the middle and the largest. When all can fire, or there is
 * but one kind, there is nothing to show.
 */
export function examples(config: GameConfig, output: number, mounts: Mounts): Some[][] {
  const { spare, least, all } = together(config, output, mounts);
  const counts = new Map<string, number>();
  for (const m of Object.values(mounts)) if (!m.wrecked) counts.set(m.def, (counts.get(m.def) ?? 0) + 1);
  const kinds = [...counts].map(([def, count]) => ({ def, count, firing: turretDraw(config, def).firing })).sort((p, q) => q.firing - p.firing);
  if (least === all || kinds.length < 2) return [];
  /** By their number, the fullest set of so many. */
  const best = new Map<number, { used: number; of: Some[] }>();
  const add = (at: number, used: number, of: Some[]): void => {
    const kind = kinds[at];
    if (kind) {
      const fits = kind.firing > 0 ? Math.min(kind.count, Math.floor((spare - used) / kind.firing)) : kind.count;
      for (let count = fits; count >= 0; count--) add(at + 1, used + count * kind.firing, [...of, { def: kind.def, count }]);
      return;
    }
    if (kinds.some((k, i) => (of[i]?.count ?? 0) < k.count && used + k.firing <= spare)) return;
    const size = of.reduce((sum, x) => sum + x.count, 0);
    if (size > 0 && used > (best.get(size)?.used ?? -1)) best.set(size, { used, of: of.filter((x) => x.count > 0) });
  };
  add(0, 0, []);
  const sizes = [...best.keys()].sort((p, q) => p - q);
  const shown = sizes.length <= EXAMPLES ? sizes : [sizes[0], sizes[Math.floor((sizes.length - 1) / 2)], sizes.at(-1)];
  return shown.map((size) => best.get(size as number)?.of ?? []);
}

/** "3~5", or a single number. */
export const spanWords = ({ least, most }: Span): string => (least === most ? `${least}` : t('shares.span', { least, most }));
