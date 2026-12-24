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
- Commands arrive as JSON (bots, replayed logs), so their shape is not trusted. The engine hands a command to a handler only if it is an object whose `type` is an own key of the handler table (otherwise `unknown command`); every handler checks its payload's shape and JSON types before changing anything and rejects a malformed one (`badPayload`). There is no catch-all around handlers: a check that comes first is what guarantees nothing is half applied.
- Events describe what happened in a tick (for the UI, the log, metrics and tests). They are returned by `step`, not stored in the world.
- `Recorder` logs `{tick, commands}`; `replay(sim, log)` rebuilds the run. Logs and saves carry the config hash and version and are refused under another config.

## Saves
`saveWorld(world)` writes canonical JSON with a format tag and version. `loadWorld(json, version)` refuses other versions. No silent migration: when the state meaning changes, bump `config.version`.

## Derived data (computed results kept outside the world)
Some data is only a function of the state, costly to recompute and needed often: path grids, room labels, later power networks and reachability. It lives outside the world, so it is never saved, hashed or replayed.
- `SimDefinition.derive(world, config)` builds it from the world alone (no randomness, no writes). The engine keeps one result per world object in a `WeakMap` inside the `Sim`, builds it on first use (`ctx.derived` in systems and handlers, `sim.derived(world)` in tools, tests and the UI), and `sim.dropDerived(world)` forgets it.
- A loaded or cloned world is a new object, so it gets a fresh build: that is the rebuild-after-load hook, and why a save never needs to carry derived data.
- Keeping it current is the game's job. The map does it with a revision counter: every edit (only `src/sim/map/edit.ts` changes the map) bumps `map.rev` and queues the changed tiles; the next read applies a partial update, and a revision mismatch (an edit made without the derived data, or an outside change that bumped `rev`) triggers a full rebuild. A change that bypasses `edit.ts` without bumping `rev` is not seen, which is why only `edit.ts` may change the map. The partial update must give exactly the arrays a full rebuild gives; an invariant checks that after every step of the headless runs that carried commands (the map changes only through commands), except a few steps where the determinism run leaves edits from several steps queued on purpose and checks them together at the next read phase.

## Base grid, paths and rooms (`src/sim/map`, `src/sim/pathfinding`)
- **State** (`MapState`): width x height tiles; `buildable` (0/1 per tile) is the general input that stands in for the undecided expansion method; buildings by tile in two layers, `base` (walls, doors) and `mount` (turrets on walls); doors carry `{ open, locked }`; every building can be wrecked in place and repaired. Only `src/sim/map/edit.ts` changes it.
- **Building records** (`config.buildings`) hold properties only: `layer`, `blocksMove`, `blocksSight`, `roomBoundary`, `door`, `mountable`. The rules in `tiles.ts` read those, never record ids.
- **Derived** (`MapDerived`): one path grid per kind of mover (`auto` never crosses a locked door, `ordered` may), a uniform move cost, and room labels (boundary, outside, or a room key = the smallest tile index of the enclosed area; a tile is indoors iff its label is a room key).
- **Pathfinding** is the old game's grid A* (fixed neighbour order and tie-breaking, several goals) with the decided diagonal steps: 8 directions, whole-number costs 10 / 14, no corner cutting. Each kind of mover gets its own grid; the search knows nothing about walls or doors.
- Room uses (bedroom, kitchen) are worked out in `src/sim/battle/rooms.ts` from these labels. Doors opening and closing by themselves and monster movement live in the battle (next section).

