/**
 * Determinism check (CI gate).
 *   node dist/tools/determinism.mjs [seeds=8] [ticks=5400]
 * For each seed: runs the same scripted command sequence twice and compares world hashes, then
 * checks that saving mid-run and loading again continues to the same hash, and that a recorded
 * command log replays to the same hash. Every step of every run is also checked against the engine
 * invariants (src/core/invariants.ts) and the map state invariant. The map changes only through
 * commands, so after every step that carried commands the full map invariants run too: tile rules,
 * derived data (partial updates = full rebuild = the rules restated), and sample paths in both modes
 * (valid and shortest). Exits 1 on any mismatch or broken invariant.
 */
import { defaultConfig } from '../src/config';
import { Recorder, checkClockStep, hashWorld, loadWorld, replay, saveWorld } from '../src/core';
import type { World } from '../src/core';
import { createGameSim } from '../src/sim';
import { navGrid } from '../src/sim/map/derive';
import { checkMapDerived, checkMapState, checkPathOptimal, checkTileRules } from '../src/sim/map/invariants';
import type { PathMode, TileIndex } from '../src/sim/map/types';
import { findPath } from '../src/sim/pathfinding/pathfinding';
import type { GameCommand } from '../src/sim/types';

const seeds = Number(process.argv[2] ?? 8);
const ticks = Number(process.argv[3] ?? 5400);
const sim = createGameSim();
const cfg = defaultConfig;

