/**
 * Ported from the old Pocket Rim repository (src/sim/pathfinding/pathfinding.test.ts at 77409c6): the tests
 * of the rules this game keeps (PTH-01~05, PTH-07, the minMoveCost shortcut and the frozen reference A*).
 * Diagonal steps (director decision 2026-12-20) were added on 2026-12-22; the oracles follow.
 * Dropped with the parts not ported: regions (PTH-06/10/11), the flow field (PTH-08), one-way moves (PTH-09),
 * and the tests tied to the old generated map and world.
 */
import { describe, expect, it } from 'vitest';
import { findPath, findPathToAny } from './pathfinding';
import type { PathGrid } from './types';
import { DIAGONAL_STEP, STRAIGHT_STEP } from './types';

// ---------------------------------------------------------------------------
// Test helpers (no implementation logic)
// ---------------------------------------------------------------------------

/** '.' cost 1, '2' cost 2, 'c' cost 0.5, '#' impassable. Arrays are frozen to catch mutation. */
function gridFrom(rows: readonly string[]): PathGrid {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const passable: boolean[] = [];
  const moveCost: number[] = [];
  for (const row of rows) {
    for (const ch of row) {
      passable.push(ch !== '#');
      moveCost.push(ch === '2' ? 2 : ch === 'c' ? 0.5 : 1);
    }
  }
  return Object.freeze({
    width,
    height,
    passable: Object.freeze(passable),
    moveCost: Object.freeze(moveCost),
  });
}

function openGrid(width: number, height: number): PathGrid {
  return gridFrom(Array.from({ length: height }, () => '.'.repeat(width)));
}

/** The legal steps from a tile with their costs, restated from PTH-01/02 (test oracle). */
function legalSteps(grid: PathGrid, t: number): { to: number; cost: number }[] {
  const x = t % grid.width;
  const y = (t - x) / grid.width;
  const open = (nx: number, ny: number): boolean =>
    nx >= 0 && ny >= 0 && nx < grid.width && ny < grid.height && Boolean(grid.passable[ny * grid.width + nx]);
  const out: { to: number; cost: number }[] = [];
  for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    if (!open(x + dx, y + dy)) continue;
    const diagonal = dx !== 0 && dy !== 0;
    if (diagonal && !(open(x + dx, y) && open(x, y + dy))) continue;
    const to = (y + dy) * grid.width + x + dx;
    out.push({ to, cost: (diagonal ? DIAGONAL_STEP : STRAIGHT_STEP) * (grid.moveCost[to] ?? Number.NaN) });
  }
  return out;
}

function pathCost(grid: PathGrid, start: number, path: readonly number[]): number {
  let cost = 0;
  let prev = start;
  for (const t of path) {
    cost += legalSteps(grid, prev).find((s) => s.to === t)?.cost ?? Number.NaN;
    prev = t;
  }
  return cost;
}

/** Every step is one of the 8 neighbours, enters a passable tile and cuts no corner. */
function expectValidPath(grid: PathGrid, start: number, path: readonly number[]): void {
  let prev = start;
  for (const t of path) {
    expect(legalSteps(grid, prev).map((s) => s.to)).toContain(t);
    prev = t;
  }
}

/** Reference Dijkstra (test oracle for optimal cost). */
function dijkstraCost(grid: PathGrid, start: number, goal: number): number {
  const n = grid.width * grid.height;
  const dist = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
  const done = new Array<boolean>(n).fill(false);
  dist[start] = 0;
  for (;;) {
    let best = -1;
    for (let i = 0; i < n; i++) {
      if (!done[i] && (dist[i] ?? Infinity) < Infinity && (best < 0 || (dist[i] ?? 0) < (dist[best] ?? 0))) best = i;
    }
    if (best < 0) return Number.POSITIVE_INFINITY;
    if (best === goal) return dist[best] ?? Infinity;
    done[best] = true;
    for (const { to, cost } of legalSteps(grid, best)) {
      const nd = (dist[best] ?? 0) + cost;
      if (nd < (dist[to] ?? Infinity)) dist[to] = nd;
    }
  }
}

