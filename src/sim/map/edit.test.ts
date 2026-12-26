import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../config';
import type { World } from '../../core/types';
import { createGameSim } from '..';
import type { GameCommand } from '../types';
import { emptyMap, placeBuilding, removeBuilding, repairTile, resetMap, setBuildable, setDoorLocked, setDoorOpen, swapBase, wreckTile } from './edit';
import { checkMapState } from './invariants';
import { at as index, commandsFor, mapFrom, tileOf, withoutRev } from './testHelpers';
import type { MapDerived, MapState } from './types';

const cfg = defaultConfig;
const sim = createGameSim();

function worldOf(rows?: readonly string[]): World {
  const world = sim.createWorld(1);
  if (rows) {
    const res = sim.step(world, commandsFor(rows));
    expect(res.rejected).toEqual([]);
  }
  return world;
}

/** Runs one command; returns 'ok' or the rejection reason. */
function exec(world: World, cmd: GameCommand): string {
  const res = sim.step(world, [cmd]);
  return res.rejected[0]?.reason ?? 'ok';
}

/** Runs a command that must be rejected and checks that the map did not change at all. */
function rejects(world: World, cmd: GameCommand): string {
  const before = JSON.stringify(world.state.map);
  const reason = exec(world, cmd);
  expect(reason).not.toBe('ok');
  expect(JSON.stringify(world.state.map)).toBe(before);
  return reason;
}

/** A derived-data stand-in for the bookkeeping tests (edits only touch rev and pending). */
function fakeDerived(rev: number): MapDerived {
  return {
    rev,
    pending: [],
    width: 0,
    height: 0,
    buildable: new Uint8Array(0),
    passableAuto: new Uint8Array(0),
    passableOrdered: new Uint8Array(0),
    moveCost: new Float32Array(0),
    roomOf: new Int32Array(0),
  };
}

const ALL = [
  // 0123456
  '.#T t x', // 0
  'XDLOPdl', // 1
  '.......', // 2
];

describe('map state', () => {
  it('a new run starts with an empty 0 x 0 map at rev 0', () => {
    expect(emptyMap()).toEqual({ width: 0, height: 0, buildable: [], base: {}, mount: {}, rev: 0 });
    expect(sim.createWorld(5).state.map).toEqual(emptyMap());
  });

  it('the commands build exactly the drawn map (every tile kind)', () => {
    const world = worldOf(ALL);
    expect(withoutRev(world.state.map)).toEqual(withoutRev(mapFrom(ALL)));
    expect(checkMapState(world.state.map, cfg)).toEqual([]);
  });

  it('a new door starts closed and unlocked; other buildings carry no door state', () => {
    const world = worldOf(['...']);
    expect(exec(world, { type: 'debug.build', tile: 0, def: 'door' })).toBe('ok');
    expect(exec(world, { type: 'debug.build', tile: 1, def: 'wall' })).toBe('ok');
    expect(exec(world, { type: 'debug.build', tile: 1, def: 'turret' })).toBe('ok');
    expect(world.state.map.base['0']).toEqual({ def: 'door', wrecked: false, door: { open: false, locked: false } });
    expect(world.state.map.base['1']).toEqual({ def: 'wall', wrecked: false, door: null });
    expect(world.state.map.mount['1']).toEqual({ def: 'turret', wrecked: false, door: null });
  });

  it('every successful edit adds exactly 1 to rev; a rejected one adds nothing', () => {
    const world = worldOf(['....']);
    const cmds: GameCommand[] = [
      { type: 'debug.build', tile: 0, def: 'wall' },
      { type: 'debug.build', tile: 0, def: 'turret' },
      { type: 'debug.build', tile: 1, def: 'door' },
      { type: 'debug.door', tile: 1, open: true },
      { type: 'door.lock', tile: 1, locked: true },
      { type: 'door.lock', tile: 1, locked: true },
      { type: 'debug.wreck', tile: 0 },
      { type: 'debug.repair', tile: 0 },
      { type: 'debug.repair', tile: 0 },
      { type: 'debug.remove', tile: 0, layer: 'mount' },
      { type: 'debug.remove', tile: 0, layer: 'base' },
      { type: 'debug.buildable', tiles: [3], on: false },
      { type: 'debug.map', width: 2, height: 2, buildable: [0] },
    ];
    for (const cmd of cmds) {
      const rev = world.state.map.rev;
      expect(exec(world, cmd)).toBe('ok');
      expect(world.state.map.rev).toBe(rev + 1);
    }
    const rev = world.state.map.rev;
    expect(exec(world, { type: 'debug.build', tile: 3, def: 'wall' })).toBe('notBuildable');
    expect(world.state.map.rev).toBe(rev);
  });

  it('a rejected command is reported as an event with its reason', () => {
    const world = worldOf(['..']);
    const res = sim.step(world, [{ type: 'debug.build', tile: 9, def: 'wall' }]);
    expect(res.events).toContainEqual({ type: 'command.rejected', command: 'debug.build', reason: 'outOfBounds', tick: 1 });
  });
});

