/**
 * Determinism check (CI gate).
 *   node dist/tools/determinism.mjs [seeds=8] [ticks=5400]
 * For each seed: runs the same scripted command sequence twice and compares world hashes, then
 * checks that saving mid-run and loading again continues to the same hash, and that a recorded
 * command log replays to the same hash. Every step of every run is also checked against the engine
 * invariants (src/core/invariants.ts). Exits 1 on any mismatch or broken invariant.
 */
import { defaultConfig } from '../src/config';
import { Recorder, checkClockStep, hashWorld, loadWorld, replay, saveWorld } from '../src/core';
import type { World } from '../src/core';
import { createGameSim } from '../src/sim';
import type { GameCommand } from '../src/sim/types';

const seeds = Number(process.argv[2] ?? 8);
const ticks = Number(process.argv[3] ?? 5400);
const sim = createGameSim();

/** A fixed, seed-dependent command script that touches every command type. */
function script(seed: number, tick: number): GameCommand[] {
  const phase = (tick + seed * 37) % 900;
  if (phase === 100) return [{ type: 'drive', mode: 'flank' }];
  if (phase === 400) return [{ type: 'debug.combat', on: true }];
  if (phase === 520) return [{ type: 'debug.combat', on: false }, { type: 'drive', mode: 'stop' }];
  if (phase === 700) return [{ type: 'drive', mode: 'cruise' }];
  return [];
}

let failures = 0;

function runTo(world: World, seed: number, until: number): World {
  while (world.clock.tick < until && !world.over) {
    const before = { ...world.clock };
    sim.step(world, script(seed, world.clock.tick));
    const broken = checkClockStep(before, world.clock, defaultConfig.tickRate);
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
  const restored = runTo(loadWorld(saveWorld(half), defaultConfig.version), seed, ticks);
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
