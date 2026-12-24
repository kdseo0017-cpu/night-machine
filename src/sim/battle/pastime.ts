/**
 * What otters do with nothing to do [director 2026-12-24]: they change places and look over the wall, talk, drink, play
 * with pebbles; on the road they take a post first; and in the nights of the dark era one of them keeps the watch if it
 * can without harm. All of it is the last line of ./mind.ts: anything else comes before it.
 */
import type { PastimeDef } from '../../config';
import type { TileIndex } from '../map/types';
import { at, ticks, type Battle, type Board } from './battle';
import { calendarTick, dutyOf, ownHour, skyAt, takesWork } from './calendar';
import { fuelTrip, isCalled } from './care';
import { FOUR, eachDeckTile, objectDef } from './derive';
import { wake } from './needs';
import { behindHoles, jobTiles, otterFloor } from './placement';
import { heading } from './travel';
import type { Otter } from './types';
import { FAR, claimed, closingTiles, mayStay, offLimits, placeTiles, reachOf, type Reach } from './ways';

/** A place, and the tile an otter looks at from there (-1 = none). */
interface Place {
  spot: TileIndex;
  face: TileIndex;
  /** Whom it is with there, or -1. */
  mate: number;
}

function clockTick(g: Battle): number {
  return calendarTick(g.b, g.ctx.world.clock);
}

/** Is there anything that comes before passing the time? */
function busy(g: Board, o: Otter): boolean {
  return o.down || o.asleep || o.bed >= 0 || isCalled(g, o) || o.order >= 0 || o.swapping > 0 || o.outfit !== 'work' || o.job >= 0 || o.device >= 0 || o.plot >= 0 || o.dig !== null || o.haul !== null || o.carry !== null || o.meal !== null || o.care !== null;
}

/** Is it where it wanted to be? */
export function isThere(g: Board, o: Otter): boolean {
  return o.idle !== null && o.cost === 0 && at(g, o) === o.idle.spot;
}

function apart(g: Board, p: TileIndex, q: TileIndex): number {
  const { width } = g.d;
  return Math.max(Math.abs((p % width) - (q % width)), Math.abs(Math.floor(p / width) - Math.floor(q / width)));
}

// ------------------------------------------------------------------------------------------------
// Where
// ------------------------------------------------------------------------------------------------

/** Where one can be idle: floor under a roof, not where something will be built; its own tile only with `here`. */
function idleFloor(g: Battle, o: Otter, reach: Reach): (t: TileIndex, here?: boolean) => boolean {
  const others = claimed(g, o, true);
  const closing = closingTiles(g);
  const plans = new Set(g.b.jobs.filter((j) => j.layer !== 'deck').flatMap((j) => jobTiles(g, j)));
  const beyond = behindHoles(g);
  // Nobody strolls out onto the open part.
  const open = g.d.inside[at(g, o)] !== 1;
  return (t, here = false) => (t === at(g, o)) === here && g.d.outer[t] !== 1 && (open || g.d.inside[t] === 1) && mayStay(g, t) && !others.has(t) && !closing.has(t) && !plans.has(t) && !beyond.has(t) && !offLimits(g, t) && !g.b.crops[String(t)] && reach.of(t) < FAR;
}

/** Bare, and in nobody's way: no doorway, no passage one tile wide, no goods. */
function outOfTheWay(g: Board, t: TileIndex): boolean {
  const { width } = g.d;
  const shut = (x: TileIndex): boolean => !otterFloor(g, x, 'auto');
  if (g.d.objectOn[t] !== -1 || g.b.stock[String(t)]) return false;
  if (FOUR.some(([dx, dy]) => g.map.base[String(t + dy * width + dx)]?.door)) return false;
  return !(shut(t - 1) && shut(t + 1)) && !(shut(t - width) && shut(t + width));
}

/** Tiles just inside an outer wall, with the wall each looks over. */
function alongWalls(g: Board): Place[] {
  const out: Place[] = [];
  eachDeckTile(g.d, (t) => {
    if (g.d.outer[t] === 1) return;
    const side = FOUR.find(([dx, dy]) => g.d.outer[t + dy * g.d.width + dx] === 1);
    if (side) out.push({ spot: t, face: t + side[1] * g.d.width + side[0], mate: -1 });
  });
  return out;
}

