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

## Build 1: dig, hold out, run (2026-12-22)

Built from the director's decisions of 2026-12-22 up to addendum 7. Where this list and "First playable" below differ, this one is what the code does (no generator upgrades, no materials for a won raid, prices in goods).

### Claude's choices (built this way, not approved yet)

Time and start:
- **B1-R1 The first day.** A run starts on day 1 at 7:00. Dark begins at midnight, at the start of day 9. The first raid comes at a random hour of day 2.
- **B1-R2 The alarm and the speed.** The alarm sets 1x once, when it sounds. A pause stays a pause, and a player who speeds up again is left alone. The same goes for the warning, the low-fuel warning and the light.
- **B1-R3 The last two hours.** Between the warning and the dark, otters are awake and work, whatever the hour.
- **B1-R4 The second start.** A finished base with 380 shale, 25 steel, 8 turrets and a mortar, signal 125, on day 8 at 7:00.
- **B1-R5 Start places.** Beds stand side by side so that machines find room. An otter without a bed sleeps where it stands.

Goods:
- **B1-R6 Racks.** Every rack takes everything at first; a new one copies the rack it touches. Otters carry to racks only, never from rack to rack unless the rack no longer takes the item. A trip gathers from places up to 3 tiles apart.
- **B1-R7 Overflow.** What does not fit spreads to the nearest tiles that can be reached. Only when every tile is full does a tile go over its limit; it is the one exception to the capacity rule.
- **B1-R8 Prices.** Drill 120 steel (40 at first; the bots then won by building two at once), door 15 stone, firing step 10 stone.
- **B1-R9 Building time.** Walls and doors take 16 s (2 s before), so that tearing a wall down and building it anew is never quicker than repairing it.
- **B1-R10 Plans without goods.** A plan may be placed before its goods are there. It waits, is passed over by the otters and says why.
- **B1-R11 Machines.** Trays hold 75 (drill, collector) and 50 (smelter); a smelter has room for 40 ore. A drill hands out what it dug in lots of 25, or when its otter leaves. The collector stops at 100 stone aboard, a limit the player can change. A moved rack or machine takes its contents along.

Work:
- **B1-R12 Order of work.** Urgent fuel, damaged walls, building, refuelling below half until full, loading the smelter, carrying, drill; within one kind the nearest. An otter leaves the drill after 2 hours and chooses again.
- **B1-R13 In a raid with the lever up** only repairs, the goods they need and refuelling go on.
- **B1-R14 Arming one otter.** Beside the two buttons for everyone, each otter has its own combat stance; it ends with the raid.
- **B1-R15 Waking for fuel.** Below 5 hours of fuel one sleeper is woken, only while the machine moves or the dark is less than a day away, and only when nobody else is free or already on the way.

Moving:
- **B1-R16 The lane.** The rows of the machine and 3 tiles on either side never hold rocks.
- **B1-R17 Turning back.** Unfolding a half-folded anchor takes only the time spent so far, and the other way round.
- **B1-R18 Left behind.** A monster that the ground carries off the map comes back on from the edge. One that stands in front of the bow holds on.

Raids and the dark:
- **B1-R19 Monsters per signal.** Signal / 3.5 instead of the / 8 on paper: with 8 the bots never lost to a raid. **To ask:** is this the size of raid the director wants, or should the signal itself be larger?
- **B1-R20 Quiet times.** A raid that would fall into the quiet time comes at a random hour of the day after it. A raid cut off by the dark still counts for the hidden adjustment. A raid with no room on its side takes another side.
- **B1-R21 Monsters at dark.** They are gone from the simulation at once and do nothing more; the screen lets them fade for up to 3 s.
- **B1-R22 The low-fuel warning** comes back only after fuel was 2 hours above what is needed. Shale being carried counts.
- **B1-R23 Save slot.** It stays after a loss, so the last dawn can be loaded again. "To the title" saves first.

