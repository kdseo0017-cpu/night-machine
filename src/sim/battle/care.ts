/**
 * Beds, and help for others: who goes, stopping a bleeding, carrying those who are down to bed and feeding them
 * (docs/design/body-rooms-care.md, 3 to 8, 12 and 13). Nobody is woken for it but otters on rest cure, unless the patient
 * would stay outside or is down and bleeds.
 */
import type { Mark, RoomDef } from '../../config';
import type { PathMode, TileIndex } from '../map/types';
import { at, halt, ticks, type Battle, type Board } from './battle';
import { FOUR, footprint, objectDef, roomAt } from './derive';
import { heldFuel } from './devices';
import { chooseFood, swallow } from './food';
import { leaveMeal, objectBusy, takeFrom } from './goods';
import { leaveWork } from './jobs';
import { wake } from './needs';
import { putDownLoad } from './otters';
import { learn } from './skills';
import { homeSpot, isAway, isOutside, layLoad, wayBack } from './outside';
import type { Care, DeckObject, Otter } from './types';
import { FAR, claimed, closest, isCutOff, reachOf, route, stepAlong, offLimits } from './ways';
import { beginStop, stopBleeding, stopTicks } from './wounds';

// ------------------------------------------------------------------------------------------------
// Beds
// ------------------------------------------------------------------------------------------------

export interface FreeBed {
  bed: DeckObject;
  tile: TileIndex;
}

/**
 * The bed for an otter, reached by `walker`. The healthy like a bedroom, and rather take the floor than a hospital bed. A
 * patient likes a hospital bed, best in a sick room; of the others it leaves a bedroom to those who gain by it. Before the machine leaves no bed counts that it would cut off.
 */
export function findBed(g: Board, walker: Otter, patient: boolean, mode: PathMode = 'auto'): FreeBed | null {
  const reach = reachOf(g, walker, mode);
  let best: { bed: DeckObject; tile: TileIndex; rank: number; cost: number } | null = null;
  for (const bed of g.b.objects) {
    const def = objectDef(g.cfg, bed);
    if (!def.bed || (!patient && def.forPatients) || offLimits(g, bed.tile) || leftBehind(g, bed.tile) || objectBusy(g, bed) || g.b.otters.some((o) => o.bed === bed.id)) continue;
    const spot = closest(reach, footprint(def, bed.tile, bed.turned, g.d.width), () => true);
    if (!spot) continue;
    const room = g.cfg.day.rooms[roomAt(g.d, bed.tile)?.use ?? ''];
    const own = (room?.sleepMemory ?? '') !== '';
    const rank = !patient ? (own ? 0 : 1) : def.forPatients ? (room?.patients ? 0 : 1) : own ? 3 : 2;
    if (!best || rank < best.rank || (rank === best.rank && spot.cost < best.cost)) best = { bed, tile: spot.tile, rank, cost: spot.cost };
  }
  return best && { bed: best.bed, tile: best.tile };
}

/** Is the machine about to leave, and would this tile be cut off then? */
function leftBehind(g: Board, tile: TileIndex): boolean {
  return g.b.travel.leaving && isCutOff(g, tile);
}

/** Has it to be fetched although nothing may be free for it: from outside, or from where the machine would cut it off? */
function mustCome(g: Board, patient: Otter): boolean {
  return isOutside(g, patient) || (g.b.travel.leaving && isAway(g, patient));
}

/** The tile of its bed an otter is heading for, or -1 when the bed is gone. */
export function bedTile(g: Board, walker: Otter, bedId: number, mode: PathMode = 'auto'): TileIndex {
  const bed = g.d.objects.get(bedId);
  if (!bed) return -1;
  return closest(reachOf(g, walker, mode), footprint(objectDef(g.cfg, bed), bed.tile, bed.turned, g.d.width), () => true)?.tile ?? -1;
}

/** Is it there to be cared for: down, or on rest cure? The hospital beds are for these. */
export function isPatient(o: Otter): boolean {
  return o.down || o.activity === 'cure';
}

