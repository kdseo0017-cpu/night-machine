/**
 * Work for the otters: building, repairing, demolishing and moving. Prices are paid when a job is ordered and
 * come back in full when it is cancelled. Work is done only with the lever up, by otters in work clothes
 * (src/sim/battle/otters.ts); during a raid only repairs go on.
 */
import type { CommandResult } from '../../core/types';
import { placeBuilding, removeBuilding, repairTile } from '../map/edit';
import { inBounds } from '../map/tiles';
import type { TileIndex } from '../map/types';
import { edited, ticks, touches, type Battle, type Board } from './battle';
import { isOuterTile } from './derive';
import { buildProblem, cancelProblem, demolishTarget, jobCloses, jobTiles, mountMoveProblem, objectMoveProblem, priceOf, shutsIn } from './placement';
import type { DeckObject, Job, Otter } from './types';

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });

type NewJob = Pick<Job, 'kind' | 'layer' | 'tile' | 'def'> & Partial<Job>;

function addJob(g: Battle, j: NewJob): void {
  const { b } = g;
  b.materials -= j.paid ?? 0;
  b.jobs.push({ turned: false, from: -1, paid: 0, done: 0, needed: 0, otter: -1, ...j, id: b.nextId++ });
}

/** Lets go of the job an otter works on; what is done of it stays done. */
export function leaveJob(g: Battle, o: Otter): void {
  if (o.job < 0) return;
  const j = g.b.jobs.find((x) => x.id === o.job);
  if (j) j.otter = -1;
  o.job = -1;
  o.post = -1;
}

function removeJob(g: Battle, j: Job): void {
  const o = g.b.otters.find((x) => x.id === j.otter);
  if (o) leaveJob(g, o);
  g.b.jobs.splice(g.b.jobs.indexOf(j), 1);
}

function cancel(g: Battle, j: Job): void {
  g.b.materials += j.paid;
  removeJob(g, j);
}

/** A wall fell: every job on it, or bringing its turret elsewhere, is off, and its price comes back. */
export function dropJobsAt(g: Battle, tile: TileIndex): void {
  for (const j of g.b.jobs.filter((x) => x.layer !== 'object' && (x.tile === tile || x.from === tile))) cancel(g, j);
}

// ------------------------------------------------------------------------------------------------
// Orders
// ------------------------------------------------------------------------------------------------

function buildTicks(g: Board, def: string): number {
  return ticks(g.config, g.cfg.structures[def]?.buildSeconds ?? g.cfg.objects[def]?.buildSeconds ?? 0);
}

export function orderBuild(g: Battle, def: string, tile: TileIndex): CommandResult {
  const problem = buildProblem(g, def, tile);
  if (problem) return no(problem);
  const layer = g.config.buildings[def]?.layer ?? 'object';
  addJob(g, { kind: 'build', layer, tile, def, paid: priceOf(g, def), needed: buildTicks(g, def) });
  return OK;
}

export function orderMountMove(g: Battle, from: TileIndex, to: TileIndex): CommandResult {
  const problem = mountMoveProblem(g, from, to);
  if (problem) return no(problem);
  addJob(g, { kind: 'move', layer: 'mount', tile: to, def: g.map.mount[String(from)]?.def ?? '', from, needed: ticks(g.config, g.cfg.work.moveSeconds) });
  return OK;
}

export function orderObjectMove(g: Battle, id: number, tile: TileIndex, turned: boolean): CommandResult {
  const problem = objectMoveProblem(g, id, tile, turned);
  if (problem) return no(problem);
  const def = g.b.objects.find((o) => o.id === id)?.def ?? '';
  addJob(g, { kind: 'move', layer: 'object', tile, def, turned, from: id, needed: ticks(g.config, g.cfg.work.moveSeconds) });
  return OK;
}

export function orderDemolish(g: Battle, tile: TileIndex): CommandResult {
  const target = demolishTarget(g, tile);
  if (typeof target === 'string') return no(target);
  addJob(g, { kind: 'demolish', layer: target.layer, tile: target.tile, def: target.def, needed: ticks(g.config, g.cfg.work.demolishSeconds) });
  return OK;
}