### Seen in the bot runs (100 games each, to day 11)
| Bot | Lives through the first dark era | Lost to | At the warning (middle value) |
|---|---|---|---|
| sensible | 76% | raids on days 4 to 8 | 500 shale, 77 steel, 8 turrets, 1 mortar |
| never digs shale | 0% | dark 73, raids 27 | 100 shale, 278 steel |
| only turrets | 0% | dark 63, raids 37 | 323 shale, 100 steel, 15 turrets |
| only digs | 0% | raids on days 2 to 7 | does not get there |
| sensible with two drills | 61% | mostly early raids | 500 shale, 233 steel |

- The sensible bot arrives with fuel for 2 hours more than needed. From the second start it lives through in 81%.
- It has the 480 shale together about 11 hours before the warning (middle half of the games: 10 to 11; 40 games), in the last morning. Its plan, dig ore first and shale last, sets that time.
- Changed while tuning: monsters per signal (8 to 3.5), drill price (40 to 120 steel), signal at the second start (155 to 125).
- All losses of the sensible bot are raids, none is the dark: it always digs enough. How tight the last day feels to a person is for play to show.

## First playable (2026-12-22)

### Claude's choices (built this way, not approved yet)

Base and building:

- **FP-R1 Start layout.** Three firing steps stand in the middle of their faces, the south one a tile off: the 1 × 4 gear rack does not fit beside a middle step inside a 9 × 9 module.
- **FP-R2 What blocks.** Furniture blocks movement but not sight; the generator blocks both; firing steps block neither.
- **FP-R3 Limits on building.** Outer walls cannot be demolished. Walls and doors are built only on inner floor. Nothing may be placed so that it cuts the deck in two, shuts off a bed, or leaves the rack without a free tile beside it. Plans count as if they were already built, and fallen inner walls as if they stood. A plan that others were allowed because of cannot be cancelled before them.
- **FP-R4 Paying.** A price is paid when the work is ordered and comes back in full when it is cancelled. A wall that falls cancels the work on it. Orders are taken with the lever down too; the work starts once it is up. Only the generator upgrade, which is instant, has to wait for the lever.
- **FP-R5 Work.** One otter works on one job from a tile next to it, or from the nearest free one where furniture or other plans take all of those (walls behind the rack). What closes a tile is finished only once the tile is empty and no otter would be shut in. Moving a turret or furniture takes 2 s of work at the new place. A generator upgrade is instant.
- **FP-R6 Repair speed.** Answered by the director on 2026-12-22: repairs go faster while no raid is on, and stay at the decided 0.75 × of one monster's damage during one. The factor is 4 *[test]* (`work.calmRepairFactor`): one otter raises a wrecked wall in about 17 s between raids, 67 s during one.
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
- **FP-R15 Raised lever.** Raising the lever in a raid switches every turret off and clears its aim: with the lever down again, each aims for its full reload time first. (Changed in the third pass; the reloading used to freeze.)
- **FP-R16 The end.** The battle is won the moment the last monster of the fifth raid dies.

Screen:

- **FP-R17 Pause.** An order given while paused takes effect at once: the battle moves on by one tick (1/30 s) for it.
- **FP-R18 Searchlights.** One per basic turret. Without a target it sweeps dimly toward the raid's side. The mortar has none, since it fires at what others see.
- **FP-R19 The arrow.** The alarm's arrow stays until a few seconds after the first contact.
- **FP-R20 Records.** "Save record" writes the seed and the commands, and a hash that proves a replay matches. "Open record" plays it back on screen; `tools/replay.ts` replays it without one.
- **FP-R21 Names.** The otters' names (Mori, Duna, Pebble; in Korean 모리, 두나, 조약돌) are placeholders.

Second pass (2026-12-22):

