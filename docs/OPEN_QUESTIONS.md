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
- **B1-R2 The alarm and the speed.** The alarm sets 1x once, when it sounds, and so does the first strike of a raid. A pause stays a pause, and a player who speeds up again is left alone. The same goes for the warning, the low-fuel warning, the notice before the light, the light, and every start of a stop in the dark (`docs/design/raids-screen.md`, 1.6).
- **B1-R3 The last two hours.** Between the warning and the dark, otters are awake and work, whatever the hour.
- **B1-R4 The second start.** A finished base with 380 shale, 25 steel, 8 turrets and a mortar, signal 125, on day 8 at 7:00.
- **B1-R5 Start places.** Beds stand side by side so that machines find room. An otter without a bed sleeps where it stands.

Goods:
- **B1-R6 Racks.** Every rack takes everything at first; a new one copies the rack it touches. Otters carry to racks only, never from rack to rack unless the rack no longer takes the item. A trip gathers from places up to 3 tiles apart.
- **B1-R7 Overflow.** What does not fit spreads to the nearest tiles that can be reached, then to floor that cannot. Only when every tile is full does one bare floor tile go over its limit; it is the one exception to the capacity rule. A rack never holds more than fits, and nothing is put on a ruin. If there is no bare floor at all, the pile lies where a plan or a piece of furniture is. What a demolition frees may lie on the tile it frees.
- **B1-R8 Prices.** Drill 120 steel (40 at first; the bots then won by building two at once), door 15 stone, firing step 10 stone.
- **B1-R9 Building time.** Walls and doors take 16 s (2 s before), so that tearing a wall down and building it anew is never quicker than repairing it.
- **B1-R10 Plans without goods.** A plan may be placed before its goods are there. It waits, is passed over by the otters and says why, with the names of the goods it lacks.
- **B1-R11 Machines.** Trays hold 75 (drill, collector) and 50 (smelter); a smelter has room for 40 ore. A drill hands out what it dug in lots of 25, or when its otter leaves. The collector stops at 100 stone aboard, a limit the player can change. A moved rack or machine takes its contents along.

Work:
- **B1-R12 Order of work.** Urgent fuel, damaged walls, building, refuelling below half until full, loading the smelter, carrying, drill; within one kind the nearest. An otter leaves the drill after 2 hours and chooses again.
- **B1-R24 Whose goods come first.** Rule 8.11 of `docs/design/work-goods-building.md`: plans that what lies free is enough for, the nearest first, then the others. Added by Claude: among the others the one short of the fewest pieces is first, so that a turret planned after a drill gets the next steel; repairs come before all, and steel is brought to a broken turret while the wall under it is still being repaired; otherwise a drill for 120 steel would take the last pieces.
- **B1-R13 In a raid with the lever up** only repairs, the goods they need and refuelling go on.
- **B1-R14 Arming one otter.** Beside the two buttons for everyone, each otter has its own combat stance; it ends with the raid.
- **B1-R15 Waking for fuel.** Below 5 hours of fuel one sleeper is woken, only while the machine moves or the dark is less than a day away, and only when nobody else is free or already on the way.

Moving:
- **B1-R16 The lane.** The rows of the machine and 3 tiles on either side never hold rocks.
- **B1-R17 Turning back.** Unfolding a half-folded anchor takes only the time spent so far, and the other way round.
- **B1-R18 Left behind.** A monster that the ground carries off the map comes back on from the edge. One that stands in front of the bow holds on.

Raids and the dark:
- **B1-R19 Monsters per signal.** Signal / 5 *[ops, for testing]*. On paper it was decided as / 8; with 8 the bots never lost to a raid, so Claude built / 3.5; 5 is ops' value between the two. **The director judges it by playing.**
- **B1-R20 Quiet times.** A raid that would fall into the quiet time comes at a random hour of the day after it. A raid that the dark cuts off does not make the next one harder, but an otter down or a turret lost still makes it easier (1.2.4). A raid with no room on its side takes another side.
- **B1-R21 Monsters at dark.** They are gone from the simulation at once and do nothing more; the screen lets them fade for up to 3 s.
- **B1-R22 The low-fuel warning** comes back only after fuel was 2 hours above what is needed. Shale being carried counts.
- **B1-R23 Save slot.** It stays after a loss, and the result screen offers to load it, with day and hour, when it belongs to the lost run (same start, seed and orders up to then). "To the title" saves first, but not a run that is over. A new game asks once when there is a saved one, and then takes its place at its first save.
  - One more save is made at the two-hour warning, in a place of its own *[Claude, for testing]*. After a loss both are offered, each with day and hour, because the save of a dawn in the dark may already be lost.
  - A machine that stands in the dark is saved neither at dawn nor on the way to the title while there is an older save; on the way to the title the save of the warning takes its place when that is newer. The save button still saves any moment.
  - A loaded game starts paused. The game also waits while the options are open.
