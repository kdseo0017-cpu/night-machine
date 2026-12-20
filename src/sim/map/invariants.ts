/**
 * Map invariants: rules that must hold after every tick. Checked on every step of the CI determinism run
 * (tools/determinism.ts) and in tests. Each returns one message per broken rule; [] means all good.
 *
 * The rules are restated here from the director decisions and the contracts in ./types, independently of
 * the implementation in ./tiles and ./derive, so these checks act as an oracle for it.
 */
import type { BuildingDef, GameConfig } from '../../config';
import { buildMapDerived, refreshMapDerived } from './derive';
import { blocksMove, blocksSight, isOutsideSeed, isRoomBoundary } from './tiles';
import type { Building, MapDerived, MapState, PathMode, TileIndex } from './types';
import { ROOM_BOUNDARY, ROOM_OUTSIDE } from './types';

const DX = [0, -1, 1, 0] as const;
const DY = [-1, 0, 0, 1] as const;

function size(map: MapState): number {
  return map.width * map.height;
}

function inRange(map: MapState, tile: TileIndex): boolean {
  return Number.isInteger(tile) && tile >= 0 && tile < size(map);
}

function neighbours(map: MapState, tile: TileIndex): TileIndex[] {
  const x = tile % map.width;
  const y = (tile - x) / map.width;
  const out: TileIndex[] = [];
  for (let k = 0; k < 4; k++) {
    const nx = x + (DX[k] ?? 0);
    const ny = y + (DY[k] ?? 0);
    if (nx >= 0 && ny >= 0 && nx < map.width && ny < map.height) out.push(ny * map.width + nx);
  }
  return out;
}

function intact(map: MapState, config: GameConfig, tile: TileIndex): { b: Building; def: BuildingDef }[] {
  const out: { b: Building; def: BuildingDef }[] = [];
  for (const b of [map.base[String(tile)], map.mount[String(tile)]]) {
    if (!b || b.wrecked) continue;
    const def = config.buildings[b.def];
    if (def) out.push({ b, def });
  }
  return out;
}

/** Movement rule: walls block; off-machine tiles block; automatic movement never crosses a locked door. */
export function ruleBlocksMove(map: MapState, config: GameConfig, tile: TileIndex, mode: PathMode): boolean {
  if (!inRange(map, tile)) return true;
  if (map.buildable[tile] !== 1) return true;
  for (const { b, def } of intact(map, config, tile)) {
    if (def.blocksMove) return true;
    if (mode === 'auto' && b.door !== null && b.door.locked) return true;
  }
  return false;
}

/** Sight rule: an intact sight-blocking building blocks, except an open door. Wrecks never block. */
export function ruleBlocksSight(map: MapState, config: GameConfig, tile: TileIndex): boolean {
  if (!inRange(map, tile)) return false;
  return intact(map, config, tile).some(({ b, def }) => def.blocksSight && !(b.door !== null && b.door.open));
}

/** Room rule: an intact room-boundary building makes the tile part of a room's wall. Wrecks break rooms. */
export function ruleRoomBoundary(map: MapState, config: GameConfig, tile: TileIndex): boolean {
  if (!inRange(map, tile)) return false;
  return intact(map, config, tile).some(({ def }) => def.roomBoundary);
}

function ruleSeed(map: MapState, config: GameConfig, tile: TileIndex): boolean {
  if (!inRange(map, tile) || ruleRoomBoundary(map, config, tile)) return false;
  const x = tile % map.width;
  const y = (tile - x) / map.width;
  const border = x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
  return map.buildable[tile] !== 1 || border;
}

/** Room labels computed the plain way (oracle for the derived room labels). */
export function oracleRoomOf(map: MapState, config: GameConfig): Int32Array {
  const n = size(map);
  const UNSET = -3;
  const out = new Int32Array(n).fill(UNSET);
  for (let t = 0; t < n; t++) if (ruleRoomBoundary(map, config, t)) out[t] = ROOM_BOUNDARY;
  const flood = (seeds: TileIndex[], label: (tiles: TileIndex[]) => number): void => {
    const seen: TileIndex[] = [];
    const queue = seeds.filter((t) => out[t] === UNSET);
    for (const t of queue) out[t] = -4;
    while (queue.length > 0) {
      const t = queue.shift() as TileIndex;
      seen.push(t);
      for (const m of neighbours(map, t)) {
        if (out[m] !== UNSET) continue;
        out[m] = -4;
        queue.push(m);
      }
    }
    const value = label(seen);
    for (const t of seen) out[t] = value;
  };
  const seeds: TileIndex[] = [];
  for (let t = 0; t < n; t++) if (ruleSeed(map, config, t)) seeds.push(t);
  flood(seeds, () => ROOM_OUTSIDE);
  for (let t = 0; t < n; t++) if (out[t] === UNSET) flood([t], (tiles) => Math.min(...tiles));
  return out;
}

