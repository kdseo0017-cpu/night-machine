/**
 * Power (director 2026-12-22): with the lever down every working turret draws a small standby share all the time, and
 * the rest only while it fires. What the generator gives beyond the standby goes to the most urgent turrets; each is
 * either on at full speed or off. Nothing slows down.
 */
import type { GameConfig } from '../../config';
import type { TileIndex } from '../map/types';
import type { GameState } from '../types';

/** Power is added up in thousandths of a basic turret, as whole numbers. */
const FINE = 1000;

export interface PowerReading {
  /** In basic turrets: what the generator gives, and what all working turrets draw without firing. */
  output: number;
  standby: number;
  /** Thousandths of a basic turret left for firing. */
  spare: number;
}

/** What one turret of a kind draws, in thousandths of a basic turret: all the time, and on top of it to fire. */
export function turretDraw(config: GameConfig, def: string): { standby: number; firing: number } {
  const full = Math.round((config.battle.weapons[def]?.draw ?? 0) * FINE);
  const standby = Math.round(full * config.battle.power.standbyShare);
  return { standby, firing: full - standby };
}

export function readPower(state: GameState, config: GameConfig): PowerReading {
  const { power } = config.battle;
  const output = power.output + (state.battle?.powerLevel ?? 0) * power.perLevel;
  let standby = 0;
  for (const mount of Object.values(state.map.mount)) if (!mount.wrecked) standby += turretDraw(config, mount.def).standby;
  return { output, standby: standby / FINE, spare: Math.max(0, Math.round(output * FINE) - standby) };
}

/** A turret with a target asks for power to fire. */
export interface PowerClaim {
  tile: TileIndex;
  /** Thousandths of a basic turret. */
  firing: number;
  /** Still inside its hold time. */
  held: boolean;
  /** Squared distance from its target to the outer walls. */
  away: number;
}

/** Puts the claims in order, the most urgent first, and returns the tiles of those that fit into `spare`. */
export function givePower(spare: number, claims: PowerClaim[]): Set<TileIndex> {
  claims.sort((p, q) => Number(q.held) - Number(p.held) || p.away - q.away || p.tile - q.tile);
  const on = new Set<TileIndex>();
  let left = spare;
  for (const c of claims) {
    if (c.firing > left) continue;
    left -= c.firing;
    on.add(c.tile);
  }
  return on;
}

/** Materials the next generator level costs, or null at the top. */
export function upgradeCost(config: GameConfig, level: number): number | null {
  const { maxLevel, upgradeCosts } = config.battle.power;
  if (level >= maxLevel) return null;
  return upgradeCosts[Math.min(level, upgradeCosts.length - 1)] ?? 0;
}
