/**
 * The bunker on the ground from which an otter calls, and the monsters around it (docs/design/raids-screen.md, 6): where it
 * lies, how near the machine comes to it, and what stands in the way there. What happens around it: ./rescue.ts.
 */
import type { BattleConfig } from '../../config';
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { modulesOf, type Box, type Modules } from './derive';
import type { BattleState, Ground, Travel } from './types';

/** The rectangle of a bunker, by ground or by map as its corner is. */
export function bunkerBox(cfg: BattleConfig, { x, y }: Ground): Box {
  return { x, y, w: cfg.rescue.bunker.w, h: cfg.rescue.bunker.h };
}

export function grown({ x, y, w, h }: Box, by: number): Box {
  return { x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by };
}

/** The ground on which its monsters stand. */
export function guardBox(cfg: BattleConfig, at: Ground): Box {
  return grown(bunkerBox(cfg, at), cfg.rescue.guards.around);
}

/** The tile before its door. */
export function doorOf(cfg: BattleConfig, { x, y }: Ground): Ground {
  const { w, h } = cfg.rescue.bunker;
  return { x: x + (w >> 1), y: y + h };
}

export function inBox({ x, y, w, h }: Box, tx: number, ty: number): boolean {
  return tx >= x && ty >= y && tx < x + w && ty < y + h;
}

/** Tiles of free ground between two rectangles, squared and in a straight line: 0 = they touch or overlap. */
export function gap2(p: Box, q: Box): number {
  const dx = Math.max(0, q.x - p.x - p.w, p.x - q.x - q.w);
  const dy = Math.max(0, q.y - p.y - p.h, p.y - q.y - q.h);
  return dx * dx + dy * dy;
}

/** The same from the nearest module of the machine to a rectangle on the ground, with the machine where it is or at another place. */
export function hullGap2(b: Modules & { travel: Pick<Travel, 'x' | 'y'> }, to: Box, { x, y }: Ground = b.travel): number {
  const { size } = b.deck;
  return Math.min(...modulesOf(b).map((m) => gap2({ x: m.x + x, y: m.y + y, w: size, h: size }, to)));
}

/** Every bunker there is on the ground, the one that calls first. */
export function bunkersOf({ rescue: { signal, empty } }: BattleState): Ground[] {
  return signal ? [signal, ...empty] : empty;
}

/** Calls `visit` for every tile of a bunker on the map as the ground lies now, under the machine too. */
export function eachBunkerTile(cfg: BattleConfig, b: BattleState, width: number, height: number, visit: (tile: TileIndex) => void): void {
  for (const at of bunkersOf(b)) {
    const box = bunkerBox(cfg, { x: at.x - b.travel.x, y: at.y - b.travel.y });
    for (let y = Math.max(0, box.y); y < Math.min(height, box.y + box.h); y++) for (let x = Math.max(0, box.x); x < Math.min(width, box.x + box.w); x++) visit(y * width + x);
  }
}

/** Do monsters stand so near to this tile that nobody goes there to dig? */
export function isGuarded({ b, cfg, d }: Board, tile: TileIndex): boolean {
  const { signal } = b.rescue;
  if (signal?.phase !== 'calls') return false;
  const own = { x: (tile % d.width) + b.travel.x, y: Math.floor(tile / d.width) + b.travel.y, w: 1, h: 1 };
  return gap2(own, bunkerBox(cfg, signal)) < cfg.rescue.guards.near ** 2;
}

/** Would a module here (its first map tile) come nearer to the monsters around a bunker than the machine may? */
export function reachesGuards({ b, cfg, d }: Board, tile: TileIndex): boolean {
  const { signal } = b.rescue;
  if (signal?.phase !== 'calls') return false;
  const own = { x: (tile % d.width) + b.travel.x, y: Math.floor(tile / d.width) + b.travel.y, w: b.deck.size, h: b.deck.size };
  return gap2(own, guardBox(cfg, signal)) < cfg.rescue.guards.near ** 2;
}

/**
 * May the machine not drive from one place to the next one? It keeps its distance to the monsters around a bunker that
 * calls, and does not crush one with an otter in it. Where it is too near already it may still drive away.
 */
export function shutsOff({ b, cfg }: Pick<Board, 'b' | 'cfg'>, from: Ground, to: Ground): boolean {
  const { signal } = b.rescue;
  if (!signal) return false;
  const calls = signal.phase === 'calls';
  const box = calls ? guardBox(cfg, signal) : bunkerBox(cfg, signal);
  const least = calls ? cfg.rescue.guards.near : cfg.land.clearance + 1;
  const then = hullGap2(b, box, to);
  return then < least ** 2 && then < hullGap2(b, box, from);
}
