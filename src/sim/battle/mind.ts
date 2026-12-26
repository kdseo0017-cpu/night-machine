/**
 * What an otter does next. This is the one list of who comes first (docs/design/work-goods-building.md, 13.8), and no
 * rule outside this file and ./care.ts takes an otter off what it is doing:
 *
 *   1 down                      6 carry, feed (./care.ts)       11 giving the gear back
 *   2 called to fight           7 critical meal                 12 ordinary meal
 *   3 an order of the player    8 forced sleep                  13 ordinary sleep, rest cure
 *   4 urgent bleeding (care.ts)
 *   5 urgent fuel; rounds       9 warning meal                  14 the table (./work.ts)
 *     for a turret in a raid
 *                                                         15 passing the time (./pastime.ts)
 *                                                         (before 14: a crop to be harvested now)
 *                              10 an order by hand, then outer walls in a raid, and the damage once it is over
 *
 * Fuel and care choose one otter for each case; whoever is not chosen goes on down the list.
 */
import type { TileIndex } from '../map/types';
import { at, type Battle, type Board } from './battle';
import { calendarTick, dayTicks, onVigil, skyAt, takesWork } from './calendar';
import { assignCare, assignUrgent, callIn, endCare, findBed, fuelTrip, isCalled, tendsItself } from './care';
import { eachDeckTile, objectDef } from './derive';
import { fuelAtHand, fuelUrgent, heldFuel } from './devices';
import { chooseFood, mealDue } from './food';
import { amountOf, haulStands, lay, leaveMeal, room } from './goods';
import { isAftermath, leaveWork, onHull } from './jobs';
import { callingTurrets, loadsTurret, sharedTrip } from './loading';
import { dutyNow, wake } from './needs';
import { digAt, homeSpot, isOutside, laySpot, wayBack } from './outside';
import { lieDown, pickSwapSpot, putDownLoad, startSwap } from './otters';
import { jobTiles, otterFloor } from './placement';
import { isFight, type AmmoReading } from './rounds';
import type { Otter } from './types';
import { isStoker, letsOthers, passTime, restsEarly } from './pastime';
import { awaitsFuel } from './travel';
import { canGoOut, claimed, closingTiles, nearest, offLimits } from './ways';
import { isHurt } from './wounds';
import { findErrand, findFuelTrip, findAftermath, findHarvest, findWallWork, findWork, stow, takeTrip } from './work';

/** Ordinary sleep is off and all work goes on. */
export function keepsAwake(g: Battle): boolean {
  return onVigil(g.config, g.b, g.ctx.world.clock);
}

/** May it take work from the table at this hour? */
export function mayWork(g: Battle, o: Otter): boolean {
  return takesWork(g.config, g.b, g.ctx.world.clock, o);
}

/** Has it work, or a load that has to go somewhere? */
export function hasWork(o: Otter): boolean {
  return o.job >= 0 || o.device >= 0 || o.plot >= 0 || o.dig !== null || o.haul !== null || o.carry !== null;
}

/** What the ordinary needs wait for: a load in its paws, and a dish that has been begun. */
function isProtected(g: Board, o: Otter): boolean {
  if (o.carry) return true;
  const device = g.d.objects.get(o.device);
  const def = device && objectDef(g.cfg, device).device;
  const recipes = def?.dishes ? def.recipes : null;
  if (!device || !recipes) return false;
  return device.progress > 0 || Object.values(recipes).some((r) => Object.keys(r.takes).some((item) => amountOf(device.holds, item) > 0));
}

/** Leaves whatever it was after, for something that comes before it. What it carries falls at its feet, but not outside. */
function drop(g: Battle, o: Otter): void {
  leaveWork(g, o);
  putDownLoad(g, o);
  leaveMeal(g, o);
  o.bed = -1;
  o.post = -1;
  o.idle = null;
}

// ------------------------------------------------------------------------------------------------
// The lines. Each one says whether the otter is busy with it now, starting it if need be.
// ------------------------------------------------------------------------------------------------

