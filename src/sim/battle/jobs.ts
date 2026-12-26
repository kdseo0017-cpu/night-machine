/**
 * Work for the otters: building, repairing, demolishing and moving. What a job costs is carried to its site
 * (src/sim/battle/work.ts) and is put down around it when the job is given up. Work is done only with the lever up, by
 * otters in work clothes. Plans can be made at any time.
 */
import type { Clock, CommandResult } from '../../core/types';
import { placeBuilding, removeBuilding, repairTile, swapBase } from '../map/edit';
import { inBounds } from '../map/tiles';
import type { TileIndex } from '../map/types';
import type { BattleConfig } from '../../config';
import { edited, halt, nobodyMay, ticks, touches, type Battle, type Board } from './battle';
import { reachesGuards } from './bunker';
import { takesWork } from './calendar';
import { isClear, littered, noPlaceFor } from './clearing';
import { cropGives, newCrop } from './crops';
import { FOUR, objectDef } from './derive';
import { addAll, addTo, change, haulStands, keepsFor, kindsIn, lacking, lay, lift, materials, objectBusy, putDown, rackAt, spread, supplied, type Pile } from './goods';
import { buildProblem, siteTiles, cancelProblem, cropProblem, demolishTarget, jobCloses, jobTiles, modulePrice, moduleWalls, mountMoveProblem, objectMoveProblem, priceOf, raisesWreck, replacedBy, replacing, type DemolishTarget, inWay, cutOffBy, rubbleUnder, shutsIn, otterFloor, yields } from './placement';
import { enclosedWith, joinModule, moduleDoor, shutModules, wayOutWith } from './modules';
import { outsiders } from './outside';
import { hangProblem, isHung } from './rig';
import { leftBy, mountAt, mountTiles } from './mounts';
import { isRaise, mendOf, raisedTo, raisePrice, raiseSeconds, stepOf } from './raise';
import { wake } from './needs';
import { putDownLoad } from './otters';
import { isOpen } from './research';
import { newMagazine, readAmmo } from './rounds';
import { raiseTier } from './tier';
import { turnsOf } from './turns';
import type { DeckObject, Goods, Job, Otter, Repair } from './types';
import { allAfter, goes, isSwap, isWaiting, mountLeaves, wallToCome, waitsInVain } from './waiting';
import { approach, FAR, reachOf } from './ways';

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });

type NewJob = Pick<Job, 'kind' | 'layer' | 'tile' | 'def'> & Partial<Job>;

export function addJob(g: Battle, j: NewJob): void {
  const { b } = g;
  const job: Job = { turned: false, flipped: false, from: -1, cost: {}, got: {}, done: 0, needed: 0, otter: -1, ...j, id: b.nextId++ };
  const placed = job.kind === 'build' || job.kind === 'move';
  const replaced = placed ? makeRoom(g, job.layer, jobTiles(g, job), isHung(g, job)) : false;
  // A turret needs the wall under it raised, and one that is to stand again on a wall does so on a better one as well.
  const aside = job.kind === 'repair' || isRaise(g.map, job) ? [] : b.jobs.filter((y) => yields(y) && jobTiles(g, y).some((t) => jobTiles(g, job).includes(t)) && !(placed && job.layer === 'mount' && y.layer !== 'mount'));
  for (const x of aside) cancel(g, x);
  // Rubble in the way is cleared as a part of the work, unless that is done before its turn comes.
  if (placed) for (const x of rubbleUnder(g, job.layer, jobTiles(g, job))) if (!clearedBefore(g, job, x)) job.needed += demolishTicks(g, x.def);
  b.jobs.push(job);
  // A wall that nobody has been told to raise yet does not come any more once something else is planned there.
  if (replaced || aside.length > 0 || (placed && job.layer !== 'mount')) dropVain(g);
}

/** Does another job clear this rubble before the turn of a plan? An order to do so, or a new wall under a turret. */
function clearedBefore(g: Board, job: Job, rubble: { layer: 'mount' | 'base'; tile: TileIndex }): boolean {
  return goes(g, rubble.layer, rubble.tile) !== null || (job.layer === 'mount' && g.b.jobs.some((j) => j.kind === 'build' && j.layer === 'base' && j.tile === rubble.tile));
}

/** An otter lets go of whatever it is doing: a job (what is done of it stays done), a device, a trip or a rock. It keeps what it carries. */
export function leaveWork(g: Battle, o: Otter): void {
  if (o.job < 0 && o.device < 0 && o.plot < 0 && !o.haul && !o.dig) return;
  const j = g.b.jobs.find((x) => x.id === o.job);
  if (j) j.otter = -1;
  o.job = -1;
  o.device = -1;
  o.plot = -1;
  o.dig = null;
  o.since = -1;
  o.haul = null;
  o.post = -1;
}

/** Calls off every trip that makes no sense any more, and every order to load a turret that is gone, after an edit of racks, objects or jobs. */
export function recheckHauls(g: Battle): void {
  for (const o of g.b.otters) {
    if (o.errand?.at === 'mount' && !readAmmo(g, o.errand.id)) o.errand = null;
    if (!o.haul || haulStands(g, o.haul)) continue;
    leaveWork(g, o);
    // Nobody hauls in combat gear.
    if (o.outfit === 'gear') putDownLoad(g, o);
  }
}

function removeJob(g: Battle, j: Job): void {
  const o = g.b.otters.find((x) => x.id === j.otter);
  if (o) leaveWork(g, o);
  for (const x of g.b.otters) if (x.errand?.at === 'job' && x.errand.id === j.id) x.errand = null;
  g.b.jobs.splice(g.b.jobs.indexOf(j), 1);
  // Nothing is in its way any more: what still lies there stays, and what is in somebody's paws gets to its place.
  for (const x of g.b.otters) {
    if (x.haul?.clears !== j.id) continue;
    if (x.carry) delete x.haul.clears;
    else leaveWork(g, x);
  }
  recheckHauls(g);
}

