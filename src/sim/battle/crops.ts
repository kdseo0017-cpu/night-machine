/**
 * Crops: when there is something to do on a tile, sowing, harvesting, growing, and the lamps
 * over those that need them (docs/design/otters-day.md, 8 and 17).
 */
import type { CommandResult } from '../../core/types';
import type { TileIndex } from '../map/types';
import { ticks, type Battle, type Board } from './battle';
import { hourTicks } from './calendar';
import { fromHeart, homePower } from './devices';
import { onHand } from './food';
import { change, putDown, room, spread } from './goods';
import { leaveWork } from './jobs';
import type { Crop } from './types';

/** What is as good as done, against the rounding of many small steps. */
const EDGE = 1e-6;

/** A rack nothing grows in yet. Its lamps, if it has any, are on. */
export function newCrop(def: string): Crop {
  return { def, sown: false, grown: 0, work: 0, peak: 0, on: true };
}

/** What `cropLimits` and the command for it say instead of a number: go by the number of otters, or harvest without end. */
export const CROP_LIMIT = { crew: -1, endless: -2 } as const;

/** How much of a raw crop is wanted: the player's number, so many for each otter, or no end of it. */
export function cropGoal(g: Board, def: string): number {
  if (g.b.cropLimits[def] === CROP_LIMIT.endless) return Infinity;
  return g.b.cropLimits[def] ?? (g.cfg.day.crops[def]?.perOtter ?? 0) * g.b.otters.length;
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
  const coming = g.b.otters.reduce((sum, o) => sum + (o.plot >= 0 && o.plot !== tile && g.b.crops[String(o.plot)]?.def === crop.def && isRipe(g, o.plot) ? def.yield : 0), 0);
  if (onHand(g, def.item) + coming >= cropGoal(g, crop.def)) return false;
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
  crop.grown = crop.peak = 0;
  if (harvested) {
    // On its own tile first, then where it fits, like everything that is put down.
    putDown(g, tile, { [def.item]: def.yield });
    change(g.b.made, def.item, def.yield);
  }
  g.ctx.emit({ type: 'crop.done', tile, def: crop.def, harvested });
  return true;
}

/** One hour of growing for what needs no lamps, on the colony clock. */
export function growCrops(g: Battle): void {
  const { b, cfg } = g;
  for (const key of Object.keys(b.crops)) {
    const crop = b.crops[key];
    const def = crop && cfg.day.crops[crop.def];
    if (crop?.sown && def && def.draw === 0 && crop.grown < def.hours) crop.peak = ++crop.grown;
  }
}

/**
 * One tick under the lamps, on the colony clock: what is lit grows, and what is not withers, ripe or not, back to nothing.
 * It never dies (docs/design/otters-day.md, 17.2 and 17.3).
 */
export function lightCrops(g: Battle): void {
  const { b, cfg } = g;
  const hour = hourTicks(g.config);
  let lit: Set<TileIndex> | null = null;
  for (const key of Object.keys(b.crops)) {
    const crop = b.crops[key];
    const def = crop && cfg.day.crops[crop.def];
    if (!crop?.sown || !def || def.draw === 0) continue;
    const tile = Number(key);
    const ripe = isRipe(g, tile);
    lit ??= homePower(g).lit;
    const next = crop.grown + (lit.has(tile) ? 1 : -def.wither) / hour;
    crop.grown = next < EDGE ? 0 : next > def.hours - EDGE ? def.hours : next;
    crop.peak = Math.max(crop.peak, crop.grown);
    if (!ripe || isRipe(g, tile)) continue;
    // No longer ripe: whoever harvests it stops, and what was cut is not done.
    crop.work = 0;
    for (const o of b.otters) if (o.plot === tile) leaveWork(g, o);
  }
}

/** What the lamps that are switched on would take, whether they get it or not. */
export function cropDraw(g: Board): number {
  return Object.values(g.b.crops).reduce((sum, crop) => sum + (crop.on ? (g.cfg.day.crops[crop.def]?.draw ?? 0) : 0), 0);
}

/** Which crops get light from what engine and freezer racks leave: the farthest from the generator go without first. */
export function cropPower(g: Board, left: number): { growing: number; lit: Set<TileIndex> } {
  const out = { growing: 0, lit: new Set<TileIndex>() };
  const lamps = Object.entries(g.b.crops).flatMap(([key, crop]) => {
    const draw = g.cfg.day.crops[crop.def]?.draw ?? 0;
    return crop.on && draw > 0 ? [{ tile: Number(key), draw }] : [];
  });
  if (lamps.length === 0) return out;
  const far = fromHeart(g);
  for (const { tile, draw } of lamps.sort((p, q) => far(p.tile) - far(q.tile) || p.tile - q.tile)) {
    if (out.growing + draw > left) continue;
    out.growing += draw;
    out.lit.add(tile);
  }
  return out;
}

/** Lamps on or off over all of these tiles, or over none of them. */
export function switchCrops(g: Battle, tiles: readonly TileIndex[], on: boolean): CommandResult {
  const crops = tiles.map((t) => g.b.crops[String(t)]);
  if (!crops.every((crop) => crop && (g.cfg.day.crops[crop.def]?.draw ?? 0) > 0)) return { ok: false, reason: 'noCrop' };
  if (crops.every((crop) => crop?.on === on)) return { ok: false, reason: 'unchanged' };
  for (const crop of crops) if (crop) crop.on = on;
  return { ok: true };
}