/** An order to dig bare ground has no end of its own: the first need that comes before it ends it. */
function leaveGround(g: Battle, o: Otter): void {
  if (o.errand?.at === 'dig' && !digAt(g, o.errand.id)?.ends) o.errand = null;
}

function toTable(g: Battle, o: Otter): boolean {
  if (!mealDue(g, o)) return false;
  const food = chooseFood(g, o, o);
  if (!food) return false;
  leaveGround(g, o);
  if (o.asleep) {
    const { forced } = o;
    wake(g, o, true);
    // After the meal it goes back to bed, whatever the hour (docs/design/otters-day.md, 5.9).
    if (forced) o.forced = o.sleepCut = true;
  }
  drop(g, o);
  o.meal = { eater: o.id, item: food.item, from: food.from, left: 0, fresh: 1 };
  o.post = food.spot;
  return true;
}

const criticalMeal = (g: Battle, o: Otter): boolean => {
  const { hunger, malnutrition } = g.cfg.day;
  return (o.hunger === 0 || (o.malnutrition >= malnutrition.critical && o.hunger < hunger.low)) && toTable(g, o);
};

const forcedSleep = (g: Battle, o: Otter): boolean => (o.wornOut || (o.rest === 0 && o.activity !== 'overwork')) && toBed(g, o, true);

const warningMeal = (g: Battle, o: Otter): boolean => o.hunger < g.cfg.day.hunger.low && toTable(g, o);

/** What the player has told it to do first [director 2026-12-23]. Ordinary hunger, sleep and free time wait for it. */
const errand = (g: Battle, o: Otter): boolean => {
  const to = o.errand;
  if (!to || o.outfit !== 'work') return false;
  if (to.at === 'dig') {
    if (o.dig?.tile === to.id) return true;
    // What it carries is brought away first, its last load from there as well.
    if (o.carry && canGoOut(g)) return false;
  }
  const coming = (x: Otter): boolean => to.at === 'job' && (x.haul?.clears === to.id || (x.haul?.to.at === 'job' && x.haul.to.id === to.id));
  if (coming(o) || (to.at === 'job' ? o.job : to.at === 'object' ? o.device : to.at === 'mount' && loadsTurret(o) ? (o.haul?.to.id ?? -1) : -1) === to.id) return true;
  const take = findErrand(g, o, to);
  if (take) {
    drop(g, o);
    take();
    return true;
  }
  // Somebody else is on the way with the last of what it needs.
  if (g.b.otters.some(coming)) {
    if (hasWork(o)) drop(g, o);
    return true;
  }
  o.errand = null;
  return false;
};

const outerWalls = (g: Battle, o: Otter): boolean => {
  if (!g.b.raid || g.b.leverDown || o.outfit !== 'work' || o.activity === 'cure' || o.marks.construction === 'never') return false;
  const job = g.b.jobs.find((j) => j.id === (o.job >= 0 ? o.job : o.haul?.to.at === 'job' ? o.haul.to.id : -1));
  if (job && onHull(g, job)) return true;
  const take = findWallWork(g, o);
  if (!take) return false;
  drop(g, o);
  take();
  return true;
};

/**
 * The day ends when the damage of a raid is mended [director 2026-12-24]: at any hour, before the gear goes back, before
 * ordinary meals and sleep. What cannot be done now keeps nobody up.
 */
const aftermath = (g: Battle, o: Otter): boolean => {
  if (g.b.raid || g.b.leverDown || o.activity === 'cure' || o.marks.construction === 'never' || o.dig) return false;
  const job = g.b.jobs.find((j) => j.id === (o.job >= 0 ? o.job : o.haul?.to.at === 'job' ? o.haul.to.id : -1));
  if (job && isAftermath(g, job)) return true;
  const take = findAftermath(g, o);
  if (!take) return false;
  drop(g, o);
  take();
  // Nobody works in combat gear: it comes off where the otter stands.
  if (o.outfit === 'gear') startSwap(g, o);
  return true;
};