/** Small deterministic generator for random grids (xorshift32). */
function randomGrid(seed: number, width: number, height: number): PathGrid {
  let s = seed >>> 0 || 1;
  const next = (): number => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
  const rows: string[] = [];
  for (let y = 0; y < height; y++) {
    let row = '';
    for (let x = 0; x < width; x++) {
      const r = next();
      row += r < 0.2 ? '#' : r < 0.35 ? '2' : r < 0.5 ? 'c' : '.';
    }
    rows.push(row);
  }
  return gridFrom(rows);
}

// ---------------------------------------------------------------------------

describe('PTH-01/03 deterministic 8-direction A*', () => {
  it('PTH-01 walks straight across an open grid, diagonally', () => {
    expect(findPath(openGrid(5, 5), 0, 12)).toEqual([6, 12]);
    expect(findPath(openGrid(5, 5), 0, 4)).toEqual([1, 2, 3, 4]);
  });

  it('PTH-01 equal-cost detours prefer the upper route (up before down)', () => {
    const grid = gridFrom(['.....', '.###.', '.....']);
    expect(findPath(grid, 5, 9)).toEqual([0, 1, 2, 3, 4, 9]);
  });

  it('PTH-03 same input twice gives the same path', () => {
    const grid = randomGrid(17, 20, 20);
    expect(findPath(grid, 0, 399)).toEqual(findPath(grid, 0, 399));
  });

  it('PTH-01 never cuts a corner and never enters impassable tiles', () => {
    const grid = gridFrom(['..#....', '..#.##.', '..#..#.', '.....#.']);
    const path = findPath(grid, 0, 6);
    expect(path.length).toBeGreaterThan(0);
    expectValidPath(grid, 0, path);
    expect(path[path.length - 1]).toBe(6);
    // Two walls that touch only at a corner close the way between them.
    expect(findPath(gridFrom(['.#', '#.']), 0, 3)).toEqual([]);
    // One blocked side tile is enough to forbid the diagonal.
    expect(findPath(gridFrom(['.#', '..']), 0, 3)).toEqual([2, 3]);
  });
});

describe('PTH-02/03 least-cost paths', () => {
  it('PTH-02 prefers cheaper tiles over the shorter expensive route', () => {
    const grid = gridFrom(['..2..', 'cc.cc']);
    const path = findPath(grid, 0, 4);
    expect(path).toEqual([6, 7, 8, 4]);
    expect(pathCost(grid, 0, path)).toBe(DIAGONAL_STEP * 0.5 + STRAIGHT_STEP + STRAIGHT_STEP * 0.5 + DIAGONAL_STEP);
  });

  it('PTH-02 the start tile is not charged and may be impassable', () => {
    const grid = gridFrom(['#..']);
    const path = findPath(grid, 0, 2);
    expect(path).toEqual([1, 2]);
    expect(pathCost(grid, 0, path)).toBe(2 * STRAIGHT_STEP);
  });

  it('PTH-03 returns an optimal path on random grids (matches Dijkstra)', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const grid = randomGrid(seed, 16, 12);
      const start = 0;
      const goal = 16 * 12 - 1;
      const path = findPath(grid, start, goal);
      const best = dijkstraCost(grid, start, goal);
      if (!grid.passable[goal] || best === Number.POSITIVE_INFINITY) {
        expect(path).toEqual([]);
      } else {
        expectValidPath(grid, start, path);
        expect(path[path.length - 1]).toBe(goal);
        expect(pathCost(grid, start, path)).toBeCloseTo(best, 9);
      }
    }
  });

  it('PTH-03 handles a 200x200 open grid corner to corner', () => {
    const grid = openGrid(200, 200);
    const path = findPath(grid, 0, 200 * 200 - 1);
    expect(path.length).toBe(199);
    expectValidPath(grid, 0, path);
    expect(pathCost(grid, 0, path)).toBe(199 * DIAGONAL_STEP);
  });
});

describe('PTH-04 path format and empty results', () => {
  const grid = gridFrom(['...#.', '...#.', '...#.']);

  it('PTH-04 start === goal returns []', () => {
    expect(findPath(grid, 1, 1)).toEqual([]);
  });

  it('PTH-04 unreachable goal returns []', () => {
    expect(findPath(grid, 0, 4)).toEqual([]);
  });

  it('PTH-04 impassable goal returns []', () => {
    expect(findPath(grid, 0, 3)).toEqual([]);
  });

  it('PTH-04 out-of-range goal returns []', () => {
    expect(findPath(grid, 0, 99)).toEqual([]);
    expect(findPath(grid, 0, -1)).toEqual([]);
  });

  it('PTH-04 excludes the start and includes the goal', () => {
    expect(findPath(grid, 0, 2)).toEqual([1, 2]);
  });
});

