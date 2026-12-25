/** The great iron lodes (docs/OPEN_QUESTIONS.md, B3-G26): where they lie, and digging one out. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../../config';
import type { TileIndex } from '../map/types';
import { readBattle, type Board } from './battle';
import { inDigReach, isMarked, leftIn, patchOf } from './outside';
import { crush, eachFieldTile, eachLodeTile, eachStanding, fieldOfSquare, inField, leftInLode, lodeOfSquare, nearestLode, nothingKnown, standingAt, type Lode } from './terrain';
import { bench, HOUSE, setAll, type Bench } from './testHelpers';
import type { BattleState } from './types';

const B = battleConfig.battle;
const { lodes, fields } = B.land;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const W = B.deck.size + 2 * B.deck.margin;
const GROUND = B.terrain[lodes.def]!;
const stateAt = (x: number, y: number): BattleState => ({ deck: { x: B.deck.margin, y: B.deck.margin, size: B.deck.size }, joined: [], travel: { x, y }, land: { left: {}, marked: {}, heaps: {}, pumped: {} } }) as unknown as BattleState;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
/** Every lode in some squares around the start. */
function* some(seeds: number, around = 2): Generator<{ seed: number; sx: number; sy: number; lode: Lode }> {
  for (let seed = 1; seed <= seeds; seed++) for (let sy = -around; sy <= around; sy++) for (let sx = -around; sx <= around; sx++) {
    const lode = lodeOfSquare(B, seed, sx, sy);
    if (lode) yield { seed, sx, sy, lode };
  }
}

