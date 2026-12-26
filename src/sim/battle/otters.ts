/**
 * What an otter does with its next tick, once ./mind.ts has decided what that is: it walks to its goal, or, once there,
 * changes, shoots, works, picks up, puts down, eats, helps or lies down. One thing at a time.
 *
 * An otter that is called to fight goes for the rack, then for the tile the player sent it to, then for a free firing
 * step on the raid's side (or, on "fall back", a tile away from the walls). Gear comes only from the rack, but it can be
 * taken off anywhere; an otter that cannot get gear stays unarmed and keeps away from the walls.
 */
import type { CommandResult } from '../../core/types';
import type { PathMode, TileIndex } from '../map/types';
import { advance, at, counting, halt, paceOf, ticks, type Battle, type Board } from './battle';
import { openHoles } from './breach';
import { keepTarget, NOBODY } from './byHand';
import { calendarTick, hourTicks, skyAt } from './calendar';
import { bedTile, carryAlong, endCare, fuelTrip, isCalled, runCare, tendsItself } from './care';
import { eachDeckTile, isOuterTile, objectDef } from './derive';
import { homePower, nextPiece, readiness } from './devices';
import { tendCrop } from './crops';
import { eat } from './food';
import { addTo, amountOf, available, change, freshAt, goodsAt, kindsIn, lay, leaveMeal, putDown, room, takeFrom } from './goods';
import { fireOtterGun } from './guns';
import { leaveWork, workable, workOn } from './jobs';
import { decide, mayWork } from './mind';
import { wake, weakness, workSpeed } from './needs';
import { digOn, homeSpot, isOutside, wayBack } from './outside';
import { otterFloor, swapSpots } from './placement';
import { practise } from './skills';
import type { DeckObject, Haul, Otter } from './types';
import { canFollow, claimed, closingTiles, isCutOff, mayStay, nearest, route, seatsOf, spotFor, stepAlong } from './ways';
import { fetchFor } from './work';
import { injuryOf, stopOwn } from './wounds';

// ------------------------------------------------------------------------------------------------
// Combat gear
// ------------------------------------------------------------------------------------------------

/** Combat gear while the lever is down, or when the player says so for one otter. */
export function outfitFor(o: Otter, leverDown: boolean): Otter['outfit'] {
  return leverDown || o.armed ? 'gear' : 'work';
}

function gearRacks(g: Board): DeckObject[] {
  return g.b.objects.filter((x) => objectDef(g.cfg, x).gearRack);
}

function rackSpots(g: Board, racks = gearRacks(g)): TileIndex[] {
  return racks.flatMap((x) => swapSpots(g, x));
}

/** The nearest free tile at a combat rack, or at one of those given, or -1. */
export function pickSwapSpot(g: Battle, o: Otter, racks = gearRacks(g)): TileIndex {
  const others = claimed(g, o);
  return nearest(g, o, rackSpots(g, racks).filter((t) => otterFloor(g, t, 'auto') && !others.has(t)));
}

/** Begins to change where it stands. */
export function startSwap(g: Battle, o: Otter): void {
  halt(o);
  o.swapping = ticks(g.config, g.cfg.otter.swapSeconds);
}

function swap(g: Battle, o: Otter): void {
  o.swapping--;
  if (o.swapping > 0) return;
  // One that came back for a charge keeps its gear on.
  if (o.refill >= 0) {
    takeCharge(g, o);
    return goBack(g, o);
  }
  o.outfit = o.outfit === 'gear' ? 'work' : 'gear';
  if (o.outfit === 'gear') takeCharge(g, o);
  else giveBackCharge(g, o);
  // Urgent fuel, or a repair after the raid, was given to it before it changed.
  if (!o.haul && o.job < 0) o.post = -1;
  o.lookAt = g.tick;
  g.ctx.emit({ type: 'otter.geared', otter: o.id, outfit: o.outfit });
}