/** Is this a bed that only patients use? */
export function forPatients(g: Board, bed: DeckObject): boolean {
  return objectDef(g.cfg, bed).forPatients;
}

/** Does it lie in a hospital bed, or walk to one for itself? */
export function inHospital(g: Board, o: Otter): boolean {
  const bed = o.care ? undefined : g.d.objects.get(o.bed);
  return bed !== undefined && forPatients(g, bed);
}

/** What the sick room does for the patient that lies in it, or null. */
export function sickRoom(g: Board, o: Otter): NonNullable<RoomDef['patients']> | null {
  const bed = g.d.objects.get(o.bed);
  if (!bed || !inHospital(g, o) || !isPatient(o) || !(o.down || o.asleep)) return null;
  return g.cfg.day.rooms[roomAt(g.d, bed.tile)?.use ?? '']?.patients ?? null;
}

/** Its level in what care trains. */
export function careLevel(g: Board, o: Otter): number {
  const { care } = g.cfg.skills.columns;
  return care ? o.skills[care].level : 0;
}

// ------------------------------------------------------------------------------------------------
// Who helps
// ------------------------------------------------------------------------------------------------

/** Is it called to fight: by the lever, or by a word of the player? */
export function isCalled(g: Board, o: Otter): boolean {
  return g.b.leverDown || o.armed;
}

/** Tiles a helper keeps away from: monsters, and the four beside each. */
function danger(g: Board): Set<TileIndex> {
  const out = new Set<TileIndex>();
  for (const m of g.b.monsters) {
    const t = at(g, m);
    out.add(t);
    for (const [dx, dy] of FOUR) out.add(t + dy * g.d.width + dx);
  }
  return out;
}

/** Does it hold a firing step or a tile in this raid, or is it on its way there? One that has fallen back has no post once it is there. */
export function holdsPost(g: Board, o: Otter): boolean {
  if (!g.b.raid || !isCalled(g, o) || o.down || o.outfit !== 'gear') return false;
  if (o.order >= 0) return true;
  // One that fetches a charge comes back to its place.
  const post = o.refill >= 0 ? o.refill : o.post;
  return post >= 0 && (post !== at(g, o) || g.b.objects.some((x) => x.tile === post && objectDef(g.cfg, x).firingStep));
}

/** Does it stand still for its own wound? One that is called, sent, helps or is outside walks on meanwhile. */
export function tendsItself(g: Board, o: Otter): boolean {
  return o.stopping > 0 && !isCalled(g, o) && o.order < 0 && !o.care && !isOutside(g, o);
}

export function helperOf(g: Board, patient: Otter): Otter | undefined {
  return g.b.otters.find((o) => o.care?.patient === patient.id);
}

/** Where a bleeding is stopped or a patient fed from: its own tile and the four beside it, but for those of others and `avoid`. */
function workTiles(g: Board, helper: Otter, patient: Otter, avoid?: ReadonlySet<TileIndex>): TileIndex[] {
  const others = claimed(g, helper);
  const there = at(g, patient);
  return [there, ...FOUR.map(([dx, dy]) => there + dy * g.d.width + dx).filter((t) => !others.has(t))].filter((t) => !avoid?.has(t));
}

/** Is there a way to stop its bleeding? By itself nobody goes through locked doors, or over or beside a monster. */
function stopWay(g: Battle, helper: Otter, patient: Otter, ordered: boolean): boolean {
  const avoid = ordered || g.b.monsters.length === 0 ? undefined : danger(g);
  if (avoid?.has(at(g, patient))) return false;
  return route(g, asCarrier(helper, patient), workTiles(g, helper, patient, avoid), ordered ? 'ordered' : 'auto', avoid) !== null;
}

/** What a helper is wanted for: 'urgent' = the patient is down and bleeds, 'stop' = it stands and bleeds. */
type Need = 'urgent' | Care['kind'];

