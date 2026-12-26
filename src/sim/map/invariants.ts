/**
 * Map invariants: rules that must hold after every tick. Checked on every step of the CI determinism run
 * (tools/determinism.ts) and in tests. Each returns one message per broken rule; [] means all good.
 *
 * The rules are restated here from the director decisions and the contracts in ./types, independently of
 * the implementation in ./tiles and ./derive, so these checks act as an oracle for it.
 */
import type { BuildingDef, GameConfig } from '../../config';
import { buildMapDerived, refreshMapDerived } from './derive';
import { DIAGONAL_STEP, STRAIGHT_STEP } from '../pathfinding/types';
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

type Standing = readonly { b: Building; def: BuildingDef }[];

const NOTHING: Standing = [];

function intact(map: MapState, config: GameConfig, tile: TileIndex): Standing {
  const out: { b: Building; def: BuildingDef }[] = [];
  for (const b of [map.base[String(tile)], map.mount[String(tile)]]) {
    if (!b || b.wrecked) continue;
    const def = config.buildings[b.def];
    if (def) out.push({ b, def });
  }
  return out;
}

/** What stands on each tile, for questions about the whole map. It holds until the map changes. */
function everything(map: MapState, config: GameConfig): (tile: TileIndex) => Standing {
  const all = new Map<TileIndex, Standing>();
  for (const layer of [map.base, map.mount]) for (const key of Object.keys(layer)) all.set(Number(key), intact(map, config, Number(key)));
  return (tile) => all.get(tile) ?? NOTHING;
}