describe('PTH-05 multiple goals', () => {
  it('PTH-05 picks the cheapest goal', () => {
    const grid = openGrid(9, 2);
    expect(findPathToAny(grid, 4, [0, 8, 13])).toEqual([13]);
    expect(findPathToAny(grid, 4, [6, 12])).toEqual([12]); // one diagonal step (14) beats two straight ones (20)
  });

  it('PTH-05 start inside the goal set returns []', () => {
    expect(findPathToAny(openGrid(4, 4), 5, [3, 5])).toEqual([]);
  });

  it('PTH-05 ignores impassable and out-of-range goals', () => {
    const grid = gridFrom(['..#..']);
    expect(findPathToAny(grid, 0, [2, 77, 1])).toEqual([1]);
    expect(findPathToAny(grid, 0, [2, 77])).toEqual([]);
    expect(findPathToAny(grid, 0, [])).toEqual([]);
  });

  it('PTH-05 skips unreachable goals and reaches a reachable one', () => {
    const grid = gridFrom(['..#..', '..#..']);
    expect(findPathToAny(grid, 0, [4, 6])).toEqual([6]);
  });

  it('PTH-05 equals findPath for a single goal', () => {
    const grid = randomGrid(42, 12, 12);
    expect(findPathToAny(grid, 0, [143])).toEqual(findPath(grid, 0, 143));
  });
});

describe('PTH-01~05 typed-array grids (the derived path grid)', () => {
  it('a Uint8Array / Float32Array grid gives the same paths as the boolean / number arrays', () => {
    for (const seed of [3, 7, 42]) {
      const grid = randomGrid(seed, 12, 12);
      const typed: PathGrid = {
        width: grid.width,
        height: grid.height,
        passable: Uint8Array.from(Array.from(grid.passable, (p) => (p ? 1 : 0))),
        moveCost: Float32Array.from(Array.from(grid.moveCost)),
      };
      // Every test cost is exactly representable in float32, so the results must be identical.
      expect(Array.from(typed.moveCost)).toEqual(Array.from(grid.moveCost));
      expect(findPath(typed, 0, 143)).toEqual(findPath(grid, 0, 143));
      expect(findPathToAny(typed, 5, [100, 143, 77])).toEqual(findPathToAny(grid, 5, [100, 143, 77]));
    }
  });
});

describe('PTH-07 purity', () => {
  it('PTH-07 does not mutate the (frozen) grid', () => {
    const grid = randomGrid(9, 10, 10);
    expect(() => {
      findPath(grid, 0, 99);
      findPathToAny(grid, 0, [50, 99]);
    }).not.toThrow();
  });
});

// ---------------------------------------------------------------------------

/**
 * Reference A* (test oracle, a transcription of PTH-01~05): h = (open-ground cost to the nearest valid goal)
 * × (min moveCost over passable tiles); the open list is scanned linearly for the smallest (f, h, tile); a parent
 * changes only when g strictly decreases. No heap, no distance field — independent of the implementation's shortcuts.
 */