/** The first group that has anybody in it gives the helper; one that starves, drops from tiredness or has an order goes only if nobody else can, unless it is urgent. */
function pickHelper(g: Battle, patient: Otter, kind: Need): Otter | null {
  const { b } = g;
  const reached = new Map<Otter, number>();
  const can = (o: Otter): boolean => {
    if (o === patient || o.down || o.care || o.order >= 0 || o.swapping > 0 || o.bleeding > 0 || (o.haul && fuelTrip(g, o)) || holdsPost(g, o)) return false;
    if (kind === 'urgent' || kind === 'stop') {
      // One that has something in its paws finishes that first; meanwhile the patient sees to itself.
      if (kind === 'stop' && busyHands(o)) return false;
      if (b.raid && (isOutside(g, patient) || isOutside(g, o))) return false;
      const way = closest(reachOf(g, asCarrier(o, patient)), workTiles(g, o, patient), () => true);
      if (!way || !stopWay(g, o, patient, false)) return false;
      reached.set(o, way.cost);
      return true;
    }
    if (kind === 'feed' && (o.outfit === 'gear' || isCalled(g, o))) return false;
    if (b.raid && (isCalled(g, o) || isOutside(g, patient))) return false;
    const cost = reachOf(g, kind === 'carry' ? asCarrier(o, patient) : o).of(at(g, patient));
    reached.set(o, cost);
    return cost < FAR;
  };
  const cure = (o: Otter): boolean => o.activity === 'cure';
  type Group = (o: Otter) => boolean;
  const awake = (mark: Mark): Group => (o) => !o.asleep && !cure(o) && o.marks.care === mark;
  const asleep = (mark: Mark): Group => (o) => o.asleep && !cure(o) && o.marks.care === mark;
  const resting: Group = (o) => cure(o) && o.marks.care !== 'never';
  const groups: Record<Need, Group[]> = {
    urgent: [awake('first'), awake('normal'), asleep('first'), asleep('normal'), awake('helping'), resting, awake('never'), () => true],
    // One that lies outside or would be left behind is fetched, whoever has to get up for it.
    carry: [awake('first'), awake('normal'), awake('helping'), resting, awake('never'), () => mustCome(g, patient)],
    feed: [awake('first'), awake('normal'), awake('helping'), resting, awake('never'), () => mustCome(g, patient)],
    // One on its feet can see to itself: nobody gets up for it.
    stop: [awake('first'), awake('normal'), awake('helping'), awake('never')],
  };
  const free = b.otters.filter(can);
  const spent = (o: Otter): boolean => kind !== 'urgent' && (o.hunger === 0 || o.rest === 0 || o.errand !== null);
  for (const last of [false, true]) {
    for (const group of groups[kind]) {
      const mine = free.filter((o) => group(o) && spent(o) === last);
      // The better one at it, then the nearer one.
      const skilled = (o: Otter): number => careLevel(g, o);
      if (mine.length > 0) return mine.reduce((p, q) => (skilled(q) > skilled(p) || (skilled(q) === skilled(p) && (reached.get(q) as number) < (reached.get(p) as number)) ? q : p));
    }
  }
  return null;
}

/** Is it bringing fuel to the generator? Such a trip is finished whatever else calls. */
export function fuelTrip(g: Board, o: Otter): boolean {
  const to = o.haul?.to.at === 'object' ? g.d.objects.get(o.haul.to.id) : undefined;
  return to !== undefined && objectDef(g.cfg, to).fuelStore;
}

/** What keeps a patient from being helped, for its card (docs/design/body-rooms-care.md, 6.7, 6.8 and 18.3). Empty = nothing, or it is being helped. */
export type CareLack = 'alone' | 'holds' | 'posts' | 'monsters' | 'gear' | 'locked' | 'noWay' | 'asleep' | 'noBed' | 'noFood' | 'nobody';

