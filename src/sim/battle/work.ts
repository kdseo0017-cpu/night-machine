/**
 * The work table (docs/design/work-goods-building.md, 1 to 8): which otter does what next. The otter's own marks come
 * first, then the order of the columns, then the way there. Whoever does the work brings what it needs: goods for a plan
 * are construction, ore for the smelter is crafting, ingredients are cooking.
 */
import { COLUMNS, MARKS, type Column, type Mark } from '../../config';
import type { TileIndex } from '../map/types';
import { counting, ticks, type Battle, type Board } from './battle';
import { hourTicks, takesWork } from './calendar';
import { objectDef } from './derive';
import { batchesFor, broughtFuels, choose, crewOf, deviceStatus, fuelUrgent, heartOf, inputsNow, leftFor, lotReady, matchedBy, nextPiece, pieceTicks, placeOffered, readiness, roomFor, stockFor } from './devices';
import { buildsOn, clearingTrip, isFetched, littered } from './clearing';
import { cropCalls } from './crops';
import { inOrder, moreWanted, owed, shareOf, underWay, wanted } from './food';
import { ammoInside, amountOf, available, freshAt, givesBack, goodsAt, inside, keepsFor, kindsIn, missing, objectBusy, promised, rackAt, rankOf, room, samePlace, supplied } from './goods';
import { cropLeaves, isAftermath, jobOpen, jobTakes, leaveWork, onHull, sideToClose, workable } from './jobs';
import { findDig } from './outside';
import { findLoading, loadTrip } from './loading';
import { readAmmo } from './rounds';
import { isOpen } from './research';
import { otterFloor, siteTiles } from './placement';
import { putDownLoad } from './otters';
import { isStoker } from './pastime';
import { awaited, dueOf, turnsOf, type Turns } from './turns';
import { awaitsFuel } from './travel';
import type { DeckObject, Errand, Haul, Job, Load, Otter, Pick, Place } from './types';
import { FAR, approach, bringsOver, claimed, closest, closingTiles, isProvision, mainDeck, offLimits, onTheRoad, placeTiles, reachOf, seatsOf, type Reach, type Spot } from './ways';

// ------------------------------------------------------------------------------------------------
// Trips
// ------------------------------------------------------------------------------------------------

export interface Trip {
  haul: Haul;
  spot: Spot;
}

const anywhere = (_: unknown): boolean => true;

/** Gives an otter a trip. A worker at a device keeps its place. */
export function takeTrip(o: Otter, trip: Trip): void {
  o.haul = trip.haul;
  o.post = trip.spot.tile;
}

/** Places goods can be fetched from. During a raid nobody goes out on the open part of the deck for them. */
function sources(g: Board): Place[] {
  const out: Place[] = [];
  for (const t of Object.keys(g.b.stock)) if (!offLimits(g, Number(t))) out.push({ at: 'tile', id: Number(t) });
  for (const o of g.b.objects) if ((objectDef(g.cfg, o).device || objectDef(g.cfg, o).tankVolume > 0) && !offLimits(g, o.tile)) out.push({ at: 'object', id: o.id });
  return out;
}

export function load(g: Board, item: string): number {
  return Math.floor(g.cfg.goods.carryVolume / (g.cfg.items[item]?.volume ?? 1));
}

/** The plans that have got some of an item: one further ahead may take what they hand on (./turns.ts). */
function lenders(g: Board, item: string): Place[] {
  return g.b.jobs.filter((j) => amountOf(j.got, item) > 0).map((j) => ({ at: 'job', id: j.id }));
}

/**
 * The nearest place from which to bring `need` pieces to `to`, and what else of it lies close to that place. At the
 * same distance the floor comes before a rack. `oldest` = the least fresh comes before the nearest. `plans` = for a plan:
 * those further back hand on what lies nowhere else. What lies on the very site of a plan is used for it first.
 */
export function gather(g: Board, reach: Reach, to: Place, item: string, need: number, may: (from: Place) => boolean, oldest = false, plans = false): Trip | null {
  if (need < 1 || !approach(g, reach, placeTiles(g, to), anywhere)) return null;
  const { width } = g.d;
  const near = g.cfg.goods.gatherTiles;
  const plan = to.at === 'job' ? g.b.jobs.find((j) => j.id === to.id) : undefined;
  const site = plan ? buildsOn(g, plan) : [];
  const found: { from: Place; tile: TileIndex; amount: number; spot: Spot; away: number; rack: number; fresh: number }[] = [];
  for (const from of plans ? [...sources(g), ...lenders(g, item)] : sources(g)) {
    const amount = available(g, from, item);
    if (amount < 1 || !may(from)) continue;
    const tiles = placeTiles(g, from);
    const spot = approach(g, reach, tiles, anywhere);
    if (spot) found.push({ from, tile: tiles[0] as TileIndex, amount, spot, away: from.at === 'tile' && site.includes(from.id) ? 0 : 1, rack: from.at === 'tile' && rackAt(g, from.id) ? 1 : 0, fresh: oldest ? freshAt(g, from, item) : 1 });
  }
  found.sort((p, q) => p.away - q.away || p.fresh - q.fresh || p.spot.cost - q.spot.cost || p.rack - q.rack || p.tile - q.tile);
  const first = found[0];
  if (!first) return null;
  const far = (t: TileIndex): number => ((t % width) - (first.tile % width)) ** 2 + (Math.floor(t / width) - Math.floor(first.tile / width)) ** 2;
  const picks: Pick[] = [];
  let left = need;
  for (const x of [first, ...found.filter((y) => y !== first && far(y.tile) <= near * near).sort((p, q) => p.fresh - q.fresh || far(p.tile) - far(q.tile) || p.tile - q.tile)]) {
    if (left <= 0) break;
    const amount = Math.min(left, x.amount);
    picks.push({ from: x.from, amount });
    left -= amount;
  }
  return { haul: { item, amount: need - left, picks, to }, spot: first.spot };
}

