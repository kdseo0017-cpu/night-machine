# Open questions

Things the code had to assume, or could not build, because no director decision covers them yet. Each
item says what the code does today. Once the director answers, the answer goes into `docs/DECISIONS.md`
and the item is removed here.

## Base grid, paths and rooms (heritage port steps 2-3, 2026-12-19)

Answered by the director on 2026-12-20 (MAP-R1, R3, R4 approved; MAP-Q1 to Q5 answered, which also
settles MAP-R8): see `docs/DECISIONS.md`, "2026-12-20 — base grid answers".

### Claude's readings (built this way, not approved yet)
- **MAP-R2 Frame border.** Tiles on the edge of the map count as outside, as in the old game, so a room
  must be closed by walls or doors on its own.
- **MAP-R5 Wrecked doors.** A wrecked door has no function, so its lock does nothing until it is
  repaired; it cannot be locked, unlocked, opened or closed while wrecked. Its open/lock state is kept and
  comes back with the repair.
- **MAP-R6 Rubble over rubble.** Nothing can be built on a tile that holds a wreck; the rubble must be
  cleared (demolished) first. A wrecked turret on a wrecked wall is cleared first, then the wall rubble
  (the "detach the turret before demolishing the wall" rule applied to rubble too).
- **MAP-R7 One move cost.** Every passable tile costs the same to enter. No speed rules exist yet (rubble,
  doors and floors all cost the same). The unit cost (`MOVE_COST = 1`) sits next to the map types; once a
  speed rule exists, per-tile costs move into the config.
- **MAP-R9 Shrinking the machine.** A tile cannot be taken off the machine while a building or its
  rubble stands on it (the debug command rejects it as occupied). How the machine shrinks, if ever, is not
  decided.
- **MAP-R10 New doors.** A newly built door starts closed and unlocked.
- **MAP-R11 Lock and open are independent.** A locked door can stand open (`door.lock` does not close it,
  `debug.door` does not unlock it). Once otter movement exists, an open door closes by itself after the
  0.6 s delay, so no special "locking closes the door" rule is added.
- **MAP-R12 Locking is instant and remote.** `door.lock` takes effect at once; no otter walks to the
  door. Basis: the director's 2026-12-19 "click the door to toggle the lock, like RimWorld's forbid".
- **MAP-R13 Rooms connect through edges only.** Two tiles are in the same room only if they share an
  edge, so walls that touch only at their corners still close a room (consistent with MAP-R14).
- **MAP-R14 Four directions.** Movers step up, down, left or right; there are no diagonal moves, as in
  the old game.

### Notes for later work
- **Room keys are not stable.** A room's key is its smallest tile index, so it changes when a wall is
  built, removed, wrecked or repaired (a room splits, merges or loses its first tile). Per-room data
  (temperature, room type, bonuses) must not be stored under these keys; it needs its own stable id or
  must be recomputed from the tiles. Places: `roomOf` in `src/sim/map/derive.ts` and its doc in
  `src/sim/map/types.ts`; `isEnclosed` / `roomLabels` in `derive.ts`.
- **Monster pathing needs its own mode.** Today a door is passable for every mover, and the path modes
  are only `'auto'` and `'ordered'`. Monsters must be blocked by closed doors, so they need a third mode
  (or a flow field; how monsters move is decided with monster behavior tuning). Places that would change: `PathMode` in `src/sim/map/types.ts`;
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