/** Gives a job up. What was brought to it is put down nearby. */
function cancel(g: Battle, j: Job): void {
  const { got } = j;
  j.got = {};
  removeJob(g, j);
  putDown(g, j.tile, got);
}

/** Gives up every plan whose turn never comes any more, down the chain. Not in the middle of an order: a wall that is being replaced looks gone. */
function dropVain(g: Battle): void {
  for (let j = g.b.jobs.find((x) => waitsInVain(g, x)); j; j = g.b.jobs.find((x) => waitsInVain(g, x))) cancel(g, j);
}

/** Gives a job up, and with it all that waits for it. */
function cancelWith(g: Battle, j: Job): void {
  for (const x of [j, ...allAfter(g, j)]) cancel(g, x);
}

/** Something new is planned here: the plans it takes the place of are called off. Were there any? What waited for them is looked at once the new plan is there. */
function makeRoom(g: Battle, layer: Job['layer'], tiles: readonly TileIndex[], hung = false): boolean {
  const gone = replacedBy(g, layer, tiles, hung);
  for (const x of gone) cancel(g, x);
  return gone.length > 0;
}

/**
 * A wall fell: every job on it, or bringing its turret elsewhere, is off. Only a turret that is to come here waits until the
 * wall is raised again, if it is.
 */
export function dropJobsAt(g: Battle, tile: TileIndex): void {
  const here = g.b.jobs.filter((x) => x.layer !== 'object' && x.layer !== 'deck' && [...jobTiles(g, x), ...leftBy(g, x)].includes(tile));
  const stays = here.filter((x) => x.layer === 'mount' && !leftBy(g, x).includes(tile) && (x.kind === 'build' || x.kind === 'move'));
  const left = mountLeaves(g, tile);
  // What waited for the wall to be taken down goes with that order.
  const off = here.filter((x) => !stays.includes(x)).flatMap((x) => (x.layer === 'base' && x.kind === 'demolish' ? [x, ...allAfter(g, x)] : [x]));
  for (const j of new Set(off)) cancel(g, j);
  for (const j of stays) {
    // The turret that was to make room lies in rubble now, and nobody else clears that.
    if (left) j.needed += demolishTicks(g, left.def);
    for (const o of g.b.otters) if (o.job === j.id || (o.haul?.to.at === 'job' && o.haul.to.id === j.id)) leaveWork(g, o);
  }
  dropVain(g);
}

// ------------------------------------------------------------------------------------------------
// Orders
// ------------------------------------------------------------------------------------------------

function buildTicks(g: Board, def: string): number {
  return ticks(g.config, g.cfg.structures[def]?.buildSeconds ?? g.cfg.objects[def]?.buildSeconds ?? g.cfg.day.crops[def]?.buildSeconds ?? 0);
}

function moveTicks(g: Board, def: string): number {
  return Math.max(ticks(g.config, g.cfg.work.moveLeast), Math.round(buildTicks(g, def) * g.cfg.work.moveShare));
}

function demolishTicks(g: Board, def: string): number {
  return Math.max(ticks(g.config, g.cfg.work.demolishLeast), Math.round(buildTicks(g, def) * g.cfg.work.demolishShare));
}

/**
 * Debug only: a turret stands on its walls at once, for a look at one that cannot be ordered yet. Nothing may be planned there,
 * and nobody fights. It is full. The books count what it costs as made and used up.
 */
export function putTurret(g: Battle, tile: TileIndex, def: string): CommandResult {
  const { b, config, map } = g;
  if (b.leverDown) return no('leverDown');
  if (!isOpen(g, def)) return no('needsResearch');
  const tiles = inBounds(map, tile) ? mountTiles(g, def, tile) : [];
  if (b.jobs.some((j) => (j.layer === 'mount' || j.layer === 'base') && [...jobTiles(g, j), ...leftBy(g, j)].some((t) => tiles.includes(t)))) return no('jobHere');
  const result = placeBuilding(map, config, g.ctx.derived.map, tile, def);
  if (!result.ok) return result;
  addAll(b.made, priceOf(g, def));
  addAll(b.used, priceOf(g, def));
  newMagazine(g, tile, def, true);
  edited(g);
  return OK;
}

/** A module to be joined to the machine: a plan like any other. */
export function orderModule(g: Battle, tile: TileIndex): void {
  const { module } = g.cfg.day;
  const work = module.buildSeconds + moduleWalls(g, tile).length * (g.cfg.structures[module.wall]?.buildSeconds ?? 0) * module.wallShare;
  addJob(g, { kind: 'build', layer: 'deck', tile, def: '', cost: modulePrice(g, tile), needed: ticks(g.config, work) });
}

export function orderBuild(g: Battle, def: string, tile: TileIndex, turned: boolean, flipped = false): CommandResult {
  const problem = buildProblem(g, def, tile, turned, flipped);
  if (problem) return no(problem);
  const layer = g.config.buildings[def]?.layer ?? 'object';
  // What is raised again is no new plan, but takes the place of one all the same.
  if (layer !== 'object' && raisesWreck(replacing(g, layer, def, tile).then, def, tile)) {
    makeRoom(g, layer, [tile]);
    const result = orderRepair(g, tile);
    dropVain(g);
    return result;
  }
  const stands = g.map.base[String(tile)];
  if (stands && isRaise(g.map, { kind: 'build', layer, tile })) {
    const to = raisedTo(g.cfg, stands.def, def);
    addJob(g, { kind: 'build', layer: 'base', tile, def: to, cost: raisePrice(g.cfg, stands.def, to), needed: ticks(g.config, raiseSeconds(g.cfg, stands.def, to)) });
    return OK;
  }
  plan(g, { kind: 'build', layer, tile, def, turned: layer === 'object' && turned, flipped: flipped && g.cfg.objects[def]?.front != null, needed: buildTicks(g, def) });
  return OK;
}

