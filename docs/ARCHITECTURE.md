# Architecture

## Goals
1. **Deterministic.** The same config, seed and command log always produce the same world, bit for bit, on every machine. This is what lets bots balance the game, lets anyone replay a bug, and lets a checkpoint be re-run thousands of times.
2. **Headless first.** The simulation runs without a browser. The UI is a thin client that sends commands and draws the state.
3. **Small state, plain data.** The world is a JSON-plain object. Save = serialize; hash = canonical JSON hashed.

## The world
```
World
  meta    { version, seed, configHash }
  clock   { tick, time, colonyTick, colonyTime, frozen }
  rng     { [stream]: state }        one mulberry32 state per named stream
  state   GameState                  the game (src/sim/types.ts)
  over    null | { result, reason }
```

## One tick (`Sim.step(world, commands)`)
1. Apply the commands in the order given. Each command type has exactly one handler; a handler may reject a command with a reason (recorded as a `command.rejected` event).
2. Read the freeze once: `clock.frozen = state.combat`.
3. Run every system in its fixed order. Systems on the `colony` clock are skipped while frozen; systems on the `real` clock always run.
4. Advance the clocks: `tick += 1`; `colonyTick += 1` unless frozen. Seconds are always `ticks / tickRate`.

Systems mutate the world in place (fast, simple). Tests that need purity clone first (`structuredClone`).

## Randomness
`ctx.rng('story')` returns a stream whose state lives in `world.rng.story`. Streams start from a hash of (world seed, stream name), so streams are independent: a new draw in one domain never changes another domain's numbers. Use one stream per domain.

## Commands, events, replay
- Commands are the only way to change the world from outside. The UI and the bots use the same commands.
- Events describe what happened in a tick (for the UI, the log, metrics and tests). They are returned by `step`, not stored in the world.
- `Recorder` logs `{tick, commands}`; `replay(sim, log)` rebuilds the run. Logs and saves carry the config hash and version and are refused under another config.

## Saves
`saveWorld(world)` writes canonical JSON with a format tag and version. `loadWorld(json, version)` refuses other versions. No silent migration: when the state meaning changes, bump `config.version`.

## Checks
- `src/core/core.test.ts`: streams, determinism, save/load continuity, replay, clock freeze, rejection, end of run, and a hygiene scan that forbids wall clocks and `Math.random` in `src/core` and `src/sim`.
- `tools/determinism.ts` (CI): several seeds × a scripted command set; run twice, save/load mid-run, replay — all four hashes must match.
