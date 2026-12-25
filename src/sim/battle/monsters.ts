/**
 * Monsters: walking by flow field, strike places and the crowd that pushes, going in for the otters.
 * Ported from the monster lab's fourth round, following docs/DECISIONS.md where the two differ.
 */
import type { GameConfig } from '../../config';
import type { TileIndex } from '../map/types';
import { STRAIGHT_STEP } from '../pathfinding/types';
import {
  advance,
  at,
  halt,
  monsterDef,
  paceOf,
  record,
  standingOtters,
  stride,
  ticks,
  type Battle,
  type Board,
} from './battle';
import { openHoles, rollForOldHoles } from './breach';
import { FOUR, around, crowdTiles, occupy, placeId, rowOf, type Around, type OuterPlace } from './derive';
import { NO_BREAKING, UNREACHABLE, computeField, copyField, costAt, covers, stepOffsets, type FlowField, type StepOffset } from './field';
import { hurtOtter } from './otters';
import type { Monster, StrikePlace } from './types';
import { wreck } from './wreck';

const DONE = 1e-9;

export function makeMonster(config: GameConfig, id: number, def: string, x: number, y: number): Monster {
  const record = config.battle.monsters[def];
  if (!record) throw new Error(`unknown monster ${def}`);
  return {
    id,
    def,
    hp: record.hp,
    heat: 0,
    x,
    y,
    toX: x,
    toY: y,
    cost: 0,
    progress: 0,
    role: 'walk',
    pace: paceOf(config, record.speed),
    wake: 0,
    place: '',
    slot: -1,
    crowdTile: -1,
    aim: -1,
    due: 0,
    inside: false,
    target: -1,
    waiting: false,
    did: 0,
    rollOnArrival: false,
    stunnedUntil: 0,
    slowUntil: 0,
  };
}

/** How much harder a striker hits with a crowd of `crowd` monsters, itself included. */
export function pushMultiplier(config: GameConfig, crowd: number): number {
  return Math.min(config.battle.push.cap, Math.sqrt(crowd));
}

/** Does a shockwave hold it where it is (docs/design/raids-screen.md, 3.4)? */
function held(g: Battle, m: Monster): boolean {
  return g.tick < m.stunnedUntil;
}

/** Its pace now: after the stand it walks slower for a while. */
function paceNow(g: Battle, m: Monster): number {
  return g.tick < m.slowUntil ? Math.round(m.pace * (1 - g.cfg.shock.slowBy)) : m.pace;
}

/** Monsters that count for the push: the striker and everyone standing behind it who is not held. */
export function crowdOf(g: Battle, place: StrikePlace): number {
  let n = 1;
  for (const id of place.pushers) {
    const m = g.d.byId.get(id);
    if (m?.role === 'push' && !held(g, m)) n++;
  }
  return n;
}

// ------------------------------------------------------------------------------------------------
// Changing roles
// ------------------------------------------------------------------------------------------------

function placeOf(g: Battle, id: string): StrikePlace | undefined {
  return g.b.places.find((p) => p.id === id);
}

function stale(g: Battle): void {
  g.d.outStale = true;
  g.d.inStale = true;
}

/** Forgets place, crowd and target; the monster looks for something to do from the next tick on. `going`: once it has finished the step it is in. */
function setWalking(g: Battle, m: Monster, going = false): void {
  if (m.role === 'strike' || m.role === 'push' || m.role === 'otter') g.d.standing[at(g, m)] = -1;
  if (m.role === 'toCrowd') g.d.standing[m.crowdTile] = -1;
  m.role = 'walk';
  m.place = '';
  m.slot = -1;
  m.crowdTile = -1;
  m.aim = -1;
  m.target = -1;
  m.waiting = false;
  m.wake = Math.max(m.wake, g.tick + 1);
  if (!going) halt(m);
  stale(g);
}

function removePlace(g: Battle, place: StrikePlace): void {
  g.b.places.splice(g.b.places.indexOf(place), 1);
}

