/**
 * Turrets by the tiles they take. One of them stands in `map.mount` under its top-left tile, and all that is told of it
 * (aiming, orders, repairs) goes by that tile; a large gun takes a whole block of walls (`BuildingDef.w`, `h`).
 */
import type { TileIndex } from '../map/types';
import { mountOn, spanOf } from '../map/tiles';
import type { Building } from '../map/types';
import type { Board } from './battle';
import { gunEye } from './derive';
import type { Job } from './types';

/** The turret, or its wreck, that takes this tile. */
export function mountAt(g: Board, tile: TileIndex): (Building & { tile: TileIndex }) | null {
  const from = mountOn(g.map, g.config, tile);
  const mount = g.map.mount[String(from)];
  return mount ? { ...mount, tile: from } : null;
}

/** The tiles that a turret of this kind takes from its top-left one. */
export function mountTiles(g: Board, def: string, tile: TileIndex): TileIndex[] {
  return spanOf(g.map, g.config, def, tile);
}

/** The tiles that a move of a turret leaves, or none. */
export function leftBy(g: Board, j: Job): TileIndex[] {
  return j.kind === 'move' && j.layer === 'mount' ? mountTiles(g, j.def, j.from) : [];
}

/** The middle of a turret of this kind: from there its range counts, and its shots fly. Half tiles for one of an even size. */
export function middleOf(g: Board, def: string, tile: TileIndex): { x: number; y: number } {
  const { w = 1, h = 1 } = g.config.buildings[def] ?? {};
  return { x: (tile % g.d.width) + (w - 1) / 2, y: Math.floor(tile / g.d.width) + (h - 1) / 2 };
}

/** The middle and the eyes of the turret whose top-left tile this is; of a bare tile its own. */
export function gunPlace(g: Board, tile: TileIndex): { x: number; y: number; eye: TileIndex } {
  const def = g.map.mount[String(tile)]?.def ?? '';
  return { ...middleOf(g, def, tile), eye: gunEye(g.d, g.config, def, tile) };
}