export function careLacks(g: Board, patient: Otter): CareLack[] {
  const { b, cfg } = g;
  const locked = (): CareLack => (Object.values(g.map.base).some((x) => x.door?.locked && !x.wrecked) ? 'locked' : 'noWay');
  if (patient.bleeding > 0) {
    if (helperOf(g, patient) || patient.stopping > 0) return [];
    // On its feet it sees to itself, except at its post (13.2).
    if (!patient.down) return holdsPost(g, patient) ? ['holds'] : [];
    const others = b.otters.filter((o) => o !== patient && !o.down);
    if (others.length === 0) return ['alone'];
    if (danger(g).has(at(g, patient))) return ['monsters'];
    const near = others.filter((o) => closest(reachOf(g, asCarrier(o, patient)), workTiles(g, o, patient), () => true));
    if (near.length === 0) return [locked()];
    return [near.every((o) => holdsPost(g, o)) ? 'posts' : 'nobody'];
  }
  // Carrying and feeding wait for the end of the raid while the clock stands still.
  if (g.clock.frozen) return [];
  const bed = patient.bed < 0;
  const food = patient.hunger < cfg.day.hunger.feedBelow;
  if ((!bed && !food) || helperOf(g, patient)) return [];
  const crew = b.otters.filter((o) => !o.down);
  if (crew.length === 0) return ['alone'];
  if (danger(g).has(at(g, patient))) return ['monsters'];
  // Carrying is possible in combat gear while no raid is on, feeding never.
  const dressed = crew.filter((o) => !isCalled(g, o) && o.outfit === 'work');
  if (dressed.length === 0 && (food || b.raid)) return ['gear'];
  const near = (food ? dressed : crew).filter((o) => reachOf(g, o).of(at(g, patient)) < FAR);
  if (near.length === 0) return [locked()];
  if (near.every((o) => o.asleep && o.activity !== 'cure')) return ['asleep'];
  const out: CareLack[] = [];
  if (bed && !mustCome(g, patient) && !near.some((o) => findBed(g, o, true))) out.push('noBed');
  if (food && !near.some((o) => chooseFood(g, o, patient))) out.push('noFood');
  return out.length > 0 ? out : ['nobody'];
}

/** How far one that is down has come, 0 to 1: the one of its troubles that is further from its limit (18.1). */
export function recovery(g: Board, o: Otter): number {
  const { malnutrition, exhaustion } = g.cfg.day;
  const all = [1];
  if (o.malnutrition >= malnutrition.upBelow) all.push((1 - o.malnutrition) / (1 - malnutrition.upBelow));
  if (o.exhaustion >= exhaustion.restedBelow) all.push((1 - o.exhaustion) / (1 - exhaustion.restedBelow));
  if (o.hp < g.cfg.wounds.upFrom) all.push((o.hp - g.cfg.wounds.least) / (g.cfg.wounds.upFrom - g.cfg.wounds.least));
  return Math.max(0, Math.min(...all));
}

/** Lets go of whatever an otter does, for something that comes before it. What it carries is put down. */
function free(g: Battle, o: Otter): void {
  leaveWork(g, o);
  if (isOutside(g, o)) layLoad(g, o);
  putDownLoad(g, o);
  if (o.care) endCare(g, o);
  leaveMeal(g, o);
  o.post = -1;
  if (o.asleep) wake(g, o, true);
  o.bed = -1;
}

/** A bleeding comes before carrying and feeding: is such a help to be broken off, for the patient's or, at feeding, for the helper's own? */
function bleedsOver(care: Care, helper: Otter, patient: Otter): boolean {
  return care.kind !== 'stop' && (patient.bleeding > 0 || (care.kind === 'feed' && helper.bleeding > 0));
}

/** Sends a helper to those who are down and bleed: that comes before trips for fuel (3.4). */
export function assignUrgent(g: Battle): void {
  for (const o of g.b.otters) {
    const patient = o.care && g.b.otters.find((x) => x.id === o.care?.patient);
    if (o.care && patient && bleedsOver(o.care, o, patient)) endCare(g, o);
  }
  for (const patient of g.b.otters) {
    if (!patient.down || patient.bleeding === 0 || helperOf(g, patient)) continue;
    const helper = pickHelper(g, patient, 'urgent');
    if (helper) beginHelp(g, helper, patient);
  }
}

