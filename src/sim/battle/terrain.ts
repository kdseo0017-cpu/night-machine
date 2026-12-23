/**
 * The ground: rocks, ore veins and fields of shale, worked out from the seed and the coordinates alone, on an endless
 * strip. The machine stands on fixed map tiles; what lies on a map tile depends on how far it has travelled. Only what
 * otters have dug is saved (`BattleState.land`).
 */
import type { BattleConfig, ScatterDef } from '../../config';
import { bindRng, hashString, type Rng } from '../../core/rng';
import type { TileIndex } from '../map/types';
import type { BattleState } from './types';

/** Whole tiles travelled so far. */
export function travelled(b: BattleState): number {
  return Math.floor(b.travel.gone / 1000);
}

/** The key under which the state keeps a tile of ground, wherever the machine is by now: numbers, so that they always come in the same order. */
export function groundKey(b: BattleState, tile: TileIndex, width: number, height: number): number {
  return ((tile % width) + travelled(b)) * height + Math.floor(tile / width);
}

/** The map tile where a piece of ground lies now, or -1 when it is off the map. */
export function tileOfGround(b: BattleState, key: number, width: number, height: number): TileIndex {
  const x = Math.floor(key / height) - travelled(b);
  return x < 0 || x >= width ? -1 : (key % height) * width + x;
}

function groundRng(seed: number, where: string, stream: string): Rng {
  return bindRng({}, (seed ^ hashString(where)) >>> 0, stream);
}

/** Tiles of the group in one square of ground, as offsets inside it (row by row). They never leave their square. */
export function groupOfSquare(kind: ScatterDef, seed: number, squareX: number, squareY: number): number[] {
  const { square, chance, minTiles, maxTiles } = kind;
  const rng = groundRng(seed, `${squareX},${squareY}`, `land.${kind.def}`);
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

interface Laid {
  /** World column and map row. */
  x: number;
  y: number;
  def: string;
}

/** The groups that every stretch of the way has: each has its part of the stretch to itself, two tiles deep, on either side. */
export function leastOfStretch(cfg: BattleConfig, seed: number, stretch: number): Laid[] {
  const { every, from, to, groups } = cfg.land.least;
  const { margin, size } = cfg.deck;
  const rng = groundRng(seed, `${stretch}`, 'land.least');
  const part = Math.floor(every / groups.length);
  const out: Laid[] = [];
  groups.forEach(({ def, tiles }, i) => {
    const wide = Math.ceil(tiles / 2);
    const x = stretch * every + i * part + rng.int(0, part - wide);
    const away = rng.int(from, to - 1);
    const above = rng.chance(0.5);
    for (let n = 0; n < tiles; n++) {
      const d = away + (n % 2);
      out.push({ x: x + Math.floor(n / 2), y: above ? margin - d : margin + size - 1 + d, def });
    }
  });
  return out;
}

export interface Field {
  /** World column and map row of its middle, doubled so that they are whole numbers. */
  midX: number;
  midY: number;
  long: number;
  half: number;
}

/** The field of shale in one stretch of the way, or null before the first. Some of it always lies in the lane. */
export function fieldOfStretch(cfg: BattleConfig, seed: number, stretch: number): Field | null {
  const { every, lead, long, half, aside } = cfg.land.fields;
  if (stretch < 1) return null;
  const rng = groundRng(seed, `${stretch}`, 'land.fields');
  const tiles = rng.int(long.from, long.to);
  const x = stretch * every + rng.int(lead, every - tiles);
  return { midX: 2 * x + tiles - 1, midY: 2 * (cfg.deck.margin + rng.int(-aside, aside)) + cfg.deck.size - 1, long: tiles, half: rng.int(half.from, half.to) };
}

/** Is a tile of the world part of the field? Fields are oblong with round corners. */
function inField(f: Field, x: number, y: number): boolean {
  const dx = (2 * x - f.midX) / f.long;
  const dy = (2 * y - f.midY) / (2 * f.half + 1);
  return dx * dx * dx * dx + dy * dy * dy * dy <= 1;
}

/** The lane the machine drives along, and the clearance beside it. */
export function inLane(cfg: BattleConfig, b: BattleState, y: number): boolean {
  return y >= b.lane.from - cfg.land.clearance && y < b.lane.to + cfg.land.clearance;
}

/** Calls `visit` for everything that stands on the map as the ground lies now, dug out or not. The last call for a tile counts. */
function eachLaid(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, visit: (x: number, y: number, def: string) => void): void {
  const gone = travelled(b);
  const lay = (x: number, y: number, def: string): void => {
    if (x >= 0 && x < width && y >= 0 && y < height && !inLane(cfg, b, y)) visit(x, y, def);
  };
  for (const kind of cfg.land.scatter) {
    const { square } = kind;
    for (let sy = 0; sy * square < height; sy++) {
      for (let sx = Math.floor(gone / square); sx * square < gone + width; sx++) {
        for (const at of groupOfSquare(kind, seed, sx, sy)) lay(sx * square + (at % square) - gone, sy * square + Math.floor(at / square), kind.def);
      }
    }
  }
  const { every } = cfg.land.least;
  for (let n = Math.floor(gone / every); n * every < gone + width; n++) for (const g of leastOfStretch(cfg, seed, n)) lay(g.x - gone, g.y, g.def);
}

/** Calls `visit` for every rock and vein on the map as the ground lies now. */
export function eachStanding(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, visit: (tile: TileIndex, def: string) => void): void {
  const { left } = b.land;
  const dug = new Set<TileIndex>();
  for (const key of Object.keys(left)) if (left[key] === 0) dug.add(tileOfGround(b, Number(key), width, height));
  eachLaid(cfg, seed, b, width, height, (x, y, def) => {
    if (!dug.has(y * width + x)) visit(y * width + x, def);
  });
}

/** Calls `visit` for every tile of a field of shale on the map as the ground lies now. */
export function eachFieldTile(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, visit: (tile: TileIndex) => void): void {
  const { every } = cfg.land.fields;
  const gone = travelled(b);
  for (let n = Math.floor(gone / every); n * every < gone + width; n++) {
    const f = fieldOfStretch(cfg, seed, n);
    if (!f) continue;
    const x0 = Math.max(0, (f.midX - f.long + 1) / 2 - gone);
    const y0 = Math.max(0, f.midY / 2 - f.half);
    for (let y = y0; y <= f.midY / 2 + f.half && y < height; y++) for (let x = x0; x < x0 + f.long && x < width; x++) if (inField(f, x + gone, y)) visit(y * width + x);
  }
}

/** What stands on this map tile: the id of its terrain, or ''. Slow and independent of the derived data, for checks. */
export function standingAt(cfg: BattleConfig, seed: number, b: BattleState, tile: TileIndex, width: number, height: number): string {
  const y = Math.floor(tile / width);
  if (inLane(cfg, b, y) || b.land.left[String(groundKey(b, tile, width, height))] === 0) return '';
  const gx = (tile % width) + travelled(b);
  const least = leastOfStretch(cfg, seed, Math.floor(gx / cfg.land.least.every)).filter((g) => g.x === gx && g.y === y);
  if (least.length > 0) return least[least.length - 1]?.def ?? '';
  const there = cfg.land.scatter.filter((kind) => groupOfSquare(kind, seed, Math.floor(gx / kind.square), Math.floor(y / kind.square)).includes((y % kind.square) * kind.square + (gx % kind.square)));
  return there[there.length - 1]?.def ?? '';
}