/** The tiles beside things of a kind, each looking at the thing. */
function beside(g: Board, tiles: readonly TileIndex[]): Place[] {
  return tiles.flatMap((face) => FOUR.map(([dx, dy]) => ({ spot: face + dy * g.d.width + dx, face, mate: -1 }))).filter((p) => !tiles.includes(p.spot));
}

function byGenerator(g: Board): Place[] {
  return g.b.objects.filter((x) => objectDef(g.cfg, x).fuelStore).flatMap((x) => beside(g, placeTiles(g, { at: 'object', id: x.id })));
}

/** Who sits beside this board and plays. */
function players(g: Board, board: TileIndex, except: Otter): Otter[] {
  return g.b.otters.filter((x) => x !== except && x.idle?.face === board && g.cfg.day.idle.pastimes[x.idle.act]?.at === 'board');
}

function places(g: Battle, o: Otter, def: PastimeDef): Place[] {
  const boards = g.b.objects.filter((x) => objectDef(g.cfg, x).players > 0);
  const { near } = g.cfg.day.idle;
  const around = (face: TileIndex, mate: number, least: number): Place[] => {
    const out: Place[] = [];
    for (let y = -near; y <= near; y++) for (let x = -near; x <= near; x++) if (Math.max(Math.abs(x), Math.abs(y)) >= least) out.push({ spot: face + y * g.d.width + x, face, mate });
    return out;
  };
  switch (def.at) {
    case 'wall':
      return alongWalls(g);
    case 'generator':
      return byGenerator(g);
    case 'board':
      return boards.filter((x) => players(g, x.tile, o).length < objectDef(g.cfg, x).players).flatMap((x) => beside(g, [x.tile]));
    case 'game':
      return boards.filter((x) => players(g, x.tile, o).length > 0).flatMap((x) => around(x.tile, -1, 2));
    case 'mate':
      return g.b.otters.filter((x) => x !== o && isThere(g, x) && x.idle?.mate === -1 && meets(g, x)).flatMap((x) => around(at(g, x), x.id, 1));
    default: {
      const out: Place[] = [];
      eachDeckTile(g.d, (t) => void out.push({ spot: t, face: -1, mate: -1 }));
      return out;
    }
  }
}

/** Is it at something that goes with company? */
function meets(g: Board, o: Otter): boolean {
  return o.idle !== null && g.cfg.day.idle.pastimes[o.idle.act]?.meets === true;
}

// ------------------------------------------------------------------------------------------------
// Pastimes
// ------------------------------------------------------------------------------------------------

/** Free to sit down? In working hours, in a raid and on watch an otter stays on its feet. */
function atEase(g: Battle, o: Otter): boolean {
  return !g.b.raid && !takesWork(g.config, g.b, g.ctx.world.clock, o) && dutyOf(g.config, clockTick(g), o) !== 'work' && g.b.era.keeper !== o.id;
}

function allowed(g: Battle, o: Otter, def: PastimeDef): boolean {
  return (!def.sits || atEase(g, o)) && (!g.b.raid || def.at === 'wall');
}

function pick(g: Battle, o: Otter): boolean {
  const reach = reachOf(g, o);
  const floor = idleFloor(g, o, reach);
  const rng = g.ctx.rng('pastime');
  const { pastimes } = g.cfg.day.idle;
  const all = Object.keys(pastimes).flatMap((act) => {
    const def = pastimes[act] as PastimeDef;
    return allowed(g, o, def) ? [{ act, weight: def.weight, board: def.at === 'board', at: places(g, o, def) }] : [];
  });
  const find = (good: (t: TileIndex, board: boolean) => boolean): { act: string; weight: number; good: Place[] }[] =>
    all.map(({ act, weight, board, at: spots }) => ({ act, weight, good: spots.filter((p) => good(p.spot, board)) })).filter((x) => x.good.length > 0);
  // Out of the way; where it is too full for that a passage or between goods; and else just where it stands.
  let found = find((t, board) => floor(t) && (board || outOfTheWay(g, t)));
  if (found.length === 0) found = find((t) => floor(t) && g.d.objectOn[t] === -1);
  if (found.length === 0) found = find((t) => floor(t, true));
  if (found.length === 0) return false;
  let left = rng.next() * found.reduce((sum, x) => sum + x.weight, 0);
  const { act, good } = found.find((x) => (left -= x.weight) < 0) ?? (found[found.length - 1] as (typeof found)[number]);
  const place = rng.pick(good);
  o.idle = { act, spot: place.spot, face: place.face, mate: -1, until: -1 };
  o.post = place.spot === at(g, o) ? -1 : place.spot;
  return true;
}

