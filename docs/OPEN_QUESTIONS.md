# Open questions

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
  through shared edges only (walls touching only at corners still close a room). MAP-R14 (four directions, no
  diagonal moves) was replaced on 2026-12-20 by eight directions without corner cutting; the pathfinding
  follows since 2026-12-22.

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
- **Door close delay (Q2).** Built with the battle: `config.battle.door.closeSeconds`, run by
  `src/sim/battle/wreck.ts`. In the foundation scenario, which has no moving units, no door closes by itself.
- **Test layout (Q4).** Until the starting layout and map size are decided (heritage question 6), tests
  that need a starting base use the monster lab's 9×9 deck (`docs/DECISIONS.md`, "2026-12-20 — base grid
  answers"). No current test needs one.
- **Room keys are not stable.** A room's key is its smallest tile index, so it changes when a wall is
  built, removed, wrecked or repaired (a room splits, merges or loses its first tile). Per-room data
  (temperature, room type, bonuses) must not be stored under these keys; it needs its own stable id or
  must be recomputed from the tiles. Places: `roomOf` in `src/sim/map/derive.ts` and its doc in
  `src/sim/map/types.ts`; `isEnclosed` / `roomLabels` in `derive.ts`.
- **Monster pathing.** Answered by the battle: monsters do not use the map's path modes. They follow flow
  fields over the battle's own ground (`src/sim/battle/derive.ts`), where closed doors are walls. The map's
  modes stay `'auto'` and `'ordered'`, for otters.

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

## First playable (2026-12-22)

### Claude's choices (built this way, not approved yet)

Base and building:

- **FP-R1 Start layout.** Three firing steps stand in the middle of their faces, the south one a tile off: the 1 × 4 gear rack does not fit beside a middle step inside a 9 × 9 module.
- **FP-R2 What blocks.** Furniture blocks movement but not sight; the generator blocks both; firing steps block neither.
- **FP-R3 Limits on building.** Outer walls cannot be demolished. Walls and doors are built only on inner floor. Nothing may be placed so that it cuts the deck in two, shuts off a bed, or leaves the rack without a free tile beside it. Plans count as if they were already built, and fallen inner walls as if they stood. A plan that others were allowed because of cannot be cancelled before them.
- **FP-R4 Paying.** A price is paid when the work is ordered and comes back in full when it is cancelled. A wall that falls cancels the work on it. Orders are taken with the lever down too; the work starts once it is up. Only the generator upgrade, which is instant, has to wait for the lever.
- **FP-R5 Work.** One otter works on one job from a tile next to it, or from the nearest free one where furniture or other plans take all of those (walls behind the rack). What closes a tile is finished only once the tile is empty and no otter would be shut in. Moving a turret or furniture takes 2 s of work at the new place. A generator upgrade is instant.
- **FP-R6 Repair speed.** Repairs keep the decided 0.75 × of one monster's damage between raids too, so raising one wrecked wall takes one otter about 67 s. The brief asked for generous work speed between raids; that was applied to building, moving and demolishing only. **To ask:** should repairs also go faster between raids?
- **FP-R7 Repair in a raid.** With the lever raised while a raid is still on, otters in work clothes do repairs only. With the lever down nobody repairs.

Otters:

- **FP-R8 Posts.** Without an order an otter in combat gear takes the free firing step nearest the raid's side. An order in a raid holds until the raid ends, the lever is raised, or a crew-wide button is pressed. Between raids an order is just a walk.
- **FP-R9 Falling back.** "Everyone fall back inside" sends otters to tiles away from the outer walls, as far as possible from holes, or from the raid's side when there are none.
- **FP-R10 Shooting.** Otters do not shoot while walking. The wide view from a step counts only while standing on it, and still counts when the outer wall in front is rubble. Range is measured from the otter's own tile.
- **FP-R11 Recovery.** Otters still standing at the end of a raid are at full health. Those that were down are put to bed at once, get up after 8 s and have 60% health in the next raid.

Monsters:

- **FP-R12 Old holes.** For a hole that is already open when its raid starts, each monster draws its entry chance once, when it arrives at the walls. Holes that open during the raid are drawn for when they open, as decided.
- **FP-R13 No room.** A monster outside that finds no free place at any wall goes in through an open hole, if there is one.

Turrets and raids:

- **FP-R14 Eyes.** Any working turret and any otter on its feet counts as eyes for the mortar.
- **FP-R15 Raised lever.** Raising the lever in a raid freezes the turrets' reloading where it is.
- **FP-R16 The end.** The battle is won the moment the last monster of the fifth raid dies.

Screen:

- **FP-R17 Pause.** An order given while paused takes effect at once: the battle moves on by one tick (1/30 s) for it.
- **FP-R18 Searchlights.** One per basic turret. Without a target it sweeps dimly toward the raid's side. The mortar has none, since it fires at what others see.
- **FP-R19 The arrow.** The alarm's arrow stays until a few seconds after the first contact.
- **FP-R20 Records.** "Save record" writes the seed and the commands, and a hash that proves a replay matches. "Open record" plays it back on screen; `tools/replay.ts` replays it without one.
- **FP-R21 Names.** The otters' names (Mori, Duna, Pebble; in Korean 모리, 두나, 조약돌) are placeholders.

### Seen in the bot runs
- Goals, set by ops in the brief and used by `tools/selfplay.ts`: both bots beat the first raid in at least 95% of the games; the normal bot beats all five in 45 to 60%, the weak one in at most 20%; a game takes 10 to 15 minutes at normal speed; putting everything into one thing does not beat mixing.
- 200 games of the normal and the weak bot, 60 of the others: normal 57.5%, weak 0%, turrets only 20%, generator only 0%, mortars only 35%. The normal bot's games take 10.3 minutes on average, those of the weak one 8.0, since they end early.
- A plan with one mortar among turrets and generator levels beats all five raids in about 95% of the games. The goal was set for the bot without a mortar, so a player who saves for one has it easier than planned.
