/**
 * Map benchmark (for the record, not a CI gate).
 *   node dist/tools/mapbench.mjs [size=200] [reps=40]
 * Times, on a size x size map: the full derived-data build, paths corner to corner in both modes, and
 * the partial update after single edits (room labels and path grids) against a full rebuild. Prints the
 * median and the worst time of each, in milliseconds. Every partial result is checked against a full
 * rebuild at the end of each case, so a fast wrong answer cannot pass.
 */
import { defaultConfig } from '../src/config';
import { buildMapDerived, navGrid, refreshMapDerived, roomLabels } from '../src/sim/map/derive';
import { placeBuilding, removeBuilding, repairTile, setBuildable, setDoorLocked, wreckTile } from '../src/sim/map/edit';
import { checkMapDerived } from '../src/sim/map/invariants';
import type { MapDerived, MapState, PathMode, TileIndex } from '../src/sim/map/types';
import { findPath } from '../src/sim/pathfinding/pathfinding';

const size = Number(process.argv[2] ?? 200);
const reps = Number(process.argv[3] ?? 40);
const cfg = defaultConfig;
const idx = (x: number, y: number): TileIndex => y * size + x;

function emptyGrid(): MapState {
  return { width: size, height: size, buildable: new Array<number>(size * size).fill(1), base: {}, mount: {}, rev: 0 };
}

function put(map: MapState, t: TileIndex, def: string): void {
  const r = placeBuilding(map, cfg, null, t, def);
  if (!r.ok) throw new Error(`setup: ${def} at ${t}: ${r.reason}`);
}

/**
 * Many rooms: a block of 9 x 9 rooms (walls every 10 tiles) inside a 10-tile outside band, a door in the
 * middle of every wall segment, every fourth door locked.
 */
function roomGrid(): MapState {
  const map = emptyGrid();
  const lo = 10;
  const hi = size - 10;
  let doors = 0;
  for (let y = lo; y <= hi; y++) {
    for (let x = lo; x <= hi; x++) {
      const onX = (x - lo) % 10 === 0;
      const onY = (y - lo) % 10 === 0;
      if (!onX && !onY) continue;
      const doorSpot = (onY && !onX && (x - lo) % 10 === 5) || (onX && !onY && (y - lo) % 10 === 5);
      put(map, idx(x, y), doorSpot ? 'door' : 'wall');
      if (doorSpot && doors++ % 4 === 0) setDoorLocked(map, null, idx(x, y), true);
    }
  }
  return map;
}

/** One huge room: a ring of walls one tile inside the frame. */
function hugeRoom(): MapState {
  const map = emptyGrid();
  for (let i = 1; i < size - 1; i++) {
    put(map, idx(i, 1), 'wall');
    put(map, idx(i, size - 2), 'wall');
    if (i > 1 && i < size - 2) {
      put(map, idx(1, i), 'wall');
      put(map, idx(size - 2, i), 'wall');
    }
  }
  return map;
}

function now(): number {
  return performance.now();
}

function stats(times: number[]): string {
  const s = [...times].sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)] ?? 0;
  const max = s[s.length - 1] ?? 0;
  return `median ${med.toFixed(3)} ms, worst ${max.toFixed(3)} ms`;
}

function time(fn: () => void, n = reps): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = now();
    fn();
    out.push(now() - t0);
  }
  return out;
}

const lines: string[] = [];
function report(name: string, times: number[]): void {
  const line = `${name.padEnd(58)} ${stats(times)}`;
  lines.push(line);
  console.log(line);
}

function verify(name: string, map: MapState, derived: MapDerived): void {
  const broken = checkMapDerived(map, cfg, derived);
  if (broken.length > 0) {
    console.log(`FAIL ${name}: ${broken.slice(0, 3).join('; ')}`);
    process.exitCode = 1;
  }
}

/** Times `edits` alternately applied (each followed by a read), partial update included. */
function editCase(name: string, make: () => MapState, edits: ((map: MapState, d: MapDerived) => void)[]): void {
  const map = make();
  const derived = buildMapDerived(map, cfg);
  let k = 0;
  const times = time(() => {
    (edits[k++ % edits.length] as (m: MapState, d: MapDerived) => void)(map, derived);
    roomLabels(map, cfg, derived);
  });
  report(name, times);
  verify(name, map, derived);
}

console.log(`map bench ${size} x ${size}, ${reps} repetitions per case`);