/** A trip that brings `to` what it needs of an item. `any` = even the single pieces a device has just made, or that have just come into a tank. */
function fetch(g: Board, reach: Reach, to: Place, item: string, most: number, any: boolean, oldest = false, may: (from: Place) => boolean = anywhere, plans = false): Trip | null {
  const need = Math.min(most, room(g, to, item), load(g, item));
  const ready = (from: Place): boolean => {
    if (!may(from)) return false;
    const o = from.at === 'object' ? g.d.objects.get(from.id) : undefined;
    return any || !o || lotReady(g, o, item) || available(g, from, item) >= need;
  };
  return gather(g, reach, to, item, need, ready, oldest, plans);
}

/** Does this lie in the tray of a device that uses it up? */
function inTray(g: Board, from: Place, item: string): boolean {
  const o = from.at === 'object' ? g.d.objects.get(from.id) : undefined;
  return o !== undefined && objectDef(g.cfg, o).device?.takes?.item === item;
}

/** Is this what the rig holds itself? */
function inRig(g: Board, from: Place): boolean {
  const o = from.at === 'object' ? g.d.objects.get(from.id) : undefined;
  return o !== undefined && objectDef(g.cfg, o).onHull;
}

/**
 * A trip for fuel, or null when there is none to fetch or the store is full. It comes from the tanks and from stacks on
 * the floor; from the rig itself, or the tray of a refinery, only when there is none of that within reach [director 2026-12-24
 * for the rig]. One kind a trip, in the order that the player chose (`broughtFuels`). Nobody runs for a few pieces but on the
 * road, also while the machine waits there for fuel, in the dark, while the generator is stopped, or when the player says so.
 */
export function findFuelTrip(g: Board, o: Otter): Trip | null {
  const heart = heartOf(g);
  if (!heart) return null;
  return counting(g, () => fuelTripTo(g, o, heart));
}

function fuelTripTo(g: Board, o: Otter, heart: DeckObject): Trip | null {
  const kinds = broughtFuels(g);
  const to: Place = { at: 'object', id: heart.id };
  const reach = reachOf(g, o);
  const any = g.b.fuel.ordered || !g.b.fuel.running || (fuelUrgent(g) && (g.b.era.dark || g.b.travel.phase === 'moving' || awaitsFuel(g.b.travel)));
  // Better fuel that goes into what plans wait for is left for that, unless the machine would soon stand still.
  const spare = (item: string): number => (any || item === g.cfg.fuel.item ? FAR : amountOf(turnsOf(g).left, item) - promised(g, to, item, 'in'));
  const trip = (crumbs: boolean, may: (from: Place, item: string) => boolean): Trip | null => {
    for (const item of kinds) {
      const most = spare(item);
      const found = most > 0 ? fetch(g, reach, to, item, most, crumbs, false, (from) => may(from, item)) : null;
      if (found) return found;
    }
    return null;
  };
  const stored = (from: Place, item: string): boolean => !inRig(g, from) && !inTray(g, from, item);
  // A whole load of any kind comes before the crumbs of the first, also one that waits in a refinery.
  const waits = (from: Place, item: string): boolean => inTray(g, from, item) && available(g, from, item) * (g.cfg.items[item]?.volume ?? 0) >= g.cfg.goods.lotVolume;
  return trip(false, stored) ?? (any ? (trip(false, waits) ?? trip(true, stored)) : null) ?? trip(any, anywhere);
}

/** What a device has too little of in its tray to make a piece. */
function lackingIn(g: Board, device: DeckObject, makes: string): { item: string; per: number }[] {
  const def = objectDef(g.cfg, device).device;
  return def ? inputsNow(g, device, makes).filter((input) => inside(g, device, input.item) < input.per) : [];
}

