/**
 * Otters: their day, changing clothes at the rack with the lever, manning firing steps, falling back, carrying and
 * working. An otter does one thing at a time: walk to its goal, or, once there, change, shoot, work, pick up, put
 * down or sleep.
 *
 * Goals, first match wins: the rack while its clothes do not match the lever; the tile the player sent it to; in
 * combat gear a free firing step on the raid's side (or, on "fall back", a tile away from the walls); in work clothes
 * bed at night, else the most pressing work (work.ts). Gear comes only from the rack, but it can be taken off anywhere
 * when the rack is out of reach; an otter that cannot get gear stays unarmed and keeps away from the walls.
 */
import type { PathMode, TileIndex } from '../map/types';
import { findPathToAny } from '../pathfinding/pathfinding';
import type { PathGrid } from '../pathfinding/types';
import { advance, at, halt, paceOf, record, standingOtters, stride, ticks, type Battle, type Board } from './battle';
import { openHoles } from './breach';
import { isOuterTile, objectDef } from './derive';
import { stepOffsets } from './field';
import { fuelUrgent, readiness } from './devices';
import { calendarTick, hourTicks, skyAt } from './calendar';
import { addAll, available, change, goodsAt, haulStands, putDown, room, takeFrom } from './goods';
import { fireOtterGun } from './guns';
import { leaveWork, workOn, workable } from './jobs';
import { jobTiles, otterFloor, swapSpots } from './placement';
import { freeBeds, lieDown } from './raid';
import type { Goods, Haul, Otter } from './types';
import { claimed, closingTiles, dutyNow, findFuelTrip, findWork, spotFor } from './work';
import { openDoor } from './wreck';

// ------------------------------------------------------------------------------------------------
// Walking on the deck
// ------------------------------------------------------------------------------------------------

/** The deck as a small grid of its own, for routes; standing monsters are in the way. */
function deckGrid(g: Board, mode: PathMode): PathGrid {
  const { x, y, size } = g.b.deck;
  const passable = new Uint8Array(size * size);
  for (let i = 0; i < passable.length; i++) {
    const t = (y + Math.floor(i / size)) * g.d.width + x + (i % size);
    passable[i] = otterFloor(g, t, mode) && (g.d.standing[t] as number) < 0 ? 1 : 0;
  }
  return { width: size, height: size, passable, moveCost: new Uint8Array(size * size).fill(1), minMoveCost: 1 };
}

function toLocal(g: Board, tile: TileIndex): number {
  const { x, y, size } = g.b.deck;
  return (Math.floor(tile / g.d.width) - y) * size + (tile % g.d.width) - x;
}

function toMap(g: Board, local: number): TileIndex {
  const { x, y, size } = g.b.deck;
  return (y + Math.floor(local / size)) * g.d.width + x + (local % size);
}

/** Way to the nearest of the goals, or null. Empty = already there. */
export function route(g: Board, o: Otter, goals: readonly TileIndex[], mode: PathMode): TileIndex[] | null {
  if (goals.includes(at(g, o))) return [];
  const path = findPathToAny(deckGrid(g, mode), toLocal(g, at(g, o)), goals.map((t) => toLocal(g, t)));
  return path.length === 0 ? null : path.map((t) => toMap(g, t));
}

/** The nearest of the goals it can reach (one it stands on counts), or -1. */
function nearest(g: Board, o: Otter, goals: readonly TileIndex[]): TileIndex {
  const path = goals.length === 0 ? null : route(g, o, goals, 'auto');
  if (path === null) return -1;
  return path.length === 0 ? at(g, o) : (path[path.length - 1] as TileIndex);
}

function stepAlong(g: Battle, o: Otter, goal: TileIndex, mode: PathMode): void {
  const next = route(g, o, [goal], mode)?.[0];
  const step = next === undefined ? undefined : stepOffsets(g.d.width).find((s) => at(g, o) + s.offset === next);
  if (next === undefined || !step) return halt(o);
  openDoor(g, next);
  stride(o, step.dx, step.dy, step.cost);
}

// ------------------------------------------------------------------------------------------------
// Choosing a goal
// ------------------------------------------------------------------------------------------------

function rackSpots(g: Board): TileIndex[] {
  return g.b.objects.filter((x) => objectDef(g.cfg, x).gearRack).flatMap((x) => swapSpots(g, x));
}