/** Movement rule: walls block; off-machine tiles block; automatic movement never crosses a locked door. */
export function ruleBlocksMove(map: MapState, config: GameConfig, tile: TileIndex, mode: PathMode, here = intact(map, config, tile)): boolean {
  if (!inRange(map, tile)) return true;
  if (map.buildable[tile] !== 1) return true;
  for (const { b, def } of here) {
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
export function ruleRoomBoundary(map: MapState, config: GameConfig, tile: TileIndex, here = intact(map, config, tile)): boolean {
  if (!inRange(map, tile)) return false;
  return here.some(({ def }) => def.roomBoundary);
}

function ruleSeed(map: MapState, config: GameConfig, tile: TileIndex, here = intact(map, config, tile)): boolean {
  if (!inRange(map, tile) || ruleRoomBoundary(map, config, tile, here)) return false;
  const x = tile % map.width;
  const y = (tile - x) / map.width;
  const border = x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
  return map.buildable[tile] !== 1 || border;
}

/** Room labels computed the plain way (oracle for the derived room labels). */
export function oracleRoomOf(map: MapState, config: GameConfig, here = everything(map, config)): Int32Array {
  const n = size(map);
  const UNSET = -3;
  const out = new Int32Array(n).fill(UNSET);
  for (let t = 0; t < n; t++) if (ruleRoomBoundary(map, config, t, here(t))) out[t] = ROOM_BOUNDARY;
  const flood = (seeds: TileIndex[], label: (tiles: TileIndex[]) => number): void => {
    const seen = seeds.filter((t) => out[t] === UNSET);
    for (const t of seen) out[t] = -4;
    // It grows while it is gone through.
    for (const t of seen) {
      for (const m of neighbours(map, t)) {
        if (out[m] !== UNSET) continue;
        out[m] = -4;
        seen.push(m);
      }
    }
    const value = label(seen);
    for (const t of seen) out[t] = value;
  };
  const seeds: TileIndex[] = [];
  for (let t = 0; t < n; t++) if (ruleSeed(map, config, t, here(t))) seeds.push(t);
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
  // Which turret takes a tile: never two of them, wrecks included.
  const taken = new Map<TileIndex, string>();
  for (const [key, m] of Object.entries(map.mount)) {
    const def = config.buildings[m.def];
    if (!def || !inRange(map, Number(key))) continue;
    for (let i = 0; i < def.w * def.h; i++) {
      const [x, y] = [(Number(key) % map.width) + (i % def.w), Math.floor(Number(key) / map.width) + Math.floor(i / def.w)];
      const tile = y * map.width + x;
      if (x >= map.width || y >= map.height) {
        broken.push(`mount "${m.def}" at ${key} sticks out of the map`);
        break;
      }
      if (taken.has(tile)) broken.push(`mounts at ${taken.get(tile)} and ${key} share tile ${tile}`);
      taken.set(tile, key);
      const base = map.base[String(tile)];
      const baseDef = base ? config.buildings[base.def] : undefined;
      if (!base || !baseDef) {
        broken.push(`mount "${m.def}" at ${key} has no base building on ${tile}`);
        continue;
      }
      if (!baseDef.mountable) broken.push(`mount "${m.def}" at ${key} sits on "${base.def}", which is not mountable`);
      // Director decision 2026-12-19: doors and turrets cannot share a tile.
      if (baseDef.door) broken.push(`door and mount "${m.def}" share tile ${tile}`);
      // Director decision 2026-12-19: when a wall falls, the turret on it drops and is wrecked in place; so does a gun when any tile of its block falls (2026-12-26).
      if (base.wrecked && !m.wrecked) broken.push(`mount "${m.def}" at ${key} is intact on a wrecked base`);
    }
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
  const here = everything(map, config);
  const rule = (mode: PathMode): Uint8Array => {
    const out = new Uint8Array(size(map));
    for (let t = 0; t < out.length; t++) out[t] = ruleBlocksMove(map, config, t, mode, here(t)) ? 0 : 1;
    return out;
  };
  const [ruleAuto, ruleOrdered] = [rule('auto'), rule('ordered')];
  compareArrays('full rebuild passableAuto vs the movement rule', fresh.passableAuto, ruleAuto, broken);
  compareArrays('full rebuild passableOrdered vs the movement rule', fresh.passableOrdered, ruleOrdered, broken);
  compareArrays('full rebuild roomOf vs the room oracle', fresh.roomOf, oracleRoomOf(map, config, here), broken);
  return broken;
}

/** The steps a walker may take from `t` with their costs: 8 directions, no corner cutting (director 2026-12-20). */
function stepsFrom(map: MapState, config: GameConfig, t: TileIndex, mode: PathMode, here = everything(map, config)): { to: TileIndex; cost: number }[] {
  const out: { to: TileIndex; cost: number }[] = [];
  const x = t % map.width;
  const y = (t - x) / map.width;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
      if (dx !== 0 && dy !== 0) {
        if ([y * map.width + nx, ny * map.width + x].some((side) => ruleBlocksMove(map, config, side, mode, here(side)))) continue;
      }
      out.push({ to: ny * map.width + nx, cost: dx !== 0 && dy !== 0 ? DIAGONAL_STEP : STRAIGHT_STEP });
    }
  }
  return out;
}

/**
 * A path (tiles after `start`) moves one step at a time in 8 directions, never cuts a corner and never enters a
 * tile the rules close to this mode: no wall, no off-machine tile, and for automatic movement no locked door.
 */
export function checkPath(map: MapState, config: GameConfig, start: TileIndex, path: readonly TileIndex[], mode: PathMode): string[] {
  const broken: string[] = [];
  const here = everything(map, config);
  let prev = start;
  for (const t of path) {
    if (!inRange(map, t)) {
      broken.push(`path leaves the map at ${t}`);
      return broken;
    }
    if (!stepsFrom(map, config, prev, mode, here).some((s) => s.to === t)) broken.push(`path jumps from ${prev} to ${t}`);
    if (ruleBlocksMove(map, config, t, mode, here(t))) {
      const door = map.base[String(t)]?.door;
      const why = mode === 'auto' && door && door.locked && !map.base[String(t)]?.wrecked ? 'a locked door' : 'a blocked tile';
      broken.push(`${mode} path enters ${why} at ${t}`);
    }
    prev = t;
  }
  return broken;
}

/** Walking cost of a path (straight steps 10, diagonal steps 14; every tile costs the same to cross). */
export function pathCost(map: MapState, start: TileIndex, path: readonly TileIndex[]): number {
  let cost = 0;
  let prev = start;
  for (const t of path) {
    const straight = t % map.width === prev % map.width || Math.floor(t / map.width) === Math.floor(prev / map.width);
    cost += straight ? STRAIGHT_STEP : DIAGONAL_STEP;
    prev = t;
  }
  return cost;
}

/** Least walking cost from start to goal under the rules (a plain Bellman-Ford oracle); -1 if unreachable. */
export function shortestCost(map: MapState, config: GameConfig, start: TileIndex, goal: TileIndex, mode: PathMode): number {
  if (!inRange(map, start) || !inRange(map, goal)) return -1;
  if (start === goal) return 0;
  if (ruleBlocksMove(map, config, goal, mode)) return -1;
  const here = everything(map, config);
  const dist = new Map<TileIndex, number>([[start, 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const t = queue[head] as TileIndex;
    for (const s of stepsFrom(map, config, t, mode, here)) {
      if (ruleBlocksMove(map, config, s.to, mode, here(s.to))) continue;
      const d = (dist.get(t) as number) + s.cost;
      if (d >= (dist.get(s.to) ?? Number.POSITIVE_INFINITY)) continue;
      dist.set(s.to, d);
      queue.push(s.to);
    }
  }
  return dist.get(goal) ?? -1;
}

/** `path` is a valid path for `mode` and as cheap as possible ([] exactly when the goal cannot be reached). */
export function checkPathOptimal(
  map: MapState,
  config: GameConfig,
  start: TileIndex,
  goal: TileIndex,
  path: readonly TileIndex[],
  mode: PathMode,
): string[] {
  const broken = checkPath(map, config, start, path, mode);
  const best = shortestCost(map, config, start, goal, mode);
  if (best <= 0) {
    if (path.length !== 0) broken.push(`${mode} path ${start}->${goal} has ${path.length} steps, expected none`);
  } else if (pathCost(map, start, path) !== best) {
    broken.push(`${mode} path ${start}->${goal} costs ${pathCost(map, start, path)}, the shortest costs ${best}`);
  } else if (path[path.length - 1] !== goal) {
    broken.push(`${mode} path ${start}->${goal} ends at ${String(path[path.length - 1])}`);
  }
  return broken;
}
