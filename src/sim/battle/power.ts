/**
 * Power (director 2026-12-22): with the lever down every working turret draws a small standby share all the time, and
 * the rest only while it fires. What the generator gives beyond the standby goes to the most urgent turrets; each is
 * either on at full speed or off. Nothing slows down.
 */
import type { GameConfig } from '../../config';
import type { Building, TileIndex } from '../map/types';
import type { GameState } from '../types';
import { outputOf } from './tier';

export interface PowerReading {
  /** What the generator gives, and what all working turrets draw without firing. */
  output: number;
  standby: number;
  /** Left for firing. */
  spare: number;
}

/** What one turret of a kind draws, in whole numbers: all the time, and on top of it to fire. */
export function turretDraw(config: GameConfig, def: string): { standby: number; firing: number } {
  const full = config.battle.weapons[def]?.draw ?? 0;
  const standby = Math.round(full * config.battle.power.standbyShare);
  return { standby, firing: full - standby };
}

export function readPower(state: GameState, config: GameConfig): PowerReading {
  const output = state.battle ? outputOf({ b: state.battle, cfg: config.battle }) : 0;
  let standby = 0;
  for (const mount of Object.values(state.map.mount)) if (!mount.wrecked) standby += turretDraw(config, mount.def).standby;
  return { output, standby, spare: Math.max(0, output - standby) };
}

/** Where the power to fire goes now: the turrets that are on, and what is left of it. */
export function powerUse(state: GameState, config: GameConfig): PowerReading & { on: { tile: TileIndex; def: string; firing: number }[]; left: number } {
  const reading = readPower(state, config);
  const { aiming = {} } = state.battle ?? {};
  const on = Object.keys(aiming).flatMap((key) => {
    const def = state.map.mount[key]?.def;
    return def !== undefined && (aiming[key]?.onSince ?? -1) >= 0 ? [{ tile: Number(key), def, firing: turretDraw(config, def).firing }] : [];
  });
  return { ...reading, on, left: Math.max(0, reading.spare - on.reduce((sum, x) => sum + x.firing, 0)) };
}

/** A turret with a target asks for power to fire. */
export interface PowerClaim {
  tile: TileIndex;
  /** What it needs on top of its standby. */
  firing: number;
  /** Still inside its hold time. */
  held: boolean;
  /** Squared distance to the outer walls from what it would hit, the nearest of it. */
  away: number;
  /** Damage it would do in a second for its power, in whole numbers. */
  worth: number;
}

/** What so much damage a second is worth to a turret that needs so much power to fire. Whole, so that all browsers agree. */
export function worthOf(damage: number, firing: number): number {
  return firing > 0 ? Math.round((1000 * damage) / firing) : 0;
}

/**
 * Puts the claims in order, the most urgent first, and returns the tiles of those that fit into `spare`: those that hold
 * on, then whose target is nearest to the walls [director], then who does the most damage for its power [ops, for testing].
 */
export function givePower(spare: number, claims: PowerClaim[]): Set<TileIndex> {
  claims.sort((p, q) => Number(q.held) - Number(p.held) || p.away - q.away || q.worth - p.worth || p.tile - q.tile);
  const on = new Set<TileIndex>();
  let left = spare;
  for (const c of claims) {
    if (c.firing > left) continue;
    left -= c.firing;
    on.add(c.tile);
  }
  return on;
}

/**
 * How many of these turrets can fire at the same moment when each has a target, and how many there are (director
 * 2026-12-25). For reading only. Handed out by `givePower`; who is the most urgent depends on the targets, so the ones
 * that need the most power are served first here: of several kinds a raid may let more fire, hardly ever fewer.
 */
export function atOnce(config: GameConfig, output: number, mounts: Readonly<Record<string, Building>>): { can: number; all: number } {
  const working = Object.entries(mounts).filter(([, m]) => !m.wrecked).map(([key, m]) => ({ tile: Number(key), ...turretDraw(config, m.def) }));
  const spare = Math.max(0, output - working.reduce((sum, x) => sum + x.standby, 0));
  return { can: givePower(spare, working.map(({ tile, firing }) => ({ tile, firing, held: false, away: 0, worth: firing }))).size, all: working.length };
}
