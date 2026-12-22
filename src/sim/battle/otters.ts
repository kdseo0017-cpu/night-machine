/**
 * Otters: changing clothes at the rack with the lever, manning firing steps, falling back, and working between
 * raids. An otter does one thing at a time: walk to its goal, or, once there, change, shoot or work.
 *
 * Goals, first match wins: the rack while its clothes do not match the lever; the tile the player sent it to;
 * in combat gear a free firing step on the raid's side (or, on "fall back", a tile away from the walls); in work
 * clothes the nearest job. Gear comes only from the rack, but it can be taken off anywhere when the rack is out of
 * reach; an otter that cannot get gear stays unarmed and keeps away from the walls.
 */
import type { PathMode, TileIndex } from '../map/types';
import { findPathToAny } from '../pathfinding/pathfinding';
import type { PathGrid } from '../pathfinding/types';
import { advance, at, halt, paceOf, record, standingOtters, stride, ticks, type Battle, type Board } from './battle';
import { openHoles } from './breach';
import { isOuterTile, objectDef } from './derive';
import { stepOffsets } from './field';
import { fireOtterGun } from './guns';
import { jobRank, leaveJob, workOn, workable } from './jobs';
import { flood, jobCloses, jobTiles, otterFloor, swapSpots } from './placement';
import type { Job, Otter } from './types';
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

/** Tiles other otters stand on for good or are heading for: no two stop on the same one. */
function claimed(g: Board, o: Otter): Set<TileIndex> {
  const out = new Set<TileIndex>();
  for (const other of g.b.otters) {
    if (other === o) continue;
    if (other.order >= 0) out.add(other.order);
    if (other.post >= 0) out.add(other.post);
    if (other.down || (other.order < 0 && other.post < 0)) out.add(at(g, other));
  }
  return out;
}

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

/** Tiles that plans will close: nobody stops there to work, or two builders could wait for each other for good. */
function closingTiles(g: Board): Set<TileIndex> {
  return new Set(g.b.jobs.filter((j) => jobCloses(g, j)).flatMap((j) => jobTiles(g, j)));
}

/** Tiles to work on a job from: next to it, or as near as may be when furniture or other plans take all of those. */
function workTiles(g: Board, j: Job, stand: (t: TileIndex) => boolean): TileIndex[] {
  const { width } = g.d;
  const tiles = jobTiles(g, j);
  for (let reach = 1; reach < g.b.deck.size; reach++) {
    const out = new Set<TileIndex>();
    for (const t of tiles) {
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) out.add(t + dy * width + dx);
    }
    const free = [...out].filter((t) => !tiles.includes(t) && stand(t)).sort((p, q) => p - q);
    if (free.length > 0) return free;
  }
  return [];
}

/** Takes the nearest job of the most pressing kind. */
function takeJob(g: Battle, o: Otter): boolean {
  const open = g.b.jobs.filter((j) => j.otter < 0 && workable(g, j));
  if (open.length === 0) return false;
  const others = claimed(g, o);
  const closing = closingTiles(g);
  const reached = flood(g.d.width, [at(g, o)], (t) => otterFloor(g, t, 'auto') && (g.d.standing[t] as number) < 0);
  const stand = (t: TileIndex): boolean => reached.has(t) && !closing.has(t) && !g.map.base[String(t)] && otterFloor(g, t, 'auto');
  for (const rank of [0, 1, 2]) {
    const from = new Map<TileIndex, Job>();
    for (const j of open) {
      if (jobRank(j) !== rank) continue;
      for (const t of workTiles(g, j, stand)) if (!others.has(t) && !from.has(t)) from.set(t, j);
    }
    const tile = nearest(g, o, [...from.keys()]);
    const j = from.get(tile);
    if (!j) continue;
    j.otter = o.id;
    o.job = j.id;
    o.post = tile;
    return true;
  }
  return false;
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
  const { b } = g;
  const change = o.outfit !== outfitFor(b.leverDown);
  if (change) {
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
  if (change) return b.raid ? pickShelter(g, o) : -1;
  if (o.outfit === 'gear') {
    if (o.post >= 0 && b.otters.some((x) => x !== o && x.order === o.post)) o.post = -1;
    if (o.post < 0 && b.raid) o.post = b.stance === 'post' ? pickStep(g, o) : -1;
    if (o.post < 0 && b.raid) o.post = pickShelter(g, o);
    return o.post;
  }
  // Something was planned where it stands: work on from elsewhere.
  if (o.job >= 0 && closingTiles(g).has(o.post)) leaveJob(g, o);
  if (o.job < 0 && !takeJob(g, o)) {
    if (o.post === at(g, o)) o.post = -1;
    if (o.post < 0) o.post = stepAside(g, o);
  }
  return o.post;
}

export function outfitFor(leverDown: boolean): Otter['outfit'] {
  return leverDown ? 'gear' : 'work';
}

/** The lever moved, or the crew was told where to stand: everyone thinks again. */
export function rethink(g: Battle): void {
  for (const o of g.b.otters) {
    leaveJob(g, o);
    o.post = -1;
    o.swapping = 0;
  }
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
  const before = at(g, o);
  const free = advance(o, paceOf(g.config, cfg.otter.speed));
  if (at(g, o) !== before) g.d.inStale = true;
  if (!free) return;

  const goal = chooseGoal(g, o);
  if (goal >= 0 && goal !== at(g, o)) {
    stepAlong(g, o, goal, goal === o.order ? 'ordered' : 'auto');
    if (o.cost > 0) return;
    // The way is blocked: somebody else may have more luck with the job, and this one looks for another place.
    leaveJob(g, o);
    o.post = -1;
  }
  halt(o);

  if (o.outfit !== outfitFor(b.leverDown)) {
    if (goal !== at(g, o) || (o.outfit === 'work' && !rackSpots(g).includes(goal))) return;
    if (o.swapping === 0) o.swapping = ticks(g.config, cfg.otter.swapSeconds);
    o.swapping--;
    if (o.swapping > 0) return;
    o.outfit = outfitFor(b.leverDown);
    o.post = -1;
    g.ctx.emit({ type: 'otter.geared', otter: o.id, outfit: o.outfit });
    return;
  }
  if (o.outfit === 'gear') {
    if (o.reload === 0) fireOtterGun(g, o);
    return;
  }
  const job = b.jobs.find((j) => j.id === o.job);
  if (job && workable(g, job)) workOn(g, job);
  else leaveJob(g, o);
}

export function runOtters(g: Battle): void {
  for (const o of g.b.otters) if (!o.down) runOtter(g, o);
}

/** Hurts an otter. True when it goes down with this hit; the last one down ends the run. */
export function hurtOtter(g: Battle, o: Otter, damage: number): boolean {
  o.hp = Math.max(0, o.hp - damage);
  g.ctx.emit({ type: 'otter.struck', otter: o.id, damage });
  if (o.hp > 0) return false;
  leaveJob(g, o);
  o.down = true;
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
