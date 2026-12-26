/**
 * Plans that wait for each other [director 2026-12-25] (docs/design/work-goods-building.md, 8.22). A turret may be planned on a
 * wall that is planned or to be raised, and anything where something stands that is to be moved away or taken down. What a plan
 * waits for is not stored: it follows from what stands on its tiles and from the jobs that change that.
 */
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { footprint, frontOf, objectDef } from './derive';
import { jobTiles } from './placement';
import { leftBy, mountAt } from './mounts';
import { isRaise } from './raise';
import { isHung } from './rig';
import type { Job } from './types';

/** Something that is not yet as a plan needs it, and the job that sees to it: null = none does. */
interface Need {
  job: Job | null;
  /** The wall lies in rubble, and nobody has been told yet, but it is raised without a word once the lever is up. */
  later: boolean;
}

/** The job that takes a turret, or its rubble, off this tile. */
export function mountLeaves(g: Board, tile: TileIndex): Job | null {
  return g.b.jobs.find((j) => j.layer === 'mount' && (j.kind === 'demolish' ? jobTiles(g, j) : leftBy(g, j)).includes(tile)) ?? null;
}

/** The job that takes down what is on this layer of a tile. */
export function goes(g: Board, layer: Job['layer'], tile: TileIndex): Job | null {
  return g.b.jobs.find((j) => j.kind === 'demolish' && j.layer === layer && (j.tile === tile || (layer === 'mount' && jobTiles(g, j).includes(tile)))) ?? null;
}

/** The job after which an object no longer stands where it does. */
export function objectLeaves(g: Board, id: number): Job | null {
  const o = g.b.objects.find((x) => x.id === id);
  return o ? (g.b.jobs.find((j) => j.kind === 'move' && j.layer === 'object' && j.from === id) ?? goes(g, 'object', o.tile)) : null;
}

/** Is a fallen wall raised without a word? The player may have switched that off, called it off here, or have other plans for the tile. */
export function raisedAnyway(g: Board, tile: TileIndex): boolean {
  if (!g.b.rebuild || g.map.base[String(tile)]?.wrecked !== true || g.b.spared.some((x) => x.tile === tile && x.part === 'base')) return false;
  return !g.b.jobs.some((j) => j.layer !== 'mount' && jobTiles(g, j).includes(tile));
}

/** The wall that a turret needs on this tile; null = it stands, undefined = none stands and none is to come. */
export function wallToCome(g: Board, tile: TileIndex): Need | null | undefined {
  const carries = (def: string | undefined): boolean => def !== undefined && g.config.buildings[def]?.mountable === true;
  const base = g.map.base[String(tile)];
  // A wall that is being raised to a better one stands meanwhile, and carries a turret already.
  if (base && !base.wrecked) return carries(base.def) ? null : undefined;
  const plan = g.b.jobs.find((j) => j.layer === 'base' && j.tile === tile && j.kind !== 'demolish');
  if (plan) return carries(plan.def) ? { job: plan, later: false } : undefined;
  return base && carries(base.def) && raisedAnyway(g, tile) ? { job: null, later: true } : undefined;
}

/** The place before a machine that is planned, or -1. */
function frontOfJob(g: Board, j: Job): TileIndex {
  const def = j.layer === 'object' && (j.kind === 'build' || j.kind === 'move') ? g.cfg.objects[j.def] : undefined;
  return (def && frontOf(def, j, g.d.width)?.tile) ?? -1;
}

/** Every tile that a plan needs for itself: its own, and the one before a machine. */
function claimsOf(g: Board, j: Job): TileIndex[] {
  const front = frontOfJob(g, j);
  return front < 0 ? jobTiles(g, j) : [...jobTiles(g, j), front];
}

/**
 * A rack for a crop that is built in the place of one for another crop: the old one is taken down as a part of the work,
 * and grows on until then [director 2026-12-26].
 */
export function isSwap(g: Board, j: Pick<Job, 'kind' | 'layer' | 'tile'>): boolean {
  return j.kind === 'build' && j.layer === 'crop' && g.b.crops[String(j.tile)] !== undefined && !goes(g, 'crop', j.tile);
}

