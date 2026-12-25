/**
 * Further modules (docs/design/work-goods-building.md, 10): where one may be joined, what joining it changes, and when
 * walls and doors have closed it. Until then it lies open: monsters walk on it, and the walls at the joint stay the hull.
 */
import type { CommandResult } from '../../core/types';
import { placeBuilding, setBuildable } from '../map/edit';
import { inBounds } from '../map/tiles';
import type { TileIndex } from '../map/types';
import { edited, type Battle, type Board } from './battle';
import { reachesGuards } from './bunker';
import { FOUR, enclosedBy, footprint, isOuterTile, objectDef } from './derive';
import { fuelTicks, readFuel } from './devices';
import type { Joined } from './types';
import { lift, putDown } from './goods';
import { hangAgain, hungOn } from './rig';
import { leaveWork, lookAgain, orderModule } from './jobs';
import { leaveEnclosed, unmarkUnder } from './outside';
import { flood, moduleTiles, moduleWalls, otterFloor, replacedBy, rockNear } from './placement';
import { capReason, moduleCap } from './tier';

/** Why no module can be joined with its top-left tile here, or null. */
export function moduleProblem(g: Board, tile: TileIndex): string | null {
  const { b, d, map } = g;
  const { size } = b.deck;
  // One at a time; another place for it that touches the old one takes the place of that plan.
  const plan = b.jobs.find((j) => j.layer === 'deck');
  if (plan?.tile === tile) return 'unchanged';
  if (plan && replacedBy(g, 'deck', moduleTiles(g, tile)).length === 0) return 'occupied';
  if (1 + b.joined.length >= moduleCap(g)) return capReason(g);
  if (b.travel.phase !== 'anchored') return 'notAnchored';
  if (!inBounds(map, tile) || (tile % d.width) + size > d.width || Math.floor(tile / d.width) + size > d.height) return 'noJoint';
  const tiles = moduleTiles(g, tile);
  if (!tiles.some((t) => FOUR.some(([dx, dy]) => d.deck[t + dy * d.width + dx] === 1))) return 'noJoint';
  if (tiles.some((t) => d.deck[t] === 1)) return 'overlap';
  if (reachesGuards(g, tile)) return 'guards';
  return rockNear(g, tile) ? 'rock' : null;
}

export function placeModule(g: Battle, tile: TileIndex): CommandResult {
  const problem = moduleProblem(g, tile);
  if (problem) return { ok: false, reason: problem };
  orderModule(g, tile);
  return { ok: true };
}

/** Ground that a module at this place would close in, with what is closed in already: nobody gets there or out of there. */
export function enclosedWith(g: Board, tile: TileIndex): TileIndex[] {
  const { width } = g.d;
  return enclosedBy({ deck: g.b.deck, joined: [...g.b.joined, { x: tile % width, y: Math.floor(tile / width), closed: false }] }, width);
}

/**
 * Would there be a way from the generator to the ground outside with a module at this place? `door` = the wall tile of it
 * that is a door, or -1.
 */
export function wayOutWith(g: Board, tile: TileIndex, door: TileIndex): boolean {
  const { d } = g;
  const heart = g.b.objects.find((x) => objectDef(g.cfg, x).fuelStore);
  if (!heart) return true;
  const part = new Set(moduleTiles(g, tile));
  const walls = new Set(moduleWalls(g, tile).filter((t) => t !== door));
  const lost = enclosedWith(g, tile);
  const open = (t: TileIndex): boolean => (part.has(t) ? !walls.has(t) : d.deck[t] === 1 && otterFloor(g, t, 'ordered'));
  const foot = footprint(objectDef(g.cfg, heart), heart.tile, heart.turned, d.width);
  const from = foot.flatMap((t) => FOUR.map(([dx, dy]) => t + dy * d.width + dx)).filter(open);
  return [...flood(d.width, from, open)].some((t) => FOUR.some(([dx, dy]) => {
    const n = t + dy * d.width + dx;
    return d.deck[n] !== 1 && !part.has(n) && d.ground[n] === 1 && !lost.includes(n);
  }));
}

/**
 * Where a module gets a door instead of a wall: in the middle of its outer side, the one across from the joint, and only
 * if it would leave the machine without a way out. Where a rig goes that the module drives from its place, the door is the
 * tile beside it. Else -1.
 */