/** The map state is well formed and follows the placement rules. */
export function checkMapState(map: MapState, config: GameConfig): string[] {
  const broken: string[] = [];
  const n = size(map);
  if (!Number.isInteger(map.width) || !Number.isInteger(map.height) || map.width < 0 || map.height < 0) {
    broken.push(`map size ${map.width} x ${map.height} is not two non-negative integers`);
    return broken;
  }
  if (map.buildable.length !== n) broken.push(`buildable has ${map.buildable.length} entries, expected ${n}`);
  map.buildable.forEach((v, t) => {
    if (v !== 0 && v !== 1) broken.push(`buildable[${t}] = ${String(v)} (expected 0 or 1)`);
  });
  if (!Number.isInteger(map.rev) || map.rev < 0) broken.push(`rev ${map.rev} is not a non-negative integer`);
  for (const layer of ['base', 'mount'] as const) {
    for (const [key, b] of Object.entries(map[layer])) {
      const tile = Number(key);
      if (String(tile) !== key || !inRange(map, tile)) {
        broken.push(`${layer} key "${key}" is not a tile index of this map`);
        continue;
      }
      if (map.buildable[tile] !== 1) broken.push(`${layer} building on tile ${tile}, which is not buildable`);
      const def = config.buildings[b.def];
      if (!def) {
        broken.push(`${layer} building on tile ${tile} has unknown def "${b.def}"`);
        continue;
      }
      if (def.layer !== layer) broken.push(`"${b.def}" is a ${def.layer} building but sits in the ${layer} layer at ${tile}`);
      if (typeof b.wrecked !== 'boolean') broken.push(`${layer} building at ${tile} has a non-boolean wrecked flag`);
      if (def.door) {
        if (b.door === null || typeof b.door.open !== 'boolean' || typeof b.door.locked !== 'boolean') {
          broken.push(`door at ${tile} has no valid door state`);
        }
      } else if (b.door !== null) {
        broken.push(`non-door "${b.def}" at ${tile} carries door state`);
      }
    }
  }
  for (const [key, m] of Object.entries(map.mount)) {
    const base = map.base[key];
    const baseDef = base ? config.buildings[base.def] : undefined;
    if (!base || !baseDef) {
      broken.push(`mount "${m.def}" at ${key} has no base building`);
      continue;
    }
    if (!baseDef.mountable) broken.push(`mount "${m.def}" at ${key} sits on "${base.def}", which is not mountable`);
    // Director decision 2026-12-19: doors and turrets cannot share a tile.
    if (baseDef.door) broken.push(`door and mount "${m.def}" share tile ${key}`);
    // Director decision 2026-12-19: when a wall falls, the turret on it drops and is wrecked in place.
    if (base.wrecked && !m.wrecked) broken.push(`mount "${m.def}" at ${key} is intact on a wrecked base`);
  }
  return broken;
}

/** The tile queries follow the rules on every tile; wrecks are always passable, see-through and no boundary. */
export function checkTileRules(map: MapState, config: GameConfig): string[] {
  const broken: string[] = [];
  for (let t = 0; t < size(map); t++) {
    for (const mode of ['auto', 'ordered'] as const) {
      if (blocksMove(map, config, t, mode) !== ruleBlocksMove(map, config, t, mode)) broken.push(`blocksMove(${t}, ${mode}) breaks the movement rule`);
    }
    if (blocksSight(map, config, t) !== ruleBlocksSight(map, config, t)) broken.push(`blocksSight(${t}) breaks the sight rule`);
    if (isRoomBoundary(map, config, t) !== ruleRoomBoundary(map, config, t)) broken.push(`isRoomBoundary(${t}) breaks the room rule`);
    if (isOutsideSeed(map, config, t) !== ruleSeed(map, config, t)) broken.push(`isOutsideSeed(${t}) breaks the outside rule`);
    const here = [map.base[String(t)], map.mount[String(t)]].filter((b): b is Building => b !== undefined);
    if (here.length > 0 && here.every((b) => b.wrecked)) {
      if (map.buildable[t] === 1 && (blocksMove(map, config, t, 'auto') || blocksMove(map, config, t, 'ordered'))) broken.push(`wreck at ${t} blocks movement`);
      if (blocksSight(map, config, t)) broken.push(`wreck at ${t} blocks sight`);
      if (isRoomBoundary(map, config, t)) broken.push(`wreck at ${t} is a room boundary`);
    }
  }
  return broken;
}

function compareArrays(name: string, got: ArrayLike<number>, want: ArrayLike<number>, broken: string[]): void {
  if (got.length !== want.length) {
    broken.push(`${name}: length ${got.length}, expected ${want.length}`);
    return;
  }
  for (let i = 0; i < want.length; i++) {
    if (got[i] !== want[i]) {
      broken.push(`${name}[${i}] = ${got[i]}, a full rebuild gives ${want[i]}`);
      return;
    }
  }
}

