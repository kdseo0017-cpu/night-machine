/**
 * Power (director 2026-12-20): with the lever down the generator feeds the turrets. When they draw more than it
 * gives, every turret slows down by the same ratio.
 */
import type { GameConfig } from '../../config';
import type { GameState } from '../types';

export interface PowerReading {
  /** Generator output and turret draw, in basic turrets. */
  output: number;
  draw: number;
  /** Speed of every turret in thousandths, at most 1000. */
  ratio: number;
}

export function powerRatio(state: GameState, config: GameConfig): PowerReading {
  const { power, weapons } = config.battle;
  const output = power.output + (state.battle?.powerLevel ?? 0) * power.perLevel;
  let draw = 0;
  for (const mount of Object.values(state.map.mount)) if (!mount.wrecked) draw += weapons[mount.def]?.draw ?? 0;
  return { output, draw, ratio: draw <= output ? 1000 : Math.floor((output * 1000) / draw) };
}

/** Materials the next generator level costs, or null at the top. */
export function upgradeCost(config: GameConfig, level: number): number | null {
  const { maxLevel, upgradeCosts } = config.battle.power;
  if (level >= maxLevel) return null;
  return upgradeCosts[Math.min(level, upgradeCosts.length - 1)] ?? 0;
}