export function moduleDoor(g: Board, tile: TileIndex): TileIndex {
  if (wayOutWith(g, tile, -1)) return -1;
  const { width } = g.d;
  const last = g.b.deck.size - 1;
  const half = Math.floor(last / 2);
  const walls = moduleWalls(g, tile);
  const sides = FOUR.map(([dx, dy]) => ({ dx, dy, middle: tile + (half + dy * half) * width + half + dx * half }));
  // Across from a side that is joined first.
  const joined = ({ dx, dy }: { dx: number; dy: number }): boolean => Array.from({ length: last + 1 }, (_, i) => tile + (dx === 0 ? (dy > 0 ? last : 0) * width + i : i * width + (dx > 0 ? last : 0))).some((t) => g.d.deck[t + dy * width + dx] === 1);
  const hung = hangAgain(g, tile, -1).map((x) => x.tile);
  const across = sides.filter(({ dx, dy }) => joined({ dx: -dx, dy: -dy }));
  return [...across, ...sides].map(({ dx, middle }) => (hung.includes(middle) ? middle + (dx === 0 ? 1 : width) : middle)).find((t) => walls.includes(t) && wayOutWith(g, tile, t)) ?? -1;
}

/** The deck grows by a module, with walls wherever nothing joins it; the walls at the joint stay. Called when its job is done. */
export function joinModule(g: Battle, tile: TileIndex): void {
  const { b, d, map } = g;
  const before = readFuel(g).store;
  const piece = fuelTicks(g);
  const walls = moduleWalls(g, tile);
  const door = moduleDoor(g, tile);
  const hung = hangAgain(g, tile, door);
  // What lay on the ground there comes aboard.
  const found = moduleTiles(g, tile).map((t) => ({ t, pile: lift(g, t) }));
  setBuildable(map, g.ctx.derived.map, moduleTiles(g, tile), true);
  for (const t of walls) placeBuilding(map, g.config, g.ctx.derived.map, t, t === door ? g.cfg.day.module.door : g.cfg.day.module.wall);
  b.joined.push({ x: tile % d.width, y: Math.floor(tile / d.width), closed: false });
  b.objectsRev++;
  for (const { o, tile: to } of hung) {
    // The order to take it down goes along.
    const down = b.jobs.find((j) => j.kind === 'demolish' && j.layer === 'object' && j.tile === o.tile);
    const worker = down && b.otters.find((x) => x.id === down.otter);
    if (worker) leaveWork(g, worker);
    if (down) down.tile = to;
    lookAgain(g, o);
    o.tile = to;
  }
  edited(g);
  unmarkUnder(g);
  leaveEnclosed(g);
  for (const { t, pile } of found) putDown(g, t, pile.goods, pile.fresh);
  // What is left of the piece in the fire stays the same share of it, and one that was begun is not begun again.
  if (b.fuel.burnt > 0) b.fuel.burnt = Math.max(1, Math.floor((b.fuel.burnt * fuelTicks(g)) / piece));
  g.ctx.emit({ type: 'module.joined', before, after: readFuel(g).store });
}

/** Modules that walls and doors close all around belong to the inside from now on, whatever falls later. */
export function shutModules(g: Battle, quiet = false): void {
  const { b, map } = g;
  const last = b.deck.size - 1;
  /** Is there a place on the rim of these modules, the hull as it would be, without a wall or door that stands? */
  const gap = (hull: readonly Joined[]): boolean => {
    const then = { ...b, joined: b.joined.map((m) => ({ ...m, closed: hull.includes(m) })) };
    // The new part first: the first gap is the answer.
    return [...hull, b.deck].some((part) => {
      for (let y = 0; y <= last; y++) {
        for (let x = 0; x <= last; x += y === 0 || y === last ? 1 : last) {
          const t = (part.y + y) * map.width + part.x + x;
          if (map.base[String(t)]?.wrecked !== false && isOuterTile(then, map.width, t)) return true;
        }
      }
      return false;
    });
  };
  const open = b.joined.filter((m) => !m.closed);
  if (open.length === 0) return;
  const closed = b.joined.filter((m) => m.closed);
  // Each by itself, or all that lie open together when they have no wall between them.
  const shut = open.find((m) => !gap([m, ...closed])) ?? (open.length > 1 && !gap([...open, ...closed]) ? open : undefined);
  if (!shut) return;
  for (const m of Array.isArray(shut) ? shut : [shut]) {
    m.closed = true;
    if (!quiet) g.ctx.emit({ type: 'module.closed', index: b.joined.indexOf(m) });
  }
  b.objectsRev++;
  shutModules(g, quiet);
}
