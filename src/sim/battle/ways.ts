/** Ways over the deck: routes, how far everything is from an otter, and where to stand at a thing. */
import type { PathMode, TileIndex } from '../map/types';
import { findPathToAny } from '../pathfinding/pathfinding';
import { DIAGONAL_STEP, STRAIGHT_STEP, type PathGrid } from '../pathfinding/types';
import { at, halt, stride, type Battle, type Board } from './battle';
import { FOUR, footprint, isInside, objectDef } from './derive';
import { stepOffsets } from './field';
import { jobCloses, jobTiles, otterFloor, siteTiles } from './placement';
import type { Otter, Place } from './types';
import { openDoor } from './wreck';

export const FAR = 0x3fffffff;

/** During a raid the open part of the deck is no place for anybody who is not there already or has been sent. */
export function offLimits(g: Board, tile: TileIndex): boolean {
  return g.b.raid !== null && g.d.deck[tile] === 1 && g.d.inside[tile] !== 1;
}

/** May this otter step on the tile? Standing monsters are in the way. */
function passes(g: Board, o: Otter, mode: PathMode): (tile: TileIndex) => boolean {
  const kept = g.b.raid !== null && mode === 'auto' && isInside(g.b, g.d.width, at(g, o));
  return (t) => otterFloor(g, t, mode) && (g.d.standing[t] as number) < 0 && !(kept && offLimits(g, t));
}

// ------------------------------------------------------------------------------------------------
// Routes
// ------------------------------------------------------------------------------------------------

/** The deck as a small grid of its own. */
function deckGrid(g: Board, open: (t: TileIndex) => boolean): PathGrid {
  const { x, y, w, h } = g.d.box;
  const passable = new Uint8Array(w * h);
  for (let i = 0; i < passable.length; i++) passable[i] = open((y + Math.floor(i / w)) * g.d.width + x + (i % w)) ? 1 : 0;
  return { width: w, height: h, passable, moveCost: new Uint8Array(w * h).fill(1), minMoveCost: 1 };
}

function toLocal(g: Board, tile: TileIndex): number {
  const { x, y, w } = g.d.box;
  return (Math.floor(tile / g.d.width) - y) * w + (tile % g.d.width) - x;
}

function toMap(g: Board, local: number): TileIndex {
  const { x, y, w } = g.d.box;
  return (y + Math.floor(local / w)) * g.d.width + x + (local % w);
}

/** Way to the nearest of the goals, or null. Empty = already there. `avoid` = tiles it must not step on. */
export function route(g: Board, o: Otter, goals: readonly TileIndex[], mode: PathMode, avoid?: ReadonlySet<TileIndex>): TileIndex[] | null {
  if (goals.includes(at(g, o))) return [];
  const on = goals.filter((t) => g.d.deck[t] === 1);
  if (on.length === 0) return null;
  const open = passes(g, o, mode);
  const grid = deckGrid(g, avoid ? (t) => open(t) && !avoid.has(t) : open);
  const path = findPathToAny(grid, toLocal(g, at(g, o)), on.map((t) => toLocal(g, t)));
  return path.length === 0 ? null : path.map((t) => toMap(g, t));
}

/** The nearest of the goals it can reach (one it stands on counts), or -1. */
export function nearest(g: Board, o: Otter, goals: readonly TileIndex[]): TileIndex {
  const path = goals.length === 0 ? null : route(g, o, goals, 'auto');
  if (path === null) return -1;
  return path.length === 0 ? at(g, o) : (path[path.length - 1] as TileIndex);
}

/** Sets out for the next tile on the way to `goal`; stands still when there is none. */
export function stepAlong(g: Battle, o: Otter, goal: TileIndex, mode: PathMode, avoid?: ReadonlySet<TileIndex>): void {
  const next = route(g, o, [goal], mode, avoid)?.[0];
  const step = next === undefined ? undefined : stepOffsets(g.d.width).find((s) => at(g, o) + s.offset === next);
  if (next === undefined || !step) return halt(o);
  openDoor(g, next);
  stride(o, step.dx, step.dy, step.cost);
}

// ------------------------------------------------------------------------------------------------
// How far everything is
// ------------------------------------------------------------------------------------------------

/** Walking cost from an otter to every deck tile, by the rules of its routes. */
export interface Reach {
  of(tile: TileIndex): number;
}

export function reachOf(g: Board, o: Otter, mode: PathMode = 'auto'): Reach {
  const { x, y, w, h } = g.d.box;
  const { width } = g.d;
  const cost = new Int32Array(w * h).fill(FAR);
  const may = passes(g, o, mode);
  const known = new Int8Array(w * h);
  const open = (lx: number, ly: number): boolean => {
    if (lx < 0 || ly < 0 || lx >= w || ly >= h) return false;
    const i = ly * w + lx;
    if (known[i] === 0) known[i] = may((y + ly) * width + x + lx) ? 1 : -1;
    return known[i] === 1;
  };
  const queue = [(o.y - y) * w + o.x - x];
  cost[queue[0] as number] = 0;
  for (const from of queue) {
    const fx = from % w;
    const fy = Math.floor(from / w);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx === 0 && dy === 0) || !open(fx + dx, fy + dy)) continue;
        const diagonal = dx !== 0 && dy !== 0;
        if (diagonal && (!open(fx + dx, fy) || !open(fx, fy + dy))) continue;
        const next = (fy + dy) * w + fx + dx;
        const c = (cost[from] as number) + (diagonal ? DIAGONAL_STEP : STRAIGHT_STEP);
        if (c >= (cost[next] as number)) continue;
        cost[next] = c;
        queue.push(next);
      }
    }
  }
  return {
    of(tile) {
      const lx = (tile % width) - x;
      const ly = Math.floor(tile / width) - y;
      return lx < 0 || ly < 0 || lx >= w || ly >= h ? FAR : (cost[ly * w + lx] as number);
    },
  };
}