function pickSwapSpot(g: Battle, o: Otter): TileIndex {
  const others = claimed(g, o);
  return nearest(g, o, rackSpots(g).filter((t) => otterFloor(g, t, 'auto') && !others.has(t)));
}

/** How far a tile lies toward the raid, as seen from the middle of the deck. */
function towardRaid(g: Board, tile: TileIndex): number {
  const { deck, raid } = g.b;
  if (!raid) return 0;
  const dx = 2 * ((tile % g.d.width) - deck.x) - (deck.size - 1);
  const dy = 2 * (Math.floor(tile / g.d.width) - deck.y) - (deck.size - 1);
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
  const { b, d } = g;
  const others = claimed(g, o);
  const holes = openHoles(g);
  const xy = (t: TileIndex): [number, number] => [t % d.width, Math.floor(t / d.width)];
  const safety = (t: TileIndex): number => {
    if (holes.length === 0) return -towardRaid(g, t);
    const [x, y] = xy(t);
    return Math.min(...holes.map((h) => (xy(h)[0] - x) ** 2 + (xy(h)[1] - y) ** 2));
  };
  const spots: TileIndex[] = [];
  for (let y = 2; y < b.deck.size - 2; y++) {
    for (let x = 2; x < b.deck.size - 2; x++) {
      const t = (b.deck.y + y) * d.width + b.deck.x + x;
      if (otterFloor(g, t, 'auto') && !g.map.base[String(t)] && !others.has(t)) spots.push(t);
    }
  }
  spots.sort((p, q) => safety(q) - safety(p) || p - q);
  return spots.find((t) => route(g, o, [t], 'auto') !== null) ?? -1;
}

/** An idle otter in the way of a job makes room, and one that has rested gets out of bed. */
function stepAside(g: Battle, o: Otter): TileIndex {
  const busy = new Set(g.b.jobs.flatMap((j) => jobTiles(g, j)));
  if (!busy.has(at(g, o)) && otterFloor(g, at(g, o), 'ordered')) return -1;
  const others = claimed(g, o);
  const free: TileIndex[] = [];
  for (let t = 0; t < g.d.deck.length; t++) {
    if (g.d.deck[t] === 1 && !isOuterTile(g.b, g.d.width, t) && otterFloor(g, t, 'auto') && !busy.has(t) && !others.has(t)) free.push(t);
  }
  return nearest(g, o, free);
}

/** Where the otter wants to stand now, or -1 to stay. Sets its post and job. */
function chooseGoal(g: Battle, o: Otter): TileIndex {
  const { b, cfg } = g;
  const swap = o.outfit !== outfitFor(o, b.leverDown);
  // Handing back the gear waits for a walk the player ordered and for fuel the machine needs now.
  if (swap && o.outfit === 'gear') {
    if (o.haul && !haulStands(g, o.haul)) leaveWork(g, o);
    if (o.haul) return o.post;
    if (o.order === at(g, o) && !b.raid) o.order = -1;
    if (o.order >= 0 && o.order !== at(g, o) && route(g, o, [o.order], 'ordered') !== null) return o.order;
    if ((g.tick + o.id) % cfg.otter.thinkTicks === 0 && findFuelTrip(g, o)) return o.post;
  }
  if (swap) {
    if (o.post < 0) o.post = pickSwapSpot(g, o);
    if (o.post >= 0) return o.post;
    if (o.outfit === 'gear') return at(g, o);
  }
  // Something was built where it was sent, or on the only way there. In a raid monsters may still clear the way.
  if (o.order >= 0 && (!otterFloor(g, o.order, 'ordered') || (!b.raid && route(g, o, [o.order], 'ordered') === null))) o.order = -1;
  if (o.order >= 0) {
    // Between raids an order is just a walk; during one the otter holds the tile.
    if (b.raid || at(g, o) !== o.order) return o.order;
    o.order = -1;
  }
  if (swap) return b.raid ? pickShelter(g, o) : -1;
  if (o.outfit === 'gear') {
    if (o.post >= 0 && b.otters.some((x) => x !== o && x.order === o.post)) o.post = -1;
    if (o.post < 0 && b.raid) o.post = b.stance === 'post' ? pickStep(g, o) : -1;
    if (o.post < 0 && b.raid) o.post = pickShelter(g, o);
    return o.post;
  }
  const duty = dutyNow(g);
  // What no longer makes sense is dropped: a plan where it stands, a trip that lost its goal, a drill after hours.
  if (o.job >= 0 && closingTiles(g).has(o.post)) leaveWork(g, o);
  if (o.haul && !haulStands(g, o.haul)) leaveWork(g, o);
  // Digging has no end of its own: after a while the otter looks for whatever is most pressing by then.
  if (o.device >= 0 && at(g, o) === o.post && --o.stint <= 0) leaveWork(g, o);
  const device = o.device >= 0 ? g.d.objects.get(o.device) : undefined;
  if (o.device >= 0 && (duty !== 'work' || !device || readiness(g, device) !== 'working' || closingTiles(g).has(o.post))) leaveWork(g, o);

  const idle = o.job < 0 && !o.haul && o.device < 0;
  // Whoever stands at a drill looks up less often than those who have nothing to do.
  const look = (g.tick + o.id) % (cfg.otter.thinkTicks * (idle ? 1 : 6)) === 0;
  if ((idle || o.device >= 0) && look && findWork(g, o, duty)) return o.post;
  if (!idle) return o.post;
  if (duty === 'sleep') {
    if (o.post < 0 || o.post === at(g, o)) {
      const others = claimed(g, o);
      const sides = freeBeds(g, o).flatMap((bed) => bed.sides).filter((t) => !others.has(t));
      o.post = nearest(g, o, sides);
    }
    return o.post;
  }
  if (o.post === at(g, o)) o.post = -1;
  if (o.post < 0) o.post = stepAside(g, o);
  return o.post;
}