function referencePathToAny(grid: PathGrid, start: number, goals: readonly number[]): number[] {
  const { width, height } = grid;
  const size = width * height;
  if (start < 0 || start >= size || goals.includes(start)) return [];
  const valid = [...new Set(goals.filter((g) => g >= 0 && g < size && Boolean(grid.passable[g])))];
  if (valid.length === 0) return [];
  let minCost = Number.POSITIVE_INFINITY;
  for (let t = 0; t < size; t++) {
    const c = grid.moveCost[t] as number;
    if (grid.passable[t] && c < minCost) minCost = c;
  }
  if (!Number.isFinite(minCost)) return [];
  const hOf = (t: number): number => {
    const x = t % width;
    const y = (t - x) / width;
    let d = Number.POSITIVE_INFINITY;
    for (const goal of valid) {
      const gx = goal % width;
      const ax = Math.abs(gx - x);
      const ay = Math.abs((goal - gx) / width - y);
      d = Math.min(d, STRAIGHT_STEP * (ax + ay) - (2 * STRAIGHT_STEP - DIAGONAL_STEP) * Math.min(ax, ay));
    }
    return d * minCost;
  };
  const goalSet = new Set(valid);
  const g = new Array<number>(size).fill(Number.POSITIVE_INFINITY);
  const parent = new Array<number>(size).fill(-1);
  const closed = new Array<boolean>(size).fill(false);
  const open: { f: number; h: number; tile: number }[] = [];
  g[start] = 0;
  const h0 = hOf(start);
  open.push({ f: h0, h: h0, tile: start });
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      const a = open[i] as { f: number; h: number; tile: number };
      const b = open[bi] as { f: number; h: number; tile: number };
      if (a.f < b.f || (a.f === b.f && (a.h < b.h || (a.h === b.h && a.tile < b.tile)))) bi = i;
    }
    const node = open.splice(bi, 1)[0] as { f: number; h: number; tile: number };
    if (closed[node.tile]) continue;
    closed[node.tile] = true;
    if (goalSet.has(node.tile)) {
      const path: number[] = [];
      for (let c = node.tile; c !== start; c = parent[c] as number) path.push(c);
      return path.reverse();
    }
    for (const { to: n, cost } of legalSteps(grid, node.tile)) {
      if (closed[n]) continue;
      const tentative = (g[node.tile] as number) + cost;
      if (tentative < (g[n] as number)) {
        g[n] = tentative;
        parent[n] = node.tile;
        const h = hOf(n);
        open.push({ f: tentative + h, h, tile: n });
      }
    }
  }
  return [];
}

/** min moveCost over passable tiles (oracle). */
function minPassableCost(grid: PathGrid): number {
  let m = Number.POSITIVE_INFINITY;
  for (let t = 0; t < grid.width * grid.height; t++) {
    const c = grid.moveCost[t] as number;
    if (grid.passable[t] && c < m) m = c;
  }
  return m;
}

/** Deterministic goal sets of 1~4 tiles (plus one larger set, duplicates, an impassable and an out-of-range one). */
function goalSets(grid: PathGrid, seed: number): number[][] {
  const n = grid.width * grid.height;
  let s = seed >>> 0;
  const next = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s % n;
  };
  const sets: number[][] = [];
  for (let k = 1; k <= 4; k++) for (let rep = 0; rep < 3; rep++) sets.push(Array.from({ length: k }, next));
  const a = next();
  sets.push([a, a, next()]);
  const blocked = Array.from({ length: n }, (_, i) => i).find((i) => !grid.passable[i]);
  if (blocked !== undefined) sets.push([blocked, next()]);
  sets.push([-1, n + 3, next()]);
  sets.push(Array.from({ length: 8 }, next));
  return sets;
}

describe('PTH-03 minMoveCost and few-goal search (paths identical to the reference)', () => {
  it('findPathToAny equals the frozen PTH-01~05 reference A* on random grids, 1~4 goals (and larger sets)', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const grid = randomGrid(seed, 17, 13);
      for (const start of [0, 40, 17 * 13 - 1]) {
        for (const goals of goalSets(grid, seed * 31 + start)) {
          expect(findPathToAny(grid, start, goals), `seed ${seed} start ${start} goals ${goals.join(',')}`).toEqual(
            referencePathToAny(grid, start, goals),
          );
        }
      }
    }
  });

  it('a grid carrying the exact minMoveCost gives the same paths as one without (plain and typed arrays)', () => {
    for (const seed of [3, 7, 42]) {
      const grid = randomGrid(seed, 12, 12);
      const typed: PathGrid = {
        width: grid.width,
        height: grid.height,
        passable: Uint8Array.from(Array.from(grid.passable, (p) => (p ? 1 : 0))),
        moveCost: Float32Array.from(Array.from(grid.moveCost)),
      };
      for (const base of [grid, typed]) {
        const cached: PathGrid = { ...base, minMoveCost: minPassableCost(base) };
        for (const goals of goalSets(base, seed)) {
          expect(findPathToAny(cached, 5, goals)).toEqual(findPathToAny(base, 5, goals));
        }
        expect(findPath(cached, 0, 143)).toEqual(findPath(base, 0, 143));
      }
    }
  });
});