describe('debug.map (the general "buildable tiles" input)', () => {
  it('replaces the map with an empty grid whose buildable tiles are exactly the list (duplicates allowed)', () => {
    const world = worldOf(['#T.', 'D..']);
    expect(exec(world, { type: 'debug.map', width: 4, height: 2, buildable: [0, 5, 5, 7] })).toBe('ok');
    const map = world.state.map;
    expect([map.width, map.height]).toEqual([4, 2]);
    expect(map.buildable).toEqual([1, 0, 0, 0, 0, 1, 0, 1]);
    expect(map.base).toEqual({});
    expect(map.mount).toEqual({});
  });

  it('rejects sizes that are not positive integers and buildable entries outside the new grid', () => {
    const world = worldOf(['..']);
    for (const [width, height] of [[0, 3], [3, 0], [-1, 2], [2.5, 2], [2, Number.NaN]] as const) {
      expect(rejects(world, { type: 'debug.map', width, height, buildable: [] })).toBe('badSize');
    }
    expect(rejects(world, { type: 'debug.map', width: 2, height: 2, buildable: [4] })).toBe('outOfBounds');
    expect(rejects(world, { type: 'debug.map', width: 2, height: 2, buildable: [-1] })).toBe('outOfBounds');
    expect(rejects(world, { type: 'debug.map', width: 2, height: 2, buildable: [0.5] })).toBe('outOfBounds');
  });

  it('keeps counting rev up (never back to 0), so old derived data can never be mistaken for current', () => {
    const map: MapState = mapFrom(['..']);
    map.rev = 7;
    expect(resetMap(map, 3, 3, [])).toEqual({ ok: true });
    expect(map.rev).toBe(8);
  });
});

describe('debug.buildable', () => {
  it('turns tiles on and off', () => {
    const world = worldOf(['. .']);
    expect(exec(world, { type: 'debug.buildable', tiles: [1], on: true })).toBe('ok');
    expect(world.state.map.buildable).toEqual([1, 1, 1]);
    expect(exec(world, { type: 'debug.buildable', tiles: [0, 2, 2], on: false })).toBe('ok');
    expect(world.state.map.buildable).toEqual([0, 1, 0]);
  });

  it('is all or nothing: an out-of-bounds tile rejects the whole list', () => {
    const world = worldOf(['...']);
    expect(rejects(world, { type: 'debug.buildable', tiles: [0, 3], on: false })).toBe('outOfBounds');
  });

  it('cannot take a tile off the machine while a building (or its wreck) stands on it', () => {
    const world = worldOf(['.#x']);
    expect(rejects(world, { type: 'debug.buildable', tiles: [0, 1], on: false })).toBe('occupied');
    expect(rejects(world, { type: 'debug.buildable', tiles: [2], on: false })).toBe('occupied');
    expect(exec(world, { type: 'debug.buildable', tiles: [1, 2], on: true })).toBe('ok');
  });
});