export function wreckPrice(g: Board, def: string): number {
  // The tiny slack keeps a share like 0.25 x 120 from being rounded up past its exact value.
  return Math.ceil(priceOf(g, def) * g.cfg.work.wreckRepairShare - 1e-9);
}

/** Health one otter gives back per second while a raid is on: a share of what one basic monster takes. */
export function repairPerSecond(g: Board): number {
  const def = g.cfg.monsters[g.cfg.raids[0]?.monster ?? ''];
  return def ? (def.wallDamage / def.strikeSeconds) * g.cfg.work.repairRatio : 0;
}

/** How much of that repair work gets done in one tick: more of it while no raid is on (director 2026-12-22). */
export function repairPace(g: Board): number {
  return g.b.raid ? 1 : g.cfg.work.calmRepairFactor;
}

/**
 * Work in a wreck, in ticks of one otter during a raid: its full health at the repair speed, or its building time
 * if it has none. Between raids each tick counts for more, so what is done stays done when a raid starts or ends.
 */
function wreckTicks(g: Board, def: string): number {
  const hp = g.cfg.structures[def]?.hp ?? 0;
  return hp > 0 ? Math.ceil((hp / repairPerSecond(g)) * g.config.tickRate) : buildTicks(g, def);
}

function orderedRepair(g: Board, tile: TileIndex, layer: Job['layer']): boolean {
  return g.b.jobs.some((j) => j.tile === tile && j.layer === layer);
}

type Repair = 'base' | 'mount' | 'dents';

/** Orders the given repairs of one tile, as far as the materials reach. */
function repairAt(g: Battle, tile: TileIndex, parts: readonly Repair[]): { ordered: boolean; tooDear: boolean } {
  const { b, map } = g;
  const key = String(tile);
  const out = { ordered: false, tooDear: false };
  for (const part of parts) {
    const layer = part === 'mount' ? 'mount' : 'base';
    const what = map[layer][key];
    if (!what || g.b.jobs.some((j) => j.tile === tile && j.layer === layer)) continue;
    if (part === 'dents') {
      if (what.wrecked || (b.damage[key] ?? 0) <= 0) continue;
      addJob(g, { kind: 'repair', layer, tile, def: what.def });
      out.ordered = true;
      continue;
    }
    // A turret waits for the wall under it; without the wall's repair there is nothing to order.
    if (!what.wrecked || (part === 'mount' && map.base[key]?.wrecked && !orderedRepair(g, tile, 'base'))) continue;
    const paid = wreckPrice(g, what.def);
    if (b.materials < paid) {
      out.tooDear = true;
      continue;
    }
    addJob(g, { kind: 'repair', layer, tile, def: what.def, paid, needed: wreckTicks(g, what.def) });
    out.ordered = true;
  }
  return out;
}

export function needsRepair(g: Board, tile: TileIndex): boolean {
  const key = String(tile);
  return g.map.base[key]?.wrecked === true || g.map.mount[key]?.wrecked === true || (g.b.damage[key] ?? 0) > 0;
}

export function orderRepair(g: Battle, tile: TileIndex): CommandResult {
  if (!inBounds(g.map, tile) || !needsRepair(g, tile)) return no('notDamaged');
  const { ordered, tooDear } = repairAt(g, tile, ['base', 'mount', 'dents']);
  return ordered ? OK : no(tooDear ? 'noMaterials' : 'occupied');
}

/** Everything broken: outer walls first, then inner ones, then turrets, then dents, which cost nothing. */
export function orderRepairAll(g: Battle): CommandResult {
  const outer = (t: TileIndex): number => (isOuterTile(g.b, g.d.width, t) ? 0 : 1);
  const broken = Object.keys(g.map.base)
    .map(Number)
    .filter((t) => needsRepair(g, t))
    .sort((x, y) => outer(x) - outer(y) || x - y);
  if (broken.length === 0) return no('notDamaged');
  let ordered = false;
  let tooDear = false;
  for (const part of ['base', 'mount', 'dents'] as const) {
    for (const t of broken) {
      const r = repairAt(g, t, [part]);
      ordered ||= r.ordered;
      tooDear ||= r.tooDear;
    }
  }
  return ordered ? OK : no(tooDear ? 'noMaterials' : 'occupied');
}

