/**
 * The way out of a base that ran dry: the drive to the nearest fuel field (ops, 2026-12-26). A generator that is started
 * before there is fuel enough for it burns what the otters dig, and nothing is won.
 */
import type { Board } from '../sim/battle/battle';
import { fuelRate, readFuel, standingRate } from '../sim/battle/devices';
import { groundBefore, hungOn, onField } from '../sim/battle/rig';
import { inField, nearestField, type Field } from '../sim/battle/terrain';
import { lengthOf } from '../sim/battle/travel';
import { against } from './timeWords';

export interface WayOut {
  /** Raw fuel aboard, in whole pieces, and what the drive takes, the generator and some hours of standing included; null = no field is known. */
  have: number;
  need: number | null;
  /** It is time to start the generator again: the fuel suffices, or the rig hangs over a field already. */
  enough: boolean;
}

/** All tiles of a field, on the ground. */
export function tilesOf(f: Field): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const [x0, y0] = [Math.round((f.midX - f.w + 1) / 2), Math.round((f.midY - f.h + 1) / 2)];
  for (let x = x0; x < x0 + f.w; x++) for (let y = y0; y < y0 + f.h; y++) if (inField(f, x, y)) out.push({ x, y });
  return out;
}

/** Counted like the fuel for the dark (`fuelPlan`): in hours of driving, with folding as if the engine burnt fuel, and with the same hours to spare, so that the rig has power where it arrives. On top come the hours that the base may stand before it leaves. */
export function wayOut(board: Board): WayOut {
  const { b, cfg, d } = board;
  const rate = fuelRate(board);
  const { store, elsewhere } = readFuel(board);
  const aboard = (store + elsewhere) * rate;
  if (onField(board)) return { have: Math.floor(aboard), need: 0, enough: true };
  const field = nearestField(cfg, d.seed, b, d.box);
  if (!field) return { have: Math.floor(aboard), need: null, enough: false };
  const rig = hungOn(board)[0];
  const at = rig ? groundBefore(board, rig.o) : { x: b.travel.x + d.box.x + Math.floor(d.box.w / 2), y: b.travel.y + d.box.y + Math.floor(d.box.h / 2) };
  // As far as the machine drives until its rig hangs over the field.
  const seconds = cfg.travel.foldSeconds + Math.min(...tilesOf(field).map((tile) => lengthOf(tile.x - at.x, tile.y - at.y))) / 1000 / cfg.travel.speed;
  const { have, need } = against(aboard, (seconds / cfg.time.hourSeconds + cfg.era.spareHours) * rate + cfg.fuel.idleHours * standingRate(board));
  return { have, need, enough: have >= need };
}