// ------------------------------------------------------------------------------------------------
// Charges for the launcher (docs/design/raids-screen.md, 3.4.10)
// ------------------------------------------------------------------------------------------------

/** The combat racks that have a charge. */
function loadedRacks(g: Board): DeckObject[] {
  return gearRacks(g).filter((x) => amountOf(x.holds, g.cfg.shock.charge) > 0);
}

/** The racks, those at which it stands first. */
function fromHere(g: Board, o: Otter, racks: DeckObject[]): DeckObject[] {
  const here = (x: DeckObject): boolean => swapSpots(g, x).includes(at(g, o));
  return [...racks.filter(here), ...racks.filter((x) => !here(x))];
}

/** At a combat rack one charge goes into its launcher, out of that rack or else another; anywhere else there is none. */
function takeCharge(g: Battle, o: Otter): void {
  if (o.charge !== '' || !rackSpots(g).includes(at(g, o))) return;
  const [rack] = fromHere(g, o, loadedRacks(g));
  if (!rack) return;
  o.charge = g.cfg.shock.charge;
  change(rack.holds, o.charge, -1);
}

/** The gear comes off: a charge that was not used goes back into a combat rack, or down at its feet when none has room. */
export function giveBackCharge(g: Battle, o: Otter): void {
  const item = o.charge;
  if (item === '') return;
  o.charge = '';
  const rack = fromHere(g, o, gearRacks(g)).find((x) => room(g, { at: 'object', id: x.id }, item) >= 1);
  if (rack) change(rack.holds, item, 1);
  else putDown(g, at(g, o), { [item]: 1 });
}

/** `otter.charge`: the player sends an otter in combat gear back to the rack for a charge; then it goes to its place again. */
export function sendForCharge(g: Battle, id: number): CommandResult {
  const no = (reason: string): CommandResult => ({ ok: false, reason });
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return no('noOtter');
  if (o.down) return no('otterDown');
  // One that is released is on its way to give the gear back.
  if (o.outfit !== 'gear' || o.swapping > 0 || !isCalled(g, o)) return no('notGeared');
  if (o.charge !== '') return no('hasCharge');
  const racks = loadedRacks(g);
  if (racks.length === 0) return no('noCharge');
  if (pickSwapSpot(g, o, racks) < 0) return no('unreachable');
  // Told twice, it still goes back to where it was at first.
  if (o.refill < 0) o.refill = o.order >= 0 ? o.order : o.post >= 0 && !o.care ? o.post : at(g, o);
  return { ok: true };
}

/** On its way to a rack that has a charge. Nobody waits for one: when there is none left, or no way, it goes back without. */
function fetchCharge(g: Battle, o: Otter): void {
  const racks = loadedRacks(g);
  if (!rackSpots(g, racks).includes(o.post) || claimed(g, o).has(o.post)) o.post = pickSwapSpot(g, o, racks);
  if (o.post < 0) return goBack(g, o);
  if (o.post === at(g, o)) return startSwap(g, o);
  stepAlong(g, o, o.post, 'auto');
  if (o.cost === 0) goBack(g, o);
}

/** Back to where it was sent, or else to the place it had, if that is still free. */
function goBack(g: Battle, o: Otter): void {
  const tile = o.refill;
  endRefill(o);
  halt(o);
  if (o.order < 0 && otterFloor(g, tile, 'auto') && !claimed(g, o).has(tile)) o.post = tile;
}

/** It goes for no charge any more, whether it has one or not. */
export function endRefill(o: Otter): void {
  if (o.refill < 0) return;
  o.refill = -1;
  o.swapping = 0;
  // Whoever helps somebody is on its way for that.
  if (!o.care) o.post = -1;
}

// ------------------------------------------------------------------------------------------------
// Where to fight
// ------------------------------------------------------------------------------------------------