const gearBack = (g: Battle, o: Otter): boolean => {
  if (o.outfit !== 'gear') return false;
  // The hurt do it on the spot (docs/design/body-rooms-care.md, 10.3).
  const hurt = isHurt(o);
  if (o.post >= 0 && !hurt) return true;
  const spot = hurt ? -1 : pickSwapSpot(g, o);
  drop(g, o);
  if (spot < 0) startSwap(g, o);
  else o.post = spot;
  return true;
};

const ordinaryMeal = (g: Battle, o: Otter): boolean => toTable(g, o);

/** Does its day send it to bed now? */
function sleepy(g: Battle, o: Otter): boolean {
  if (o.activity === 'cure') return true;
  if (keepsAwake(g) || g.b.era.keeper === o.id) return false;
  if (o.forced && o.sleepCut) return true;
  const { rest } = g.cfg.day;
  const duty = dutyNow(g, o);
  if (o.activity === 'overwork') return duty === 'sleep';
  if (duty === 'work') return false;
  return o.rest <= rest.tired || (duty === 'sleep' && (o.rest < rest.bedtimeBelow || o.sleepCut));
}

const ordinarySleep = (g: Battle, o: Otter): boolean => sleepy(g, o) && toBed(g, o, o.forced && o.sleepCut);

/** To bed, or down on the floor where it stands when there is none. */
function toBed(g: Battle, o: Otter, forced: boolean): boolean {
  if (o.bed >= 0) return true;
  leaveGround(g, o);
  drop(g, o);
  o.forced = forced;
  if (o.outfit === 'gear') {
    startSwap(g, o);
    return true;
  }
  const found = findBed(g, o, o.activity === 'cure');
  if (found) {
    o.bed = found.bed.id;
    return true;
  }
  const spot = floorSpot(g, o);
  if (spot < 0 && isOutside(g, o)) return false;
  if (spot < 0 || spot === at(g, o)) lieDown(g, o);
  else o.post = spot;
  return true;
}

/** Bare floor to lie on: here, or as near as can be. */
function floorSpot(g: Battle, o: Otter): TileIndex {
  const others = claimed(g, o);
  const closing = closingTiles(g);
  const good = (t: TileIndex): boolean => {
    const under = g.d.objects.get(g.d.objectOn[t] as number);
    return otterFloor(g, t, 'auto') && !g.map.base[String(t)] && !others.has(t) && !closing.has(t) && !offLimits(g, t) && !(under && objectDef(g.cfg, under).bed);
  };
  if (good(at(g, o))) return at(g, o);
  return nearest(g, o, tilesWhere(g, good));
}

/**
 * A crop that the player wants harvested now goes before all other work of the table, also of one that is at it already
 * [ops 2026-12-26, for testing]; needs, the fight and what a raid has damaged stay above it. Whoever digs outside fills its load first.
 */
const harvestNow = (g: Battle, o: Otter): boolean => {
  const { crops } = g.b;
  if (o.marks.growing === 'never' || o.dig || !mayWork(g, o) || !Object.values(crops).some((crop) => crop.now)) return false;
  if (o.plot >= 0 && crops[String(o.plot)]?.now) return true;
  const take = findHarvest(g, o);
  if (!take) return false;
  drop(g, o);
  take();
  return true;
};

const theTable = (g: Battle, o: Otter): boolean => {
  if (o.job >= 0 || o.device >= 0 || o.plot >= 0 || o.dig || o.haul) return true;
  if (o.carry && !stow(g, o) && laysDown(g, o)) return true;
  if (o.haul) return true;
  if (mayWork(g, o)) return stokes(g, o) || (!letsOthers(g, o) && findWork(g, o));
  // On watch the generator is all there is to see to.
  return g.b.era.keeper === o.id && stokes(g, o);
};