- **B1-R25 Idle monsters and stuck raids.** A monster that has done nothing for 6 s chooses again; one that stands by because every place at the walls is taken is not idle. After 30 s in which no monster walked, struck, pushed or lost health the raid ends as a fault: an event in the log, a line in the browser's console, and a failed test run. Monsters that are still to set out do not count as stuck.
- **B1-R26 The last moment to depart.** The line in the dark counts down the seconds in which Depart from a full stop still saves the machine (15 - 5 = 10, or less when the credit is nearly used up), then says that it is too late. An anchor that is still going down needs only the way back that it has come, and the count knows it. With an empty generator it says so instead, and the result names the fuel.

### Changed after the director played it (2026-12-22)

The director played the first version of build 1 with signal / 5, held all six raids and left the moment the two-hour warning came, with 491 shale. The goal on the screen said 480, which left out the two hours before the dark; the fuel ran out 36 minutes of game time before the light.

- **B1-R27 The credit for stops [director].** One dark era allows 30 s of standing in all and 15 s in one stretch; whichever is used up first ends the run. Driving gives none of the 30 s back; the 15 s start anew once the machine really drives. Folding and lowering count as standing. The next dark era has a new credit. This settles the earlier question about a grace that could be reset for ever.
- **B1-R28 The fuel to have [ops, for testing].** The goal is the dark era and the two hours before it: 50 hours, 500 shale. From the warning on, an anchored machine is measured against leaving at the last moment (48 hours and the time to fold), and one that drives on the last day of light against the hours to the light if it never stopped. Before that day driving changes nothing: the goal stays 50 hours. The window behind the line names the same number in shale and says what it is for.
- **B1-R29 When to leave [ops, for testing].** In the last two hours one line says what helps:
  - fuel enough for leaving now: depart now, with the seconds left to be rolling before the dark;
  - enough only for leaving later: depart in so many seconds, counted down to the moment from which it is enough;
  - too little either way: dig on and depart before the last moment; in the last 5 s *[Claude, for testing; it was 10]* it says to depart now. Pressing later than that loses nothing: the game pauses itself once when the dark finds the machine standing.
  - Driving in the last day of light with too little: anchor, and depart again just before the dark. When even that is not enough: anchor, dig, and depart just before the dark. The line ends 10 s before the dark, when there is no time left to stop and be rolling again.
  - In a raid with the lever down the clock stands still, so there is no line and no red button. With the lever up it says how long there is and to depart.
  - Folding burns no fuel but is counted as if it did, which leaves 5 s to spare. The alarm still sounds from the warning on, as decided (addendum 5), but the button turns red only when it is right to leave.
  - Followed to the letter over a grid of fuel, hour, digging or not, driving or not, with 1.5 s to react: a loss that leaving at the very last moment would have avoided remains only for a machine that ends up with 47.5 or 47.6 hours, one or two pieces of shale wide. It is swallowed as the light comes.
  - Not covered: a machine that drives its fuel away earlier than the last day of light gets no line before that day begins.
  - Checked with the director's own game: loaded at the warning, it is lost by leaving at once and reaches the light by following the line.
- **B1-R30 Moving a thing [director].** It is no tool in the bar any more. A click on a thing opens its panel, which offers to move it, take it down or repair it, or to call off what is planned for it. A click on a planned place opens the panel of the plan, which calls it off too. Dragging a thing with the mouse still works. Take-down and repair stay in the bar for many tiles *[ops, for testing]*.
- **B1-R31 Sending otters [director].** Only an otter called to fight goes where the player clicks: armed by hand, or by the lever. A click on any other opens its panel. An order given before the lever goes up is still walked to its end.
- **B1-R32 Repairs that are already on order.** "Repair all" and single repairs say why nothing new was ordered: nothing is damaged, all of it is on order (with the number left), or goods for the wrecks are missing. The note at the button names the missing goods too, and the texts say "on order", not "being repaired". A take-down that is already on order says so too.