/** The striker is gone: the nearest pusher takes over the place and its running clock. One that is held does so only when all are, after its stand. */
function stepUp(g: Battle, place: StrikePlace): void {
  let next: Monster | undefined;
  for (const id of place.pushers) {
    const m = g.d.byId.get(id);
    if (m?.role !== 'push') continue;
    const sooner = next ? Number(held(g, m)) - Number(held(g, next)) || m.slot - next.slot : -1;
    if (sooner < 0) next = m;
  }
  stale(g);
  if (!next) {
    removePlace(g, place);
    for (const id of place.pushers) {
      const m = g.d.byId.get(id);
      if (m) setWalking(g, m);
    }
    return;
  }
  place.pushers.splice(place.pushers.indexOf(next.id), 1);
  place.striker = next.id;
  g.d.standing[at(g, next)] = -1;
  next.role = 'stepUp';
  next.slot = -1;
  halt(next);
}

/** Takes a monster out of its place or crowd (it dies, or leaves for a hole). */
function leavePlace(g: Battle, m: Monster, going = false): void {
  const place = m.place === '' ? undefined : placeOf(g, m.place);
  setWalking(g, m, going);
  if (!place) return;
  if (place.striker === m.id) stepUp(g, place);
  else place.pushers.splice(place.pushers.indexOf(m.id), 1);
}

/** The monster goes in for the otters, once it has finished the step it is in. */
export function goIn(g: Battle, m: Monster): void {
  leavePlace(g, m, true);
  m.inside = true;
  m.rollOnArrival = false;
}

/** A shockwave carries a monster to another tile: it loses its place, its crowd, its way and its half step. */
export function throwBack(g: Battle, m: Monster, tile: TileIndex): void {
  leavePlace(g, m);
  m.x = tile % g.d.width;
  m.y = Math.floor(tile / g.d.width);
  halt(m);
}

export function removeMonster(g: Battle, m: Monster): void {
  leavePlace(g, m);
  g.d.byId.delete(m.id);
  g.b.monsters.splice(g.b.monsters.indexOf(m), 1);
}

/** The wall or door is no longer in the way: everyone at it moves on, outside pushers to a crowd next door if they can. */
export function releasePlaces(g: Battle, wall: TileIndex): void {
  for (const place of g.b.places.filter((p) => p.wall === wall)) {
    removePlace(g, place);
    const striker = g.d.byId.get(place.striker);
    if (striker) setWalking(g, striker, true);
    for (const id of place.pushers) {
      const m = g.d.byId.get(id);
      if (!m) continue;
      const pushing = m.role === 'push';
      setWalking(g, m, true);
      if (pushing && !m.inside) joinCrowd(g, m, at(g, m));
    }
  }
}

// ------------------------------------------------------------------------------------------------
// Taking places
// ------------------------------------------------------------------------------------------------

function takePlace(g: Battle, m: Monster, tile: TileIndex, wall: TileIndex): void {
  const def = monsterDef(g.cfg, m);
  const id = placeId(tile, wall);
  g.b.places.push({ id, tile, wall, striker: m.id, pushers: [], due: g.tick + ticks(g.config, def.windupSeconds) });
  m.role = 'strike';
  m.place = id;
  m.aim = -1;
  m.waiting = false;
  halt(m);
  occupy(g.d, tile, m.id);
  stale(g);
  const r = record(g);
  if (r && r.contactTick < 0) {
    r.contactTick = g.tick;
    g.ctx.emit({ type: 'raid.contact', raid: g.b.raid?.index ?? 0 });
  }
}

/** Does nobody stand on the tile, or step up to it to strike from there? */
function vacant(g: Battle, tile: TileIndex): boolean {
  return (g.d.standing[tile] as number) < 0 && !g.b.places.some((p) => p.tile === tile && g.d.byId.get(p.striker)?.role === 'stepUp');
}

