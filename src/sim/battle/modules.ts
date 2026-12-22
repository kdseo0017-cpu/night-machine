/**
 * Further modules (docs/design/work-goods-building.md, 10): where one may be joined, what joining it changes, and when
 * walls and doors have closed it. Until then it lies open: monsters walk on it, and the walls at the joint stay the hull.
 */
import type { CommandResult } from '../../core/types';
import { setBuildable } from '../map/edit';
import { inBounds } from '../map/tiles';
import type { TileIndex } from '../map/types';
import type { Battle, Board } from './battle';
import { FOUR, isOuterTile } from './derive';
import { fuelTicks, readFuel } from './devices';
import { orderModule } from './jobs';
import { moduleTiles } from './placement';

/** Why no module can be joined with its top-left tile here, or null. */
export function moduleProblem(g: Board, tile: TileIndex): string | null {
  const { b, d, map } = g;
  const { size } = b.deck;
  if (b.jobs.some((j) => j.layer === 'deck')) return 'occupied';
  if (1 + b.joined.length >= g.cfg.day.module.most) return 'tier';
  if (b.travel.phase !== 'anchored') return 'notAnchored';
  const x = tile % d.width;
  const y = Math.floor(tile / d.width);
  if (!inBounds(map, tile) || x + size > d.width || y + size > d.height) return 'noJoint';
  const tiles = moduleTiles(g, tile);
  if (!tiles.some((t) => FOUR.some(([dx, dy]) => d.deck[t + dy * d.width + dx] === 1))) return 'noJoint';
  if (tiles.some((t) => d.deck[t] === 1)) return 'overlap';
  const { clearance } = g.cfg.rocks;
  for (let ty = Math.max(0, y - clearance); ty < Math.min(d.height, y + size + clearance); ty++) {
    for (let tx = Math.max(0, x - clearance); tx < Math.min(d.width, x + size + clearance); tx++) if (d.rock[ty * d.width + tx] === 1) return 'rock';
  }
  return null;
}

export function placeModule(g: Battle, tile: TileIndex): CommandResult {
  const problem = moduleProblem(g, tile);
  if (problem) return { ok: false, reason: problem };
  orderModule(g, tile);
  return { ok: true };
}

/** The deck grows by a module. Called when its job is done. */
export function joinModule(g: Battle, tile: TileIndex): void {
  const { b, d, map } = g;
  const before = readFuel(g).store;
  const piece = fuelTicks(g);
  setBuildable(map, g.ctx.derived.map, moduleTiles(g, tile), true);
  b.joined.push({ x: tile % d.width, y: Math.floor(tile / d.width), closed: false });
  b.objectsRev++;
  // What is left of the piece in the fire stays the same share of it.
  b.fuel.burnt = Math.floor((b.fuel.burnt * fuelTicks(g)) / piece);
  g.ctx.emit({ type: 'module.joined', before, after: readFuel(g).store });
}

/** A module that walls and doors close all around belongs to the inside from now on, whatever falls later. */
export function shutModules(g: Battle): void {
  const { b, map } = g;
  for (const [index, m] of b.joined.entries()) {
    if (m.closed) continue;
    const then = { ...b, joined: b.joined.map((x) => (x === m ? { ...x, closed: true } : x)) };
    const { size } = b.deck;
    let whole = true;
    // The rim of the hull as it would be: every tile of it needs a wall or door that stands.
    for (const part of [{ x: b.deck.x, y: b.deck.y }, ...then.joined.filter((x) => x.closed)]) {
      for (let y = part.y; y < part.y + size; y++) {
        for (let x = part.x; x < part.x + size; x++) {
          const t = y * map.width + x;
          if (isOuterTile(then, map.width, t) && map.base[String(t)]?.wrecked !== false) whole = false;
        }
      }
    }
    if (!whole) continue;
    m.closed = true;
    b.objectsRev++;
    g.ctx.emit({ type: 'module.closed', index });
  }
}
