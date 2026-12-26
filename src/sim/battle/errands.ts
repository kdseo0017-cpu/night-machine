/**
 * An order by hand [director 2026-12-23]: one otter does one thing first, then goes back to its own order of work
 * (docs/design/work-goods-building.md, 13.10). Here is what can be ordered; ./mind.ts sees to it that it is done.
 */
import { inBounds } from '../map/tiles';
import type { CommandResult } from '../../core/types';
import type { TileIndex } from '../map/types';
import type { Battle, Board } from './battle';
import { isCalled } from './care';
import { noPlaceFor } from './clearing';
import { objectDef } from './derive';
import { nextPiece, placeOffered } from './devices';
import { atHand, lacking, leaveMeal, objectAt, objectBusy } from './goods';
import { jobShut, needsRepair, orderRepair, wreckPrice } from './jobs';
import { mountAt } from './mounts';
import { digAt, findDig, hasPlace, isMarked } from './outside';
import { jobTiles, siteTiles } from './placement';
import { isRaise } from './raise';
import { turnsOf } from './turns';
import type { Errand, Job, Otter } from './types';
import { isWaiting } from './waiting';
import { FAR, approach, canGoOut, reachOf, seatsOf } from './ways';
import { beginStint, fedWithin } from './work';

/** What an otter could be sent to on a tile: a plan, something damaged that nobody is to repair yet, a machine to work at, a place that is marked for digging. */
type Target = Errand | { at: 'repair' };

function errandAt(g: Board, tile: TileIndex): Target | null {
  if (!inBounds(g.map, tile)) return null;
  // Of two repairs the wall comes first: the turret waits for it. A plan that waits comes after what it waits for, and a raise that has to wait keeps nobody from the rest.
  const turn = (j: Job): number => (isWaiting(g, j) || (isRaise(g.map, j) && (jobShut(g, j) !== null || lacking(g, j).length > 0)) ? 2 : j.kind === 'repair' && j.layer === 'mount' ? 1 : 0);
  const [first] = g.b.jobs.filter((j) => jobTiles(g, j).includes(tile)).sort((p, q) => turn(p) - turn(q));
  // A large gun waits for every wall of its block: whoever is sent to it from another tile raises the fallen one first.
  const below = first?.kind === 'repair' && first.layer === 'mount' ? jobTiles(g, first) : [];
  const job = g.b.jobs.find((j) => j.kind === 'repair' && j.layer === 'base' && below.includes(j.tile) && g.map.base[String(j.tile)]?.wrecked) ?? first;
  const object = objectAt(g, tile);
  const device = object && objectDef(g.cfg, object).device;
  const machine: Target | null = object && device?.crewed && device.column !== '' ? { at: 'object', id: object.id } : null;
  // A machine works on while a plan waits for its place, unless it is given up.
  if (job && !(object && machine && isWaiting(g, job) && !objectBusy(g, object))) return { at: 'job', id: job.id };
  if (needsRepair(g, tile)) return { at: 'repair' };
  return machine ?? (isMarked(g, tile) && digAt(g, tile) ? { at: 'dig', id: tile } : null);
}

/** Is there anything on this tile that an otter could be sent to? One that sleeps or is down says so when it is asked. */
export function takesErrand(g: Board, o: Otter, tile: TileIndex): boolean {
  return !isCalled(g, o) && errandAt(g, tile) !== null;
}

function resting(o: Otter): boolean {
  return o.asleep || o.activity === 'cure';
}

export const sameErrand = (p: Errand | null, q: Errand | null): boolean => p !== null && q !== null && p.at === q.at && p.id === q.id;

/** Why this otter cannot be sent to do what is on the tile, or null. The screen asks the same before it offers it. */
export function errandProblem(g: Board, id: number, tile: TileIndex): string | null {
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return 'noOtter';
  if (o.down) return 'otterDown';
  if (isCalled(g, o)) return 'otterCalled';
  if (resting(o)) return 'otterRests';
  const target = errandAt(g, tile);
  if (!target) return 'empty';
  const reach = reachOf(g, o);
  const anywhere = (): boolean => true;
  if (target.at === 'object') {
    const device = g.d.objects.get(target.id);
    if (!device) return 'empty';
    if (sameErrand(o.errand, target)) return 'unchanged';
    if (!placeOffered(g, device)) return 'standsStill';
    if (!seatsOf(g, target.id).some((t) => reach.of(t) < FAR)) return 'unreachable';
    return fedWithin(g, reach, device, nextPiece(g, device).item) ? null : 'noGoods';
  }
  if (target.at === 'dig') {
    if (sameErrand(o.errand, target)) return 'unchanged';
    if (g.b.raid) return 'raidActive';
    if (g.b.travel.phase !== 'anchored' || g.b.travel.leaving) return 'notAnchored';
    // The dark is near.
    if (!canGoOut(g)) return 'darkNear';
    if (!hasPlace(g, digAt(g, tile)?.item ?? '', o)) return 'noPlace';
    return findDig(g, o, reach, undefined, tile) ? null : 'unreachable';
  }
  const job = target.at === 'job' ? g.b.jobs.find((j) => j.id === target.id) : undefined;
  if (target.at === 'job' && sameErrand(o.errand, target)) return 'unchanged';
  const shut = job && jobShut(g, job);
  if (shut) return shut === 'raid' ? 'raidActive' : shut;
  if (!approach(g, reach, job ? siteTiles(g, job) : [tile], anywhere)) return 'unreachable';
  // Told so, it comes before all other plans.
  if (job) return lacking(g, job, turnsOf(g, job.id)).length > 0 ? 'noGoods' : noPlaceFor(g, job) ? 'noRoom' : null;
  const wreck = [g.map.base[String(tile)], mountAt(g, tile)].find((x) => x?.wrecked);
  const price = wreck ? wreckPrice(g, wreck.def) : {};
  return Object.keys(price).some((item) => atHand(g, item) < (price[item] ?? 0)) ? 'noGoods' : null;
}

export function orderErrand(g: Battle, id: number, tile: TileIndex): CommandResult {
  const reason = errandProblem(g, id, tile);
  const o = g.b.otters.find((x) => x.id === id);
  if (reason || !o) return { ok: false, reason: reason ?? 'noOtter' };
  // What is damaged is on order with this, also when the player had called it off.
  if (errandAt(g, tile)?.at === 'repair') orderRepair(g, tile);
  const target = errandAt(g, tile);
  if (!target || target.at === 'repair') return { ok: false, reason: 'empty' };
  // Whoever was sent there before does its own work again.
  for (const x of g.b.otters) if (sameErrand(x.errand, target)) x.errand = null;
  o.errand = target;
  if ((target.at === 'object' && o.device === target.id) || (target.at === 'dig' && o.dig?.tile === target.id)) beginStint(g, o);
  // It turns back on its way to an ordinary meal. One that has begun is finished, like fuel for the generator and care.
  if (o.meal && !o.care && o.meal.left === 0 && o.hunger >= g.cfg.day.hunger.low) {
    leaveMeal(g, o);
    o.post = -1;
  }
  o.lookAt = g.tick;
  return { ok: true };
}