## The run (`src/sim/battle`, builds 1 and 2)
`config.scenario` picks what a world is: `'foundation'` (the engine's demo journey, `defaultConfig`) or `'battle'` (`START_CONFIGS.beginning`, also exported as `battleConfig`, and `START_CONFIGS.lastDay`). It is part of the config hash, so a log never replays in the other one. Battle commands are refused with `noBattle` outside a battle, and the map's debug commands with `inBattle` inside one, except `debug.wreck`, `debug.raid` and `debug.goods`.
- **State** (`BattleState` in `types.ts`): plain lists of monsters, strike places, otters, jobs, shells and raid records. Walls, doors and turrets stay in the map; only their damage is kept here.
- **Two systems** (`system.ts`), each with its order written out in its body. `battle`, on the real clock: driving, doors, monsters, shells, turrets, otters, end of the raid. `colony`, on the colony clock: fuel, machines, the signal, the dark era, the next raid. The colony clock stands still only while the lever is down and a raid is on.
- **Time** (`calendar.ts`): day, hour, dark and quiet times are pure functions of the colony clock and the config. Nothing about them is stored.
- **Goods** (`goods.ts`): goods lie in places: a tile, an object's tray or store, a building site, an otter's paws. A `Haul` is a promise: from which places, how much, and where to. What is available and what still fits is always counted minus all hauls under way, so nothing is promised twice. `made` and `used` count every piece that came to be or was used up; the conservation invariant compares them with what is there.
- **Machines** (`devices.ts`): one rule for all of them, driven by the record's properties (`runs`, `crewed`, `draw`, `makes`, `takes`, `perHour`, `outVolume`, `stockLimit`). `deviceStatus` is the one answer to "why does it stand still", for the simulation and the screen alike. `homePower` shares out power: engine first, then all machines by the same ratio.
- **Trays**: every kind of goods a device makes has a tray to itself, so leftovers of one kind never fill the room of another.
- **Work** (`work.ts`, `jobs.ts`): each free otter looks for work in the order of its own marks in the table of work; progress is kept in the thing worked on. `jobWaits` says why a plan is passed over.
- **Who comes first** (`mind.ts`): the one list of `docs/design/work-goods-building.md`, 13.8. No other file but `care.ts` takes an otter off what it is doing; `otters.ts` only carries out what was decided.
- **The otters' state** (`needs.ts`): hunger, malnutrition, rest, exhaustion, mood with its memories, and what follows from them for working and shooting. Everything with a number comes from `config.battle.day` (`src/config/day.ts`).
- **Food** (`food.ts`): what is eaten and when, crops, freshness by pile, cold racks, how many days the food lasts, and the stock targets. A target belongs to a product, not to a machine; its count takes in racks, floor, paws, trays and what is being made, so several otters never make too much.
- **Care** (`care.ts`): beds, carrying and feeding of those who are down. **Rooms** (`rooms.ts`): what a closed room is used as, from its furniture.
- **A second module** (`modules.ts`): `BattleState.joined`. It comes with its outer walls in the same tick; as long as a tile of the whole rim is without a standing wall or door it lies open to monsters; what lies flush in the ground is in nobody's way, and rocks near the place have to go first.
- **Moving** (`travel.ts`, `terrain.ts`): the machine stays on its map tiles and the ground passes. `travel.x, y` is where it has driven to in whole tiles, `step` the step under way, `way` the straight line it follows, `gone` thousandths of a tile in all. What lies on a tile of ground is a function of the seed and its coordinates and never stored; `land.left` keeps only what was dug at or crushed, by ground. Everything that depends on the ground is keyed by it (`groundKey`), so nothing has to be moved when the machine drives. Monsters on the ground are carried back, those at the hull are dragged along.
- **Raids and the dark era** (`raid.ts`, `era.ts`): signal, next raid, hidden adjustment; warnings, stops in the dark, being swallowed. `fuelPlan` says how much fuel the way to the light takes and when to leave; the screen only puts it into words. They have their own RNG stream.
- **Turret power** (`power.ts`, `guns.ts`): each tick every turret looks for a target, `givePower` hands what the generator gives beyond the standby to the most urgent ones, and those that are on aim and fire. The state keeps only the turrets with a target (`BattleState.aiming`): ticks to the shot, and since when it is on.
- **Derived** (`derive.ts`, `BattleDerived`): who can walk and see where, the strike places around the machine, lookup tables of the monsters, sight already worked out, and two flow fields (`field.ts`): outside to the nearest place at a wall with room, inside to the nearest otter. The fields are recomputed only at the start of a tick, so a loaded battle walks the same way. Breaking through a wall costs by that tile's own building.
- **Order after a load**: a save sorts the keys of every object. Piles of goods are therefore walked in the config's order (`kindsIn`), never in their own; objects keyed by tile always iterate in ascending order.
- **Sight** (`sight.ts`) is exact whole-number arithmetic. Terrain keeps `blocksMove` and `blocksSight` apart.
- **Placement** (`placement.ts`) holds the pure checks behind the building commands. The screen's green / red preview and field of fire use the same functions, so what it promises is what the command does.

## The screen (`src/ui`)
- `session.ts` is the only place that steps the world: it turns real time into ticks, sends and records the player's commands, or plays a record back. It also sets normal speed and the one automatic pause, and makes a save: the world and its whole command log, so a continued run still gives a full record. Everything else reads.
- `saves.ts` holds the slots in the browser's storage: one for the player, three that dawns fill in turn, one for the warning before a dark era, one for the way to the title.
- **Two painters, one door.** `painter.ts` is the interface between the game and whatever draws it: the state goes in (`Session`, `Show`, `Signs`), what happens goes in as `Cues`, and out come the picture, what lies under a pixel (`Seen`) and a few counts. `show.ts` holds what both need between two ticks: gliding places, turning turrets, swings, the lamps of the lever scene, the lids of the racks (`racks.ts`), the way driven. Panels, controls and tests never know which painter is at work. The player's choice is an option; without WebGL2, or when the graphics card drops the picture twice, the plain painter takes over.
- `Math.random` is allowed in `src/ui`: light, shake, particles and sound are looks only and never reach the simulation. The same record ends in the same hash with either painter.
- **The plain painter** (`stage.ts`): ground, floor and walls are kept as finished pictures and only copied, the light map is multiplied over them (`rays.ts`, `lamps.ts`), then comes what shines by itself (`fx.ts`). `looks.ts` is its manifest from content ids to shapes, colours and glows; the panels use it too. There are no image or sound files: `art.ts` draws and `sound.ts` synthesizes everything.
- **The look** (`look/`, three.js), the default:
  - `painter.ts` puts one picture together. The camera leans back 10 degrees; `pick.ts` finds what is *seen* under a pixel, with the height of every thing, so a click hits what the player points at.
  - `kit/` is the one table from def id to model. A `KitThing` says in a model's own words how the state looks (`say`), a `KitShape` builds and poses its own parts. The models themselves are in `models/`; the README there says how a shape that the director has chosen is installed. `scheme.ts` gives all of them the colours of the base. `stamp.ts` draws all copies of a model with one draw call per part shape.
  - `world.ts` places everything that stands on the map; `hull.ts` knows the shape of the deck, of one module or several; `deck.ts`, `lightmap.ts`, `pods.ts`, `ground.ts` and `ruts.ts` make the machine and the waste, and are built again only when the map changes.
  - `tiers.ts` holds every number of the light: day, night, dark era, room, lamps, signs. `lights.ts` turns them into at most six real lamps (four with shadows); the room light is a light map baked per zone, so the lever scene costs nothing per lamp.
  - `fx.ts` is stateless per picture: a happening is a place, a seed and an age, and all that is seen follows from these. `strokes.ts` holds its brushes. `gl/baked.ts` and `gl/clouds.ts` draw the baked fire and smoke of a mortar shell, `gl/bend.ts` the bent air of a shockwave; `tools/shrink-bake.py` made its small files in `look/baked/` out of look-dev round 7's.
  - `gl/post.ts` finishes the picture: bloom, contact shadow, tone curve. In a fast game it also blends each picture with the last ones (`flow.ts` says how much), or the crowd would blink; `tools/flash-check.mjs` measures it (`--speed=12`).
  - `outside.ts` draws what is outside the hull: the rig, rock, ore and shale, the hand drills, and their weak lamps at night.
  - `groundsigns.ts` throws previews, fields of fire, plans and the mortar's arc on the world as light.
  - Limits: 300 draw calls, 1 million triangles, 16 lights with 4 shadows, 256 MB of baked textures (a quarter in low quality), 20 MB for the single HTML file. `nightMachine.painter()` gives the counts of the last picture.
- `measure.ts` is "Measure speed" in the settings: the same busy night raid drawn five ways, ten seconds each, with a table to photograph.
- `controls.ts` holds the tool in hand; `overlay.ts` draws previews and signs; `hud.ts` fills the panels, `panels.ts` the table of work and the stock targets, `notes.ts` the notices; `words.ts` turns a thing, an otter or a time into text and HTML; `i18n.ts` has every text in English and Korean.

## Engine boundary (enforced)
The engine is `src/core`, `src/sim` and `src/config`. It must run in plain Node with no screen, so bots and agents can play thousands of headless days.
- It imports only from those three folders: no DOM, no Node modules, no UI, no packages. A test scans the imports.
- `tsconfig.engine.json` compiles it with the ES library only (no DOM, no Node types). Host APIs it may use are declared in `types/engine-host.d.ts` (today only `structuredClone`). `npm run typecheck` runs both configs.
- The UI (`src/ui`) may import the engine; never the other way round.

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
- `src/sim/map/*.test.ts`, `src/sim/pathfinding/pathfinding.test.ts`: tile rules, edits and commands, room labels (including random edit sequences where partial updates must equal a full rebuild), paths on the base grid, and the invariant checks themselves. Maps are drawn as ASCII rows (`src/sim/map/testHelpers.ts`).
- `src/sim/commands.test.ts`: malformed commands are rejected without throwing, leave the world exactly as a step with no command would, and keep it JSON-plain and saveable.
- `tools/determinism.ts` (CI): several seeds × a scripted command set that builds and edits a map (including edits over several steps before one read of the derived data, and a `debug.map` mid-run); run twice, save/load mid-run, replay — all four hashes must match. The state and clock invariants are checked after every step, the full map checks after every step that carried commands, except the three no-read phases, whose edits are checked at the next read phase (602 for 600-601, 851 for 850).
  - The battle gets the same four runs, with `tools/bots/monkey.ts` pressing every button, sensible or not (odd seeds start rich), saved and loaded every 15 s, and the battle invariants on every step. Then a save in the middle of a day, with racks of mixed goods switched off, goes on beside the game it was made from. Days are cut short so that the run meets a power shortage, a chase, the grace and the dark era; it fails when it does not.
- `src/sim/battle/*.test.ts`: the rules of the battle, flow fields and sight; `sequences.test.ts`, `gates.test.ts` and `driving.test.ts` follow whole days and weeks to the end. `src/ui/ui.test.ts`: every text exists in both languages, every refusal has words, records replay, pausing stands still.
- `tools/selfplay.ts` (by hand): bots of `tools/bots/battlebots.ts` play whole runs to day 11, or with `days=25` to that day; for balance, not pass / fail, but it fails on a stuck raid or on anyone standing idle. `selfplay record <bot> <seed> <file>` writes a game as a record. `tools/replay.ts` replays a record and compares the end.
- `tools/browser-check.mjs` (by hand, needs Playwright): with either painter (argument 5: `look`, `plain` or `both`), both starts in a browser with the real mouse, in parts that run one by one (argument 6), up to the light, once to being swallowed and once to losing every otter; fails on console errors, outside requests, panels over the base, words broken over two lines, an alarm that a pause kills, a large raid without a switched-off turret, a slow chase, a stock target or a mark that a click does not change, a save slot that loads another world, is offered to a run it does not belong to or is replaced without a question, or a saved record that does not replay. Scenes are set up with debug commands, open only with `#dev` in the address.
- `tools/flash-check.mjs` (by hand, needs Playwright): films the busy night raid of the speed measurement picture by picture and counts large flashes and red flashes in any second with the two methods of look-dev round 7; fails above 3.
- `tools/range/` (`node tools/build.mjs range`, by hand): a firing range in one HTML file, `dist/firing-range.html`: the game's own simulation and look round a base that never falls, with one kind of weapon or all of them, 1, 4 or 12 at once, by day or night, in slow motion, and next to the look of an earlier commit, which the build takes out of git. `tools/flash-check.mjs --range=all12` measures it. Its Korean buttons are not part of the game.
- `tools/mapbench.ts` (`npm run mapbench`, for the record): full build, paths and partial updates on a 200 x 200 map.
  - Record, 2026-12-19 (cloud container, 4 cores, Node 22; median / worst of 40 runs on 200 x 200): full build 3.9-7.3 ms / 14 ms (open map, 324 rooms, one huge room); path corner to corner 0.4 / 1.6 ms (398 steps), corner to a centre room through doors 0.2-0.4 / 4.2 ms (210 steps); one edit then a read: 0.001-0.06 / 0.7 ms for walls between rooms, outer walls, door locks, buildable tiles and walls near the frame; 1.0 / 3.8 ms for a wall in the middle of an open map (the outside is re-checked out to the frame); 6.8-8.5 / 14 ms for edits on the wall or inside of one 196 x 196 room (the whole room is relabelled, about the cost of a full build).

## Invariants
Invariants are rules that must hold after every tick, whatever happens. They are a required test layer, separate from unit tests: they are what keeps long agent sessions from quietly breaking the foundations.
- Engine invariants live in `src/core/invariants.ts` (today: tick +1 per step; the colony clock does not advance while frozen; seconds derive from ticks).
- Map invariants live in `src/sim/map/invariants.ts`, which restates the rules independently of the implementation: the map state is well formed (no building off the machine, no door and turret on one tile, no intact turret on a wrecked wall, door state exactly on doors); the tile queries follow the movement, sight and room rules on every tile, and a wreck is always passable, see-through and no room boundary; derived data after partial updates equals a full rebuild and the plain restatement of the rules; a path never enters a wall or a tile off the machine, an automatic path never enters a locked door, and found paths are as short as possible. The determinism run checks the state every step and the rest after every step that carried commands (the map changes only through commands); at three script phases (600, 601, 850, repeating every 900 ticks) it skips the read on purpose, so edits from several steps reach one partial update, and checks them all at the next read phase (602 for 600-601, 851 for 850).
- Battle invariants live in `src/sim/battle/invariants.ts`: `checkBattle` looks at one state (one monster per tile, crowds that fit behind their striker, turrets never given more power than the generator has unless standby alone takes more, health and materials in range, nobody inside a wall, no door open for good, ...), `checkBattleStep` compares two neighbouring ones (nothing repaired, built or moved with the lever down; no repair in a raid faster than one otter's decided speed; goods conserved; a turret keeps its power for the hold time and aims for its full reload first; no raid begins in a quiet time), `checkStrikes` reads the events (no strike on a wall above 3 times one monster's), and so does `checkPower` (only a turret that is on fires; none is freshly switched on while a more urgent one that would have fitted stays off). `checkFaults` reports what the game mends by itself but no test run may show (a stuck raid), `StuckWatch` anyone who has stood idle.
- Each game rule that can be stated as "always" gets an invariant next to it when the rule is added, checked every step in the headless runs. Candidates once the rules exist: no colonist is stuck in a deadlock (two jobs cancelling each other); headless runs of a reference base end with no deadlocks. Pass/fail thresholds that encode balance (crew size, days survived, starvation) are director decisions.

## Milestone checks
- Right after the first vertical slice: build a Windows package once and check save-file location, fullscreen, and UI scale at 1080p and 1440p.