/** Plans something new. The first of its kind is cheaper, and a plan for it that makes room here no longer counts. */
function plan(g: Battle, j: NewJob): void {
  addJob(g, { ...j, cost: { ...priceOf(replacing(g, j.layer, j.def, j.tile, j.turned, j.flipped).then, j.def) } });
}

function takeDown(g: Battle, { layer, tile, def }: DemolishTarget): void {
  const o = layer === 'object' ? g.b.objects.find((x) => x.tile === tile && x.def === def) : undefined;
  addJob(g, { kind: 'demolish', layer, tile, def, turned: o?.turned === true, flipped: o?.flipped === true, needed: demolishTicks(g, def) });
}

/** Racks for a crop, on those of the tiles that can take one. */
export function orderCrops(g: Battle, tiles: readonly TileIndex[], def: string): CommandResult {
  if (!Object.prototype.hasOwnProperty.call(g.cfg.day.crops, def)) return no('unknownDef');
  if (!isOpen(g, def)) return no('needsResearch');
  let why: string | null = null;
  let some = false;
  for (const tile of tiles) {
    const problem = cropProblem(g, def, tile);
    if (problem) {
      why ??= problem;
      continue;
    }
    some = true;
    const { gone, same } = replacing(g, 'crop', def, tile);
    if (same) {
      for (const x of gone) cancel(g, x);
      dropVain(g);
      continue;
    }
    const old = isSwap(g, { kind: 'build', layer: 'crop', tile }) ? g.b.crops[String(tile)] : undefined;
    plan(g, { kind: 'build', layer: 'crop', tile, def, needed: buildTicks(g, def) + (old ? demolishTicks(g, old.def) : 0) });
  }
  return some ? OK : no(why ?? 'notDeck');
}

export function orderMountMove(g: Battle, from: TileIndex, to: TileIndex): CommandResult {
  const problem = mountMoveProblem(g, from, to);
  if (problem) return no(problem);
  const mount = mountAt(g, from);
  if (!mount) return no('noMount');
  addJob(g, { kind: 'move', layer: 'mount', tile: to, def: mount.def, from: mount.tile, needed: moveTicks(g, mount.def) });
  return OK;
}

export function orderObjectMove(g: Battle, id: number, tile: TileIndex, turned: boolean, flipped = false): CommandResult {
  const problem = objectMoveProblem(g, id, tile, turned, flipped);
  if (problem) return no(problem);
  const def = g.b.objects.find((o) => o.id === id)?.def ?? '';
  addJob(g, { kind: 'move', layer: 'object', tile, def, turned, flipped: flipped && g.cfg.objects[def]?.front != null, from: id, needed: moveTicks(g, def) });
  settle(g);
  return OK;
}

export function orderDemolish(g: Battle, tile: TileIndex): CommandResult {
  const target = demolishTarget(g, tile);
  if (typeof target === 'string') return no(target);
  takeDown(g, target);
  settle(g);
  return OK;
}

/** An object or a rack for a crop is about to go: nobody works it, and no trip brings anything to it. */
function settle(g: Battle): void {
  for (const o of g.b.otters) {
    const device = g.d.objects.get(o.device);
    if ((device && objectBusy(g, device)) || cropLeaves(g, o.plot)) leaveWork(g, o);
  }
  recheckHauls(g);
}

/** Is the rack for a crop on this tile to be taken down? For another one only once all that this needs is there, and never in a raid. */
export function cropLeaves(g: Board, tile: TileIndex): boolean {
  return g.b.jobs.some((j) => j.layer === 'crop' && j.tile === tile && (j.kind === 'demolish' || (!g.b.raid && isSwap(g, j) && supplied(j))));
}

/** A share of a price, item by item. The tiny slack keeps 0.25 x 120 from being rounded past its exact value. */
export function shareOf(price: Goods, share: number, up: boolean): Goods {
  const out: Goods = {};
  for (const item of Object.keys(price)) {
    const exact = (price[item] ?? 0) * share;
    change(out, item, up ? Math.ceil(exact - 1e-9) : Math.floor(exact + 1e-9));
  }
  return out;
}

export function wreckPrice(g: Board, def: string): Goods {
  const mend = mendOf(g.cfg, def);
  return mend ? { ...mend.cost } : shareOf(materials(g.cfg, priceOf(g, def)), g.cfg.work.wreckRepairShare, true);
}

/** Health one otter gives back per second while a raid is on: a share of what one basic monster takes. */
export function repairPerSecond(g: Board): number {
  const def = g.cfg.monsters[g.cfg.raids.monster];
  return def ? (def.wallDamage / def.strikeSeconds) * g.cfg.work.repairRatio : 0;
}

/** How much of that repair work gets done in one tick: more of it while no raid is on (director 2026-12-22). */
export function repairPace(g: Board): number {
  return g.b.raid ? 1 : g.cfg.work.calmRepairFactor;
}

/**
 * Work in a wreck, in ticks of one otter during a raid: its full health at the repair speed, or its building time
 * if it has none; some have a time of their own. Between raids each tick counts for more, so what is done stays done when a raid starts or ends.
 */
function wreckTicks(g: Board, def: string): number {
  const mend = mendOf(g.cfg, def);
  if (mend) return ticks(g.config, mend.seconds);
  const hp = g.cfg.structures[def]?.hp ?? 0;
  return hp > 0 ? Math.ceil((hp / repairPerSecond(g)) * g.config.tickRate) : buildTicks(g, def);
}