describe('debug.build', () => {
  it('builds walls and doors on empty buildable tiles, and turrets on top of intact walls', () => {
    const world = worldOf(['....']);
    expect(exec(world, { type: 'debug.build', tile: 0, def: 'wall' })).toBe('ok');
    expect(exec(world, { type: 'debug.build', tile: 0, def: 'turret' })).toBe('ok');
    expect(exec(world, { type: 'debug.build', tile: 1, def: 'door' })).toBe('ok');
    expect(withoutRev(world.state.map)).toEqual(withoutRev(mapFrom(['TD..'])));
  });

  it('rejects in order: outOfBounds, unknownDef, notBuildable, then occupied for a base', () => {
    const rows = ['# .'];
    const world = worldOf(rows);
    expect(rejects(world, { type: 'debug.build', tile: 9, def: 'nothing' })).toBe('outOfBounds');
    expect(rejects(world, { type: 'debug.build', tile: -1, def: 'wall' })).toBe('outOfBounds');
    expect(rejects(world, { type: 'debug.build', tile: 1, def: 'nothing' })).toBe('unknownDef');
    expect(rejects(world, { type: 'debug.build', tile: 1, def: 'wall' })).toBe('notBuildable');
    expect(rejects(world, { type: 'debug.build', tile: 0, def: 'door' })).toBe('occupied');
    expect(rejects(world, { type: 'debug.build', tile: 0, def: 'wall' })).toBe('occupied');
  });

  it('a wreck still takes its tile: nothing new is built over rubble', () => {
    const world = worldOf(['xd']);
    expect(rejects(world, { type: 'debug.build', tile: 0, def: 'wall' })).toBe('occupied');
    expect(rejects(world, { type: 'debug.build', tile: 1, def: 'door' })).toBe('occupied');
  });

  it('turrets go only on walls (never on doors or bare floor), one per wall, not on a wrecked wall', () => {
    const rows = ['.D#Txd X'];
    const world = worldOf(rows);
    expect(rejects(world, { type: 'debug.build', tile: 0, def: 'turret' })).toBe('noMountBase');
    expect(rejects(world, { type: 'debug.build', tile: 1, def: 'turret' })).toBe('noMountBase');
    expect(rejects(world, { type: 'debug.build', tile: 3, def: 'turret' })).toBe('occupied');
    expect(rejects(world, { type: 'debug.build', tile: 4, def: 'turret' })).toBe('baseWrecked');
    expect(rejects(world, { type: 'debug.build', tile: 5, def: 'turret' })).toBe('noMountBase');
    expect(rejects(world, { type: 'debug.build', tile: 6, def: 'turret' })).toBe('notBuildable');
    expect(rejects(world, { type: 'debug.build', tile: 7, def: 'turret' })).toBe('baseWrecked');
    expect(exec(world, { type: 'debug.build', tile: 2, def: 'turret' })).toBe('ok');
  });

  it('doors and turrets never share a tile, whichever comes first', () => {
    const world = worldOf(['.']);
    expect(exec(world, { type: 'debug.build', tile: 0, def: 'door' })).toBe('ok');
    expect(rejects(world, { type: 'debug.build', tile: 0, def: 'turret' })).toBe('noMountBase');
    const world2 = worldOf(['.']);
    expect(rejects(world2, { type: 'debug.build', tile: 0, def: 'turret' })).toBe('noMountBase');
  });
});

