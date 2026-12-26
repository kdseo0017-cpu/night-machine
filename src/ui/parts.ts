/** A turret and the wall it stands on are two things at one place: each is chosen by itself, and has its own card and plans. */
import type { Board } from '../sim/battle/battle';
import { leftBy, middleOf, mountAt, mountTiles } from '../sim/battle/mounts';
import { jobTiles } from '../sim/battle/placement';
import { isRaise } from '../sim/battle/raise';
import type { Job } from '../sim/battle/types';
import { isWaiting, planOnTile } from '../sim/battle/waiting';

const goesTo = (board: Board, j: Job, tile: number): boolean => jobTiles(board, j).includes(tile);

/** The plans for the turret on a tile (also to take it from here), or for the wall under it. */
const plansOf = (board: Board, tile: number, under: boolean): Job[] =>
  board.b.jobs.filter((j) => (under ? j.layer === 'base' && j.tile === tile : j.layer === 'mount' && (goesTo(board, j, tile) || leftBy(board, j).includes(tile))));

/** Is there a turret on this tile, or one planned, or its wreck? */
export const hasTurret = (board: Board, tile: number): boolean => mountAt(board, tile) !== null || plansOf(board, tile, false).length > 0;

/** The tile that stands for the turret on a tile, or for the one planned there: a large one takes several, and goes by its top-left one. -1 = there is none. */
export function turretHome(board: Board, tile: number): number {
  const mount = mountAt(board, tile);
  if (mount) return mount.tile;
  const [plan] = plansOf(board, tile, false);
  return !plan ? -1 : goesTo(board, plan, tile) ? plan.tile : plan.from;
}

/** The middle of the turret that a tile stands for, and how many tiles it is wide: a small one is drawn as 1. */
export function turretSpot(board: Board, tile: number, def = board.map.mount[String(tile)]?.def ?? ''): { x: number; y: number; size: number } {
  const { x, y } = middleOf(board, def, tile);
  const { w = 1, h = 1 } = board.config.buildings[def] ?? {};
  return { x: x + 0.5, y: y + 0.5, size: Math.min(w, h) };
}

/** All tiles of the turret that a tile stands for; of a bare tile itself. */
export const turretTiles = (board: Board, tile: number): number[] => mountTiles(board, board.map.mount[String(tile)]?.def ?? '', tile);

/** Does a wall that carries turrets stand on this tile, or is one planned? */
export function carriesTurret({ config, map, b }: Board, tile: number): boolean {
  const carries = (def = ''): boolean => config.buildings[def]?.mountable === true;
  const base = map.base[String(tile)];
  return (carries(base?.def) && base?.wrecked === false) || b.jobs.some((j) => j.layer === 'base' && j.kind !== 'demolish' && j.tile === tile && carries(j.def));
}

/** Is there a wall or door under that turret, or one planned? */
export const hasWallUnder = (board: Board, tile: number): boolean => hasTurret(board, tile) && (board.map.base[String(tile)] !== undefined || plansOf(board, tile, true).length > 0);

/** What is planned for the turret on a tile, or with `under` for the wall it stands on: a plan that waits before what it waits for, a raise before the mending. */
export function planOfPart(board: Board, tile: number, under: boolean): Job | undefined {
  const all = plansOf(board, tile, under);
  return all.find((j) => isRaise(board.map, j)) ?? all.find((j) => goesTo(board, j, tile) && isWaiting(board, j)) ?? all.find((j) => goesTo(board, j, tile)) ?? all[0];
}

/** What is planned on a tile. Where a turret stands on a wall its own plan comes first; `under` = that of the wall. */
export function planHere(board: Board, tile: number, under = false): Job | undefined {
  if (!hasTurret(board, tile)) return planOnTile(board, tile);
  return [under, !under].map((x) => planOfPart(board, tile, x)).find((j) => j !== undefined && goesTo(board, j, tile));
}

/** What the turret on a tile is, or with `under` the wall below it: what stands there, else what is to come. */
export const partDef = (board: Board, tile: number, under: boolean): string => (under ? board.map.base[String(tile)] : mountAt(board, tile))?.def ?? planOfPart(board, tile, under)?.def ?? '';