/** Is something planned for this layer of a tile, or furniture on its rubble? What is to be raised is mended until then. */
function isPlanned(g: Board, tile: TileIndex, layer: Job['layer']): boolean {
  const def = layer === 'mount' ? g.map.mount[String(tile)]?.def : undefined;
  const mine = def === undefined ? [tile] : mountTiles(g, def, tile);
  const meets = (j: Job): boolean => jobTiles(g, j).some((t) => mine.includes(t));
  return g.b.jobs.some((j) => (j.layer === layer && (layer === 'mount' ? meets(j) : j.tile === tile) && !isRaise(g.map, j)) || (j.layer === 'object' && j.kind !== 'demolish' && meets(j)));
}

function orderedRepair(g: Board, tile: TileIndex, layer: Job['layer']): boolean {
  return g.b.jobs.some((j) => j.kind === 'repair' && j.tile === tile && j.layer === layer);
}

/** Orders the given repairs of one tile, for a turret its top-left one. True when there was something to order. */
function repairAt(g: Battle, tile: TileIndex, parts: readonly Repair[]): boolean {
  const { b, map } = g;
  const key = String(tile);
  let ordered = false;
  for (const part of parts) {
    const layer = part === 'mount' ? 'mount' : 'base';
    const what = map[layer][key];
    if (!what || isPlanned(g, tile, layer)) continue;
    if (part === 'dents') {
      if (what.wrecked || (b.damage[key] ?? 0) <= 0) continue;
      addJob(g, { kind: 'repair', layer, tile, def: what.def });
      ordered = true;
      continue;
    }
    // A turret waits for the walls under it; without their repair there is nothing to order.
    if (!what.wrecked || (part === 'mount' && mountTiles(g, what.def, tile).some((t) => map.base[String(t)]?.wrecked && !orderedRepair(g, t, 'base')))) continue;
    addJob(g, { kind: 'repair', layer, tile, def: what.def, cost: wreckPrice(g, what.def), needed: wreckTicks(g, what.def) });
    ordered = true;
  }
  return ordered;
}

function broken(g: Board, tile: TileIndex, part: Repair): boolean {
  const key = String(tile);
  if (part === 'mount') return mountAt(g, tile)?.wrecked === true;
  return part === 'dents' ? (g.b.damage[key] ?? 0) > 0 : g.map.base[key]?.wrecked === true;
}

export function needsRepair(g: Board, tile: TileIndex, part?: 'base' | 'mount'): boolean {
  return (part !== 'mount' && (broken(g, tile, 'base') || broken(g, tile, 'dents'))) || (part !== 'base' && broken(g, tile, 'mount'));
}

/** `part` = only the wall or door, or only the turret; that one needs a wall that stands or is to be raised again. */
export function orderRepair(g: Battle, tile: TileIndex, part?: 'base' | 'mount'): CommandResult {
  if (!inBounds(g.map, tile) || !needsRepair(g, tile, part)) return no('notDamaged');
  const todo: { tile: TileIndex; part: Repair }[] = part === 'mount' ? [] : [{ tile, part: 'base' }, { tile, part: 'dents' }];
  const mount = part === 'base' ? null : mountAt(g, tile);
  // With a fallen turret come the walls that it needs, all of them.
  if (mount?.wrecked) todo.unshift(...mountTiles(g, mount.def, mount.tile).filter((t) => broken(g, t, 'base')).map((t) => ({ tile: t, part: 'base' as const })), { tile: mount.tile, part: 'mount' });
  const ordered = todo.filter((x) => repairAt(g, x.tile, [x.part]));
  if (ordered.length > 0) {
    g.b.spared = g.b.spared.filter((x) => !todo.some((y) => y.tile === x.tile && y.part === x.part));
    return OK;
  }
  return no(openRepairs(g).some((j) => jobTiles(g, j).includes(tile)) ? 'repairOrdered' : 'jobHere');
}

export function openRepairs(g: Board): Job[] {
  return g.b.jobs.filter((j) => j.kind === 'repair');
}

/**
 * Nobody has to be told to repair [director 2026-12-23]: what is damaged costs no goods; what fell does, so the player can
 * switch that off. What the player has called off stays as it is until it is ordered, or the switch is turned on again.
 */
export function orderRepairs(g: Battle): void {
  const { b, map } = g;
  if (b.spared.length > 0) b.spared = b.spared.filter((x) => broken(g, x.tile, x.part));
  const free = (tile: TileIndex, part: Repair): boolean => !b.spared.some((x) => x.tile === tile && x.part === part);
  for (const key of Object.keys(b.damage)) if (free(Number(key), 'dents')) repairAt(g, Number(key), ['dents']);
  if (!b.rebuild) return;
  for (const part of ['base', 'mount'] as const) for (const key of Object.keys(map[part])) if (map[part][key]?.wrecked && free(Number(key), part) && !(part === 'base' && standsAlone(g, Number(key)))) repairAt(g, Number(key), [part]);
}

/** A fallen door with nothing beside it in the hull, not even a plan: it is not raised by itself, or it would stand alone in the open. */
function standsAlone(g: Board, tile: TileIndex): boolean {
  const { base } = g.map;
  if (g.config.buildings[base[String(tile)]?.def ?? '']?.blocksMove !== false) return false;
  return !FOUR.some(([dx, dy]) => {
    const t = tile + dy * g.d.width + dx;
    return base[String(t)] !== undefined || g.b.jobs.some((j) => j.layer === 'base' && j.tile === t);
  });
}

