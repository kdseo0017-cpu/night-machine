import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core/serialize';
import { createGameSim } from '..';
import { buildMapDerived, isEnclosed, refreshMapDerived, roomLabels } from './derive';
import { placeBuilding, removeBuilding, repairTile, setBuildable, setDoorLocked, setDoorOpen, swapBase, wreckTile } from './edit';
import { checkMapDerived, oracleRoomOf } from './invariants';
import { at, commandsFor, mapFrom, testRandom } from './testHelpers';
import type { MapDerived, MapState } from './types';
import { ROOM_BOUNDARY, ROOM_OUTSIDE } from './types';

const cfg = defaultConfig;

/**
 * Room labels drawn as rows: '#' = room boundary, '-' = outside, rooms as 'a', 'b', ... in ascending key
 * order (so 'a' is the room whose smallest tile comes first).
 */
function picture(map: MapState, labels: Int32Array): string[] {
  const keys = [...new Set(Array.from(labels).filter((v) => v >= 0))].sort((p, q) => p - q);
  const rows: string[] = [];
  for (let y = 0; y < map.height; y++) {
    let row = '';
    for (let x = 0; x < map.width; x++) {
      const v = labels[at(map.width, x, y)] as number;
      row += v === ROOM_BOUNDARY ? '#' : v === ROOM_OUTSIDE ? '-' : String.fromCharCode(97 + keys.indexOf(v));
    }
    rows.push(row);
  }
  return rows;
}

/** Full rebuild, drawn. */
function roomsOf(rows: readonly string[]): string[] {
  const map = mapFrom(rows);
  return picture(map, roomLabels(map, cfg, buildMapDerived(map, cfg)));
}

/** A map with derived data kept up to date by partial updates. */
function live(rows: readonly string[]): { map: MapState; derived: MapDerived; draw: () => string[] } {
  const map = mapFrom(rows);
  const derived = buildMapDerived(map, cfg);
  const draw = (): string[] => {
    const labels = roomLabels(map, cfg, derived);
    expect(checkMapDerived(map, cfg, derived)).toEqual([]);
    return picture(map, labels);
  };
  return { map, derived, draw };
}

const RING = [
  '.......',
  '.#####.',
  '.#...#.',
  '.#...#.',
  '.#####.',
  '.......',
];
const RING_ROOMS = [
  '-------',
  '-#####-',
  '-#aaa#-',
  '-#aaa#-',
  '-#####-',
  '-------',
];

function withTile(rows: readonly string[], x: number, y: number, ch: string): string[] {
  return rows.map((row, i) => (i === y ? row.slice(0, x) + ch + row.slice(x + 1) : row));
}

