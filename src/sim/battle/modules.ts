/**
 * Further modules (docs/design/work-goods-building.md, 10): where one may be joined, what joining it changes, and when
 * walls and doors have closed it. Until then it lies open: monsters walk on it, and the walls at the joint stay the hull.
 */
import type { CommandResult } from '../../core/types';
import { placeBuilding, setBuildable } from '../map/edit';
import { inBounds } from '../map/tiles';
import type { TileIndex } from '../map/types';
import { edited, type Battle, type Board } from './battle';
import { FOUR, isOuterTile } from './derive';
import { fuelTicks, readFuel } from './devices';
import { lift, putDown } from './goods';
import { hangAgain, hungOn } from './rig';
import { orderModule } from './jobs';
import { moduleTiles, moduleWalls, rockNear } from './placement';

/** Why no module can be joined with its top-left tile here, or null. */
export function moduleProblem(g: Board, tile: TileIndex): string | null {
  const { b, d, map } = g;
  const { size } = b.deck;
  if (b.jobs.some((j) => j.layer === 'deck')) return 'occupied';
  if (1 + b.joined.length >= g.cfg.day.module.most) return 'tier';
  if (b.travel.phase !== 'anchored') return 'notAnchored';
  if (!inBounds(map, tile) || (tile % d.width) + size > d.width || Math.floor(tile / d.width) + size > d.height) return 'noJoint';
  const tiles = moduleTiles(g, tile);
  if (!tiles.some((t) => FOUR.some(([dx, dy]) => d.deck[t + dy * d.width + dx] === 1))) return 'noJoint';
  if (tiles.some((t) => d.deck[t] === 1)) return 'overlap';
  return rockNear(g, tile) ? 'rock' : null;
}

export function placeModule(g: Battle, tile: TileIndex): CommandResult {
  const problem = moduleProblem(g, tile);
  if (problem) return { ok: false, reason: problem };
  orderModule(g, tile);
  return { ok: true };
}

/** The deck grows by a module, with walls wherever nothing joins it; the walls at the joint stay. Called when its job is done. */
export function joinModule(g: Battle, tile: TileIndex): void {
  const { b, d, map } = g;
  const before = readFuel(g).store;
  const piece = fuelTicks(g);
  const walls = moduleWalls(g, tile);
  const hung = hungOn(g);
  // What lay on the ground there comes aboard.
  const found = moduleTiles(g, tile).map((t) => ({ t, pile: lift(g, t) }));
  setBuildable(map, g.ctx.derived.map, moduleTiles(g, tile), true);
  for (const t of walls) placeBuilding(map, g.config, g.ctx.derived.map, t, g.cfg.day.module.wall);
  b.joined.push({ x: tile % d.width, y: Math.floor(tile / d.width), closed: false });
  b.objectsRev++;
  hangAgain(g, hung);
  edited(g);
  for (const { t, pile } of found) putDown(g, t, pile.goods, pile.fresh);
  // What is left of the piece in the fire stays the same share of it.
  b.fuel.burnt = Math.floor((b.fuel.burnt * fuelTicks(g)) / piece);
  g.ctx.emit({ type: 'module.joined', before, after: readFuel(g).store });
}

/** A module that walls and doors close all around belongs to the inside from now on, whatever falls later. */
export function shutModules(g: Battle, quiet = false): void {
  const { b, map } = g;
  for (const [index, m] of b.joined.entries()) {
    if (m.closed) continue;
    const then = { ...b, joined: b.joined.map((x) => (x === m ? { ...x, closed: true } : x)) };
    const last = b.deck.size - 1;
    // The rim of the hull as it would be: every tile of it needs a wall or door that stands.
    const gap = (part: { x: number; y: number }): boolean => {
      for (let y = 0; y <= last; y++) {
        for (let x = 0; x <= last; x += y === 0 || y === last ? 1 : last) {
          const t = (part.y + y) * map.width + part.x + x;
          if (map.base[String(t)]?.wrecked !== false && isOuterTile(then, map.width, t)) return true;
        }
      }
      return false;
    };
    // The new part first: the first gap is the answer.
    if ([m, ...then.joined.filter((x) => x.closed), b.deck].some(gap)) continue;
    m.closed = true;
    b.objectsRev++;
    if (!quiet) g.ctx.emit({ type: 'module.closed', index });
  }
}