/** Joins the smallest crowd that has a place on this tile, of those at the walls that will do. */
function joinCrowd(g: Battle, m: Monster, tile: TileIndex, will: (wall: TileIndex) => boolean = () => true): boolean {
  if (!vacant(g, tile)) return false;
  let best: { place: StrikePlace; slot: number } | undefined;
  for (const outer of g.d.fansAt.get(tile) ?? []) {
    const place = placeOf(g, outer.id);
    if (!place || !will(outer.wall)) continue;
    const slot = outer.fan.indexOf(tile);
    const fewer = best ? place.pushers.length - best.place.pushers.length || slot - best.slot : -1;
    if (fewer < 0) best = { place, slot };
  }
  if (!best) return false;
  m.role = 'push';
  m.place = best.place.id;
  m.slot = best.slot;
  m.aim = -1;
  m.waiting = false;
  halt(m);
  best.place.pushers.push(m.id);
  occupy(g.d, tile, m.id);
  stale(g);
  return true;
}

/** What a wall or door takes when it is whole. Cracks make none of them a weak spot [director 2026-12-25]. */
const strength = (g: Battle, wall: TileIndex): number => g.cfg.structures[g.map.base[String(wall)]?.def ?? '']?.hp ?? 0;

/** The weakest wall at which this tile has a free strike place or room in a crowd, of those that `will` do; -1 = it has neither. */
function weakestAt(g: Battle, tile: TileIndex, will: (wall: TileIndex) => boolean = () => true): TileIndex {
  if (!vacant(g, tile)) return -1;
  let best = -1;
  const look = ({ wall }: OuterPlace): void => {
    if (will(wall) && (best < 0 || strength(g, wall) < strength(g, best))) best = wall;
  };
  for (const p of g.d.placesAt.get(tile) ?? []) if (g.d.breakable[p.wall] === 1 && !placeOf(g, p.id)) look(p);
  for (const p of g.d.fansAt.get(tile) ?? []) if (placeOf(g, p.id)) look(p);
  return best;
}

/** An outside monster takes what its tile offers: a free strike place, else room in a crowd. One that `came` for a weak spot does so at the weakest wall. */
function claim(g: Battle, m: Monster, came: boolean): boolean {
  const tile = at(g, m);
  const weakest = weakestAt(g, tile);
  if (weakest < 0) return false;
  const will = (wall: TileIndex): boolean => !came || strength(g, wall) === strength(g, weakest);
  const free = (g.d.placesAt.get(tile) ?? []).find((p) => g.d.breakable[p.wall] === 1 && !placeOf(g, p.id) && will(p.wall));
  if (!free) return joinCrowd(g, m, tile, will);
  takePlace(g, m, tile, free.wall);
  return true;
}

/** How many others strike and push at each wall, or are on their way to it because they have chosen it. */
function drawnTo(g: Battle, m: Monster): Map<TileIndex, number> {
  const heads = new Map<TileIndex, number>();
  for (const x of g.b.monsters) {
    if (x === m) continue;
    const wall = x.place !== '' ? (placeOf(g, x.place)?.wall ?? -1) : x.aim >= 0 ? weakestAt(g, x.aim) : -1;
    if (wall >= 0) heads.set(wall, (heads.get(wall) ?? 0) + 1);
  }
  return heads;
}

/** How much longer than to the nearest place the way to a weak spot may be. */
const detour = (g: Battle): number => g.cfg.weakSpots.tiles * STRAIGHT_STEP;

/** The ways around a tile, far enough for a monster that lost its place on the way there to look around as well. */
const waysFrom = (g: Battle, tile: TileIndex): Around => around(g.d, tile, 2 * detour(g));

/**
 * The tile from which a monster would break something soonest: the least of its walk and of the time it would take alone
 * for the wall or door when that is whole, among the places little further than the nearest one; the nearest of equals. No
 * more than a few choose the same wall from afar [director 2026-12-25]. -1 = there is no place close by.
 */