describe('room labels (full rebuild)', () => {
  it('a ring of walls makes a room; its key is its smallest tile index', () => {
    expect(roomsOf(RING)).toEqual(RING_ROOMS);
    const map = mapFrom(RING);
    const labels = roomLabels(map, cfg, buildMapDerived(map, cfg));
    expect(labels[at(7, 2, 2)]).toBe(at(7, 2, 2));
    expect(labels[at(7, 4, 3)]).toBe(at(7, 2, 2));
  });

  it('isEnclosed is true exactly on room tiles; never on walls, outside or off the grid', () => {
    const map = mapFrom(RING);
    const derived = buildMapDerived(map, cfg);
    expect(isEnclosed(map, cfg, derived, at(7, 3, 3))).toBe(true);
    expect(isEnclosed(map, cfg, derived, at(7, 1, 1))).toBe(false);
    expect(isEnclosed(map, cfg, derived, at(7, 0, 0))).toBe(false);
    expect(isEnclosed(map, cfg, derived, -1)).toBe(false);
    expect(isEnclosed(map, cfg, derived, 42)).toBe(false);
  });

  it('a door in the ring keeps the room closed, whether it is closed, open or locked', () => {
    for (const ch of ['D', 'O', 'L', 'P']) expect(roomsOf(withTile(RING, 1, 2, ch))).toEqual(RING_ROOMS);
  });

  it('a turret on the ring changes nothing, even a wrecked one on an intact wall', () => {
    for (const ch of ['T', 't']) expect(roomsOf(withTile(RING, 3, 1, ch))).toEqual(RING_ROOMS);
  });

  it('a wreck in the ring breaks the room (wall, wall with turret, or door)', () => {
    for (const ch of ['x', 'X', 'd', 'l']) {
      expect(roomsOf(withTile(RING, 1, 2, ch))).toEqual([
        '-------',
        '-#####-',
        '-----#-',
        '-#---#-',
        '-#####-',
        '-------',
      ]);
    }
  });

  it('a tile off the machine inside the ring lets the outside in', () => {
    expect(roomsOf(withTile(RING, 3, 2, ' '))).toEqual([
      '-------',
      '-#####-',
      '-#---#-',
      '-#---#-',
      '-#####-',
      '-------',
    ]);
  });

  it('walls on the frame border close a room; the frame border itself is not a wall', () => {
    expect(roomsOf(['#####', '#...#', '#####'])).toEqual(['#####', '#aaa#', '#####']);
    expect(roomsOf(['#...#', '#...#', '#####'])).toEqual(['#---#', '#---#', '#####']);
  });

  it('two rooms sharing a wall get different keys, each its own smallest tile', () => {
    const rows = ['.........', '.#######.', '.#..#..#.', '.#..#..#.', '.#######.', '.........'];
    expect(roomsOf(rows)).toEqual(['---------', '-#######-', '-#aa#bb#-', '-#aa#bb#-', '-#######-', '---------']);
    const map = mapFrom(rows);
    const labels = roomLabels(map, cfg, buildMapDerived(map, cfg));
    expect(labels[at(9, 3, 3)]).toBe(at(9, 2, 2));
    expect(labels[at(9, 6, 3)]).toBe(at(9, 5, 2));
  });

  it('a room inside a room', () => {
    const rows = [
      '.........',
      '.#######.',
      '.#.....#.',
      '.#.###.#.',
      '.#.#.#.#.',
      '.#.###.#.',
      '.#.....#.',
      '.#######.',
      '.........',
    ];
    expect(roomsOf(rows)).toEqual([
      '---------',
      '-#######-',
      '-#aaaaa#-',
      '-#a###a#-',
      '-#a#b#a#-',
      '-#a###a#-',
      '-#aaaaa#-',
      '-#######-',
      '---------',
    ]);
  });

  it('rooms connect through tile edges, not corners', () => {
    expect(roomsOf(['.....', '..#..', '.#.#.', '..#..', '.....'])).toEqual(['-----', '--#--', '-#a#-', '--#--', '-----']);
  });

  it('a lone pillar or a map with no walls has no rooms', () => {
    expect(roomsOf(['...', '.#.', '...'])).toEqual(['---', '-#-', '---']);
    expect(roomsOf(['.'])).toEqual(['-']);
    expect(roomsOf([' '])).toEqual(['-']);
  });

  it('the oracle used by the invariants agrees on all the pictures above', () => {
    for (const rows of [RING, withTile(RING, 1, 2, 'x'), withTile(RING, 3, 2, ' '), ['#####', '#...#', '#####']]) {
      const map = mapFrom(rows);
      expect(picture(map, oracleRoomOf(map, cfg))).toEqual(roomsOf(rows));
    }
  });
});

