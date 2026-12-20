/**
 * Test helpers for the base grid: maps drawn as ASCII rows, and the commands that build the same map.
 * Used by tests and tools only. Plain engine code (no test framework), so it may sit next to the sim.
 *
 * Legend (one character per tile, rows top to bottom, all rows the same length):
 *   ' '  not buildable (off the machine)
 *   '.'  buildable, empty
 *   '#'  wall
 *   'T'  wall with a turret on it
 *   't'  wall with a wrecked turret on it
 *   'x'  wrecked wall
 *   'X'  wrecked wall with a wrecked turret on it
 *   'D'  door, closed, unlocked
 *   'L'  door, closed, locked
 *   'O'  door, open, unlocked
 *   'P'  door, open, locked
 *   'd'  wrecked door (closed, unlocked)
 *   'l'  wrecked door (closed, locked)
 */
import type { GameCommand } from '../types';
import type { Building, MapState, TileIndex } from './types';

interface Cell {
  base: Building | null;
  mount: Building | null;
}

function wall(wrecked: boolean): Building {
  return { def: 'wall', wrecked, door: null };
}

function turret(wrecked: boolean): Building {
  return { def: 'turret', wrecked, door: null };
}

function door(open: boolean, locked: boolean, wrecked: boolean): Building {
  return { def: 'door', wrecked, door: { open, locked } };
}

const LEGEND: Record<string, () => Cell> = {
  ' ': () => ({ base: null, mount: null }),
  '.': () => ({ base: null, mount: null }),
  '#': () => ({ base: wall(false), mount: null }),
  T: () => ({ base: wall(false), mount: turret(false) }),
  t: () => ({ base: wall(false), mount: turret(true) }),
  x: () => ({ base: wall(true), mount: null }),
  X: () => ({ base: wall(true), mount: turret(true) }),
  D: () => ({ base: door(false, false, false), mount: null }),
  L: () => ({ base: door(false, true, false), mount: null }),
  O: () => ({ base: door(true, false, false), mount: null }),
  P: () => ({ base: door(true, true, false), mount: null }),
  d: () => ({ base: door(false, false, true), mount: null }),
  l: () => ({ base: door(false, true, true), mount: null }),
};

function checkRows(rows: readonly string[]): { width: number; height: number } {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  if (height === 0 || width === 0) throw new Error('mapFrom: empty map');
  for (const row of rows) {
    if (row.length !== width) throw new Error(`mapFrom: row "${row}" has length ${row.length}, expected ${width}`);
    for (const ch of row) if (!(ch in LEGEND)) throw new Error(`mapFrom: unknown tile character "${ch}"`);
  }
  return { width, height };
}

/** A map drawn as ASCII rows (see the legend above), with rev 0. */
export function mapFrom(rows: readonly string[]): MapState {
  const { width, height } = checkRows(rows);
  const map: MapState = { width, height, buildable: [], base: {}, mount: {}, rev: 0 };
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const t = y * width + x;
      map.buildable.push(ch === ' ' ? 0 : 1);
      const cell = (LEGEND[ch] as () => Cell)();
      if (cell.base) map.base[String(t)] = cell.base;
      if (cell.mount) map.mount[String(t)] = cell.mount;
    });
  });
  return map;
}

/** Tile index of (x, y) in a map of this width. */
export function at(width: number, x: number, y: number): TileIndex {
  return y * width + x;
}

/** Every tile index whose character is `ch`, ascending. */
export function tilesOf(rows: readonly string[], ch: string): TileIndex[] {
  const { width } = checkRows(rows);
  const out: TileIndex[] = [];
  rows.forEach((row, y) => [...row].forEach((c, x) => c === ch && out.push(at(width, x, y))));
  return out;
}

/** The single tile whose character is `ch`. Throws unless there is exactly one. */
export function tileOf(rows: readonly string[], ch: string): TileIndex {
  const found = tilesOf(rows, ch);
  if (found.length !== 1) throw new Error(`tileOf: "${ch}" appears ${found.length} times`);
  return found[0] as TileIndex;
}

/**
 * The debug and player commands that build the drawn map from any state, tile by tile: debug.map, then
 * debug.build for the base and the mount, debug.door / door.lock for door state, and debug.wreck (which
 * wrecks a mount with its base). A mount cannot be wrecked alone, so 't' is built as wall + turret, wrecked,
 * then repaired once (repair fixes the base first and leaves the turret wrecked).
 */
export function commandsFor(rows: readonly string[]): GameCommand[] {
  const map = mapFrom(rows);
  const tiles = Array.from({ length: map.width * map.height }, (_, t) => t);
  const cmds: GameCommand[] = [
    { type: 'debug.map', width: map.width, height: map.height, buildable: tiles.filter((t) => map.buildable[t] === 1) },
  ];
  for (const t of tiles) {
    const base = map.base[String(t)];
    const mount = map.mount[String(t)];
    if (base) cmds.push({ type: 'debug.build', tile: t, def: base.def });
    if (mount) cmds.push({ type: 'debug.build', tile: t, def: mount.def });
    if (base?.door) {
      if (base.door.open) cmds.push({ type: 'debug.door', tile: t, open: true });
      if (base.door.locked) cmds.push({ type: 'door.lock', tile: t, locked: true });
    }
    if (base && (base.wrecked || mount?.wrecked)) cmds.push({ type: 'debug.wreck', tile: t });
    if (base && !base.wrecked && mount?.wrecked) cmds.push({ type: 'debug.repair', tile: t });
  }
  return cmds;
}

/** A copy of the map without `rev`, for comparing maps built different ways. */
export function withoutRev(map: MapState): Omit<MapState, 'rev'> {
  const { rev, ...rest } = map;
  void rev;
  return JSON.parse(JSON.stringify(rest)) as Omit<MapState, 'rev'>;
}

/** Small deterministic generator for property tests (mulberry32). Not for game code: use ctx.rng there. */
export function testRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