// ------------------------------------------------------------------------------------------------
// Posts on the road
// ------------------------------------------------------------------------------------------------

/** Is this the one that tends the generator? */
export function isStoker(g: Board, o: Otter): boolean {
  return o.idle !== null && g.cfg.day.idle.posts.find((x) => x.id === o.idle?.act)?.at === 'generator';
}

function postPlaces(g: Battle, o: Otter, kind: 'generator' | 'lead' | 'round'): Place[] {
  if (kind === 'generator') return byGenerator(g);
  const { x, y, w, h } = g.d.box;
  const { width } = g.d;
  if (kind === 'lead') {
    // On a firing step if there is one, else at the wall; the nearer to the middle of that side the better.
    const [hx, hy] = heading(g.b);
    const off = (t: TileIndex): number => Math.abs((2 * (t % width) - (2 * x + w - 1)) * hy - (2 * Math.floor(t / width) - (2 * y + h - 1)) * hx);
    const step = (t: TileIndex): number => (g.b.objects.some((s) => s.tile === t && objectDef(g.cfg, s).firingStep) ? 0 : 1);
    const ahead = (t: TileIndex): TileIndex => ([[hx, 0], [0, hy]] as const).filter(([dx, dy]) => dx !== 0 || dy !== 0).map(([dx, dy]) => t + dy * width + dx).find((n) => g.d.outer[n] === 1) ?? -1;
    return alongWalls(g).map(({ spot }) => ({ spot, face: ahead(spot), mate: -1 })).filter((p) => p.face >= 0).sort((p, q) => step(p.spot) - step(q.spot) || off(p.spot) - off(q.spot) || p.spot - q.spot);
  }
  // From corner to corner, with the clock.
  const ring = alongWalls(g);
  const nearestTo = (cx: number, cy: number): Place[] => {
    const far = (t: TileIndex): number => ((t % width) - cx) ** 2 + (Math.floor(t / width) - cy) ** 2;
    return [...ring].sort((p, q) => far(p.spot) - far(q.spot) || p.spot - q.spot).slice(0, 1);
  };
  const corners = [...nearestTo(x, y), ...nearestTo(x + w - 1, y), ...nearestTo(x + w - 1, y + h - 1), ...nearestTo(x, y + h - 1)];
  const here = corners.findIndex((p) => p.spot === at(g, o));
  return [...corners.slice(here + 1), ...corners.slice(0, here + 1)];
}

/** The first post nobody has yet. Whoever is away for fuel comes back to the generator. */
function takePost(g: Battle, o: Otter): boolean {
  const reach = reachOf(g, o);
  const others = claimed(g, o, true);
  const closing = closingTiles(g);
  const beyond = behindHoles(g);
  const open = (t: TileIndex): boolean => g.d.inside[t] === 1 && mayStay(g, t) && !others.has(t) && !closing.has(t) && !beyond.has(t) && !offLimits(g, t) && reach.of(t) < FAR;
  for (const { id, at: kind } of g.cfg.day.idle.posts) {
    if (g.b.otters.some((x) => x !== o && (x.idle?.act === id || (kind === 'generator' && fuelTrip(g, x))))) continue;
    const all = postPlaces(g, o, kind).filter((p) => open(p.spot));
    const place = kind === 'generator' ? all.sort((p, q) => reach.of(p.spot) - reach.of(q.spot) || p.spot - q.spot)[0] : all[0];
    if (!place) continue;
    if (o.idle?.act === id && o.idle.spot === place.spot) return true;
    o.idle = { act: id, spot: place.spot, face: place.face, mate: -1, until: -1 };
    o.post = place.spot === at(g, o) ? -1 : place.spot;
    return true;
  }
  return false;
}

function onPost(g: Board, o: Otter): boolean {
  return g.cfg.day.idle.posts.some((x) => x.id === o.idle?.act);
}