/** What nothing takes goes onto the floor, tile by tile. Is the otter still at it? */
function laysDown(g: Battle, o: Otter): boolean {
  const { carry } = o;
  const spot = laySpot(g, o);
  if (!carry || spot < 0) {
    putDownLoad(g, o);
    return false;
  }
  o.post = spot;
  if (spot !== at(g, o)) return true;
  const amount = Math.min(carry.amount, room(g, { at: 'tile', id: spot }, carry.item));
  lay(g, spot, carry.item, amount, carry.fresh);
  o.carry = carry.amount > amount ? { ...carry, amount: carry.amount - amount } : null;
  o.post = -1;
  o.lookAt = g.tick;
  return o.carry !== null;
}

/** Ordinary refuelling is for the one at the generator first. */
function stokes(g: Battle, o: Otter): boolean {
  if (!isStoker(g, o) || !g.b.fuel.filling || o.marks.hauling === 'never') return false;
  const trip = findFuelTrip(g, o);
  if (!trip) return false;
  o.post = -1;
  takeTrip(o, trip);
  return true;
}

/** For the watch of the night one goes to bed early, when nothing is left to do; not while all are kept awake. */
const earlySleep = (g: Battle, o: Otter): boolean => !keepsAwake(g) && restsEarly(g, o) && toBed(g, o, false);

// ------------------------------------------------------------------------------------------------
// Outside
// ------------------------------------------------------------------------------------------------

/**
 * What brings an otter in before its load is full [director 2026-12-23]: nobody may be outside now, its day of work is
 * over, it is hungry or tired, or the player has something else for it. The same as in the lines above, so that it does not go out
 * again at once.
 */
function comesIn(g: Battle, o: Otter): boolean {
  if (!canGoOut(g) || o.wornOut || (o.rest === 0 && o.activity !== 'overwork')) return true;
  // Where it was sent, only what comes before an order brings it in.
  if (o.errand?.at === 'dig' && o.errand.id === o.dig?.tile) return o.hunger < g.cfg.day.hunger.low && mealDue(g, o) && chooseFood(g, o, o) !== null;
  if (!mayWork(g, o) || o.errand || sleepy(g, o)) return true;
  return mealDue(g, o) && chooseFood(g, o, o) !== null;
}

/** The machine is about to leave: is this one on its way in from outside, or from where it would be cut off? A load is brought in as always. */
function comesAboard(g: Battle, o: Otter): boolean {
  const out = isOutside(g, o);
  if (out && (o.carry || o.dig)) return false;
  const back = out ? homeSpot(g, o) : wayBack(g, o);
  if (back < 0) return false;
  if (o.post < 0 || hasWork(o) || o.meal || o.bed >= 0 || o.idle) {
    drop(g, o);
    o.post = back;
  }
  return true;
}

/** On its way in with a load: to where it is needed, to a rack, or else onto the floor. */
function bringIn(g: Battle, o: Otter): void {
  if (o.haul || stow(g, o)) return;
  const spot = laySpot(g, o);
  o.post = spot >= 0 ? spot : homeSpot(g, o);
}

interface Line {
  id: string;
  /** Waits for a load in the paws and for a dish that has been begun. */
  waits: boolean;
  take(g: Battle, o: Otter): boolean;
}

/** Lines 7 to 14, from the top. Lines 1 to 6 are asked in `decide`, in every tick. */
const LINES: readonly Line[] = [
  { id: 'criticalMeal', waits: false, take: criticalMeal },
  { id: 'forcedSleep', waits: false, take: forcedSleep },
  { id: 'warningMeal', waits: false, take: warningMeal },
  { id: 'errand', waits: false, take: errand },
  { id: 'outerWalls', waits: false, take: outerWalls },
  { id: 'aftermath', waits: true, take: aftermath },
  { id: 'gearBack', waits: true, take: gearBack },
  { id: 'ordinaryMeal', waits: true, take: ordinaryMeal },
  { id: 'ordinarySleep', waits: true, take: ordinarySleep },
  { id: 'harvestNow', waits: true, take: harvestNow },
  { id: 'theTable', waits: false, take: theTable },
  { id: 'earlySleep', waits: false, take: earlySleep },
];

