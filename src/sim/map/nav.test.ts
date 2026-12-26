import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../config';
import { findPath, findPathToAny } from '../pathfinding/pathfinding';
import { DIAGONAL_STEP, STRAIGHT_STEP } from '../pathfinding/types';
import { buildMapDerived, navGrid } from './derive';
import { placeBuilding, repairTile, setDoorLocked, wreckTile } from './edit';
import { checkPath, checkPathOptimal, ruleBlocksMove, shortestCost } from './invariants';
import { at, mapFrom, testRandom, tileOf } from './testHelpers';
import { blocksMove } from './tiles';
import type { MapState, PathMode } from './types';
import { MOVE_COST } from './types';

const cfg = defaultConfig;
const MODES: PathMode[] = ['auto', 'ordered'];

function pathOn(map: MapState, start: number, goal: number, mode: PathMode): readonly number[] {
  return findPath(navGrid(map, cfg, buildMapDerived(map, cfg), mode), start, goal);
}

describe('path grids', () => {
  const rows = ['.#T t x', 'XDLOPdl', '.......'];
  const map = mapFrom(rows);

  it('each mode passes exactly the tiles the movement rule leaves open, at one cost per step', () => {
    const derived = buildMapDerived(map, cfg);
    for (const mode of MODES) {
      const grid = navGrid(map, cfg, derived, mode);
      expect([grid.width, grid.height]).toEqual([7, 3]);
      expect(grid.minMoveCost).toBe(MOVE_COST);
      for (let t = 0; t < 21; t++) {
        expect(Boolean(grid.passable[t])).toBe(!blocksMove(map, cfg, t, mode));
        expect(Boolean(grid.passable[t])).toBe(!ruleBlocksMove(map, cfg, t, mode));
        expect(grid.moveCost[t]).toBe(MOVE_COST);
      }
    }
  });

  it('only locked intact doors differ between the modes', () => {
    const derived = buildMapDerived(map, cfg);
    const auto = navGrid(map, cfg, derived, 'auto');
    const ordered = navGrid(map, cfg, derived, 'ordered');
    const differ: number[] = [];
    for (let t = 0; t < 21; t++) if (Boolean(auto.passable[t]) !== Boolean(ordered.passable[t])) differ.push(t);
    expect(differ).toEqual([tileOf(rows, 'L'), tileOf(rows, 'P')]);
  });
});

describe('paths on the base grid', () => {
  it('go around walls and never through tiles off the machine', () => {
    const rows = [
      // 01234
      '.....', // 0
      '.### ', // 1
      '.....', // 2
    ];
    const map = mapFrom(rows);
    for (const mode of MODES) {
      const path = pathOn(map, at(5, 1, 0), at(5, 1, 2), mode);
      expect(checkPathOptimal(map, cfg, at(5, 1, 0), at(5, 1, 2), path, mode)).toEqual([]);
      expect(path).toEqual([at(5, 0, 0), at(5, 0, 1), at(5, 0, 2), at(5, 1, 2)]);
    }
  });

  it('pass through unlocked doors, open or closed', () => {
    for (const ch of ['D', 'O']) {
      const rows = ['.....', `##${ch}##`, '.....'];
      const map = mapFrom(rows);
      for (const mode of MODES) expect(pathOn(map, at(5, 2, 0), at(5, 2, 2), mode)).toEqual([at(5, 2, 1), at(5, 2, 2)]);
    }
  });

  it('automatic movement goes around a locked door, or finds no path; ordered movement goes through', () => {
    for (const ch of ['L', 'P']) {
      const around = mapFrom(['.....', `##${ch}#.`, '.....']);
      const start = at(5, 2, 0);
      const goal = at(5, 2, 2);
      const auto = pathOn(around, start, goal, 'auto');
      expect(auto).not.toContain(at(5, 2, 1));
      expect(checkPathOptimal(around, cfg, start, goal, auto, 'auto')).toEqual([]);
      expect(auto.length).toBe(6);
      expect(pathOn(around, start, goal, 'ordered')).toEqual([at(5, 2, 1), goal]);

      const sealed = mapFrom(['.....', `##${ch}##`, '.....']);
      expect(pathOn(sealed, start, goal, 'auto')).toEqual([]);
      expect(pathOn(sealed, start, goal, 'ordered')).toEqual([at(5, 2, 1), goal]);
    }
  });

  it('cross rubble: a wrecked wall or door is passable, for every mode', () => {
    for (const ch of ['x', 'X', 'd', 'l']) {
      const map = mapFrom(['.....', `##${ch}##`, '.....']);
      for (const mode of MODES) expect(pathOn(map, at(5, 2, 0), at(5, 2, 2), mode)).toEqual([at(5, 2, 1), at(5, 2, 2)]);
    }
  });

  it('follow edits at once: lock, wreck, repair, build', () => {
    const rows = ['.....', '##D##', '.....'];
    const map = mapFrom(rows);
    const derived = buildMapDerived(map, cfg);
    const start = at(5, 2, 0);
    const goal = at(5, 2, 2);
    const door = tileOf(rows, 'D');
    const auto = (): readonly number[] => findPath(navGrid(map, cfg, derived, 'auto'), start, goal);
    expect(auto()).toEqual([door, goal]);
    expect(setDoorLocked(map, derived, door, true)).toEqual({ ok: true });
    expect(auto()).toEqual([]);
    expect(wreckTile(map, cfg, derived, door)).toEqual({ ok: true });
    expect(auto()).toEqual([door, goal]);
    expect(repairTile(map, cfg, derived, door)).toEqual({ ok: true });
    expect(auto()).toEqual([]);
    expect(setDoorLocked(map, derived, door, false)).toEqual({ ok: true });
    expect(placeBuilding(map, cfg, derived, at(5, 2, 2), 'wall')).toEqual({ ok: true });
    expect(auto()).toEqual([]);
    expect(findPathToAny(navGrid(map, cfg, derived, 'auto'), start, [at(5, 0, 2), at(5, 4, 2)])).toEqual([]);
  });

  it('random maps: every path is valid and as short as possible, in both modes', () => {
    const chars = ['.', '.', '.', '.', '.', '#', '#', ' ', 'D', 'L', 'O', 'P', 'x', 'T', 'd'];
    for (let seed = 1; seed <= 30; seed++) {
      const rnd = testRandom(seed);
      const width = 3 + Math.floor(rnd() * 10);
      const height = 3 + Math.floor(rnd() * 10);
      const rows = Array.from({ length: height }, () =>
        Array.from({ length: width }, () => chars[Math.floor(rnd() * chars.length)] as string).join(''),
      );
      const map = mapFrom(rows);
      const derived = buildMapDerived(map, cfg);
      const n = width * height;
      for (const mode of MODES) {
        const grid = navGrid(map, cfg, derived, mode);
        for (let k = 0; k < 12; k++) {
          const start = Math.floor(rnd() * n);
          const goal = Math.floor(rnd() * n);
          const path = findPath(grid, start, goal);
          const broken = checkPathOptimal(map, cfg, start, goal, path, mode);
          if (broken.length > 0) throw new Error(`seed ${seed} ${rows.join('/')}: ${broken.join('; ')}`);
        }
      }
    }
  });
});