/** A trip for a kind of goods a device lacks to make a piece, or null when there is none within reach. */
function inputTrip(g: Board, reach: Reach, device: DeckObject, makes: string, input: { item: string; per: number }): Trip | null {
  const def = objectDef(g.cfg, device).device;
  if (!def) return null;
  const place: Place = { at: 'object', id: device.id };
  // Before the dark nothing goes to where it would be out of reach on the road.
  if (isProvision(g, input.item) && bringsOver(g) && !onTheRoad(g, placeTiles(g, place))) return null;
  // The cook fetches for all the dishes that are wanted, in one go; a machine that runs on gets its tray filled.
  const { recipes } = def;
  // The one it has set out to make counts as made already.
  const own = underWay(g, device) ? device.makes : '';
  const ahead = (x: string): number => batchesFor(g.cfg, x, moreWanted(g, x)) + (x === own ? 1 : 0);
  // Without a limit it fetches for as many as it makes before it looks for other work.
  const session = Math.ceil((g.cfg.otter.stintHours * hourTicks(g.config)) / pieceTicks(g, def, makes));
  // A device that others compete with for its material takes no more than they leave.
  const has = inside(g, device, input.item);
  const free = def.dishes ? FAR : leftFor(g, device, input, makes);
  // Only for what this very device may begin here and has the rest for: what lies in it is out of everybody else's reach.
  const pieces = (x: string): number => (ahead(x) < Infinity && isOpen(g, x) && roomFor(g, device, x) ? Math.min(ahead(x), matchedBy(g, device, x, input.item)) : 0);
  const taken = (x: string): number => inputsNow(g, device, x).find(({ item }) => item === input.item)?.per ?? 0;
  const all = !recipes ? FAR : ahead(makes) === Infinity ? Math.min(session, matchedBy(g, device, makes, input.item)) * input.per : def.makes.reduce((sum, x) => sum + taken(x) * (taken(x) > 0 ? pieces(x) : 0), 0);
  const wish = Math.max(input.per, all) - has;
  const plans = !def.dishes && turnsOf(g).products.includes(makes);
  // Out of another tray it takes only what a plan waits for and nobody works with there.
  const may = (from: Place): boolean => def.dishes || ((plans || !inTray(g, from, input.item)) && !samePlace(from, place));
  const find = (from: (x: Place) => boolean): Trip | null => fetch(g, reach, place, input.item, Math.min(free - has, wish), true, def.dishes, from, plans);
  const trip = find(may);
  // Fuel is fetched in loads, here as for the generator: nobody runs for each piece the rig pumps up. What a recipe takes of
  // it besides is only fetched when there is enough for a whole piece, wherever it lies.
  const { fuel, volume } = g.cfg.items[input.item] ?? { fuel: 0, volume: 0 };
  // For a plan it is enough when there is what the plan still needs, however much is ordered besides.
  const least = plans ? Math.min(wish, Math.max(input.per, (batchesFor(g.cfg, makes, owed(g, makes)) + (makes === own ? 1 : 0)) * input.per) - has) : wish;
  const enough = (amount: number): boolean => amount >= least || amount * volume >= g.cfg.goods.lotVolume;
  if (!trip || fuel === 0 || def.takes?.item !== input.item || enough(trip.haul.amount)) return trip;
  // The nearest heap is too small: a load may lie further away.
  const whole = find((from) => may(from) && enough(available(g, from, input.item)));
  if (whole && enough(whole.haul.amount)) return whole;
  // Small heaps far from each other that make a load together, or less than a load when that is all there is and no rig
  // pumps up the rest: the largest heap first, as long as it makes a piece.
  const heaps: number[] = [];
  find((from) => {
    if (may(from)) heaps.push(available(g, from, input.item));
    return false;
  });
  const most = Math.max(0, ...heaps);
  if (has + most < input.per) return null;
  const pumps = (): boolean => g.b.objects.some((o) => objectDef(g.cfg, o).device?.makes.includes(input.item) && deviceStatus(g, o) === 'working');
  return enough(heaps.reduce((sum, x) => sum + x, 0)) || !pumps() ? find((from) => may(from) && available(g, from, input.item) >= most) : null;
}

/** Can the next piece be made with what lies in the device and what can be reached? */
export function fedWithin(g: Board, reach: Reach, device: DeckObject, makes: string): boolean {
  return counting(g, () => lackingIn(g, device, makes).every((input) => inputTrip(g, reach, device, makes, input) !== null));
}

/** Sends a worker for what its device lacks. False when there is none within reach. */
export function fetchFor(g: Battle, o: Otter, device: DeckObject): boolean {
  choose(g, device);
  const trip = counting(g, () => {
    const [input] = lackingIn(g, device, device.makes);
    return input && inputTrip(g, reachOf(g, o), device, device.makes, input);
  });
  if (!trip) return false;
  o.since = -1;
  takeTrip(o, trip);
  return true;
}

/** How good a rack or a tank is for an item, and what place it is. */
function shelfFor(g: Board, o: DeckObject, item: string): { rank: number; place: Place } {
  if (objectDef(g.cfg, o).tankVolume > 0) return { rank: !g.cfg.items[item]?.fuel ? 0 : ammoInside(g, o.tile, item) ? 2 : 1, place: { at: 'object', id: o.id } };
  return { rank: rankOf(g, o.tile, item), place: { at: 'tile', id: o.tile } };
}

/** The rack or tank for goods, where enough of them fits: the best rank above `rank`, then with its like, then the nearest to where they lie. */
export function rackFor(g: Board, reach: Reach, item: string, amount: number, near: TileIndex, rank: number, enough: (fits: number) => boolean): { place: Place; rank: number } | null {
  const { width } = g.d;
  const over = isProvision(g, item) && bringsOver(g);
  let best: { place: Place; rank: number; like: number; far: number } | null = null;
  for (const o of g.b.objects) {
    const { rank: mine, place } = shelfFor(g, o, item);
    if (mine <= rank || offLimits(g, o.tile)) continue;
    const tiles = placeTiles(g, place);
    if (over && !onTheRoad(g, tiles)) continue;
    const fits = room(g, place, item);
    if (fits < 1 || !enough(fits)) continue;
    const like = amountOf(goodsAt(g, place), item) > 0 && fits >= amount ? 0 : 1;
    const far = ((o.tile % width) - (near % width)) ** 2 + (Math.floor(o.tile / width) - Math.floor(near / width)) ** 2;
    if (!approach(g, reach, tiles, anywhere)) continue;
    if (!best || mine > best.rank || (mine === best.rank && (like < best.like || (like === best.like && (far < best.far || (far === best.far && o.tile < best.place.id)))))) best = { place, rank: mine, like, far };
  }
  return best;
}

