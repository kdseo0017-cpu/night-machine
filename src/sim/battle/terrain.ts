/**
 * The ground: rocks, ore veins and fields of shale, worked out from the seed and the coordinates alone, without an end in
 * any direction. The machine stands on fixed map tiles; what lies on a map tile depends on where it has driven to. Only
 * what otters have dug and the machine has crushed is saved (`BattleState.land`).
 */
import type { BattleConfig, ScatterDef } from '../../config';
import { bindRng, hashString, type Rng } from '../../core/rng';
import type { TileIndex } from '../map/types';
import type { BattleState } from './types';

/** The key under which the state keeps a tile of ground, wherever the machine is by now: `x,y`, counted from the map's corner at the start. */
export function groundKey(b: BattleState, tile: TileIndex, width: number): string {
  return `${(tile % width) + b.travel.x},${Math.floor(tile / width) + b.travel.y}`;
}

/** The map tile where a piece of ground lies now, or -1 when it is off the map. */
export function tileOfGround(b: BattleState, key: string, width: number, height: number): TileIndex {
  const [gx, gy] = key.split(',').map(Number) as [number, number];
  const x = gx - b.travel.x;
  const y = gy - b.travel.y;
  return x < 0 || x >= width || y < 0 || y >= height ? -1 : y * width + x;
}

function groundRng(seed: number, where: string, stream: string): Rng {
  return bindRng({}, (seed ^ hashString(where)) >>> 0, stream);
}

/** Tiles of the group in one square of ground, as offsets inside it (row by row). They never leave their square. */
export function groupOfSquare(kind: ScatterDef, seed: number, squareX: number, squareY: number): number[] {
  const { square, chance, minTiles, maxTiles } = kind;
  const rng = groundRng(seed, `${squareX},${squareY}`, `land.${kind.def}.${square}`);
  if (!rng.chance(chance)) return [];
  let x = rng.int(0, square - 1);
  let y = rng.int(0, square - 1);
  const out: number[] = [];
  for (const n = rng.int(minTiles, maxTiles); ; ) {
    const at = y * square + x;
    if (!out.includes(at)) out.push(at);
    if (out.length >= n) return out;
    const turn = rng.int(0, 3);
    x = Math.max(0, Math.min(square - 1, x + (turn === 0 ? 1 : turn === 1 ? -1 : 0)));
    y = Math.max(0, Math.min(square - 1, y + (turn === 2 ? 1 : turn === 3 ? -1 : 0)));
  }
}

export interface Field {
  /** Its middle on the ground, doubled so that it is a whole number. */
  midX: number;
  midY: number;
  /** Tiles from edge to edge. */
  w: number;
  h: number;
}

/** The field of shale in one square of ground, lying along or across, or null where the run begins. */
export function fieldOfSquare(cfg: BattleConfig, seed: number, squareX: number, squareY: number): Field | null {
  const { square, free, long, half } = cfg.land.fields;
  const { margin, size } = cfg.deck;
  const rng = groundRng(seed, `${squareX},${squareY}`, 'land.fields');
  const along = rng.int(long.from, long.to);
  const across = 2 * rng.int(half.from, half.to) + 1;
  const [w, h] = rng.chance(0.5) ? [along, across] : [across, along];
  const x = squareX * square + rng.int(0, square - w);
  const y = squareY * square + rng.int(0, square - h);
  const near = (from: number, tiles: number): boolean => from < margin + size + free && from + tiles > margin - free;
  return near(x, w) && near(y, h) ? null : { midX: 2 * x + w - 1, midY: 2 * y + h - 1, w, h };
}

/** Is a tile of the ground part of the field? Fields are oblong with round corners. */
export function inField(f: Field, x: number, y: number): boolean {
  const dx = (2 * x - f.midX) / f.w;
  const dy = (2 * y - f.midY) / f.h;
  return dx * dx * dx * dx + dy * dy * dy * dy <= 1;
}

/** The key under which the state keeps what was pumped out of the field in a square of ground: `sx,sy`. */
export function fieldKey(cfg: BattleConfig, x: number, y: number): string {
  const { square } = cfg.land.fields;
  return `${Math.floor(x / square)},${Math.floor(y / square)}`;
}

/** Pieces of shale still in the field in a square of ground, whether there is one or not. */
export function leftInField(cfg: BattleConfig, b: BattleState, key: string): number {
  return cfg.growth.fieldHolds - (b.land.pumped[key] ?? 0);
}

/** The same as a share of the whole, 0-1, for a tile of the ground. */
export function fieldShare(cfg: BattleConfig, b: BattleState, x: number, y: number): number {
  return Math.max(0, leftInField(cfg, b, fieldKey(cfg, x, y))) / cfg.growth.fieldHolds;
}

/** Does a tile of the ground lie on a field that still gives something? */
export function richAt(cfg: BattleConfig, seed: number, b: BattleState, x: number, y: number): boolean {
  if (leftInField(cfg, b, fieldKey(cfg, x, y)) <= 0) return false;
  const { square } = cfg.land.fields;
  const f = fieldOfSquare(cfg, seed, Math.floor(x / square), Math.floor(y / square));
  return f !== null && inField(f, x, y);
}