describe('where a great lode lies', () => {
  it('is what was asked for [ops for the director, 2026-12-25, for testing]', () => {
    expect([lodes.square, lodes.free, lodes.minTiles, lodes.maxTiles, GROUND.item, GROUND.amount, GROUND.perHour]).toEqual([110, 35, 16, 24, 'ore', 45, 25]);
    expect([GROUND.blocksMove, GROUND.blocksSight]).toEqual([false, false]);
  });

  it('is one bent band of joined tiles inside its own square of ground, in nearly every square', () => {
    let n = 0;
    let boxes = 0;
    for (const { sx, sy, lode } of some(20)) {
      n++;
      expect(lode.tiles.length >= lodes.minTiles && lode.tiles.length <= lodes.maxTiles).toBe(true);
      const key = (x: number, y: number): string => `${x},${y}`;
      const all = new Set(lode.tiles.map((t) => key(t.x, t.y)));
      expect(all.size).toBe(lode.tiles.length);
      const seen = [lode.tiles[0]!];
      const known = new Set([key(seen[0]!.x, seen[0]!.y)]);
      for (const t of seen) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const [x, y] = [t.x + dx, t.y + dy];
        if (all.has(key(x, y)) && !known.has(key(x, y))) seen.push({ x, y }), known.add(key(x, y));
      }
      expect(seen.length).toBe(lode.tiles.length);
      expect([lode.x, lode.x + lode.w - 1].map((x) => Math.floor(x / lodes.square))).toEqual([sx, sx]);
      expect([lode.y, lode.y + lode.h - 1].map((y) => Math.floor(y / lodes.square))).toEqual([sy, sy]);
      if (lode.w * lode.h <= lode.tiles.length) boxes++;
    }
    expect(n).toBeGreaterThan(0.95 * 20 * 25);
    expect(boxes).toBe(0); // no rectangle
  });

  it('is never near the start, so that the first one is always one to drive to, and never on a field of shale', () => {
    const { margin, size } = B.deck;
    // Further off than otters go to dig.
    expect(lodes.free).toBeGreaterThan(B.land.digTiles);
    for (const { seed, lode } of some(200, 1)) {
      for (const t of lode.tiles) {
        for (const m of [{ x: 0, y: 0 }, ...B.start.modules]) {
          const off = (at: number, from: number): number => Math.max(margin + from - at, at - margin - from - size + 1, 0);
          expect(Math.max(off(t.x, m.x), off(t.y, m.y))).toBeGreaterThan(lodes.free);
        }
        const f = fieldOfSquare(B, seed, Math.floor(t.x / fields.square), Math.floor(t.y / fields.square));
        expect(f !== null && inField(f, t.x, t.y)).toBe(false);
      }
    }
  });

  it('moves nothing else on the ground, and is seen the same from everywhere', () => {
    // So far from the start that none fits: the ground without them.
    const without: BattleConfig = { ...B, land: { ...B.land, lodes: { ...lodes, free: 1e6 } } };
    let tiles = 0;
    for (const { seed, lode } of some(3, 1)) {
      const all = (cfg: BattleConfig, b: BattleState): Map<TileIndex, string> => {
        const out = new Map<TileIndex, string>();
        eachStanding(cfg, seed, b, W, W, (t, def) => out.set(t, def));
        return out;
      };
      const b = stateAt(lode.x - 40, lode.y - 40);
      const [there, bare] = [all(B, b), all(without, b)];
      for (let t = 0; t < W * W; t++) {
        const def = there.get(t);
        if (def === lodes.def) tiles++;
        else expect(def).toBe(bare.get(t));
        if (def === lodes.def || t % 41 === 0) expect(standingAt(B, seed, b, t, W)).toBe(def ?? '');
      }
      for (const t of lode.tiles) expect(there.get((t.y - b.travel.y) * W + t.x - b.travel.x)).toBe(lodes.def);
    }
    expect(tiles).toBeGreaterThan(0);
  });

  it('the nearest one that still holds something is found', () => {
    for (const { seed, lode } of some(4, 1)) {
      const b = stateAt(lode.x - 60, lode.y - 25);
      const box = { x: B.deck.margin, y: B.deck.margin, w: B.deck.size, h: B.deck.size };
      const [x, y] = [box.x + b.travel.x, box.y + b.travel.y];
      const gap = (from: number, long: number, a: number, n: number): number => Math.max(0, a - from - long, from - a - n);
      const far = (l: Lode): number => Math.hypot(gap(x, box.w, l.x, l.w), gap(y, box.h, l.y, l.h));
      const least = (but: Lode | null): number => Math.min(...[...some(1, 5)].map((q) => lodeOfSquare(B, seed, q.sx, q.sy)).filter((l): l is Lode => l !== null && !(but && l.x === but.x && l.y === but.y)).map(far));
      const first = nearestLode(B, seed, b, box)!;
      expect(far(first)).toBe(least(null));
      expect(leftInLode(B, b, first)).toBe(first.tiles.length * GROUND.amount);
      for (const t of first.tiles) b.land.left[`${t.x},${t.y}`] = 0;
      expect(leftInLode(B, b, first)).toBe(0);
      expect(far(nearestLode(B, seed, b, box)!)).toBe(least(first));
    }
  });
});