function weakSpot(g: Battle, m: Monster): TileIndex {
  const def = monsterDef(g.cfg, m);
  const { cost, places } = waysFrom(g, at(g, m));
  let heads: Map<TileIndex, number> | undefined;
  const room = (wall: TileIndex): boolean => ((heads ??= drawnTo(g, m)).get(wall) ?? 0) < g.cfg.weakSpots.most;
  let nearest = -1;
  let least = Infinity;
  let best: TileIndex[] = [];
  for (const tile of places) {
    const way = cost.get(tile) as number;
    if (way > (nearest < 0 ? detour(g) : nearest + detour(g))) break;
    const wall = weakestAt(g, tile, nearest < 0 ? undefined : room);
    if (wall < 0) continue;
    if (nearest < 0) nearest = way;
    const time = (way * 1000) / m.pace + (strength(g, wall) / def.wallDamage) * def.strikeSeconds * g.config.tickRate;
    if (time < least) {
      least = time;
      best = [];
    }
    // They come in the order of their ways, so what is as good and no further is as near.
    if (time === least && (best.length === 0 || way === cost.get(best[0] as TileIndex))) best.push(tile);
  }
  return best.length > 1 ? g.ctx.rng('crowd').pick(best) : (best[0] ?? -1);
}

// ------------------------------------------------------------------------------------------------
// Walking
// ------------------------------------------------------------------------------------------------

/**
 * Cost of a way through a wall or a closed door, against which monsters inside weigh a longer way round: the step, and
 * the walk they could make while a full crowd breaks it. It counts the full health, never what is left; otherwise the
 * whole crowd would turn round at every strike.
 */
export function breakCost(g: Board, tile: TileIndex): number {
  const m = g.b.monsters[0];
  const def = m ? monsterDef(g.cfg, m) : undefined;
  const hp = g.cfg.structures[g.map.base[String(tile)]?.def ?? '']?.hp ?? 0;
  if (!def) return STRAIGHT_STEP;
  const seconds = (hp * def.strikeSeconds) / (def.wallDamage * g.cfg.push.cap);
  return STRAIGHT_STEP + Math.round(seconds * def.speed * STRAIGHT_STEP);
}

function refreshOutField(g: Battle): void {
  const { b, d } = g;
  const needs: TileIndex[] = [];
  for (const m of b.monsters) {
    if (m.role === 'walk' && !m.inside) needs.push(at(g, m), m.toY * d.width + m.toX);
  }
  if (needs.length === 0) return;
  if (!d.outStale && needs.every((t) => covers(d.outField, t))) return;
  const taken = new Set(b.places.map((p) => p.id));
  const goals: TileIndex[] = [];
  for (const outer of d.outerPlaces) {
    if (d.breakable[outer.wall] !== 1) continue;
    for (const t of taken.has(outer.id) ? outer.fan : [outer.tile]) if ((d.standing[t] as number) < 0) goals.push(t);
  }
  // At the alarm nobody has a place yet. With every wall whole the goals are those of the field the raid was laid out by.
  const same = d.hull !== null && taken.size === 0 && goals.length === d.outerPlaces.length;
  if (same && needs.every((t) => covers(d.hull as FlowField, t))) copyField(d.outField, d.hull as FlowField);
  else computeField(d.outField, { walk: d.outWalk, breakable: null, breakCost: NO_BREAKING, goals, needs });
  d.outGoals = goals.length;
  d.outStale = false;
}