export function setRebuild(g: Battle, on: boolean): CommandResult {
  const { b } = g;
  if (b.rebuild === on) return no('unchanged');
  b.rebuild = on;
  if (on) b.spared = [];
  else {
    for (const j of openRepairs(g)) if (j.needed > 0 && j.done === 0) cancel(g, j);
    dropVain(g);
  }
  // The plans are there with the order, while the game is paused too.
  if (on && !b.leverDown) orderRepairs(g);
  return OK;
}

/** A repair the player has called off is not ordered again by itself. */
function spareIt(g: Battle, tile: TileIndex, part: Repair): void {
  if (!g.b.spared.some((x) => x.tile === tile && x.part === part)) g.b.spared.push({ tile, part });
}

export function cancelJob(g: Battle, id: number): CommandResult {
  const j = g.b.jobs.find((x) => x.id === id);
  if (!j) return no('noJob');
  const problem = cancelProblem(g, j);
  if (problem) return no(problem);
  cancelWith(g, j);
  if (j.kind === 'repair') {
    const part: Repair = j.layer === 'mount' ? 'mount' : j.needed > 0 ? 'base' : 'dents';
    spareIt(g, j.tile, part);
    // A turret does not stand again on a wall that stays down: what lies ready for it is free.
    if (part === 'base') for (const x of openRepairs(g).filter((y) => y.layer === 'mount' && jobTiles(g, y).includes(j.tile))) {
      cancel(g, x);
      spareIt(g, x.tile, 'mount');
    }
  }
  dropVain(g);
  return OK;
}

// ------------------------------------------------------------------------------------------------
// Doing the work
// ------------------------------------------------------------------------------------------------

/** Does it mend or finish the hull? Those come first (docs/design/work-goods-building.md, 8.8). */
export function onHull(g: Board, j: Job): boolean {
  return j.kind === 'repair' && j.layer === 'base' && g.d.outer[j.tile] === 1;
}

/** What a raid leaves behind: repairs of the outer walls and doors, and of turrets. */
export function isAftermath(g: Board, j: Job): boolean {
  return onHull(g, j) || (j.kind === 'repair' && j.layer === 'mount');
}

/** Repairs come before all new building: outer walls and doors, then turrets, then the rest [director 2026-12-23]. */
export function rankOfJob(g: Board, j: Job): number {
  if (j.kind !== 'repair') return 3;
  return onHull(g, j) ? 0 : j.layer === 'mount' ? 1 : 2;
}

/** Why nobody works on a job yet; null = somebody does, or could any moment. */
export function jobWaits(g: Board, j: Job, clock: Clock): 'raid' | 'baseWrecked' | 'place' | 'notAnchored' | 'rock' | 'bunker' | 'guards' | 'inUse' | 'nobody' | 'noGoods' | 'noBench' | 'bench' | 'noWay' | 'noRoom' | 'sealsWay' | 'hours' | 'lever' | null {
  if (j.otter >= 0) return null;
  // With the lever down nobody builds.
  const shut = jobShut(g, j);
  if (g.b.leverDown) return shut === 'raid' ? 'raid' : 'lever';
  if (shut) return shut;
  if (waitsOpen(g, j)) return 'sealsWay';
  if (nobodyMay(g, 'construction')) return 'nobody';
  const short = lacking(g, j);
  if (short.some((item) => g.cfg.items[item]?.piece && !g.b.objects.some((o) => objectDef(g.cfg, o).device?.makes.includes(item)))) return 'noBench';
  if (shortGoods(g, j).length > 0) return 'noGoods';
  if (short.length > 0) return 'bench';
  if (!g.b.otters.some((o) => !o.down && approach(g, reachOf(g, o), siteTiles(g, j), () => true))) return 'noWay';
  if (noPlaceFor(g, j)) return 'noRoom';
  // What is lacking comes first: that the player can do something about.
  return builders(g).some((o) => takesWork(g.config, g.b, clock, o) || (o.haul?.to.at === 'job' && o.haul.to.id === j.id)) ? null : 'hours';
}

/** What is not aboard for a job. A part that has to be made for it first stands for what is lacking to make it, down to what no recipe makes. */
export function shortGoods(g: Board, j: Job): string[] {
  return kindsIn(g.cfg, turnsOf(g).lacks.get(j.id));
}

/** The otters that may build. */
export function builders(g: Board): Otter[] {
  return g.b.otters.filter((o) => !o.down && o.marks.construction !== 'never');
}

/** Is something on the part of the deck that is still open, where nobody works during a raid? */
function lies(g: Board, j: Job): 'open' | 'inside' {
  return jobTiles(g, j).some((t) => g.d.inside[t] !== 1) ? 'open' : 'inside';
}

/** What keeps everybody from a job at this time, goods aside. */
export function jobShut(g: Board, j: Job): 'raid' | 'baseWrecked' | 'place' | 'notAnchored' | 'rock' | 'bunker' | 'guards' | 'inUse' | null {
  const { b, map } = g;
  // Turrets move between raids only [director].
  if (b.raid && (j.layer === 'deck' || lies(g, j) === 'open' || isRaise(g.map, j) || isSwap(g, j) || (j.layer === 'mount' && j.kind === 'move'))) return 'raid';
  if (j.layer === 'deck') return b.travel.phase !== 'anchored' ? 'notAnchored' : inWay(g, j.tile) ?? (reachesGuards(g, j.tile) ? 'guards' : null);
  // A plan has its turn once its place is free, and its wall stands.
  if (isWaiting(g, j)) return j.layer === 'mount' && jobTiles(g, j).some((t) => wallToCome(g, t) !== null) ? 'baseWrecked' : 'place';
  // It stands on the ground before the hull.
  if (isHung(g, j) && b.travel.phase !== 'anchored') return 'notAnchored';
  // A turret goes up only on standing walls.
  if (j.layer === 'mount' && j.kind !== 'demolish' && jobTiles(g, j).some((t) => map.base[String(t)]?.wrecked !== false)) return 'baseWrecked';
  if (isRaise(map, j) && turretInWork(g, j.tile)) return 'inUse';
  // Whoever sows or harvests the old one finishes that.
  if (isSwap(g, j) && b.otters.some((o) => o.plot === j.tile)) return 'inUse';
  return j.layer === 'object' && objectInUse(g, j) ? (b.raid ? 'raid' : 'inUse') : null;
}