/** How far a tile lies toward the raid, as seen from the middle of the deck. */
function towardRaid(g: Board, tile: TileIndex): number {
  const { raid } = g.b;
  const { x, y, w, h } = g.d.box;
  if (!raid) return 0;
  const dx = 2 * ((tile % g.d.width) - x) - (w - 1);
  const dy = 2 * (Math.floor(tile / g.d.width) - y) - (h - 1);
  return dx * raid.dirX + dy * raid.dirY;
}

/** The free firing step that lies most toward the raid. */
function pickStep(g: Battle, o: Otter): TileIndex {
  const others = claimed(g, o);
  const steps = g.b.objects
    .filter((x) => objectDef(g.cfg, x).firingStep && !others.has(x.tile))
    .map((x) => x.tile)
    .sort((p, q) => towardRaid(g, q) - towardRaid(g, p) || p - q);
  return steps.find((t) => route(g, o, [t], 'auto') !== null) ?? -1;
}

/** A tile away from the outer walls: far from the holes, or from the raid's side while there is none. */
function pickShelter(g: Battle, o: Otter): TileIndex {
  const { d } = g;
  const others = claimed(g, o);
  // A door that stands open for a moment is no reason to stay away from it.
  const holes = openHoles(g).filter((t) => g.map.base[String(t)]?.wrecked !== false);
  const xy = (t: TileIndex): [number, number] => [t % d.width, Math.floor(t / d.width)];
  const safety = (t: TileIndex): number => {
    if (holes.length === 0) return -towardRaid(g, t);
    const [x, y] = xy(t);
    return Math.min(...holes.map((h) => (xy(h)[0] - x) ** 2 + (xy(h)[1] - y) ** 2));
  };
  const beside = (t: TileIndex): boolean => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => d.outer[t + dy * d.width + dx] === 1));
  const spots: TileIndex[] = [];
  eachDeckTile(d, (t) => {
    if (d.inside[t] === 1 && !beside(t) && otterFloor(g, t, 'auto') && !g.map.base[String(t)] && !others.has(t)) spots.push(t);
  });
  spots.sort((p, q) => safety(q) - safety(p) || p - q);
  return spots.find((t) => route(g, o, [t], 'auto') !== null) ?? -1;
}

/** One that is called to fight. `busy` = it is at its own wound in this tick: it walks, but does not shoot. */
function fight(g: Battle, o: Otter, busy: boolean): void {
  const { b } = g;
  // Something was built where it was sent, or on the only way there, or the machine leaves. In a raid monsters may still clear the way.
  const sure = o.order >= 0 && canFollow(g, o, o.order);
  const blocked = b.raid !== null && !b.travel.leaving && !(isCutOff(g, o.order) && isOutside(g, o)) && route(g, o, [o.order], 'ordered') === null;
  if (o.order >= 0 && (!otterFloor(g, o.order, 'ordered') || (!sure && !blocked))) o.order = -1;
  // Outside nobody fights: it runs in first, with its load [director 2026-12-23]; and so does one that the machine would cut off.
  if (isOutside(g, o)) {
    const home = sure ? o.order : homeSpot(g, o);
    if (home < 0) return halt(o);
    return stepAlong(g, o, home, sure ? 'ordered' : 'auto');
  }
  const back = b.travel.leaving ? wayBack(g, o) : -1;
  if (back >= 0) return stepAlong(g, o, back, 'auto');
  putDownLoad(g, o);
  if (o.refill >= 0) return fetchCharge(g, o);
  const unarmed = o.outfit !== 'gear';
  let goal: TileIndex = -1;
  if (unarmed) {
    if (o.post < 0) o.post = pickSwapSpot(g, o);
    goal = o.post;
  }
  if (goal < 0 && o.order >= 0) {
    // In combat gear it stays where it was sent (docs/design/work-goods-building.md, 13.5).
    goal = o.order;
  }
  if (goal < 0 && b.raid) {
    if (o.post >= 0 && b.otters.some((x) => x !== o && x.order === o.post)) o.post = -1;
    if (o.post < 0 && !unarmed && b.stance === 'post') o.post = pickStep(g, o);
    if (o.post < 0) goal = pickShelter(g, o);
    if (o.post < 0 && !unarmed) o.post = goal;
    if (goal < 0) goal = o.post;
  }
  // Without a raid it only goes back to where it was before it went for a charge.
  if (goal < 0 && !b.raid) goal = o.post;
  if (goal >= 0 && goal !== at(g, o)) {
    stepAlong(g, o, goal, goal === o.order ? 'ordered' : 'auto');
    if (o.cost > 0) return;
    o.post = -1;
  }
  halt(o);
  if (!unarmed) {
    if (!b.raid) o.post = -1;
    if (o.reload === 0 && !busy) fireOtterGun(g, o);
  } else if (!busy && rackSpots(g).includes(at(g, o)) && o.post === at(g, o)) startSwap(g, o);
}