describe('debug.remove', () => {
  it('removes a building from one layer', () => {
    const world = worldOf(['T.']);
    expect(exec(world, { type: 'debug.remove', tile: 0, layer: 'mount' })).toBe('ok');
    expect(withoutRev(world.state.map)).toEqual(withoutRev(mapFrom(['#.'])));
    expect(exec(world, { type: 'debug.remove', tile: 0, layer: 'base' })).toBe('ok');
    expect(withoutRev(world.state.map)).toEqual(withoutRev(mapFrom(['..'])));
  });

  it('rejects in order: outOfBounds, empty, mountAttached (a turret is detached before its wall goes)', () => {
    const world = worldOf(['T.#X']);
    expect(rejects(world, { type: 'debug.remove', tile: 4, layer: 'base' })).toBe('outOfBounds');
    expect(rejects(world, { type: 'debug.remove', tile: 1, layer: 'base' })).toBe('empty');
    expect(rejects(world, { type: 'debug.remove', tile: 2, layer: 'mount' })).toBe('empty');
    expect(rejects(world, { type: 'debug.remove', tile: 0, layer: 'base' })).toBe('mountAttached');
    expect(rejects(world, { type: 'debug.remove', tile: 3, layer: 'base' })).toBe('mountAttached');
  });

  it('rubble can be cleared: a wrecked turret, then the wrecked wall under it', () => {
    const world = worldOf(['X']);
    expect(exec(world, { type: 'debug.remove', tile: 0, layer: 'mount' })).toBe('ok');
    expect(exec(world, { type: 'debug.remove', tile: 0, layer: 'base' })).toBe('ok');
    expect(withoutRev(world.state.map)).toEqual(withoutRev(mapFrom(['.'])));
  });
});

describe('debug.wreck and debug.repair (wrecks stay in place until repaired)', () => {
  it('a falling wall drops its turret, which is wrecked in place', () => {
    const world = worldOf(['T']);
    expect(exec(world, { type: 'debug.wreck', tile: 0 })).toBe('ok');
    expect(withoutRev(world.state.map)).toEqual(withoutRev(mapFrom(['X'])));
  });

  it('wrecking a wall whose turret is already wrecked leaves the turret wrecked', () => {
    const world = worldOf(['t']);
    expect(exec(world, { type: 'debug.wreck', tile: 0 })).toBe('ok');
    expect(withoutRev(world.state.map)).toEqual(withoutRev(mapFrom(['X'])));
  });

  it('a wreck cannot be wrecked again; empty tiles cannot be wrecked', () => {
    const world = worldOf(['.xX']);
    expect(rejects(world, { type: 'debug.wreck', tile: 3 })).toBe('outOfBounds');
    expect(rejects(world, { type: 'debug.wreck', tile: 0 })).toBe('empty');
    expect(rejects(world, { type: 'debug.wreck', tile: 1 })).toBe('alreadyWrecked');
    expect(rejects(world, { type: 'debug.wreck', tile: 2 })).toBe('alreadyWrecked');
  });

  it('repair fixes the wall first, then the turret on it', () => {
    const world = worldOf(['X']);
    expect(exec(world, { type: 'debug.repair', tile: 0 })).toBe('ok');
    expect(withoutRev(world.state.map)).toEqual(withoutRev(mapFrom(['t'])));
    expect(exec(world, { type: 'debug.repair', tile: 0 })).toBe('ok');
    expect(withoutRev(world.state.map)).toEqual(withoutRev(mapFrom(['T'])));
    expect(rejects(world, { type: 'debug.repair', tile: 0 })).toBe('notWrecked');
  });

  it('repair rejects in order: outOfBounds, empty, notWrecked', () => {
    const world = worldOf(['.#D']);
    expect(rejects(world, { type: 'debug.repair', tile: 3 })).toBe('outOfBounds');
    expect(rejects(world, { type: 'debug.repair', tile: 0 })).toBe('empty');
    expect(rejects(world, { type: 'debug.repair', tile: 1 })).toBe('notWrecked');
    expect(rejects(world, { type: 'debug.repair', tile: 2 })).toBe('notWrecked');
  });

  it('a door keeps its open and lock state through the wreck and gets it back with the repair', () => {
    const world = worldOf(['P']);
    expect(exec(world, { type: 'debug.wreck', tile: 0 })).toBe('ok');
    expect(world.state.map.base['0']).toEqual({ def: 'door', wrecked: true, door: { open: true, locked: true } });
    expect(exec(world, { type: 'debug.repair', tile: 0 })).toBe('ok');
    expect(world.state.map.base['0']).toEqual({ def: 'door', wrecked: false, door: { open: true, locked: true } });
  });
});