function refreshInField(g: Battle): void {
  const { b, d } = g;
  const needs: TileIndex[] = [];
  for (const m of b.monsters) if (m.role === 'walk' && m.inside) needs.push(at(g, m), m.toY * d.width + m.toX);
  if (needs.length === 0) return;
  if (!d.inStale && needs.every((t) => covers(d.inField, t))) return;
  d.inWalk.set(d.ground);
  const goals: TileIndex[] = [];
  for (const o of standingOtters(b)) d.inWalk[at(g, o)] = 0;
  for (const o of standingOtters(b)) {
    for (const [dx, dy] of FOUR) {
      const t = at(g, o) + dy * d.width + dx;
      if (d.inWalk[t] === 1 && (d.standing[t] as number) < 0) goals.push(t);
    }
  }
  computeField(d.inField, { walk: d.inWalk, breakable: d.breakable, breakCost: (t) => breakCost(g, t), goals, needs });
  d.inGoals = goals.length;
  d.inStale = false;
}

/** The best next steps by the costs of a search: `wall` is set when the way leads through something to break. */
function bestSteps(g: Battle, costOf: (tile: TileIndex) => number, walk: Uint8Array, tile: TileIndex, breaking: boolean): { cost: number; steps: Step[] } {
  let best = UNREACHABLE;
  let steps: Step[] = [];
  for (const s of stepOffsets(g.d.width)) {
    const n = tile + s.offset;
    const diagonal = s.dx !== 0 && s.dy !== 0;
    const open = walk[n] === 1;
    if (!open && (!breaking || diagonal || g.d.breakable[n] !== 1)) continue;
    if (diagonal && (walk[tile + s.dx] !== 1 || walk[n - s.dx] !== 1)) continue;
    const there = costOf(n);
    if (there === UNREACHABLE) continue;
    const cost = there + (open ? s.cost : breakCost(g, n));
    if (cost > best) continue;
    if (cost < best) {
      best = cost;
      steps = [];
    }
    steps.push({ dx: s.dx, dy: s.dy, cost: s.cost, wall: open ? -1 : n });
  }
  return { cost: best, steps };
}

interface Step {
  dx: number;
  dy: number;
  cost: number;
  wall: TileIndex;
}

function pick(g: Battle, steps: Step[]): Step {
  return steps.length === 1 ? (steps[0] as Step) : g.ctx.rng('crowd').pick(steps);
}

function wait(m: Monster): void {
  m.waiting = true;
  halt(m);
}

/** Every place it could take is taken: it stands by for the next one that falls free, which is not idleness. */
function standBy(g: Battle, m: Monster): void {
  wait(m);
  m.did = g.tick;
}

/** Is an otter on the open part of the deck close by? Behind the hull nobody is seen. */
function seesPrey(g: Battle, m: Monster): boolean {
  const near = g.cfg.day.module.noticeTiles;
  return standingOtters(g.b).some((o) => g.d.inside[at(g, o)] !== 1 && Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y)) <= near);
}

/** An outside monster between two steps. */
function decideOutside(g: Battle, m: Monster): void {
  if (seesPrey(g, m)) return goIn(g, m);
  const tile = at(g, m);
  // It looks for the weakest place when it gets to the walls, and again when somebody else took the one it had chosen.
  const came = m.aim === tile;
  if (m.aim >= 0 ? weakestAt(g, m.aim) < 0 : weakestAt(g, tile) >= 0) m.aim = weakSpot(g, m);
  if (m.aim === tile && claim(g, m, came)) {
    if (m.rollOnArrival && rollForOldHoles(g, m)) goIn(g, m);
    return;
  }
  if (m.aim >= 0) {
    const { cost } = waysFrom(g, m.aim);
    const { steps } = bestSteps(g, (t) => cost.get(t) ?? UNREACHABLE, g.d.outWalk, tile, false);
    if (steps.length > 0) {
      m.waiting = false;
      const s = pick(g, steps);
      return stride(m, s.dx, s.dy, s.cost);
    }
    m.aim = -1;
  }
  const here = costAt(g.d.outField, tile);
  if (here === UNREACHABLE) {
    // No place with room at any wall: whoever can goes in.
    if (openHoles(g).length > 0) goIn(g, m);
    else if (g.d.outGoals === 0) standBy(g, m);
    else wait(m);
    return;
  }
  // Somebody took this place in the same tick; the field is fresh again on the next one.
  if (here === 0) return halt(m);
  const { steps } = bestSteps(g, (t) => costAt(g.d.outField, t), g.d.outWalk, tile, false);
  if (steps.length === 0) return wait(m);
  m.waiting = false;
  const s = pick(g, steps);
  stride(m, s.dx, s.dy, s.cost);
}