// ------------------------------------------------------------------------------------------------
// Letting go
// ------------------------------------------------------------------------------------------------

/** An otter puts what it carries down around it. Outside it keeps it, and brings it in. */
export function putDownLoad(g: Battle, o: Otter): void {
  if (!o.carry || isOutside(g, o)) return;
  const { item, amount, fresh } = o.carry;
  o.carry = null;
  putDown(g, at(g, o), { [item]: amount }, { [item]: fresh });
}

/** An alarm, the lever, or a word to the crew: this otter drops everything and thinks again. Carrying a patient is finished first. */
export function interrupt(g: Battle, o: Otter): void {
  const called = isCalled(g, o);
  endRefill(o);
  if (!called) o.sentAt = NOBODY;
  if (called) o.errand = null;
  // A change of clothes that has begun is finished, unless the other clothes are wanted now (docs/design/work-goods-building.md, 13.7).
  if (o.outfit === outfitFor(o, g.b.leverDown)) o.swapping = 0;
  if (o.care) {
    // Feeding is broken off by a call to fight; a release lets it go on.
    if (called && o.care.kind === 'feed') endCare(g, o);
    return;
  }
  // A release does not cut a meal short.
  if (!called && o.meal) return;
  leaveWork(g, o);
  leaveMeal(g, o);
  o.idle = null;
  o.post = -1;
  if (o.asleep) wake(g, o, true);
  o.bed = -1;
  o.lookAt = g.tick;
  if (called) putDownLoad(g, o);
}

// ------------------------------------------------------------------------------------------------
// One tick
// ------------------------------------------------------------------------------------------------

/** To an ordinary meal or to bed an otter strolls, unless there is something to hurry for. */
function strolls(g: Battle, o: Otter): boolean {
  if (o.care || o.haul || !((o.meal && o.meal.left === 0) || o.bed >= 0 || o.idle)) return false;
  // Between the warning and the dark everybody hurries, whether the machine stands or drives.
  const { toDark, dark } = skyAt(g.config, calendarTick(g.b, g.ctx.world.clock));
  if (!dark && toDark <= g.cfg.era.warningHours * hourTicks(g.config)) return false;
  return !g.b.raid && o.activity !== 'overwork' && o.hunger >= g.cfg.day.hunger.low && o.rest > 0;
}

/** Walks on to a tile. True when it is there; without a way it gives up what it was after. */
function reach(g: Battle, o: Otter, goal: TileIndex, mode: PathMode = 'auto'): boolean {
  if (goal === at(g, o)) {
    halt(o);
    return true;
  }
  if (goal >= 0) stepAlong(g, o, goal, mode);
  if (goal >= 0 && o.cost > 0) return false;
  // The way is blocked: somebody else may have more luck with it, and this one looks for something else.
  halt(o);
  leaveWork(g, o);
  leaveMeal(g, o);
  o.bed = -1;
  o.post = -1;
  return false;
}

