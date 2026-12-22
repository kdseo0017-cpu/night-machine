/**
 * Everyday work: which otter does what next. The most pressing kind of work first, and within it the nearest:
 *
 *   1 fuel, when it is urgent        5 loading devices
 *   2 damaged walls                  6 carrying goods: emptying trays, clearing the floor
 *   3 building                       7 a drill
 *   4 filling up the generator
 *
 * What a job needs is carried to its site before the job itself is done.
 */
import type { TileIndex } from '../map/types';
import { DIAGONAL_STEP, STRAIGHT_STEP } from '../pathfinding/types';
import { at, ticks, type Battle, type Board } from './battle';
import { dutyAt, type Duty } from './calendar';
import { FOUR, footprint, objectDef } from './derive';
import { fuelUrgent, heartOf, lotReady, readiness } from './devices';
import { amountOf, atHand, available, goodsAt, kindsIn, missing, rackAt, room, supplied } from './goods';
import { jobRank, jobTakes, leaveWork, workable } from './jobs';
import { putDownLoad } from './otters';
import { jobCloses, jobTiles, otterFloor } from './placement';
import type { Haul, Job, Load, Otter, Pick, Place } from './types';

const FAR = 0x3fffffff;

export function dutyNow(g: Battle): Duty {
  return dutyAt(g.config, g.b, g.ctx.world.clock);
}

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
    if (other.down || (other.order < 0 && other.post < 0)) out.add(at(g, other));
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// How far everything is
// ------------------------------------------------------------------------------------------------

/** Walking cost from an otter to every deck tile (deck coordinates), by the rules of its routes. */
interface Reach {
  cost: Int32Array;
  of(tile: TileIndex): number;
}

function reachOf(g: Board, o: Otter): Reach {
  const { x, y, size } = g.b.deck;
  const { width, standing } = g.d;
  const cost = new Int32Array(size * size).fill(FAR);
  const open = (lx: number, ly: number): boolean => {
    if (lx < 0 || ly < 0 || lx >= size || ly >= size) return false;
    const t = (y + ly) * width + x + lx;
    return otterFloor(g, t, 'auto') && (standing[t] as number) < 0;
  };
  const queue = [(o.y - y) * size + o.x - x];
  cost[queue[0] as number] = 0;
  for (const from of queue) {
    const fx = from % size;
    const fy = Math.floor(from / size);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx === 0 && dy === 0) || !open(fx + dx, fy + dy)) continue;
        const diagonal = dx !== 0 && dy !== 0;
        if (diagonal && (!open(fx + dx, fy) || !open(fx, fy + dy))) continue;
        const next = (fy + dy) * size + fx + dx;
        const c = (cost[from] as number) + (diagonal ? DIAGONAL_STEP : STRAIGHT_STEP);
        if (c >= (cost[next] as number)) continue;
        cost[next] = c;
        queue.push(next);
      }
    }
  }
  return {
    cost,
    of(tile) {
      const lx = (tile % width) - x;
      const ly = Math.floor(tile / width) - y;
      return lx < 0 || ly < 0 || lx >= size || ly >= size ? FAR : (cost[ly * size + lx] as number);
    },
  };
}

interface Spot {
  tile: TileIndex;
  cost: number;
}

/**
 * Where to stand to reach any of `tiles`: on one of them or next to it, or as near as may be when furniture or other
 * plans take all of those.
 */
