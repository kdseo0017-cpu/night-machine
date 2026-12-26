/**
 * Goods that lie where something is to be built are carried away first [director 2026-12-26]: docs/design/work-goods-building.md,
 * 8.24. It is a part of building: whoever comes to build does it, and whoever hauls may. Only what the building itself
 * will store may stay, when there is no other room, so that a full floor never prevents the rack that would relieve it.
 */
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { objectDef } from './derive';
import { amountOf, available, kindsIn, objectAt, rackAt, room, spread, volumeOf } from './goods';
import { newAccepts } from './jobs';
import { fronts, jobTiles } from './placement';
import { isHung } from './rig';
import type { Goods, Job, Place } from './types';
import { FAR, bringsOver, isProvision, offLimits, onTheRoad, reachOf, type Reach } from './ways';
import { gather, load, rackFor, type Trip } from './work';

/** The tiles on which a plan puts something. What hangs on the hull, a turret and a module take no floor of the deck. */
export function buildsOn(g: Board, j: Job): TileIndex[] {
  return (j.kind !== 'build' && j.kind !== 'move') || j.layer === 'deck' || j.layer === 'mount' || isHung(g, j) ? [] : jobTiles(g, j);
}

/** Those of them on which goods lie now. What is in a rack that stands there goes with the rack. */
export function littered(g: Board, j: Job): TileIndex[] {
  return buildsOn(g, j).filter((t) => g.b.stock[String(t)] !== undefined && !rackAt(g, t));
}

/** What a rack or a tank that is being built will take, and how much of it; null for everything else. */
function storeOf(g: Board, j: Job): { takes: (item: string) => boolean; volume: number } | null {
  const def = j.layer === 'object' ? g.cfg.objects[j.def] : undefined;
  if (!def || (def.rackVolume === 0 && def.tankVolume === 0)) return null;
  // One that is moved brings along what is in it.
  const moved = j.kind === 'move' ? g.d.objects.get(j.from) : undefined;
  if (def.tankVolume > 0) return { takes: (item) => (g.cfg.items[item]?.fuel ?? 0) > 0, volume: def.tankVolume - volumeOf(g.cfg, moved?.holds) };
  const accepts = moved?.accepts ?? newAccepts(g, j);
  return { takes: (item) => accepts.includes(item), volume: def.rackVolume - (moved ? volumeOf(g.cfg, g.b.stock[String(moved.tile)]) : 0) };
}

/** What has to be gone before it can be built: all that lies there, but for what it will hold itself. */
export function mustGo(g: Board, j: Job): Goods {
  const out: Goods = {};
  const tiles = littered(g, j);
  if (tiles.length === 0) return out;
  const store = storeOf(g, j);
  let left = store?.volume ?? 0;
  for (const t of tiles) {
    const there = g.b.stock[String(t)];
    for (const item of kindsIn(g.cfg, there)) {
      const volume = g.cfg.items[item]?.volume ?? 1;
      const stays = store?.takes(item) ? Math.min(amountOf(there, item), Math.max(0, Math.floor(left / volume))) : 0;
      left -= stays * volume;
      const goes = amountOf(there, item) - stays;
      if (goes > 0) out[item] = (out[item] ?? 0) + goes;
    }
  }
  return out;
}

/** Does nothing lie in its way any more? */
export const isClear = (g: Board, j: Job): boolean => littered(g, j).length === 0 || Object.keys(mustGo(g, j)).length === 0;

/** Is somebody about to take something of what lies there? */
export function isFetched(g: Board, j: Job): boolean {
  return littered(g, j).some((t) => kindsIn(g.cfg, g.b.stock[String(t)]).some((item) => available(g, { at: 'tile', id: t }, item) < amountOf(g.b.stock[String(t)], item)));
}

/** Bare floor for goods that are in the way, the nearest by the way there; never before a machine. `most` = where the most of them fit. */
function floorNear(g: Board, reach: Reach, item: string, near: TileIndex, enough: (fits: number) => boolean, most: number): Place | null {
  const before = fronts(g);
  const over = isProvision(g, item) && bringsOver(g);
  const fits = (t: TileIndex): number => (objectAt(g, t) || before.has(t) || reach.of(t) >= FAR || offLimits(g, t) || (over && !onTheRoad(g, [t])) ? 0 : room(g, { at: 'tile', id: t }, item));
  const good = (t: TileIndex): boolean => {
    const n = fits(t);
    return n > 0 && enough(n);
  };
  // Behind the hull first, like a load that an otter lays down.
  const [first] = [...spread(g, near, [], 1, (t) => g.d.inside[t] === 1 && good(t)), ...spread(g, near, [], 1, good)];
  if (first !== undefined) return { at: 'tile', id: first };
  if (most === 0) return null;
  const [best] = spread(g, near, [], Infinity, (t) => fits(t) > 0).map((t, i) => ({ t, i, n: Math.min(most, fits(t)) })).sort((p, q) => q.n - p.n || p.i - q.i);
  return best ? { at: 'tile', id: best.t } : null;
}

/**
 * A trip that takes goods out of the way of a plan: to a rack or a tank that has room for them, else to the nearest free
 * floor. Null when nothing lies there that nobody fetches yet, or there is no place for it.
 */
export function clearingTrip(g: Board, reach: Reach, j: Job): Trip | null {
  const tiles = littered(g, j);
  if (tiles.length === 0) return null;
  const must = mustGo(g, j);
  const at = (from: Place): boolean => from.at === 'tile' && tiles.includes(from.id);
  // In small lots only what has to go, and when no place takes a full one.
  for (const crumbs of [false, true]) {
    let best: Trip | null = null;
    for (const item of Object.keys(g.cfg.items)) {
      const lying = tiles.filter((t) => available(g, { at: 'tile', id: t }, item) > 0);
      const all = lying.reduce((sum, t) => sum + available(g, { at: 'tile', id: t }, item), 0);
      // Once it is begun, what may stay does.
      const there = Math.min(all, crumbs || j.done > 0 ? amountOf(must, item) : all, load(g, item));
      if (there < 1) continue;
      const near = lying[0] as TileIndex;
      const enough = (fits: number): boolean => crumbs || fits >= there || fits * (g.cfg.items[item]?.volume ?? 1) >= g.cfg.day.racks.least;
      const to = rackFor(g, reach, item, there, near, 0, enough)?.place ?? floorNear(g, reach, item, near, crumbs ? (fits) => fits >= there : enough, crumbs ? there : 0);
      const trip = to && gather(g, reach, to, item, Math.min(there, room(g, to, item)), at);
      if (trip && (!best || trip.spot.cost < best.spot.cost)) best = trip;
    }
    if (best) return { ...best, haul: { ...best.haul, clears: j.id } };
  }
  return null;
}

/** Is there truly no place for what lies in its way? Then the plan waits. */
export function noPlaceFor(g: Board, j: Job): boolean {
  if (isClear(g, j) || isFetched(g, j)) return false;
  return !g.b.otters.some((o) => !o.down && clearingTrip(g, reachOf(g, o), j));
}