/** Is somebody mounting the turret of this wall, mending it or taking it off? */
function turretInWork(g: Board, tile: TileIndex): boolean {
  return g.b.jobs.some((j) => j.layer === 'mount' && j.otter >= 0 && [...jobTiles(g, j), ...leftBy(g, j)].includes(tile));
}

/** A bed somebody lies in, or a combat rack somebody changes at or that a raid needs, stays where it is. */
function objectInUse(g: Board, j: Job): boolean {
  if (j.kind === 'build') return false;
  const o = g.b.objects.find((x) => (j.kind === 'move' ? x.id === j.from : x.tile === j.tile));
  if (!o) return false;
  if (objectDef(g.cfg, o).gearRack) return g.b.raid !== null || g.b.otters.some((x) => x.swapping > 0);
  return g.b.otters.some((x) => x.bed === o.id);
}

/** May goods be brought to it at this time? To a plan only when its turn has come. */
export function jobTakes(g: Board, j: Job): boolean {
  const shut = jobShut(g, j);
  return shut === null || shut === 'inUse' || (shut === 'baseWrecked' && j.kind === 'repair');
}

/** May otters work on it at this time? */
export function jobOpen(g: Board, j: Job): boolean {
  return jobShut(g, j) === null;
}

/** It is as good as done, but the last step would shut somebody in or out: it stays open until there is another way. */
function waitsOpen(g: Board, j: Job): boolean {
  if (j.needed === 0 || j.done < j.needed) return false;
  if (shutsIn(g, j)) return true;
  // Nobody is cut off now, but whoever comes to close it would be.
  const may = sideToClose(g, j);
  return may !== null && !approach(g, { of: (t) => (otterFloor(g, t, 'ordered') ? 0 : FAR) }, siteTiles(g, j), may);
}

/** From where the last step of a job may be done, when it would cut a part of the deck off: not from in there. Null = from anywhere. */
export function sideToClose(g: Board, j: Job): ((t: TileIndex) => boolean) | null {
  if (j.needed === 0 || j.done < j.needed || !jobCloses(g, j)) return null;
  const lost = cutOffBy(g, j);
  const own = siteTiles(g, j);
  return lost.size === 0 ? null : (t) => !lost.has(t) && !own.includes(t);
}

/** Can somebody work on it now? Everything it needs has been brought, and nothing lies in its way. */
export function workable(g: Board, j: Job): boolean {
  return jobOpen(g, j) && supplied(j) && isClear(g, j) && !waitsOpen(g, j);
}

/** Goods that finishing the job leaves without a place: what comes free when something goes. Where something goes up on the deck nothing lies any more (./clearing.ts). */
function displaced(g: Board, j: Job): Pile {
  const out: Pile = { goods: {}, fresh: {} };
  const back = (goods: Goods, fresh: Record<string, number> = {}): void => {
    for (const item of kindsIn(g.cfg, goods)) addTo(out, g.cfg, item, goods[item] ?? 0, fresh[item] ?? 1);
  };
  const lying = (t: TileIndex): void => {
    const pile = lift(g, t);
    back(pile.goods, pile.fresh);
  };
  if (j.layer === 'crop') back(rackGives(g, j.tile));
  else if (j.kind === 'demolish') {
    const wrecked = (j.layer === 'mount' ? g.map.mount : g.map.base)[String(j.tile)]?.wrecked === true;
    back(refund(g, j.def, j.layer !== 'object' && wrecked));
    if (j.layer === 'mount') back(g.b.magazines[String(j.tile)]?.holds ?? {});
    const o = j.layer === 'object' ? g.b.objects.find((x) => x.tile === j.tile && x.def === j.def) : undefined;
    if (o) back(o.holds, o.fresh);
    if (o && objectDef(g.cfg, o).rackVolume > 0) lying(j.tile);
  } else if (j.kind !== 'repair' && j.layer === 'mount') {
    for (const x of rubbleUnder(g, j.layer, jobTiles(g, j))) back(refund(g, x.def, true));
  } else if (j.kind !== 'repair' && j.layer !== 'deck') {
    for (const x of rubbleUnder(g, j.layer, jobTiles(g, j))) back(refund(g, x.def, true));
    // What lies on the ground where something is hung on the hull comes aboard.
    if (isHung(g, j)) for (const t of jobTiles(g, j)) lying(t);
  }
  return out;
}

/** What taking down the thing on a tile gives back; the screen says it before the click. */
export function demolishGives(g: Board, tile: TileIndex): Goods {
  const target = demolishTarget(g, tile);
  if (typeof target === 'string') return {};
  return target.layer === 'crop' ? rackGives(g, tile) : refund(g, target.def, target.wrecked);
}

/** What the rack for a crop on a tile gives when it goes: its share of the price, and what has grown on it. */
export function rackGives(g: Board, tile: TileIndex): Goods {
  const crop = g.b.crops[String(tile)];
  const def = g.cfg.day.crops[crop?.def ?? ''];
  if (!crop || !def) return {};
  const out = refund(g, crop.def, false);
  change(out, def.item, cropGives(g.cfg, crop));
  return out;
}