describe('door.lock (player command) and debug.door', () => {
  it('locks, unlocks, opens and closes a door; setting the current value again is fine', () => {
    const world = worldOf(['D']);
    expect(exec(world, { type: 'door.lock', tile: 0, locked: true })).toBe('ok');
    expect(world.state.map.base['0']?.door).toEqual({ open: false, locked: true });
    expect(exec(world, { type: 'door.lock', tile: 0, locked: true })).toBe('ok');
    expect(exec(world, { type: 'debug.door', tile: 0, open: true })).toBe('ok');
    expect(world.state.map.base['0']?.door).toEqual({ open: true, locked: true });
    expect(exec(world, { type: 'door.lock', tile: 0, locked: false })).toBe('ok');
    expect(exec(world, { type: 'debug.door', tile: 0, open: false })).toBe('ok');
    expect(world.state.map.base['0']?.door).toEqual({ open: false, locked: false });
  });

  it('reject in order: outOfBounds, noDoor, wrecked (a wrecked door has no function)', () => {
    const world = worldOf(['.#Td']);
    for (const make of [
      (tile: number): GameCommand => ({ type: 'door.lock', tile, locked: true }),
      (tile: number): GameCommand => ({ type: 'debug.door', tile, open: true }),
    ]) {
      expect(rejects(world, make(4))).toBe('outOfBounds');
      expect(rejects(world, make(0))).toBe('noDoor');
      expect(rejects(world, make(1))).toBe('noDoor');
      expect(rejects(world, make(2))).toBe('noDoor');
      expect(rejects(world, make(3))).toBe('wrecked');
    }
  });
});

describe('swapping a wall or door for another', () => {
  it('leaves the turret on it, and a door as it stood', () => {
    const map = mapFrom(['#D']);
    expect(placeBuilding(map, cfg, null, 0, 'turret')).toEqual({ ok: true });
    expect(setDoorLocked(map, null, 1, true)).toEqual({ ok: true });
    expect(swapBase(map, cfg, null, 0, 'boundWall')).toEqual({ ok: true });
    expect(swapBase(map, cfg, null, 1, 'boundDoor')).toEqual({ ok: true });
    expect(map.base['0']).toEqual({ def: 'boundWall', wrecked: false, door: null });
    expect(map.mount['0']).toMatchObject({ def: 'turret', wrecked: false });
    expect(map.base['1']).toEqual({ def: 'boundDoor', wrecked: false, door: { open: false, locked: true } });
    expect(checkMapState(map, cfg)).toEqual([]);
  });

  it('a new door starts closed and unlocked, and a wall in its place forgets it', () => {
    const map = mapFrom(['#']);
    expect(swapBase(map, cfg, null, 0, 'boundDoor')).toEqual({ ok: true });
    expect(map.base['0']?.door).toEqual({ open: false, locked: false });
    expect(swapBase(map, cfg, null, 0, 'wall')).toEqual({ ok: true });
    expect(map.base['0']?.door).toBeNull();
  });

  it('is refused without changing anything', () => {
    const map = mapFrom(['#.#']);
    placeBuilding(map, cfg, null, 0, 'turret');
    wreckTile(map, cfg, null, 2);
    const before = JSON.stringify(map);
    const why = (tile: number, def: string): unknown => swapBase(map, cfg, null, tile, def);
    expect(why(9, 'boundWall')).toEqual({ ok: false, reason: 'outOfBounds' });
    expect(why(0, 'turret')).toEqual({ ok: false, reason: 'unknownDef' });
    expect(why(1, 'boundWall')).toEqual({ ok: false, reason: 'empty' });
    expect(why(2, 'boundWall')).toEqual({ ok: false, reason: 'wrecked' });
    expect(why(0, 'boundDoor')).toEqual({ ok: false, reason: 'mountAttached' });
    expect(JSON.stringify(map)).toBe(before);
  });
});

