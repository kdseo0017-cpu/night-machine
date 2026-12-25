/**
 * Plans that wait for each other [director 2026-12-25] (docs/design/work-goods-building.md, 8.22). A turret may be planned on a
 * wall that is planned or to be raised, and anything where something stands that is to be moved away or taken down. What a plan
 * waits for is not stored: it follows from what stands on its tiles and from the jobs that change that.
 */
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { jobTiles } from './placement';
import { isHung } from './rig';
import type { Job } from './types';

/** Something that is not yet as a plan needs it, and the job that sees to it: null = none does. */
interface Need {
  job: Job | null;
  /** The wall lies in rubble, and nobody has been told yet, but it is raised without a word once the lever is up. */
  later: boolean;
}

/** The job that takes a turret off this tile. */
function mountLeaves(g: Board, tile: TileIndex): Job | null {
  return g.b.jobs.find((j) => j.layer === 'mount' && ((j.kind === 'demolish' && j.tile === tile) || (j.kind === 'move' && j.from === tile))) ?? null;
}

/** The job that takes down what is on this layer of a tile. */
function goes(g: Board, layer: Job['layer'], tile: TileIndex): Job | null {
  return g.b.jobs.find((j) => j.kind === 'demolish' && j.layer === layer && j.tile === tile) ?? null;
}

/** The job after which an object no longer stands where it does. */
function objectLeaves(g: Board, id: number): Job | null {
  const o = g.b.objects.find((x) => x.id === id);
  return o ? (g.b.jobs.find((j) => j.kind === 'move' && j.layer === 'object' && j.from === id) ?? goes(g, 'object', o.tile)) : null;
}

/** Is a fallen wall raised without a word? The player may have switched that off, or called it off here. */
export function raisedAnyway(g: Board, tile: TileIndex): boolean {
  return g.b.rebuild && g.map.base[String(tile)]?.wrecked === true && !g.b.spared.some((x) => x.tile === tile && x.part === 'base');
}

/** The wall that a turret needs on this tile; null = it stands, undefined = none stands and none is to come. */
export function wallToCome(g: Board, tile: TileIndex): Need | null | undefined {
  const carries = (def: string | undefined): boolean => def !== undefined && g.config.buildings[def]?.mountable === true;
  const base = g.map.base[String(tile)];
  if (base && !base.wrecked) return carries(base.def) ? null : undefined;
  const plan = g.b.jobs.find((j) => j.layer === 'base' && j.tile === tile && j.kind !== 'demolish');
  if (plan) return carries(plan.def) ? { job: plan, later: false } : undefined;
  return base && carries(base.def) && raisedAnyway(g, tile) ? { job: null, later: true } : undefined;
}

/** All that is not yet as a plan needs it. */
function needsOf(g: Board, j: Job): Need[] {
  if ((j.kind !== 'build' && j.kind !== 'move') || j.layer === 'deck' || isHung(g, j)) return [];
  const { map, b, d } = g;
  const out: Need[] = [];
  const until = (job: Job | null): void => {
    if (!out.some((x) => x.job !== null && x.job === job)) out.push({ job, later: false });
  };
  if (j.layer === 'mount') {
    const wall = wallToCome(g, j.tile);
    if (wall !== null) out.push(wall ?? { job: null, later: false });
    if (map.mount[String(j.tile)]?.wrecked === false) until(mountLeaves(g, j.tile));
    return out;
  }
  for (const t of jobTiles(g, j)) {
    const id = d.objectOn[t] ?? -1;
    if (id >= 0 && !(j.kind === 'move' && j.from === id)) until(objectLeaves(g, id));
    if (b.crops[String(t)]) until(goes(g, 'crop', t));
    const base = map.base[String(t)];
    const cleared = goes(g, 'base', t);
    // Rubble that nobody else clears is a part of the plan's own work, and a door takes the place of a wall that stands.
    if (base && (cleared || (!base.wrecked && j.layer !== 'base'))) until(cleared);
  }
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

/** Everything that waits for it, up the chain. */
export function allAfter(g: Board, j: Job): Job[] {
  const out = new Set([j]);
  for (const x of out) for (const y of g.b.jobs) if (waitsFor(g, y).includes(x)) out.add(y);
  out.delete(j);
  return [...out];
}

/** What is planned on a tile, for the hand and the panels: a plan that waits before what it waits for. */
export function planOnTile(g: Board, tile: TileIndex): Job | undefined {
  const here = g.b.jobs.filter((j) => jobTiles(g, j).includes(tile));
  return here.find((j) => isWaiting(g, j)) ?? here[0];
}
