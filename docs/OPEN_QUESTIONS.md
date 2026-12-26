# Open questions

*(This copy on `main` is older than the one on the trunk, `claude/build-3-pause`, which is the current one: `git show origin/claude/build-3-pause:docs/OPEN_QUESTIONS.md`.)*

Things the code had to assume, or could not build, because no director decision covers them yet. Each
item says what the code does today. Once the director answers, the answer goes into `docs/DECISIONS.md`
and the item is removed here.

## Base grid, paths and rooms (heritage port steps 2-3, 2026-12-19)

Answered by the director on 2026-12-20: see `docs/DECISIONS.md`, "2026-12-20 — base grid answers".
- **MAP-R1** approved for otters: tiles off the machine cannot be entered by otters and count as outside
  for room checks. Monster movement is decided separately (with monster behavior tuning); today the
  path grids block those tiles for every mode.
- **MAP-R3, R4** approved; **MAP-Q1 to Q5** answered, which also settles **MAP-R8**.
- **MAP-R7** answered by Q3: every passable tile costs the same to cross for now (`MOVE_COST = 1`);
  whether doors or rubble slow movers is decided with indoor-defense tuning.
- **MAP-R11 to R14** approved: lock and open are independent (a locked door can stand open); locking is
  instant and remote (`door.lock` takes effect at once, no otter walks to the door); rooms connect
  through shared edges only (walls touching only at corners still close a room); movers step in four
  directions, with no diagonal moves.

### Claude's readings (built this way, not approved yet)
- **MAP-R2 Frame border.** Tiles on the edge of the map count as outside, as in the old game, so a room
  must be closed by walls or doors on its own.
- **MAP-R5 Wrecked doors.** A wrecked door has no function, so its lock does nothing until it is
  repaired; it cannot be locked, unlocked, opened or closed while wrecked. Its open/lock state is kept and
  comes back with the repair.
- **MAP-R6 Rubble over rubble.** Nothing can be built on a tile that holds a wreck; the rubble must be
  cleared (demolished) first. A wrecked turret on a wrecked wall is cleared first, then the wall rubble
  (the "detach the turret before demolishing the wall" rule applied to rubble too).
- **MAP-R9 Shrinking the machine.** A tile cannot be taken off the machine while a building or its
  rubble stands on it (the debug command rejects it as occupied). How the machine shrinks, if ever, is not
  decided.
- **MAP-R10 New doors.** A newly built door starts closed and unlocked.

### Notes for later work
- **Door close delay (Q2).** When otter movement is built, the decided 0.6 s door close delay goes into
  the config (`docs/DECISIONS.md`, "2026-12-20 — base grid answers"). Today no door closes by itself.
- **Test layout (Q4).** Until the starting layout and map size are decided (heritage question 6), tests
  that need a starting base use the monster lab's 9×9 deck (`docs/DECISIONS.md`, "2026-12-20 — base grid
  answers"). No current test needs one.
- **Room keys are not stable.** A room's key is its smallest tile index, so it changes when a wall is
  built, removed, wrecked or repaired (a room splits, merges or loses its first tile). Per-room data
  (temperature, room type, bonuses) must not be stored under these keys; it needs its own stable id or
  must be recomputed from the tiles. Places: `roomOf` in `src/sim/map/derive.ts` and its doc in
  `src/sim/map/types.ts`; `isEnclosed` / `roomLabels` in `derive.ts`.
- **Monster pathing needs its own mode.** Today a door is passable for every mover, and the path modes
  are only `'auto'` and `'ordered'`. Monsters must be blocked by closed doors, so they need a third mode
  (or a flow field; how monsters move, including whether they may cross tiles off the machine, which
  MAP-R1 leaves open, is decided with monster behavior tuning). Places that would change: `PathMode` in `src/sim/map/types.ts`;
  `blocksMove` in `src/sim/map/tiles.ts`; the `passableAuto` / `passableOrdered` arrays in `MapDerived`
  (`types.ts`) and their full and partial builds and `navGrid` in `derive.ts`; `ruleBlocksMove`,
  `checkTileRules`, `checkMapDerived` and `checkPath` in `src/sim/map/invariants.ts`; the probes in
  `tools/determinism.ts`.

## Commands (2026-12-20)

### Claude's choices (built this way, not approved yet)
- **CMD-R1 Largest debug map.** `debug.map` rejects a width or height above `config.map.maxSide` = 1000
  (5x the side of the 200 x 200 benchmark map) with `badSize`. It guards against commands that would need
  more memory than the machine has; it is not a game rule and says nothing about the real map size.
- **CMD-R2 Malformed commands.** A command whose payload has a missing field or a wrong JSON type (not a
  boolean, number, array of numbers or known string where one is expected) is rejected with `badPayload`
  and changes nothing. Numbers of the right type but the wrong value keep their old reasons (`badSize`,
  `outOfBounds`). A command that is not an object, or whose `type` is not a known command, is rejected as
  `unknown command`. Extra fields are ignored.