/**
 * Derived data brought up to date by partial updates equals a full rebuild, and the full rebuild equals the
 * plain restatement of the rules (path grids and the room oracle). Refreshes `derived` as a read would.
 */
export function checkMapDerived(map: MapState, config: GameConfig, derived: MapDerived): string[] {
  const broken: string[] = [];
  refreshMapDerived(map, config, derived);
  const fresh = buildMapDerived(map, config);
  if (derived.rev !== map.rev) broken.push(`derived rev ${derived.rev} after refresh, map rev ${map.rev}`);
  if (derived.pending.length !== 0) broken.push(`${derived.pending.length} pending tiles after refresh`);
  if (derived.width !== map.width || derived.height !== map.height) broken.push(`derived size ${derived.width} x ${derived.height}, map ${map.width} x ${map.height}`);
  compareArrays('buildable', derived.buildable, fresh.buildable, broken);
  compareArrays('passableAuto', derived.passableAuto, fresh.passableAuto, broken);
  compareArrays('passableOrdered', derived.passableOrdered, fresh.passableOrdered, broken);
  compareArrays('moveCost', derived.moveCost, fresh.moveCost, broken);
  compareArrays('roomOf', derived.roomOf, fresh.roomOf, broken);
  const n = size(map);
  const ruleAuto = Uint8Array.from({ length: n }, (_, t) => (ruleBlocksMove(map, config, t, 'auto') ? 0 : 1));
  const ruleOrdered = Uint8Array.from({ length: n }, (_, t) => (ruleBlocksMove(map, config, t, 'ordered') ? 0 : 1));
  compareArrays('full rebuild passableAuto vs the movement rule', fresh.passableAuto, ruleAuto, broken);
  compareArrays('full rebuild passableOrdered vs the movement rule', fresh.passableOrdered, ruleOrdered, broken);
  compareArrays('full rebuild roomOf vs the room oracle', fresh.roomOf, oracleRoomOf(map, config), broken);
  return broken;
}

/**
 * A path (tiles after `start`) moves one 4-neighbour step at a time and never enters a tile the rules close
 * to this mode: no wall, no off-machine tile, and for automatic movement no locked door.
 */
export function checkPath(map: MapState, config: GameConfig, start: TileIndex, path: readonly TileIndex[], mode: PathMode): string[] {
  const broken: string[] = [];
  let prev = start;
  for (const t of path) {
    if (!inRange(map, t)) {
      broken.push(`path leaves the map at ${t}`);
      return broken;
    }
    if (!neighbours(map, prev).includes(t)) broken.push(`path jumps from ${prev} to ${t}`);
    if (ruleBlocksMove(map, config, t, mode)) {
      const door = map.base[String(t)]?.door;
      const why = mode === 'auto' && door && door.locked && !map.base[String(t)]?.wrecked ? 'a locked door' : 'a blocked tile';
      broken.push(`${mode} path enters ${why} at ${t}`);
    }
    prev = t;
  }
  return broken;
}

/** Fewest steps from start to goal under the rules (every step costs the same); -1 if unreachable. */
export function shortestSteps(map: MapState, config: GameConfig, start: TileIndex, goal: TileIndex, mode: PathMode): number {
  if (!inRange(map, start) || !inRange(map, goal)) return -1;
  if (start === goal) return 0;
  if (ruleBlocksMove(map, config, goal, mode)) return -1;
  const dist = new Map<TileIndex, number>([[start, 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const t = queue[head] as TileIndex;
    for (const m of neighbours(map, t)) {
      if (dist.has(m) || ruleBlocksMove(map, config, m, mode)) continue;
      const d = (dist.get(t) as number) + 1;
      if (m === goal) return d;
      dist.set(m, d);
      queue.push(m);
    }
  }
  return -1;
}

/** `path` is a valid path for `mode` and as short as possible ([] exactly when the goal cannot be reached). */
export function checkPathOptimal(
  map: MapState,
  config: GameConfig,
  start: TileIndex,
  goal: TileIndex,
  path: readonly TileIndex[],
  mode: PathMode,
): string[] {
  const broken = checkPath(map, config, start, path, mode);
  const best = shortestSteps(map, config, start, goal, mode);
  if (best <= 0) {
    if (path.length !== 0) broken.push(`${mode} path ${start}->${goal} has ${path.length} steps, expected none`);
  } else if (path.length !== best) {
    broken.push(`${mode} path ${start}->${goal} has ${path.length} steps, the shortest has ${best}`);
  } else if (path[path.length - 1] !== goal) {
    broken.push(`${mode} path ${start}->${goal} ends at ${String(path[path.length - 1])}`);
  }
  return broken;
}
