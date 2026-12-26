/** Ways over the deck and the ground around it: routes, how far everything is from an otter, and where to stand at a thing. */
import type { PathMode, TileIndex } from '../map/types';
import { findPathToAny } from '../pathfinding/pathfinding';
import { DIAGONAL_STEP, STRAIGHT_STEP, type PathGrid } from '../pathfinding/types';
import { at, halt, stride, type Battle, type Board } from './battle';
import { hourTicks, calendarTick, skyAt } from './calendar';
import { FOUR, eachDeckTile, footprint, frontOf, isInside, objectDef, type Box } from './derive';
import { stepOffsets } from './field';
import { mountTiles } from './mounts';
import { flood, jobCloses, jobTiles, otterFloor, siteTiles } from './placement';
import { isHung } from './rig';
import type { Otter, Place } from './types';
import { openDoor } from './wreck';

export const FAR = 0x3fffffff;

/** Is the tile on the ground outside, off the machine? */
export function offDeck(g: Board, tile: TileIndex): boolean {
  return g.d.deck[tile] !== 1;
}

/** During a raid the ground outside and the open part of the deck are no place for anybody who is not there already or has been sent. */
export function offLimits(g: Board, tile: TileIndex): boolean {
  return g.b.raid !== null && g.d.inside[tile] !== 1;
}

/**
 * May otters go out to dig and fetch now, and stay there? Only while the machine stands and is not about to leave, not in
 * a raid, and not in the last hours before the dark [director 2026-12-23].
 */
export function canGoOut(g: Board): boolean {
  const { b, cfg, config } = g;
  if (b.travel.phase !== 'anchored' || b.travel.leaving || b.raid || b.leverDown) return false;
  const { dark, toDark } = skyAt(config, calendarTick(b, g.clock));
  return !dark && toDark > cfg.era.warningHours * hourTicks(config);
}

/**
 * The floor from which a way over the deck leads to the generator, through locked doors too: all that is within reach on
 * the road. `whole` = there is no other floor.
 */
export function mainDeck(g: Board): { floor: ReadonlySet<TileIndex>; whole: boolean } {
  return (g.d.main ??= heartFloor(g, 'ordered'));
}

function heartFloor(g: Board, mode: PathMode): { floor: ReadonlySet<TileIndex>; whole: boolean } {
  const heart = g.b.objects.find((x) => objectDef(g.cfg, x).fuelStore);
  const open = (t: TileIndex): boolean => otterFloor(g, t, mode);
  const floor = heart ? flood(g.d.width, sidesOf(g, footprint(objectDef(g.cfg, heart), heart.tile, heart.turned, g.d.width)).filter(open), open) : new Set<TileIndex>();
  let whole = true;
  eachDeckTile(g.d, (t) => {
    if (!floor.has(t) && otterFloor(g, t, 'ordered')) whole = false;
  });
  return { floor, whole };
}

/** Is it aboard, on a part of the deck from which only the way over the ground leads to the generator? */
export function isCutOff(g: Board, tile: TileIndex): boolean {
  const { floor, whole } = mainDeck(g);
  if (whole || floor.size === 0 || offDeck(g, tile) || floor.has(tile)) return false;
  // A bed is no floor, but it is beside some.
  return !FOUR.some(([dx, dy]) => floor.has(tile + dy * g.d.width + dx));
}

/** Can what is at these tiles be taken without stepping off the machine, by one that stands at the generator? Nobody fetches anything through a locked door. */
export function onTheRoad(g: Board, tiles: readonly TileIndex[]): boolean {
  if (!tiles.some((t) => !offDeck(g, t))) return false;
  const { floor, whole } = (g.d.free ??= heartFloor(g, 'auto'));
  return whole || floor.size === 0 || approach(g, { of: (t) => (floor.has(t) ? 0 : FAR) }, tiles, () => true) !== null;
}