describe('edit bookkeeping for derived data', () => {
  const rows = ['.D#.'];
  const door = tileOf(rows, 'D');
  const wall = tileOf(rows, '#');

  it('an edit while derived data is current queues the changed tile and keeps the revs in step', () => {
    const map = mapFrom(rows);
    const derived = fakeDerived(map.rev);
    expect(placeBuilding(map, cfg, derived, 0, 'wall')).toEqual({ ok: true });
    expect(setDoorLocked(map, derived, door, true)).toEqual({ ok: true });
    expect(setDoorOpen(map, derived, door, true)).toEqual({ ok: true });
    expect(wreckTile(map, cfg, derived, wall)).toEqual({ ok: true });
    expect(repairTile(map, cfg, derived, wall)).toEqual({ ok: true });
    expect(removeBuilding(map, cfg, derived, 0, 'base')).toEqual({ ok: true });
    expect(setBuildable(map, derived, [0, 3], false)).toEqual({ ok: true });
    expect(derived.rev).toBe(map.rev);
    expect(map.rev).toBe(7);
    for (const t of [0, door, wall, 3]) expect(derived.pending).toContain(t);
    expect(new Set(derived.pending)).toEqual(new Set([0, door, wall, 3]));
  });

  it('an edit while derived data is stale leaves it alone (the next read rebuilds it in full)', () => {
    const map = mapFrom(rows);
    map.rev = 4;
    const derived = fakeDerived(3);
    expect(wreckTile(map, cfg, derived, wall)).toEqual({ ok: true });
    expect(map.rev).toBe(5);
    expect(derived.rev).toBe(3);
    expect(derived.pending).toEqual([]);
  });

  it('a rejected edit touches neither the map nor the derived data', () => {
    const map = mapFrom(rows);
    const derived = fakeDerived(map.rev);
    const before = JSON.stringify(map);
    expect(wreckTile(map, cfg, derived, 0)).toEqual({ ok: false, reason: 'empty' });
    expect(setBuildable(map, derived, [0, 2], false)).toEqual({ ok: false, reason: 'occupied' });
    expect(JSON.stringify(map)).toBe(before);
    expect(derived.rev).toBe(map.rev);
    expect(derived.pending).toEqual([]);
  });

  it('edits work without derived data too', () => {
    const map = mapFrom(rows);
    expect(placeBuilding(map, cfg, null, 3, 'door')).toEqual({ ok: true });
    expect(map.base['3']?.door).toEqual({ open: false, locked: false });
    expect(map.rev).toBe(1);
  });

  it('commands keep the world JSON-plain', () => {
    const world = worldOf(ALL);
    expect(JSON.parse(JSON.stringify(world.state.map))).toEqual(world.state.map);
  });
});