/** Settles what an otter that stands on a tile does with this tick. */
export function decide(g: Battle, o: Otter): void {
  if (o.asleep) return stirs(g, o);
  // An alarm: whoever is on the way out to another turns round. One that is carried comes in with its helper.
  if (o.care && !o.care.holding && g.b.raid && (isOutside(g, o) || g.b.otters.some((x) => x.id === o.care?.patient && isOutside(g, x)))) endCare(g, o);
  // Line 2: one that carries a patient lays it down first; feeding is broken off.
  if (isCalled(g, o)) {
    if (o.care?.kind === 'feed') endCare(g, o);
    toTurret(g, o);
    return;
  }
  if (o.swapping > 0 || o.order >= 0) return;
  if (o.haul && !haulStands(g, o.haul)) {
    leaveWork(g, o);
    if (o.outfit === 'gear') putDownLoad(g, o);
    o.lookAt = g.tick;
  }
  // In a raid whoever is on the open part goes inside [10.9].
  const bed = g.d.objects.get(o.bed);
  if (!o.care && !fuelTrip(g, o) && ((o.post >= 0 && offLimits(g, o.post)) || (bed && offLimits(g, bed.tile)))) {
    drop(g, o);
    o.lookAt = g.tick;
  }
  // Before the machine leaves whoever would be cut off comes in.
  if (g.b.travel.leaving && !o.care && comesAboard(g, o)) return;
  // A trip for fuel, care and a meal are never cut by a need.
  if (o.care || o.meal || fuelTrip(g, o) || (g.b.raid && loadsTurret(o))) return;
  if (g.tick < o.lookAt) return;
  o.lookAt = g.tick + g.cfg.otter.thinkTicks;
  // What the player's plans will close is no place to go on working at; to pick up or put down there takes only a moment.
  if (o.post >= 0 && !o.haul && (o.job >= 0 || o.device >= 0) && closingTiles(g).has(o.post)) leaveWork(g, o);
  if (o.dig && comesIn(g, o)) leaveWork(g, o);
  // A load from outside is brought in before anything else.
  if (o.carry && !o.dig && isOutside(g, o)) return bringIn(g, o);
  if (!hasWork(o)) {
    assignTrips(g);
    if (!o.haul) assignCare(g);
    if (o.haul || o.care || tendsItself(g, o)) return;
  }
  const safe = isProtected(g, o);
  for (const line of LINES) {
    if ((line.waits && safe) || !line.take(g, o)) continue;
    o.idle = null;
    return;
  }
  if (!passTime(g, o) && o.post < 0) o.post = stepAside(g, o);
}

/** What gets a sleeper up. The alarm, the lever, orders and trips for fuel do it by themselves. */
function stirs(g: Battle, o: Otter): void {
  if (g.tick < o.lookAt) return;
  o.lookAt = g.tick + g.cfg.otter.thinkTicks;
  if (offLimits(g, at(g, o)) || (g.b.travel.leaving && wayBack(g, o) >= 0)) return wake(g, o, true);
  const cure = o.activity === 'cure';
  if (criticalMeal(g, o) || (cure && ordinaryMeal(g, o))) return;
  if (cure) return;
  const { overwork, exhaustion } = g.cfg.day;
  const over = dutyNow(g, o) !== 'sleep';
  const vigil = keepsAwake(g);
  if (vigil && !o.forced) return wake(g, o, true);
  if (o.activity === 'overwork') {
    if ((over || vigil) && o.rest >= overwork.upRest && o.exhaustion < exhaustion.restedBelow) wake(g, o, false);
  } else if (o.rest === 100 && (over || vigil)) wake(g, o, false);
}

/** An idle otter in the way of a job makes room, and nobody stays on the open part in a raid or on the edge of a bed. */
function stepAside(g: Battle, o: Otter): TileIndex {
  const busy = new Set(g.b.jobs.filter((j) => j.layer !== 'deck').flatMap((j) => jobTiles(g, j)));
  const here = at(g, o);
  // Two that have nothing to do do not stand inside each other (docs/design/work-goods-building.md, 12.6).
  const shared = g.b.otters.some((x) => x !== o && !x.down && x.cost === 0 && at(g, x) === here && (x.asleep || x.id < o.id));
  if (!shared && !busy.has(here) && otterFloor(g, here, 'ordered') && !offLimits(g, here)) return -1;
  const others = claimed(g, o);
  return nearest(g, o, tilesWhere(g, (t) => g.d.outer[t] !== 1 && otterFloor(g, t, 'auto') && !busy.has(t) && !others.has(t) && !offLimits(g, t)));
}