export interface Spot {
  tile: TileIndex;
  cost: number;
}

/** How far away one may stand from what one reaches for. */
const ARMS = 2;

/** A wall or a door that stands: nobody reaches through it. */
function solid(g: Board, tile: TileIndex): boolean {
  return g.map.base[String(tile)]?.wrecked === false;
}

/** Is the way of the arms free of walls and doors? */
function armsReach(g: Board, from: TileIndex, to: TileIndex): boolean {
  const { width } = g.d;
  const dx = (to % width) - (from % width);
  const dy = Math.floor(to / width) - Math.floor(from / width);
  const [sx, sy] = [Math.sign(dx), Math.sign(dy)];
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= 1) return dx === 0 || dy === 0 || !solid(g, from + dx) || !solid(g, from + dy * width);
  // Two tiles away: over one of the tiles between them.
  const over = [from + sy * width + sx, ...(Math.abs(dx) === 2 && Math.abs(dy) < 2 ? [from + sx] : []), ...(Math.abs(dy) === 2 && Math.abs(dx) < 2 ? [from + sy * width] : [])];
  return over.some((t) => !solid(g, t) && armsReach(g, from, t) && armsReach(g, t, to));
}

/** Work on walls and doors, planned ones too, and on a new module beyond them: a corner is built past its neighbours. */
function onWalls(g: Board, tile: TileIndex): boolean {
  return g.d.deck[tile] !== 1 || g.map.base[String(tile)] !== undefined || g.b.jobs.some((j) => j.tile === tile && j.layer !== 'object');
}

/**
 * Where to stand to reach any of `tiles`: on one of them or next to it, or one tile farther when furniture or other
 * plans take all of those. Nobody takes goods through a wall.
 */
export function approach(g: Board, reach: Reach, tiles: readonly TileIndex[], stand: (t: TileIndex) => boolean): Spot | null {
  const { width } = g.d;
  for (let ring = 1; ring <= ARMS; ring++) {
    let best: Spot | null = null;
    for (const t of tiles) {
      const free = onWalls(g, t);
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          const tile = t + dy * width + dx;
          const cost = reach.of(tile);
          if (cost >= FAR || !stand(tile)) continue;
          if ((!best || cost < best.cost || (cost === best.cost && tile < best.tile)) && (free || armsReach(g, tile, t))) best = { tile, cost };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Tiles a place takes up. */
export function placeTiles(g: Board, place: Place): TileIndex[] {
  if (place.at === 'tile') return [place.id];
  if (place.at === 'job') {
    const j = g.b.jobs.find((x) => x.id === place.id);
    return j ? siteTiles(g, j) : [];
  }
  const o = g.d.objects.get(place.id);
  return o ? footprint(objectDef(g.cfg, o), o.tile, o.turned, g.d.width) : [];
}

/**
 * Where the otter goes to pick up or put down at a place, or -1. One that brings its own machine what it needs goes
 * where it can stay and work, not to a tile that a plan will close.
 */
export function spotFor(g: Board, o: Otter, place: Place): TileIndex {
  const reach = reachOf(g, o);
  const tiles = placeTiles(g, place);
  if (place.at === 'object' && place.id === o.device) {
    const shut = closingTiles(g);
    const others = claimed(g, o);
    const seat = closest(reach, sidesOf(g, tiles), (t) => mayStay(g, t) && !shut.has(t) && !others.has(t));
    if (seat) return seat.tile;
  }
  return approach(g, reach, tiles, () => true)?.tile ?? -1;
}

/** Floor to stand and work on: no door, and open to otters that walk by themselves. */
export function mayStay(g: Board, t: TileIndex): boolean {
  return otterFloor(g, t, 'auto') && !g.map.base[String(t)];
}

/** Tiles beside a thing of several tiles, from which it is worked. */
export function sidesOf(g: Board, tiles: readonly TileIndex[]): TileIndex[] {
  return tiles.flatMap((t) => FOUR.map(([dx, dy]) => t + dy * g.d.width + dx)).filter((t) => !tiles.includes(t));
}

/** The nearest of the tiles where one may stand, or null. */
export function closest(reach: Reach, tiles: readonly TileIndex[], stand: (t: TileIndex) => boolean): Spot | null {
  let best: Spot | null = null;
  for (const t of tiles) {
    const cost = reach.of(t);
    if (cost < (best?.cost ?? FAR) && stand(t)) best = { tile: t, cost };
  }
  return best;
}

// ------------------------------------------------------------------------------------------------
// Who stands where
// ------------------------------------------------------------------------------------------------

/** Tiles that plans will close: nobody stops there to work, or two builders could wait for each other for good. */
export function closingTiles(g: Board): Set<TileIndex> {
  return new Set(g.b.jobs.filter((j) => jobCloses(g, j)).flatMap((j) => jobTiles(g, j)));
}

/** Tiles other otters stand on for good or are heading for: no two stop on the same one. */
export function claimed(g: Board, o: Otter): Set<TileIndex> {
  const out = new Set<TileIndex>();
  for (const other of g.b.otters) {
    if (other === o) continue;
    if (other.order >= 0) out.add(other.order);
    if (other.post >= 0) out.add(other.post);
    if (other.down || other.asleep || (other.order < 0 && other.post < 0)) out.add(at(g, other));
  }
  return out;
}
