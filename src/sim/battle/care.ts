/**
 * Beds, and help for those who are down: who goes, carrying them to bed and feeding them
 * (docs/design/body-rooms-care.md, 3 to 8). Nobody is woken for it but otters on rest cure, unless the patient would stay
 * outside.
 */
import type { RoomDef } from '../../config';
import type { PathMode, TileIndex } from '../map/types';
import { at, halt, ticks, type Battle, type Board } from './battle';
import { FOUR, footprint, objectDef, roomAt } from './derive';
import { chooseFood, swallow } from './food';
import { leaveMeal, objectBusy, takeFrom } from './goods';
import { leaveWork } from './jobs';
import { wake } from './needs';
import { putDownLoad } from './otters';
import { learn } from './skills';
import { homeSpot, isAway, isOutside, layLoad, wayBack } from './outside';
import type { Care, DeckObject, Otter } from './types';
import { FAR, claimed, closest, isCutOff, reachOf, route, stepAlong, offLimits } from './ways';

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
    if (!def.bed || (!patient && def.patientPace > 0) || offLimits(g, bed.tile) || leftBehind(g, bed.tile) || objectBusy(g, bed) || g.b.otters.some((o) => o.bed === bed.id)) continue;
    const spot = closest(reach, footprint(def, bed.tile, bed.turned, g.d.width), () => true);
    if (!spot) continue;
    const room = g.cfg.day.rooms[roomAt(g.d, bed.tile)?.use ?? ''];
    const own = (room?.sleepMemory ?? '') !== '';
    const rank = !patient ? (own ? 0 : 1) : def.patientPace > 0 ? (room?.patients ? 0 : 1) : own ? 3 : 2;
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

/** Does it lie in a hospital bed, or walk to one for itself? */
export function inHospital(g: Board, o: Otter): boolean {
  const bed = o.care ? undefined : g.d.objects.get(o.bed);
  return bed !== undefined && objectDef(g.cfg, bed).patientPace > 0;
}

/** What the sick room does for the patient that lies in it, or null. */
export function sickRoom(g: Board, o: Otter): NonNullable<RoomDef['patients']> | null {
  const bed = g.d.objects.get(o.bed);
  if (!bed || !inHospital(g, o) || !isPatient(o) || !(o.down || o.asleep)) return null;
  return g.cfg.day.rooms[roomAt(g.d, bed.tile)?.use ?? '']?.patients ?? null;
}

/** How much faster than in an ordinary bed a patient recovers where it lies. */
export function carePace(g: Board, o: Otter): number {
  const bed = g.d.objects.get(o.bed);
  if (!bed || !inHospital(g, o) || !isPatient(o) || !(o.down || o.asleep)) return 1;
  return (sickRoom(g, o)?.pace ?? objectDef(g.cfg, bed).patientPace) * (1 + g.cfg.skills.care.perLevel * o.nursed);
}

/** Its level in what care trains. */
export function careLevel(g: Board, o: Otter): number {
  const { care } = g.cfg.skills.columns;
  return care ? o.skills[care].level : 0;
}

