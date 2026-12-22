/**
 * Beds, and help for those who are down: who goes, carrying them to bed and feeding them
 * (docs/design/body-rooms-care.md, 3 to 8). Nobody is woken for it but otters on rest cure.
 */
import type { PathMode, TileIndex } from '../map/types';
import { at, halt, ticks, type Battle, type Board } from './battle';
import { FOUR, footprint, objectDef, roomAt } from './derive';
import { chooseFood, swallow } from './food';
import { leaveMeal, objectBusy, takeFrom } from './goods';
import { leaveWork } from './jobs';
import { wake } from './needs';
import { putDownLoad } from './otters';
import type { Care, DeckObject, Otter } from './types';
import { FAR, claimed, closest, reachOf, route, stepAlong, offLimits } from './ways';

// ------------------------------------------------------------------------------------------------
// Beds
// ------------------------------------------------------------------------------------------------

export interface FreeBed {
  bed: DeckObject;
  tile: TileIndex;
}

/**
 * The bed for an otter, reached by `walker`. The healthy like a bedroom; a patient lies elsewhere if it can, since it
 * gains nothing there and would keep others from it.
 */
export function findBed(g: Board, walker: Otter, patient: boolean): FreeBed | null {
  const reach = reachOf(g, walker);
  let best: { bed: DeckObject; tile: TileIndex; rank: number; cost: number } | null = null;
  for (const bed of g.b.objects) {
    const def = objectDef(g.cfg, bed);
    if (!def.bed || offLimits(g, bed.tile) || objectBusy(g, bed) || g.b.otters.some((o) => o.bed === bed.id)) continue;
    const spot = closest(reach, footprint(def, bed.tile, bed.turned, g.d.width), () => true);
    if (!spot) continue;
    const own = (g.cfg.day.rooms[roomAt(g.d, bed.tile)?.use ?? '']?.sleepMemory ?? '') !== '';
    const rank = own === patient ? 1 : 0;
    if (!best || rank < best.rank || (rank === best.rank && spot.cost < best.cost)) best = { bed, tile: spot.tile, rank, cost: spot.cost };
  }
  return best && { bed: best.bed, tile: best.tile };
}

/** The tile of its bed an otter is heading for, or -1 when the bed is gone. */
export function bedTile(g: Board, walker: Otter, bedId: number): TileIndex {
  const bed = g.d.objects.get(bedId);
  if (!bed) return -1;
  return closest(reachOf(g, walker), footprint(objectDef(g.cfg, bed), bed.tile, bed.turned, g.d.width), () => true)?.tile ?? -1;
}

