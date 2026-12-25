/** Crops: when there is something to do on a tile, sowing, harvesting and growing (docs/design/otters-day.md, 8). */
import type { TileIndex } from '../map/types';
import { ticks, type Battle, type Board } from './battle';
import { onHand } from './food';
import { change, putDown, room, spread } from './goods';

/** Raw crops that are wanted: the player's number, or so many for each otter. */
export function cropGoal(g: Board): number {
  return g.b.cropLimit >= 0 ? g.b.cropLimit : g.cfg.day.cropLimit.perOtter * g.b.otters.length;
}

export function isRipe(g: Board, tile: TileIndex): boolean {
  const crop = g.b.crops[String(tile)];
  return crop !== undefined && crop.sown && crop.grown >= (g.cfg.day.crops[crop.def]?.hours ?? 0);
}

/** Is there something to do on a crop tile: sow, or harvest while more is wanted and finds room? */
export function cropCalls(g: Board, tile: TileIndex): boolean {
  const crop = g.b.crops[String(tile)];
  const def = crop && g.cfg.day.crops[crop.def];
  if (!crop || !def) return false;
  if (!crop.sown) return true;
  if (!isRipe(g, tile)) return false;
  if (crop.work > 0) return true;
  // What others are about to harvest counts as well.
  const coming = g.b.otters.reduce((sum, o) => sum + (o.plot >= 0 && o.plot !== tile && isRipe(g, o.plot) ? (g.cfg.day.crops[g.b.crops[String(o.plot)]?.def ?? '']?.yield ?? 0) : 0), 0);
  if (onHand(g, def.item) + coming >= cropGoal(g)) return false;
  let fits = 0;
  for (const t of spread(g, tile)) {
    fits += room(g, { at: 'tile', id: t }, def.item);
    if (fits >= def.yield) return true;
  }
  return false;
}

/** One tick of sowing or harvesting. True when the tile is done. */
export function tendCrop(g: Battle, tile: TileIndex, speed: number): boolean {
  const crop = g.b.crops[String(tile)];
  const def = crop && g.cfg.day.crops[crop.def];
  if (!crop || !def) return true;
  crop.work += speed;
  if (crop.work < ticks(g.config, crop.sown ? def.harvestSeconds : def.sowSeconds)) return false;
  crop.work = 0;
  const harvested = crop.sown;
  crop.sown = !harvested;
  crop.grown = 0;
  if (harvested) {
    // On its own tile first, then where it fits, like everything that is put down.
    putDown(g, tile, { [def.item]: def.yield });
    change(g.b.made, def.item, def.yield);
  }
  g.ctx.emit({ type: 'crop.done', tile, def: crop.def, harvested });
  return true;
}

/** One hour of growing, on the colony clock. */
export function growCrops(g: Battle): void {
  const { b, cfg } = g;
  for (const key of Object.keys(b.crops)) {
    const crop = b.crops[key];
    const def = crop && cfg.day.crops[crop.def];
    if (crop?.sown && def && crop.grown < def.hours) crop.grown++;
  }
}