/** What a place is worth for goods that lie there; a device's tray is no place to stay. */
function worth(g: Board, from: Place, item: string): number {
  if (from.at === 'tile') return rankOf(g, from.id, item);
  const o = g.d.objects.get(from.id);
  return o ? shelfFor(g, o, item).rank : 0;
}

/** The nearest fuel or food that would be out of reach on the road, to the generator, a rack or else free floor where it is not. */
function bringOver(g: Board, reach: Reach): Trip | null {
  const heart = heartOf(g);
  if (!heart || !bringsOver(g)) return null;
  let best: Trip | null = null;
  const cut = sources(g).filter((from) => !inRig(g, from) && !onTheRoad(g, placeTiles(g, from)));
  for (const item of Object.keys(g.cfg.items)) {
    if (!isProvision(g, item) || !cut.some((from) => available(g, from, item) > 0)) continue;
    // No crumbs: nobody goes round the machine for a few pieces that still fit somewhere.
    const enough = (fits: number): boolean => fits * (g.cfg.items[item]?.volume ?? 1) >= g.cfg.day.racks.least;
    const store: Place = { at: 'object', id: heart.id };
    const to = g.cfg.items[item]?.fuel && enough(room(g, store, item)) ? store : (rackFor(g, reach, item, load(g, item), heart.tile, 0, enough)?.place ?? floorFor(g, reach, item, heart.tile, enough));
    if (!to) continue;
    const trip = gather(g, reach, to, item, Math.min(room(g, to, item), load(g, item)), (from) => cut.some((x) => samePlace(x, from)));
    if (trip && (!best || trip.spot.cost < best.spot.cost)) best = trip;
  }
  return best;
}

/** Free floor behind the hull and within reach on the road, the nearest to a tile. */
function floorFor(g: Board, reach: Reach, item: string, near: TileIndex, enough: (fits: number) => boolean): Place | null {
  const { width, inside } = g.d;
  const far = (t: TileIndex): number => ((t % width) - (near % width)) ** 2 + (Math.floor(t / width) - Math.floor(near / width)) ** 2;
  let best = -1;
  for (const t of mainDeck(g).floor) {
    if (inside[t] !== 1 || (best >= 0 && (far(t) > far(best) || (far(t) === far(best) && t > best))) || reach.of(t) >= FAR || !enough(room(g, { at: 'tile', id: t }, item))) continue;
    best = t;
  }
  return best < 0 ? null : { at: 'tile', id: best };
}

/** Emptying trays, clearing the floor, and food that a colder place has room for. Goods only ever move to a better place. */
function tidy(g: Battle, reach: Reach, later: (from: Place, item: string) => boolean): Trip | null {
  const { racks } = g.cfg.day;
  const { shifted } = g.b;
  const fromRack = (p: Place): boolean => p.at === 'tile' && rackAt(g, p.id) !== undefined;
  const loose = (p: Place, item: string): boolean => {
    if (p.at === 'tile') return true;
    const o = g.d.objects.get(p.id);
    // The rig brings its fuel to the tanks by itself.
    return o !== undefined && !objectDef(g.cfg, o).onHull && lotReady(g, o, item) && (!inTray(g, p, item) || givesBack(g, o));
  };
  let best: Trip | null = null;
  for (const from of sources(g)) {
    const tiles = placeTiles(g, from);
    const spot = approach(g, reach, tiles, anywhere);
    if (!spot || (best && spot.cost >= best.spot.cost)) continue;
    const shelf = fromRack(from);
    if (shelf && g.tick - shifted.any < ticks(g.config, racks.waitSeconds)) continue;
    for (const item of kindsIn(g.cfg, goodsAt(g, from))) {
      const there = available(g, from, item);
      if (there < 1 || !loose(from, item) || later(from, item)) continue;
      if (shelf && g.tick - (shifted.items[item] ?? -1e9) < ticks(g.config, racks.sameSeconds)) continue;
      const rank = worth(g, from, item);
      // No crumbs: neither from rack to rack nor off a pile that a plan waits for, or they are carried back out to it.
      const picky = shelf || g.b.jobs.some((j) => missing(j, item) > 0 && jobTakes(g, j));
      const enough = (fits: number): boolean => {
        const n = Math.min(fits, load(g, item), there);
        return !picky || n >= there || n * (g.cfg.items[item]?.volume ?? 1) >= racks.least;
      };
      let to = rackFor(g, reach, item, Math.min(load(g, item), there), tiles[0] as TileIndex, rank, enough);
      // Out of a stove that is off it comes in any case: on the floor somebody can eat it.
      const stove = from.at === 'object' ? g.d.objects.get(from.id) : undefined;
      const floor = !to && stove && givesBack(g, stove) ? floorFor(g, reach, item, stove.tile, (fits) => fits >= 1) : null;
      if (floor) to = { place: floor, rank: 1 };
      if (!to) continue;
      const need = Math.min(room(g, to.place, item), load(g, item));
      // From racks one place at a time; the floor and trays are gathered.
      const trip = gather(g, reach, to.place, item, need, (p) => (shelf ? p.at === 'tile' && p.id === from.id : !fromRack(p) && loose(p, item) && worth(g, p, item) < to.rank));
      if (trip && (!best || trip.spot.cost < best.spot.cost)) best = trip;
    }
  }
  return best;
}