/** A part of the map, from its first tile to the one after its last. */
export interface Part {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Calls `visit` for every rock and vein in a part of the map as the ground lies now. */
export function eachStandingIn(cfg: BattleConfig, seed: number, b: BattleState, width: number, part: Part, visit: (tile: TileIndex, def: string) => void): void {
  const { x: ox, y: oy } = b.travel;
  // Where two groups meet the later kind counts.
  const there = new Map<TileIndex, string>();
  for (const kind of cfg.land.scatter) {
    const { square } = kind;
    for (let sy = Math.floor((part.y0 + oy) / square); sy * square < part.y1 + oy; sy++) {
      for (let sx = Math.floor((part.x0 + ox) / square); sx * square < part.x1 + ox; sx++) {
        for (const at of groupOfSquare(kind, seed, sx, sy)) {
          const x = sx * square + (at % square) - ox;
          const y = sy * square + Math.floor(at / square) - oy;
          if (x >= part.x0 && x < part.x1 && y >= part.y0 && y < part.y1) there.set(y * width + x, kind.def);
        }
      }
    }
  }
  for (const [tile, def] of there) if (b.land.left[groundKey(b, tile, width)] !== 0) visit(tile, def);
}

/** Calls `visit` for every rock and vein on the map as the ground lies now, also for a vein the machine stands on. */
export function eachStanding(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, visit: (tile: TileIndex, def: string) => void): void {
  eachStandingIn(cfg, seed, b, width, { x0: 0, y0: 0, x1: width, y1: height }, visit);
}

/**
 * Whatever stands up from the ground is crushed where the machine is and within its clearance, for good; it gives nothing.
 * Returns the map tiles. Veins lie flush, and nothing happens to them.
 */
export function crush(cfg: BattleConfig, seed: number, b: BattleState, width: number): TileIndex[] {
  const { clearance } = cfg.land;
  const out: TileIndex[] = [];
  for (const m of [b.deck, ...b.joined]) {
    eachStandingIn(cfg, seed, b, width, { x0: m.x - clearance, y0: m.y - clearance, x1: m.x + b.deck.size + clearance, y1: m.y + b.deck.size + clearance }, (tile, def) => {
      if (!cfg.terrain[def]?.blocksMove) return;
      b.land.left[groundKey(b, tile, width)] = 0;
      out.push(tile);
    });
  }
  return out;
}

/** The fields of shale that lie on the map now, or on another stretch of ground that begins at `ox, oy`. */
export function fieldsOnMap(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, { x: ox, y: oy }: { x: number; y: number } = b.travel): Field[] {
  const { square } = cfg.land.fields;
  const out: Field[] = [];
  for (let sy = Math.floor(oy / square); sy * square < oy + height; sy++) {
    for (let sx = Math.floor(ox / square); sx * square < ox + width; sx++) {
      const f = fieldOfSquare(cfg, seed, sx, sy);
      if (f) out.push(f);
    }
  }
  return out;
}

/** Squares of ground around the machine that are searched for a field; there is one in nearly every square. */
const FAR = 12;

/** The field nearest to a part of the map (from edge to edge) that still holds something, on the map or beyond it. */
export function nearestField(cfg: BattleConfig, seed: number, b: BattleState, box: { x: number; y: number; w: number; h: number }): Field | null {
  const { square } = cfg.land.fields;
  const x = box.x + b.travel.x;
  const y = box.y + b.travel.y;
  const midX = Math.floor((x + box.w / 2) / square);
  const midY = Math.floor((y + box.h / 2) / square);
  const gap = (from: number, tiles: number, from2: number, tiles2: number): number => Math.max(0, from2 - from - tiles, from - from2 - tiles2);
  let best: Field | null = null;
  let least = Number.POSITIVE_INFINITY;
  // Ring by ring; what lies further out than the best so far cannot be nearer.
  for (let ring = 0; ring <= FAR && (ring - 1) * square - Math.max(box.w, box.h) <= least; ring++) {
    for (let sy = midY - ring; sy <= midY + ring; sy++) {
      for (let sx = midX - ring; sx <= midX + ring; sx++) {
        if (Math.max(Math.abs(sx - midX), Math.abs(sy - midY)) !== ring || leftInField(cfg, b, `${sx},${sy}`) <= 0) continue;
        const f = fieldOfSquare(cfg, seed, sx, sy);
        if (!f) continue;
        const far = Math.hypot(gap(x, box.w, (f.midX - f.w + 1) / 2, f.w), gap(y, box.h, (f.midY - f.h + 1) / 2, f.h));
        if (far < least) [best, least] = [f, far];
      }
    }
  }
  return best;
}

/** Calls `visit` for every tile of a field of shale on the map as the ground lies now. */
export function eachFieldTile(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, visit: (tile: TileIndex) => void): void {
  const { x: ox, y: oy } = b.travel;
  for (const f of fieldsOnMap(cfg, seed, b, width, height)) {
    const x0 = (f.midX - f.w + 1) / 2 - ox;
    const y0 = (f.midY - f.h + 1) / 2 - oy;
    for (let y = Math.max(0, y0); y < y0 + f.h && y < height; y++) for (let x = Math.max(0, x0); x < x0 + f.w && x < width; x++) if (inField(f, x + ox, y + oy)) visit(y * width + x);
  }
}

/** What stands on this map tile: the id of its terrain, or ''. Slow and independent of the derived data, for checks. */
export function standingAt(cfg: BattleConfig, seed: number, b: BattleState, tile: TileIndex, width: number): string {
  if (b.land.left[groundKey(b, tile, width)] === 0) return '';
  const gx = (tile % width) + b.travel.x;
  const gy = Math.floor(tile / width) + b.travel.y;
  const there = cfg.land.scatter.filter(({ square, ...kind }) => {
    const [sx, sy] = [Math.floor(gx / square), Math.floor(gy / square)];
    return groupOfSquare({ square, ...kind }, seed, sx, sy).includes((gy - sy * square) * square + gx - sx * square);
  });
  return there[there.length - 1]?.def ?? '';
}