describe('path invariants (the checks themselves)', () => {
  const rows = [
    // 01234
    '..L..', // 0
    '.#.  ', // 1
    '.....', // 2
  ];
  const map = mapFrom(rows);

  it('accept a valid path and an empty one', () => {
    expect(checkPath(map, cfg, 0, [5, 10, 11, 12, 7], 'auto')).toEqual([]);
    expect(checkPath(map, cfg, 0, [], 'auto')).toEqual([]);
  });

  it('flag a step into a wall, off the machine, off the grid, or a jump', () => {
    expect(checkPath(map, cfg, 5, [6], 'ordered')).toHaveLength(1);
    expect(checkPath(map, cfg, 8, [9], 'ordered')).toHaveLength(1);
    expect(checkPath(map, cfg, 14, [15], 'ordered').length).toBeGreaterThan(0);
    expect(checkPath(map, cfg, 0, [2], 'ordered')).toHaveLength(1);
  });

  it('flag a locked door on an automatic path only', () => {
    expect(checkPath(map, cfg, 1, [2], 'auto')).toEqual(['auto path enters a locked door at 2']);
    expect(checkPath(map, cfg, 1, [2], 'ordered')).toEqual([]);
  });

  it('flag a cut corner: a diagonal step needs both side tiles open', () => {
    expect(checkPath(map, cfg, 0, [1, 7], 'ordered')).toEqual(['path jumps from 1 to 7']); // 6 is a wall
    expect(checkPath(map, cfg, 7, [11], 'ordered')).toEqual(['path jumps from 7 to 11']); // 6 is a wall
    expect(checkPath(map, cfg, 12, [8], 'ordered').length).toBeGreaterThan(0); // 8 is off the machine
  });

  it('measure the least walking cost, or -1', () => {
    expect(shortestCost(map, cfg, 0, 4, 'ordered')).toBe(4 * STRAIGHT_STEP);
    expect(shortestCost(map, cfg, 0, 4, 'auto')).toBe(-1);
    expect(shortestCost(map, cfg, 0, 0, 'auto')).toBe(0);
    expect(shortestCost(map, cfg, 0, 8, 'auto')).toBe(-1);
    expect(shortestCost(mapFrom(['..', '..']), cfg, 0, 3, 'auto')).toBe(DIAGONAL_STEP);
    expect(checkPathOptimal(map, cfg, 0, 4, [1, 2, 3, 4], 'ordered')).toEqual([]);
    expect(checkPathOptimal(map, cfg, 0, 3, [5, 10, 11, 12, 7, 2, 3], 'ordered')).toHaveLength(1);
  });
});
