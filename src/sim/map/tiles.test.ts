import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../config';
import type { GameConfig } from '../../config';
import { at, mapFrom } from './testHelpers';
import { blocksMove, blocksSight, inBounds, isBuildable, isOutsideSeed, isRoomBoundary, tileCount, toIndex } from './tiles';
import type { MapState } from './types';

const cfg = defaultConfig;

/** A 5 x 5 buildable map with `ch` in the middle and floor around it. */
function centred(ch: string): { map: MapState; tile: number } {
  const rows = ['.....', '.....', `..${ch}..`, '.....', '.....'];
  return { map: mapFrom(rows), tile: at(5, 2, 2) };
}

describe('building records (director decisions 2026-12-19; the one place these properties are pinned)', () => {
  it('wall: base layer, blocks movement and sight, closes rooms, takes a turret on top', () => {
    expect(cfg.buildings.wall).toEqual({
      layer: 'base',
      blocksMove: true,
      blocksSight: true,
      roomBoundary: true,
      door: false,
      mountable: true,
      w: 1,
      h: 1,
    });
  });

  it('door: base layer, lets movers through, blocks sight while closed, closes rooms, takes no turret', () => {
    expect(cfg.buildings.door).toEqual({
      layer: 'base',
      blocksMove: false,
      blocksSight: true,
      roomBoundary: true,
      door: true,
      mountable: false,
      w: 1,
      h: 1,
    });
  });

  it('turret: sits on top of a wall and adds no movement, sight or room rule of its own', () => {
    expect(cfg.buildings.turret).toEqual({
      layer: 'mount',
      blocksMove: false,
      blocksSight: false,
      roomBoundary: false,
      door: false,
      mountable: false,
      w: 1,
      h: 1,
    });
  });

  it('only turrets take more than one tile, and none of them blocks anything itself', () => {
    for (const def of Object.values(cfg.buildings)) {
      if (def.w * def.h > 1) expect(def.layer).toBe('mount');
      if (def.layer === 'mount') expect([def.blocksMove, def.blocksSight, def.roomBoundary, def.mountable]).toEqual([false, false, false, false]);
    }
  });

  it('only base buildings can carry door state', () => {
    for (const def of Object.values(cfg.buildings)) if (def.door) expect(def.layer).toBe('base');
  });
});

describe('grid basics', () => {
  const map = mapFrom(['.. ', '#..']);

  it('counts and indexes tiles row by row', () => {
    expect(tileCount(map)).toBe(6);
    expect(toIndex(map, 0, 0)).toBe(0);
    expect(toIndex(map, 2, 0)).toBe(2);
    expect(toIndex(map, 0, 1)).toBe(3);
    expect(toIndex(map, 2, 1)).toBe(5);
  });

  it('inBounds accepts only integer indexes inside the grid', () => {
    for (const t of [0, 3, 5]) expect(inBounds(map, t)).toBe(true);
    for (const t of [-1, 6, 1.5, Number.NaN]) expect(inBounds(map, t)).toBe(false);
  });

  it('isBuildable reads the buildable list and is false off the grid', () => {
    expect([0, 1, 2, 3, 4, 5].map((t) => isBuildable(map, t))).toEqual([true, true, false, true, true, true]);
    expect(isBuildable(map, -1)).toBe(false);
    expect(isBuildable(map, 6)).toBe(false);
  });
});

/** [blocks auto movement, blocks ordered movement, blocks sight, room boundary] per legend character. */
const RULES: Record<string, [boolean, boolean, boolean, boolean]> = {
  '.': [false, false, false, false],
  ' ': [true, true, false, false],
  '#': [true, true, true, true],
  T: [true, true, true, true],
  t: [true, true, true, true],
  x: [false, false, false, false],
  X: [false, false, false, false],
  D: [false, false, true, true],
  L: [true, false, true, true],
  O: [false, false, false, true],
  P: [true, false, false, true],
  d: [false, false, false, false],
  l: [false, false, false, false],
};