/**
 * Sends a helper to everybody who needs one, in this order (3.1): those who are down and bleed, carrying, feeding, those
 * who stand and bleed. Within a step the patients come in crew order. While the clock stands still only bleeding is seen to.
 */
export function assignCare(g: Battle): void {
  assignUrgent(g);
  if (!g.ctx.state.combat) assignBeds(g);
  for (const patient of g.b.otters) {
    if (patient.down || patient.bleeding === 0 || patient.stopping > 0 || helperOf(g, patient) || holdsPost(g, patient)) continue;
    const helper = pickHelper(g, patient, 'stop');
    if (helper) beginHelp(g, helper, patient);
    else if (maySeeToItself(g, patient)) {
      if (patient.asleep) wake(g, patient, true);
      beginStop(g, patient);
    }
  }
}

/** It drops what it does and goes to stop the bleeding of another. */
function beginHelp(g: Battle, helper: Otter, patient: Otter): void {
  free(g, helper);
  helper.care = { kind: 'stop', patient: patient.id, holding: false, ordered: false, left: 0 };
}

/** May it stop its own bleeding now? It finishes its change of clothes, a piece of food and the way to bed with a patient first; fuel in the last seconds of the dark comes before it. */
function maySeeToItself(g: Battle, o: Otter): boolean {
  if (o.swapping > 0 || o.care?.holding || (o.meal && o.meal.left > 0)) return false;
  return !(g.b.era.grace >= 0 && heldFuel(g) === 0 && fuelTrip(g, o));
}

/** Carrying and feeding. Whoever has something in its paws brings it to its place first. */
function assignBeds(g: Battle): void {
  const { b, cfg } = g;
  const waiting = b.otters.filter((o) => o.down && o.bleeding === 0 && !helperOf(g, o));
  if (waiting.length === 0) return;
  // For these a helper is on its way in a moment.
  const promised = new Set<Otter>();
  const beds = b.objects.some((x) => objectDef(cfg, x).bed);
  for (const patient of waiting) {
    // One that lies outside is brought in even when there is no bed for it [director 2026-12-23]; so is one that the machine would cut off, out of its bed as well.
    const out = mustCome(g, patient);
    if (patient.bed >= 0 ? !out || isOutside(g, patient) : !beds && !out) continue;
    const helper = pickHelper(g, patient, 'carry');
    if (!helper) continue;
    if (busyHands(helper)) {
      if (helper.dig) callIn(g, helper);
      promised.add(patient);
      continue;
    }
    const found = findBed(g, helper, true);
    const goal = found?.tile ?? (out ? comeTo(g, patient) : -1);
    if (goal < 0 || !carryWay(g, helper, patient, goal, false)) continue;
    free(g, helper);
    helper.bed = found?.bed.id ?? -1;
    helper.care = { kind: 'carry', patient: patient.id, holding: false, ordered: false, left: 0 };
  }
  for (const patient of waiting) {
    if (promised.has(patient) || helperOf(g, patient) || isOutside(g, patient) || patient.hunger >= cfg.day.hunger.feedBelow) continue;
    const helper = pickHelper(g, patient, 'feed');
    if (!helper || busyHands(helper)) continue;
    const food = chooseFood(g, helper, patient);
    if (!food || !feedWay(g, helper, patient, food.spot)) continue;
    free(g, helper);
    helper.care = { kind: 'feed', patient: patient.id, holding: false, ordered: false, left: 0 };
    helper.meal = { eater: patient.id, item: food.item, from: food.from, left: 0, fresh: 1 };
    helper.post = food.spot;
  }
}

/** Where one that has to come in goes when it has no bed. */
function comeTo(g: Battle, o: Otter): TileIndex {
  const back = wayBack(g, o);
  return back >= 0 ? back : homeSpot(g, o);
}

/** One that digs stops and brings in what it has. */
export function callIn(g: Battle, o: Otter): void {
  leaveWork(g, o);
  o.lookAt = g.tick;
}