/** A monster heading for the otters, between two steps. */
function decideInside(g: Battle, m: Monster): void {
  const { d } = g;
  const tile = at(g, m);
  // The door it was heading for is shut, or whoever it was after on the open part is gone, and there is no hole to go in by.
  if (d.inside[tile] !== 1 && !seesPrey(g, m) && openHoles(g).length === 0) {
    m.inside = false;
    return halt(m);
  }
  if (vacant(g, tile)) {
    const o = standingOtters(g.b).find((x) => Math.abs(x.x - m.x) + Math.abs(x.y - m.y) === 1);
    if (o) {
      m.role = 'otter';
      m.target = o.id;
      m.waiting = false;
      m.due = g.tick + ticks(g.config, monsterDef(g.cfg, m).windupSeconds);
      halt(m);
      occupy(d, tile, m.id);
      stale(g);
      return;
    }
  }
  const { steps } = bestSteps(g, (t) => costAt(d.inField, t), d.inWalk, tile, true);
  if (steps.length === 0) return d.inGoals === 0 ? standBy(g, m) : wait(m);
  if (costAt(d.inField, tile) === 0) return halt(m);
  const s = pick(g, steps);
  if (s.wall < 0) {
    m.waiting = false;
    stride(m, s.dx, s.dy, s.cost);
    return;
  }
  breakThrough(g, m, tile, s.wall);
}

/** Something to break stands in the way: strike it from here, or join the crowd behind whoever does. */
function breakThrough(g: Battle, m: Monster, tile: TileIndex, wall: TileIndex): void {
  const { d } = g;
  const place = placeOf(g, placeId(tile, wall));
  if (!place) {
    if (vacant(g, tile)) takePlace(g, m, tile, wall);
    else standBy(g, m);
    return;
  }
  const fan = crowdTiles(g.cfg.push.rows, tile, wall, d.width, () => true);
  for (let slot = 0; slot < fan.length; slot++) {
    const t = fan[slot] as TileIndex;
    if (d.inWalk[t] !== 1 || !vacant(g, t) || !walksStraight(g, tile, t) || !walksStraight(g, t, tile)) continue;
    halt(m);
    m.place = place.id;
    m.slot = slot;
    m.waiting = false;
    m.role = t === tile ? 'push' : 'toCrowd';
    m.crowdTile = t === tile ? -1 : t;
    place.pushers.push(m.id);
    occupy(d, t, m.id);
    stale(g);
    return;
  }
  standBy(g, m);
}

/** The next step straight toward a tile close by, over ground only; undefined = something stands in between. */
function straightStep(g: Battle, tile: TileIndex, goal: TileIndex): StepOffset | undefined {
  const { ground, width } = g.d;
  const dx = Math.sign((goal % width) - (tile % width));
  const dy = Math.sign(Math.floor(goal / width) - Math.floor(tile / width));
  const side = dx !== 0 && ground[tile + dx] === 1;
  const down = dy !== 0 && ground[tile + dy * width] === 1;
  const both = side && down && ground[tile + dy * width + dx] === 1;
  if (!side && !down) return undefined;
  const [x, y] = both ? [dx, dy] : side ? [dx, 0] : [0, dy];
  return stepOffsets(width).find((s) => s.dx === x && s.dy === y);
}

/** Does walking straight at it arrive? Without this a crowd inside would also line up behind the next wall. */
function walksStraight(g: Battle, from: TileIndex, goal: TileIndex): boolean {
  let tile = from;
  while (tile !== goal) {
    const step = straightStep(g, tile, goal);
    if (!step) return false;
    tile += step.offset;
  }
  return true;
}