/**
 * From the day before the dark on, while otters may still go out: fuel and food are brought from where they would be out
 * of reach on the road to where they are not, and nothing of them the other way [ops, for testing].
 */
export function bringsOver(g: Board): boolean {
  return g.cfg.era.on && !mainDeck(g).whole && canGoOut(g) && skyAt(g.config, calendarTick(g.b, g.clock)).toDark <= g.cfg.era.noticeHours * hourTicks(g.config);
}

/** Is it needed on the way through the dark: fuel or something to eat? */
export function isProvision(g: Board, item: string): boolean {
  return (g.cfg.items[item]?.fuel ?? 0) > 0 || (g.cfg.day.items[item]?.nutrition ?? 0) > 0;
}

/**
 * May it step off the machine to come aboard again elsewhere, where walls part the deck? Whoever may go out may do that;
 * one on the open part or cut off from the generator comes in that way at any time while the machine stands, and is
 * fetched that way when it is down. Once the machine is about to leave, whoever is aboard stays there: only one that
 * would be cut off still walks round.
 */
function mayCross(g: Board, o: Otter): boolean {
  const { travel, raid } = g.b;
  return canGoOut(g) || (travel.phase === 'anchored' && ((travel.leaving ? isCutOff(g, at(g, o)) : strays(g, o)) || (o.care?.kind === 'carry' && !raid)));
}

/** Is it outside, on the open part or in a part that is cut off? */
function strays(g: Board, o: Otter): boolean {
  return g.d.inside[at(g, o)] !== 1 || isCutOff(g, at(g, o));
}

/** In a raid whoever is behind the hull goes nowhere else of itself. */
function keptIn(g: Board, o: Otter, mode: PathMode): boolean {
  return g.b.raid !== null && mode === 'auto' && isInside(g.b, g.d.width, at(g, o));
}

/**
 * May this otter step on the tile? Standing monsters are in the way. `out` = the ground outside counts too. A locked
 * door does not shut anybody out: whoever is outside, on the open part or cut off from the generator passes it.
 */
function passes(g: Board, o: Otter, mode: PathMode, out: boolean): (tile: TileIndex) => boolean {
  const kept = keptIn(g, o, mode);
  const doors = strays(g, o) ? 'ordered' : mode;
  return (t) => (g.d.deck[t] === 1 ? otterFloor(g, t, doors) : out && g.d.ground[t] === 1) && (g.d.standing[t] as number) < 0 && !(kept && offLimits(g, t));
}

/** The part of the map on which otters walk: the deck, or with the ground around it as far as they go. */
export function walkBox(g: Board, out: boolean): Box {
  const { box, width, height } = g.d;
  if (!out) return box;
  const by = g.cfg.land.digTiles + g.cfg.land.detourTiles;
  const x = Math.max(0, box.x - by);
  const y = Math.max(0, box.y - by);
  return { x, y, w: Math.min(width, box.x + box.w + by) - x, h: Math.min(height, box.y + box.h + by) - y };
}

// ------------------------------------------------------------------------------------------------
// Routes
// ------------------------------------------------------------------------------------------------

/** A part of the map as a small grid of its own. */
function gridOf(g: Board, { x, y, w, h }: Box, open: (t: TileIndex) => boolean): PathGrid {
  const passable = new Uint8Array(w * h);
  for (let i = 0; i < passable.length; i++) passable[i] = open((y + Math.floor(i / w)) * g.d.width + x + (i % w)) ? 1 : 0;
  return { width: w, height: h, passable, moveCost: new Uint8Array(w * h).fill(1), minMoveCost: 1 };
}

function toLocal(g: Board, { x, y, w }: Box, tile: TileIndex): number {
  return (Math.floor(tile / g.d.width) - y) * w + (tile % g.d.width) - x;
}

function toMap(g: Board, { x, y, w }: Box, local: number): TileIndex {
  return (y + Math.floor(local / w)) * g.d.width + x + (local % w);
}