function tilesWhere(g: Battle, good: (t: TileIndex) => boolean): TileIndex[] {
  const out: TileIndex[] = [];
  eachDeckTile(g.d, (t) => {
    if (good(t)) out.push(t);
  });
  return out;
}

// ------------------------------------------------------------------------------------------------
// Line 5: urgent fuel
// ------------------------------------------------------------------------------------------------

/**
 * Fuel is about to run out, or the player wants the store full: one otter after the other is sent, the nearest of the
 * first group that has anybody (3.5). Nobody is woken unless nobody else can go and the machine needs it (3.6).
 */
export function assignFuel(g: Battle): void {
  const { b, cfg } = g;
  if (!fuelUrgent(g)) return;
  const able = b.otters.filter((o) => !o.down && !isCalled(g, o) && o.order < 0 && o.swapping === 0 && !fuelTrip(g, o));
  // One on rest cure is as good as asleep, even on its way to a meal (docs/design/body-rooms-care.md, 7.3).
  const resting = (o: Otter): boolean => o.asleep || o.activity === 'cure';
  const awake = able.filter((o) => !resting(o) && !o.care);
  const eats = (o: Otter): boolean => o.meal !== null && o.meal.left > 0;
  const tied = (o: Otter): boolean => o.carry !== null || eats(o) || isProtected(g, o);
  const never = (o: Otter): boolean => o.marks.hauling === 'never';
  const spent = (o: Otter): boolean => o.hunger === 0 || o.rest === 0 || o.errand !== null;
  /** Sends the one with the shortest way to fuel. True when the group has anybody who can go, now or in a moment. */
  const send = (group: readonly Otter[]): boolean => {
    let best: { o: Otter; trip: NonNullable<ReturnType<typeof findFuelTrip>> } | null = null;
    let waits = false;
    for (const o of group) {
      const trip = findFuelTrip(g, o);
      if (!trip) continue;
      if (tied(o)) waits = true;
      else if (!best || trip.spot.cost < best.trip.spot.cost) best = { o, trip };
    }
    if (!best) {
      // Those that dig come in for it.
      if (waits && fuelAtHand(g)) for (const o of group) if (o.dig) callIn(g, o);
      return waits;
    }
    const { o, trip } = best;
    if (o.asleep) wake(g, o, true);
    drop(g, o);
    takeTrip(o, trip);
    // One that was released but still wears its gear takes it off where it stands.
    if (o.outfit === 'gear') startSwap(g, o);
    return true;
  };
  for (const tired of [false, true]) {
    const group = awake.filter((o) => spent(o) === tired);
    if (send(group.filter((o) => !never(o) && !tied(o))) || send(group.filter((o) => !never(o) && tied(o))) || send(group.filter(never))) return;
  }
  const store = heldFuel(g);
  // The dark is about to take the machine: even one that carries a patient lays it down.
  if (b.era.grace >= 0 && store === 0) {
    const helper = able.find((o) => o.care && !o.asleep && findFuelTrip(g, o));
    if (helper) {
      endCare(g, helper);
      if (send([helper])) return;
    }
  }
  const soon = skyAt(g.config, calendarTick(b, g.ctx.world.clock)).toDark <= dayTicks(g.config);
  if (!(b.fuel.ordered || b.travel.phase === 'moving' || awaitsFuel(b.travel) || soon || !b.fuel.running) || b.otters.some((o) => fuelTrip(g, o))) return;
  const last = (o: Otter): number => (o.forced || o.wornOut || o.activity === 'cure' ? 1 : 0);
  for (const o of able.filter((x) => resting(x) && !x.care).sort((p, q) => last(p) - last(q) || q.rest - p.rest)) if (send([o])) return;
}