// Full rebuilds.
{
  const open = emptyGrid();
  const rooms = roomGrid();
  const huge = hugeRoom();
  report('full build: open map', time(() => buildMapDerived(open, cfg)));
  report('full build: 324 rooms with doors', time(() => buildMapDerived(rooms, cfg)));
  report('full build: one huge room', time(() => buildMapDerived(huge, cfg)));
  const d = buildMapDerived(rooms, cfg);
  report('full refresh after an out-of-band change (rev mismatch)', time(() => {
    d.rev = -1;
    refreshMapDerived(rooms, cfg, d);
  }));
}

// Paths.
{
  const open = emptyGrid();
  const rooms = roomGrid();
  for (const [label, map] of [['open map', open], ['324 rooms', rooms]] as [string, MapState][]) {
    const derived = buildMapDerived(map, cfg);
    for (const mode of ['auto', 'ordered'] as PathMode[]) {
      const grid = navGrid(map, cfg, derived, mode);
      // The room grid's centre room: walls sit on every tenth line from 10, so (105, 105) is a room's middle.
      const goal = label === 'open map' ? idx(size - 1, size - 1) : idx((size >> 1) + 5, (size >> 1) + 5);
      let steps = 0;
      const times = time(() => {
        steps = findPath(grid, idx(0, 0), goal).length;
      });
      if (steps === 0) {
        console.log(`FAIL path (${label}, ${mode}): no path found`);
        process.exitCode = 1;
      }
      report(`path corner to ${label === 'open map' ? 'corner' : 'centre room'} (${label}, ${mode}, ${steps} steps)`, times);
    }
  }
}

// Partial updates after one edit, then a read.
{
  const inner = idx(20, 15); // wall between two rooms of the room grid
  const outer = idx(15, 10); // outer wall of the room grid (room <-> outside)
  const door = idx(15, 20); // a door of the room grid
  const roomTile = idx(13, 13); // inside a room
  editCase('wreck / repair a wall between two rooms', roomGrid, [
    (m, d) => wreckTile(m, cfg, d, inner),
    (m, d) => repairTile(m, cfg, d, inner),
  ]);
  editCase('wreck / repair an outer wall (room <-> outside)', roomGrid, [
    (m, d) => wreckTile(m, cfg, d, outer),
    (m, d) => repairTile(m, cfg, d, outer),
  ]);
  editCase('lock / unlock a door (path grids only)', roomGrid, [
    (m, d) => setDoorLocked(m, d, door, true),
    (m, d) => setDoorLocked(m, d, door, false),
  ]);
  editCase('take a room tile off the machine / put it back', roomGrid, [
    (m, d) => setBuildable(m, d, [roomTile], false),
    (m, d) => setBuildable(m, d, [roomTile], true),
  ]);
  editCase('build / remove a wall mid open map (long outside flood)', emptyGrid, [
    (m, d) => placeBuilding(m, cfg, d, idx(size >> 1, size >> 1), 'wall'),
    (m, d) => removeBuilding(m, cfg, d, idx(size >> 1, size >> 1), 'base'),
  ]);
  editCase('build / remove a wall in the open outside band', roomGrid, [
    (m, d) => placeBuilding(m, cfg, d, idx(4, 4), 'wall'),
    (m, d) => removeBuilding(m, cfg, d, idx(4, 4), 'base'),
  ]);
  const pocket = (): MapState => {
    const m = roomGrid();
    for (const [x, y] of [[3, 2], [2, 3], [4, 3]] as [number, number][]) put(m, idx(x, y), 'wall');
    return m;
  };
  editCase('close / open a 1-tile pocket in the outside band', pocket, [
    (m, d) => placeBuilding(m, cfg, d, idx(3, 4), 'wall'),
    (m, d) => removeBuilding(m, cfg, d, idx(3, 4), 'base'),
  ]);
  editCase('wreck / repair the wall of one huge room', hugeRoom, [
    (m, d) => wreckTile(m, cfg, d, idx(size >> 1, 1)),
    (m, d) => repairTile(m, cfg, d, idx(size >> 1, 1)),
  ]);
  editCase('build / remove a pillar inside one huge room', hugeRoom, [
    (m, d) => placeBuilding(m, cfg, d, idx(size >> 1, size >> 1), 'wall'),
    (m, d) => removeBuilding(m, cfg, d, idx(size >> 1, size >> 1), 'base'),
  ]);
}

console.log(process.exitCode ? 'mapbench: FAILED a correctness check' : 'mapbench: done, every partial update matched a full rebuild');