/**
 * Way to the nearest of the goals, or null. Empty = already there. `avoid` = tiles it must not step on. Over the ground
 * outside it leads only from there, when no goal is on the deck, or when there is no way over the deck; in a raid nobody
 * goes out.
 */
export function route(g: Board, o: Otter, goals: readonly TileIndex[], mode: PathMode, avoid?: ReadonlySet<TileIndex>): TileIndex[] | null {
  if (goals.includes(at(g, o))) return [];
  const on = goals.filter((t) => !offDeck(g, t));
  if (offDeck(g, at(g, o)) || on.length === 0) return wayTo(g, o, goals, on, mode, true, avoid);
  // One that is cut off from all of them need not search the deck, and one that is kept in finds outside only what it found inside.
  const overDeck = cutFrom(g, o, on) ? null : wayTo(g, o, goals, on, mode, false, avoid);
  return overDeck ?? (mayCross(g, o) && !keptIn(g, o, mode) ? wayTo(g, o, goals, on, mode, true, avoid) : null);
}

/** Is there no way over the deck to any of them, not even through locked doors, because all are where the generator is and it is not? */
function cutFrom(g: Board, o: Otter, goals: readonly TileIndex[]): boolean {
  return isCutOff(g, at(g, o)) && goals.every((t) => mainDeck(g).floor.has(t));
}

/** The same with the ground outside or without it; `on` = the goals that are on the deck. */
function wayTo(g: Board, o: Otter, goals: readonly TileIndex[], on: readonly TileIndex[], mode: PathMode, out: boolean, avoid?: ReadonlySet<TileIndex>): TileIndex[] | null {
  const outside = offDeck(g, at(g, o));
  const box = walkBox(g, out);
  const to = on.length > 0 ? on : outside || g.b.raid === null ? goals.filter((t) => covers(box, t, g.d.width)) : [];
  if (to.length === 0) return null;
  const open = passes(g, o, mode, out);
  const grid = gridOf(g, box, avoid ? (t) => open(t) && !avoid.has(t) : open);
  const path = findPathToAny(grid, toLocal(g, box, at(g, o)), to.map((t) => toLocal(g, box, t)));
  return path.length === 0 ? null : path.map((t) => toMap(g, box, t));
}

/**
 * Can one in gear be sent there? To where the generator is from everywhere; to a part that is cut off only over the deck,
 * and not when the machine is about to leave: outside nobody fights, so it would turn round on the ground.
 */
export function canFollow(g: Board, o: Otter, tile: TileIndex): boolean {
  if (isCutOff(g, tile) && (g.b.travel.leaving || offDeck(g, at(g, o)))) return false;
  const way = route(g, o, [tile], 'ordered');
  return way !== null && (!isCutOff(g, tile) || !way.some((t) => offDeck(g, t)));
}

/** Is the tile in this part of the map? */
export function covers({ x, y, w, h }: Box, tile: TileIndex, width: number): boolean {
  const lx = (tile % width) - x;
  const ly = Math.floor(tile / width) - y;
  return lx >= 0 && ly >= 0 && lx < w && ly < h;
}

/** The nearest of the goals it can reach (one it stands on counts), or -1. */
export function nearest(g: Board, o: Otter, goals: readonly TileIndex[]): TileIndex {
  const path = goals.length === 0 ? null : route(g, o, goals, 'auto');
  if (path === null) return -1;
  return path.length === 0 ? at(g, o) : (path[path.length - 1] as TileIndex);
}

/**
 * The first of these deck tiles, in their order, that `route` finds a way to, or -1. Mostly that is the very first; when it
 * is not, one look at everything the otter can reach answers for all others: one that is shut in asks this in every tick.
 */
