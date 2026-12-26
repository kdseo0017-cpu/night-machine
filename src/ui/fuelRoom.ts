/** Room for the fuel that the dark takes: it runs out before the pumping does (docs/DECISIONS.md, 2026-12-26). */
import type { Board } from '../sim/battle/battle';
import { heldFuel, tanksOf } from '../sim/battle/devices';
import { objectDef } from '../sim/battle/derive';
import { amountOf, volumeOf } from '../sim/battle/goods';
import { tierOf } from '../sim/battle/tier';

/** The tank that a player builds for it. */
const TANK = 'fuelTank';

/** Can this generator burn it? What is no fuel at all can be burnt by none. */
export const burnable = (board: Board, item: string): boolean => (board.cfg.items[item]?.fuel ?? 0) > 0 && tierOf(board).fuels.includes(item);

/** A fuel that this generator cannot burn. */
export const useless = (board: Board, item: string): boolean => (board.cfg.items[item]?.fuel ?? 0) > 0 && !burnable(board, item);

export interface FuelRoom {
  /** Raw fuel that the generator and the tanks hold when they are full, with what lies in them now left there. */
  room: number;
  /** Tanks still to be built so that `needed` fits in. What lies on the floor needs no room any more. */
  tanks: number;
}

/** `needed` and `aboard` in pieces of raw fuel. */
export function fuelRoom(board: Board, needed: number, aboard: number): FuelRoom {
  const { cfg } = board;
  const raw = cfg.items[cfg.fuel.item];
  /** How much raw fuel goes into so much volume. */
  const fits = (volume: number): number => Math.floor(volume / (raw?.volume ?? 1)) * (raw?.fuel ?? 1);
  let [room, held] = [cfg.fuel.capacity, heldFuel(board)];
  for (const tank of tanksOf(board)) {
    // Refined fuel takes less room for its worth; what this generator cannot burn is only in the way.
    const good = Object.keys(tank.holds).filter((item) => burnable(board, item)).reduce((sum, item) => sum + amountOf(tank.holds, item) * (cfg.items[item]?.fuel ?? 0), 0);
    held += good;
    room += good + fits(objectDef(cfg, tank).tankVolume - volumeOf(cfg, tank.holds));
  }
  const beside = Math.max(0, aboard - held);
  return { room, tanks: Math.max(0, Math.ceil((needed - beside - room) / Math.max(1, fits(cfg.objects[TANK]?.tankVolume ?? 0)))) };
}