/** Is the way to the food and on to the patient free of monsters (4.7)? */
function feedWay(g: Battle, helper: Otter, patient: Otter, food: TileIndex): boolean {
  if (g.b.monsters.length === 0) return true;
  const avoid = danger(g);
  const there = at(g, patient);
  if (avoid.has(there) || avoid.has(food) || route(g, helper, [food], 'auto', avoid) === null) return false;
  const beside = FOUR.map(([dx, dy]) => there + dy * g.d.width + dx).filter((t) => !avoid.has(t));
  return route(g, { ...helper, x: food % g.d.width, y: Math.floor(food / g.d.width) }, [there, ...beside], 'auto', avoid) !== null;
}

/** The otter as it would be on its way to a patient: then it may go where others may not. */
function asCarrier(o: Otter, patient: Otter): Otter {
  return { ...o, care: { kind: 'carry', patient: patient.id, holding: false, ordered: false, left: 0 } };
}

function busyHands(o: Otter): boolean {
  return o.carry !== null || (o.meal !== null && o.meal.left > 0);
}

/** Is the way to the patient and on to the bed free of monsters and locked doors? */
function carryWay(g: Battle, helper: Otter, patient: Otter, bed: TileIndex, ordered: boolean): boolean {
  const mode = ordered ? 'ordered' : 'auto';
  const avoid = ordered ? undefined : danger(g);
  if (avoid?.has(at(g, patient)) || avoid?.has(bed)) return false;
  const carrier = asCarrier(helper, patient);
  return route(g, carrier, [at(g, patient)], mode, avoid) !== null && route(g, { ...carrier, x: patient.x, y: patient.y }, [bed], mode, avoid) !== null;
}

/** The player sends an otter to help another: to stop its bleeding, or else to carry it to a bed. Returns why not, or null. */
export function orderHelp(g: Battle, id: number, patientId: number): string | null {
  const o = g.b.otters.find((x) => x.id === id);
  const patient = g.b.otters.find((x) => x.id === patientId);
  if (!o || !patient || o === patient) return 'noOtter';
  if (o.down) return 'otterDown';
  if (patient.bleeding > 0) {
    if (!stopWay(g, o, patient, true)) return 'unreachable';
    const before = helperOf(g, patient);
    // Told while it is at it, it goes on where it is.
    const left = before === o && o.care?.kind === 'stop' ? o.care.left : 0;
    if (before) endCare(g, before);
    free(g, o);
    o.order = -1;
    o.care = { kind: 'stop', patient: patient.id, holding: false, ordered: true, left };
    return null;
  }
  if (!patient.down) return 'notDown';
  if (patient.bed >= 0) return 'inBed';
  // An order goes through locked doors, there and back [director].
  const found = findBed(g, o, true, 'ordered');
  // Without a free bed one that lies outside is laid down behind the hull, as when nobody gives an order.
  const goal = found?.tile ?? (isAway(g, patient) ? comeTo(g, patient) : -1);
  if (goal < 0) return 'noBed';
  if (!carryWay(g, o, patient, goal, true)) return 'unreachable';
  const before = helperOf(g, patient);
  if (before) endCare(g, before);
  free(g, o);
  o.order = -1;
  o.bed = found?.bed.id ?? -1;
  o.care = { kind: 'carry', patient: patient.id, holding: false, ordered: true, left: 0 };
  return null;
}

// ------------------------------------------------------------------------------------------------
// Helping
// ------------------------------------------------------------------------------------------------

/** The care ends or is broken off: the patient lies where it is, and food in the paws is put down. */
export function endCare(g: Battle, o: Otter): void {
  leaveMeal(g, o);
  o.care = null;
  o.bed = -1;
  o.post = -1;
  o.lookAt = g.tick;
}

/** The patient is where its helper is. Called after every step. */
export function carryAlong(g: Battle, o: Otter): void {
  if (!o.care?.holding) return;
  const patient = g.b.otters.find((x) => x.id === o.care?.patient);
  if (!patient) return;
  patient.x = o.x;
  patient.y = o.y;
  halt(patient);
}