export function firstInReach(g: Board, o: Otter, tiles: readonly TileIndex[]): TileIndex {
  const [best, ...others] = tiles;
  if (best === undefined) return -1;
  if (route(g, o, [best], 'auto') !== null) return best;
  if (others.length === 0) return -1;
  const out = offDeck(g, at(g, o));
  const near = costsFrom(g, o, 'auto', out);
  const far = !out && mayCross(g, o) ? costsFrom(g, o, 'auto', true) : null;
  return others.find((t) => near.of(t) < FAR || (far !== null && far.of(t) < FAR)) ?? -1;
}

/** Sets out for the next tile on the way to `goal`; stands still when there is none. */
export function stepAlong(g: Battle, o: Otter, goal: TileIndex, mode: PathMode, avoid?: ReadonlySet<TileIndex>): void {
  const next = route(g, o, [goal], mode, avoid)?.[0];
  const step = next === undefined ? undefined : stepOffsets(g.d.width).find((s) => at(g, o) + s.offset === next);
  if (next === undefined || !step) return halt(o);
  // Nobody steps off the machine at the wrong time, whatever it is after; one that lies outside is fetched at any time.
  if (offDeck(g, next) && !offDeck(g, at(g, o)) && !(mayCross(g, o) || (o.care && g.b.travel.phase === 'anchored'))) return halt(o);
  openDoor(g, next);
  stride(o, step.dx, step.dy, step.cost);
}

// ------------------------------------------------------------------------------------------------
// How far everything is
// ------------------------------------------------------------------------------------------------

/** Walking cost from an otter to every deck tile and the ground around, by the rules of its routes. */
export interface Reach {
  of(tile: TileIndex): number;
}

/**
 * When the machine is about to leave, nobody sets out for a part from which it would be called back at once, but to fetch
 * somebody. The ground outside is looked at only when somebody asks for it, or for floor that no way over the deck leads
 * to: that is a lot more tiles.
 */
export function reachOf(g: Board, o: Otter, mode: PathMode = 'auto'): Reach {
  const outside = offDeck(g, at(g, o));
  const near = outside ? null : costsFrom(g, o, mode, false);
  const stays = g.b.travel.leaving && o.care?.kind !== 'carry';
  let far: Reach | null = null;
  return {
    of(tile) {
      if (stays && isCutOff(g, tile)) return FAR;
      if (near && !offDeck(g, tile)) {
        const cost = near.of(tile);
        if (cost < FAR || !otterFloor(g, tile, 'ordered') || !mayCross(g, o)) return cost;
      } else if (near && g.b.raid) return FAR;
      return (far ??= costsFrom(g, o, mode, true)).of(tile);
    },
  };
}

function costsFrom(g: Board, o: Otter, mode: PathMode, out: boolean): Reach {
  const box = walkBox(g, out);
  const { x, y, w, h } = box;
  const { width } = g.d;
  const cost = new Int32Array(w * h).fill(FAR);
  const may = passes(g, o, mode, out);
  const known = new Int8Array(w * h);
  const open = (lx: number, ly: number): boolean => {
    if (lx < 0 || ly < 0 || lx >= w || ly >= h) return false;
    const i = ly * w + lx;
    if (known[i] === 0) known[i] = may((y + ly) * width + x + lx) ? 1 : -1;
    return known[i] === 1;
  };
  const queue = [(o.y - y) * w + o.x - x];
  cost[queue[0] as number] = 0;
  for (const from of queue) {
    const fx = from % w;
    const fy = Math.floor(from / w);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx === 0 && dy === 0) || !open(fx + dx, fy + dy)) continue;
        const diagonal = dx !== 0 && dy !== 0;
        if (diagonal && (!open(fx + dx, fy) || !open(fx, fy + dy))) continue;
        const next = (fy + dy) * w + fx + dx;
        const c = (cost[from] as number) + (diagonal ? DIAGONAL_STEP : STRAIGHT_STEP);
        if (c >= (cost[next] as number)) continue;
        cost[next] = c;
        queue.push(next);
      }
    }
  }
  return { of: (tile) => (covers(box, tile, width) ? (cost[toLocal(g, box, tile)] as number) : FAR) };
}