**To ask:**
- **Stops as a way to save fuel.** Standing burns nothing, so a machine that falls less than an hour short in the dark can live by using up its 30 s in two stops. Is that a welcome last resort that the screen should mention, or a hole?
- **Later, noted from the same game:** stock targets for smelter and drill, the drill's switch between ore and shale, otters with nothing to do, orders to work on one thing now, whether "repair all" stays, the look of the firing steps.

### Seen in the bot runs (40 games each, to day 11, signal / 5)
| Bot | Lives through the first dark era | Lost to | At the warning (average) |
|---|---|---|---|
| sensible | 95% | raids on day 7 | 500 shale, 88 steel, 8 turrets, 1 mortar |
| never digs shale | 0% | dark 38, raids 2 (games) | 100 shale, 290 steel |
| only turrets | 0% | dark 40 | 328 shale, 109 steel, 15 turrets |
| only digs | 0% | raids on days 2 to 8 | does not get there |
| does nothing | 0% | raids on days 2 to 8 | does not get there |
| sensible with two drills | 98% | one raid on day 2 | 500 shale, 248 steel |

- **Above the goal.** The goal in `tools/selfplay.ts` is 60 to 80% for the sensible bot. With signal / 3.5 it was 76% of 100 games. Nothing was tuned to bring 95% back down; that waits for the director's playing.
- The sensible bot digs 500 shale and leaves just before the dark, so it arrives with fuel for 2 hours. From the second start it lives through in 40 of 40 games.
- Changed while tuning: monsters per signal (8 to 3.5, then 5 by ops), drill price (40 to 120 steel), signal at the second start (155 to 125).
- All losses of the sensible bot are raids, none is the dark: it always digs enough. How tight the last day feels to a person is for play to show.
- **Playing on to day 25** (20 games each, for information only; build 1 has nothing new to build after the first dark era, and the bots were not taught to prepare for the second, on days 19 and 20):

| Alive at the end of day | 8 | 11 | 12 | 14 | 16 | 18 | 19 | 20 | 21 | 22 | 23 | 25 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sensible | 18 | 18 | 16 | 16 | 16 | 13 | 13 | 13 | 11 | 6 | 5 | 1 |
| sensible with two drills | 20 | 20 | 18 | 17 | 13 | 11 | 11 | 1 | 0 | 0 | 0 | 0 |

  The sensible bot falls to raids of 40 and more monsters after the second dark era. The one with two drills is swallowed on day 20 in 10 games; the other 10 fall to raids.
- No game had a stuck raid or anyone standing idle.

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

## The look in the game (2026-12-22)

The look of round 7 is approved (`docs/DECISIONS.md`); these are the places where the real game needed something the round did not show.

### Claude's choices (built this way, not approved yet)

Light:

- **LK-R1 Searchlights follow slowly.** A light swings after its gun at 0.5 radians a second (up to four times as fast in a fast game), apart from the barrel, never aims nearer than 3.2 tiles and opens a little close by, so that the crowd at the wall is lit and does not flicker. When power moves from one gun to another, the lights fade over a moment. A light that points onto the hull burns at 30%, and by day every one burns at 30%: at full strength it only left a pale spot on sunlit ground. A gun without a target has its light off. The light starts beyond the edge of the hull, never on the wall tops, and is narrower and a third weaker than before (guard's finding, 2026-12-23: patches as bright as day on three sides, a crown of beams on the wall).
- **LK-R2 Headlights.** On while the machine is not anchored and there is no daylight, and all through the dark era; off in a raid.
- **LK-R3 Home power.** While all power is on the turrets, the lamps on the devices at home are red.
- **LK-R4 Eyes.** Monsters in the dark show red eyes with a faint glow, so that a raid outside the lights can be counted. On the hull the glow is stronger, and there by day too.
- **LK-R15 Cold light on the hull.** In a night raid the walls, the door and the guns take a weak cold light from one side, so that walls, damage and wrecks can be read; ruins, which lie low, take more than twice as much. The ground outside stays black.
- **LK-R16 Monsters stay dark in the light.** In a searchlight they are dark shards against bright ground; on the hull they are darker still, with a pale edge. They climb over racks, beds and devices instead of standing in them, so that they can be found there; this changes the picture only. How bright they are outside the lights is still open.
- **LK-R17 The sheen of the dark** (`docs/ART_DIRECTION.md`, 3.4) follows how the machine really moves: every 20–40 s at full speed and at least 8 tiles off, every 6–10 s while it slows down, and while it stands from every 6 s down to every 1.6 s, closing in to 1 tile from the hull. Being swallowed has no scene of its own: the result window opens over the lit base, in both pictures.

Battle:

- **LK-R5 The mortar's blast** is the baked fire of round 7 at a size that fits a shell. Two blasts in any second light the ground fully, the rest only glow; what goes off in the same moment counts as one. Of guns closer than 6 tiles to each other one in 0.9 seconds lights it fully, the others give an eighth of that. In a fast game a gun shows its flame at most every 0.4 seconds, and at 12x no blast lights the ground fully.
- **LK-R18 The camera push.** A falling wall, a blast, the lever, the anchor: one slow push, back, and a short tremble, at rest after about a second. Never more than 0.25 tile, however much falls at once; "reduce flashing" leaves an eighth of it, and above 3x there is none. The plain picture keeps its old, faster shake.
- **LK-R21 A fast game flows.** At 12x a dark crowd that races over pale sand counted as seven large flashes a second. Above normal speed each picture now flows out of the last ones like a long exposure: 0.02 s at 3x, 0.05 s at 6x, 0.11 s at 12x, and 2.5 times as long with "reduce flashing". Walls and floor stay sharp, also while the camera moves; whoever runs leaves a short trail. Normal speed is unchanged, and a pause shows the whole picture at once. The plain picture has no such thing.
- **LK-R6 The shell's path** bends up the screen a little. Seen from this high it would otherwise be a straight line.
- **LK-R22 The basic turret.** Awake within 0.4 s of its current, always before its first shot; its searchlight comes up with it, without a flicker or a flash, and the line of a gun that has a target before its turn fills as it wakes. It holds its barrel on a target for 0.14 s after a shot, then swings to the one it takes next. Its body is the cast-iron half dome (director, 2026-12-23): one barrel in a slot on the right, the searchlight in a step on the left. Asleep the dome is rolled shut in its ring, so that only its dark back is seen; it rolls open like an eye. Each shot throws the barrel back and the dome a little back and round, and all of it is home again after 0.34 s. The bullet flies at 75 tiles a second, never longer than 0.12 s, and only when it is there does the monster flinch, shed chips or fall apart. The steel behind the muzzle turns dull red after about fifteen shots without a break and cools within seven seconds.
- **LK-R23 The mortar.** The shell is an iron body that looks nearly twice as large at the top of its way, since height is size from above; it shines only at its tail and only while it rises, and the dotted path vanishes behind it. The fire of round 7 burns out within a second, and its black smoke, unchanged in kind, stands about 2.5 s; of many clouds the older ones thin out sooner, six at most. Monsters' eyes show through it. A blast throws the light bodies up, the heavy ones hardly. Whom it throws does not turn pale as from a bullet: they stand in its light, and a crowd that pales with it was one more large flash. However many shells fall on one place, it keeps one scorch mark.
- **LK-R24 The otter's rifle** has half the flame of a turret and a third of its light, no casing and no heat. The otter leans in before the shot and is pushed back onto its rear foot by it.
- **LK-R25 The shockwave launcher** has no rules in the game yet; only `tools/range` lets one off. The picture: no flash and no light, a front of bent air and swept dust that reaches the end of its cone in 0.42 s, monsters that slide back 2 tiles as one when it meets them, and stand dazed for the 2 s: flat, slow, eyes dim. In the black of night its front has a faint grey of its own, or one would not see where it went.
- **LK-R26 Power lines** are dark cables. Only the last tile, at the foot of its gun, is lit: bright when the gun fires, quiet when it waits, dark without power; such a gun also hangs its head. A pulse runs along the whole line only while it is switched on. Lit all the way, a dozen lines were a web of orange over every room (guard's finding, 2026-12-23). The director saw it on the firing range and wants it so (2026-12-23); it takes the place of the orange lines of 2026-12-20 and 2026-12-21, which `LINE.along` in `deck.ts` would bring back. No line is brighter than the colour scheme gives every line. For the same reason the mortar lost its orange ring, which said no more than its status light does: it has power.
- **LK-R27 Searchlights.** Six can shine at once. With more guns than that a lamp keeps its place while its gun has a target, guns without a lit neighbour come first, and one lamp goes down over half a second before another comes up. Before, twelve lamps changed places from picture to picture, which was the largest flash of all.
- **LK-R7 Exhaust.** The machine leaves sooty smoke behind it while it drives.

Shapes and signs:

- **LK-R8 Walls** in a row are drawn as long blocks. Damage and wrecks stay with their own tile.
- **LK-R9 Firing steps** are drawn as single pieces with their back to the wall. A setting draws those side by side as one layer; it changes the picture only. The director has not chosen between the two yet. They are painted ochre, as in the build bar: grey steel was lost on the grey floor.
- **LK-R19 Guns without power** carry a larger, full red light that also lights the wall under them, by day too.
- **LK-R10 Racks** show a bundle for every 12.5 of volume, so a full rack looks full with any goods. They have a lid since 2026-12-23 (LK-R30).
- **LK-R11 Signs** (sight, arc, places) are thrown light and 38% weaker by day than at night.
- **LK-R12 Otters** wear the scarf colour of their card on the left. There are ten colours, one for each of the ten faces; from the eleventh otter on they begin again.
- **LK-R28 The generator** is the one-eyed turbine (director, 2026-12-23). The lids of its eye leave a slit at home and stand wide open in battle, with the same swing as its light. The shale in its two bunkers goes down with the fuel store, from the right to the left.
- **LK-R29 The combat rack** is the chest of eight sealed boxes (director, 2026-12-23). Shut, it shows nothing of what is in it, so the picture no longer tells how many sets are left. The box before an otter slides out and opens while that otter changes, and shuts after it.
- **LK-R30 Racks have a lid** and are shut as a rule (director, 2026-12-23). The player's click opens that rack and all that touch it, each 0.07 s after the one before it. An otter that puts goods in or takes them out opens that one rack only; it begins to open when the otter is one step away and shuts half a second after the last one that used it (director), so several in a row do not make it flap. A lid takes 0.75 s to open and 0.5 s to shut, in the player's time, not the game's: at 12x a busy rack simply stays open. Racks touch side by side, not corner to corner, and material and freezer racks open together.
- **LK-R31 On a shut rack** an otter walks on the lid; as the lid opens it sinks in among the goods. The same holds for the combat rack, which has no lid as a whole.
- **LK-R37 The mortar in its box** (shape chosen by the director, 2026-12-23) leans about ten degrees toward its target and does not turn. Its two leaves are open while the guns are awake and shut when they sleep or have no power, so a shut box also tells of a power cut. A shot throws tube and platform a quarter of a tile down the shaft; they are up again within 0.9 s, long before the next shell.
- **LK-R32 Not in the rules yet**, but with a shape that waits for them: hospital bed, stove, freezer rack, mushroom, potato and fiberwood rack, refinery, combat lever in its room. The bar of that lever goes over in 0.4 s; the lever of the panel stays as it is. What each of them needs from the rules is listed in `src/ui/look/models/README.md`.
- **LK-R33 Mushrooms as goods** are still the red ones with pale dots, while the chosen mushroom rack grows pale ones. The director has not been asked.
- **LK-R34 Weak lamps outside**: at night the rig and every otter that digs have one (director, 2026-12-23). They are for the eye only: they reveal nothing to the guns. Their strength and reach are Claude's: as weak as a lamp can be that still shows the drill, off by day and while the machine drives.
- **LK-R35 An otter that digs** stands a quarter of a tile further from the rock than the middle of its tile, or the drill would vanish in the stone. On the way it has the drill on its back, and coming home its load in its paws.
- **LK-R36 A mark "to be dug"** is four thin corners round the tile, fainter at night. Rock, ore and shale keep their colours in every scheme: the ground is nature's.

Speed:

- **LK-R13 Pixels.** The 3D picture has at most 2.1 million pixels in high quality and 1.1 million in low, and is stretched to the window beyond that. Panels and text stay sharp.
- **LK-R20 A lost graphics card.** After the second loss within five minutes the plain drawing takes over and says so. The player's choice in the options stays; one click there, or the next start, brings the full picture back.
- **LK-R14 Measure speed** plays ten seconds five times: the plain drawing, low, high, high from far away (60 monsters each), and high with 200.