/**
 * A bench is fed once all that a piece takes is aboard. When the racks have no room for what is still to come, what is there
 * for a piece that a plan waits for or that is ordered goes into the tray already, or it would lie in the way of the rest for
 * ever [Claude, for testing]. Bare floor does not count: nobody carries anything there, and a smelter stops once the tiles
 * beside it are full.
 */
function collecting(g: Board, reach: Reach): Trip | null {
  const within = (o: DeckObject): boolean => !offLimits(g, o.tile) && approach(g, reach, placeTiles(g, { at: 'object', id: o.id }), anywhere) !== null;
  const shelves = (item: string): number => g.b.objects.reduce((n, o) => n + (o.accepts.includes(item) && within(o) ? room(g, { at: 'tile', id: o.tile }, item) : 0), 0);
  const benches = g.b.objects.filter((o) => {
    const { device } = objectDef(g.cfg, o);
    return o.on && device?.picks && !device.dishes && device.recipes && !objectBusy(g, o) && within(o);
  });
  const plans = turnsOf(g).products;
  const products = [...new Set(benches.flatMap((o) => objectDef(g.cfg, o).device?.makes ?? []))].filter((x) => !plans.includes(x) && wanted(g, x));
  for (const makes of [...plans, ...inOrder(g, products)]) {
    // One bench is enough: a second would only take it from the first.
    const o = benches.find((x) => objectDef(g.cfg, x).device?.recipes?.[makes] && roomFor(g, x, makes));
    const device = o && objectDef(g.cfg, o).device;
    if (!device || !isOpen(g, makes)) continue;
    const place: Place = { at: 'object', id: o.id };
    for (const input of inputsNow(g, o, makes)) {
      // What benches make themselves they would only put out again, and fuel has tanks of its own.
      if (device.makes.includes(input.item) || isProvision(g, input.item)) continue;
      const short = input.per - stockFor(g, o, input.item);
      if (short <= 0 || shelves(input.item) >= short) continue;
      const due = Math.min(input.per, leftFor(g, o, input, makes)) - inside(g, o, input.item);
      const trip = due > 0 ? fetch(g, reach, place, input.item, due, false, false, (from) => !samePlace(from, place) && !inTray(g, from, input.item)) : null;
      if (trip) return trip;
    }
  }
  return null;
}

/** What a job is still waiting for, from the nearest place that has it. */
function supply(g: Board, reach: Reach, j: Job, turns: Turns): Trip | null {
  let best: Trip | null = null;
  for (const item of kindsIn(g.cfg, j.cost)) {
    const trip = fetch(g, reach, { at: 'job', id: j.id }, item, dueOf(g, j, item, turns), false, false, anywhere, true);
    if (trip && (!best || trip.spot.cost < best.spot.cost)) best = trip;
  }
  return best;
}

