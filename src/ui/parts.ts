/** A turret and the wall it stands on are two things at one place: each is chosen by itself, and has its own card and plans. */
import type { Board } from '../sim/battle/battle';
import { isRaise } from '../sim/battle/raise';
import type { Job } from '../sim/battle/types';
import { isWaiting, planOnTile } from '../sim/battle/waiting';

/** The plans for the turret on a tile (also to take it from here), or for the wall under it. */
const plansOf = (board: Board, tile: number, under: boolean): Job[] =>
  board.b.jobs.filter((j) => (under ? j.layer === 'base' && j.tile === tile : j.layer === 'mount' && (j.tile === tile || (j.kind === 'move' && j.from === tile))));

/** Is there a turret on this tile, or one planned, or its wreck? */
export const hasTurret = (board: Board, tile: number): boolean => board.map.mount[String(tile)] !== undefined || plansOf(board, tile, false).length > 0;

/** Is there a wall or door under that turret, or one planned? */
export const hasWallUnder = (board: Board, tile: number): boolean => hasTurret(board, tile) && (board.map.base[String(tile)] !== undefined || plansOf(board, tile, true).length > 0);

/** What is planned for the turret on a tile, or with `under` for the wall it stands on: a plan that waits before what it waits for, a raise before the mending. */
export function planOfPart(board: Board, tile: number, under: boolean): Job | undefined {
  const all = plansOf(board, tile, under);
  return all.find((j) => isRaise(board.map, j)) ?? all.find((j) => j.tile === tile && isWaiting(board, j)) ?? all.find((j) => j.tile === tile) ?? all[0];
}

/** What is planned on a tile. Where a turret stands on a wall its own plan comes first; `under` = that of the wall. */
export function planHere(board: Board, tile: number, under = false): Job | undefined {
  if (!hasTurret(board, tile)) return planOnTile(board, tile);
  return [under, !under].map((x) => planOfPart(board, tile, x)).find((j) => j?.tile === tile);
}

/** What the turret on a tile is, or with `under` the wall below it: what stands there, else what is to come. */
export const partDef = (board: Board, tile: number, under: boolean): string => board.map[under ? 'base' : 'mount'][String(tile)]?.def ?? planOfPart(board, tile, under)?.def ?? '';