export interface Spot {
  tile: TileIndex;
  cost: number;
}

/** A wall or a door that stands: nobody reaches through it. */
function solid(g: Board, tile: TileIndex): boolean {
  return g.map.base[String(tile)]?.wrecked === false;
}

/** Is the way of the arms free of walls and doors? */
function armsReach(g: Board, from: TileIndex, to: TileIndex): boolean {
  const { width } = g.d;
  const dx = (to % width) - (from % width);
  const dy = Math.floor(to / width) - Math.floor(from / width);
  const [sx, sy] = [Math.sign(dx), Math.sign(dy)];
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= 1) return dx === 0 || dy === 0 || !solid(g, from + dx) || !solid(g, from + dy * width);
  // Two tiles away: over one of the tiles between them.
  const over = [from + sy * width + sx, ...(Math.abs(dx) === 2 && Math.abs(dy) < 2 ? [from + sx] : []), ...(Math.abs(dy) === 2 && Math.abs(dx) < 2 ? [from + sy * width] : [])];
  return over.some((t) => !solid(g, t) && armsReach(g, from, t) && armsReach(g, t, to));
}

/** Work on walls and doors, planned ones too, on what hangs before them, and on a new module beyond them: a corner is built past its neighbours. */
function onWalls(g: Board, tile: TileIndex): boolean {
  if (offDeck(g, tile)) return g.b.jobs.some((j) => j.layer === 'deck' && jobTiles(g, j).includes(tile));
  return g.map.base[String(tile)] !== undefined || g.b.jobs.some((j) => j.tile === tile && (j.layer !== 'object' || isHung(g, j)));
}

/**
 * Where to stand to reach any of `tiles`: on one of them or next to it, or one tile farther when furniture or other
 * plans take all of those. Nobody takes goods through a wall, or works on the machine from outside.
 */
export function approach(g: Board, reach: Reach, tiles: readonly TileIndex[], stand: (t: TileIndex) => boolean, farther = true): Spot | null {
  const { width } = g.d;
  for (let ring = 1; ring <= g.cfg.work.reachTiles; ring++) {
    let best: Spot | null = null;
    for (const t of tiles) {
      const free = onWalls(g, t);
      const ground = offDeck(g, t);
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          const tile = t + dy * width + dx;
          if (!ground && offDeck(g, tile)) continue;
          const cost = reach.of(tile);
          if (cost >= FAR || !stand(tile)) continue;
          if ((!best || cost < best.cost || (cost === best.cost && tile < best.tile)) && (free || armsReach(g, tile, t))) best = { tile, cost };
        }
      }
    }
    if (best) return best;
  }
  // Beside the block of a large gun the arms reach over it: a wall behind it has no other side to be worked from.
  if (!farther) return null;
  const over = tiles.flatMap((t) => (onWalls(g, t) && !offDeck(g, t) ? blocksBeside(g, t) : []));
  return over.length > 0 ? approach(g, reach, over, stand, false) : null;
}

/** The tiles of the large guns, or of their wrecks, whose blocks touch this tile, at a corner too. */
function blocksBeside(g: Board, tile: TileIndex): TileIndex[] {
  const { width } = g.d;
  const near = (t: TileIndex): boolean => Math.abs((t % width) - (tile % width)) <= 1 && Math.abs(Math.floor(t / width) - Math.floor(tile / width)) <= 1;
  return Object.entries(g.map.mount).flatMap(([key, m]) => {
    const block = mountTiles(g, m.def, Number(key));
    return block.length > 1 && block.some(near) ? block : [];
  });
}