describe('room labels after edits (partial update = full rebuild)', () => {
  it('closing the last gap of a ring makes a room; opening it again lets the outside back in', () => {
    const { map, derived, draw } = live(withTile(RING, 3, 1, '.'));
    expect(draw()[2]).toBe('-#---#-');
    expect(placeBuilding(map, cfg, derived, at(7, 3, 1), 'wall')).toEqual({ ok: true });
    expect(draw()).toEqual(RING_ROOMS);
    expect(removeBuilding(map, cfg, derived, at(7, 3, 1), 'base')).toEqual({ ok: true });
    expect(draw()[2]).toBe('-#---#-');
  });

  it('a wreck breaks the room and the repair restores it with the same key', () => {
    const { map, derived, draw } = live(RING);
    const key = roomLabels(map, cfg, derived)[at(7, 2, 2)];
    expect(wreckTile(map, cfg, derived, at(7, 5, 3))).toEqual({ ok: true });
    expect(draw()[3]).toBe('-#-----');
    expect(repairTile(map, cfg, derived, at(7, 5, 3))).toEqual({ ok: true });
    expect(draw()).toEqual(RING_ROOMS);
    expect(roomLabels(map, cfg, derived)[at(7, 2, 2)]).toBe(key);
  });

  it('door state never changes rooms', () => {
    const { map, derived, draw } = live(withTile(RING, 1, 2, 'D'));
    const door = at(7, 1, 2);
    expect(setDoorOpen(map, derived, door, true)).toEqual({ ok: true });
    expect(draw()).toEqual(RING_ROOMS);
    expect(setDoorLocked(map, derived, door, true)).toEqual({ ok: true });
    expect(draw()).toEqual(RING_ROOMS);
  });

  it('a wall across a room splits it in two; wrecking it merges them again', () => {
    const { map, derived, draw } = live(['.......', '.#####.', '.#...#.', '.#...#.', '.#...#.', '.#####.', '.......']);
    expect(placeBuilding(map, cfg, derived, at(7, 2, 3), 'wall')).toEqual({ ok: true });
    expect(placeBuilding(map, cfg, derived, at(7, 3, 3), 'wall')).toEqual({ ok: true });
    expect(draw()).toEqual(['-------', '-#####-', '-#aaa#-', '-###a#-', '-#aaa#-', '-#####-', '-------']);
    expect(placeBuilding(map, cfg, derived, at(7, 4, 3), 'wall')).toEqual({ ok: true });
    expect(draw()).toEqual(['-------', '-#####-', '-#aaa#-', '-#####-', '-#bbb#-', '-#####-', '-------']);
    expect(roomLabels(map, cfg, derived)[at(7, 2, 4)]).toBe(at(7, 2, 4));
    expect(wreckTile(map, cfg, derived, at(7, 3, 3))).toEqual({ ok: true });
    expect(draw()).toEqual(['-------', '-#####-', '-#aaa#-', '-##a##-', '-#aaa#-', '-#####-', '-------']);
  });

  it('taking a tile inside a room off the machine opens it; putting it back closes it', () => {
    const { map, derived, draw } = live(RING);
    expect(setBuildable(map, derived, [at(7, 4, 3)], false)).toEqual({ ok: true });
    expect(draw()[3]).toBe('-#---#-');
    expect(setBuildable(map, derived, [at(7, 4, 3)], true)).toEqual({ ok: true });
    expect(draw()).toEqual(RING_ROOMS);
  });

  it('a pocket that was off the machine becomes a room when it is made buildable', () => {
    const { map, derived, draw } = live(['#####', '#   #', '#####']);
    expect(draw()).toEqual(['#####', '#---#', '#####']);
    expect(setBuildable(map, derived, [6, 7], true)).toEqual({ ok: true });
    expect(draw()).toEqual(['#####', '#---#', '#####']);
    expect(setBuildable(map, derived, [8], true)).toEqual({ ok: true });
    expect(draw()).toEqual(['#####', '#aaa#', '#####']);
  });

  it('several edits between reads are applied together', () => {
    const { map, derived, draw } = live(withTile(withTile(RING, 3, 1, '.'), 3, 4, '.'));
    expect(placeBuilding(map, cfg, derived, at(7, 3, 1), 'wall')).toEqual({ ok: true });
    expect(placeBuilding(map, cfg, derived, at(7, 3, 4), 'door')).toEqual({ ok: true });
    expect(placeBuilding(map, cfg, derived, at(7, 3, 2), 'wall')).toEqual({ ok: true });
    expect(derived.pending.length).toBeGreaterThan(0);
    expect(draw()).toEqual(['-------', '-#####-', '-#a#a#-', '-#aaa#-', '-#####-', '-------']);
    expect(derived.pending).toEqual([]);
  });

  it('a map changed outside the edit functions is rebuilt in full once its rev moves', () => {
    const map = mapFrom(RING);
    const derived = buildMapDerived(map, cfg);
    map.base[String(at(7, 1, 2))] = { def: 'wall', wrecked: true, door: null };
    map.rev += 1;
    refreshMapDerived(map, cfg, derived);
    expect(picture(map, derived.roomOf)[3]).toBe('-#---#-');
    expect(checkMapDerived(map, cfg, derived)).toEqual([]);
  });

  it('random edit sequences: partial updates always equal a full rebuild', () => {
    const sizes: [number, number][] = [[1, 1], [1, 6], [6, 1], [2, 2], [5, 5], [8, 6], [11, 11]];
    const defs = Object.keys(cfg.buildings);
    for (let seed = 1; seed <= 40; seed++) {
      const rnd = testRandom(seed);
      const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)] as T;
      const [width, height] = sizes[seed % sizes.length] as [number, number];
      const n = width * height;
      const map: MapState = { width, height, buildable: [], base: {}, mount: {}, rev: 0 };
      for (let t = 0; t < n; t++) map.buildable.push(rnd() < 0.9 ? 1 : 0);
      const derived = buildMapDerived(map, cfg);
      const tile = (): number => Math.floor(rnd() * n);
      for (let step = 0; step < 120; step++) {
        const op = Math.floor(rnd() * 10);
        if (op === 9) swapBase(map, cfg, derived, tile(), pick(defs));
        else if (op <= 2) placeBuilding(map, cfg, derived, tile(), op === 2 ? pick(defs) : 'wall');
        else if (op === 3) removeBuilding(map, cfg, derived, tile(), rnd() < 0.7 ? 'base' : 'mount');
        else if (op === 4) wreckTile(map, cfg, derived, tile());
        else if (op === 5) repairTile(map, cfg, derived, tile());
        else if (op === 6) setDoorLocked(map, derived, tile(), rnd() < 0.5);
        else if (op === 7) setDoorOpen(map, derived, tile(), rnd() < 0.5);
        else setBuildable(map, derived, [tile(), tile()].slice(0, 1 + Math.floor(rnd() * 2)), rnd() < 0.6);
        if (rnd() < 0.5) {
          const broken = checkMapDerived(map, cfg, derived);
          if (broken.length > 0) throw new Error(`seed ${seed} step ${step}: ${broken.join('; ')}`);
        }
      }
      expect(checkMapDerived(map, cfg, derived)).toEqual([]);
    }
  });

  it('random edits on maps full of rooms (wall and door lattices): partial updates always equal a full rebuild', () => {
    let roomStates = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const rnd = testRandom(1000 + seed);
      const width = 4 + Math.floor(rnd() * 14);
      const height = 4 + Math.floor(rnd() * 14);
      const n = width * height;
      const step = 2 + Math.floor(rnd() * 3);
      const map: MapState = { width, height, buildable: new Array<number>(n).fill(1), base: {}, mount: {}, rev: 0 };
      for (let t = 0; t < n; t++) {
        const x = t % width;
        const y = (t - x) / width;
        if (x % step !== 0 && y % step !== 0) continue;
        placeBuilding(map, cfg, null, t, rnd() < 0.15 ? 'door' : 'wall');
        if (rnd() < 0.2) placeBuilding(map, cfg, null, t, 'turret');
      }
      const derived = buildMapDerived(map, cfg);
      const tile = (): number => Math.floor(rnd() * n);
      for (let k = 0; k < 150; k++) {
        const batch = 1 + Math.floor(rnd() * 5);
        for (let e = 0; e < batch; e++) {
          const op = Math.floor(rnd() * 8);
          const t = tile();
          if (op === 0) wreckTile(map, cfg, derived, t);
          else if (op === 1) repairTile(map, cfg, derived, t);
          else if (op === 2) removeBuilding(map, cfg, derived, t, 'mount');
          else if (op === 3) removeBuilding(map, cfg, derived, t, 'base');
          else if (op === 4) placeBuilding(map, cfg, derived, t, rnd() < 0.3 ? 'door' : 'wall');
          else if (op === 5) setDoorLocked(map, derived, t, rnd() < 0.5);
          else if (op === 6) setBuildable(map, derived, [t], false);
          else setBuildable(map, derived, [t], true);
        }
        const broken = checkMapDerived(map, cfg, derived);
        if (broken.length > 0) throw new Error(`seed ${seed} batch ${k}: ${broken.join('; ')}`);
        if (derived.roomOf.some((v) => v >= 0)) roomStates++;
      }
    }
    // The generator must really produce rooms, or this test would prove little.
    expect(roomStates).toBeGreaterThan(30 * 150 * 0.5);
  });
});