/** Its share of the price, kind by kind (`StructureDef.back`): of a wall all steel and no stone [director]. */
function refund(g: Board, def: string, wrecked: boolean): Goods {
  const price = priceOf(g, def);
  const shares = g.cfg.structures[def]?.back ?? {};
  const out: Goods = {};
  if (wrecked) {
    const made = materials(g.cfg, price);
    for (const item of Object.keys(made)) Object.assign(out, shareOf({ [item]: made[item] ?? 0 }, Math.min(g.cfg.work.rubbleRefund, shares[item] ?? 1), false));
    return out;
  }
  for (const item of Object.keys(price)) {
    const share = g.cfg.items[item]?.piece ? 1 : (shares[item] ?? g.cfg.work.demolishRefund);
    Object.assign(out, shareOf({ [item]: price[item] ?? 0 }, share, false));
  }
  return out;
}

/**
 * Nobody is walled in: what closes a tile is finished only once no monster stands there and no otter is cut off by it.
 * Otters on the tile itself step to the nearest free one.
 */
function clear(g: Battle, j: Job): boolean {
  const tiles = jobTiles(g, j);
  // Nobody outside is built over by a new module, or left without a way in.
  if (j.layer === 'deck') {
    // Nor closed in by it on ground from which there is no way.
    const lost = enclosedWith(g, j.tile);
    if ([...g.b.otters, ...g.b.monsters].some((who) => lost.some((t) => touches(g, who, t)))) return false;
    return !g.b.otters.some((o) => tiles.some((t) => touches(g, o, t))) && (outsiders(g).length === 0 || wayOutWith(g, j.tile, moduleDoor(g, j.tile)));
  }
  if (!jobCloses(g, j)) return true;
  if (g.b.monsters.some((m) => tiles.some((t) => touches(g, m, t))) || shutsIn(g, j)) return false;
  const inWay = g.b.otters.filter((o) => tiles.some((t) => touches(g, o, t)));
  const lost = inWay.length > 0 ? cutOffBy(g, j) : new Set<TileIndex>();
  const free = freeTiles(g, j.tile, tiles).filter((t) => !lost.has(t));
  if (free.length < inWay.length) return false;
  for (const [i, o] of inWay.entries()) {
    const to = free[i] as TileIndex;
    halt(o);
    o.x = to % g.d.width;
    o.y = Math.floor(to / g.d.width);
    if (o.post >= 0 && tiles.includes(o.post)) o.post = -1;
  }
  if (inWay.length > 0) g.d.inStale = true;
  return true;
}

/** Floor nobody stands on, the nearest to a tile first. */
function freeTiles(g: Battle, around: TileIndex, without: readonly TileIndex[]): TileIndex[] {
  const { otters, monsters } = g.b;
  return spread(g, around, without).filter((t) => !without.includes(t) && ![...otters, ...monsters].some((who) => touches(g, who, t)));
}

/** One tick of work by an otter standing near it, at `speed`. In a raid nobody repairs faster than the limit [director]. */
export function workOn(g: Battle, j: Job, speed: number): void {
  const { b } = g;
  const pace = j.kind === 'repair' && b.raid ? Math.min(1, speed) : speed;
  if (j.kind === 'repair' && j.needed === 0) {
    const key = String(j.tile);
    const left = (b.damage[key] ?? 0) - (repairPerSecond(g) * repairPace(g) * pace) / g.config.tickRate;
    if (left > 1e-9) {
      b.damage[key] = left;
      return;
    }
    delete b.damage[key];
    finish(g, j, { goods: {}, fresh: {} });
    return;
  }
  j.done = Math.min(j.needed, j.done + pace * (j.kind === 'repair' ? repairPace(g) : 1));
  if (j.done < j.needed) return;
  if (clear(g, j)) finish(g, j, complete(g, j));
  // Nobody stands before what has to stay open for now.
  else if (shutsIn(g, j)) {
    const o = g.b.otters.find((x) => x.id === j.otter);
    if (o) leaveWork(g, o);
  }
}

/** The job is off the list before its goods are put down, so that the tile it took up counts as floor again. */
function finish(g: Battle, j: Job, pile: Pile): void {
  g.ctx.emit({ type: 'job.done', kind: j.kind, tile: j.tile });
  removeJob(g, j);
  putDown(g, j.tile, pile.goods, pile.fresh);
  recheckHauls(g);
}

/** Makes the job's change to the base. Returns the goods that have to go somewhere else now. */
function complete(g: Battle, j: Job): Pile {
  const { b, config, map } = g;
  const derived = g.ctx.derived.map;
  const key = String(j.tile);
  addAll(b.used, j.got);
  j.got = {};
  j.cost = {};
  if (j.kind === 'upgrade') {
    raiseTier(g);
    return { goods: {}, fresh: {} };
  }
  // What a building gives back comes into being as goods.
  if (j.layer === 'crop') addAll(b.made, rackGives(g, j.tile));
  else if (j.kind === 'demolish') addAll(b.made, refund(g, j.def, j.layer !== 'object' && (j.layer === 'mount' ? map.mount : map.base)[key]?.wrecked === true));
  const rubble = j.kind === 'build' || j.kind === 'move' ? rubbleUnder(g, j.layer, jobTiles(g, j)) : [];
  for (const x of rubble) addAll(b.made, refund(g, x.def, true));
  const pile = displaced(g, j);
  for (const x of rubble) {
    removeBuilding(map, config, derived, x.tile, x.layer);
    if (x.layer === 'base') delete b.doors[String(x.tile)];
  }
  if (j.layer === 'deck') {
    joinModule(g, j.tile);
    // Plans for the hull that now have no place there are off.
    for (const x of b.jobs.filter((y) => y.kind === 'build' && isHung(g, y))) if (hangProblem(g, x.tile, x)) cancel(g, x);
    // Closed at once, unless a wall of the older part lies in rubble: that is no news of its own.
    shutModules(g, true);
  } else if (j.layer === 'object') changeObjects(g, j);
  else if (j.layer === 'crop') {
    if (j.kind === 'build') b.crops[key] = newCrop(j.def);
    else delete b.crops[key];
    b.objectsRev++;
  } else if (isRaise(map, j)) raise(g, j);
  else if (j.kind === 'build') {
    placeBuilding(map, config, derived, j.tile, j.def);
    if (j.layer === 'mount') newMagazine(g, j.tile, j.def);
  }
  else if (j.kind === 'repair') {
    repairTile(map, config, derived, j.tile);
    if (j.layer === 'mount') newMagazine(g, j.tile, j.def);
    // A door that fell while it stood open comes back open, and closes like any other.
    if (j.layer === 'base' && map.base[key]?.door?.open) b.doors[key] = ticks(config, g.cfg.door.closeSeconds);
  } else if (j.kind === 'move') {
    removeBuilding(map, config, derived, j.from, 'mount');
    placeBuilding(map, config, derived, j.tile, j.def);
    // Its rounds come along.
    const magazine = b.magazines[String(j.from)];
    delete b.magazines[String(j.from)];
    if (magazine) b.magazines[key] = magazine;
  } else {
    removeBuilding(map, config, derived, j.tile, j.layer);
    if (j.layer === 'mount') delete b.magazines[key];
    if (j.layer === 'base') {
      delete b.damage[key];
      delete b.doors[key];
    }
  }
  if (j.layer === 'base') shutModules(g);
  edited(g);
  return pile;
}