describe('tile rules', () => {
  for (const [ch, [auto, ordered, sight, boundary]] of Object.entries(RULES)) {
    it(`"${ch}": auto ${auto ? 'blocked' : 'free'}, ordered ${ordered ? 'blocked' : 'free'}, sight ${sight ? 'blocked' : 'clear'}, ${boundary ? '' : 'not '}a room boundary`, () => {
      const { map, tile } = centred(ch);
      expect(blocksMove(map, cfg, tile, 'auto')).toBe(auto);
      expect(blocksMove(map, cfg, tile, 'ordered')).toBe(ordered);
      expect(blocksSight(map, cfg, tile)).toBe(sight);
      expect(isRoomBoundary(map, cfg, tile)).toBe(boundary);
    });
  }

  it('a wreck of anything is passable rubble that blocks no sight and breaks rooms (director 2026-12-19)', () => {
    for (const ch of ['x', 'X', 'd', 'l']) {
      const { map, tile } = centred(ch);
      expect([blocksMove(map, cfg, tile, 'auto'), blocksMove(map, cfg, tile, 'ordered')]).toEqual([false, false]);
      expect(blocksSight(map, cfg, tile)).toBe(false);
      expect(isRoomBoundary(map, cfg, tile)).toBe(false);
    }
  });

  it('a closed door blocks sight and an open one does not; both let movers through when unlocked', () => {
    expect(blocksSight(centred('D').map, cfg, 12)).toBe(true);
    expect(blocksSight(centred('O').map, cfg, 12)).toBe(false);
    expect(blocksMove(centred('D').map, cfg, 12, 'auto')).toBe(false);
    expect(blocksMove(centred('O').map, cfg, 12, 'auto')).toBe(false);
  });

  it('automatic movement never enters a locked door, open or closed; ordered movement may', () => {
    for (const ch of ['L', 'P']) {
      const { map, tile } = centred(ch);
      expect(blocksMove(map, cfg, tile, 'auto')).toBe(true);
      expect(blocksMove(map, cfg, tile, 'ordered')).toBe(false);
    }
  });

  it('off the grid: movement blocked, sight clear, no boundary, no seed', () => {
    const { map } = centred('.');
    for (const t of [-1, 25, 2.5]) {
      expect(blocksMove(map, cfg, t, 'auto')).toBe(true);
      expect(blocksMove(map, cfg, t, 'ordered')).toBe(true);
      expect(blocksSight(map, cfg, t)).toBe(false);
      expect(isRoomBoundary(map, cfg, t)).toBe(false);
      expect(isOutsideSeed(map, cfg, t)).toBe(false);
    }
  });

  it('the rules read record properties, never record ids', () => {
    const renamed: GameConfig = {
      ...cfg,
      buildings: {
        bulkhead: cfg.buildings.wall as GameConfig['buildings'][string],
        hatch: cfg.buildings.door as GameConfig['buildings'][string],
        gun: cfg.buildings.turret as GameConfig['buildings'][string],
      },
    };
    const rename: Record<string, string> = { wall: 'bulkhead', door: 'hatch', turret: 'gun' };
    for (const ch of Object.keys(RULES)) {
      const { map, tile } = centred(ch);
      const copy: MapState = JSON.parse(JSON.stringify(map)) as MapState;
      for (const layer of [copy.base, copy.mount]) for (const b of Object.values(layer)) b.def = rename[b.def] ?? b.def;
      for (const mode of ['auto', 'ordered'] as const) {
        expect(blocksMove(copy, renamed, tile, mode)).toBe(blocksMove(map, cfg, tile, mode));
      }
      expect(blocksSight(copy, renamed, tile)).toBe(blocksSight(map, cfg, tile));
      expect(isRoomBoundary(copy, renamed, tile)).toBe(isRoomBoundary(map, cfg, tile));
    }
  });
});

describe('outside seeds (where "outside" starts for room checks)', () => {
  const rows = [
    // 0123456
    '.#.x...', // 0
    '.......', // 1
    '... .x.', // 2
    '.......', // 3
    '...#..T', // 4
  ];
  const map = mapFrom(rows);
  const w = 7;

  it('frame border tiles that are not room boundaries are seeds, wrecks included', () => {
    expect(isOutsideSeed(map, cfg, at(w, 0, 0))).toBe(true);
    expect(isOutsideSeed(map, cfg, at(w, 3, 0))).toBe(true);
    expect(isOutsideSeed(map, cfg, at(w, 6, 2))).toBe(true);
    expect(isOutsideSeed(map, cfg, at(w, 0, 4))).toBe(true);
  });

  it('room boundaries are never seeds, even on the border', () => {
    expect(isOutsideSeed(map, cfg, at(w, 1, 0))).toBe(false);
    expect(isOutsideSeed(map, cfg, at(w, 3, 4))).toBe(false);
    expect(isOutsideSeed(map, cfg, at(w, 6, 4))).toBe(false);
  });

  it('inside the frame, only tiles off the machine are seeds', () => {
    expect(isOutsideSeed(map, cfg, at(w, 3, 2))).toBe(true);
    expect(isOutsideSeed(map, cfg, at(w, 2, 2))).toBe(false);
    expect(isOutsideSeed(map, cfg, at(w, 5, 2))).toBe(false);
    expect(isOutsideSeed(map, cfg, at(w, 1, 1))).toBe(false);
  });
});