/** Walks to its tile of a crowd, or up to the wall. When something closed in between, it looks for something else. */
function stepToward(g: Battle, m: Monster, goal: TileIndex): void {
  const step = straightStep(g, at(g, m), goal);
  if (step) stride(m, step.dx, step.dy, step.cost);
  else leavePlace(g, m);
}

/**
 * A pusher outside with a free place at a wall within one step takes it and strikes from there, also when it pushed at
 * another wall: no gap stays open in front of a crowd (director). One right behind the place goes before one beside it.
 */
function takeHole(g: Battle, m: Monster): boolean {
  const { b, d } = g;
  const tile = at(g, m);
  for (const s of stepOffsets(d.width)) {
    const t = tile + s.offset;
    if (d.outWalk[t] !== 1 || !vacant(g, t) || !walksStraight(g, tile, t)) continue;
    const outer = (d.placesAt.get(t) ?? []).find((p) => d.breakable[p.wall] === 1 && !placeOf(g, p.id));
    if (!outer) continue;
    const behind = (x: Monster): boolean => at(g, x) - t === t - outer.wall;
    if (!behind(m) && b.monsters.some((x) => x.role === 'push' && !held(g, x) && behind(x))) continue;
    leavePlace(g, m);
    const walk = Math.ceil((s.cost * 1000) / paceNow(g, m));
    b.places.push({ id: outer.id, tile: t, wall: outer.wall, striker: m.id, pushers: [], due: g.tick + walk + ticks(g.config, monsterDef(g.cfg, m).windupSeconds) });
    m.role = 'stepUp';
    m.place = outer.id;
    return true;
  }
  return false;
}

/**
 * A crowd closes up: a pusher takes a free place of its crowd nearer the wall when it is the nearest that can walk
 * straight there, and leaves its own to the next. It only ever comes nearer, so nobody goes to and fro.
 */
function closeUp(g: Battle, m: Monster): void {
  const { b, d, cfg } = g;
  // Each looks in its own time, so that a crowd shoves forward one by one.
  const every = ticks(g.config, cfg.push.closeUpSeconds);
  if ((g.tick + m.id * 7) % every !== 0) return;
  // One that has made up its mind to go in still pushes outside until it has found a way.
  if (d.inside[at(g, m)] !== 1 && takeHole(g, m)) return;
  const place = placeOf(g, m.place);
  if (!place) return;
  const { width } = d;
  const tile = at(g, m);
  const row = rowOf(place, tile, width);
  // `inWalk` is only brought up to date for monsters that walk inside: read here, it would differ in a loaded game.
  const open = (t: TileIndex): boolean => (m.inside ? d.ground[t] === 1 && !standingOtters(b).some((o) => at(g, o) === t) : d.outWalk[t] === 1);
  const fan = m.inside ? crowdTiles(cfg.push.rows, place.tile, place.wall, width, () => true) : (d.outerPlaces.find((p) => p.id === place.id)?.fan ?? []);
  const far = (from: TileIndex, to: TileIndex): number => ((from % width) - (to % width)) ** 2 + (Math.floor(from / width) - Math.floor(to / width)) ** 2;
  for (let slot = 0; slot < fan.length; slot++) {
    const t = fan[slot] as TileIndex;
    const there = rowOf(place, t, width);
    if (there >= row || !open(t) || !vacant(g, t) || !walksStraight(g, tile, t)) continue;
    const nearer = b.monsters.some((x) => x !== m && x.role === 'push' && !held(g, x) && x.place === place.id && rowOf(place, at(g, x), width) > there && far(at(g, x), t) < far(tile, t) && walksStraight(g, at(g, x), t));
    if (nearer) continue;
    d.standing[tile] = -1;
    m.role = 'toCrowd';
    m.slot = slot;
    m.crowdTile = t;
    occupy(d, t, m.id);
    stale(g);
    return;
  }
}

