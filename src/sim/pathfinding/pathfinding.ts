/**
 * Deterministic 8-direction A* pathfinding (headless). Rules PTH-01~05 and PTH-07, see ./types.
 *
 * Every function is pure: the input grid is only read, the search state (g/parent/closed/open) is local to
 * the call, and ties are broken explicitly (never via object key order).
 */

import type { PathGrid, TileIndex } from './types';
import { DIAGONAL_STEP, STRAIGHT_STEP } from './types';

/** Fixed neighbour order (PTH-01): up, left, right, down, then up-left, up-right, down-left, down-right. */
const NEIGHBOUR_DX = [0, -1, 1, 0, -1, 1, -1, 1] as const;
const NEIGHBOUR_DY = [-1, 0, 0, 1, -1, -1, 1, 1] as const;

/** Walking cost between two tiles on open ground: diagonal steps first, then straight ones (PTH-03). */
function openGroundCost(dx: number, dy: number): number {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const diagonal = Math.min(ax, ay);
  return diagonal * DIAGONAL_STEP + (Math.max(ax, ay) - diagonal) * STRAIGHT_STEP;
}

/** One open-list entry. `h` and `tile` are kept only for the deterministic tie-break. */
interface HeapNode {
  readonly f: number;
  readonly h: number;
  readonly tile: TileIndex;
}

function heapLess(a: HeapNode, b: HeapNode): boolean {
  if (a.f !== b.f) {
    return a.f < b.f;
  }
  if (a.h !== b.h) {
    return a.h < b.h;
  }
  return a.tile < b.tile;
}

function heapPush(heap: HeapNode[], node: HeapNode): void {
  let index = heap.length;
  heap.push(node);
  while (index > 0) {
    const parentIndex = (index - 1) >> 1;
    const parent = heap[parentIndex];
    if (parent === undefined || !heapLess(node, parent)) {
      break;
    }
    heap[index] = parent;
    index = parentIndex;
  }
  heap[index] = node;
}

function heapPop(heap: HeapNode[]): HeapNode | undefined {
  const top = heap[0];
  const last = heap.pop();
  if (last === undefined || heap.length === 0) {
    return top;
  }

  const size = heap.length;
  let index = 0;
  for (;;) {
    const leftIndex = index * 2 + 1;
    if (leftIndex >= size) {
      break;
    }
    let childIndex = leftIndex;
    const rightIndex = leftIndex + 1;
    if (rightIndex < size) {
      const left = heap[leftIndex];
      const right = heap[rightIndex];
      if (left !== undefined && right !== undefined && heapLess(right, left)) {
        childIndex = rightIndex;
      }
    }
    const child = heap[childIndex];
    if (child === undefined || !heapLess(child, last)) {
      break;
    }
    heap[index] = child;
    index = childIndex;
  }
  heap[index] = last;

  return top;
}

/**
 * Open-ground walking cost from every tile to the nearest tile marked in `isGoal`.
 * Two raster passes compute the exact 10/14 chamfer distance transform in O(width * height). The answer has a rim of
 * one tile all around, so that no step has to ask where the grid ends: (x, y) is at (y + 1) * (width + 2) + x + 1.
 */
function goalDistanceField(width: number, height: number, isGoal: Uint8Array): Int32Array {
  const row = width + 2;
  const distance = new Int32Array(row * (height + 2)).fill((width + height) * STRAIGHT_STEP);
  for (let i = 0; i < isGoal.length; i++) if (isGoal[i] === 1) distance[(Math.floor(i / width) + 1) * row + (i % width) + 1] = 0;
  // Each pass relaxes a tile from the four neighbours already visited in that pass.
  const pass = (from: number, to: number, side: -1 | 1): void => {
    for (let i = from; i !== to; i -= side) {
      const beyond = i + side * row;
      const straight = Math.min(distance[i + side] as number, distance[beyond] as number) + STRAIGHT_STEP;
      const diagonal = Math.min(distance[beyond - 1] as number, distance[beyond + 1] as number) + DIAGONAL_STEP;
      const best = Math.min(straight, diagonal);
      if (best < (distance[i] as number)) distance[i] = best;
    }
  };
  for (let y = 1; y <= height; y++) pass(y * row + 1, y * row + 1 + width, -1);
  for (let y = height; y >= 1; y--) pass(y * row + width, y * row, 1);
  return distance;
}

/** Rebuilds the path (goal first while walking parents), then reverses and drops the start. */
function reconstructPath(parent: Int32Array, start: TileIndex, goal: TileIndex): readonly TileIndex[] {
  const reversed: TileIndex[] = [];
  let current = goal;
  while (current !== start) {
    reversed.push(current);
    const previous = parent[current];
    if (previous === undefined || previous < 0) {
      return [];
    }
    current = previous;
  }
  reversed.reverse();
  return reversed;
}