function approach(g: Board, reach: Reach, tiles: readonly TileIndex[], stand: (t: TileIndex) => boolean): Spot | null {
  const { width } = g.d;
  for (let ring = 1; ring < g.b.deck.size; ring++) {
    let best: Spot | null = null;
    for (const t of tiles) {
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          const tile = t + dy * width + dx;
          const cost = reach.of(tile);
          if (cost >= FAR || !stand(tile)) continue;
          if (!best || cost < best.cost || (cost === best.cost && tile < best.tile)) best = { tile, cost };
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
    return j ? jobTiles(g, j) : [];
  }
  const o = g.d.objects.get(place.id);
  return o ? footprint(objectDef(g.cfg, o), o.tile, o.turned, g.d.width) : [];
}

const anywhere = (): boolean => true;

/** Where the otter goes to pick up or put down at a place, or -1. */
export function spotFor(g: Board, o: Otter, place: Place): TileIndex {
  return approach(g, reachOf(g, o), placeTiles(g, place), anywhere)?.tile ?? -1;
}

// ------------------------------------------------------------------------------------------------
// Trips
// ------------------------------------------------------------------------------------------------

interface Trip {
  haul: Haul;
  spot: Spot;
}

/** Places goods can be fetched from. */
function sources(g: Board): Place[] {
  const out: Place[] = Object.keys(g.b.stock).map((t) => ({ at: 'tile', id: Number(t) }));
  for (const o of g.b.objects) if (objectDef(g.cfg, o).device) out.push({ at: 'object', id: o.id });
  return out;
}

function load(g: Board, item: string): number {
  return Math.floor(g.cfg.goods.carryVolume / (g.cfg.items[item]?.volume ?? 1));
}

/**
 * The nearest place from which to bring `need` pieces to `to`, and what else of it lies close to that place. Less than
 * `least` is not worth a trip.
 */
function gather(g: Board, reach: Reach, to: Place, item: string, need: number, least: number, may: (from: Place) => boolean): Trip | null {
  if (need < 1) return null;
  const { width } = g.d;
  const near = g.cfg.goods.gatherTiles;
  const found: { from: Place; tile: TileIndex; amount: number; spot: Spot }[] = [];
  for (const from of sources(g)) {
    const amount = available(g, from, item);
    if (amount < 1 || !may(from)) continue;
    const tiles = placeTiles(g, from);
    const spot = approach(g, reach, tiles, anywhere);
    if (spot) found.push({ from, tile: tiles[0] as TileIndex, amount, spot });
  }
  found.sort((p, q) => p.spot.cost - q.spot.cost);
  for (const first of found) {
    const far = (t: TileIndex): number => ((t % width) - (first.tile % width)) ** 2 + (Math.floor(t / width) - Math.floor(first.tile / width)) ** 2;
    const picks: Pick[] = [];
    let left = need;
    for (const x of [first, ...found.filter((y) => y !== first && far(y.tile) <= near * near).sort((p, q) => far(p.tile) - far(q.tile))]) {
      if (left <= 0) break;
      const amount = Math.min(left, x.amount);
      picks.push({ from: x.from, amount });
      left -= amount;
    }
    if (need - left >= Math.min(need, least)) return { haul: { item, amount: need - left, picks, to }, spot: first.spot };
  }
  return null;
}

/** A trip that brings `to` what it needs of an item. `any` = even the single pieces a device has just made. */
function fetch(g: Board, reach: Reach, to: Place, item: string, least: number, any = false): Trip | null {
  const need = Math.min(room(g, to, item), load(g, item));
  const ready = (from: Place): boolean => {
    const o = from.at === 'object' ? g.d.objects.get(from.id) : undefined;
    return any || !o || lotReady(g, o) || available(g, from, item) >= need;
  };
  return gather(g, reach, to, item, need, least, ready);
}

/** The rack nearest to a tile that has room for an item. */
function rackFor(g: Board, item: string, near: TileIndex): Place | null {
  const { width } = g.d;
  let best: Place | null = null;
  let bestD = 0;
  for (const o of g.b.objects) {
    if (objectDef(g.cfg, o).rackVolume <= 0) continue;
    const place: Place = { at: 'tile', id: o.tile };
    if (room(g, place, item) < 1) continue;
    const dx = (o.tile % width) - (near % width);
    const dy = Math.floor(o.tile / width) - Math.floor(near / width);
    const d = dx * dx + dy * dy;
    if (best && d >= bestD) continue;
    best = place;
    bestD = d;
  }
  return best;
}

/** What a job is still waiting for, from the nearest place that has it. */
function supply(g: Board, reach: Reach, j: Job): Trip | null {
  let best: Trip | null = null;
  for (const item of kindsIn(g.cfg, j.cost)) {
    if (missing(j, item) <= 0) continue;
    const trip = fetch(g, reach, { at: 'job', id: j.id }, item, 1);
    if (trip && (!best || trip.spot.cost < best.spot.cost)) best = trip;
  }
  return best;
}

/**
 * Whose goods are brought first (docs/design/work-goods-building.md, 8.11): repairs, which cost a quarter of the price,
 * then the plans that what lies free is enough for, then the others by how many pieces they are short of. Otherwise a
 * big plan would take every piece and wait, while a small one could stand. The lowest number comes first. `held` = a
 * load in somebody's paws that could go there too.
 */
function supplyTurn(g: Board, j: Job, held?: Load): number {
  if (j.kind === 'repair') return -1;
  const free = (item: string): number => atHand(g, item) + (held?.item === item ? held.amount : 0);
  return kindsIn(g.cfg, j.cost).reduce((sum, item) => sum + Math.max(0, room(g, { at: 'job', id: j.id }, item) - free(item)), 0);
}

function refuel(g: Board, reach: Reach, urgent: boolean): Trip | null {
  const heart = heartOf(g);
  return heart ? fetch(g, reach, { at: 'object', id: heart.id }, g.cfg.fuel.item, 1, urgent) : null;
}

/** Bringing devices what they use up. */
function feed(g: Board, reach: Reach): Trip | null {
  let best: Trip | null = null;
  for (const o of g.b.objects) {
    const { device } = objectDef(g.cfg, o);
    if (!device?.takes) continue;
    const { item, per, room: most } = device.takes;
    const held = amountOf(o.holds, item);
    // Not for every single piece: only what makes the trip worth it, unless the device stands still.
    const trip = held * 2 <= most ? fetch(g, reach, { at: 'object', id: o.id }, item, held < per ? per : most / 4) : null;
    if (trip && (!best || trip.spot.cost < best.spot.cost)) best = trip;
  }
  return best;
}

/** Do goods here have to go elsewhere? What devices have made, what lies on the floor or in a rack that no longer takes it. */
function misplaced(g: Board, from: Place, item: string): boolean {
  if (from.at === 'tile') return !rackAt(g, from.id)?.accepts.includes(item);
  const o = g.d.objects.get(from.id);
  return o !== undefined && lotReady(g, o);
}

/** Emptying trays and clearing the floor. Goods only ever move to a rack that takes them, never from one good place to another. */
function tidy(g: Board, reach: Reach): Trip | null {
  let best: Trip | null = null;
  for (const from of sources(g)) {
    const tiles = placeTiles(g, from);
    const spot = approach(g, reach, tiles, anywhere);
    if (!spot || (best && spot.cost >= best.spot.cost)) continue;
    for (const item of kindsIn(g.cfg, goodsAt(g, from))) {
      if (available(g, from, item) < 1 || !misplaced(g, from, item)) continue;
      const to = rackFor(g, item, tiles[0] as TileIndex);
      if (!to) continue;
      const trip = gather(g, reach, to, item, Math.min(room(g, to, item), load(g, item)), 1, (p) => misplaced(g, p, item));
      if (trip && (!best || trip.spot.cost < best.spot.cost)) best = trip;
    }
  }
  return best;
}

/** Somewhere to bring what the otter already carries: where it is needed first, then a rack. */
export function stow(g: Battle, o: Otter): boolean {
  const { carry } = o;
  if (!carry) return false;
  const reach = reachOf(g, o);
  const jobs = g.b.jobs.filter((j) => jobTakes(g, j)).map((j) => ({ turn: supplyTurn(g, j, carry), place: { at: 'job', id: j.id } as Place }));
  const turns = [...new Set(jobs.map((j) => j.turn))].sort((x, y) => x - y);
  const groups: Place[][] = [
    g.b.objects.filter((x) => objectDef(g.cfg, x).fuelStore && (g.b.fuel.filling || g.b.fuel.ordered)).map((x) => ({ at: 'object', id: x.id })),
    ...turns.map((turn) => jobs.filter((j) => j.turn === turn).map((j) => j.place)),
    g.b.objects.filter((x) => objectDef(g.cfg, x).device?.takes).map((x) => ({ at: 'object', id: x.id })),
    g.b.objects.filter((x) => objectDef(g.cfg, x).rackVolume > 0).map((x) => ({ at: 'tile', id: x.tile })),
  ];
  for (const group of groups) {
    let best: { to: Place; spot: Spot } | null = null;
    for (const to of group) {
      if (room(g, to, carry.item) < 1) continue;
      const spot = approach(g, reach, placeTiles(g, to), anywhere);
      if (spot && (!best || spot.cost < best.spot.cost)) best = { to, spot };
    }
    if (!best) continue;
    o.haul = { item: carry.item, amount: Math.min(carry.amount, room(g, best.to, carry.item)), picks: [], to: best.to };
    o.post = best.spot.tile;
    return true;
  }
  return false;
}

// ------------------------------------------------------------------------------------------------
// Choosing
// ------------------------------------------------------------------------------------------------

type Find = { trip: Trip } | { job: Job; tile: TileIndex } | { device: number; tile: TileIndex };

/** Tiles beside a device from which it is worked. */
function deviceSides(g: Board, tiles: readonly TileIndex[]): TileIndex[] {
  return tiles.flatMap((t) => FOUR.map(([dx, dy]) => t + dy * g.d.width + dx)).filter((t) => !tiles.includes(t));
}

/** The best work for an otter, or null. Without `carrying`, only what is more pressing than goods and drills. */
function find(g: Battle, o: Otter, duty: Duty, carrying: boolean): Find | null {
  const { b } = g;
  const reach = reachOf(g, o);
  const working = duty === 'work';
  const alarm = duty === 'alarm';
  if (fuelUrgent(g)) {
    const trip = refuel(g, reach, true);
    if (trip) return { trip };
  }
  if (!working && !alarm) return null;

  const others = claimed(g, o);
  const closing = closingTiles(g);
  const stand = (t: TileIndex): boolean => !others.has(t) && !closing.has(t) && !g.map.base[String(t)];
  const jobs = b.jobs.filter((j) => jobTakes(g, j));
  const jobOfRank = (rank: number): Find | null => {
    let best: { job: Job; spot: Spot } | null = null;
    let trip: Trip | null = null;
    let turn = 0;
    for (const j of jobs) {
      if (jobRank(j) !== rank) continue;
      if (!supplied(j)) {
        const mine = supplyTurn(g, j);
        if (trip && mine > turn) continue;
        const t = supply(g, reach, j);
        if (!t || (trip && mine === turn && t.spot.cost >= trip.spot.cost)) continue;
        trip = t;
        turn = mine;
        continue;
      }
      if (j.otter >= 0 || !workable(g, j)) continue;
      const tiles = jobTiles(g, j);
      const spot = approach(g, reach, tiles, (t) => stand(t) && !tiles.includes(t));
      if (spot && (!best || spot.cost < best.spot.cost)) best = { job: j, spot };
    }
    return best ? { job: best.job, tile: best.spot.tile } : trip ? { trip } : null;
  };

  const ordered = jobOfRank(0) ?? jobOfRank(1);
  if (ordered) return ordered;
  if (b.fuel.filling && (working || b.travel.phase === 'moving')) {
    const trip = refuel(g, reach, false);
    if (trip) return { trip };
  }
  if (!working || !carrying) return null;
  const trip = feed(g, reach) ?? tidy(g, reach);
  if (trip) return { trip };

  let best: { device: number; spot: Spot } | null = null;
  for (const x of b.objects) {
    const def = objectDef(g.cfg, x);
    if (!def.device?.crewed || readiness(g, x) !== 'working' || b.otters.some((y) => y.device === x.id)) continue;
    const sides = deviceSides(g, footprint(def, x.tile, x.turned, g.d.width));
    let spot: Spot | null = null;
    for (const t of sides) if (stand(t) && reach.of(t) < (spot?.cost ?? FAR)) spot = { tile: t, cost: reach.of(t) };
    if (spot && (!best || spot.cost < best.spot.cost)) best = { device: x.id, spot };
  }
  return best ? { device: best.device, tile: best.spot.tile } : null;
}

/** An otter in combat gear may still bring fuel when the machine is about to stand still. */
export function findFuelTrip(g: Battle, o: Otter): boolean {
  const trip = fuelUrgent(g) ? refuel(g, reachOf(g, o), true) : null;
  if (!trip) return false;
  leaveWork(g, o);
  o.haul = trip.haul;
  o.post = trip.spot.tile;
  return true;
}

/** Gives an otter the most pressing work it can do. An otter at a drill leaves it only for something more pressing than goods. */
export function findWork(g: Battle, o: Otter, duty: Duty): boolean {
  if (o.carry) {
    if (stow(g, o)) return true;
    putDownLoad(g, o);
  }
  const found = find(g, o, duty, o.device < 0);
  if (!found || (o.carry && 'trip' in found)) return false;
  leaveWork(g, o);
  if ('trip' in found) {
    o.haul = found.trip.haul;
    o.post = found.trip.spot.tile;
  } else if ('job' in found) {
    found.job.otter = o.id;
    o.job = found.job.id;
    o.post = found.tile;
  } else {
    o.device = found.device;
    o.stint = ticks(g.config, g.cfg.otter.stintHours * g.cfg.time.hourSeconds);
    o.post = found.tile;
  }
  return true;
}