describe('digging a great lode', () => {
  /** A bench that stands beside a lode, work just begun; every otter only digs. */
  function beside(over: Partial<BattleConfig> = {}): { t: Bench; lode: Lode; tiles: TileIndex[] } {
    const t = bench(1, { era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, goods: { preservedMeal: 15 }, crops: [] }, ...over });
    const { b } = t;
    const cfg = t.config.battle;
    const lode = nearestLode(cfg, 1, b, board(t).d.box)!;
    b.travel.x = lode.x - b.deck.x - Math.floor((b.deck.size - lode.w) / 2);
    b.travel.y = lode.y - b.deck.y - b.deck.size - 5;
    crush(cfg, 1, b, board(t).d.width);
    t.sim.dropDerived(t.world);
    for (const o of b.otters) for (const c of Object.keys(o.marks) as (keyof typeof o.marks)[]) o.marks[c] = c === 'mining' ? 'first' : 'never';
    setAll(t, { hunger: 100, rest: 100 });
    const { width } = board(t).d;
    return { t, lode, tiles: lode.tiles.map((q) => (q.y - b.travel.y) * width + q.x - b.travel.x).sort((p, q) => p - q) };
  }

  it('one click means all of it, and the otters spread over it', () => {
    const { t, tiles } = beside();
    const g = board(t);
    expect([...patchOf(g, tiles[3]!)].sort((p, q) => p - q)).toEqual(tiles);
    expect(tiles.every((x) => inDigReach(g, x))).toBe(true);
    t.step({ type: 'dig.mark', tiles: patchOf(g, tiles[0]!), on: true });
    expect(tiles.every((x) => isMarked(board(t), x))).toBe(true);
    const at = (): number[] => t.b.otters.flatMap((o) => (o.dig && tiles.includes(o.dig.tile) ? [o.dig.tile] : []));
    t.until(() => at().length >= 2, 2 * HOUR);
    expect(new Set(at()).size).toBe(at().length);
  });

  it('is still one thing when a trench cuts it in two', () => {
    const { t, lode, tiles } = beside();
    const middle = lode.x + (lode.w >> 1);
    for (const q of lode.tiles) if (Math.abs(q.x - middle) <= 1) t.b.land.left[`${q.x},${q.y}`] = 0;
    t.sim.dropDerived(t.world);
    const g = board(t);
    const rest = tiles.filter((x) => leftIn(g, x) > 0);
    expect(rest.length > 0 && rest.length < tiles.length).toBe(true);
    for (const x of [rest[0]!, rest[rest.length - 1]!]) expect([...patchOf(g, x)].sort((p, q) => p - q)).toEqual(rest);
  });

  it('gives all its ore and leaves plain ground, of which only the picture still knows', () => {
    const small = { ...B, terrain: { ...B.terrain, [lodes.def]: { ...GROUND, amount: 3 } } };
    const { t, tiles } = beside({ terrain: small.terrain });
    const two = tiles.slice(0, 2);
    t.step({ type: 'dig.mark', tiles: two, on: true });
    t.until(() => two.every((x) => leftIn(board(t), x) === 0), 12 * HOUR);
    const { d } = board(t);
    expect(t.b.dug.ore).toBe(2 * 3);
    expect(two.map((x) => d.land[x])).toEqual([0, 0]);
    expect(tiles.every((x) => d.lode[x] === 1)).toBe(true);
  });

  it('the machine drives over one and takes nothing from it', () => {
    const { t, lode } = beside();
    const { b } = t;
    b.travel.x = lode.x - b.deck.x - 1;
    b.travel.y = lode.y - b.deck.y - 1;
    const { width } = board(t).d;
    crush(t.config.battle, 1, b, width);
    expect(leftInLode(t.config.battle, b, lode)).toBe(lode.tiles.length * GROUND.amount);
    let under = 0;
    eachLodeTile(t.config.battle, 1, b, width, { x0: b.deck.x, y0: b.deck.y, x1: b.deck.x + b.deck.size, y1: b.deck.y + b.deck.size }, () => under++);
    expect(under).toBeGreaterThan(0);
  });
});

describe('what is remembered of the ground', () => {
  it('is the same as what is worked out anew, step after step and also far away', () => {
    const known = nothingKnown();
    const all = (x: number, y: number, remember: boolean): unknown => {
      const b = stateAt(x, y);
      const out: unknown[] = [];
      const k = remember ? known : undefined;
      eachStanding(B, 5, b, W, W, (t, def) => out.push([t, def]), k);
      eachLodeTile(B, 5, b, W, { x0: 0, y0: 0, x1: W, y1: W }, (t) => out.push(t), k);
      eachFieldTile(B, 5, b, W, W, (t) => out.push(t), k);
      out.push(crush(B, 5, b, W, k), b.land.left);
      return out;
    };
    // So far that more squares pass than are kept, and back again.
    for (const x of [0, 1, 2, 40, 41, ...Array.from({ length: 30 }, (_, i) => (i + 1) * W), 1, 0]) expect(all(x, -x, true)).toEqual(all(x, -x, false));
    expect(known.groups.every((m) => m.size > 0)).toBe(true);
  });
});
