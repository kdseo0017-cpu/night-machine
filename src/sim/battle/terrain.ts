/**
 * The ground: tall rocks worked out from the seed and the coordinates alone, on an endless strip. The machine stands
 * on fixed map tiles; what lies on a map tile depends on how far it has travelled. Nothing of it is saved.
 */
import type { BattleConfig } from '../../config';
import { bindRng, hashString } from '../../core/rng';
import type { BattleState } from './types';

/** Whole tiles travelled so far. */
export function travelled(b: BattleState): number {
  return Math.floor(b.travel.gone / 1000);
}

/** Rock tiles of one square of ground, as offsets inside it (row by row). They never leave their square. */
export function rocksOfSquare(cfg: BattleConfig, seed: number, squareX: number, squareY: number): number[] {
  const { square, chance, minTiles, maxTiles } = cfg.rocks;
  const rng = bindRng({}, (seed ^ hashString(`${squareX},${squareY}`)) >>> 0, 'terrain');
  if (!rng.chance(chance)) return [];
  let x = rng.int(0, square - 1);
  let y = rng.int(0, square - 1);
  const out: number[] = [];
  for (let n = rng.int(minTiles, maxTiles); n > 0; n--) {
    const at = y * square + x;
    if (!out.includes(at)) out.push(at);
    const turn = rng.int(0, 3);
    x = Math.max(0, Math.min(square - 1, x + (turn === 0 ? 1 : turn === 1 ? -1 : 0)));
    y = Math.max(0, Math.min(square - 1, y + (turn === 2 ? 1 : turn === 3 ? -1 : 0)));
  }
  return out;
}

/** The lane the machine drives along, and the clearance beside it. */
export function inLane(cfg: BattleConfig, b: BattleState, y: number): boolean {
  return y >= b.deck.y - cfg.rocks.clearance && y < b.deck.y + b.deck.size + cfg.rocks.clearance;
}

/** Calls `visit` for every rock on the map as the ground lies now. */
export function eachRock(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, visit: (x: number, y: number) => void): void {
  const { square } = cfg.rocks;
  const gone = travelled(b);
  for (let sy = 0; sy * square < height; sy++) {
    for (let sx = Math.floor(gone / square); sx * square < gone + width; sx++) {
      for (const at of rocksOfSquare(cfg, seed, sx, sy)) {
        const x = sx * square + (at % square) - gone;
        const y = sy * square + Math.floor(at / square);
        if (x >= 0 && x < width && y < height && !inLane(cfg, b, y)) visit(x, y);
      }
    }
  }
}

/** Is there a rock on this map tile? Slow and independent of the derived data, for checks. */
export function rockAt(cfg: BattleConfig, seed: number, b: BattleState, x: number, y: number): boolean {
  if (inLane(cfg, b, y)) return false;
  const { square } = cfg.rocks;
  const gx = x + travelled(b);
  return rocksOfSquare(cfg, seed, Math.floor(gx / square), Math.floor(y / square)).includes((y % square) * square + (gx % square));
}