/** Combat gear while the lever is down, or when the player says so for one otter. */
export function outfitFor(o: Otter, leverDown: boolean): Otter['outfit'] {
  return leverDown || o.armed ? 'gear' : 'work';
}

/** An otter puts what it carries down around it. */
export function putDownLoad(g: Battle, o: Otter): void {
  if (!o.carry) return;
  const { item, amount } = o.carry;
  o.carry = null;
  putDown(g, at(g, o), { [item]: amount });
}

/** An alarm, the lever, or a word to the crew: this otter drops everything and thinks again. */
export function interrupt(g: Battle, o: Otter): void {
  leaveWork(g, o);
  o.post = -1;
  o.swapping = 0;
  o.asleep = false;
  if (outfitFor(o, g.b.leverDown) === 'gear') putDownLoad(g, o);
}

export function rethink(g: Battle): void {
  for (const o of g.b.otters) if (!o.down) interrupt(g, o);
}

// ------------------------------------------------------------------------------------------------
// One tick
// ------------------------------------------------------------------------------------------------

function runOtter(g: Battle, o: Otter): void {
  const { b, cfg } = g;
  if (o.reload > 0) o.reload--;
  if (o.resting > 0) {
    o.resting--;
    return;
  }
  if (o.asleep) {
    if (dutyNow(g) === 'sleep' && !o.haul && o.outfit === outfitFor(o, b.leverDown)) return;
    o.asleep = false;
  }
  const before = at(g, o);
  const free = advance(o, paceOf(g.config, cfg.otter.speed));
  if (at(g, o) !== before) g.d.inStale = true;
  if (!free) return;

  const goal = chooseGoal(g, o);
  if (goal >= 0 && goal !== at(g, o)) {
    stepAlong(g, o, goal, goal === o.order ? 'ordered' : 'auto');
    if (o.cost > 0) return;
    // The way is blocked: somebody else may have more luck with the job, and this one looks for another place.
    leaveWork(g, o);
    o.post = -1;
  }
  halt(o);

  if (o.outfit !== outfitFor(o, b.leverDown)) {
    if (o.outfit === 'gear' && o.haul) return doHaul(g, o, o.haul);
    if (goal !== at(g, o) || (o.outfit === 'work' && !rackSpots(g).includes(goal))) return;
    if (o.swapping === 0) o.swapping = ticks(g.config, cfg.otter.swapSeconds);
    o.swapping--;
    if (o.swapping > 0) return;
    o.outfit = outfitFor(o, b.leverDown);
    o.post = -1;
    g.ctx.emit({ type: 'otter.geared', otter: o.id, outfit: o.outfit });
    return;
  }
  if (o.outfit === 'gear') {
    if (o.reload === 0) fireOtterGun(g, o);
    return;
  }
  if (o.haul) return doHaul(g, o, o.haul);
  if (o.device >= 0) return;
  if (o.job >= 0) {
    const job = b.jobs.find((j) => j.id === o.job);
    if (job && workable(g, job)) workOn(g, job);
    else leaveWork(g, o);
    return;
  }
  if (dutyNow(g) === 'sleep') goToSleep(g, o, goal);
}