/** A seed-dependent test map: holes off the machine, one walled room with a door and a turret. */
function layout(seed: number) {
  const width = 16 + (seed % 9);
  const height = 14 + (seed % 7);
  const idx = (x: number, y: number): TileIndex => y * width + x;
  const x0 = 2 + (seed % 3);
  const y0 = 2 + (seed % 2);
  const x1 = x0 + 6 + (seed % 4);
  const y1 = y0 + 5 + (seed % 3);
  const ring: TileIndex[] = [];
  for (let x = x0; x <= x1; x++) ring.push(idx(x, y0), idx(x, y1));
  for (let y = y0 + 1; y < y1; y++) ring.push(idx(x0, y), idx(x1, y));
  const inRoomBox = (x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const buildable: TileIndex[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (inRoomBox(x, y) || (x * 7 + y * 13 + seed) % 29 !== 0) buildable.push(idx(x, y));
  }
  const midX = (x0 + x1) >> 1;
  const midY = (y0 + y1) >> 1;
  return {
    width,
    height,
    buildable,
    ring,
    door: idx(midX, y1),
    turret: idx(x0 + 1, y0),
    split: idx(midX, midY),
    hole: idx(x0 + 1, midY),
    inside: idx(x0 + 1, y0 + 1),
    probes: [
      [idx(x0 + 1, y0 + 1), idx(0, 0)],
      [idx(0, 0), idx(width - 1, height - 1)],
      [idx(x1 - 1, y1 - 1), idx(width - 1, 0)],
    ] as [TileIndex, TileIndex][],
  };
}

/** A fixed, seed-dependent command script that touches every command type. */
function script(seed: number, tick: number): GameCommand[] {
  const m = layout(seed);
  if (tick === 0) {
    return [
      { type: 'debug.map', width: m.width, height: m.height, buildable: m.buildable },
      ...m.ring.filter((t) => t !== m.door).map((tile): GameCommand => ({ type: 'debug.build', tile, def: 'wall' })),
      { type: 'debug.build', tile: m.door, def: 'door' },
      { type: 'debug.build', tile: m.turret, def: 'turret' },
      { type: 'debug.build', tile: m.door, def: 'turret' },
    ];
  }
  const phase = (tick + seed * 37) % 900;
  const out: GameCommand[] = [];
  if (phase === 100) out.push({ type: 'drive', mode: 'flank' });
  if (phase === 150) out.push({ type: 'door.lock', tile: m.door, locked: true }, { type: 'debug.door', tile: m.door, open: true });
  if (phase === 250) out.push({ type: 'debug.wreck', tile: m.turret }, { type: 'debug.wreck', tile: m.door });
  if (phase === 330 || phase === 340) out.push({ type: 'debug.repair', tile: m.turret });
  if (phase === 360) out.push({ type: 'debug.repair', tile: m.door }, { type: 'door.lock', tile: m.door, locked: false });
  if (phase === 400) out.push({ type: 'debug.combat', on: true });
  if (phase === 450) {
    out.push(
      { type: 'debug.remove', tile: m.turret, layer: 'base' }, // rejected: the turret is still attached
      { type: 'debug.buildable', tiles: [m.turret], on: false }, // rejected: occupied
      { type: 'debug.remove', tile: m.turret, layer: 'mount' },
    );
  }
  if (phase === 480) out.push({ type: 'debug.build', tile: m.turret, def: 'turret' });
  if (phase === 520) out.push({ type: 'debug.combat', on: false }, { type: 'drive', mode: 'stop' });
  if (phase === 560) out.push({ type: 'debug.build', tile: m.inside, def: 'door' });
  if (phase === 600) out.push({ type: 'debug.build', tile: m.split, def: 'wall' }, { type: 'debug.buildable', tiles: [m.hole], on: false });
  if (phase === 650) out.push({ type: 'debug.remove', tile: m.split, layer: 'base' }, { type: 'debug.buildable', tiles: [m.hole], on: true });
  if (phase === 700) out.push({ type: 'drive', mode: 'cruise' });
  if (phase === 800) out.push({ type: 'debug.door', tile: m.door, open: false }, { type: 'debug.remove', tile: m.inside, layer: 'base' });
  return out;
}

/** Full map invariants and sample paths (run after every step that carried commands). */
function mapChecks(world: World, seed: number): string[] {
  const map = world.state.map;
  const derived = sim.derived(world).map;
  const broken = [...checkTileRules(map, cfg), ...checkMapDerived(map, cfg, derived)];
  if (map.width * map.height === 0) return broken;
  for (const mode of ['auto', 'ordered'] as PathMode[]) {
    const grid = navGrid(map, cfg, derived, mode);
    for (const [start, goal] of layout(seed).probes) broken.push(...checkPathOptimal(map, cfg, start, goal, findPath(grid, start, goal), mode));
  }
  return broken;
}

let failures = 0;

function runTo(world: World, seed: number, until: number): World {
  while (world.clock.tick < until && !world.over) {
    const before = { ...world.clock };
    const commands = script(seed, world.clock.tick);
    sim.step(world, commands);
    const broken = [...checkClockStep(before, world.clock, cfg.tickRate), ...checkMapState(world.state.map, cfg)];
    if (commands.length > 0) broken.push(...mapChecks(world, seed));
    if (broken.length > 0) {
      failures++;
      console.log(`FAIL seed ${seed} tick ${before.tick}: ${broken.join('; ')}`);
    }
  }
  return world;
}

for (let i = 0; i < seeds; i++) {
  const seed = 1000 + i * 7919;
  const a = hashWorld(runTo(sim.createWorld(seed), seed, ticks));
  const b = hashWorld(runTo(sim.createWorld(seed), seed, ticks));

  const half = runTo(sim.createWorld(seed), seed, Math.floor(ticks / 2));
  const restored = runTo(loadWorld(saveWorld(half), cfg.version), seed, ticks);
  const c = hashWorld(restored);

  const recWorld = sim.createWorld(seed);
  const rec = new Recorder(sim, recWorld);
  while (recWorld.clock.tick < ticks && !recWorld.over) rec.step(script(seed, recWorld.clock.tick));
  const d = hashWorld(replay(sim, rec.log));

  const ok = a === b && a === c && a === d;
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} seed ${seed}: run ${a} rerun ${b} save/load ${c} replay ${d}`);
}
console.log(
  failures === 0
    ? `determinism: all ${seeds} seeds identical, invariants held on every step`
    : `determinism: ${failures} failure(s)`,
);
process.exit(failures === 0 ? 0 : 1);