/** Tiles a place takes up. */
export function placeTiles(g: Board, place: Place): TileIndex[] {
  if (place.at === 'tile') return [place.id];
  if (place.at === 'job') {
    const j = g.b.jobs.find((x) => x.id === place.id);
    return j ? siteTiles(g, j) : [];
  }
  if (place.at === 'mount') return mountTiles(g, g.map.mount[String(place.id)]?.def ?? '', place.id);
  const o = g.d.objects.get(place.id);
  if (!o) return [];
  // What hangs on the hull is reached at its wall.
  return objectDef(g.cfg, o).onHull ? [o.tile] : footprint(objectDef(g.cfg, o), o.tile, o.turned, g.d.width);
}

/**
 * Where the otter goes to pick up or put down at a place, or -1. One that brings its own machine what it needs goes
 * where it can stay and work, not to a tile that a plan will close.
 */
export function spotFor(g: Board, o: Otter, place: Place): TileIndex {
  const reach = reachOf(g, o);
  const tiles = placeTiles(g, place);
  if (place.at === 'object' && place.id === o.device) {
    const shut = closingTiles(g);
    const others = claimed(g, o);
    const seat = closest(reach, seatsOf(g, place.id), (t) => mayStay(g, t) && !shut.has(t) && !others.has(t));
    if (seat) return seat.tile;
  }
  // A turret is loaded from inside, from the floor beside its wall [ops 2026-12-26, for testing].
  return approach(g, reach, tiles, place.at === 'mount' ? (t) => mayLoad(g, t) : () => true)?.tile ?? -1;
}

/** Floor on which an otter stands to load a turret. */
export function mayLoad(g: Board, t: TileIndex): boolean {
  return g.d.inside[t] === 1 && mayStay(g, t);
}

/** Floor to stand and work on: no door, and open to otters that walk by themselves. */
export function mayStay(g: Board, t: TileIndex): boolean {
  return otterFloor(g, t, 'auto') && !g.map.base[String(t)];
}

/** Tiles beside a thing of several tiles, from which it is worked. */
export function sidesOf(g: Board, tiles: readonly TileIndex[]): TileIndex[] {
  return tiles.flatMap((t) => FOUR.map(([dx, dy]) => t + dy * g.d.width + dx)).filter((t) => !tiles.includes(t));
}

/** Where an otter stands to work at a machine: before its front, or on any side of one that has none. */
export function seatsOf(g: Board, id: number): TileIndex[] {
  const o = g.d.objects.get(id);
  if (!o) return [];
  const front = frontOf(objectDef(g.cfg, o), o, g.d.width);
  return front ? [front.tile] : sidesOf(g, placeTiles(g, { at: 'object', id }));
}

/** The nearest of the tiles where one may stand, or null. */
export function closest(reach: Reach, tiles: readonly TileIndex[], stand: (t: TileIndex) => boolean): Spot | null {
  let best: Spot | null = null;
  for (const t of tiles) {
    const cost = reach.of(t);
    if (cost < (best?.cost ?? FAR) && stand(t)) best = { tile: t, cost };
  }
  return best;
}

// ------------------------------------------------------------------------------------------------
// Who stands where
// ------------------------------------------------------------------------------------------------

/** Tiles that plans will close: nobody stops there to work, or two builders could wait for each other for good. */
export function closingTiles(g: Board): Set<TileIndex> {
  return new Set(g.b.jobs.filter((j) => jobCloses(g, j)).flatMap((j) => jobTiles(g, j)));
}

/** Tiles other otters stand on for good or are heading for: no two stop on the same one. Those that only pass their time make room, so theirs count only with `idle`. */
export function claimed(g: Board, o: Otter, idle = false): Set<TileIndex> {
  const out = new Set<TileIndex>();
  for (const other of g.b.otters) {
    if (other === o || (other.idle && !idle)) continue;
    if (other.order >= 0) out.add(other.order);
    if (other.post >= 0) out.add(other.post);
    if (other.down || other.asleep || (other.order < 0 && other.post < 0)) out.add(at(g, other));
  }
  return out;
}