describe('a turret that takes a block of walls', () => {
  /** Walls from (1, 1) to (4, 3) on a map of 6 by 5. */
  const BLOCK = ['......', '.####.', '.####.', '.####.', '......'];
  const at = (x: number, y: number): number => index(6, x, y);
  const big = Object.keys(cfg.buildings).find((id) => cfg.buildings[id]!.w === 2 && cfg.buildings[id]!.h === 2)!;
  const build = (tile: number, def = big): GameCommand => ({ type: 'debug.build', tile, def });

  it('stands only on a whole block that stands, all of it, and never on another turret', () => {
    const world = worldOf(BLOCK);
    expect(rejects(world, build(at(4, 1)))).toBe('noMountBase');
    expect(rejects(world, build(at(5, 4)))).toBe('outOfBounds');
    expect(exec(world, { type: 'debug.wreck', tile: at(2, 2) })).toBe('ok');
    expect(rejects(world, build(at(1, 1)))).toBe('baseWrecked');
    expect(exec(world, { type: 'debug.repair', tile: at(2, 2) })).toBe('ok');
    expect(exec(world, build(at(2, 1)))).toBe('ok');
    expect(Object.keys(world.state.map.mount)).toEqual([String(at(2, 1))]);
    for (const [x, y] of [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2]] as const) expect(rejects(world, build(at(x, y)))).toBe('occupied');
    for (const [x, y] of [[2, 1], [3, 1], [2, 2], [3, 2]] as const) expect(rejects(world, build(at(x, y), 'turret'))).toBe('occupied');
    expect(exec(world, build(at(4, 1), 'turret'))).toBe('ok');
    expect(checkMapState(world.state.map, cfg)).toEqual([]);
  });

  it('falls with any of its four walls, and stands again only on all of them', () => {
    for (const [x, y] of [[2, 1], [3, 1], [2, 2], [3, 2]] as const) {
      const world = worldOf(BLOCK);
      exec(world, build(at(2, 1)));
      const gun = () => world.state.map.mount[String(at(2, 1))]!;
      expect(exec(world, { type: 'debug.wreck', tile: at(x, y) })).toBe('ok');
      expect(gun().wrecked).toBe(true);
      const other = x === 2 && y === 1 ? at(3, 2) : at(2, 1);
      expect(rejects(world, { type: 'debug.repair', tile: other })).toBe('baseWrecked');
      expect(exec(world, { type: 'debug.repair', tile: at(x, y) })).toBe('ok');
      expect(gun().wrecked).toBe(true);
      expect(exec(world, { type: 'debug.repair', tile: other })).toBe('ok');
      expect(gun().wrecked).toBe(false);
      expect(checkMapState(world.state.map, cfg)).toEqual([]);
    }
  });

  it('keeps each of its walls, and is taken off by any of its tiles', () => {
    for (const [x, y] of [[2, 1], [3, 1], [2, 2], [3, 2]] as const) {
      const world = worldOf(BLOCK);
      exec(world, build(at(2, 1)));
      expect(rejects(world, { type: 'debug.remove', tile: at(x, y), layer: 'base' })).toBe('mountAttached');
      expect(swapBase(world.state.map, cfg, null, at(x, y), 'door')).toEqual({ ok: false, reason: 'mountAttached' });
      expect(swapBase(world.state.map, cfg, null, at(x, y), 'boundWall')).toEqual({ ok: true });
      expect(exec(world, { type: 'debug.remove', tile: at(x, y), layer: 'mount' })).toBe('ok');
      expect(world.state.map.mount).toEqual({});
      expect(exec(world, { type: 'debug.remove', tile: at(x, y), layer: 'base' })).toBe('ok');
    }
  });

  it('is found broken by the invariants when a wall of it is missing, down or shared', () => {
    const { map } = worldOf(BLOCK).state;
    map.mount[String(at(2, 1))] = { def: big, wrecked: false, door: null };
    expect(checkMapState(map, cfg)).toEqual([]);
    const with_ = (change: (m: MapState) => void): string[] => {
      const other = structuredClone(map);
      change(other);
      return checkMapState(other, cfg);
    };
    expect(with_((m) => delete m.base[String(at(3, 2))])).not.toEqual([]);
    expect(with_((m) => (m.base[String(at(3, 2))]!.wrecked = true))).not.toEqual([]);
    expect(with_((m) => (m.base[String(at(3, 2))]!.def = 'door'))).not.toEqual([]);
    expect(with_((m) => (m.mount[String(at(3, 2))] = { def: 'turret', wrecked: true, door: null }))).not.toEqual([]);
    expect(with_((m) => (m.mount[String(at(1, 2))] = { def: big, wrecked: false, door: null }))).not.toEqual([]);
  });
});
