/** Room for the fuel that the dark takes: it runs out before the pumping does (docs/DECISIONS.md, 2026-12-26). */
import type { DeckObjectDef } from '../config';
import type { Board } from '../sim/battle/battle';
import { heldFuel, tanksOf } from '../sim/battle/devices';
import { footprint, objectDef } from '../sim/battle/derive';
import { amountOf, volumeOf } from '../sim/battle/goods';
import { tierOf } from '../sim/battle/tier';
import { onTheRoad } from '../sim/battle/ways';
import type { TileIndex } from '../sim/pathfinding/types';

/** The tank that a player builds for it. */
const TANK = 'fuelTank';

/** Can this generator burn it? What is no fuel at all can be burnt by none. */
export const burnable = (board: Board, item: string): boolean => (board.cfg.items[item]?.fuel ?? 0) > 0 && tierOf(board).fuels.includes(item);

/** A fuel that this generator cannot burn. */
export const useless = (board: Board, item: string): boolean => (board.cfg.items[item]?.fuel ?? 0) > 0 && !burnable(board, item);

export interface FuelRoom {
  /** Raw fuel that the generator and the tanks hold when they are full, with what lies in them now left there. */
  room: number;
  /** Tanks that lack so that `needed` fits in, and how many of them are planned already. What lies on the floor needs no room any more. */
  tanks: number;
  planned: number;
}

/** `needed` and `aboard` in pieces of raw fuel. */
export function fuelRoom(board: Board, needed: number, aboard: number): FuelRoom {
  const { cfg } = board;
  const raw = cfg.items[cfg.fuel.item];
  /** How much raw fuel goes into so much volume. */
  const fits = (volume: number): number => Math.floor(volume / (raw?.volume ?? 1)) * (raw?.fuel ?? 1);
  let [room, held] = [cfg.fuel.capacity, heldFuel(board)];
  /** On the road nobody gets to a tank that no way over the deck leads to. */
  const inReach = (def: DeckObjectDef, tile: TileIndex, turned: boolean): boolean => onTheRoad(board, footprint(def, tile, turned, board.d.width));
  for (const tank of tanksOf(board)) {
    if (!inReach(objectDef(cfg, tank), tank.tile, tank.turned)) continue;
    // Refined fuel takes less room for its worth; what this generator cannot burn is only in the way.
    const good = Object.keys(tank.holds).filter((item) => burnable(board, item)).reduce((sum, item) => sum + amountOf(tank.holds, item) * (cfg.items[item]?.fuel ?? 0), 0);
    held += good;
    room += good + fits(objectDef(cfg, tank).tankVolume - volumeOf(cfg, tank.holds));
  }
  const beside = Math.max(0, aboard - held);
  const tankDef = cfg.objects[TANK];
  const tanks = tankDef ? Math.max(0, Math.ceil((needed - beside - room) / Math.max(1, fits(tankDef.tankVolume)))) : 0;
  const plans = board.b.jobs.filter((j) => j.kind === 'build' && j.layer === 'object' && j.def === TANK && tankDef && inReach(tankDef, j.tile, j.turned));
  return { room, tanks, planned: Math.min(tanks, plans.length) };
}