/** Ticks until one that was beaten down is on its feet: quicker in a bed. */
export function mendTicks(g: Board, o: Otter): number {
  const { care } = g.cfg.day;
  return ticks(g.config, o.bed >= 0 ? care.bedSeconds : care.floorSeconds);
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

/** The first group that has anybody in it gives the helper; one that starves or drops from tiredness goes only if nobody else can. */
function pickHelper(g: Battle, patient: Otter, kind: Care['kind']): Otter | null {
  const { b } = g;
  const reached = new Map<Otter, number>();
  const can = (o: Otter): boolean => {
    if (o === patient || o.down || o.care || o.order >= 0 || o.swapping > 0 || (o.haul && fuelTrip(g, o))) return false;
    if (kind === 'feed' && (o.outfit === 'gear' || isCalled(g, o))) return false;
    if (b.raid && isCalled(g, o)) return false;
    const cost = reachOf(g, o).of(at(g, patient));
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
  ];
  const free = b.otters.filter(can);
  for (const spent of [false, true]) {
    for (const group of groups) {
      const mine = free.filter((o) => group(o) && (o.hunger === 0 || o.rest === 0) === spent);
      if (mine.length > 0) return mine.reduce((p, q) => ((reached.get(q) as number) < (reached.get(p) as number) ? q : p));
    }
  }
  return null;
}

/** Is it bringing fuel to the generator? Such a trip is finished whatever else calls. */
export function fuelTrip(g: Board, o: Otter): boolean {
  const to = o.haul?.to.at === 'object' ? g.d.objects.get(o.haul.to.id) : undefined;
  return to !== undefined && objectDef(g.cfg, to).fuelStore;
}

/** Lets go of whatever an otter does, for something that comes before it. What it carries is put down. */
function free(g: Battle, o: Otter): void {
  leaveWork(g, o);
  putDownLoad(g, o);
  if (o.care) endCare(g, o);
  leaveMeal(g, o);
  o.post = -1;
  if (o.asleep) wake(g, o, true);
  o.bed = -1;
}

/** Sends a helper to everybody who is down and needs one. Whoever has something in its paws brings it to its place first. */
export function assignCare(g: Battle): void {
  const { b, cfg } = g;
  if (g.ctx.state.combat) return;
  for (const patient of b.otters) {
    if (!patient.down || helperOf(g, patient)) continue;
    if (patient.bed < 0 && b.objects.some((x) => objectDef(cfg, x).bed)) {
      const helper = pickHelper(g, patient, 'carry');
      if (helper && !busyHands(helper)) {
        const found = findBed(g, helper, true);
        if (found && carryWay(g, helper, patient, found.tile, false)) {
          free(g, helper);
          helper.bed = found.bed.id;
          helper.care = { kind: 'carry', patient: patient.id, holding: false, ordered: false };
          continue;
        }
      } else if (helper) continue;
    }
    if (patient.hunger >= cfg.day.hunger.feedBelow) continue;
    const helper = pickHelper(g, patient, 'feed');
    if (!helper || busyHands(helper)) continue;
    const food = chooseFood(g, helper, patient);
    if (!food) continue;
    free(g, helper);
    helper.care = { kind: 'feed', patient: patient.id, holding: false, ordered: false };
    helper.meal = { eater: patient.id, item: food.item, from: food.from, left: 0, fresh: 1 };
    helper.post = food.spot;
  }
}

function busyHands(o: Otter): boolean {
  return o.carry !== null || (o.meal !== null && o.meal.left > 0);
}

/** Is the way to the patient and on to the bed free of monsters and locked doors? */
function carryWay(g: Battle, helper: Otter, patient: Otter, bed: TileIndex, ordered: boolean): boolean {
  const mode = ordered ? 'ordered' : 'auto';
  const avoid = ordered ? undefined : danger(g);
  if (avoid?.has(at(g, patient)) || avoid?.has(bed)) return false;
  return route(g, helper, [at(g, patient)], mode, avoid) !== null && route(g, { ...helper, x: patient.x, y: patient.y }, [bed], mode, avoid) !== null;
}

/** The player sends an otter to carry one that is down to a bed. Returns why not, or null. */
export function orderHelp(g: Battle, id: number, patientId: number): string | null {
  const o = g.b.otters.find((x) => x.id === id);
  const patient = g.b.otters.find((x) => x.id === patientId);
  if (!o || !patient) return 'noOtter';
  if (o.down) return 'otterDown';
  if (!patient.down) return 'notDown';
  if (patient.bed >= 0) return 'inBed';
  const found = findBed(g, o, true);
  if (!found) return 'noBed';
  if (!carryWay(g, o, patient, found.tile, true)) return 'unreachable';
  const before = helperOf(g, patient);
  if (before) endCare(g, before);
  free(g, o);
  o.order = -1;
  o.bed = found.bed.id;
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
    let tile = bedTile(g, o, o.bed);
    if (tile < 0) {
      // The bed is gone or cut off: another one, or the patient is laid down here.
      o.bed = -1;
      const other = findBed(g, o, true);
      if (!other) return endCare(g, o);
      o.bed = other.bed.id;
      tile = other.tile;
    }
    if (!goTo([tile])) return;
    const bed = o.bed;
    endCare(g, o);
    patient.bed = bed;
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
  const others = claimed(g, o);
  const beside = FOUR.map(([dx, dy]) => at(g, patient) + dy * g.d.width + dx).filter((t) => !others.has(t));
  if (!goTo([at(g, patient), ...beside])) return;
  halt(o);
  if (meal.left === 0) meal.left = ticks(g.config, g.cfg.day.hunger.biteSeconds);
  meal.left--;
  if (meal.left > 0) return;
  patient.lastMeal = g.ctx.world.clock.colonyTick + g.b.startTick;
  swallow(g, patient, meal.item);
  o.meal = null;
  endCare(g, o);
  // While it is hungry this goes on; a bed that has become free comes first.
  assignCare(g);
}
