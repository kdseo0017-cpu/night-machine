/**
 * Work for the otters: building, repairing, demolishing and moving. What a job costs is carried to its site
 * (src/sim/battle/work.ts) and is put down around it when the job is given up. Work is done only with the lever up, by
 * otters in work clothes; during a raid only repairs go on.
 */
import type { CommandResult } from '../../core/types';
import { placeBuilding, removeBuilding, repairTile } from '../map/edit';
import { inBounds } from '../map/tiles';
import type { TileIndex } from '../map/types';
import type { BattleConfig } from '../../config';
import { edited, halt, ticks, touches, type Battle, type Board } from './battle';
import { isOuterTile, objectDef } from './derive';
import { addAll, change, haulStands, lacking, objectBusy, putDown, rackAt, spread, supplied } from './goods';
import { buildProblem, canReach, cancelProblem, demolishTarget, jobCloses, jobTiles, mountMoveProblem, objectMoveProblem, priceOf, shutsIn } from './placement';
import type { DeckObject, Goods, Job, Otter } from './types';

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });

type NewJob = Pick<Job, 'kind' | 'layer' | 'tile' | 'def'> & Partial<Job>;

function addJob(g: Battle, j: NewJob): void {
  const { b } = g;
  b.jobs.push({ turned: false, from: -1, cost: {}, got: {}, done: 0, needed: 0, otter: -1, ...j, id: b.nextId++ });
}

/** An otter lets go of whatever it is doing: a job (what is done of it stays done), a device or a trip. It keeps what it carries. */
export function leaveWork(g: Battle, o: Otter): void {
  if (o.job < 0 && o.device < 0 && !o.haul) return;
  const j = g.b.jobs.find((x) => x.id === o.job);
  if (j) j.otter = -1;
  o.job = -1;
  o.device = -1;
  o.haul = null;
  o.post = -1;
}

/** Calls off every trip that makes no sense any more, after an edit of racks, objects or jobs. */
export function recheckHauls(g: Battle): void {
  for (const o of g.b.otters) if (o.haul && !haulStands(g, o.haul)) leaveWork(g, o);
}

function removeJob(g: Battle, j: Job): void {
  const o = g.b.otters.find((x) => x.id === j.otter);
  if (o) leaveWork(g, o);
  g.b.jobs.splice(g.b.jobs.indexOf(j), 1);
  recheckHauls(g);
}

/** Gives a job up. What was brought to it is put down nearby. */
function cancel(g: Battle, j: Job): void {
  const { got } = j;
  j.got = {};
  removeJob(g, j);
  putDown(g, j.tile, got);
}

/** A wall fell: every job on it, or bringing its turret elsewhere, is off. */
export function dropJobsAt(g: Battle, tile: TileIndex): void {
  for (const j of g.b.jobs.filter((x) => x.layer !== 'object' && (x.tile === tile || x.from === tile))) cancel(g, j);
}

// ------------------------------------------------------------------------------------------------
// Orders
// ------------------------------------------------------------------------------------------------

function buildTicks(g: Board, def: string): number {
  return ticks(g.config, g.cfg.structures[def]?.buildSeconds ?? g.cfg.objects[def]?.buildSeconds ?? 0);
}

export function orderBuild(g: Battle, def: string, tile: TileIndex, turned: boolean): CommandResult {
  const problem = buildProblem(g, def, tile, turned);
  if (problem) return no(problem);
  const layer = g.config.buildings[def]?.layer ?? 'object';
  addJob(g, { kind: 'build', layer, tile, def, turned: layer === 'object' && turned, cost: { ...priceOf(g, def) }, needed: buildTicks(g, def) });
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
  settle(g);
  return OK;
}

export function orderDemolish(g: Battle, tile: TileIndex): CommandResult {
  const target = demolishTarget(g, tile);
  if (typeof target === 'string') return no(target);
  addJob(g, { kind: 'demolish', layer: target.layer, tile: target.tile, def: target.def, needed: ticks(g.config, g.cfg.work.demolishSeconds) });
  settle(g);
  return OK;
}