/**
 * Least-cost deterministic 8-direction A* to the cheapest of `goals` (PTH-01~05).
 * `findPath` delegates here so both entry points agree exactly.
 */
export function findPathToAny(grid: PathGrid, start: TileIndex, goals: readonly TileIndex[]): readonly TileIndex[] {
  const width = grid.width;
  const height = grid.height;
  const size = width * height;
  if (start < 0 || start >= size) {
    return [];
  }
  // PTH-05: the start tile is never "walked to", even when it is listed as a goal.
  if (goals.includes(start)) {
    return [];
  }

  const isGoal = new Uint8Array(size);
  const validGoals: TileIndex[] = [];
  for (const goal of goals) {
    if (goal < 0 || goal >= size) {
      continue;
    }
    if (!grid.passable[goal]) {
      continue;
    }
    if (isGoal[goal] !== 1) {
      isGoal[goal] = 1;
      validGoals.push(goal);
    }
  }
  if (validGoals.length === 0) {
    return [];
  }

  // PTH-03 heuristic scale: the cheapest cost of entering any passable tile. When the grid carries it, it is
  // used as-is and the full-grid rescan is skipped (identical value by contract).
  let minCost = grid.minMoveCost;
  if (minCost === undefined) {
    minCost = Number.POSITIVE_INFINITY;
    for (let tile = 0; tile < size; tile++) {
      if (grid.passable[tile]) {
        const cost = grid.moveCost[tile];
        if (cost !== undefined && cost < minCost) {
          minCost = cost;
        }
      }
    }
  }
  if (!Number.isFinite(minCost)) {
    return [];
  }
  const scale = minCost;

  // PTH-03 few-goal shortcut: with 1~4 valid goals the full-grid distance field is skipped and h is the minimum
  // open-ground cost over those goals: the same integer distance, hence identical h, paths and ties.
  let heuristic: (tile: TileIndex) => number;
  if (validGoals.length <= 4) {
    const goalX = validGoals.map((goal) => goal % width);
    const goalY = validGoals.map((goal) => (goal - (goal % width)) / width);
    heuristic = (tile: TileIndex): number => {
      const x = tile % width;
      const y = (tile - x) / width;
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < goalX.length; i++) {
        const candidate = openGroundCost((goalX[i] ?? 0) - x, (goalY[i] ?? 0) - y);
        if (candidate < best) {
          best = candidate;
        }
      }
      return best * scale;
    };
  } else {
    const distance = goalDistanceField(width, height, isGoal);
    heuristic = (tile: TileIndex): number => (distance[(Math.floor(tile / width) + 1) * (width + 2) + (tile % width) + 1] ?? 0) * scale;
  }

  const g = new Float64Array(size).fill(Number.POSITIVE_INFINITY);
  const parent = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const heap: HeapNode[] = [];

  g[start] = 0;
  const startH = heuristic(start);
  heapPush(heap, { f: startH, h: startH, tile: start });

  while (heap.length > 0) {
    const node = heapPop(heap);
    if (node === undefined) {
      break;
    }
    const tile = node.tile;
    if (closed[tile] === 1) {
      continue;
    }
    closed[tile] = 1;
    // PTH-05: the first valid goal popped under the open-list order is the cheapest one.
    if (isGoal[tile] === 1) {
      return reconstructPath(parent, start, tile);
    }

    const x = tile % width;
    const y = (tile - x) / width;
    const baseG = g[tile] ?? Number.POSITIVE_INFINITY;

    for (let k = 0; k < NEIGHBOUR_DX.length; k++) {
      const dx = NEIGHBOUR_DX[k] ?? 0;
      const dy = NEIGHBOUR_DY[k] ?? 0;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) {
        continue;
      }
      const neighbour = ny * width + nx;
      if (!grid.passable[neighbour] || closed[neighbour] === 1) {
        continue;
      }
      const diagonal = dx !== 0 && dy !== 0;
      // PTH-01: no corner cutting, so walls that touch only at a corner still close the way.
      if (diagonal && (!grid.passable[tile + dx] || !grid.passable[tile + dy * width])) {
        continue;
      }
      const enterCost = grid.moveCost[neighbour];
      if (enterCost === undefined) {
        continue;
      }
      const tentativeG = baseG + enterCost * (diagonal ? DIAGONAL_STEP : STRAIGHT_STEP);
      // PTH-03: a parent changes only when g strictly decreases.
      if (tentativeG < (g[neighbour] ?? Number.POSITIVE_INFINITY)) {
        g[neighbour] = tentativeG;
        parent[neighbour] = tile;
        const h = heuristic(neighbour);
        heapPush(heap, { f: tentativeG + h, h, tile: neighbour });
      }
    }
  }

  return [];
}

/** Least-cost 8-direction path to a single goal (PTH-01~04). Same result as findPathToAny with one goal. */
export function findPath(grid: PathGrid, start: TileIndex, goal: TileIndex): readonly TileIndex[] {
  return findPathToAny(grid, start, [goal]);
}