/** Ticks until one that was beaten down is on its feet: quicker in a bed. */
export function mendTicks(g: Board, o: Otter): number {
  const { care } = g.cfg.day;
  return ticks(g.config, o.bed >= 0 ? care.bedSeconds / carePace(g, o) : care.floorSeconds);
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

export function helperOf(g: Board, patient: Otter): Otter | undefined {
  return g.b.otters.find((o) => o.care?.patient === patient.id);
}

/** The first group that has anybody in it gives the helper; one that starves, drops from tiredness or has an order goes only if nobody else can. */
function pickHelper(g: Battle, patient: Otter, kind: Care['kind']): Otter | null {
  const { b } = g;
  const reached = new Map<Otter, number>();
  const can = (o: Otter): boolean => {
    if (o === patient || o.down || o.care || o.order >= 0 || o.swapping > 0 || (o.haul && fuelTrip(g, o))) return false;
    if (kind === 'feed' && (o.outfit === 'gear' || isCalled(g, o))) return false;
    if (b.raid && (isCalled(g, o) || isOutside(g, patient))) return false;
    const cost = reachOf(g, kind === 'carry' ? asCarrier(o, patient) : o).of(at(g, patient));
    reached.set(o, cost);
    return cost < FAR;
  };
  const cure = (o: Otter): boolean => o.activity === 'cure';
  const groups: ((o: Otter) => boolean)[] = [
    (o) => !o.asleep && !cure(o) && o.marks.care === 'first',
    (o) => !o.asleep && !cure(o) && o.marks.care === 'normal',
    (o) => !o.asleep && !cure(o) && o.marks.care === 'helping',
    (o) => cure(o) && o.marks.care !== 'never',
    (o) => !o.asleep && !cure(o) && o.marks.care === 'never',
    // One that lies outside or would be left behind is fetched, whoever has to get up for it.
    () => mustCome(g, patient),
  ];
  const free = b.otters.filter(can);
  for (const spent of [false, true]) {
    for (const group of groups) {
      const mine = free.filter((o) => group(o) && (o.hunger === 0 || o.rest === 0 || o.errand !== null) === spent);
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
export type CareLack = 'alone' | 'monsters' | 'gear' | 'locked' | 'noWay' | 'asleep' | 'noBed' | 'noFood' | 'nobody';

export function careLacks(g: Board, patient: Otter): CareLack[] {
  const { b, cfg } = g;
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
  if (near.length === 0) return [Object.values(g.map.base).some((x) => x.door?.locked && !x.wrecked) ? 'locked' : 'noWay'];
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
  if (o.hp <= 0) all.push(o.mending > 0 ? 1 - o.mending / mendTicks(g, o) : 0);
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

/**
 * Sends a helper to everybody who is down and needs one: carrying comes before feeding (3.1), and within a step the
 * patients come in crew order. Whoever has something in its paws brings it to its place first.
 */
export function assignCare(g: Battle): void {
  const { b, cfg } = g;
  if (g.ctx.state.combat) return;
  const waiting = b.otters.filter((o) => o.down && !helperOf(g, o));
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
    helper.care = { kind: 'carry', patient: patient.id, holding: false, ordered: false };
  }
  for (const patient of waiting) {
    if (promised.has(patient) || helperOf(g, patient) || isOutside(g, patient) || patient.hunger >= cfg.day.hunger.feedBelow) continue;
    const helper = pickHelper(g, patient, 'feed');
    if (!helper || busyHands(helper)) continue;
    const food = chooseFood(g, helper, patient);
    if (!food || !feedWay(g, helper, patient, food.spot)) continue;
    free(g, helper);
    helper.care = { kind: 'feed', patient: patient.id, holding: false, ordered: false };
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
  return { ...o, care: { kind: 'carry', patient: patient.id, holding: false, ordered: false } };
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

/** The player sends an otter to carry one that is down to a bed. Returns why not, or null. */
export function orderHelp(g: Battle, id: number, patientId: number): string | null {
  const o = g.b.otters.find((x) => x.id === id);
  const patient = g.b.otters.find((x) => x.id === patientId);
  if (!o || !patient) return 'noOtter';
  if (o.down) return 'otterDown';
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
  o.care = { kind: 'carry', patient: patient.id, holding: false, ordered: true };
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

/** One look of a helper that stands on a tile: it walks on, picks up, lays down or feeds. */
export function runCare(g: Battle, o: Otter): void {
  const { care } = o;
  const patient = g.b.otters.find((x) => x.id === care?.patient);
  if (!care || !patient?.down) return endCare(g, o);
  const mode: PathMode = care.ordered ? 'ordered' : 'auto';
  const avoid = care.ordered || g.b.monsters.length === 0 ? undefined : danger(g);
  /** True when it is there; otherwise it takes a step, or gives up when there is no way. */
  const goTo = (goals: readonly TileIndex[]): boolean => {
    const way = route(g, o, goals, mode, avoid);
    if (way === null) {
      endCare(g, o);
      return false;
    }
    if (way.length === 0) return true;
    stepAlong(g, o, way[way.length - 1] as TileIndex, mode, avoid);
    if (o.cost === 0) endCare(g, o);
    return false;
  };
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
    patient.nursed = careLevel(g, o);
    if (patient.mending > 0) patient.mending = Math.min(patient.mending, mendTicks(g, patient));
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
  const others = claimed(g, o);
  const beside = FOUR.map(([dx, dy]) => at(g, patient) + dy * g.d.width + dx).filter((t) => !others.has(t));
  if (!goTo([at(g, patient), ...beside])) return;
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