// ------------------------------------------------------------------------------------------------
// Striking
// ------------------------------------------------------------------------------------------------

function strikeWall(g: Battle, m: Monster, place: StrikePlace): void {
  const { b, cfg, ctx } = g;
  const def = monsterDef(cfg, m);
  place.due = g.tick + ticks(g.config, def.strikeSeconds);
  const key = String(place.wall);
  const base = g.map.base[key];
  const hp = base ? (cfg.structures[base.def]?.hp ?? 0) : 0;
  const taken = b.damage[key] ?? 0;
  const crowd = crowdOf(g, place);
  const damage = Math.min(hp - taken, def.wallDamage * pushMultiplier(g.config, crowd));
  b.damage[key] = taken + damage;
  for (const id of [m.id, ...place.pushers]) {
    const other = g.d.byId.get(id);
    if (other?.role === 'strike' || other?.role === 'push') other.did = g.tick;
  }
  ctx.emit({ type: 'wall.struck', tile: place.wall, from: place.tile, crowd, damage });
  if (hp - (taken + damage) <= DONE) wreck(g, place.wall);
}

function act(g: Battle, m: Monster): void {
  if (m.role === 'strike') {
    const place = placeOf(g, m.place);
    if (place && g.tick >= place.due) strikeWall(g, m, place);
    return;
  }
  if (m.role === 'otter') {
    const o = g.b.otters.find((x) => x.id === m.target);
    if (!o || o.down || Math.abs(o.x - m.x) + Math.abs(o.y - m.y) !== 1) {
      setWalking(g, m);
      return;
    }
    if (g.tick < m.due) return;
    const def = monsterDef(g.cfg, m);
    m.due = g.tick + ticks(g.config, def.strikeSeconds);
    m.did = g.tick;
    if (hurtOtter(g, o, def.otterDamage)) {
      for (const other of g.b.monsters) if (other.role === 'otter' && other.target === o.id) setWalking(g, other);
    }
    return;
  }
  if (m.role === 'push') return closeUp(g, m);
  if (m.cost > 0 && m.pace > 0) m.did = g.tick;
  if (!advance(m, paceNow(g, m))) return;
  if (m.role === 'walk') {
    if (m.inside) decideInside(g, m);
    else decideOutside(g, m);
    return;
  }
  const place = placeOf(g, m.place);
  if (!place) return setWalking(g, m);
  if (m.role === 'toCrowd') {
    if (at(g, m) !== m.crowdTile) return stepToward(g, m, m.crowdTile);
    m.role = 'push';
    m.crowdTile = -1;
    halt(m);
    return;
  }
  // Stepping up.
  if (at(g, m) !== place.tile) return stepToward(g, m, place.tile);
  m.role = 'strike';
  halt(m);
  occupy(g.d, place.tile, m.id);
  // In a corner this tile may be a place at another wall as well.
  stale(g);
  if (g.tick >= place.due) strikeWall(g, m, place);
}

/** A monster with nothing to do forgets its place, its way and its target. One that is not aboard also looks at the walls again. */
function chooseAgain(g: Battle, m: Monster): void {
  leavePlace(g, m);
  if (g.d.inside[at(g, m)] !== 1) m.inside = false;
}

/** One tick of every monster, in list order. */
export function runMonsters(g: Battle): void {
  const { b, cfg, config } = g;
  refreshOutField(g);
  refreshInField(g);
  const patience = ticks(config, cfg.raids.idleSeconds);
  for (const m of b.monsters.slice()) {
    if (g.ctx.world.over) return;
    if (held(g, m)) {
      // Held is not idle: it stands by.
      m.did = g.tick;
      if (m.role === 'walk' && m.cost === 0) m.waiting = true;
      continue;
    }
    if (g.tick < m.wake) continue;
    act(g, m);
    const idle = g.tick - Math.max(m.did, m.wake);
    if (idle > 0 && idle % patience === 0) chooseAgain(g, m);
  }
}