- **FP-R22 What counts as a repair.** The faster speed holds for every repair: dents, wrecked walls and doors, and wrecked turrets (1 s of work instead of 4). Building, moving and demolishing keep their speed. "No raid" ends with the alarm, not with the first contact. Work done is kept when the speed changes.
- **FP-R23 Rack places.** Three material racks stand in the north-east (one on the north side, two on the east), the freezer rack beside the stove on the west side. All keep off the corners, since a firing step in a corner sees over two walls. A rack takes its tile like other furniture: to put a firing step there, the player moves the rack first.
- **FP-R24 Rack looks.** One material rack looks full at 80 materials and the next one fills after it, so all three are full at 240. The freezer rack's glow does not change with the lever. Monsters walk over racks as otters do.
- **FP-R25 Cheaper generator.** Generator levels cost 40 · 50 · 60 · 70 instead of 60 · 80 · 100 · 120, and raid 4 pays 150 instead of 120. With raid sizes alone, a plan without a mortar fell to about 2% where the mortar-saving one won 60%.

Third pass (2026-12-22):

- **FP-R26 How near a target is.** Counted in tiles from the target to the line of the outer walls, fallen ones included. A monster inside counts as 0, the most urgent. For a mortar it is the tile it aims at.
- **FP-R27 Hold time.** It runs from the moment a turret is switched on and is not renewed. After it, the turret stays on until a more urgent one needs its power. A turret that loses its target gives up its power at once.
- **FP-R28 A shot at a dead target.** When another turret kills the target in the same tick, the turret takes the next one it sees at once; when there is none, its aiming starts over.
- **FP-R29 A turret that is off.** Its searchlight goes out and its power line dims. Without a target it is not "off" and keeps its light.
- **FP-R30 Standby when placing.** Turrets already planned count as built, so planning two in a row shows 40 → 50, then 50 → 60. Moving a turret changes nothing and shows nothing.
- **FP-R31 The power bar.** The standby draw against the output shows all the time, "turrets on" only in a raid with the lever down.
- **FP-R32 Messages in a raid from the north.** While the arrow stands under the messages, only the newest one shows.
- **FP-R33 Korean word for turret.** The screen now says 포탑 everywhere, as the director does; it said 터렛.

### Seen in the bot runs
- Goals since the second pass, set by ops and used by `tools/selfplay.ts`: the bot that saves for one mortar beats all five raids in 50 to 65%; the normal bot, without a mortar, does clearly worse but is not hopeless; the weak one wins at most 20%; both old bots beat the first raid in at least 95%; a won game takes 10 to 15 minutes at normal speed; putting everything into one thing does not beat mixing.
- 200 games each, all five raids beaten: saver 61%, mixed 56%, stepper (firing steps, then as the saver) 51%, mortarFirst 24%, normal 18.5%, mortars only 8.5%, weak, turrets only and generator only 0%. The first raid is beaten every time. On 200 other seeds: saver 61%, mixed 51%, stepper 46%, normal 18.5%, weak 0%.
- **Missed: the length of a game.** A game the bots win takes 7.5 minutes on average, against 10.3 before. Faster repairs take away nearly three minutes, and larger raids give little back. The bots wait 20 s between raids and pull the lever after 2 s; a player who takes about a minute between raids is at 10 minutes. **To ask:** is a shorter game fine, or should something else fill the time?
- **Third pass** (raid 5 with 60 monsters, bots unchanged), 200 games each, all five raids beaten: saver 62.5%, mixed 53%, stepper 49%, mortarFirst 27.5%, normal 19.5%, mortars only 1.5%, turrets only 1% (it fills the 12 wall places on the bots' list and then stops), weak and generator only 0%. The first raid is beaten every time. On 200 other seeds: saver 66%, normal 15%, weak 0%. One monster more or less in raid 5 moves the saver by several points: with 61 it wins 56% of 400 games.
- How often a turret was off for want of power, at least once in the raid, 40 games each: saver 27, 23 and 12 games in raids 3, 4 and 5; normal in none. The normal bot buys more generator than its turrets use. The bots were not taught the new rule.
- Working out every turret's target each tick costs little: 62 monsters against 8 turrets and a mortar take 0.08 ms a tick instead of 0.03, 22 turrets and 10 mortars 0.28 instead of 0.04. A tick is 33 ms long.
- Extra firing steps do not pay for the bots: the stepper wins less often than the saver. They fill three corners and two sides with steps before they save for the mortar, and never send an otter by hand.
