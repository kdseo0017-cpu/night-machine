/**
 * The ground: rocks, ore veins and fields of shale, worked out from the seed and the coordinates alone, without an end in
 * any direction. The machine stands on fixed map tiles; what lies on a map tile depends on where it has driven to. Only
 * what otters have dug and the machine has crushed is saved (`BattleState.land`).
 */
import type { BattleConfig, FieldDef, LodeDef, ScatterDef } from '../../config';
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

/**
 * What was worked out about squares of ground so far. It follows from the config, the seed and the square alone, so it
 * holds for good; the derived data keeps it, for the machine drives over the same squares step after step.
 */
export interface Known {
  fields: Map<string, Field | null>;
  lodes: Map<string, Lode | null>;
  /** For each kind of `land.scatter`. */
  groups: Map<string, readonly number[]>[];
}
export const nothingKnown = (): Known => ({ fields: new Map(), lodes: new Map(), groups: [] });

/** Squares kept of each sort, many times what lies on the map; beyond that it starts afresh. */
const KEPT = 2000;

function recall<T>(known: Map<string, T> | undefined, squareX: number, squareY: number, work: () => T): T {
  if (!known) return work();
  const key = `${squareX},${squareY}`;
  let found = known.get(key);
  if (found === undefined) {
    if (known.size >= KEPT) known.clear();
    known.set(key, (found = work()));
  }
  return found;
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

/** A round part of a field, on the ground: its middle and its radius, all doubled so that they are whole numbers. */
interface Round {
  x: number;
  y: number;
  r: number;
}
export interface Field {
  /** Its middle on the ground, doubled so that it is a whole number. The tile there belongs to it. */
  midX: number;
  midY: number;
  /** Tiles from edge to edge, as far from the middle on both sides as the further of the two. */
  w: number;
  h: number;
  /** It is made of these, */
  lobes: readonly Round[];
  /** but for these bays. */
  bays: readonly Round[];
}

/** The field of shale in one square of ground, lying along or across, or null where the run begins. */
export function fieldOfSquare(cfg: BattleConfig, seed: number, squareX: number, squareY: number): Field | null {
  const def = cfg.land.fields;
  const { square, free, long, half } = def;
  const { margin, size } = cfg.deck;
  const rng = groundRng(seed, `${squareX},${squareY}`, 'land.fields');
  const along = rng.int(long.from, long.to);
  const across = 2 * rng.int(half.from, half.to) + 1;
  const lying = rng.chance(0.5);
  const [w0, h0] = lying ? [along, across] : [across, along];
  const [x0, y0] = [rng.int(0, square - w0), rng.int(0, square - h0)];
  // Lengths are doubled from here on, and lie along (u) and across (v) from the middle.
  const { lobes, bays } = outline(def, groundRng(seed, `${squareX},${squareY}`, 'land.fields.outline'), along, across);
  const reach = (of: (c: { u: number; v: number; r: number }) => number, least: number): number => Math.max(least, ...lobes.map((c) => Math.abs(of(c)) + c.r));
  // In tiles, and as odd or even as before, so that the middle stays where it was.
  const grown = (tiles: number, doubled: number): number => tiles + 2 * Math.max(0, Math.ceil((doubled - tiles) / 2));
  const [longer, broader] = [grown(along, reach((c) => c.u, 0)), grown(across, reach((c) => c.v, 0))];
  const [w, h] = lying ? [longer, broader] : [broader, longer];
  // It never leaves its square.
  const inside = (from: number, was: number, tiles: number): number => Math.max(0, Math.min(square - tiles, from - (tiles - was) / 2));
  const x = squareX * square + inside(x0, w0, w);
  const y = squareY * square + inside(y0, h0, h);
  const near = (from: number, tiles: number): boolean => from < margin + size + free && from + tiles > margin - free;
  if (near(x, w) && near(y, h)) return null;
  const [midX, midY] = [2 * x + w - 1, 2 * y + h - 1];
  const laid = ({ u, v, r }: { u: number; v: number; r: number }): Round => (lying ? { x: midX + u, y: midY + v, r } : { x: midX + v, y: midY + u, r });
  return { midX, midY, w, h, lobes: lobes.map(laid), bays: bays.map(laid) };
}

/** Lobes and bays of a field that lies along u, around its middle; everything doubled. */
function outline(def: FieldDef, rng: Rng, along: number, across: number): Record<'lobes' | 'bays', { u: number; v: number; r: number }[]> {
  const between = (range: { from: number; to: number }): number => range.from + (range.to - range.from) * rng.next();
  const middle = (def.lobes - 1) / 2;
  const bow = 2 * def.bend * (2 * rng.next() - 1);
  const slant = def.bend * (2 * rng.next() - 1);
  const lobes = Array.from({ length: def.lobes }, (_, i) => {
    const t = (i - middle) / middle;
    // The one in the middle is a whole one: the middle of the field belongs to it.
    const r = Math.round(across * (t === 0 ? 1 : between(def.round)));
    return { u: Math.round(t * (along - r)), v: Math.round(bow * (t * t - 1 / 3) + slant * t), r };
  });
  const bays = Array.from({ length: rng.int(def.bays.from, def.bays.to) }, (_, i) => {
    // Never in the round of an end, where a bay would cut off the tip.
    const at = lobes[rng.int(1, def.lobes - 2)] as (typeof lobes)[number];
    const r = Math.round(2 * between(def.bay));
    // By turns in the one long side and in the other.
    const off = at.r + r - Math.round(2 * between(def.bite));
    return { u: at.u + rng.int(-4, 4), v: at.v + (i % 2 ? off : -off), r };
  });
  return { lobes, bays };
}

/** Is a tile of the ground part of the field? In whole numbers, so that every computer says the same. */
export function inField(f: Field, x: number, y: number): boolean {
  const within = (c: Round): boolean => (2 * x - c.x) ** 2 + (2 * y - c.y) ** 2 <= c.r * c.r;
  return f.lobes.some(within) && !f.bays.some(within);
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
export function richAt(cfg: BattleConfig, seed: number, b: BattleState, x: number, y: number, known?: Known): boolean {
  const key = fieldKey(cfg, x, y);
  if (leftInField(cfg, b, key) <= 0) return false;
  const { square } = cfg.land.fields;
  const [sx, sy] = [Math.floor(x / square), Math.floor(y / square)];
  const f = recall(known?.fields, sx, sy, () => fieldOfSquare(cfg, seed, sx, sy));
  return f !== null && inField(f, x, y);
}

/** A great lode of ore, on the ground. */
export interface Lode {
  /** The rectangle around it: its first tile, and tiles from edge to edge. */
  x: number;
  y: number;
  w: number;
  h: number;
  tiles: readonly { x: number; y: number }[];
}

/** The eight ways, each an eighth of a turn from the one before. */
const WAYS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;

/** A bent band, two tiles wide and here and there three, and a side arm off its middle: joined tiles around 0, 0. */
function band(def: LodeDef, rng: Rng): { x: number; y: number }[] {
  const n = rng.int(def.minTiles, def.maxTiles);
  const out: { x: number; y: number }[] = [];
  const has = (x: number, y: number): boolean => out.some((t) => t.x === x && t.y === y);
  const joins = (x: number, y: number): boolean => out.length === 0 || has(x + 1, y) || has(x - 1, y) || has(x, y + 1) || has(x, y - 1);
  const bend = rng.chance(0.5) ? 1 : 7;
  const spine: { x: number; y: number; way: number }[] = [];
  const arm = (from: { x: number; y: number }, first: number, until: number): void => {
    let { x, y } = from;
    let way = first;
    while (out.length < until) {
      const wide = rng.chance(def.wider) ? 3 : 2;
      // Twice, so that a corner that joins only by another one of these is not lost.
      for (let k = 0; k < 2 * wide * 2; k++) {
        const across = k % wide;
        const along = Math.floor(k / wide) % 2;
        const [tx, ty] = way % 4 === 0 ? [x + along, y + across] : [x + across, y + along];
        if (out.length < until && !has(tx, ty) && joins(tx, ty)) out.push({ x: tx, y: ty });
      }
      spine.push({ x, y, way });
      const turn = rng.next();
      way = (way + (turn < def.bends ? bend : turn < def.bends + def.strays ? 8 - bend : 0)) % 8;
      const [dx, dy] = WAYS[way] as readonly [number, number];
      x += dx;
      y += dy;
    }
  };
  arm({ x: 0, y: 0 }, rng.int(0, 7), Math.round(n * def.main));
  const off = spine[spine.length >> 1] as { x: number; y: number; way: number };
  // To the outer side of the bend, where the band leaves room for it, and past the band's own width first.
  const side = (off.way + (bend === 1 ? 6 : 2)) % 8;
  const [dx, dy] = WAYS[side] as readonly [number, number];
  arm({ x: off.x + dx, y: off.y + dy }, side, n);
  return out;
}

/** The great lode in one square of ground, or null where there was no room for one. */
export function lodeOfSquare(cfg: BattleConfig, seed: number, squareX: number, squareY: number): Lode | null {
  const { lodes: def, fields } = cfg.land;
  const { margin, size } = cfg.deck;
  const rng = groundRng(seed, `${squareX},${squareY}`, 'land.lodes');
  const parts = [{ x: 0, y: 0 }, ...cfg.start.modules];
  for (let i = 0; i < def.tries; i++) {
    const x0 = squareX * def.square + rng.int(def.margin, def.square - 1 - def.margin);
    const y0 = squareY * def.square + rng.int(def.margin, def.square - 1 - def.margin);
    const tiles = band(def, rng).map((t) => ({ x: x0 + t.x, y: y0 + t.y }));
    const x = Math.min(...tiles.map((t) => t.x));
    const y = Math.min(...tiles.map((t) => t.y));
    const w = Math.max(...tiles.map((t) => t.x)) + 1 - x;
    const h = Math.max(...tiles.map((t) => t.y)) + 1 - y;
    const near = (from: number, long: number, m: number): boolean => from < margin + m + size + def.free && from + long > margin + m - def.free;
    if (parts.some((m) => near(x, w, m.x) && near(y, h, m.y))) continue;
    const black: Field[] = [];
    for (let sy = Math.floor(y / fields.square); sy * fields.square < y + h; sy++) {
      for (let sx = Math.floor(x / fields.square); sx * fields.square < x + w; sx++) {
        const f = fieldOfSquare(cfg, seed, sx, sy);
        if (f) black.push(f);
      }
    }
    if (tiles.some((t) => black.some((f) => inField(f, t.x, t.y)))) continue;
    return { x, y, w, h, tiles };
  }
  return null;
}

/** Pieces of ore still in a lode. */
export function leftInLode(cfg: BattleConfig, b: BattleState, lode: Lode): number {
  const amount = cfg.terrain[cfg.land.lodes.def]?.amount ?? 0;
  return lode.tiles.reduce((sum, t) => sum + (b.land.left[`${t.x},${t.y}`] ?? amount), 0);
}

/** Calls `visit` for every tile of a great lode in a part of the map as the ground lies now, dug out or not. */
export function eachLodeTile(cfg: BattleConfig, seed: number, b: BattleState, width: number, part: Part, visit: (tile: TileIndex) => void, known?: Known): void {
  const { x: ox, y: oy } = b.travel;
  const { square } = cfg.land.lodes;
  for (let sy = Math.floor((part.y0 + oy) / square); sy * square < part.y1 + oy; sy++) {
    for (let sx = Math.floor((part.x0 + ox) / square); sx * square < part.x1 + ox; sx++) {
      for (const t of recall(known?.lodes, sx, sy, () => lodeOfSquare(cfg, seed, sx, sy))?.tiles ?? []) {
        const [x, y] = [t.x - ox, t.y - oy];
        if (x >= part.x0 && x < part.x1 && y >= part.y0 && y < part.y1) visit(y * width + x);
      }
    }
  }
}

/** A part of the map, from its first tile to the one after its last. */
export interface Part {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Calls `visit` for every rock and vein in a part of the map as the ground lies now. */
export function eachStandingIn(cfg: BattleConfig, seed: number, b: BattleState, width: number, part: Part, visit: (tile: TileIndex, def: string) => void, known?: Known): void {
  const { x: ox, y: oy } = b.travel;
  // Where two groups meet the later kind counts, and a great lode before all.
  const there = new Map<TileIndex, string>();
  for (const [i, kind] of cfg.land.scatter.entries()) {
    const { square } = kind;
    const groups = known && (known.groups[i] ??= new Map());
    for (let sy = Math.floor((part.y0 + oy) / square); sy * square < part.y1 + oy; sy++) {
      for (let sx = Math.floor((part.x0 + ox) / square); sx * square < part.x1 + ox; sx++) {
        for (const at of recall(groups, sx, sy, () => groupOfSquare(kind, seed, sx, sy))) {
          const x = sx * square + (at % square) - ox;
          const y = sy * square + Math.floor(at / square) - oy;
          if (x >= part.x0 && x < part.x1 && y >= part.y0 && y < part.y1) there.set(y * width + x, kind.def);
        }
      }
    }
  }
  eachLodeTile(cfg, seed, b, width, part, (tile) => there.set(tile, cfg.land.lodes.def), known);
  for (const [tile, def] of there) if (b.land.left[groundKey(b, tile, width)] !== 0) visit(tile, def);
}

/** Calls `visit` for every rock and vein on the map as the ground lies now, also for a vein the machine stands on. */
export function eachStanding(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, visit: (tile: TileIndex, def: string) => void, known?: Known): void {
  eachStandingIn(cfg, seed, b, width, { x0: 0, y0: 0, x1: width, y1: height }, visit, known);
}

/**
 * Whatever stands up from the ground is crushed where the machine is and within its clearance, for good; it gives nothing.
 * Returns the map tiles. Veins lie flush, and nothing happens to them.
 */
export function crush(cfg: BattleConfig, seed: number, b: BattleState, width: number, known?: Known): TileIndex[] {
  const out: TileIndex[] = [];
  eachTooNear(cfg, seed, b, width, (tile) => {
    b.land.left[groundKey(b, tile, width)] = 0;
    out.push(tile);
  }, known);
  return out;
}

/** Calls `visit` for whatever stands up from the ground where the machine is and within its clearance, once for each module that is so near. */
export function eachTooNear(cfg: BattleConfig, seed: number, b: BattleState, width: number, visit: (tile: TileIndex) => void, known?: Known): void {
  const { clearance } = cfg.land;
  for (const m of [b.deck, ...b.joined]) {
    eachStandingIn(cfg, seed, b, width, { x0: m.x - clearance, y0: m.y - clearance, x1: m.x + b.deck.size + clearance, y1: m.y + b.deck.size + clearance }, (tile, def) => {
      if (cfg.terrain[def]?.blocksMove) visit(tile);
    }, known);
  }
}

/** The fields of shale that lie on the map now, or on another stretch of ground that begins at `ox, oy`. */
export function fieldsOnMap(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, { x: ox, y: oy }: { x: number; y: number } = b.travel, known?: Known): Field[] {
  const { square } = cfg.land.fields;
  const out: Field[] = [];
  for (let sy = Math.floor(oy / square); sy * square < oy + height; sy++) {
    for (let sx = Math.floor(ox / square); sx * square < ox + width; sx++) {
      const f = recall(known?.fields, sx, sy, () => fieldOfSquare(cfg, seed, sx, sy));
      if (f) out.push(f);
    }
  }
  return out;
}

/** Squares of ground around the machine that are searched for a field or a lode; there is one in nearly every square. */
const FAR = 12;

/** Part of the map or of the ground: its first tile, and tiles from edge to edge. */
type Rect = { x: number; y: number; w: number; h: number };

/** What `find` gives for the squares of ground, the one nearest to a part of the map, on the map or beyond it. `farFrom` = tiles from a part of the ground to it. */
function nearestOf<T>(b: BattleState, box: Rect, square: number, find: (squareX: number, squareY: number) => T | null, farFrom: (part: Rect, found: T) => number): T | null {
  const x = box.x + b.travel.x;
  const y = box.y + b.travel.y;
  const midX = Math.floor((x + box.w / 2) / square);
  const midY = Math.floor((y + box.h / 2) / square);
  const part = { ...box, x, y };
  let best: T | null = null;
  let least = Number.POSITIVE_INFINITY;
  // Ring by ring; what lies further out than the best so far cannot be nearer.
  for (let ring = 0; ring <= FAR && (ring - 1) * square - Math.max(box.w, box.h) <= least; ring++) {
    for (let sy = midY - ring; sy <= midY + ring; sy++) {
      for (let sx = midX - ring; sx <= midX + ring; sx++) {
        const found = Math.max(Math.abs(sx - midX), Math.abs(sy - midY)) === ring ? find(sx, sy) : null;
        if (!found) continue;
        const far = farFrom(part, found);
        if (far < least) [best, least] = [found, far];
      }
    }
  }
  return best;
}

const gap = (from: number, tiles: number, from2: number, tiles2: number): number => Math.max(0, from2 - from - tiles, from - from2 - tiles2);

/** Tiles from a part of the ground to the nearest lobe of a field; that a bay may lie there does not count. */
function farToField(part: Rect, f: Field): number {
  return Math.min(...f.lobes.map((c) => Math.max(0, Math.hypot(gap(part.x, part.w, (c.x + 1) / 2, 0), gap(part.y, part.h, (c.y + 1) / 2, 0)) - c.r / 2)));
}

/** The field nearest to a part of the map that still holds something. */
export function nearestField(cfg: BattleConfig, seed: number, b: BattleState, box: Rect): Field | null {
  const find = (sx: number, sy: number): Field | null => (leftInField(cfg, b, `${sx},${sy}`) > 0 ? fieldOfSquare(cfg, seed, sx, sy) : null);
  return nearestOf(b, box, cfg.land.fields.square, find, farToField);
}

/** The great lode nearest to a part of the map that still holds something. */
export function nearestLode(cfg: BattleConfig, seed: number, b: BattleState, box: Rect): Lode | null {
  const find = (sx: number, sy: number): Lode | null => {
    const lode = lodeOfSquare(cfg, seed, sx, sy);
    return lode && leftInLode(cfg, b, lode) > 0 ? lode : null;
  };
  return nearestOf(b, box, cfg.land.lodes.square, find, (part, lode) => Math.hypot(gap(part.x, part.w, lode.x, lode.w), gap(part.y, part.h, lode.y, lode.h)));
}

/** Calls `visit` for every tile of a field of shale on the map as the ground lies now. */
export function eachFieldTile(cfg: BattleConfig, seed: number, b: BattleState, width: number, height: number, visit: (tile: TileIndex) => void, known?: Known): void {
  const { x: ox, y: oy } = b.travel;
  for (const f of fieldsOnMap(cfg, seed, b, width, height, b.travel, known)) {
    const x0 = (f.midX - f.w + 1) / 2 - ox;
    const y0 = (f.midY - f.h + 1) / 2 - oy;
    for (let y = Math.max(0, y0); y < y0 + f.h && y < height; y++) for (let x = Math.max(0, x0); x < x0 + f.w && x < width; x++) if (inField(f, x + ox, y + oy)) visit(y * width + x);
  }
}

/** What stands on this map tile: the id of its terrain, or ''. Slow and independent of the derived data, for checks. */
export function standingAt(cfg: BattleConfig, seed: number, b: BattleState, tile: TileIndex, width: number, known?: Known): string {
  if (b.land.left[groundKey(b, tile, width)] === 0) return '';
  const gx = (tile % width) + b.travel.x;
  const gy = Math.floor(tile / width) + b.travel.y;
  const { lodes } = cfg.land;
  const [lx, ly] = [Math.floor(gx / lodes.square), Math.floor(gy / lodes.square)];
  if (recall(known?.lodes, lx, ly, () => lodeOfSquare(cfg, seed, lx, ly))?.tiles.some((t) => t.x === gx && t.y === gy)) return lodes.def;
  const there = cfg.land.scatter.filter((kind, i) => {
    const { square } = kind;
    const [sx, sy] = [Math.floor(gx / square), Math.floor(gy / square)];
    return recall(known && (known.groups[i] ??= new Map()), sx, sy, () => groupOfSquare(kind, seed, sx, sy)).includes((gy - sy * square) * square + gx - sx * square);
  });
  return there[there.length - 1]?.def ?? '';
}
