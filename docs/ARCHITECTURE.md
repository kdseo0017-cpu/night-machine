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

## Engine boundary (enforced)
The engine is `src/core`, `src/sim` and `src/config`. It must run in plain Node with no screen, so bots and agents can play thousands of headless days.
- It imports only from those three folders: no DOM, no Node modules, no UI, no packages. A test scans the imports.
- `tsconfig.engine.json` compiles it with the ES library only (no DOM, no Node types). Host APIs it may use are declared in `types/engine-host.d.ts` (today only `structuredClone`). `npm run typecheck` runs both configs.
- The UI (`src/ui`, later) may import the engine; never the other way round.

## Input: commands only
Every change from outside — a click, a hotkey, a bot, a debug tool — is a `GameCommand` sent to `step`. The UI never writes to the world. A run is fully described by (config, seed, command log), so any bug can be replayed exactly.
- Debug and cheat actions are commands too, named `debug.*` (like `debug.combat`). They are recorded in logs, so a replay reproduces them, and they work headless for tests and agents. The UI's debug hotkeys only send them. Release builds keep these tools behind a RimWorld-style developer mode toggle: they accept `debug.*` commands only while the player-facing developer mode option is on, which players and modders can turn on.

## Content as data (modding readiness)
We do not build modding features now (no mod loader, no workshop integration, no script sandbox). We keep three habits so they stay cheap later:
1. **Content lives in data tables, keyed by id.** Buildings, modules, items, recipes, research nodes, room types, threats: each is a record in a config table that systems look up by id. Adding content means adding a record, not editing a `switch`.
2. **Systems read properties and tags, never names.** No `kind === 'freezerRack'` or `role === 'kitchen'` in a system. The record says what the thing does (`tags: ['coldStorage']`, `powerDraw`, a room bonus, ...), and the system reads that. Switching on *verbs* (command types, job kinds, event types) is fine; switching on *content ids* is not. When porting old code, convert its name branches (see `docs/heritage/`).
3. **Assets load through a manifest.** Images and sounds are referenced by id; one table maps id → file path. Systems never hold a path, and nothing in the sim depends on an asset. (Applies once art exists; the single-file build in `tools/build.mjs` inlines code and CSS only.)

## Player-visible text
No player-visible text is written in code or in content records. The sim emits ids and keys (`run.over` with a reason key, a building id); the UI turns them into words with `t('key')` from per-language string files, English as the source language. This applies from the first line of text a player can see. Existing free-text `reason` strings are developer messages until the UI shows them; key them then. Korean ships in the first release alongside English: English stays the source language, and the Korean strings are machine-translated and reviewed by the director, a native speaker.

## Checks
- `src/core/core.test.ts`: streams, determinism, save/load continuity, replay, clock freeze, rejection, end of run, engine invariants, and hygiene scans that forbid wall clocks, `Math.random` and imports from outside the engine in `src/core`, `src/sim` and `src/config`.
- `tools/determinism.ts` (CI): several seeds × a scripted command set; run twice, save/load mid-run, replay — all four hashes must match, and the engine invariants are checked after every step.

## Invariants
Invariants are rules that must hold after every tick, whatever happens. They are a required test layer, separate from unit tests: they are what keeps long agent sessions from quietly breaking the foundations.
- Engine invariants live in `src/core/invariants.ts` (today: tick +1 per step; the colony clock does not advance while frozen; seconds derive from ticks).
- Each game rule that can be stated as "always" gets an invariant next to it when the rule is added, checked every step in the headless runs. Candidates once the rules exist: a damaged building is always passable, blocks no sight and draws no aggro; no colonist is stuck in a deadlock (two jobs cancelling each other); headless runs of a reference base end with no deadlocks. Pass/fail thresholds that encode balance (crew size, days survived, starvation) are director decisions.

## Milestone checks
- Right after the first vertical slice: build a Windows package once and check save-file location, fullscreen, and UI scale at 1080p and 1440p.