export function cancelJob(g: Battle, id: number): CommandResult {
  const j = g.b.jobs.find((x) => x.id === id);
  if (!j) return no('noJob');
  const problem = cancelProblem(g, j);
  if (problem) return no(problem);
  cancel(g, j);
  return OK;
}

// ------------------------------------------------------------------------------------------------
// Doing the work
// ------------------------------------------------------------------------------------------------

/** Order in which otters take jobs: fallen walls, then everything that was ordered, then dents. */
export function jobRank(j: Job): 0 | 1 | 2 {
  if (j.kind !== 'repair') return 1;
  if (j.needed === 0) return 2;
  return j.layer === 'base' ? 0 : 1;
}

/** Can somebody start on it now? */
export function workable(g: Board, j: Job): boolean {
  if (g.b.raid && j.kind !== 'repair') return false;
  // A turret goes up only on a standing wall.
  return j.layer !== 'mount' || j.kind === 'demolish' || g.map.base[String(j.tile)]?.wrecked === false;
}

/** Nobody is walled in: what closes a tile is finished only once the tile is clear and nobody is cut off by it. */
function clear(g: Battle, j: Job): boolean {
  if (!jobCloses(g, j)) return true;
  const { otters, monsters } = g.b;
  return !jobTiles(g, j).some((t) => [...otters, ...monsters].some((who) => touches(g, who, t))) && !shutsIn(g, j);
}

/** One tick of work by an otter standing near it. */
export function workOn(g: Battle, j: Job): void {
  const { b } = g;
  if (j.kind === 'repair' && j.needed === 0) {
    const key = String(j.tile);
    const left = (b.damage[key] ?? 0) - (repairPerSecond(g) * repairPace(g)) / g.config.tickRate;
    if (left > 1e-9) {
      b.damage[key] = left;
      return;
    }
    delete b.damage[key];
    finish(g, j);
    return;
  }
  j.done = Math.min(j.needed, j.done + (j.kind === 'repair' ? repairPace(g) : 1));
  if (j.done < j.needed || !clear(g, j)) return;
  complete(g, j);
  finish(g, j);
}

function finish(g: Battle, j: Job): void {
  g.ctx.emit({ type: 'job.done', kind: j.kind, tile: j.tile });
  removeJob(g, j);
}

function complete(g: Battle, j: Job): void {
  const { b, config, map } = g;
  const derived = g.ctx.derived.map;
  const key = String(j.tile);
  if (j.layer === 'object') changeObjects(g, j);
  else if (j.kind === 'build') placeBuilding(map, config, derived, j.tile, j.def);
  else if (j.kind === 'repair') {
    repairTile(map, derived, j.tile);
    // A door that fell while it stood open comes back open, and closes like any other.
    if (j.layer === 'base' && map.base[key]?.door?.open) b.doors[key] = ticks(config, g.cfg.door.closeSeconds);
  }
  else if (j.kind === 'move') {
    removeBuilding(map, derived, j.from, 'mount');
    placeBuilding(map, config, derived, j.tile, j.def);
    delete b.reload[String(j.from)];
  } else {
    const wrecked = (j.layer === 'mount' ? map.mount[key] : map.base[key])?.wrecked === true;
    refund(g, j.def, wrecked);
    removeBuilding(map, derived, j.tile, j.layer);
    delete b.reload[key];
    if (j.layer === 'base') {
      delete b.damage[key];
      delete b.doors[key];
    }
  }
  edited(g);
}

function changeObjects(g: Battle, j: Job): void {
  const { b } = g;
  if (j.kind === 'build') {
    const made: DeckObject = { id: b.nextId++, def: j.def, tile: j.tile, turned: j.turned };
    b.objects.push(made);
  } else if (j.kind === 'move') {
    const o = b.objects.find((x) => x.id === j.from);
    if (o) {
      o.tile = j.tile;
      o.turned = j.turned;
    }
  } else {
    refund(g, j.def, false);
    b.objects = b.objects.filter((o) => o.tile !== j.tile);
  }
  b.objectsRev++;
}

function refund(g: Battle, def: string, wrecked: boolean): void {
  const share = wrecked ? g.cfg.work.rubbleRefund : g.cfg.work.demolishRefund;
  g.b.materials += Math.floor(priceOf(g, def) * share + 1e-9);
}