/** Lies down in the bed it has walked to, or where it stands when there is none. */
function goToSleep(g: Battle, o: Otter, goal: TileIndex): void {
  const bed = goal < 0 ? undefined : freeBeds(g, o).find((x) => x.sides.includes(at(g, o)));
  if (goal >= 0 && !bed) {
    o.post = -1;
    return;
  }
  putDownLoad(g, o);
  if (bed) lieDown(g, o, bed.tile);
  o.post = -1;
  o.asleep = true;
}

/** At the place: picks up what was promised and goes on to the next place, or puts down what fits. */
function doHaul(g: Battle, o: Otter, h: Haul): void {
  const next = h.picks[0];
  if (next) {
    const amount = Math.min(next.amount, available(g, next.from, h.item, h));
    if (amount < next.amount) return leaveWork(g, o);
    if (next.from.at === 'tile') takeFrom(g, next.from.id, h.item, amount);
    else change(goodsAt(g, next.from) as Goods, h.item, -amount);
    o.carry = { item: h.item, amount: (o.carry?.amount ?? 0) + amount };
    h.picks.shift();
    g.ctx.emit({ type: 'goods.moved', otter: o.id, item: h.item, amount, put: false });
    o.post = spotFor(g, o, h.picks[0]?.from ?? h.to);
    if (o.post < 0) leaveWork(g, o);
    return;
  }
  if (!o.carry) return leaveWork(g, o);
  const amount = Math.min(o.carry.amount, h.amount, room(g, h.to, h.item, h));
  if (amount < 1) return leaveWork(g, o);
  const to = h.to.at === 'tile' ? (g.b.stock[String(h.to.id)] ??= {}) : (goodsAt(g, h.to) as Goods);
  addAll(to, { [h.item]: amount });
  o.carry = o.carry.amount > amount ? { item: h.item, amount: o.carry.amount - amount } : null;
  leaveWork(g, o);
  g.ctx.emit({ type: 'goods.moved', otter: o.id, item: h.item, amount, put: true });
  if (o.outfit === 'work') findWork(g, o, dutyNow(g));
  else putDownLoad(g, o);
}

/**
 * Fuel is about to run out while the machine drives, or shortly before the dark, and nobody is up to see to it: one
 * sleeper gets up for a trip and goes back to bed.
 */
function wakeForFuel(g: Battle): void {
  const { b, cfg } = g;
  const day = cfg.time.hoursPerDay * hourTicks(g.config);
  const needed = b.fuel.ordered || b.travel.phase === 'moving' || skyAt(g.config, calendarTick(b, g.ctx.world.clock)).toDark < day;
  if (!needed || !fuelUrgent(g)) return;
  const bringing = (o: Otter): boolean => o.haul?.item === cfg.fuel.item;
  const free = (o: Otter): boolean => !o.down && !o.asleep && o.resting === 0 && o.job < 0 && !o.haul && o.device < 0;
  if (b.otters.some((o) => bringing(o) || free(o))) return;
  for (const o of b.otters) if (o.asleep && findWork(g, o, 'sleep')) {
    o.asleep = false;
    return;
  }
}

export function runOtters(g: Battle): void {
  if ((g.tick & 15) === 0 && dutyNow(g) === 'sleep') wakeForFuel(g);
  for (const o of g.b.otters) if (!o.down) runOtter(g, o);
}

/** Hurts an otter. True when it goes down with this hit; the last one down ends the run. */
export function hurtOtter(g: Battle, o: Otter, damage: number): boolean {
  o.hp = Math.max(0, o.hp - damage);
  g.ctx.emit({ type: 'otter.struck', otter: o.id, damage });
  if (o.hp > 0) return false;
  leaveWork(g, o);
  putDownLoad(g, o);
  o.down = true;
  o.asleep = false;
  o.armed = false;
  o.order = -1;
  o.post = -1;
  o.swapping = 0;
  o.resting = 0;
  halt(o);
  record(g)?.downed.push(o.id);
  g.d.inStale = true;
  g.ctx.emit({ type: 'otter.down', otter: o.id });
  if (standingOtters(g.b).length === 0) g.ctx.end('lose', 'battle.lose.allDown');
  return true;
}