function runOtter(g: Battle, o: Otter): void {
  if (o.reload > 0) o.reload--;
  const busy = o.stopping > 0;
  if (busy) {
    if (o.asleep) wake(g, o, true);
    stopOwn(g, o);
  }
  if (o.asleep) {
    decide(g, o);
    if (o.asleep) return;
  }
  const before = at(g, o);
  const pace = paceOf(g.config, g.cfg.otter.speed * (1 - weakness(g, o)) * (strolls(g, o) ? g.cfg.day.stroll : 1) * (injuryOf(g, o)?.walk ?? 1));
  const free = advance(o, pace);
  if (at(g, o) !== before) g.d.inStale = true;
  carryAlong(g, o);
  if (!free) return;
  if (tendsItself(g, o)) return halt(o);
  decide(g, o);
  if (o.asleep || tendsItself(g, o)) return halt(o);
  if (o.swapping > 0) return o.stopping > 0 ? halt(o) : swap(g, o);
  if (o.care) return runCare(g, o);
  if (isCalled(g, o)) return fight(g, o, busy || o.stopping > 0);
  if (o.order >= 0) {
    if (reach(g, o, o.order, 'ordered') || o.cost === 0) o.order = -1;
    return;
  }
  // Outside it walks on while it stops its own bleeding, but does no work.
  const there = (): boolean => reach(g, o, o.post) && o.stopping === 0;
  if (o.haul) {
    if (there()) doHaul(g, o, o.haul);
    return;
  }
  if (o.meal) {
    if (there()) eat(g, o);
    return;
  }
  if (o.device >= 0) {
    if (there()) workDevice(g, o);
    return;
  }
  if (o.job >= 0) {
    if (!there()) return;
    const job = g.b.jobs.find((j) => j.id === o.job);
    if (!job || !workable(g, job)) return letGo(g, o);
    const { construction: skill } = g.cfg.skills.columns;
    // Work that is done and only waits for a free tile teaches nothing.
    if (job.needed === 0 || job.done < job.needed) practise(g, o, skill);
    workOn(g, job, workSpeed(g, o, skill));
    if (o.job >= 0) spend(g, o);
    return;
  }
  if (o.dig) {
    if (there()) digOn(g, o);
    return;
  }
  if (o.plot >= 0) {
    if (!there()) return;
    const { growing: skill } = g.cfg.skills.columns;
    practise(g, o, skill);
    if (tendCrop(g, o.plot, workSpeed(g, o, skill))) letGo(g, o);
    return;
  }
  if (o.bed >= 0) {
    const tile = bedTile(g, o, o.bed);
    if (tile < 0) {
      o.bed = -1;
      o.lookAt = g.tick;
    } else if (reach(g, o, tile)) {
      lieDown(g, o);
    }
    return;
  }
  if (o.post >= 0 && reach(g, o, o.post)) {
    // At the combat rack, to give the gear back; or it only made room.
    if (o.outfit === 'gear') startSwap(g, o);
    o.post = -1;
  } else if (o.post < 0) halt(o);
}

export function lieDown(g: Battle, o: Otter): void {
  halt(o);
  o.asleep = true;
  o.post = -1;
  o.lookAt = g.tick;
}

/** Done with it, or it makes no sense any more: it looks for the next thing at once. */
function letGo(g: Battle, o: Otter): void {
  leaveWork(g, o);
  o.lookAt = g.tick;
}

/** After two hours at one thing an otter chooses again; what is best for it still, it goes on with. */
function spend(g: Battle, o: Otter): void {
  o.stint--;
  if (o.stint > 0) return;
  // A stint at a machine is all the player asked for; a plan is worked on until it is done.
  if (o.errand?.at === 'object' && o.errand.id === o.device) o.errand = null;
  letGo(g, o);
}