// ------------------------------------------------------------------------------------------------
// Ammunition in a raid
// ------------------------------------------------------------------------------------------------

/** One that is called to fight, and that the player has sent to load a turret, or that is at it: it gives that up when it makes no sense any more. */
function toTurret(g: Battle, o: Otter): void {
  if (o.haul && !haulStands(g, o.haul)) {
    leaveWork(g, o);
    putDownLoad(g, o);
  }
  if (o.errand?.at !== 'mount' || (loadsTurret(o) && o.haul?.to.id === o.errand.id) || o.care || o.swapping > 0) return;
  const take = findErrand(g, o, o.errand);
  if (!take) {
    o.errand = null;
    return;
  }
  leaveWork(g, o);
  putDownLoad(g, o);
  take();
}

/**
 * The turrets that run low in a raid, the emptiest first: for each the nearest that is free leaves the wall, fetches rounds,
 * loads it and goes back [ops 2026-12-26, for testing]. No more than a share of those on their feet are away for that at a
 * time, but always one. Whoever bleeds or helps, brings the generator its fuel, or was sent to a tile by the player is not free;
 * whoever is at other work or shoots at a monster of the player's choice goes only if nobody else can, and whoever mends a wall
 * only if else nobody at all would load. From the alarm until the fight begins or the lever goes down everybody goes who is up and may haul, and fills what is
 * not full; nobody is woken for it [ops 2026-12-26, for testing].
 */
function assignLoading(g: Battle): void {
  const { b } = g;
  if (!b.raid && !b.leverDown) return;
  const calls = callingTurrets(g);
  if (calls.length === 0) return;
  const up = b.otters.filter((o) => !o.down);
  const fight = isFight(b);
  let away = up.filter(loadsTurret).length;
  const most = fight ? Math.max(1, Math.floor(up.length * g.cfg.ammo.crewShare + 1e-9)) : up.length;
  const free = (o: Otter): boolean =>
    !(o.care || o.asleep || o.meal || fuelTrip(g, o) || loadsTurret(o)) && o.bleeding === 0 && o.stopping === 0 && o.swapping === 0 && o.order < 0 && o.errand === null && o.activity !== 'cure' && !isOutside(g, o) && (b.leverDown || o.marks.hauling !== 'never');
  const mends = (o: Otter): boolean => b.jobs.some((j) => j.kind === 'repair' && j.layer === 'base' && (j.id === o.job || (o.haul?.to.at === 'job' && o.haul.to.id === j.id)));
  const tied = (o: Otter): boolean => o.job >= 0 || o.haul !== null || o.sentAt >= 0;
  const send = (turret: AmmoReading, menders: boolean): void => {
    const ways = up.flatMap((o) => {
      const trip = free(o) && (!fight || mends(o) === menders) ? sharedTrip(g, o, turret) : null;
      return trip ? [{ o, trip, last: tied(o) ? 1 : 0 }] : [];
    });
    const [best] = ways.sort((p, q) => p.last - q.last || p.trip.spot.cost - q.trip.spot.cost || p.o.id - q.o.id);
    if (!best) return;
    drop(g, best.o);
    takeTrip(best.o, best.trip);
    away++;
  };
  for (const turret of calls) if (away < most) send(turret, false);
  if (fight) for (const turret of calls) if (away === 0) send(turret, true);
}

/** Lines 5 and 6 look around as often as an otter does. */
export function assignHelp(g: Battle): void {
  if (g.tick % g.cfg.otter.thinkTicks !== 0) return;
  assignTrips(g);
  assignCare(g);
  assignLoading(g);
}

/** Lines 4 and 5: urgent bleeding before fuel, except in the last seconds of the dark with nothing left to burn (docs/design/body-rooms-care.md, 3.4). */
function assignTrips(g: Battle): void {
  if (g.b.era.grace < 0 || heldFuel(g) > 0) assignUrgent(g);
  assignFuel(g);
}