/** All that is not yet as a plan needs it. */
function needsOf(g: Board, j: Job): Need[] {
  // What is raised or changed in place has its place.
  if ((j.kind !== 'build' && j.kind !== 'move') || j.layer === 'deck' || isHung(g, j) || isRaise(g.map, j) || isSwap(g, j)) return [];
  const { map, b, d } = g;
  const out: Need[] = [];
  const until = (job: Job | null): void => {
    if (!out.some((x) => x.job !== null && x.job === job)) out.push({ job, later: false });
  };
  if (j.layer === 'mount') {
    for (const t of jobTiles(g, j)) {
      const wall = wallToCome(g, t);
      if (wall !== null) out.push(wall ?? { job: null, later: false });
      const mount = mountAt(g, t);
      const off = mount ? mountLeaves(g, t) : null;
      // Rubble that nobody else clears is a part of the plan's own work, and what it brings elsewhere itself is in nobody's way.
      if (off !== j && (off || mount?.wrecked === false)) until(off);
    }
    return out;
  }
  const tiles = jobTiles(g, j);
  for (const t of tiles) {
    const id = d.objectOn[t] ?? -1;
    if (id >= 0 && !(j.kind === 'move' && j.from === id)) until(objectLeaves(g, id));
    if (b.crops[String(t)]) until(goes(g, 'crop', t));
    const off = mountAt(g, t) ? mountLeaves(g, t) : null;
    if (off) until(off);
    const base = map.base[String(t)];
    if (!base) continue;
    const cleared = goes(g, 'base', t);
    // Rubble that nobody else clears is a part of the plan's own work, though not of a rack for a crop; and a wall
    // that stands is raised in place.
    if (cleared || j.layer === 'crop' || (!base.wrecked && j.layer !== 'base')) until(cleared);
  }
  // The place before a machine is waited for like its own tiles, and nothing comes to one before what stands has left.
  const front = frontOfJob(g, j);
  if (front >= 0) {
    const id = d.objectOn[front] ?? -1;
    if (id >= 0 && !(j.kind === 'move' && j.from === id)) until(objectLeaves(g, id));
    if (b.crops[String(front)]) until(goes(g, 'crop', front));
    if (map.base[String(front)]) until(goes(g, 'base', front));
  }
  for (const { id, tile } of d.fronts) if ((tile === front || tiles.includes(tile)) && !(j.kind === 'move' && j.from === id)) until(objectLeaves(g, id));
  return out;
}

/** The jobs that have to be done before this one can begin. */
export function waitsFor(g: Board, j: Job): Job[] {
  return needsOf(g, j).flatMap((x) => x.job ?? []);
}

/** Is it not yet the turn of this plan? */
export function isWaiting(g: Board, j: Job): boolean {
  return needsOf(g, j).length > 0;
}

/** The plans whose turn comes only after this job. */
export function waitingFor(g: Board, j: Job): Job[] {
  return g.b.jobs.filter((x) => x !== j && waitsFor(g, x).includes(j));
}

/** Does it wait for what nobody will do? Its turn never comes. */
export function waitsInVain(g: Board, j: Job): boolean {
  return needsOf(g, j).some((x) => !x.job && !x.later);
}

/** Everything that has to be done before it, down the chain. */
export function allBefore(g: Board, j: Job): Job[] {
  const out = new Set(waitsFor(g, j));
  for (const x of out) for (const y of waitsFor(g, x)) out.add(y);
  return [...out];
}

/** The tiles on which a plan may wait for this job: those it frees, or on which it raises a wall. */
function changes(g: Board, j: Job): TileIndex[] {
  if (j.layer === 'object' && (j.kind === 'move' || j.kind === 'demolish')) {
    const o = g.b.objects.find((x) => (j.kind === 'move' ? x.id === j.from : x.tile === j.tile));
    if (!o) return [];
    const def = objectDef(g.cfg, o);
    const front = frontOf(def, o, g.d.width);
    return [...footprint(def, o.tile, o.turned, g.d.width), ...(front ? [front.tile] : [])];
  }
  if (j.kind === 'move') return leftBy(g, j);
  return j.kind === 'demolish' || j.layer === 'base' ? jobTiles(g, j) : [];
}

/** Everything that waits for it, up the chain. */
export function allAfter(g: Board, j: Job): Job[] {
  const out = new Set([j]);
  for (const x of out) {
    const tiles = changes(g, x);
    if (tiles.length > 0) for (const y of g.b.jobs) if (!out.has(y) && claimsOf(g, y).some((t) => tiles.includes(t)) && waitsFor(g, y).includes(x)) out.add(y);
  }
  out.delete(j);
  return [...out];
}

/** What is planned on a tile, for the hand and the panels: a plan that waits before what it waits for. */
export function planOnTile(g: Board, tile: TileIndex): Job | undefined {
  const here = g.b.jobs.filter((j) => jobTiles(g, j).includes(tile));
  return here.find((j) => isWaiting(g, j)) ?? here[0];
}
