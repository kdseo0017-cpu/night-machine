/**
 * Who goes in through a hole (director 2026-12-20): when a wall falls and opens a way in, every monster still
 * outside rolls once, with a chance that depends on its walking distance to the hole. The others keep at it.
 * An outer door that stands open lets them through as well, for as long as it is open.
 */
import type { GameConfig } from '../../config';
import type { TileIndex } from '../map/types';
import { STRAIGHT_STEP } from '../pathfinding/types';
import { at, type Battle, type Board } from './battle';
import { eachDeckTile } from './derive';
import { NO_BREAKING, UNREACHABLE, computeField, costAt, stepOffsets } from './field';
import { goIn } from './monsters';
import type { Monster } from './types';

/** Chance to go in from `cost` walking-cost units (10 per tile) away. */
export function entryChance(config: GameConfig, cost: number): number {
  const { certain, zero } = config.battle.breach;
  const tiles = cost / STRAIGHT_STEP;
  if (tiles <= certain) return 1;
  if (tiles >= zero) return 0;
  return (zero - tiles) / (zero - certain);
}

/** Does this fallen or open outer tile lead from the outside onto the deck? Corners cannot be cut. */
export function opensWayIn(g: Board, hole: TileIndex): boolean {
  const { ground, inside: hull, outer, width } = g.d;
  if (ground[hole] !== 1) return false;
  let out = false;
  let inside = false;
  for (const s of stepOffsets(width)) {
    const n = hole + s.offset;
    if (ground[n] !== 1) continue;
    if (s.dx !== 0 && s.dy !== 0 && (ground[hole + s.dx] !== 1 || ground[n - s.dx] !== 1)) continue;
    if (hull[n] !== 1) out = true;
    else if (outer[n] !== 1) inside = true;
  }
  return out && inside;
}

/** Outer tiles that lead in right now, in tile order: fallen ones, those where nothing was ever built, and open doors. */
export function openHoles(g: Board): TileIndex[] {
  const out: TileIndex[] = [];
  eachDeckTile(g.d, (t) => {
    if (g.d.outer[t] !== 1) return;
    const base = g.map.base[String(t)];
    if ((!base || base.wrecked || base.door?.open) && opensWayIn(g, t)) out.push(t);
  });
  return out;
}

/** Walking costs over outside ground from the given tiles to the hole. */
function distancesToHole(g: Battle, hole: TileIndex, from: TileIndex[]): (tile: TileIndex) => number {
  const { outWalk, scratch } = g.d;
  outWalk[hole] = 1;
  computeField(scratch, { walk: outWalk, breakable: null, breakCost: NO_BREAKING, goals: [hole], needs: from });
  outWalk[hole] = 0;
  return (tile) => costAt(scratch, tile);
}

function rolls(g: Battle, cost: number): boolean {
  const roll = g.ctx.rng('breach').next();
  return roll < entryChance(g.config, cost >= UNREACHABLE ? Number.POSITIVE_INFINITY : cost);
}

/** A way in has just opened: everybody outside rolls for it. Returns how many go in, and how many there were. */
export function rollForHole(g: Battle, hole: TileIndex): { entered: number; outside: number } {
  const { raid } = g.b;
  const outside = g.b.monsters.filter((m) => !m.inside);
  // Everybody rolls for it now, so nobody does again on arrival.
  if (raid) raid.oldHoles = raid.oldHoles.filter((t) => t !== hole);
  const cost = distancesToHole(g, hole, outside.map((m) => at(g, m)));
  let entered = 0;
  for (const m of outside) {
    if (!rolls(g, cost(at(g, m)))) continue;
    goIn(g, m);
    entered++;
  }
  return { entered, outside: outside.length };
}

/** A monster that set out while holes already stood open looks at those once, when it reaches the walls. */
export function rollForOldHoles(g: Battle, m: Monster): boolean {
  m.rollOnArrival = false;
  const old = g.b.raid?.oldHoles ?? [];
  for (const hole of openHoles(g)) {
    if (!old.includes(hole)) continue;
    if (rolls(g, distancesToHole(g, hole, [at(g, m)])(at(g, m)))) return true;
  }
  return false;
}