/**
 * The better wall or door takes the place of the one that stands, with its turret, open or locked as it was. A higher step
 * is whole. Where a wall only becomes a door of its step, the damage stays: else that were the quickest repair.
 */
function raise(g: Battle, j: Job): void {
  const { b, map } = g;
  const from = map.base[String(j.tile)]?.def ?? '';
  if (!swapBase(map, g.config, g.ctx.derived.map, j.tile, j.def).ok) return;
  const repairs = openRepairs(g).filter((x) => x.layer === 'base' && x.tile === j.tile);
  if (stepOf(g.cfg, j.def) > stepOf(g.cfg, from)) {
    delete b.damage[String(j.tile)];
    for (const x of repairs) removeJob(g, x);
  } else for (const x of repairs) x.def = j.def;
  g.ctx.emit({ type: 'wall.raised', tile: j.tile, from, def: j.def });
}

/** An object goes to another place: whoever worked at it, or was on the way to it, looks for it again. */
export function lookAgain(g: Battle, o: DeckObject): void {
  for (const x of g.b.otters) {
    const picks = x.haul && [...x.haul.picks.map((p) => p.from), x.haul.to];
    if (x.device === o.id || picks?.some((p) => p.at === 'object' && p.id === o.id)) leaveWork(g, x);
    if (x.bed === o.id && !x.asleep && !x.down && !x.care) x.bed = -1;
  }
}

/** What a new rack accepts: like the one of its kind that it touches, else what is usual. */
export function newAccepts(g: Board, j: Job): string[] {
  const beside = FOUR.map(([dx, dy]) => rackAt(g, j.tile + dy * g.d.width + dx)).find((o) => o?.def === j.def);
  return beside ? [...beside.accepts] : usualAccepts(g.cfg, j.def);
}

/** What lay in the way is gone already; what a rack or a tank holds itself from now on lies in it (./clearing.ts). */
function changeObjects(g: Battle, j: Job): void {
  const { b, cfg } = g;
  const def = cfg.objects[j.def];
  const fill = (o: DeckObject): void => {
    if (!def?.tankVolume) return;
    for (const t of littered(g, j)) {
      const pile = lift(g, t);
      for (const item of kindsIn(cfg, pile.goods)) change(o.holds, item, pile.goods[item] ?? 0);
    }
  };
  if (j.kind === 'build') {
    const made = makeObject(cfg, b.nextId++, j.def, j.tile, j.turned, j.flipped);
    if (def?.rackVolume) made.accepts = newAccepts(g, j);
    fill(made);
    b.objects.push(made);
  } else if (j.kind === 'move') {
    const o = b.objects.find((x) => x.id === j.from);
    if (!o) return;
    if (def?.rackVolume && o.tile !== j.tile) {
      const cargo = lift(g, o.tile);
      for (const item of kindsIn(cfg, cargo.goods)) lay(g, j.tile, item, cargo.goods[item] ?? 0, cargo.fresh[item] ?? 1);
    }
    fill(o);
    lookAgain(g, o);
    o.tile = j.tile;
    o.turned = j.turned;
    o.flipped = j.flipped;
  } else {
    const gone = b.objects.find((o) => o.tile === j.tile);
    b.objects = b.objects.filter((o) => o !== gone);
    for (const o of b.otters) {
      if (gone && o.bed === gone.id) wake(g, o, true);
      if (gone && o.errand?.at === 'object' && o.errand.id === gone.id) o.errand = null;
    }
  }
  b.objectsRev++;
}

/** Racks take no fuel, and freezer racks only what spoils. */
function usualAccepts(cfg: BattleConfig, def: string): string[] {
  const what = cfg.objects[def];
  return what?.rackVolume ? Object.keys(cfg.items).filter((item) => !cfg.items[item]?.fuel && (what.coolDraw === 0 || keepsFor(cfg, item) !== null)) : [];
}

/** A deck object as it is when it is new. */
export function makeObject(cfg: BattleConfig, id: number, def: string, tile: TileIndex, turned: boolean, flipped = false): DeckObject {
  const what = cfg.objects[def];
  return { id, def, tile, turned, flipped, accepts: usualAccepts(cfg, def), makes: what?.device?.makes[0] ?? '', progress: 0, holds: {}, fresh: {}, on: true, cold: 0 };
}