/** Posts are for the hours of work and for the watch; the evening is free. */
function mans(g: Battle, o: Otter): boolean {
  return g.b.travel.phase === 'moving' && !atEase(g, o);
}

/**
 * The stoker is the last to be called away: another idle one that could do the work gets a moment to take it first.
 */
export function letsOthers(g: Battle, o: Otter): boolean {
  if (!isStoker(g, o) || !o.idle) return false;
  const free = g.b.otters.some((x) => x !== o && x.idle && takesWork(g.config, g.b, g.ctx.world.clock, x));
  if (free && o.idle.until < 0) o.idle.until = g.tick + 2 * g.cfg.otter.thinkTicks;
  return free && g.tick < (o.idle as { until: number }).until;
}

// ------------------------------------------------------------------------------------------------
// One look, and the end of the tick
// ------------------------------------------------------------------------------------------------

/** The last line: it goes on with what it is at, or finds something else. False = there is no place for it. */
export function passTime(g: Battle, o: Otter): boolean {
  if (mans(g, o)) {
    const round = g.cfg.day.idle.posts.find((x) => x.id === o.idle?.act)?.at === 'round';
    if (onPost(g, o) && !(round && isThere(g, o)) && (isThere(g, o) || o.post >= 0)) return true;
    if (takePost(g, o)) return true;
  }
  const { idle } = o;
  const def = idle && g.cfg.day.idle.pastimes[idle.act];
  if (idle && def && allowed(g, o, def)) {
    if (o.post >= 0) return true;
    if (isThere(g, o)) {
      if (idle.until < 0) {
        const { stay } = g.cfg.day.idle;
        idle.until = g.tick + ticks(g.config, g.ctx.rng('pastime').range(stay.from, stay.to));
      }
      if (g.tick < idle.until) return true;
    }
  }
  o.idle = null;
  o.post = -1;
  return pick(g, o);
}

/** At the end of the tick: whoever is called away stops, makes room for one that works, and finds or loses company. */
export function settleIdle(g: Battle): void {
  const { otters } = g.b;
  for (const o of otters) {
    if (!o.idle) continue;
    if (busy(g, o)) o.idle = null;
    else if (g.b.raid && g.cfg.day.idle.pastimes[o.idle.act]?.sits) {
      // An alarm: nobody stays sitting.
      if (o.post === o.idle.spot) o.post = -1;
      o.idle = null;
      o.lookAt = g.tick;
    }
  }
  const needed = new Set(otters.filter((x) => !x.idle).flatMap((x) => (x.down ? [] : [x.order >= 0 ? x.order : x.post >= 0 ? x.post : at(g, x)])));
  for (const o of otters) {
    if (!o.idle || !needed.has(o.idle.spot)) continue;
    if (o.post === o.idle.spot) o.post = -1;
    o.idle = null;
    o.lookAt = g.tick;
  }
  const { near } = g.cfg.day.idle;
  const mateOf = (o: Otter): Otter | undefined => otters.find((x) => x.id === o.idle?.mate);
  for (const o of otters) {
    if (!o.idle || o.idle.mate < 0) continue;
    const mate = mateOf(o);
    if (mate?.idle && mate.idle.mate === o.id && isThere(g, mate) && isThere(g, o)) continue;
    const board = g.cfg.day.idle.pastimes[o.idle.act]?.at === 'board';
    o.idle.mate = -1;
    if (!board) o.idle.face = -1;
    // Nobody talks to the air.
    if (g.cfg.day.idle.pastimes[o.idle.act]?.at === 'mate') o.idle.until = g.tick;
  }
  for (const o of otters) {
    if (!o.idle || o.idle.mate >= 0 || !isThere(g, o)) continue;
    const board = g.cfg.day.idle.pastimes[o.idle.act]?.at === 'board';
    if (!board && !meets(g, o)) continue;
    const mate = otters.find((x) => x !== o && x.idle && x.idle.mate < 0 && isThere(g, x) && (board ? x.idle.act === o.idle?.act && x.idle.face === o.idle.face : meets(g, x) && apart(g, at(g, x), at(g, o)) <= near));
    if (!mate?.idle) continue;
    o.idle.mate = mate.id;
    mate.idle.mate = o.id;
    if (board) continue;
    o.idle.face = at(g, mate);
    mate.idle.face = at(g, o);
  }
}

