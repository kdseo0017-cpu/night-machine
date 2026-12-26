/**
 * Power for the turrets [director 2026-12-26]: the generator always runs at full output. With the lever down all of it is
 * theirs; with the lever up the home takes what it uses first, and they have the rest. It goes to the most urgent of those
 * with a target; each is either on at full speed or off. Nothing slows down, and one without a target draws nothing.
 */
import type { GameConfig } from '../../config';
import type { Building, TileIndex } from '../map/types';
import type { Board } from './battle';
import { homePower } from './devices';
import { outputOf } from './tier';

export interface PowerReading {
  /** What the generator gives now, and what the home uses of it. */
  output: number;
  home: number;
  /** What the turrets may have. */
  spare: number;
}

/** What one turret of a kind draws while it is on, in kW. */
export function turretDraw(config: GameConfig, def: string): number {
  return config.battle.weapons[def]?.draw ?? 0;
}

export function readPower(g: Board): PowerReading {
  const output = outputOf(g);
  if (g.b.leverDown) return { output, home: 0, spare: output };
  const { cooling, growing, demand } = homePower(g);
  const home = Math.min(output, cooling + growing + demand);
  return { output, home, spare: output - home };
}

/** Where the turrets' power goes now: those that are on, and what nobody uses. */
export function powerUse(g: Board): PowerReading & { on: { tile: TileIndex; def: string; draw: number }[]; left: number } {
  const reading = readPower(g);
  const { aiming } = g.b;
  const on = Object.keys(aiming).flatMap((key) => {
    const def = g.map.mount[key]?.def;
    return def !== undefined && (aiming[key]?.onSince ?? -1) >= 0 ? [{ tile: Number(key), def, draw: turretDraw(g.config, def) }] : [];
  });
  return { ...reading, on, left: Math.max(0, reading.spare - on.reduce((sum, x) => sum + x.draw, 0)) };
}

/** A turret with a target asks for power to fire. */
export interface PowerClaim {
  tile: TileIndex;
  /** What it needs while it is on. */
  draw: number;
  /** Still inside its hold time. */
  held: boolean;
  /** Squared distance to the outer walls from what it would hit, the nearest of it. */
  away: number;
  /** Damage it would do in a second for its power, in whole numbers. */
  worth: number;
}

/** What so much damage a second is worth to a turret that needs so much power. Whole, so that all browsers agree. */
export function worthOf(damage: number, draw: number): number {
  return draw > 0 ? Math.round((1000 * damage) / draw) : 0;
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
    if (c.draw > left) continue;
    left -= c.draw;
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
  const working = Object.entries(mounts).filter(([, m]) => !m.wrecked).map(([key, m]) => ({ tile: Number(key), draw: turretDraw(config, m.def) }));
  return { can: givePower(output, working.map(({ tile, draw }) => ({ tile, draw, held: false, away: 0, worth: draw }))).size, all: working.length };
}