/** At its place at a device: it brings what is missing, sits down, or leaves when the device stands still. */
function workDevice(g: Battle, o: Otter): void {
  const device = g.d.objects.get(o.device);
  const def = device && objectDef(g.cfg, device).device;
  if (!device || !def) return letGo(g, o);
  const { status, why, powered } = counting(g, () => ({ status: readiness(g, device), why: nextPiece(g, device).why, powered: def.draw === 0 || homePower(g, device).powered.has(device.id) }));
  // Work without an end stops with the working day; a dish is finished.
  if (!def.dishes && !o.errand && !mayWork(g, o)) return letGo(g, o);
  if (status === 'noInput' && why === null) {
    if (!fetchFor(g, o, device)) letGo(g, o);
    return;
  }
  if (status !== 'working') return letGo(g, o);
  const sides = seatsOf(g, device.id);
  const shut = closingTiles(g);
  if (!sides.includes(at(g, o)) || shut.has(at(g, o))) {
    // It has just brought something and stands wherever it put it down.
    const others = claimed(g, o);
    o.post = nearest(g, o, sides.filter((t) => mayStay(g, t) && !shut.has(t) && !others.has(t)));
    if (o.post < 0) letGo(g, o);
    return;
  }
  if (o.since < 0) o.since = g.tick;
  if (!powered) return letGo(g, o);
  spend(g, o);
}

/** At the place: picks up what was promised and goes on to the next place, or puts down what fits. */
function doHaul(g: Battle, o: Otter, h: Haul): void {
  const next = h.picks[0];
  if (next) {
    const amount = Math.min(next.amount, available(g, next.from, h.item, h));
    if (amount < 1) {
      // This pile is gone: what is left of the trip still counts (docs/design/power-research-craft-skills.md, 1.9).
      h.picks.shift();
      h.amount -= next.amount;
      const goal = h.picks[0]?.from ?? (o.carry ? h.to : null);
      o.post = goal ? spotFor(g, o, goal) : -1;
      if (o.post < 0) letGo(g, o);
      return;
    }
    const fresh = freshAt(g, next.from, h.item);
    if (next.from.at === 'tile') takeFrom(g, next.from.id, h.item, amount);
    else {
      const from = goodsAt(g, next.from);
      if (from) change(from, h.item, -amount);
    }
    const had = o.carry?.amount ?? 0;
    o.carry = { item: h.item, amount: had + amount, fresh: ((o.carry?.fresh ?? 0) * had + fresh * amount) / (had + amount) };
    h.amount -= next.amount - amount;
    h.picks.shift();
    g.ctx.emit({ type: 'goods.moved', otter: o.id, item: h.item, amount, put: false, tile: next.from.at === 'tile' ? next.from.id : -1 });
    o.post = spotFor(g, o, h.picks[0]?.from ?? h.to);
    if (o.post < 0) letGo(g, o);
    return;
  }
  if (!o.carry) return letGo(g, o);
  const { fresh } = o.carry;
  const amount = Math.min(o.carry.amount, h.amount, room(g, h.to, h.item, h));
  if (amount < 1) return letGo(g, o);
  if (h.to.at === 'tile') lay(g, h.to.id, h.item, amount, fresh);
  else {
    const object = h.to.at === 'object' ? g.d.objects.get(h.to.id) : undefined;
    const to = goodsAt(g, h.to);
    if (to) addTo({ goods: to, fresh: object?.fresh ?? {} }, g.cfg, h.item, amount, fresh);
  }
  o.carry = o.carry.amount > amount ? { ...o.carry, amount: o.carry.amount - amount } : null;
  g.ctx.emit({ type: 'goods.moved', otter: o.id, item: h.item, amount, put: true, tile: h.to.at === 'tile' ? h.to.id : -1 });
  if (o.device < 0) return letGo(g, o);
  // The worker has brought what its device needs; anything too much goes back.
  putDownLoad(g, o);
  o.haul = null;
  o.post = at(g, o);
}

export function runOtters(g: Battle): void {
  for (const o of g.b.otters) {
    if (o.down) continue;
    const walked = o.cost > 0;
    runOtter(g, o);
    keepTarget(g, o, walked);
  }
}