/** Somewhere to bring what the otter already carries: where it is needed first, then a rack. */
export function stow(g: Battle, o: Otter): boolean {
  const { carry } = o;
  if (!carry) return false;
  const reach = reachOf(g, o);
  const line = turnsOf(g);
  const jobs = g.b.jobs.filter((j) => jobTakes(g, j) && dueOf(g, j, carry.item, line) > 0).map((j) => ({ turn: line.place.get(j.id) ?? 0, place: { at: 'job', id: j.id } as Place }));
  const turns = [...new Set(jobs.map((j) => j.turn))].sort((x, y) => x - y);
  const over = isProvision(g, carry.item) && bringsOver(g);
  const racks = [2, 1].map((rank) => g.b.objects.map((x) => shelfFor(g, x, carry.item)).filter((x) => x.rank === rank && !(over && !onTheRoad(g, placeTiles(g, x.place)))).map((x) => x.place));
  const groups: Place[][] = [
    g.b.objects.filter((x) => objectDef(g.cfg, x).fuelStore && (g.b.fuel.filling || g.b.fuel.ordered)).map((x) => ({ at: 'object', id: x.id })),
    ...turns.map((turn) => jobs.filter((j) => j.turn === turn).map((j) => j.place)),
    ...racks,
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
// The columns
// ------------------------------------------------------------------------------------------------

/** What an otter would do in a column; `take` starts it. */
type Take = () => void;

interface Look {
  g: Battle;
  o: Otter;
  mark: Mark;
  reach: Reach;
  /** May one stand there for good? */
  stand(t: TileIndex): boolean;
}

function lookFrom(g: Battle, o: Otter): Look {
  const others = claimed(g, o);
  const closing = closingTiles(g);
  return { g, o, mark: 'normal', reach: reachOf(g, o), stand: (t) => !others.has(t) && !closing.has(t) && !g.map.base[String(t)] && !offLimits(g, t) };
}

export function beginStint(g: Battle, o: Otter): void {
  o.stint = ticks(g.config, g.cfg.otter.stintHours * g.cfg.time.hourSeconds);
}

/** Somebody else takes its place: it puts down what it carries and looks for other work. */
function release(g: Battle, o: Otter): void {
  leaveWork(g, o);
  putDownLoad(g, o);
  o.lookAt = g.tick;
}

/** Will it close a tile of the hull? */
function closesHull(g: Board, j: Job): boolean {
  return j.kind !== 'demolish' && j.layer === 'base' && g.d.outer[j.tile] === 1;
}

/**
 * Building, repairing, taking down, moving, and the goods for it, along the line of the plans (./turns.ts): what stands
 * further ahead comes first, whether it is to be worked on or something is to be brought there; then the nearest.
 */
function construction({ g, o, reach, stand }: Look, only: (j: Job) => boolean = () => true, ordered = false, first: (j: Job) => number[] = () => []): Take | null {
  let best: { score: number[]; take: Take } | null = null;
  const offer = (score: number[], take: Take): void => {
    if (!best || before(score, best.score)) best = { score, take };
  };
  const turns = turnsOf(g);
  for (const j of g.b.jobs) {
    if (!only(j) || !jobTakes(g, j)) continue;
    const rank = [...first(j), turns.place.get(j.id) ?? 0];
    if (best && before((best as { score: number[] }).score, [...rank, 0])) continue;
    if (!supplied(j)) {
      // The way to the plan counts, not the way to its goods (2.6).
      const site = approach(g, reach, siteTiles(g, j), anywhere);
      const trip = site && supply(g, reach, j, turns);
      if (trip) offer([...rank, site.cost, j.tile, j.id], () => takeTrip(o, trip));
      continue;
    }
    const other = g.b.otters.find((x) => x.id === j.otter);
    if (other && !ordered) continue;
    // What lies in the way goes first. A rack that will hold it is begun only when nobody is about to take it elsewhere.
    if (littered(g, j).length > 0 && jobOpen(g, j)) {
      const site = approach(g, reach, siteTiles(g, j), anywhere);
      const trip = site && clearingTrip(g, reach, j);
      if (trip) offer([...rank, site.cost, j.tile, j.id], () => takeTrip(o, trip));
      if (trip || (j.done === 0 && isFetched(g, j))) continue;
    }
    if (!workable(g, j)) continue;
    const tiles = siteTiles(g, j);
    const side = sideToClose(g, j);
    const may = (t: TileIndex): boolean => (stand(t) || other?.post === t) && (j.layer === 'deck' || !tiles.includes(t)) && (!side || side(t));
    // The hull is closed from the inside, so that nobody has to walk around it afterwards.
    const spot = (closesHull(g, j) ? approach(g, reach, tiles, (t) => may(t) && g.d.inside[t] === 1) : null) ?? approach(g, reach, tiles, may);
    if (!spot) continue;
    offer([...rank, spot.cost, j.tile, j.id], () => {
      beginStint(g, o);
      if (other) release(g, other);
      j.otter = o.id;
      o.job = j.id;
      o.post = spot.tile;
    });
  }
  return (best as { take: Take } | null)?.take ?? null;
}

function before(p: readonly number[], q: readonly number[]): boolean {
  for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return (p[i] as number) < (q[i] as number);
  return false;
}

function growing({ g, o, reach, stand }: Look, ordered = false): Take | null {
  let best: Spot & { plot: TileIndex } | null = null;
  for (const key of Object.keys(g.b.crops)) {
    const tile = Number(key);
    if (ordered && !g.b.crops[key]?.now) continue;
    if (offLimits(g, tile) || g.b.otters.some((x) => x.plot === tile) || !cropCalls(g, tile) || cropLeaves(g, tile)) continue;
    const spot = approach(g, reach, [tile], (t) => stand(t) && otterFloor(g, t, 'auto'));
    if (spot && (!best || spot.cost < best.cost)) best = { ...spot, plot: tile };
  }
  if (!best) return null;
  const { tile, plot } = best;
  return () => {
    o.plot = plot;
    o.post = tile;
  };
}

/**
 * The place at a device of a column: a free one first, then one held by an otter that only helps out there. Between
 * devices that make different goods the one whose stock is furthest below its target comes first, or a smelter that
 * always has ore would keep everybody from the workbench beside it, and one that can make what a plan waits for before
 * them; then the nearest.
 */
function atDevice(column: Column, only?: number): (look: Look) => Take | null {
  return ({ g, o, mark, reach, stand }) => {
    let best: { score: number[]; device: DeckObject; tile: TileIndex; sitter: Otter | undefined } | null = null;
    for (const device of g.b.objects) {
      const def = objectDef(g.cfg, device).device;
      if (only !== undefined && device.id !== only) continue;
      if (!def?.crewed || def.column !== column || offLimits(g, device.tile) || !placeOffered(g, device)) continue;
      const sitter = crewOf(g, device);
      if (sitter && only === undefined && !givesWay(g, sitter, mark, device)) continue;
      const sides = seatsOf(g, device.id);
      const spot = closest(reach, sides, (t) => stand(t) || (sitter?.post === t && !closingTiles(g).has(t)));
      if (!spot) continue;
      const { item } = nextPiece(g, device);
      // What a plan waits for counts even while another piece is begun: whoever finishes that goes on with it.
      const pressing = def.picks && def.makes.some((x) => awaited(g, x) > 0 || amountOf(turnsOf(g).urgent, x) > 0);
      const score = [sitter ? 1 : 0, def.dishes || def.researches || pressing ? 0 : shareOf(g, item), spot.cost, device.tile];
      // What lies behind a locked door makes no work: the otter goes on to its other columns.
      if ((!best || before(score, best.score)) && fedWithin(g, reach, device, item)) best = { score, device, tile: spot.tile, sitter };
    }
    if (!best) return null;
    const { device, tile, sitter } = best;
    return () => {
      // The dish that somebody has set out to make stays the same.
      choose(g, device);
      if (sitter) release(g, sitter);
      beginStint(g, o);
      o.device = device.id;
      o.post = tile;
      // What it needs is promised to it now, and it goes for it first (docs/design/power-research-craft-skills.md, 1.8).
      if (readiness(g, device) === 'noInput') fetchFor(g, o, device);
    };
  };
}

/** One that only helps out makes room for one that has the work marked higher, but finishes a dish that is half done. */
function givesWay(g: Board, sitter: Otter, mark: Mark, device: DeckObject): boolean {
  if (sitter.errand) return false;
  const def = objectDef(g.cfg, device).device;
  if (!def || def.column === '' || sitter.marks[def.column] !== 'helping' || mark === 'helping') return false;
  return !def.keepsHalf || device.progress * 2 < pieceTicks(g, def, device.makes) * 1000;
}

/** Out to the nearest marked place. At a rock or a vein it digs until its load is full, whatever the two hours of other work. */
function digging({ g, o, reach }: Look, told?: TileIndex, last = false): Take | null {
  const spot = findDig(g, o, reach, undefined, told);
  // Bare ground off a field has a turn of its own (`fromTable`).
  if (!spot || (told === undefined && (spot.ends || spot.rich) === last)) return null;
  return ((): void => {
    const sitter = g.b.otters.find((x) => x !== o && x.dig?.tile === spot.dig);
    // What it has dug it brings in.
    if (sitter) {
      leaveWork(g, sitter);
      sitter.lookAt = g.tick;
    }
    if (!spot.ends) beginStint(g, o);
    o.dig = { tile: spot.dig, progress: 0 };
    o.post = spot.tile;
  });
}

/** The nearest goods that lie in the way of a plan which has all that it takes. */
function clearing({ g, reach }: Look): Trip | null {
  let best: Trip | null = null;
  for (const j of g.b.jobs) {
    const trip = j.otter < 0 && supplied(j) && jobOpen(g, j) ? clearingTrip(g, reach, j) : null;
    if (trip && (!best || trip.spot.cost < best.spot.cost)) best = trip;
  }
  return best;
}

/**
 * Fuel for the generator before all other goods, then rounds for the turrets. What keeps, and is no fuel, lies well enough on the floor while there is
 * something to build for this otter: else whoever has the lower mark at building would fill racks while plans wait. With
 * the highest mark at hauling it is carried all the same.
 */
function hauling(look: Look): Take | null {
  const { g, o, reach } = look;
  // The one at the generator goes first.
  const stoker = g.b.otters.some((x) => x !== o && isStoker(g, x) && x.marks.hauling !== 'never' && takesWork(g.config, g.b, g.ctx.world.clock, x));
  const fuel = g.b.fuel.ordered || (g.b.fuel.filling && !stoker) ? findFuelTrip(g, o) : null;
  // Then the turrets, before all other goods. In a raid ./mind.ts sees to that.
  const ammo = !fuel && !g.b.raid && !g.b.leverDown ? findLoading(g, o, reach) : null;
  if (ammo) return () => takeTrip(o, ammo);
  // One whose building comes first anyway has found nothing there.
  const builds = !fuel && look.mark !== 'first' && o.marks.construction !== 'never' && MARKS.indexOf(o.marks.construction) > MARKS.indexOf(o.marks.hauling) && construction(look) !== null;
  const trip = fuel ?? tidy(g, reach, (from, item) => builds && from.at === 'tile' && !g.cfg.items[item]?.fuel && keepsFor(g.cfg, item) === null) ?? collecting(g, reach) ?? clearing(look);
  return trip && ((): void => {
    const first = trip.haul.picks[0]?.from;
    if (first?.at === 'tile' && rackAt(g, first.id) && trip.haul.to.at === 'tile') {
      g.b.shifted.any = g.tick;
      g.b.shifted.items[trip.haul.item] = g.tick;
    }
    takeTrip(o, trip);
  });
}

const FIND: Record<Column, (look: Look) => Take | null> = {
  // Care chooses its helpers itself (./care.ts).
  care: () => null,
  cooking: atDevice('cooking'),
  construction,
  growing: (look) => growing(look),
  mining: (look) => digging(look),
  crafting: atDevice('crafting'),
  hauling,
  research: atDevice('research'),
};

/** Gives an otter without work the next job of its table. */
export function findWork(g: Battle, o: Otter): boolean {
  const take = counting(g, () => fromTable(g, o));
  take?.();
  return take !== null;
}

/** Between raids: the way to a turret with little left, for one that may haul. */
const lowTurret = (g: Battle, o: Otter, reach: Reach): Trip | null => (o.marks.hauling !== 'never' && !g.b.raid && !g.b.leverDown ? findLoading(g, o, reach, g.cfg.ammo.raidCallBelow) : null);

function fromTable(g: Battle, o: Otter): Take | null {
  const look = lookFrom(g, o);
  for (const mark of MARKS) {
    if (mark === 'never') continue;
    // Before the dark what would stay behind a wall comes first, but for what the player has put above everything.
    const over = mark === 'normal' && o.marks.hauling !== 'never' ? bringOver(g, look.reach) : null;
    if (over) return () => takeTrip(o, over);
    // So does a turret with little left [ops 2026-12-26, for testing].
    const low = mark === 'normal' ? lowTurret(g, o, look.reach) : null;
    if (low) return () => takeTrip(o, low);
    const finds = COLUMNS.filter((column) => o.marks[column] === mark).map((column) => FIND[column]);
    // Bare ground never ends: it comes after all other work of the same mark. A field keeps its place [director 2026-12-26].
    if (o.marks.mining === mark) finds.push((x) => digging(x, undefined, true));
    for (const find of finds) {
      const take = find({ ...look, mark });
      if (!take) continue;
      return () => {
        o.post = -1;
        take();
      };
    }
  }
  return null;
}

/**
 * Is there anything in the table for one that digs bare ground, which comes last (`fromTable`)? Carrying to racks alone
 * calls nobody in: something lies about all day; a turret with little left does, as it is loaded before all other work.
 * While another brings its load in, that one sees to it first.
 */
export function workWaits(g: Battle, o: Otter): boolean {
  if (o.errand) return false;
  const { item } = g.cfg.land.bare;
  if (g.b.otters.some((x) => x !== o && !x.down && !x.dig && x.carry?.item === item)) return false;
  return counting(g, () => {
    const look = lookFrom(g, o);
    const before = MARKS.slice(0, MARKS.indexOf(o.marks.mining) + 1);
    if (before.includes('normal') && lowTurret(g, o, look.reach)) return true;
    return before.some((mark) => COLUMNS.some((column) => column !== 'hauling' && o.marks[column] === mark && FIND[column]({ ...look, mark }) !== null));
  });
}

/** The nearest crop that the player wants harvested now, or null when there is none that this otter could begin with. */
export function findHarvest(g: Battle, o: Otter): Take | null {
  return counting(g, () => growing(lookFrom(g, o), true));
}

/** What the player has told this otter to do, or null when it cannot go on with it now. Whoever is at it makes room. */
export function findErrand(g: Battle, o: Otter, to: Errand): Take | null {
  return counting(g, () => {
    const look = lookFrom(g, o);
    if (to.at === 'job') return construction(look, (j) => j.id === to.id, true);
    if (to.at === 'dig') return digging(look, to.id);
    if (to.at === 'mount') {
      const turret = readAmmo(g, to.id);
      const trip = turret && loadTrip(g, o, turret, look.reach);
      return trip && (() => takeTrip(o, trip));
    }
    const device = g.d.objects.get(to.id);
    const column = device && objectDef(g.cfg, device).device?.column;
    return column ? atDevice(column, to.id)(look) : null;
  });
}

/** Health that is left in a damaged wall or door. */
function healthLeft(g: Board, j: Job): number {
  return (g.cfg.structures[j.def]?.hp ?? 0) - (g.b.damage[String(j.tile)] ?? 0);
}

/** What to mend after a raid: fallen walls and doors, fallen turrets, then dents, those with the least health left first. */
export function findAftermath(g: Battle, o: Otter): Take | null {
  if (!g.b.jobs.some((j) => isAftermath(g, j))) return null;
  const first = (j: Job): number[] => (j.layer === 'mount' ? [1, 0] : j.needed > 0 ? [0, 0] : [2, healthLeft(g, j)]);
  return construction(lookFrom(g, o), (j) => isAftermath(g, j), false, first);
}

/** The outer wall or door to mend during a raid: what is being struck and has the least health left, then the nearest. */
export function findWallWork(g: Battle, o: Otter): Take | null {
  const jobs = g.b.jobs.filter((j) => onHull(g, j));
  if (jobs.length === 0) return null;
  const look = lookFrom(g, o);
  const health = (j: Job): number => (j.needed > 0 ? 0 : healthLeft(g, j));
  const struck = jobs.filter((j) => g.b.places.some((p) => p.wall === j.tile)).sort((p, q) => health(p) - health(q) || p.tile - q.tile);
  return counting(g, () => {
    for (const j of struck) {
      const take = construction(look, (x) => x === j);
      if (take) return take;
    }
    return construction(look, (x) => jobs.includes(x));
  });
}

/** The column an otter works in now, or null. */
export function columnOf(g: Board, o: Otter): Column | null {
  if (o.care) return 'care';
  if (o.dig) return 'mining';
  if (o.plot >= 0) return 'growing';
  if (o.job >= 0) return 'construction';
  const device = g.d.objects.get(o.device);
  if (device) return objectDef(g.cfg, device).device?.column || null;
  if (o.haul) return o.haul.to.at === 'job' || (o.haul.clears !== undefined && (o.marks.construction !== 'never' || o.marks.hauling === 'never')) ? 'construction' : 'hauling';
  return null;
}

/** The column of the table that an order by hand belongs to. */
export function columnOfErrand(g: Board, errand: Errand | null): Column | null {
  if (!errand) return null;
  if (errand.at === 'job') return 'construction';
  if (errand.at === 'dig') return 'mining';
  if (errand.at === 'mount') return 'hauling';
  const device = g.d.objects.get(errand.id);
  return (device && objectDef(g.cfg, device).device?.column) || null;
}