/** An object is about to go: nobody works it, and no trip brings anything to it. */
function settle(g: Battle): void {
  for (const o of g.b.otters) {
    const device = g.d.objects.get(o.device);
    if (device && objectBusy(g, device)) leaveWork(g, o);
  }
  recheckHauls(g);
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
  return shareOf(priceOf(g, def), g.cfg.work.wreckRepairShare, true);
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

/** Orders the given repairs of one tile. True when there was something to order. */
function repairAt(g: Battle, tile: TileIndex, parts: readonly Repair[]): boolean {
  const { b, map } = g;
  const key = String(tile);
  let ordered = false;
  for (const part of parts) {
    const layer = part === 'mount' ? 'mount' : 'base';
    const what = map[layer][key];
    if (!what || g.b.jobs.some((j) => j.tile === tile && j.layer === layer)) continue;
    if (part === 'dents') {
      if (what.wrecked || (b.damage[key] ?? 0) <= 0) continue;
      addJob(g, { kind: 'repair', layer, tile, def: what.def });
      ordered = true;
      continue;
    }
    // A turret waits for the wall under it; without the wall's repair there is nothing to order.
    if (!what.wrecked || (part === 'mount' && map.base[key]?.wrecked && !orderedRepair(g, tile, 'base'))) continue;
    addJob(g, { kind: 'repair', layer, tile, def: what.def, cost: wreckPrice(g, what.def), needed: wreckTicks(g, what.def) });
    ordered = true;
  }
  return ordered;
}

/** What "repair all" would order now: everything broken that nothing is planned for. */
export function repairsToOrder(g: Board): { layer: 'base' | 'mount'; tile: TileIndex; def: string; wrecked: boolean }[] {
  return (['base', 'mount'] as const).flatMap((layer) =>
    Object.entries(g.map[layer])
      .map(([key, x]) => ({ layer, tile: Number(key), def: x.def, wrecked: x.wrecked }))
      .filter((x) => (x.wrecked || (layer === 'base' && (g.b.damage[String(x.tile)] ?? 0) > 0)) && !g.b.jobs.some((j) => j.tile === x.tile && j.layer === layer)),
  );
}

export function needsRepair(g: Board, tile: TileIndex): boolean {
  const key = String(tile);
  return g.map.base[key]?.wrecked === true || g.map.mount[key]?.wrecked === true || (g.b.damage[key] ?? 0) > 0;
}

export function orderRepair(g: Battle, tile: TileIndex): CommandResult {
  if (!inBounds(g.map, tile) || !needsRepair(g, tile)) return no('notDamaged');
  if (repairAt(g, tile, ['base', 'mount', 'dents'])) return OK;
  return no(openRepairs(g).some((j) => j.tile === tile) ? 'repairOrdered' : 'jobHere');
}

export function openRepairs(g: Board): Job[] {
  return g.b.jobs.filter((j) => j.kind === 'repair');
}

/** After a raid whatever is damaged but still stands is repaired without a word; wrecks cost goods and wait for an order. */
export function repairDents(g: Battle): void {
  for (const key of Object.keys(g.b.damage)) repairAt(g, Number(key), ['dents']);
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
  for (const part of ['base', 'mount', 'dents'] as const) for (const t of broken) if (repairAt(g, t, [part])) ordered = true;
  if (ordered) return OK;
  // Nothing new to order: everything is under way, or the wrecks wait for goods, or something else is planned there.
  const open = openRepairs(g);
  if (open.some((j) => lacking(g, j).length > 0)) return no('repairNoGoods');
  return no(open.length > 0 ? 'allOrdered' : 'jobHere');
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

/** Order in which otters take jobs: damaged walls, then everything else. */
export function jobRank(j: Job): 0 | 1 {
  return j.kind === 'repair' && j.layer === 'base' ? 0 : 1;
}

/** Why nobody works on a job yet; null = somebody does, or could any moment. */
export function jobWaits(g: Board, j: Job): 'raid' | 'baseWrecked' | 'noGoods' | 'noWay' | null {
  if (j.otter >= 0) return null;
  if (g.b.raid && j.kind !== 'repair') return 'raid';
  if (!jobOpen(g, j)) return 'baseWrecked';
  if (lacking(g, j).length > 0) return 'noGoods';
  return g.b.otters.some((o) => !o.down && canReach(g, o, jobTiles(g, j))) ? null : 'noWay';
}

/** May goods be brought to it at this time? During a raid only repairs go on. */
export function jobTakes(g: Board, j: Job): boolean {
  return !g.b.raid || j.kind === 'repair';
}

/** May otters work on it at this time? */
export function jobOpen(g: Board, j: Job): boolean {
  if (!jobTakes(g, j)) return false;
  // A turret goes up only on a standing wall.
  return j.layer !== 'mount' || j.kind === 'demolish' || g.map.base[String(j.tile)]?.wrecked === false;
}

/** Can somebody work on it now? Everything it needs has been brought. */
export function workable(g: Board, j: Job): boolean {
  return jobOpen(g, j) && supplied(j);
}

/** Goods that finishing the job leaves without a place: what lies where something goes up, what comes free when something goes. */
function displaced(g: Board, j: Job): Goods {
  const out: Goods = {};
  if (j.kind === 'demolish') {
    const wrecked = (j.layer === 'mount' ? g.map.mount : g.map.base)[String(j.tile)]?.wrecked === true;
    addAll(out, shareOf(priceOf(g, j.def), j.layer !== 'object' && wrecked ? g.cfg.work.rubbleRefund : g.cfg.work.demolishRefund, false));
    if (j.layer === 'object') {
      const o = g.d.objects.get(g.d.objectOn[j.tile] as number);
      if (o) addAll(out, o.holds);
      if (o && objectDef(g.cfg, o).rackVolume > 0) addAll(out, g.b.stock[String(j.tile)] ?? {});
    }
  } else if (j.kind !== 'repair' && j.layer !== 'mount') {
    const moved = j.kind === 'move' ? g.d.objects.get(j.from) : undefined;
    for (const t of jobTiles(g, j)) if (!(moved && moved.tile === t)) addAll(out, g.b.stock[String(t)] ?? {});
  }
  return out;
}

/**
 * Nobody is walled in: what closes a tile is finished only once no monster stands there and no otter is cut off by it.
 * Otters on the tile itself step to the nearest free one.
 */
function clear(g: Battle, j: Job): boolean {
  if (!jobCloses(g, j)) return true;
  const tiles = jobTiles(g, j);
  if (g.b.monsters.some((m) => tiles.some((t) => touches(g, m, t))) || shutsIn(g, j)) return false;
  const inWay = g.b.otters.filter((o) => tiles.some((t) => touches(g, o, t)));
  const free = freeTiles(g, j.tile, tiles);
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
    finish(g, j, {});
    return;
  }
  j.done = Math.min(j.needed, j.done + (j.kind === 'repair' ? repairPace(g) : 1));
  if (j.done < j.needed || !clear(g, j)) return;
  finish(g, j, complete(g, j));
}

/** The job is off the list before its goods are put down, so that the tile it took up counts as floor again. */
function finish(g: Battle, j: Job, goods: Goods): void {
  g.ctx.emit({ type: 'job.done', kind: j.kind, tile: j.tile });
  removeJob(g, j);
  putDown(g, j.tile, goods);
  recheckHauls(g);
}

/** Makes the job's change to the base. Returns the goods that have to go somewhere else now. */
function complete(g: Battle, j: Job): Goods {
  const { b, config, map } = g;
  const derived = g.ctx.derived.map;
  const key = String(j.tile);
  addAll(b.used, j.got);
  j.got = {};
  j.cost = {};
  const goods = displaced(g, j);
  if (j.layer === 'object') changeObjects(g, j);
  else if (j.kind === 'build') {
    if (j.layer === 'base') delete b.stock[key];
    placeBuilding(map, config, derived, j.tile, j.def);
  } else if (j.kind === 'repair') {
    repairTile(map, derived, j.tile);
    // A door that fell while it stood open comes back open, and closes like any other.
    if (j.layer === 'base' && map.base[key]?.door?.open) b.doors[key] = ticks(config, g.cfg.door.closeSeconds);
  } else if (j.kind === 'move') {
    removeBuilding(map, derived, j.from, 'mount');
    placeBuilding(map, config, derived, j.tile, j.def);
  } else {
    removeBuilding(map, derived, j.tile, j.layer);
    if (j.layer === 'base') {
      delete b.damage[key];
      delete b.doors[key];
    }
    // What a building gives back comes into being as goods.
    addAll(b.made, goods);
  }
  edited(g);
  return goods;
}

function changeObjects(g: Battle, j: Job): void {
  const { b, cfg } = g;
  const tiles = jobTiles(g, j);
  const loose = (): void => {
    for (const t of tiles) delete b.stock[String(t)];
  };
  const def = cfg.objects[j.def];
  if (j.kind === 'build') {
    loose();
    const made = makeObject(cfg, b.nextId++, j.def, j.tile, j.turned);
    const beside = def?.rackVolume ? [1, -1, g.d.width, -g.d.width].map((by) => rackAt(g, j.tile + by)).find((o) => o) : undefined;
    // A new rack is set like the one it touches.
    if (beside) made.accepts = [...beside.accepts];
    b.objects.push(made);
  } else if (j.kind === 'move') {
    const o = b.objects.find((x) => x.id === j.from);
    if (!o) return;
    const cargo = def?.rackVolume ? b.stock[String(o.tile)] : undefined;
    if (cargo) delete b.stock[String(o.tile)];
    loose();
    o.tile = j.tile;
    o.turned = j.turned;
    if (cargo) b.stock[String(o.tile)] = cargo;
  } else {
    addAll(b.made, shareOf(priceOf(g, j.def), cfg.work.demolishRefund, false));
    if (def?.rackVolume) loose();
    b.objects = b.objects.filter((o) => o.tile !== j.tile);
  }
  b.objectsRev++;
}

/** A deck object as it is when it is new. */
export function makeObject(cfg: BattleConfig, id: number, def: string, tile: TileIndex, turned: boolean): DeckObject {
  const what = cfg.objects[def];
  return { id, def, tile, turned, accepts: what?.rackVolume ? Object.keys(cfg.items) : [], makes: what?.device?.makes[0] ?? '', progress: 0, limit: what?.device?.stockLimit ?? -1, holds: {} };
}