// ------------------------------------------------------------------------------------------------
// The watch in the nights of the dark era
// ------------------------------------------------------------------------------------------------

/** Hours since noon, so that an evening and the night after it lie in one piece. */
function sinceNoon(g: Battle): number {
  const { hoursPerDay } = g.cfg.time;
  return ((clockTick(g) % ticks(g.config, hoursPerDay * g.cfg.time.hourSeconds)) / ticks(g.config, g.cfg.time.hourSeconds) + hoursPerDay / 2) % hoursPerDay;
}

/** May it keep watch at all: one that lives by the ordinary day and is well? */
function fit(g: Battle, o: Otter): boolean {
  return !o.down && o.activity === 'normal' && ownHour(g.config, 0, o) === 0 && !o.armed && !o.forced;
}

/**
 * Who keeps the watch. One goes to bed early, in the evening, once there is nothing left for it to do, also in the
 * evening before the dark comes. It is up as soon as its rest lasts until the morning or the light, and stays up until it
 * is sleepy and another one has slept enough. Below the safe line nobody watches: an empty post is better than a worn-out
 * otter.
 */
export function runWatch(g: Battle): void {
  const { era, otters } = g.b;
  const sky = skyAt(g.config, clockTick(g));
  const { time, day } = g.cfg;
  const hour = ticks(g.config, time.hourSeconds);
  const left = (to: number): number => ((to - sky.hour + time.hoursPerDay) % time.hoursPerDay) * hour;
  // A night that is dark from its beginning on, or from some hour before the morning.
  const comes = sky.dark ? sky.toLight > left(time.bed) : sky.toDark < left(time.wake);
  if (!era.dark && !comes) {
    era.keeper = era.early = -1;
    return;
  }
  if (g.tick % g.cfg.otter.thinkTicks !== 0) return;
  const { early, keep } = g.cfg.era.watch;
  const now = sinceNoon(g);
  const from = (hour: number): number => (hour + time.hoursPerDay / 2) % time.hoursPerDay;
  const evening = now >= from(early) && now < from(time.bed);
  const night = now >= from(time.bed) && now < from(time.wake);
  if (!(evening || night) || g.b.leverDown) {
    era.keeper = era.early = -1;
    return;
  }
  const able = otters.filter((o) => fit(g, o));
  if (evening) {
    era.keeper = -1;
    if (comes && era.early < 0 && able.length > 1) era.early = [...able].sort((p, q) => q.rest - p.rest || p.id - q.id)[0]?.id ?? -1;
    return;
  }
  if (!era.dark) return;
  const keeper = able.find((o) => o.id === era.keeper && !o.asleep);
  // Slept enough: rested, or no longer sleepy and an hour of sleep ahead of the one on watch.
  const enough = Math.max(day.rest.bedtimeBelow, (keeper?.rest ?? 100) + day.rest.perHour);
  const fresh = able.filter((o) => o.asleep && o.rest >= Math.min(100, enough)).sort((p, q) => q.rest - p.rest || p.exhaustion - q.exhaustion || p.id - q.id)[0];
  if (keeper && keeper.rest >= keep && !(fresh && keeper.rest < day.rest.bedtimeBelow)) return;
  era.keeper = -1;
  const awake = able.filter((o) => !o.asleep && o !== keeper && o.rest >= Math.max(day.rest.bedtimeBelow, keep)).sort((p, q) => q.rest - p.rest || p.id - q.id)[0];
  const lasts = keep + (day.rest.perHour * Math.min(left(time.wake), sky.toLight)) / hour;
  const next = awake ?? fresh ?? able.find((o) => o.id === era.early && o.asleep && o.rest >= Math.min(100, lasts));
  if (!next) return;
  if (next.asleep) wake(g, next, false);
  era.keeper = next.id;
  // Its early sleep counts once: back in bed it is like the others.
  if (era.early === next.id) era.early = -1;
}

/** Is it this one's turn to go to bed early, for the watch of the coming night? */
export function restsEarly(g: Battle, o: Otter): boolean {
  return g.b.era.early === o.id && o.rest < g.cfg.day.rest.bedtimeBelow && !g.b.raid;
}