describe('derived data stays outside the world', () => {
  const sim = createGameSim();

  it('reading rooms never changes the world hash, and a loaded world rebuilds the same rooms', () => {
    const world = sim.createWorld(3);
    expect(sim.step(world, commandsFor(RING)).rejected).toEqual([]);
    const hash = hashWorld(world);
    const labels = Array.from(roomLabels(world.state.map, cfg, sim.derived(world).map));
    expect(hashWorld(world)).toBe(hash);
    expect(picture(world.state.map, Int32Array.from(labels))).toEqual(RING_ROOMS);
    const loaded = loadWorld(saveWorld(world), cfg.version);
    expect(Array.from(roomLabels(loaded.state.map, cfg, sim.derived(loaded).map))).toEqual(labels);
    expect(JSON.stringify(loaded)).not.toContain('roomOf');
  });

  it('commands keep the derived data of the world current', () => {
    const world = sim.createWorld(4);
    expect(sim.step(world, commandsFor(withTile(RING, 3, 1, '.'))).rejected).toEqual([]);
    const derived = sim.derived(world).map;
    expect(isEnclosed(world.state.map, cfg, derived, at(7, 3, 3))).toBe(false);
    expect(sim.step(world, [{ type: 'debug.build', tile: at(7, 3, 1), def: 'door' }]).rejected).toEqual([]);
    expect(isEnclosed(world.state.map, cfg, sim.derived(world).map, at(7, 3, 3))).toBe(true);
    expect(checkMapDerived(world.state.map, cfg, sim.derived(world).map)).toEqual([]);
  });
});