/** One look of a helper that stands on a tile: it walks on, stops a bleeding, picks up, lays down or feeds. */
export function runCare(g: Battle, o: Otter): void {
  const { care } = o;
  const patient = g.b.otters.find((x) => x.id === care?.patient);
  if (!care || !patient || (care.kind === 'stop' ? patient.bleeding === 0 : !patient.down) || bleedsOver(care, o, patient)) return endCare(g, o);
  const mode: PathMode = care.ordered ? 'ordered' : 'auto';
  const avoid = care.ordered || g.b.monsters.length === 0 ? undefined : danger(g);
  /** True when it is there; otherwise it takes a step, or gives up when there is no way. */
  const goTo = (goals: readonly TileIndex[]): boolean => {
    // To a bleeding it may go wherever it may go to carry somebody.
    const walker = care.kind === 'stop' ? asCarrier(o, patient) : o;
    const way = route(g, walker, goals, mode, avoid);
    if (way === null) {
      endCare(g, o);
      return false;
    }
    if (way.length === 0) return true;
    stepAlong(g, walker, way[way.length - 1] as TileIndex, mode, avoid);
    const { toX, toY, cost, progress } = walker;
    Object.assign(o, { toX, toY, cost, progress });
    if (o.cost === 0) endCare(g, o);
    return false;
  };
  if (care.kind === 'stop') {
    if (avoid?.has(at(g, patient))) return endCare(g, o);
    // The patient may walk on: then it follows, and goes on where it was.
    if (!goTo(workTiles(g, o, patient, avoid))) return;
    halt(o);
    // Its own wound first.
    if (o.stopping > 0) return;
    if (care.left === 0) care.left = stopTicks(g, o);
    care.left--;
    if (care.left > 0) return;
    stopBleeding(g, patient, o);
    return endCare(g, o);
  }
  if (care.kind === 'carry') {
    if (!care.holding) {
      if (!goTo([at(g, patient)])) return;
      care.holding = true;
      patient.bed = -1;
    }
    const bound = g.d.objects.get(o.bed);
    let tile = bound && leftBehind(g, bound.tile) ? -1 : bedTile(g, o, o.bed, mode);
    if (tile < 0) {
      // The bed is gone or cut off: another one, or the patient is laid down here.
      o.bed = -1;
      const other = findBed(g, o, true, mode);
      o.bed = other?.bed.id ?? -1;
      // Outside it is no place to be laid down.
      tile = other?.tile ?? (isOutside(g, o) || g.d.outer[at(g, o)] === 1 ? homeSpot(g, o) : wayBack(g, o));
      if (tile < 0) return endCare(g, o);
    }
    if (!goTo([tile])) return;
    const bed = o.bed;
    endCare(g, o);
    if (bed >= 0) learn(g, o, g.cfg.skills.columns.care, g.cfg.skills.care.carry);
    patient.bed = bed;
    return;
  }
  const { meal } = o;
  if (!meal) return endCare(g, o);
  if (meal.from >= 0) {
    if (!goTo([o.post])) return;
    if ((g.b.stock[String(meal.from)]?.[meal.item] ?? 0) < 1) return endCare(g, o);
    meal.fresh = g.b.fresh[String(meal.from)]?.[meal.item] ?? 1;
    takeFrom(g, meal.from, meal.item, 1);
    meal.from = -1;
    o.post = -1;
  }
  if (avoid?.has(at(g, patient))) return endCare(g, o);
  if (!goTo(workTiles(g, o, patient))) return;
  if (avoid?.has(at(g, o))) return endCare(g, o);
  halt(o);
  if (meal.left === 0) meal.left = ticks(g.config, g.cfg.day.hunger.biteSeconds);
  meal.left--;
  if (meal.left > 0) return;
  patient.lastMeal = g.ctx.world.clock.colonyTick + g.b.startTick;
  swallow(g, patient, meal.item);
  learn(g, o, g.cfg.skills.columns.care, g.cfg.skills.care.feed);
  o.meal = null;
  endCare(g, o);
  // While it is hungry this goes on; a bed that has become free comes first.
  assignCare(g);
}
