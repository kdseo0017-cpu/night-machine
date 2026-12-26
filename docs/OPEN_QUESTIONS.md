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

## Build 4: the long rhythm (2026-12-25)

24 light days and 4 dark ones (docs/DECISIONS.md, 2026-12-24, addenda 31 and 32, on trial). Raids are untouched. Only
`era.lightDays` and `era.darkDays` are the director's; what follows from them is read from the config.

### Claude's readings (built this way, not approved yet)

- **B4-T1 What to have** keeps its rule: the dark era and the two hours before it, now 98 hours. The line at the lower right counts against it from the first minute ("30 / 98 hours"), and its window names the pieces that are missing and how many days they take at this pace. There is no new text for it.
- **B4-T2 Refined fuel** is kept in stock up to 200 instead of 100: the same two thirds of a dark era with two modules.
- **B4-T3 Food for the dark** is counted for the last day and the dark era, five days, and no longer for all the days before it, which nobody stores for. The box of the food names the days until the light only from the notice on; the window of the dark era says "needed".
- **B4-T4 The first steps** ask for leaving from the notice on, one day before the dark. Until then the line would have stood there for three weeks.
- **B4-T9 The first dark era comes on day 29** instead of 25 [later: director 2026-12-26; the day: ops, for testing, settled after the director has played]. It lasts 4 days as before. That gives one raid more, near day 28, and a few days of use for the first autocannon before the dark.
- **B4-T5 The start on the last day** is day 28 at 7:00 (24 until 2026-12-26), with 940 shale aboard of the 960 that four days take, and three tanks for it. *(860 before: then a whole day on the nearest field and leaving at the last moment ended an hour short, on seeds 1, 2 and 8. With 900 leaving at the warning was lost on seed 2, with 920 and 940 it was won.)* It is as before a start that needs a day's digging on a field.
- **B4-T6 The watch** in the dark nights is given up by an otter that goes down. Four nights were long enough for that to happen.
- Saves from before open no more, as with every change of a number that is not listed as an earlier page; the save version stays.

### Is there a way through? What it takes, from the config

98 hours. A field gives 480 shale at 8 an hour and rig (until 2026-12-26: 6), plain ground 1. Each module has its rig.

| Modules | Fuel in shale | Raw: tanks beside the generator, fields, hours on them | Refined: pieces, shale for them, tanks, fields, hours on them, hours at the refinery |
|---|---|---|---|
| 2 (tier 1) | 980 | 3, 2.0, 82 | 327, 654, 1, 1.4, 54, 16 |
| 3 (tier 2) | 1470 | 5, 3.1, 82 | 490, 980, 2, 2.0, 54, 24 |
| 4 (tier 2) | 1960 | 7, 4.1, 82 | 654, 1308, 3, 2.7, 54, 33 |

The light era has 576 hours, so nothing has to change for it. With two modules the refinery is a convenience, with four nearly a must.

### Whole games, both rhythms

`grower`, seeds 1 to 12, raids as they are, the fourth otter's rescue in it, played to day 29.

| | 24 + 4 | 8 + 2 |
|---|---|---|
| Alive on day 25 | 10 of 12 | 10 of 12 |
| Fuel at its first dark, hours (98 and 50 needed) | 127 to 181 | 102 to 125 |
| Through its first dark | 10 of 10, 33 to 85 hours left | 12 of 12 |
| Lost, all by raids | raids 6 and 7, days 21 and 23 | raid 4 twice, days 12 and 13 |
| Raids before day 25, median | 7 | 6 |

- **The rhythm does not make raids harder, and nobody was swallowed.** Twenty-four games cannot show a difference of one or two.
- **With the monsters drawn to the generator's side and to gates** (save version 29), the same seeds: 9 of 12 alive on day 25 in the long rhythm (125 to 160 hours at the dark, all 9 through), 8 of 12 in the old one. The losses are raids 2 to 4, days 7 to 14.
- This bot stands with 7 or 8 basic turrets from the second raid to the sixth, while the raid grows from 20 to 45. It never makes a flame turret.

- **More modules get their fuel together too,** at tier 2 with the refinery: 127 to 139 hours with four modules (5 games), 129 and 151 with three, 157 to 181 with two; 2 to 4 tanks.

The people of `tools/bots/people.ts`, 20 seeds each, the state before the rescue, to day 29 (measured by the lab): games alive after day 16 / 20 / 24 / 28.

| | 24 + 4 | 8 + 2 |
|---|---|---|
| standard | 18 / 17 / 16 / 16 | 16 / 16 / 16 / 16 |
| exploiter | 12 / 11 / 11 / 11 | 13 / 13 / 13 / 8 |
| novice | 8 / 0 / 0 / 0 | 7 / 7 / 1 / 0 |

All 27 that reached the four dark days came through, with 146 hours of fuel or more at their start. Every loss is a raid, at tier 1 with two modules. In the long rhythm the novice falls sooner, at the fifth raid. The lab found it there with 23 basic turrets and more on the first generator, whose standby draw leaves too little to fire with; why the rhythm brings that forward was not looked into.

### Is the dark empty?

Working hours with nothing to do in the four days, three of the bases above. "Orders" = every open project in line, steel and
components without end. A crew of four has 192 working hours there.

| Seed | As the bot plays | With orders | With orders and 300 ore more |
|---|---|---|---|
| 1 | 84% | 34% | 23% |
| 3 | 90% | 47% | 25% |
| 5 | 61% | 20% | 3% |

- What was left to do on day 25: 68 of 148 hours of research in every game; 10 ore an hour at the smelter, 3 steel an hour as components, 40 shale an hour at the refinery.
- **Work is not what lacks, but ore and steel to work on:** digging stands still for four days. Half of the bases came with 430 ore, the other half with none. Nothing on the screen says "take ore along".

### Faults of the bots that decided late games

They are mended; what was measured of late days before 2026-12-25 has them in it.

- A place that the game refused was asked for again every second, and nothing else was ordered (`sensible`, from day 4).
- The order of refined fuel did not grow with the modules (`grower`: 93 of 98 hours with four).
- A door behind which the wall of a room stood counted as the way into a module, so its last wall was refused for ever (`grower`, from day 16 to 18 on).
- Ore for the dark was a fixed amount, two days' worth.

## Build 4: wounds and care (2026-12-25)

Built from `docs/design/body-rooms-care.md`, sections 11 to 16, and the rules marked "from build 4" in the sections before
and after them. The numbers are those of the document, unless a line here says otherwise. Save version 25. The interim rule
(2.3), full health after every raid and the trial of the hospital bed are gone.

### Claude's readings (built this way, not approved yet)

- **B4-W1 The hospital bed and the sick room heal wounds, and only wounds.** Rest and exhaustion go there as fast as in any other bed (sections 14 and 16 name health alone).
- **B4-W2 In the arms of its helper** a patient does not heal: section 14 counts only where it lies.
- **B4-W3 A helper that bleeds itself** sees to its own wound first, on the way if it is walking (12.5, 13.5). Only one that has a patient in its arms lays it down in the bed before that.
- **B4-W4 The player's order to help does one thing** (4.8): it stops the bleeding if there is any, otherwise it carries. Both take two orders, or the crew does the second by itself.
- **B4-W5 Broken ribs** count from the next hit on, also when that hit falls in the same tick.
- **B4-W6 A patient that begins to bleed** while it is carried or fed is let go of: the bleeding comes first (3.1).
- **B4-W7 Seeing to itself, an otter stands still** when it is free. One at its post, called by the lever or sent by the player goes on walking (12.4).
- **B4-W8 A hurt otter on its feet** sleeps in an ordinary bed as always. Only on rest cure does it take a hospital bed (8.2, 8.3).
- **B4-W9 Pain shows on the face:** below 75 health it looks worried (`raids-screen.md`, 2.4.2).
- **B4-W10 Full paws:** an otter with a load or in the middle of a bite does not go to one that bleeds on its feet; another goes, or that one sees to itself. For one that is down it drops everything (4.5).
- **B4-W11 Nobody is woken** for one that bleeds on its feet: it can see to itself (4.2 names no sleepers for it).
- **B4-W12 One that already sees to itself** gets no helper on its own. An order still sends one.
- **B4-W13 Outside in a raid** nobody goes to a bleeding by itself: the alarm calls everybody in. Outside, an otter that sees to itself walks on but does not dig.
- **B4-W15 On the screen:** a red drop and a red edge on the portrait of one that bleeds; a page "Health" on its card with bars for health, bleeding and healing; a chip "name is bleeding" that selects it; a white bandage on a wounded otter whose bleeding was stopped, until its health is 80. The bar of one that is down is violet and shows how far it has recovered.
- **B4-W16 Stop bleeding is the first button** at the lower right while a bleeding otter is selected.
- **B4-W17 Urgent bleeding before urgent fuel** (3.4), but for one case: when the dark is about to take the machine and nothing is left to burn, fuel goes first.
- **B4-W18 One that bleeds at its post** goes on shooting, and its card says what the player can do: press "Stop bleeding" or send another.

### Measurements

Whole games of 20 days with the same twelve seeds, `tools/recovery.ts`. "Before" is full health after every raid. The bots never
press "Stop bleeding"; the last column has it pressed for them at less than 50 health. No number was tuned.

| | sensible, before | sensible, now | standard, before | standard, now | standard, now, with the button |
|---|---|---|---|---|---|
| Games still going after 20 days | 10 of 12 | 10 of 12 | 4 of 12 | 2 of 12 | 4 of 12 |
| Raids beaten | 48 of 50 | 48 of 50 | 33 of 41 | 27 of 37 | 29 of 37 |
| Otters beaten down a raid | 0.28 | 0.32 | 0.93 | 1.08 | 0.95 |
| Otter-hours in bed a raid (sleep counted) | 111.9 | 112.3 | 97.1 | 90.4 | 96.6 |
| of these in hours of work | 0.7 | 1.6 | 0.7 | 1.7 | 1.9 |
| Otter-hours down a raid | 0.1 | 1.5 | 0.2 | 3.0 | 2.5 |
| Working hours in which nobody works because somebody lies there | 0.6% | 0.6% | 0.6% | 0.5% | 0.7% |
| Longest such stretch | 0.8 h | 0.8 h | 1.3 h | 0.8 h | 1.5 h |
| Mean health at the next alarm | 99 | 100 | 97 | 100 | 100 |

- **No spiral** in 36 games: raids lie days apart, and every otter was whole again before the next one.
- **Weak:** twelve games a column cannot tell 2 from 4 games survived. Raids closer together, or a crew without beds, were not measured.

## Build 3, stage 4: skills and food (2026-12-25)

Built from the order for build 3, stage 4, and the director's decisions up to addendum 34. The numbers of the skills, the
potato and the luxury meal are those of `docs/design/`, unless a line here says otherwise. Save version 21. How skills are
shown was decided by the director on 2026-12-25 (through ops).

### Claude's choices (built this way, not approved yet, all [Claude, for testing])

**Skills**

- **B3-F1 Shooting at the start** is 1 for all three, as every skill the design does not name. An otter's gun then hits with 0.75 instead of 0.80 *(0.72 until 2026-12-26)*.
- **B3-F2 The highest level is 6** until there are talents, for everybody and every skill.
- **B3-F3 Experience is a whole number,** counted in points times ticks of a game hour, so that saves never round.
- **B3-F4 Marks never change with levels.** They are set from the two best skills when the game begins; from then on the table is the player's. The technician no longer has a normal mark in construction, so B3-R11 (stage 1) is replaced: miner and technician both follow from their skills.
- **B3-F5 The run of misses** that makes the guns even is counted for each otter, not for each gun.
- **B3-F6 Whose skill on a shared job:** that of the otter who works on it in that tick, for speed and for experience.
- **B3-F7 Carrying a patient teaches** only when it ends in a bed.
- **B3-F8 Nothing announces a new level.** It is seen in the two windows.
- **B3-F9 How skills are shown** is the director's (2026-12-25, after RimWorld; draft `docs/art/skills-in-numbers.html`): marks 1, 2, 3 or an empty cell, a border that is brighter the better the otter is (steps from level 0, 3, 6, 9), and a page "Skills" in the otter's window. *Claude's:* the exact colours; the next level fills up in a darker blue, an orange line marks the limit; the mouse over a cell or a row gives the speed, and in the window how far it is to the next level; the page stays open when another otter is chosen.

**Potatoes**

- **B3-F10 The rack** costs 5 stone and 5 steel and takes 4 s, sowing and harvesting 10 s each, as for mushrooms.
- **B3-F11 New tiles are switched on.** One button switches a tile, another all of them.
- **B3-F12 The limit** is 4 for each otter unless the player sets it, up to 200; each crop has its own.
- **B3-F13 Raw potatoes count in the days of food,** as mushrooms do.
- **B3-F14 A withered plant** keeps the size it had reached and dries, so the state remembers the most it had grown.
- **B3-F15 The line for the lamps** in the list of home power appears only when there are lamps that take power.

**Luxury meals**

- **B3-F16 The stove holds 9 potatoes,** as many as go with its mushrooms. Potatoes stay in the tray when the target falls to 0, and come out when the stove is taken down, as mushrooms do.
- **B3-F17 The dish and the third diet appear** when grow lights are researched, not before.
- **B3-F18 A stove with a target for luxury meals only, outside a kitchen,** says that the dish needs a kitchen.
- **B3-F19 The early meal at 65** never wakes a sleeper.
- **B3-F20 The top bar** hides foods nobody can have yet. On narrow windows the signs and figures of food are smaller, and below 1320 the word "Food" is left out.
- **B3-F21 Days of food** *(ops 2026-12-25)* count only what the otters aboard eat by their food switch. When some take luxury meals and others do not, the group with the least decides. While food is short, a dish that not everybody eats does not stand in for the plain one either.
- **B3-F22 A stove fetches** only for dishes it can begin where it stands and for which the other goods are there (found by the review).

**Construction at the start**

- **B3-F23 Nobody starts below 2 in construction** *(ops 2026-12-25, for testing)*. Before that, two of three started at 1, and building alone made the first day slower.

**Hospital bed and sick room** (the trial of 2026-12-25 ended when wounds came, see "Build 4: wounds and care")

- **B3-F24 Price** 20 steel and 2 components, 20 s, no power. It stays until there is fiberwood.
- **B3-F27 Cured at night,** it leaves the hospital bed for an ordinary one. Without a free one it stays up.
- **B3-F28 Whoever lies in another bed already** is not moved when a hospital bed becomes free.
- B3-F25 and B3-F26 (Medicine and the pace of rest in these beds) are gone with the trial.

### Measurements

60 games of the bot `sensible` with two raids, stage 2 alone against stage 2 with skills and food (construction 2 at the start). The second column was played shortly before the fixes of the second review, which touch luxury meals, cures and mending only.

| | stage 2 | with stage 4 |
|---|---|---|
| First raid held | 60 of 60 | 60 of 60 |
| Second raid held | 50 of 60 | 48 of 60 |
| Turrets at the first raid | 4.5 | 4.0 |
| First turret made after | 7.2 h | 8.3 h |
| Start closed after | 3.3 h | 4.1 h |
| A bed for each after | 6.5 h | 9.2 h |
| Refinery researched (of the games that did) | day 4.3 (58) | day 4.8 (60) |
| Mortar researched (of the games that did) | day 5.7 (54) | day 6.6 (37) |
| Nothing to do | 8.9% | 5.1% |
| Food in store, mean | 4.5 days | 4.4 days |

- **Luxury meals,** 3 games of 16 days without raids: crews that eat them have a mood of 73 to 74 and work at 1.07 of the usual speed; crews on simple meals 55.5 and 1.00. The first luxury meal comes on day 7.4 to 8.2. Nobody went hungry.
- **Overwork and rest cure,** 3 games of 8 days without raids, everybody overworking to 80% exhaustion and then on rest cure; the paces of the two beds were imitated by the script, without their price. Share of the time at work: 41.5% on the normal day, 43.1% with ordinary beds, 43.9% with the pace of a hospital bed, 44.0% with that of a sick room. Mood is 6 to 7 points lower than on the normal day. Three games are too few to tell the last two apart.
- **Computing time** of a game is about 6% higher (two games, measured one after the other).

## The new screen, first build (baseline: docs/DECISIONS.md, 2026-12-25, addendum 39)

All of this is Claude's reading of the baseline, for testing; the baseline itself is the director's.

Rules touched, only to give the cards what they need:

- **SC-R1 An order can be put aside** (`target.pause`). It keeps its number and asks for nothing until it goes on. Setting a new number does not wake it. Older saves know no paused order.
- **SC-R2 One rack can be set alone** (`rack.accept` with `alone`). Without it the command goes to all racks that touch, as before.

The frame:

- **SC-R3 Goods folded** (windows up to 1000 pixels wide, or by hand): materials as sign and number without names, food only as days. Unfolded: names and every dish.
- **SC-R4 Power, base signal, the store of the generator and "fill up" stand in the card of the generator.** That nobody may refuel still shows in the box with the clock.
- **SC-R5 The log is opened from the menu;** its key stays J. New keys: B build, N research, Z X V the overlays. Esc opens the menu when there is nothing left to step back from.
- **SC-R6 Only the next of the first steps is shown;** a click opens the whole list. It makes way while a page of an otter's card is open.
- **SC-R7 The build panel closes when something is selected,** because the card takes its place.

The cards:

- **SC-R8 The sign over a machine** shows what does not pass by itself: nothing to work on, no room, no power, nobody may, switched off. That nobody stands there just now is left to the small lamp and the card.
- **SC-R9 An order is for the product and the whole base,** as the rules are now, so two machines of a kind show the same line. An amount of nothing is no order: the product goes back to the list of what can be added. Shift takes the large step.

The overlays:

- **SC-R10 One at a time.** Turrets and firing steps bring up power and sight, walls and doors the rooms, furniture and machines the closed tiles. The key switches it off for the tool in hand; the next tool brings its own again.
- **SC-R11 Closed tiles** are those on which the thing in hand cannot come to lie, the way it is turned now. With empty hands it is a material rack.
- **SC-R12 Sight** counts the turrets that see a place, up to three shades. Mortars are left out: they shoot at what others see and would hide the gaps.

News:

- **SC-R13 The result of a raid is a letter;** a click unfolds the list. The other mouse button puts a letter away as the cross does. Letters stay until they are closed (director's baseline, 2026-12-25); with more than five of them one button closes all. That the last save failed is a state and goes by itself.

### The generator's card (director 2026-12-25: lever and "Drive" belong to the generator)

- **SC-R14 In a raid the two large buttons stand first in the card,** at other times below power and fuel. "Drive" puts the card away, because the next click points at a place.
- **SC-R15 Words that ask for something lead to the generator too:** a click on the alarm of a raid, and on the line about departing. The alarm that the lever is still down after a raid leads there and has lost its own button to raise it: one function, one entrance.
- **SC-R16 While the lever is up in a raid** the alarm says that the turrets are off and pulses, and the generator has a red, pulsing outline.
- **SC-R17 The key M departs at once in the dark,** as the button does then. It never calls a departure off.
- **SC-R18 Power at home and in a fight have one form** [director, 2026-12-25: the same in form and shape, told apart by colour alone]. Blue is home, orange is the fight; the one that does not hold now is darker. One scale for both: the frame is the generator's output, a block is one thing as wide as what it draws now, blocks under 3 pixels join those of their kind. My readings:
  - What gets nothing stands last and is red as a whole, also a turret that still draws its little for standing by. A block that lies across the end (machines that are slowed) is red from there on.
  - A row tells the most pressing state: no power, no light, not cooled, slowed, firing, no target, then why it stands still; beside a bad one also how many fire. Pointing at the row tells all of them.
  - The engine has its row at home, with 0 while the machine stands.
- **SC-R19 With many kinds the rows scroll** inside the card; the bars and the two large buttons never do. At 838 x 870, 1680 x 900 and 1680 x 1050 all nine kinds the game has at home and three kinds of turrets fit without it: while a card is open the list of goods takes its short form, and comes back when the card goes.
- **SC-R20 "All to the steps" and "all inside"** stand in the bar at the bottom for the whole raid, also before the lever is down.
- **SC-R20 An order stands in two lines:** what it is, how many there are, pause and cross; below them the way and the number. The three ways of B3-R44 to R50 stand side by side with the one that is on lit, instead of one button that goes through them: what the others do can be read before one is pressed. Crops have the same line without pause and cross. With "so many" the number aboard is left out, for it says nothing there.
- **SC-R21 An order that is laid aside** asks for nothing in any of the three ways, keeps its numbers and its place, and holds up none behind it. What a plan waits for is made all the same, and a piece that is begun is finished and counts.
- **SC-R22 In a raid the power at home is its bar alone** in the generator's card, so that the fight has more of the screen [ops, 2026-12-25]. Beside its name the generator says its tier.

- **SC-R23 With the lever down the base goes dark by day as well** [ops, 2026-12-25: calm and dark, no sign or text in the world]. The room lights always changed, but the sun over the open roofs outshone it. The hull and what is on it now take a fifth of the sun and the sky (`FIGHT_SHADE` in `src/ui/look/tiers.ts`), over the same two seconds as the rooms; the ground outside keeps its thin sun, and fire, searchlights and the generator are as strong as before. It is grey and not blue, and floors, furniture and otters stay readable, so that the inside does not look dead (`docs/ART_DIRECTION.md`, 8.4). Whether it is dark enough is for the director's eye.

## Build 3, stage 2: a growing base (2026-12-25)

Built from the order for build 3, stage 2, and the director's decisions up to addendum 33: the generator's second tier, modules three and four, a rig for each module, fields that run dry, the research room, and what taking walls down gives back.

### Claude's choices (built this way, not approved yet, all [Claude, for testing])

- **B3-G1 Time to build a rig**: 30 s of work, as long as other large machines take, done from inside behind the hull. Nobody has to go out.
- **B3-G2 A rig is built only while the machine is anchored**, for it stands on the ground. Work on it rests while driving; goods and progress stay in it.
- **B3-G3 A rig when none stands** costs 60 steel and 80 stone, no components. It cannot happen before things break (build 4).
- **B3-G4 Taking a rig down** gives half back, like any machine. The last one stays.
- **B3-G5 A rig cannot be moved.** So the choice of its side stays a choice. To be asked after play.
- **B3-G6 The tile that decides about a field** is the one the rig hangs over, because that is where the pump stands.
- **B3-G7 A dry field** is the brown of the ground with a last tenth of its black, so that one recognises where one has been. It pales evenly, without steps.
- **B3-G8 No notice when a field is dry**: the ground is pale and the pump nods slowly.
- **B3-G9 The wreck of a wall or door** gives no stone, for the standing one gives none either; of its steel a quarter, rounded down. A door put into a standing wall gives that wall's steel back and no stone.
- **B3-G10 The upgrade is a plan like any other**: steel is carried first, then components; it stands behind repairs like every new building, and is undone and called off like one.
- **B3-G11 The generator's store** stays at 300 at tier 2. With four modules a sleeper is then woken in the dark to refill it, as the design intends.
- **B3-G12 The generator's window** shows one button and beside it the goods it takes, whose signs tell about them as everywhere (addendum 34); nothing about output, modules or larger raids (addendum 12 is newer than the design here). While the project is not found out the button waits and the project is named under it.
- **B3-G13 Taking walls down by dragging**: with the tool in hand a drag that begins on a wall takes down every wall it crosses, and nothing else (no doors, no furniture, no wrecks). One undo takes the whole stroke back.
- **B3-G14 The research room** is called `research` in the config and stands between the bedroom and the kitchen. Its name on the screen is "Research room" / "연구실".
- **B3-G15 The pump nods more slowly on plain ground** (a stroke in seven seconds, before in four), because over a field it is now six times as fast and would look hectic; there it nods about once a second.
- **B3-G16 At the last tier with all modules** the build button says that the machine cannot grow any further, no longer that the generator has to be upgraded.
- **B3-G17 Where a rig can hang** is marked on the ground before the hull while one is in hand. A click on the ground there or on the wall behind it is the same.
- **B3-G18 A module joined over a rig** pushes it straight out to the far side of the new module, as before. When that place is a corner, a door or taken, it goes to the nearest free place of the new module, on the side it had if two are as near. A second rig pushed out by the same module goes to the nearest module without one. A plan for a rig that loses its place is called off and its goods are put down; an order to take a rig down goes along with it.
- **B3-G19 Ground that modules close in** (four around a hole, like a pinwheel or a C) belongs to nobody: monsters do not aim for it, no rig hangs into it, nobody is sent there or digs there, and the last module waits until nobody stands there. Goods left on it are found again once the machine has moved on.
- **B3-G21 A rig pushed out onto a new module** may be out of the otters' reach until the player opens a wall between the two, so an order to take it down can wait. It pumps all the same.
- **B3-G22 A door may not go into the wall behind a rig**, and a rig comes down only while the machine is anchored and no raid is on, as it is built.
- **B3-G23 The last wall around a module beside the open deck.** A wall that would cut the deck in two is refused. A door in the hull now counts as a way there, so a module that lies between a closed part and the open deck can be walled up when a door leads into it. Without one the last place takes a door, not a wall, and a fallen door that is the only way in cannot be replaced by a wall. Inside a closed part the old rule holds: two halves that are joined only over the open deck count as cut in two. Found by a bot whose fourth module stayed open for good. [Claude, for testing]
- **B3-G24 The way to the next field [director, 2026-12-25, option (b), a trial].** While Drive is in hand a small shale sign with a tip stands at the edge of the screen, toward the nearest field that still holds something; no number, no text, no distance; none while that field is in view. Nearest = from the hull to the edge of the field. The sign stands where the line from the middle of the screen to the field meets the edge; where a panel lies there, at the nearest free place along the edge or on that line; a field that lies wholly under panels counts as not in view. Its size (30 pixels, 50 with the tip) and look. [Claude, for testing]
- **B3-G20 Nobody has chosen the look of tier 2.** Until then the generator looks as it does at tier 1.
- **B3-G25 When tier 2 comes** [measured 2026-12-25 after stages 2 to 4 were merged; it replaces an earlier measurement; Claude proposes to keep 48 hours, nothing is changed]. The aim is days 11 to 13. The bot `grower`, which has the refinery researched first, seeds 1 to 20 to the end of day 15, calendar day of tier 2 in the middle of the games: 48 hours of research, as it is now: day 10 (10 to 12, all 20 games); 72 hours: day 12 (11 to 14, all 20); 96 hours: day 14 (13 to 15, 18 of 20).
  - *Power runs short at the third raid, on day 11 or 12.* At tier 1 the generator feeds three to five turrets at once, by what else runs and what they are. The first turret with a target and no power is seen on day 5 to 7, in the second raid, in 7 of 20 games and one turret only. In the third raid it is 16 of the 19 games still at tier 1 with 72 hours (one turret, at most three). The bot `sensible`, which never upgrades and buys turrets instead, lacks power in the third raid in 19 of 19 games, for 4 of its 10 turrets in the middle, and in the fourth, day 14 or 15, for 5 of 13. With 48 hours 17 of 20 games have tier 2 before the third raid, with 72 hours 1 of 20, with 96 none. No turret lacked power in any raid at tier 2.
  - *Tier 2 before everything else*, seeds 1 to 12, bench ordered on the morning of day 2 and standing that noon, 48 hours: with one researcher day 9 (8 to 9); with two, one by day and one by night, day 8 (8 to 9); and when nothing at all is bought until the goods lie ready and the third otter makes the components meanwhile, day 7 (11 of 12 games, the other one was lost before). With two researchers 72 hours give day 9 and 96 hours day 10.
  - *What it costs*, against the bot that has the refinery first: the refinery stands on day 10 instead of day 5; the mortar is researched on day 11, where `sensible` has it researched on day 5 and standing on day 8; five turrets instead of six on day 6 (three when nothing is bought). The third module does not come sooner for it: day 15 in the middle against day 14, since steel is short by then. Lost by day 15: 0 of 12 with one researcher, 3 of 12 with two, 3 of 12 when nothing is bought, 3 of 20 for the usual order; too few games to tell these apart.
  - *What holds it up.* First the research, 2.8 days with two researchers and 4.1 with one; then the 12 components, about 2 days more, because the same otter makes them after the research; then the work on the generator, over half a day. The components came last in every game except where they are made beforehand; the 60 steel alone held it up in one game only. (Components take 36 steel more.)
- **B3-G26 A great iron lode** [director, 2026-12-25; how often, how big, how much ore and how fast it is dug: ops, for testing]. One in every square of 110 tiles, 16 to 24 joined tiles of 45 ore, dug at 25 an hour, none on shale, and at least 35 tiles from the modules of the start [director, 2026-12-25], further off than otters go to dig, so that the first one is always one to drive to. A click on it marks all that is left, also where a trench cuts it in two; its window counts all of it. Drive in hand shows an iron sign beside the shale sign; neither can be clicked. An old save may find a lode beside its base.
  - *Chosen by Claude, for testing.* The numbers of the shape (`land.lodes`: how long the main arm is, how it bends, how wide, the margin of 16 to the edge of its square, 12 tries for a place without shale); a dug-out lode stays to be seen as a trench; the second sign stands directly beside the first when both point the same way. The look is draft 1 of `docs/art/iron-lode.png`, and the trench that stays is right [director, 2026-12-25]. Ground on which no light falls is black at night, the lode as well; no glow [ops, 2026-12-25].
  - *Distances*, 200 seeds, tiles from edge to edge, least / one in ten / middle / nine in ten / most: start to the nearest lode 35 / 40 / 53 / 69 / 88; start to the nearest shale 1 / 13 / 27 / 50 / 61, with the lode nearer in 16 of 200; lode to the next lode 25 / 48 / 71 / 95 / 123; lode to the nearest shale 0 / 3 / 21 / 42 / 91. A lode holds 720 to 1,080 ore, 900 in the middle. The machine drives 1.5 tiles a second.
  - *Living on one*, the bot `stays` with two modules through the first light era, seeds 1 to 24, measured 2026-12-25 after stages 2 to 4 were merged; it replaces an earlier measurement with 5 unpaired seeds. Each game is played twice on the same spot beside a lode, once with the lode and once without any. Steel smelted by the evening of day 8, in the middle: with one smelter 209 without the lode and 205 with it (more in 8 of 24 pairs: no difference); with two smelters 225 without and 280 with it (more in 24 of 24). Ore dug: 480 without, about 900 with. Of the lode's ore 344 were not smelted yet with two smelters, 484 with one. All of the lode is dug out on day 3 or 4, since everybody digs at once. So beside a lode smelting is what is short, not ore.
  - *Raids there.* Two in every game, as elsewhere. An otter was outside at the alarm in 2 of 48 raids with a lode, with one smelter as with two; without a lode in 10 and 8 of 48. No game was lost.
- **B3-G27 Shale fields have an irregular outline** [director, 2026-12-25; the shape: Claude, for testing]. Five round lobes in a bent row, two to four bays in the long sides, about as many tiles as before and the same shale in each. They stay where they were; one in 13 has moved, by 6 tiles at most, because the new outline would leave its square, and near the start one in about 500 is there now or gone. A tile counts when its middle lies in a lobe and in no bay; the drawn edge follows those tiles. Nearest = from the hull to the nearest lobe; a bay on that side is not taken into account, a few tiles at most. A crumb of one to five tiles may lie beside a bay (in about one field of ten).
- **B3-G28 Less steel since the skills, and the ways to get it back** [measured 2026-12-25 with bots; no rule and no number is changed. The director does not want the smelter twice as fast: the want of iron is part of the fun, and two smelters with more otters are a way out (2026-12-25)]. "Old" is 62507c6, "new" e66e47e. Steel made by the morning of day 8, mean of the games not lost, 20 games a cell, seeds 101 to 120, the same bots on both.
  - *The cause: the skills.* `sensible` 207 old, 159 new, 207 new with every skill speed at 1; `standard` 206, 129, 183; `grower` 260, 115, 184. So the skills are all of the loss for `sensible`, about 70 percent for `standard`, about half for `grower`. At the start nobody works faster than before at anything, and most work goes at 0.6. One skill at a time put back to 1, `standard`: research +21, crafting +14, building +7, mining +1.
  - *`grower` has a second cause*, the 48 hours of research for tier 2, which the old version did not offer: 203 without it, 263 without it and without the skills.
  - *The rest of `standard`, 23 steel:* the rig's slower pace off a field about 6, the line of plans with the new ground and the lodes about 5, neither surely more than chance; the lodes alone and the starting marks nothing. About 12 have no known cause. No price of a turret, wall, bench or smelter differs.
  - *The limit is the otters' time at the smelter, not ore and not the number of smelters.* `standard`, days 1 to 8, old to new: at the smelter 49 to 41 hours, at the research bench 32 to 40, building 23 to 32; about 270 ore lie in the racks unsmelted in both.
  - *Ways to get it back*, on 25f0e32, 12 games a cell (seeds 101 to 112), 15 days. Steel by the morning of day 8 / the evening of day 8 / the evening of day 15; then hours saved at the smelter in 15 days, all otters together; then games lost of 12. Day 15 of `standard` rests on 5 to 7 games.
    - As it is: `standard` 127 / 176 / 573, 7 lost; `sensible` 157 / 204 / 636, 1 lost.
    - A quarter less time for each steel: 148 / 208 / 649, 14 hours, 5 lost; 175 / 245 / 738, 16 hours, 2 lost.
    - Twice as fast: 189 / 249 / 801, 27 hours, 6 lost; 214 / 311 / 878, 40 hours, 0 lost. Nearest to the old version, and one value (`objects.smelter.device.perHour`). Turned down.
    - An otter only loads, in a fifth of the time, and the smelter then runs by itself, also at night: 193 / 253 / 702, 85 hours, 7 lost; 219 / 305 / 944, 91 hours, 1 lost. More than half of the time it saves is idle in the bots' hands. It would be a new rule; it exists only as a measuring copy that is not in the repository.
  - *Raids* do not get easier for the bots, but they stop at a fixed number of turrets, 9 and 11. A person can build on, so this does not show that raids stay hard.
  - *Two smelters beside a lode*, 632ebd3, 12 games each, steel by the evening of day 8: as it is 277, one otter bound to the smelter 289, a quarter less time 346, twice as fast 418.
- **B3-G29 Mining against smelting over 20 days** [measured 2026-12-25 on 15159a9, 134 bot games; nothing is changed; Claude proposes to leave it]. The director asked whether the smelter's pace should follow the mining, with the first 8 days as they are.
  - *Experience in mining rises as written:* 100 points for every hour of digging, on veins, the lode and rocks, times the talent. It is slow because a miner digs about 4 hours a day; the smith works 8. The fixed three otters, evening of day 5 / 10 / 15 / 20: miner without a talent 5.2 / 5.3 / 5.6 / 5.7, with passion 5.4 / 5.6 / 6.1 / 6.4, as a genius 5.9 / 6.2 / 7.1 / 7.5; smith 5.1 / 5.6 / 6.0 / 6.4, 5.2 / 6.2 / 6.9 / 7.6, 5.5 / 7.1 / 8.3 / 9.2.
  - *Ore in an hour of work*, bot `sensible`, no talent, days 1-5 / 6-10 / 11-15 / 16-20: dug, with the ways and the carrying, 10.3 / 10.4 / 11.7 / 11.4; eaten at the smelter, with the carrying, 6.5 / 8.7 / 9.2 / 9.4. At the vein itself about 13, on rich ore about 22. So an hour of mining feeds about 1.2 hours of smelting from day 6 on, and the smith catches up. At the end of each dark era this bot has no ore left.
  - *Two ways to match them*, for the smelter alone, by the crafting level of the otter at it. A: from level 6 on 1.25, 1.5, 1.75, 2 times. B: 1.5 times from level 7 on. Steel by the evening of day 8 / 15 / 20 with passion: 204 / 668 / 1050 as it is, A 204 / 714 / 1130, B 204 / 668 / 1084; as a genius 209 / 711 / 1117, 221 / 835 / 1239, 209 / 819 / 1185. Nobody starts at level 7, so B leaves the first days alone for any otters.
  - *Limits:* the bot stops buying turrets at 11 and has 670 to 900 steel to spare on day 20, and it digs only while it has less than 240 ore.

## Build 3, stage 1: materials and research (2026-12-24)

Built from the order for build 3, stage 1, and the director's decisions up to addendum 27. The numbers of the three
machines are those of `docs/design/power-research-craft-skills.md`, 6 to 8.

### Claude's choices (built this way, not approved yet, all [Claude, for testing])

- **B3-R1 One place at each machine.** The design gives the workbench two slots. It has one, like the smelter; a second bench does the same, and no window for slots is needed.
- **B3-R2 No orders at the workbench.** Only the stock target of the product, as at the smelter and the stove (addendum 10). Turrets and mortars are made here too since addendum 30 (B3-R18 and after). *(Over since 2026-12-25, addendum 37: see B3-R44 and after.)*
- **B3-R3 Starting targets.** 6 components (one mortar), 100 refined fuel. The number goes up to 999, for components by 1 and 5, for steel and refined fuel by 10 and 50; the steps stand with the product in the config.
- **B3-R4 Steel of the plans.** The workbench takes only steel that no plan still lacks, and says "plans need the steel first" when nothing else is left. What lies in its tray goes to the plans too; a piece that is begun waits there, and its work is not lost. The one exception: when a plan waits for components, the steel for just these is the workbench's. *(Changed 2026-12-25, see B2-R100 and B2-R105: a piece that is begun gives nothing back, and whoever is planned first gets its goods first.)*
- **B3-R5 Which fuel first.** Otters carry shale first and refined fuel when there is no whole load of shale left; one trip brings one kind. In the store shale burns first. So the better fuel is what remains for the end.
- **B3-R6 What the refinery takes.** Shale from tanks and floor, never from the generator, and it does not ask whether the dark era needs it: two shale become worth three, so refining never costs hours. What waits in its trays counts in the fuel line and can be fetched from there, also while an otter works at it. Shale is brought to it in loads of 25 or more, like all fuel, and on the day before the dark none is brought to a refinery that would be out of reach on the road.
- **B3-R7 Choosing a project.** A click on a row starts it now; the one before it is next in line. The small button lines a project up, or takes it out again. The design said that the next one never starts by itself; the order for this stage says that it does when the player has lined it up.
- **B3-R8 Hours of the bench.** Research is work of the day like the smelter's: it stops at the end of the shift, and an otter gets up after two hours to choose again.
- **B3-R9 The research room** (a quarter faster) is not built.
- **B3-R10 Which machine first.** Between machines that make different goods an otter takes the one whose stock is furthest below its target, then the nearest. What a plan waits for comes before both. "No limit" counts as the target the product had at first. *(2026-12-25: a machine with an order for so many goes before all that fill up a stock.)* Without this a smelter with ore beside it keeps everybody from the workbench for good.
- **B3-R15 A piece begun counts as made** for the stock target, also in a machine that is switched off, as at the smelter before. For a plan it does not: another bench makes the piece. When the first is switched on again it finishes its own, so there can be one more than the target.
- **B3-R16 Plans before targets.** What a plan waits for is made whatever the target is, 0 included; the machine then rests again. This holds for every product. It looks back as far as the recipes go: with the target of steel at 0 the smelter also makes the steel for a planned turret and for a mortar's components. *(Until addendum 30 it looked one step back only.)*
- **B3-R17 "All who may do this are at other work"** is said of the research bench when at least one otter who may research is on duty and every one of those on duty has something else to do. While one of them eats or strolls, and at night, it says that no otter is at it.
- **B3-R11 Who researches at the start.** *(Replaced by B3-F4: marks follow from the skills.)* The otter whose first mark is crafting also has a normal mark in research; the two others only help out there.
- **B3-R12 Refined fuel on the screen.** It appears in the bar when the refinery is researched, not before. On narrow windows the bar stands closer together, because it has two more kinds of goods.
- **B3-R13 The last day before the dark** (the second start) has its mortar, so the mortar counts as researched there.
- **B3-R14 A freezer rack taken down gives no component back**, because half of one is rounded down (design, 15.6).

### Turrets from the workbench, and the new start (addendum 30; built this way, not approved yet, all [Claude, for testing])

- **B3-R18 The plan is the order.** Marking a place on a wall makes the bench owe one finished turret. The bench chooses its next piece itself: what plans wait for first, then the first of turret, mortar and component that is below its target. The buttons for choosing the product are gone from its window; it shows what it makes now.
- **B3-R19 Numbers.** 60 s at the bench for a basic turret (2 hours of the game at skill 1.0) and 120 s for a mortar, both from the design. A finished turret or mortar has volume 25: one trip of an otter, one floor tile, a quarter of a rack tile. The design had 20 and 46. The bench holds up to 80 steel and 6 components, which is one mortar.
- **B3-R20 What a plan says.** "Needs a workbench" when none stands, "waits for the workbench" when one does; when raw goods are missing it names them, as before.
- **B3-R21 A plan called off.** A turret that is not begun is no longer made. One that is begun is finished and goes to the store, and the next plan takes it first.
- **B3-R22 Wrecks.** Repairing one costs a quarter of its material in steel and components, as before, not a finished turret. A wreck cleared away gives a quarter of its material back. The order says that auto rebuild of a lost turret waits for a new piece; there is no such case yet, because a turret that falls always leaves a wreck, and a wreck is raised with material.
- **B3-R23 Stock of finished turrets.** Targets from 0 to 99, in steps of 1 and 5. That of the mortar appears after its research. Finished ones have no number in the top bar; the cards in the building drawer count them.
- **B3-R24 Places at the start.** The combat rack stands along the wall opposite the door, between two of the steps. The turret stands on the corner of that same wall that is away from the cut. The bots tried four places for it, see below.
- **B3-R25 The second start** ("one day before the dark") is as it was, with its turrets and its mortar.
- **B3-R26 The line of the first steps about turrets** now asks for a workbench and more turrets, because the old words were no longer true. It no longer names firing steps, which are there. The list is as long as before.
- **B3-R27 A mortar that is begun keeps its components.** Plans may take the steel out of the bench's tray, as before, but not what only the bench itself can make. Without this a freezer rack could take a component out of a half-made mortar, and the bench would wait forever for one that nobody could make. *(Since 2026-12-25 the steel stays in it too, see B2-R100.)*

**Seen in the bot runs** (60 games each, seeds 1 to 60, to the end of the first dark era; "held" = of the games that got as far as this raid)

| | (a) closes the walls, no turret added | (b) turrets as fast as the bench allows | (c) does nothing | the usual bot (refinery, then mortar) |
|---|---|---|---|---|
| first raid held (day 2.0, 14 monsters) | 60 of 60 | 60 of 60 | 23 of 60 | 60 of 60 |
| turrets then | 1 | 5.0 | 1 | 4.7 |
| walls lost / otters down in it | 1.3 / 0.1 | 0 / 0 | 0.3 / 2.0 | 0 / 0 |
| nothing lost in it | 23 games | 60 games | 48 games | 59 games |
| second raid held (day 4.5, 22 to 23) | 18 of 60 | 60 of 60 | 1 of 23 | 60 of 60 |
| third raid held (day 6, 27 to 33) | 1 of 18 | 60 of 60 | 0 of 1 | 51 of 60 |
| through the first dark era | 1 | 59 | 0 | 44 |
| first turret made, hours after the start | – | 6.8 | – | 6.9 |

- **The place of the turret decides the first raid of (a).** With 60 games for each place it was held in 52 with the turret on the corner by the rig, below the door side (8, 8), in 59 in the middle of the wall opposite the door (4, 0), and in 60 both in the middle of the wall away from the cut (8, 4) and on the corner that was chosen (8, 0). So neither the steps nor the size of the raid were changed.
- **The pressure is there.** Whoever adds no turret holds the first raid, with a wall or two lost in most games, and falls at the second in 42 of 60 games.
- **Whoever hurries has it easy.** Four turrets more before the first raid, and nothing is lost in it in any game. (b) buys no module, no refinery and no mortar, and one of its 60 bases is lost.

**What would change it** (24 games each, to the end of the first raid; nothing of this is in the game):
- A slower bench hardly matters: with 90 s or 120 s for a turret (b) has 4.7 or 4.0 turrets at the first raid instead of 4.9, and still loses nothing.
- A bigger first raid is felt only by (a). With 17 monsters instead of 14 it holds 22 of 24 games and loses 2.2 walls; with 19 it holds 19 of 24. (b) loses next to nothing in both.

**Proposal:** leave bench and raid as they are. The first raid shows what one turret can do, the second asks for more. **To ask after play:** is a first raid without a scratch right for somebody who has built four turrets by then?

### Raids every four days, the shelled monster and the flame turret (addenda 32 and 33; built this way, not approved yet, all [Claude, for testing])

- **B3-R28 Fire.** The flame warms by 1800 degrees a second at size 1 (900 until 2026-12-25), everything loses 45% of its heat in a second at size 1 (90% before) [for testing], and nothing gets hotter than 1000. It burns for 3 seconds and rests for 3, again and again [director 2026-12-25, for testing]; before, it burned without a break. In one flame a shelled monster is soft after a second, at 1000 degrees at the end of the go, and still at about 500 at the end of the rest.
- **B3-R28a The rest [ops 2026-12-25, for testing].** The 3 seconds count only while it really burns, with power and a target. Whoever has not burned for 3 seconds, for whatever reason, is fresh again. While it rests with a target in reach it keeps its aim and its power, so that no other turret goes on and off with it. Turrets are not made to take turns. It burns in bursts of a quarter of a second and never begins one that would be too long, so a go is just under 3 seconds. The jet and its roar end with the last burst.
- **B3-R28b Heat follows size, not the shell [director 2026-12-25].** A monster has three values: health, shell, and size, how large its body is (`size`, before `heatCapacity`). It warms and cools so many times more slowly than one of size 1. Something small with a hard shell is hot soon, something huge with a thin one slowly; none of the three is derived from another. An ordinary monster has size 1, a shelled one 2 (4 before) [for testing]. Nothing else asks for the size.
- **B3-R29 Burning.** From 600 degrees on 1 health a second for each monster, whatever the shell [director 2026-12-25, for testing] (20 at first, then 3). A shell softens from 400 to 800 degrees, so burning begins when it is half soft, not when it is wholly soft. A death by burning counts for the flame turret. The director wants a flame turret that softens and spreads while the others kill.
  - *Measured* in the arena (docs/BENCH.md), base of day 10, share of raids held in %, before (burning without a break, 3 a second; seeds 1 to 100) / now. At the real size of day 10 (34 bare, 2 shelled) every row holds all, before and now, except 12 flames: 100 / 0.

    | For about 400 steel | 22 bare, 8 shelled (60 seeds) | half as many again: 51 bare, 3 shelled (80 seeds) | 33 bare, 12 shelled (80 seeds) |
    |---|---|---|---|
    | 10 basic | 33 / 33 | 40 / 40 | 0 / 0 |
    | 8 basic, 1 mortar | 77 / 80 | 74 / 74 | 5 / 5 |
    | 8 basic, 2 flames | 100 / 93 | 88 / 70 | 58 / 5 |
    | 8 basic, 3 flames | 98 / 98 | 89 / 78 | 57 / 24 |
    | 7 basic, 4 flames | 100 / 100 | 94 / 74 | 81 / 36 |
    | 5 basic, 6 flames | 100 / 97 | 99 / 64 | 93 / 40 |
    | 12 flames | 100 / 0 | 96 / 0 | 96 / 0 |

    Rows without a flame in the two large raids are the same runs before and now. The director's mark for the large raids is at most 20 for flames alone and at least 80 for basic turrets with a few flames. The first is met, the second not: the best mixture with up to 4 flames reaches 78 and 36. Heat 1200 to 1800, size 1.5 or 2, burning 0.8 or 1 and a cone of 30 or 35 degrees change little (24 to 80 seeds); these are the best of them. What helps with many shells is a flame that turns first to a shell that is still hard: with a cone of 30 degrees and heat 1500 7 basic and 4 flames then held 84 and 68, and flames alone still none (80 seeds). It is not built.
- **B3-R30 The cone** is 35 degrees to each side of the nearest monster (30 until 2026-12-25) [for testing]. Everything in it that the turret sees gets the same heat, near or far, one behind the other or not. Monsters do not shield each other.
- **B3-R31 Penetration.** Otters as the basic turret (25). A cold shell of 45 lets 23% of their shots through, a soft one 92%.
  - *The mortar [director 2026-12-25]:* 40 for whoever stands on the tile where the shell lands, 20 for the eight tiles around it, which only get splinters. Of the first 47% gets through a cold shell and 98% through a soft one, of the splinters 17% and 86%. Bare monsters lose the same on all nine tiles.
  - *Its aim [director 2026-12-25]:* first the place that hits the most monsters, as before. Among equal ones the place with a shelled monster on it, then the old order: nearest to the middle of the machine, then the number of the tile. A shell that fire has softened counts like a hard one *[Claude's reading]*.
  - The order of power (B2-R102) reckons with the split as well. The table in B3-R29 is from before it.
- **B3-R32 The shelled monster** has 80 health, 1.6 times that of an ordinary one, not twice: with 100 and the room of 2.5 the fast builder below held the second raid in only 45 of 60 games. Speed and strikes are the same.
- **B3-R33 The mix.** From the second raid on one in eight, each taking the room of three. A raid that would have 30 ordinary monsters has 21 and 3 with a shell. The formula for the size is untouched.
- **B3-R34 Making it [director 2026-12-25].** 30 steel, 1 component and 20 refined fuel, once the refinery is researched (40, 2 and 20 at first, and 30 steel alone and no research for one page in between, which was too cheap). It is a turret of the second tier, and has no research of its own; the second stage of the generator has nothing to do with it *(Claude's reading)*. 90 s at the bench [for testing]. Its plan makes the refinery refine what is missing. A piece begun in a save from when it took steel alone waits for the rest, or is given up when a plan further ahead needs the bench; what a bench holds of kinds that it does not take any more it puts out beside itself. Range 7 instead of 4; for the cone see B3-R30.
- **B3-R35 The generator leaves refined fuel alone that a planned flame turret waits for** *(gone for one page, back 2026-12-25; now by the line of B2-R105)*, unless the machine would soon stand still or the player orders filling. Without this a half-empty generator took it all and the plan waited forever. For a flame turret made for stock it is not kept back.
- **B3-R36 The third start.** One module, day 3 at 10:00, the alarm after half a minute, the first strike half a minute later. 34 ordinary and 6 shelled monsters *(41 and 7 since 2026-12-26: with the otters' new gun the lever alone held 198 of 200; now 137)*. The flame turrets stand on two corners across from each other, so that every side has one. The lever alone holds it in 5 of 12 games; with basic turrets in place of the two it never does.
- **B3-R37 The look is a stand-in:** plates on the back, a glow from orange to yellow that follows the temperature, a plain cone of fire.

**Measured** (60 games each, seeds 1 to 60, to the end of the second raid)

| | first raid (day 2.0) | second raid (day 6.5) | walls / turrets lost, otters down in the second | nothing lost in it |
|---|---|---|---|---|
| **Four days between raids, no shelled ones yet** | | | | |
| (a) adds no turret | 60 of 60; 14 monsters (12 to 15) | 0 of 60; 30 (24 to 35) | 5.4 / 0 / 3.0 | 0 |
| (b) turrets as fast as the bench allows, 8.7 by then | 60 of 60; 14 | 59 of 60; 30 (27 to 35) | 0.7 / 0.4 / 0.1 | 26 |
| **With the shelled ones, the numbers above** | | | | |
| (b), basic turrets only | as before | 58 of 60; 24 (21 to 28) | 2.1 / 0.8 / 0.5 | 6 |
| (b), one of them a flame turret on the side the raid comes from | as before | 60 of 60; 24 | 0.2 / 0.1 / 0.0 | 51 |

- **(a) is not in trouble at the second raid, it is lost.** Two more days without raids make the second one bigger (30 instead of 22 to 23), and one turret is no match for it. That is what the order asks for, only harder.
- **(b) alone had it almost too easy;** the shelled ones bring the damage back.
- **The pair works.** The fight with fire is a different one. The measuring swaps one standing turret at the alarm, so the player's choice of place is not in it: a flame turret on the wrong side does nothing.

**To ask after play:** should a player who adds no turret fall at the second raid in every game? If not, the smallest change is the growth of the raid with time (the signal), not the interval.

**The rhythm of 24 light and 4 dark days** is built (2026-12-25), see "Build 4: the long rhythm". What was listed here as resting on the old one is done; two reasons in the design still speak of raids "every two days" (`raids-screen.md` 1.10.5) and "every 1 to 3 days" (`body-rooms-care.md`), and their rules stay.

### Corner turrets, no stock targets, mushroom racks (addendum 34; built this way, not approved yet, all [Claude, for testing])

- **B3-R38 Who looks out through a corner:** whoever stands on top of a wall, so turrets, the cone of the flame turret and the sight a mortar shares. Otters on firing steps look from the outer walls they touch, so they see the inside as well; it changes nothing for them. Two walls that touch only at their corner still leave no gap for anyone on the floor.
- **B3-R39 Targets of the starts.** The new game and the big raid have none. The start on the last day comes with a kitchen at work and keeps its target of 6 simple meals; components are 0 there too, since it has no workbench.
- **B3-R40 A stove without a target rests** ("nothing to make now"), also when it has no mushrooms: lacking something is only said of a machine that is to make something.
- **B3-R41 The step "food" in the list of first things** is done when there are a stove, a mushroom rack and a target for some dish. Its line now also asks for the target.
- **B3-R42 Signs of materials.** All goods in the top bar open their description, food included; a price in a card does the same and leaves the card alone. For steel, components, refined fuel and meals the block of the target stands under it, as it did for steel before.
- **B3-R43 Mushroom racks** are planned, supplied, built and taken down like other racks. Two stone come back of five. A rack that is to be taken down is no longer sown or harvested, and its crop is lost with it. Goods that lay on the tile are carried away first (B3-R57).

### Fronts of machines (addendum 34; built this way, not approved yet, all [Claude, for testing])

- **B3-R51 Two machines never share the place before them.** The one whose otter comes second would stand idle without the player seeing why.
- **B3-R52 Which tile it is.** Workbench, research bench and stove are worked at from a long side: seen from the otter that stands there, it is the tile before the right half. Smelter and refinery are worked at from a narrow end, where their models have the tray. Workbench, research bench, smelter and refinery begin with it below them, the stove with it to its right; R turns them clockwise.
- **B3-R53 A blocked front** can only come from outside the plans, since none may cover it: nobody gets there, or somebody who is down lies on it. Then the machine says "no way to get there". An otter that only passes its time there makes room.
- **B3-R54 What is shown.** Two feet in a dashed frame. With something in hand that takes floor, the places of all machines standing and planned show in blue; of the combat rack's eight, those in a wall are left out and those under furniture are faint.
- **B3-R55 Turning a machine on its place** is an order to move it, as it was with a bed.
- **B3-R56 Fronts and plans that wait or take the place of others** (design 8.22 and 8.23). A machine is refused where something stands on its place in front, as on its own tiles *(since 2026-12-26 building takes nothing down)*. What the player has ordered away counts as gone, and the machine waits for it. The other way round, something may be planned before a machine that is to leave, and waits until it has. When the order to leave is called off, what waited for it goes as well.

### Goods that lie in the way of building (director, 2026-12-26; the rule is the director's, the edges [Claude, for testing])

The rule is in `docs/design/work-goods-building.md`, 8.24. What the director has not said:

- **B3-R57 When they are carried away.** Once the plan has all that it takes, not before: while it waits for goods they stay where they are, unless a rack has room for them anyway. Whoever hauls clears the way for a plan too, after everything else there is to haul.
- **B3-R58 Floor behind the hull first.** What finds no rack goes to the nearest free floor inside, and onto the open part of the deck only when there is none. In small lots it is split up only when no tile takes a full one.
- **B3-R59 A rack on its own goods.** They stay when there is no room elsewhere for a lot of 25, or for all of a kind. What the rack does not take, or what is more than it holds, has to go first, or it waits. Once work on it has begun, nothing more is carried away. The combat rack is no store here: goods on its place are carried away.
- **B3-R60 A rack or a tank that is moved** follows the same rule, with the room that its own load leaves.
- **B3-R61 The harvest lies beside its rack.** Until now it fell onto the mushroom rack itself, and goods could be laid there like on bare floor. Both have ended, so a base with many mushroom racks needs floor or a rack beside them; a ripe crop waits for it, as before.
- **B3-R62 A machine without any bare floor.** What has to be put down then falls on the ground beside it, and stays behind when it drives. Before, it was laid on a piece of furniture.
- **B3-R63 Taking something down** is no building: what lies in a rack that goes still drops around it at once, by rule 5.8.

**Measured after addendum 34** (60 games each, seeds 1 to 60, to the end of the second raid; raid sizes untouched)

| Player | First raid held (day 2.0, 14 monsters) | Second raid held (day 6.5 on average, 24 bodies) | Lost in the second: walls / turrets / otters down | Second raid without a wall or turret lost |
|---|---|---|---|---|
| (a) adds no turret | 60 of 60 | 0 of 60 | 4.8 / 0 / 3.0 | 0 |
| (b) turrets as fast as the bench allows, 8.6 by then | 60 of 60 | 58 of 60 | 2.1 / 0.8 / 0.4 | 6 |
| (c) builds on evenly, 5.0 turrets, never sets a target | 60 of 60 | 48 of 60 | 3.0 / 0.8 / 1.4 | 1 |

- **Against the runs before** (b held 58, with 2.1 / 0.8 / 0.5) this is no difference. The bots were given a new layout because of the fronts and keep six components in stock, so the two runs differ in more than the corner turrets.
- **Without any target nobody starves and nothing gets stuck.** In (c) no otter was at hunger 0. In three longer games without raids and dark eras (measured before the work tiles of smelter and refinery went to their narrow end), to day 17, the preserved meals were gone on day 7.5 to 8.3, then the otters ate raw mushrooms. An otter reached hunger 0 for the first time on day 10 to 17, and nobody went down.
- **The 29 preserved meals alone,** with no mushrooms at all, last until day 9.7. All three otters are down two days later.

### Three ways to order (addenda 37 and 39; the ways are the director's, the edges [Claude, for testing])

The rule is in `docs/design/otters-day.md`, 12.10. What the director has not said:

- **B3-R44 Which order first at a bench.** After what plans wait for, the orders with an end, as they were given: the first is finished before the second is begun. One that is only changed keeps its place; one that had come to 0 and is given again goes to the back. Then those without end, always the one there is least of, or the first of them would keep the others waiting for good. Before, the order of the list decided: turret, mortar, flame turret, component.
- **B3-R45 A later order takes nothing that an earlier one lacks.** With a turret ordered first and 39 steel aboard, no components are made of that steel, as with plans. Only what the earlier one is made of itself is made: with a mortar first and components second, the components.
- **B3-R46 Dishes keep their order:** luxury, fine, simple, whatever was ordered first (`docs/design/otters-day.md`, 12.11). While food is short, simple meals are cooked in place of the better ones and count for their orders.
- **B3-R48 Crops** have no "so many": a tile does not know how many harvests it has given. Their window has "auto" (by the number of otters, as before), "until there are so many" and "without end", in the same words.
- **B3-R49 A way without a number of its own** takes over the number of the way before it, so that a click on the button never makes an order vanish; an order for nothing stays one.
- **B3-R50 What an otter brings together at a bench stays there.** A bench that makes components and then a mortar had its own components carried out by the otter that had just brought them, over and over, so the mortar was never begun. It happened before the three ways too, as soon as a mortar was wanted for stock.

### In the design, not in stage 1

- **The switch for automatic refilling** (`power-research-craft-skills.md`, 4-5). Without it the generator is filled before the refinery gets anything: in the independent review a nearly empty generator took 223 of 240 shale first. Nothing is lost by it, but whoever wants to refine first cannot hold the shale back.
- The two slots of the workbench, and orders for single pieces.
- Polymer; the recipes are a list in the config, so it is one line when something uses it.
- The five projects without a result yet are in the data and not offered.

### Seen in the bot runs (60 games each, seeds 1 to 60, to the end of the first dark era)

*These runs are from before addendum 30, with turrets built straight from steel and nothing standing at the start.* The version before is 8e6a5c4. All four bots, the one of the version before too, buy on when it is too late for a module before the dark; in the first runs they bought nothing at all from then on.

| | before | never researches | refinery first | mortar first |
|---|---|---|---|---|
| lives through the first raid | not counted | 59 | 59 | 59 |
| there at the dark-era warning (day 8 to 9) | 41 | 41 | 34 | 29 |
| through the first dark era | 40 | 38 | 33 | 28 |
| turrets at the first warning | 6.9 | 7.1 | 4.3 | 4.4 |
| steel aboard at the first warning | 37 | 33 | 36 | 38 |
| next module before the dark | 80 %, day 5 | 72 %, day 5 | none | none |
| hours of fuel at the first departure | 62 | 58 | 101 | 99 |
| refinery / mortar researched on day | – | – | 4.7 / 6.5 | 6.5 / 4.7 |
| components made by day 5 / 10 | – | 7 / 7 | 7 / 14 | 7 / 14 |
| nothing to do, light / dark | 15 % / 51 % | 16 % / 71 % | 13 % / 69 % | 13 % / 66 % |

- **How turrets are counted:** those that stand and are no wrecks at the moment of the first warning, the ones of the start included, as a mean over the games that get that far. The first version of this table said 11.2 against 8.7: there the warning before the second dark era had taken the place of the first in every game that got so far, with a base ten days older.
- **Survival is to be read as chance.** 40, 38, 33 and 28 of 60 look like a row, but the independent review did not find it again in 24 other seeds (14, 14 and 14). The runs here use the same 60 seeds as the first ones, so they are no second proof. Nothing shows that research helps a base to survive before the first dark era, and nothing shows that it harms.
- **Where the steel goes is clear.** Research bench, refinery and mortar take the place of two to three turrets and of the next module. The pause of the bot was a part of that: without it the bots spend the 80 or so steel that lay about in the dark. The module is still not bought before the dark, because by the time the steel is there fewer than three days are left, and that limit is the bot's own; a player may well buy it on day 7. In the first runs it then came on day 13.
- **The refinery gives about 40 hours of fuel more** at the first departure, twice what the way takes. Of the bases of all four bots four were swallowed for want of fuel, all of them without a refinery; all others that were lost fell in raids.
- **The dark era still has little work inside.** Research is over by then, the ore is melted down in half a day, and both targets are reached. Before this stage an otter spent up to a third of its working time in the dark running with two pieces of shale to a generator that was as good as full; that has stopped, so the share with nothing to do is higher than before without any work being lost. Longer projects (generator tier 2 takes 48 hours) would fill this time.

**To ask:**
- **Should research be worth it before the first dark era?** As it is, fuel is not what bases die of. Either the mortar gets cheaper or stronger for its price, or research is meant to pay only later.
- **What is the crew to do in the dark?** Longer projects from stage 2 on; or more ore aboard; or a product that is always wanted.

## Build 3, stage 3: defence (2026-12-25)

Built from the order for build 3, stage 3: wall steps 2 and 3 with doors, and a slower growth of raids; the shockwave launcher
that came with it is out again (B3-D8). The numbers are in `src/config/walls.ts` and `raids.signal` in `src/config/battle.ts`.

### Chosen by the director on trial (2026-12-25, all [for testing])
- **B3-D1 How fast raids grow.** Aimed at, with neither luck nor the hidden adjustment (in brackets those with a shell), for a base that stays as it is: 14 on day 2, 21 (2) on day 6, 27 (3) on day 11, 33 (4) on day 15, 37 (5) on day 19, 42 (5) on day 24, 45 (6) on day 28. With tier 2 from day 12, a third module from day 14 and a fourth from day 19: 14, 21, 27, 36 (5), 48 (6), 59 (7), 68 (8). The numbers in the config were kept: they come to within one monster of every one of these, and `growth.test.ts` holds them there. *(Since 2026-12-26, when an otter's gun became worth a basic turret, the director wants a few more. How many [lab, for testing]: the first two raids as before, which the otters, the one turret of the start and good walls hold, and from the third on as many as make whole games of the bots about as hard as before. An otter counts 5 instead of 2 in the signal and a new base starts at 40 instead of 48. Stays as it is: 14, 21 (3), 33 (4), 41 (5), 47 (6), 53 (7), 58 (7); growing: 14, 21, 33, 45 (6), 58 (7), 71 (9), 80 (10). Later the same day, with a shot of the otters' gun every 0.625 s instead of 0.5: an otter counts 3.5 and a new base starts at 42 [lab, for testing], as hard as before that. Stays as it is: 13, 19 (3), 29 (4), 35 (5), 42 (5), 47 (6), 52 (6); growing: 13, 19, 29, 42 (5), 52 (7), 66 (8), 74 (9).)*
- **B3-D2 Who may hold the second raid.** Any real preparation counts: who adds nothing falls; who strengthens the walls or adds two or three turrets holds it in most games, with losses. If either of the two alone holds too few, the next try is shelled monsters from the third raid on.
- **B3-D3 The side a raid comes from.** Each of the four sides once within four raids, in an order drawn anew for every round of four; the angle within a side is chance. Nothing on the screen says so. *Claude's reading:* raids called in developer mode count; a side without ground for monsters is passed over and stays the next in line.

### Claude's choices (built this way, not approved yet, all [Claude, for testing])
- **B3-D4 Times.** Raising to step 2 takes 6 s, to step 3 30 s, for one otter (the order began with 5 and 20). These are the least with which tearing a damaged wall down and building it anew is never quicker than repairing it, also by way of a lower step. For the same reason a damaged wall that only becomes a door of its own step keeps its damage; only a higher step comes out whole. A new wall of a higher step takes the wall's 10 s and its own on top. A concrete wreck is 30 s of work between raids and 150 s in a raid; by its health it would be 296 s, and nobody would begin with it.
- **B3-D5 Raising.** The better wall or door is drawn over the one that stands. Only what lies between the two is paid, nothing comes back, and the old one stands, with its damage, until the work is done; a turret stays on it. The new one is whole. A stroke that begins on a wall of the same or a better step says so once.
- **B3-D6 A wreck of a lower step.** It is repaired first and raised afterwards; a better wall cannot be drawn over it. Clearing a wreck gives a quarter of its steel and no stone (B3-G9; the order had said 8 stone for concrete).
- **B3-D7 Walls and the size of raids.** Walls and their steps never count for the signal.
- **B3-D8 to B3-D13 The shockwave launcher:** gone, the director took it out of the game on 2026-12-26 (`docs/design/raids-screen.md`, 3.4).
- **B3-D14 The moment of raising.** Squared stone closes in 0.6 s, concrete is poured in 1.2 s. Doors have no such moment, and of many walls at once only the first ones show it.
- **B3-D15 The button that raises a wall** (asked for by the director) stands in the window of a wall or door, with the goods beside it as in the window of the generator, and is called "Upgrade". The window of a turret hides its wall and has no such button; there the next step is drawn over it. A wall that is to be raised keeps its own window, with the plan and the way back below.
- **B3-D17 Where a raid strikes** (chosen by the director [2026-12-25, for testing]; switched off on the evening of that day [ops], because whole games got harder, see *Whole games* below; on again, on trial, in the form that draws only on a side longer than one module [director 2026-12-26]: `gate: gathering` in `src/config/battle.ts`). The idea is the director's and their adviser's: the main thrust goes for what makes the signal, and for the gate. A monster that comes within 10 tiles of the hull draws one place on that side, once, from the stream `gate`. Every place has 1 ticket; across from the generator up to 6 more, falling off to none 5 tiles away; a door 5 more, by what it is and never by its health; a wall of a lower step than most on its side 3 more. No place has more than 15% of the tickets. If there is no room it takes the nearest place with room, as before. All numbers [Claude, for testing]; the level, about six of ten in the best 7 tiles, is the director's. A door of the hull holds 95% of what its wall holds: it keeps the same health, and monsters outside do 1/0.95 of the damage to it. A door inside the base is as strong as its wall [ops]. The idea before this one, weak spots, was not taken; what was measured of it is B3-D16 in commit 258f660.
  *Claude's readings:* it draws from the whole side; from 5 or 8 tiles to each side of its arrival the best 7 tiles got no more than 45 to 50%. It draws only on the side the raid comes from: who gets to another side takes the nearest place, or a raid on the short side opened a second front at the generator on the long ones. A first form without chance (a place counts as further away the further it lies from that point) is in the commit before.
  *As it is in the game* (the trunk with wounds, f6cc2af; two modules, a door in the middle of the short side, turrets spread evenly, 200 battles a row), without / with the rule. Held: days 10 and 15 100/100, day 20 94/98; at one and a half times 98/100, 57/63 and 38/28. The best 7 of 18 tiles 48/67, 48/65 and 46/54%. Held with no otter down, both flame turrets right beside the door / on the corners far from the generator, with the rule: day 10 98/82, day 15 54/26, day 20 4/2; without it 94/82, 40/20, 2/0. A raid of 200 takes 0.27 ms a tick instead of 0.26, its longest tick 4.6 ms instead of 3.0. Everything below was measured before that, with 95% for the door between the modules as well, which cost up to 10 points at one and a half times.
  *Whole games* (bot `sensible`, whose base has one closed module, 60 seeds, 25 days; `tools/selfplay.ts`), without / with the rule as it was: alive after day 13 48/31, at the end 32/15. Bunker fights held 48 of 57 / 31 of 52, ordinary raids 94/91%. Single raids did not show it (the same bases and the same raids: 96/96% held).
  - *Larger raids are most of it.* With the rule fewer walls fall, and a raid that costs no wall makes the next one larger. With growth switched off (`raids.adjust` 1 and 1) 52/47 are alive after day 14.
  - *The rest is the short side.* A side of one module has 9 tiles, and a crowd fills it anyway. To draw there gathers nobody; it only spreads the crowd evenly. The third start (one module, 40 monsters, lever alone, 200 seeds) is held in 57/32%, and in 31% when every place has the same ticket and doors are whole: neither the generator nor the door does it, but that they draw. The mortar kills two fewer, less of the crowd goes round the corner (damage to other sides 16 to 25% / 9 to 15%), and when the first hole opens, at the same second, about one more is alive. That start is a steep edge: 34/37/40/42/44 monsters are held in 86/72/57/44/26% without the rule, so it is worth three to four monsters.
  - *A limit on the size of a bunker's guard* does not mend it. Size counts a shelled monster as three. Alive at the end without / with the rule: no limit 32/15, 43 (35 monsters) 37/15, 39 (31 monsters) 35/13. Bunker fights held: 84/60, 96/67, 98/85%. Without the rule it does take away the cliff there: up to size 43 44 of 44 were held, from 44 on 4 of 13. Not in the game; the director decides.
  - *Only on a side longer than one module* (`leastPlaces` 10 [Claude, for testing], now part of `gathering`): `sensible` has 49 alive after day 14 instead of 48, and 29 at the end instead of 32 (7 seeds only without, 4 only with it: chance); the third start is held in 58% instead of 57. The bot `wraps`, with walls around both modules, where the pull does work, 180 seeds: 103/99 alive after day 14 and 27/19 at the end, without / with this form (15 seeds only without, 7 only with: a small loss is likely, not proven); its raids are held in 79/77% and are a little larger, 26.6/27.6 on average.
  - *In whole games it shows less than in single battles* (bot `wraps`, 60 seeds, on the trunk b951ee1; share of the blows on the 7 tiles facing the generator, a side of 18 tiles, mean of the raids, with / without the rule): up to 17 monsters 56/22%, 18 to 22 55/15% (only 10 and 11 raids), 23 to 29 50/27%, 30 to 39 47/37%, 40 and more 45/18%. In 6 of 101 raids it was 80% or more. No clear difference in how many games survive. The shares of the next point come from single battles and are higher than what a game shows.
  - *What a player sees of it* on a side of two modules, without / with, days 10 and 15: the 7 tiles across from the generator get 39 to 43 / 61 to 67% of the strikes; a gate there with the tile on each side of it 17 to 19 / 27 to 31%; a gate 9 tiles away from the generator 17 to 19 / 10 to 12%.
  *On the screen*, looked at in the light picture (`docs/art/raid-at-the-gate.png`: day 8, 45 monsters from the south, a flame turret on each side of the gate). The card of a door in the hull and the note under the mouse show what it really has, 475 of 475 [ops, 2026-12-25]; a door between modules shows the 500 of its wall. A tick in a raid of 200 costs what it did without the rule: 0.27 ms against 0.26, 99% of them below 0.83 ms against 0.78.
  *Measured* on 4 sides, 200 battles a row, the same dice in every row; up to about 7 points can be chance at one and a half times the size, 2 at the size of the day. Doors have 95% of the health of their wall.
  - **Width**, two modules, 34 monsters, a long side (18 tiles): the best 7 tiles get 47 to 48% of the strikes today and 60 to 66% with the rule; with 2.5 tickets across from the generator about 50%, with 14 about 70%. The most on one tile is 10%. The middle lies 1 tile from the point across from the generator.
  - **A short side** (9 tiles) cannot show it: 80 to 85% in 7 tiles and 35 to 40% in the middle three, with the rule and without.
  - **The floor.** Crowds stand three rows deep, so more monsters are a wider front. Best 7 of 18 tiles today / with the rule / with a pull as strong as can be: 20 monsters 55/76/86, 40 monsters 47/54/69, 60 monsters 45/44/48. Six of ten can be kept up to about 35 monsters.
  - **Held** today / with the rule: 100/100 on days 8, 12 and 16, 98/100 on day 20, with a door on the raid's side, with two and with none (at the least 98). At one and a half times the size, door across from the generator: day 8 98/100, day 12 94/98, day 16 62/64, day 20 61/40. With full doors day 20 has 48: the door between the modules is weakened too. The level of the pull makes no difference there (38, 40, 44%). Doors of 90% are within chance of those of 95%.
  - **The door breaks before a wall** in 9 to 26% of the raids with one door on each side across from the generator, in 2 to 3% with the door far from it.
  - **A door far from the generator** (9 tiles) makes two fronts; it is not the safer one. No difference at the size of the day; at one and a half times day 16 52% are held against 64% with the door across from the generator.
  - **Knowing it**, 34 monsters from a long side: two turrets with 7 tiles of reach beside the point have 59% of the monsters in reach today and 87% with the rule, two on the corners of that side 99 and 94%. With the side not known: the best two places 97 and 88%, two corners 64 and 67%, two at random 54 and 55%.
  - **Bait** does not win: four doors on each side 58% against 64% with one (day 16, one and a half times). Nor do turrets of all kinds crowded on both sides of a door on every side (what does pay is below): 49% against 64% spread evenly; without the rule 71 against 62%. At the size of the day all hold 98 to 100%.
  - **Raising all but 5 of 18 tiles:** the low ones get 21% today and 23 to 26% with the rule (10 to 14% without their extra tickets, 30 to 33% with 8). They do not fall at once: 0.8 walls are lost a raid.
  - **The flame turret of its last form** (softens, burns 3 s and rests 3 s) changes none of this: day 16 100/100, day 20 94/97, one and a half times 62/63 and 59/36.
  - **On the trunk of noon (25f0e32)**, with its flame turret and mortar, two modules, a door on each side across from the generator. Held today / with the rule: day 10 100/100, day 15 100/100, day 20 94/98; at one and a half times 98/95, 60/50 and 36/19. The best 7 of 18 tiles 45 to 49% and 62 to 68% on days 10 and 15, 44 to 46% and 53 to 55% on day 20.
  - **A gate does not stand out by itself:** far from the generator, 33 monsters, the door and the two tiles on each side of it get 25% of the strikes with the rule and 33% today, when crowds form at the ends of a side.
  - **When a gatehouse pays** (on 25f0e32, two modules, a door in the middle of the short side at the generator). Three bases with the same turrets, except that both flame turrets stand right beside the door, or on the two corners far from the generator, with basic turrets spread and the mortar in the middle, or all kinds are spread evenly. At the size of the day nearly every raid is held, so what tells is the share *held with no otter down*, door / far corners / evenly. With the rule: day 8 72/57/54%, day 10 98/82/67, day 15 56/26/25, day 20 7/2/7. Without it: 48/48/54, 94/84/44, 44/23/12, 3/0/1. Walls broken with the rule 1.2/1.4/1.5, 0.8/1.0/1.6, 2.6/2.9/3.0, 5.4/5.8/5.0. Basic turrets crowded at the door as well are a mistake: day 8 only 72% held.
  - **Why it stops paying in large raids: power.** A generator of tier 1 lets about four basic turrets fire. On day 20 they have a target for 319 seconds and power for 126 of them; at one and a half times 401 and 85. More turrets at the right place only wait for it. There the gatehouse is worse than evenly spread turrets (day 20, one and a half times: held 10 against 26%).
  - **Levers**, one at a time, with the rule, held with no otter down, door / far corners / evenly. *Power 700 instead of 500:* day 15 92/86/60, day 20 90/78/54; at one and a half times 98/100/96 and 82/89/84% are held. *The generator of tier 2 as it is (900)*, with the raids of 46 monsters that the game then aims at on day 20: 82/68/42; at one and a half times 88/91/86% held, and without the rule 91/86/84. *Fire burns 3 a second instead of 1:* day 15 70/42/38, day 20 22/11/26. *A stronger pull (14 and 12 tickets instead of 6 and 5):* day 15 60/26/19, day 20 6/0/8. Of no use: a rest of 1 second instead of 3 (63/34/35 and 12/2/12), twice as many shelled monsters (7/2/1 and 0/0/0).

## Build 2: the otters' day (2026-12-22)

Built from `docs/design/` (parts marked Build 2) and the director's decisions up to addendum 10. No number of the design documents was changed.
Every rule for build 2, whether it is in the game, different or left out, stands in `docs/RULES_BUILD2.md`.

### Claude's choices (built this way, not approved yet)

Stock targets:
- **B2-R1 Starting targets.** Steel 150, fine meal 6, simple meal 3. The number goes up to 999 for steel and 99 for meals.
- **B2-R2 What is not a target.** The limit for raw mushrooms (8 per otter) and the collector's limit for stone are limits of their own, without the 80% line. The design has the first; the second is from build 1. *(2026-12-24: the collector is gone, and its limit with it.)*
- **B2-R3 A tray for each kind.** Every kind of goods a machine makes has its tray to itself. Before, a few leftover pieces of ore in a drill set to shale counted as part of a full tray, and otters carried every single piece of shale away.

Base:
- **B2-R4 Start places** of the stove, the freezer rack and the six mushroom tiles; the second start has food as well.
- **B2-R5 No beds for sale.** New beds come in build 4 (`docs/design/body-rooms-care.md`, 8.7), so the three beds of the start can only be moved; they cannot be taken down either, because none could be bought back. Moving beds or the stove behind walls and a door is how a bedroom or a kitchen is made. *(Changed 2026-12-23: the new start has none of these, so beds, the combat rack and the collector can be bought, see B2-R54.)*
- **B2-R6 Edge tiles.** Furniture and mushroom tiles do not go on the edge of a module, where walls and firing steps belong.
- **B2-R7 Health of machines.** The stove has its 150 health (`docs/design/otters-day.md`, 12.6). No document gives one to the drill, the smelter and the collector, so they have none. Nothing in this build strikes machines. Settled *(director, 2026-12-23)*: monsters aboard break furniture and machines from build 4 on; until then all of them go for the otters.
- **B2-R8 A second module** is noticed by monsters 2 tiles further out while it lies open. The rows ahead of the wider machine become free of rocks when the anchor folds, never while it stands.

Otters:
- **B2-R18 A plan on rubble** clears the rubble as part of its own work: it takes that much longer, and the share of the rubble comes back when it is done, not before (`docs/design/work-goods-building.md`, 8.7).
- **B2-R19 Goods behind walls.** Nobody takes goods through a wall or a door, so a locked room keeps them. Work on walls themselves reaches past a corner.
- **B2-R9 A meal cut short** stays on the otter's tile. So does what a cook had in its paws.
- **B2-R10 The warning wakes** ordinary sleepers, not those on rest cure.
- **B2-R11 Walls in a raid.** An otter leaves its other work at once for a broken outer wall. Dents are mended in a raid without an order.
- **B2-R12 A starving cook** with nothing but fallback food finishes its dish first, and eats that.
- **B2-R13 Short errands.** What an otter does on its way reaches 2 tiles from the end of its trip.
- **B2-R14 Fuel in the dark.** *(The rig's tray since 2026-12-23, see B2-R47.)* Single pieces are taken from a running drill's tray only once the dark is here.

Screen:
- **B2-R15 Windows.** Table of work, stock targets, options and saves stop the clock while they are open; a panel beside the base does not. The bar for building has four drawers. Food stands in the top bar with the days it lasts, and leaves it during a fight on a narrow screen. Notices are small closable chips under the otters; they go with their cause, after 24 hours at the latest.
- **B2-R16 Saves.** Three slots that dawns fill in turn, one written at the two-hour warning, one on the way to the title, and one of the player's own, which only the player's button touches. "Continue" opens the newest. A run that is lost offers its last save and the one from before the dark.
- **B2-R20 Undo** takes back the last thing placed, one stroke of the mouse as one: button in the bar and Ctrl+Z. It goes back one step, not further. What is finished stays. *(Since 2026-12-25 also the last thing called off, however that was done: wiped, with a single click or with the button in its panel.)* **[Claude, for testing]** Placing something new forgets what was called off before it, and the other way round. A repair called off comes back with everything that is broken on its tile.
- **B2-R76 Wiping** (director, 2026-12-25) begins once the mouse has moved as far as for any drag; until then it is a click. **[Claude, for testing]** With the tool for taking down it begins only on a plan or on a thing that can be taken down, not on bare floor. A turret on a wall hides that wall from it. Plans that something else depends on stay, and the reason is told once a stroke. While it lasts, the outlines of the plans it can take are reddish.
- **B2-R21 Drawing with the mouse.** Everything that takes one tile is drawn with the button held down. With such a tool in hand the view moves with the middle or the right button, or with the space bar held down.
- **B2-R22 Room lights** sink to 40% of their light as home power runs short; the director chose 35–40%.
- **B2-R23 Home power** below 100% stands as a chip on the left, red while a freezer rack with food in it is without power. A machine that would get no power counts in it even while nobody is there. What each part draws, and what is left for machines while driving, opens under "Power" at the top.
- **B2-R24 Faces.** An otter's eyes show how it is: warning, tired, happy or calm. "Happy" begins above a mood of 50, "tired" below rest 15 (where its mood calls it sleepy) or from half exhaustion on.
- **B2-R25 Products on the floor [Claude, for testing].** "Beside the machine" are the tiles that touch it with a whole side; diagonal ones do not count. Only bare floor takes products: no racks, no place an otter needs to reach a machine, a bed or a gear rack, no tile that a plan will close. A lot of 25 lies on one tile. The tray fills only when no tile has room for a whole lot. When the otter leaves or the machine stops, what is left is put down as well.
- **B2-R26 Alarms [Claude, for testing].** A nearly empty generator: below 5 hours, until there are 6. After a raid the lasting word about broken outer walls takes the place of the notice that they fell. "Locked in" is told when locked doors alone keep an otter from every bed, from all food, or from all the work it may do; it takes the place of the word about the gear rack. For work the machines, plans, crop tiles and, for carriers, racks count. Fuel that will not last until the light is told by the red line at the top, not by an alarm: below 48 hours within a day of the dark, until there are 50.
- **B2-R27 Log [Claude, for testing].** Opened with J or its button; it stops the clock like every window. Spoiled food of the same hour is one line. It is written by the screen, so it is no part of the world or of a record.
- **B2-R27a The stove has no meal to make** [director, 2026-12-26: a yellow word while nobody has told a stove to cook although there is raw food for a plain meal and no cooked one aboard; not in a raid and not with the lever down]. *Claude's reading:* preserved meals are not cooked and do not keep it away, so it is seen before they are eaten up; a meal just being made counts as one; a stove that is switched off is the player's choice, like an order laid aside, and asks for nothing.
- **B2-R28 Keys and mouse [Claude, for testing].** C brings the view back to the machine. The space bar pauses when it is let go, unless the view was dragged with it.
- **B2-R30 An open outer door [Claude, for testing].** Each time it opens in a raid, every monster outside rolls once whether it goes for it, with the chances of a fallen wall. When it shuts, those that are not through turn back to the walls. It is not told as a breach, and otters that take shelter pay no heed to it.
- **B2-R31 Orders in combat gear [Claude, for testing].** Where an otter was sent it stays, also when an alarm comes. At the end of the raid, or when the lever goes up, whoever has arrived is free again; one still on its way goes on.
- **B2-R32 A crowd closes up [director; the times and the damage Claude, for testing].** A monster that pushes takes a free place of its own crowd nearer the wall when it is the nearest that can walk straight there. A free place at any breakable wall within one step comes first: one right behind it goes before one beside it, leaves its crowd, and strikes from there after the walk and the wind-up. Each looks every 0.5 s in its own time, so they shove forward one by one; nobody goes back. On its way it does not count for the push. Always true, and checked in every headless run: no place at a wall stays free for longer than 2 s with a monster beside it that pushes outside the hull, whether it means to go in or not (independent review: the check used to overlook those that do). The exception, left as it is: monsters that queue to go in through a hole do not push, and walk past free places at the walls beside it; in ordinary raids such a place stays free for 3.3 s at most.
  - *What it does to a raid:* the first wall falls no sooner (45 monsters: 26.9 s after contact instead of 26.5 s without turrets, 27.4 s instead of 26.2 s with 12), but more walls are struck at once: 16% and 21% more damage in 40 s, by thinner crowds (2.5 and 2.4 a strike instead of 3.4 and 3.3).
  - *One number takes that back:* a strike does 9 to a wall instead of 10. As repair is a share of it (0.75, decided), repair is slower by the same tenth. Bot with one module to the end of day 25, 40 games on seeds 1-40 and 40 on 41-80:

    | | alive, 1-40 | alive, 41-80 | of 80 | walls lost a raid | turrets lost a raid |
    |---|---|---|---|---|---|
    | before | 35 | 35 | 70 | 2.0 | 1.0 |
    | rule, damage 10 | 26 | not measured | | 1.8 | 0.8 |
    | rule, damage 9.5 | 34 | 31 | 65 | 1.6 | 0.7 |
    | **rule, damage 9** | 34 | 36 | 70 | 1.5 | 0.7 |
    | rule, damage 8.5 | 38 | 36 | 74 | 1.4 | 0.7 |

    Survival and walls lost cannot both come back with this one number: at equal survival a raid costs about a quarter fewer walls, because the damage is spread over more of them. Differences of a few games are chance.
- **B2-R33 The power bar beside a turret in hand [director; its look Claude, for testing].** *(Standby is gone since 2026-12-26. Changed 2026-12-25, see "Power while placing and in a raid".)* Hatched: what all turrets draw standing by, planned ones and the one in hand included. Blocks: one for each basic turret that could fire at once. A block that the turret costs is broken in two, with one low click. The top of the screen says nothing about turret power in a fight: neither the standby draw nor how many turrets are on. The bar is there only over a place that can take the turret. While the button that placed one is held it speaks of that one; then it is gone until the mouse is on the next such place.
- **B2-R34 The number of shale at the top [Claude, for testing]** counts racks, floor, paws and trays: what can still go into the generator. What is in the generator stands beside it, and the line about the dark names both in hours.
- **B2-R35 Things that lie over each other [director; the order as in RimWorld].** An otter in a bed is clicked anywhere on the bed. Another click on the same place picks the next one below: otters, then the furniture, turret, wall, plan or crop, then the floor with its room, then the top again. *[Claude, for testing]:* so furniture in a room no longer closes with a second click; Esc, the right button and the cross close as before. Where only one thing is, a second click still closes it. ~~A bed with an otter in it is dragged only once the bed itself is picked.~~ *(Nothing is dragged any more, see B1-R30.)* An otter that is called to fight is still sent by a click wherever nobody is.
- **B2-R36 The drill digs stone [trial, director 2026-12-23].** *(Over since 2026-12-23, see B2-R46.)* Ore, shale or stone, whichever the player chose, and nothing else until they choose again; stone comes twice as fast. *[Claude, for testing]:* stone has no stock target, like ore and shale, and the collector goes on stopping at its own limit of stone aboard, whoever dug it.
- **B2-R37 The drill is one tile and costs 40 steel [trial, director 2026-12-23]** *(Over since 2026-12-23, see B2-R46.)* (before: two tiles, 120). Power, its otter and "only while anchored" are as before. With fewer tiles beside it less can be put down there; the tray is as big as before.
- **B2-R38 A module comes with its walls [trial, director 2026-12-23].** One plan: 60 steel and the price of a wall for each of its tiles that nothing joins (15 stone since 2026-12-24; 25 tiles flush with the machine = 375; pushed along the side up to 7 more). Goods come load by load and stay in the plan. When it is done, deck and walls stand in the same tick; the walls at the joint stay. A raid stops the work as before, and nothing of the module stands until the raid is over. *[Claude, for testing]:* the work is the 60 s of the deck and half of the walls' own 16 s each (260 s), by one otter at a time; the button shows the price of the place under the pointer; the words after joining no longer ask for walls.
- **B2-R39 Quick to dig, slow to make [trial, director 2026-12-23].** *(The drill: over since 2026-12-23, see B2-R46.)* The drill digs 15 ore or shale an hour (before: 10) and so 30 stone; the smelter makes 5 steel an hour (before: 10), driving as well as anchored. Meant so that ore dug in the light is smelted in the dark. The watch of the tests that nobody takes up the same thing again and again now lets pass whoever finished a piece in between: with an empty generator in the dark the last shale is carried from the drill piece by piece, every two seconds.
- **B2-R40 What the bots made of the trial, and where it was stopped.** 24 games each on the same seeds (1-24), to the end of day 25. "Before" is the build before the trial with the bot of that time, which joins its module only after the first dark era; so the bots differ as well as the rules.

  | | before | trial, `sensible` | trial, `hoard` |
  |---|---|---|---|
  | through the first dark era | 24 | 24 | 21 |
  | alive after day 25 | 14 | 9 | 11 |
  | module joined on day | 11 | 5 | 5 |
  | otters with nothing to do, light / dark | 34 % / 84 % | 10 % / 66 % | 4 % / 44 % |
  | less than 10 stone, light | 0.7 % | 5.0 % | 0 % |
  | ore when the dark comes; steel made in it | 4; 2 | 110; 55 | 228; 114 |

  Racks were never blocked by ore. The bots' list of things to buy ends about day 9 and steel then piles up unused (700 on day 25), so the games alive at the end say little about the rules. Tuning was stopped there on 2026-12-23: mining is being thought over as a whole.
- **B2-R41 Repair by itself [director]; the rest [Claude, for testing].** Outer walls, then turrets, then the rest, all before new building. Turning "auto rebuild" off calls off the wrecks nobody has begun with; dents are always repaired, they cost nothing. What the player calls off by hand (right click, or the button in its window) stays off until it is ordered or the switch is turned on again, or it would be back in the same moment. A wreck nobody has begun with makes room for another plan or for clearing it away. In a raid with the lever up wrecks are raised as well, which the decided rule 7.3 allows; with the lever down nothing is even ordered. The button has no explanation, only its name.
- **B2-R42 The evening [director]; the size and what counts [Claude, for testing].** The memory "a quiet evening" is +3 for 24 hours, less than a good sleep or a fine meal (+5 each); with an evening every day it never runs out. The two hours need not hang together. Eating counts as evening; asleep, in combat gear, in a raid, and between the warning and the dark with the machine standing nothing counts. Work begun before 19 is still finished, at most two hours of it (rule 2.8), so one that began late may miss that evening. Otters have nothing of their own to do in it yet: they stand about.
- **B2-R43 Orders by hand [director]; the edges [Claude, for testing].** What "one job" is: a plan until it is done, goods included; one dish; two hours at a machine (the ordinary stint), after hours too. It stands above the outer walls in a raid with the lever up, and below urgent fuel, care, dangerous hunger and rest 0. ✕ does not forbid it: the player's word counts more than the table. The otter that was at it makes room, and a second one sent there replaces the first. When the job cannot go on the order is off without a message. A right click on a plan with an otter selected no longer calls the plan off; the button in its window, the demolish tool and a right click without an otter still do. If the order cannot be given there, the usual short refusal appears and nothing is closed. Walls that are whole, racks, beds, the generator, the collector and crops are no targets. Nothing on the screen marks an otter that has such an order but what it is doing.
- **B2-R44 Firing steps in one go [director]; the hand [Claude, for testing].** Dragging already took every single-tile thing, steps too, but only while the mouse ran exactly along the row of floor behind the wall. Now it may run along the wall itself as well, and the steps go behind it. Corners get none, because no floor touches them with a whole side. Undo takes the whole row back. Steps that touch look like one long step; price, building time and fighting are as before, so an otter still holds one tile of it.
- **B2-R45 What the bots made of rules B2-R41 and B2-R42.** One measurement, `sensible`, seeds 1-24 to the end of day 25, against the trial of B2-R40 with the same bot, which now leaves repairs to the otters. Alive at the end 13 of 24 (before 9), which lies within chance. All 24 live through the first dark era and join the module on day 5, as before. Mood 65 on average, never above "lively": the evening alone lifts nobody to the top step. In working hours 10 % have nothing to do in the light and 67 % in the dark, as before. Bots give no orders by hand and lay no rows of steps, so B2-R43 and B2-R44 are tested but not measured.
- **B2-R46 Mining goes outside [director 2026-12-23]; what fills the gaps [Claude, for testing].** This replaces B2-R36, B2-R37 and the drill's part of B2-R39. The numbers chosen by ops are marked in `src/config/battle.ts`.
  - *Ground.* Rocks and veins stand in small groups; groups and fields come from the seed and the coordinates alone. Over 40 seeds a stop has about 420 stone and 280 ore within 25 tiles (middle value), and never less than 120 and 80. So that no stop is empty, a small group of each kind stands beside the lane every 24 tiles, 13 to 16 tiles off, far enough that a second module does not cover it.
  - *Fields.* One in every 100 tiles of travel, 12 to 18 tiles wide, across the lane or up to 9 tiles beside it.
  - *Marks.* Refused while driving; taken off when the machine rolls away. A mark on the ground is a small flag. Dragging marks only when it starts on a rock or a vein and no tool is in hand; anywhere else it still moves the view. An otter that is selected stays selected.
  - *Digging.* One otter to a tile. The two hours after which an otter chooses again do not count for digging, because a load decides when it comes in. Nobody goes out for something that no rack and no job would take *(since the review: but for a first load, see B2-R69)*.
  - *Coming in.* Whoever is outside passes locked doors, so nobody is shut out by a lock or a wrecked door. Nobody is fed outside. A load falls at the feet of an otter that goes down, or that is ordered to help another. When no bed is free, one that went down outside is laid on the floor inside. Sleepers are woken to fetch it, and the care mark ✕ does not count for this, since the machine cannot leave without it.
  - *Departure.* While the machine waits, the button keeps its place and says that it waits for everybody; pressing it calls it off.
- **B2-R47 The rig [director]; the edges [Claude, for testing].** What it pumps lies on up to three floor tiles behind its wall, the nearest with nothing else on them; between other goods it would come out in crumbs, and otters ran for three pieces at a time. *(Changed 2026-12-24: it keeps its store and passes it into tanks, see B2-R83.)* It can be switched off like other devices, and cannot be moved or taken down. A click on it opens its panel, with the pace in the hover text of its name. The collector stands at another place at the start, to leave the floor at the rig's foot free. Goods that lie on the ground where a new module is joined come aboard.
- **B2-R48 One list for racks that touch [director]; the settings [Claude, for testing].** The list counts material and freezer racks together. What a rack accepts is still set for each kind of rack in the block, because a freezer rack takes only what spoils. The block that is open has a frame.
- **B2-R49 The first steps.** The step about the drill is gone. In its place stands "Have ore dug outside: drag across a vein." The gesture has no button, so nothing else on the screen would tell a new player about it. *(The director answered on 2026-12-23: the line stays as it is.)*
- **B2-R50 What the bots made of mining outside, and where it was stopped.** `sensible`, seeds 1-24, to the end of day 25. The bot had to learn to mark, to look for fields and to drive on, so bot and rules both differ from B2-R45.

  | | B2-R45 | outside, first round | second round |
  |---|---|---|---|
  | through the first dark era | 24 | 22 | 19 |
  | alive after day 25 | 13 | 5 | 0 |
  | ore / shale / stone a day | 88 / 77 / 12 | 84 / 84 / 16 | 77 / 74 / 20 |
  | nothing to do, light / dark | 10 % / 67 % | 17 % / 76 % | 25 % / 74 % |
  | fuel when the dark came, hours | not measured | 59 | 48 |
  | fuel left when the light came, hours | 37 | 34 | 15 |
  | on the way, of the time out to dig | - | 32 % | 33 % |
  | stops in a light era | not measured | 3 | 3 |
  | alarms with otters outside | - | 46 of 166 | 46 of 135 |
  | still outside at the first strike, or struck there | - | 0 | 0 |

  The second round tried a bot that caps its steel, keeps more ore and turns the rig off once it has shale enough. Ten games ran dry in the second dark era, so that bot was dropped; the repository holds the bot of the first round. After two rounds measuring stopped, as ops asked. Both rounds were played before the fixes of B2-R51 and before the rig stopped laying crumbs between other goods.

  *What is known:* the crew always gets in before the first strike. In the light the rig stands still about half the time because nobody has carried its shale away (52 %). Fewer games live to day 25 than before (5 against 13, probably more than chance). *What is not known:* why. The raids are as large as before, and in a look at the same 24 games to day 20, alarms with otters outside brought fewer of them down than alarms with everybody inside (0.2 against 0.4 a raid; not compared day by day, and early raids are smaller). The fall may lie in the rules or in how the bot plays them.
- **B2-R51 After the review of batch 7.** Calling a repair off now holds for that one part (the wall, its turret, or the dents) until it is whole again. The demolish tool clears a wreck although its repair is on order; the window of a wreck offers both. "Auto rebuild" is a switch with a small lamp, so that it no longer looks like a tool in hand. *A broken thing cannot be used [director 2026-12-23, addendum 16]:* walls, doors and turrets are all that can break so far. Beds, machines, racks and firing steps cannot: the director has put that off to build 4 (B2-R7). The rule and its tests come with it; nothing was built ahead. *A rack opens for a moment [director, addendum 16]:* the event `goods.moved` now names the rack or floor tile, so that the picture can show it.

### The new start (batch 9, 2026-12-23)

The director decided: two modules at the start, one side of the first torn open, 300 shale in the generator, two modules burn what one did, the first raid on the evening of day 2, the choice between closing the cut and wrapping both, and the order of the first steps. What follows was filled in for testing.

- **B2-R52 Where things are.** The cargo deck lies behind the core, on the side away from the way the machine drives, so the lane it needs while driving is as wide as before. The rig keeps its place on the front, the door is in the middle of the side below. The two wrecks are the two ends of the cut: both ways of closing the machine need exactly these.
- **B2-R53 The wrecks are raised at once.** Auto rebuild puts them on order in the first moment, as it does with every wreck. It felt better than leaving them: they are wanted in any case, two otters are at work from the first second, and the player sees where the cut is. They can be called off like any repair.
- **B2-R54 For sale from the start.** Bed 20 stone *(director, 2026-12-25; before: 10 steel)*, combat rack 25 steel with the gear for its four places, collector 20 steel *(gone since 2026-12-24)*. The last combat rack still cannot be taken down; beds and the collector can.
- **B2-R55 The meals.** 29 preserved meals: enough for three otters until mushrooms sown by the end of day 2 are ripe, and a day longer.
- **B2-R56 What "the start" counts as.** Fuel and the signal count the modules beyond those the run began with. The second way to start has two modules as well, so the rule is the same there. One module more may be bought, as in the trial until now.
- **B2-R57 The pace.** A wall or a door takes 10 s of work instead of 16, and repairs between raids are five times as fast as in a raid instead of four; tearing down and building anew is still never quicker than repairing. Three otters who do nothing else close the cut in about an hour and a half and wrap both modules in about four. The walls of a bought module take as long as before.
- **B2-R58 The open deck.** A tile of the hull where nothing was ever built is a hole: monsters come in there, otters see it as one, and "closed" means there is none. Modules that lie open side by side close together, in the moment the last tile of their common rim stands.
- **B2-R59 The way round.** With the cut walled up and no door in it, the deck can be reached only over the ground. Otters take that way by themselves, through a door of the core. One that is on the open deck when the alarm sounds, or when the machine wants to leave, may come in that way at any time while the machine stands, through a locked door too. The machine waits for whoever would be cut off, wakes a sleeper there, and has one that is down fetched. While it drives, goods on a deck that is cut off stay where they are and cannot be used; nothing is lost.
- **B2-R60 From the inside.** Outer walls are built from the side of the generator where that is possible, so that nobody shuts himself out. A plan that would cut off otters is judged by the part where the generator stands.
- **B2-R61 The first raid.** It has 12 to 15 monsters, as before. With the cut closed, two turrets with steps and three otters in gear won all the fights that were tried. With both modules wrapped, three turrets won five of six: there is twice as much wall to hold. Two turrets won only two of six there. Whoever has built nothing loses the run in this raid. **To ask:** is losing the run right for that, or should it only hurt?
- **B2-R62 The first steps.** The two lines about shale and about leaving appear when the first raid is over. A base counts as closed when there is a room with walls and doors all around. The complaint about the way to a combat rack is silent while there is none.
- **B2-R63 The second way to start.** Both modules wrapped, eight turrets, a mortar, four steps, beds in the cargo deck, a stove, a freezer rack, a smelter, four racks, the collector and six mushroom tiles. It is a guess at what a base looks like on day 8.
- **B2-R64 The view.** The machine now stands in the middle between the panels at the sides instead of the middle of the screen, and a long machine is seen from further away. Otherwise an open window at the right would cover its front wall in a small window.
- **B2-R65 Food on the way.** What otters carry now counts as food aboard. Three of them bringing the meals inside made the bar say "1 day" and could have raised the alarm for want of food.
- **B2-R66 Racks fill with stone.** The 400 stone go into the racks as soon as there are any, and fill four of them; shale and ore then find no room. The rack's own switches help, and more racks are cheap. **To ask:** leave that to the player, or should racks at first not take stone?
- **B2-R67 Nobody is shut in or out.** *(Review of batch 8 and the bot games: a crew repaired the only hole between two modules from the wrong side and starved.)* A wall is not finished, whether planned, repaired or raised by auto rebuild, while that would take from anybody's part of the machine the last way to stores, crops, the generator, a bed, a machine or a rack; one that lies outside counts too. It then stays a hole, nobody waits in front of it, and it is closed as soon as there is another way, a door for instance. Nothing on the screen says so yet. The way over the ground counts while the machine stands. On the road only what is inside counts: a hole toward an open deck is closed, since monsters are worse than goods that wait until the next stop.
- **B2-R68 A module over the only door.** If a joined module would leave no way out of the machine, its outer wall comes with a door in the middle of the side across from the joint, at the same price. If even that gave no way out, the join would wait until nobody is outside.
- **B2-R69 Who goes out to dig.** An otter goes out for stone or ore when a plan aboard waits for it, when the racks have room for a full load beyond those of the otters that dig for it already, or when there is less than one load of it aboard. Before, room for a single piece sent all three, and up to 390 pieces ended on the floor. *The third case is for the new start:* the 400 stone fill the first racks (B2-R66), so the step "Have ore dug outside" would have been marked and nobody would have gone. Now one otter brings one load, onto the floor if need be, and the next goes when that is used. Rock marked on day 1 still waits while there is stone enough and no room for more; nothing on the screen says so. *(Changed 2026-12-25, see B2-R101: what is marked is dug with full racks too.)*
- **B2-R70 Smaller edges after the review.** An order to help one that lies outside, with no bed free, brings it behind the hull, as the crew does by itself. Calling off the repair of a fallen wall calls off its turret too, and the steel for it is free again. Escape in the middle of a marking drag drops it.
- **B2-R71 The rig pumps 2 shale an hour [ops, for testing],** 6 on a field (before: 5 and 15; 8 on a field since 2026-12-26 [ops, for testing]). When it has had no room for an hour of the working day it now has the same yellow line at the edge of the screen as the smelter; its lamp and its panel said so before. All figures of B2-R50 are from the old pace. "Alive after day 25" varies by about 20 points over 24 games, so differences smaller than that say nothing.
- **B2-R73 Plans before racks [ops, for testing].** Goods that keep, shale aside, stay on the floor while there is something to build for an otter, whatever its marks say about building and hauling. The third otter has a lower mark at building than at hauling, and spent part of day 1 carrying stone from the open deck into racks while beds and turrets waited. What spoils, shale, and what lies in the tray of a machine are carried as before. With the highest mark at hauling the otter hauls all the same: that is the player's word.
- **B2-R74 The list of first steps gets shorter [ops, for testing].** A line that is done stands struck through for 4 seconds and leaves; the rest move up and are numbered anew. One that is no longer true comes back. If the column at the left would still run out of the window, the last lines wait until there is room.
- **B2-R75 One line for a machine without room [ops].** The yellow line that covers the rig (B2-R71) says it; there is no line of its own about full racks. A click on it selects the rig.
- **B2-R76 A door in the cut [ops, for testing].** The start has a third wreck, a door, in the middle of the cut. It is as open as the hole around it. Walls drawn across the cut leave it a door; one wall that is ordered on that very tile takes its place [Claude, for testing]. With "raise wrecks by themselves" on, a fallen door is raised only when something stands, lies or is planned beside it in the hull, so it does not stand alone in the open. This holds for every fallen door [Claude, for testing]. When both modules are wrapped it stays rubble inside; that costs nothing.
- **B2-R77 On the road only what can be reached counts [ops, for testing].** All readings of fuel in hours count what a way over the deck leads to from the generator; what lies behind a locked door does not count (since 2026-12-24, after the review; until then it did). This is the reading for driving, so it is the same while the machine stands. The pieces at the edge of the screen are still all that is aboard. Food for the way to the light is counted like that as well, and crops too; the days of food at the edge only while the machine drives. "Out of reach on the road" appears from the day before the dark on, and while it drives, for shale and food from a volume of 25 on [Claude, for testing]; a click selects the largest heap.
- **B2-R78 Bringing it over [ops, for testing].** From the day before the dark until two hours before it, otters that may haul bring shale and food from the cut-off part: to the generator, to racks, or to free floor of a closed part. It comes before all work but what has the highest mark, and after sleep and meals [Claude, for testing]; nothing of it is carried the other way meanwhile. 285 shale take three otters about two hours. The other goods stay.
- **B2-R79 Cut off from the generator.** An otter in a closed half without a door to the generator is treated like one on the open deck: it may walk round over the ground whenever the machine stands and no raid is on, through locked doors too, and the machine waits for it. In a raid it stays where it is, unless the player sends it. One that is down there is fetched before the machine leaves, out of its bed as well, by whoever has to get up for it: into a bed that comes along, else beside the generator. No bed that would be left behind is given to a patient or a sleeper then.
- **B2-R80 A machine before the only door.** Furniture that would part the base, doors of the hull included, is refused with "This would close off part of the base". If it becomes so later the plan stays, nobody stands at it, and its window says the same instead of an hour. A wall that has to stay open says it too: before, its window named an hour that never came.
- **B2-R81 Orders over the ground.** One in gear can be sent to every place that a way over the deck leads to, and from anywhere to the part with the generator. An order into a cut-off part over the ground is refused as out of reach, since nobody fights outside. When the machine is about to leave, orders into a cut-off part end.
- **B2-R82 Two more bots.** `shutOut` closes the cut with plain walls and keeps its racks on the open deck; `halves` walls both modules in, and between them. Self-play counts it as a fault when a machine is swallowed although enough fuel was shown when the dark began. Six games each to day 11: `shutOut` lives in 5 and `halves` in 3, and the other four are lost in raids; the day before the dark about 330 shale lay out of reach, two hours before it none. With the rules as they were, the same bots lost all 12: 4 in raids, 8 swallowed on day 10.
- **B2-R83 The fuel tank [director 2026-12-24]; the edges [Claude, for testing].** Tanks fill in the order in which they were built. The rig passes on what it has even while it is switched off. A tank blocks walking like a machine and takes 10 s to build. Objects cannot be wrecked yet, so only taking down and moving had to be settled: like a rack. Otters fetch single pieces only on the road, in the dark or when told to; else they wait for a load. The limits for what a machine makes went with the collector.
- **B2-R84 Mending after a raid [director 2026-12-24]; the edges [Claude, for testing].** Whoever still wears combat gear takes it off where it stands, because nobody works in it; walking to the rack first would cost the time the rule is there to save. A load in hand, a begun dish and a digger's load are finished first. Dents on inner walls are ordinary work.
- **B2-R85 Pastimes [director 2026-12-24]; the edges [Claude, for testing].** Which kinds sit: cleaning the rifle, dozing, tossing pebbles, playing. In a raid with the lever up otters without work only look over the walls. Nobody strolls out onto the open part of the deck or outside. When a mate is called away the other one goes somewhere else too.
- **B2-R86 Posts on the road [director 2026-12-24]; the edges [Claude, for testing].** They are filled in working hours, and by the watcher at night; the evening stays free time. Work goes to an idle otter that is not at the generator first; if nobody has taken it after two looks, the one at the generator goes.
- **B2-R87 The watch of a dark night [director 2026-12-24]; how [Claude, for testing].** The rule is in `docs/design/otters-day.md`, 5.15. Measured with three otters on the first night of the dark era, by the hour at which one may go to bed early (share of the night with somebody up; otter-hours of the next day's work slept through, of 36): never 37% and 0; 19:00 71% and 0.5; 18:30 79% and 0.4; **18:00 88% and 0.9**; 17:30 97% and 1.4; 17:00 94% and 2.0. 18:00 was chosen. The least rest of a watcher was 75, so the safe line of 50 was never reached; the least rest of anybody was 25, at bedtime. In whole games it was much less: see B2-R94.
- **B2-R96 Stone is dug twice as fast [director 2026-12-25: shorter; the amount ops, for testing].** 60 an hour from a rock, before 30. Ore stays at 15. Measured on six maps with the crew of the start, the nearest 6-7 rocks marked, a full load of 75 stone from three rocks: 73 s of digging and 19-31 s of walking before, 35 s and 19-31 s now. An otter already went on from rock to rock until its load was full or no marked rock was free. From the start to the walls of both modules and three beds: 6.3-6.8 hours before, 5.6-6.0 now.
- **B2-R97 Saves of the page before [ops 2026-12-25].** A page whose config differs from the one before in numbers alone opens its saves; the run goes on with the new numbers. A record played with other numbers is refused as one of another version, and so is the record of a run that went on from such a save.
- **B2-R98 A plan on a plan [director 2026-12-25]; the edges [Claude, for testing].** The rule is in `docs/design/work-goods-building.md`, 8.1. It holds for everything that is placed or moved: when something was to be moved to the place, that is called off and it stays where it is. A module takes the place of the planned one it touches; anywhere else there is still only one at a time. A plan stays, and the reason is told, when the new one in its place would close a way, such as a wall for the only door planned between two rooms. A line of walls drawn over a planned door makes a wall of it (over a fallen door it still does not).
- **B2-R106 Building where something stands** *(Settled 2026-12-26 [director]: it is refused, and what stands is taken down first; only walls and doors give way to each other. See `docs/design/work-goods-building.md`, 8.23.)*
- **B2-R99 Three colours of a price [ops 2026-12-25, after a card in red with 400 stone aboard was taken for a fault].** Red, and the card dim: there is less aboard than that, whatever is planned. Yellow, and the card as bright as ever: there is enough aboard, but plans that were made before take it first. Else plain. Each number of a price has its own colour, locked cards and the module too, and the help of the card says which it is. The window of a plan that waits tells the same two apart.
- **B2-R100 One plan after the other is finished [ops 2026-12-25, for testing; found by the director in a game that stood still for ten hours].** A mortar was half made when a refinery was planned. The otter at the bench went to eat, and the steel in the tray went to the refinery; now the bench lacked steel, and the refinery lacked components that only this bench can make. The rules now:
  - *One line.* All plans stand in one line, whether a bench has to make the thing first or not: what an otter was told to do first, then by the order in which they were placed. From the front on it is reckoned which of them can be finished with everything aboard, goods in the places of other plans and in trays included, and with what the benches can make of it. Those are sure of their goods. All others get what is left over, and wait. *(Changed the same day by the director: whoever is first gets its goods first, whether it can be finished or not, see B2-R105.)*
  - *What is begun stays whole.* Nobody takes anything out of a piece that a bench has begun, whoever is at the bench. It counts as made for the plan it is for.
  - *Handing on.* When a plan further ahead lacks something that lies nowhere free, otters take it from the place of a plan further back, or from a tray. So a game that stood still when it was saved goes on.
  - *Giving up a piece [Claude, for testing].* A begun piece that lacks something again (only in saves from before), and that cannot get it now, is given up when a plan further ahead needs the bench. What is in it stays; the work on it is lost.
  - *Watched in all tests and bot games (`IdleWatch`):* with an otter without work whose working hours these are, nothing stands still for more than an hour while there is enough aboard for any one plan.
- **B2-R101 What is marked is dug, full racks or not [ops 2026-12-25, for testing; found by the director: three otters without work, and marked ore].** When no rack has room, a load goes on the bare floor, 25 volume a tile: the nearest tile that is free of it, first those that nothing is used from. Beside beds, machines, tanks and the combat rack and before doors goods are laid only when there is no other floor. Only when the whole deck has no room for one more full load does nobody go out. Then, or when no way leads to anything marked, a yellow line says so after an hour of the working day, in the form of the line for a machine without room.
- **B2-R102 Which turrets get power [the rule: director 2026-12-22; its edges ops 2026-12-25, for testing].** A mortar aims at a tile, and with one or two monsters at the wall that tile is the wall itself; so it always counted as nearer than the turret beside them and took its power. Now its distance is that of the nearest monster its shell would hit. Among turrets with the same distance the one that does the most damage for its power goes first: monsters it would hit now, times damage a second to each, by its power; of a shot only what gets through the shell as it is counts, and a flame counts with the burning, so against a cold shell the flame comes first. Only then the number of the tile decides. A lamp on a turret shines while it has a target and power, is dark while it only waits, and red while it has a target and no power. The window of a turret without power says what it lacks, what is left and who has the rest, and those stand in a frame.
- **B2-R103 The rig pumps from one tile [director 2026-12-25].** Before, any part of the machine over a field of shale made the rig faster. Now it is the one tile of the ground right before its place on the hull, each rig by itself. A click on the rig fills that tile with orange on shale and puts a grey frame around it on bare ground, draws the borders of the fields on the map, and its window says which of the two it is and what it brings up an hour. While a place to drive to is chosen the borders are drawn as well, and the rig of the outline lights up by the same rule. The rule has the names it has in the work on several rigs, which adds that fields run out.
- **B2-R104 Bars over walls that give way [asked for by the director 2026-12-25; numbers Claude, for testing].** In a raid at most three thin bars, over those walls and doors that will be through first: health left by what was lost in the last 6 seconds of the game. A wall that has lost less than a quarter of its health, or that has more than a minute, is not told of; within 3 tiles only the most urgent one is. A bar stays 2.5 seconds at least, gives way only to a wall that has less than 0.7 of its time, and fades in 1.2 seconds; these are seconds before the screen. In 24 big raids 100 of 101 walls that fell had their bar before, for 10 seconds on average. They are yellow, and red below three tenths. Alt held shows the health of everything that is hurt, raid or not. A wall with a bar that is out of view has a small red piece of wall at that edge of the screen, one for each edge. Only the page measures all this; no rule and no save knows of it.
- **B2-R105 Whoever is planned first is built first [the rule: director 2026-12-25; the edges Claude, for testing].** Until now a plan that could not be finished yet was passed by all that could, so a refinery lost its steel to every small thing ordered after it. The rules now:
  - *The line.* What an otter was told to do by hand, then repairs in their order, then the plans in the order in which they were placed.
  - *Keeping goods.* From the front on every plan puts aside what it still lacks, kind by kind, out of all there is aboard, wherever it lies and whatever comes in later. A plan further back gets only what none before it needs. So a wall is built while the plan before it waits for steel, but nothing with steel in it.
  - *What has to be made* is in the line at the place of the plan it is for: for a turret its steel, for a mortar also the steel for its components, for refined fuel the shale. The benches make what is furthest ahead first. The ore for missing steel is kept in the same way, less what lies in the trays of the smelters.
  - *Handing back.* What a plan further back has got already it gives up when one before it lacks that and it lies nowhere free. A plan that has got everything keeps it, and so does a piece that is begun.
  - *The one exception.* When nothing aboard makes what a plan lacks, and a machine that does is planned, that machine goes right before the plan. Without this a refinery would keep the steel from the very workbench that has to make its components.
  - *Out of reach [ops 2026-12-25, for testing].* A plan that nobody can work on because of where the machine is keeps no goods: a module or a rig while the machine does not stand at anchor, a module with a rock where it is to be, and whatever waits for one of these. Nothing is made for it meanwhile; what lies at its place stays there. When it can be worked on again it has its old place in the line. Before, a module ordered ahead of a drive held back every bed behind it, for a whole dark era too.
  - *Hands* follow the same line: of the plans that have everything the one furthest ahead is built first. What was drawn in one stroke of the mouse is one place in the line, and within it the nearest is first.
  - *A plan that cannot go on for another reason* (a raid, a drive, rock under it) stays in the line and keeps its goods. Whoever wants something else first cancels it; its goods go to the next at once.
  - *The window of a plan* says how much is missing, or "Steel goes to [Mortar] first, planned before this".
  - *Watched in all tests and bot games (`IdleWatch`):* as in B2-R100, now for the plans that no other is before in the line for any of their goods.
- **B2-R88 Orders to dig [director 2026-12-24]; the edges [Claude, for testing].** The window of a rock or vein tells what is left in the whole group. Out of reach it has no button and says so. The key is G: with such a window open it gives or takes back that order, else it takes the tool in hand. With the tool a click takes the whole group and a drag everything in the area; it takes orders off when it begins on something ordered or when all in the area is ordered already. While the machine drives nothing can be chosen.
- **B2-R89 Several dishes in one go [director 2026-12-24]; the edges [Claude, for testing].** The stove holds 18 mushrooms, as many as an otter carries. They do not spoil in it, as before; so a stove filled at a target that is lowered afterwards keeps them until the next dish, or until it is switched off (B2-R94).
- **B2-R90 What the bots measured after this stage (rules version 11).** The careful bot, 12 games to day 25: all 12 pass the first dark era, 11 are alive on day 25 (one lost to the raid of day 14), about ten raids a game with 3.5 walls and 0.5 turrets lost in each. When the first dark comes its 2.2 tanks are full in every game; 118 shale (57-311) are left after it. Stone filled the racks 0% of the time. Without work in working hours, day 1 to 11: 1, 25, 15, 2, 13, 1, 2, 2, 30, 76, 3%; after that 0-7% in the light and 20-67% in the dark. The bot that shuts the second module out: 5 of 6 pass, tanks 65% full (they stand in the module that is cut off on the road), 287 left. The one with walls around both modules: 6 of 6. Steel still piles up: about 1080 lie unused on day 25.
- **B2-R91 Driving anywhere [director 2026-12-24]; the edges [Claude, for testing].** The rules are in `docs/design/raids-screen.md`, 1.5.5 to 1.5.7.
  - *Not locked in a raid.* The order for this stage held the machine at its place during a raid; the decisions of the same day took that back, so only the lever holds it.
  - *Beyond the fuel.* A red goal is refused, as everything red is; in the light one can always go nearer or stop halfway.
  - *A direction* is offered from the departure warning on, two hours before the dark, since one has to be under way when it begins. A machine under way without an end goes on in the light until it is told to stop.
  - *Stopping* between two tiles: the step is driven to its end while the anchors go down, 0.9 s at most, and on fuel like any other.
  - *Marks* for digging are taken off when the machine rolls away.
  - *Goods on the ground* used to be gone when the machine left. Now they stay at their place and do not count while one is away; what the machine stands on is there again when it has moved off. A machine does not wait for them to be fetched.
  - *The ground.* One group of 2 or 3 tiles of rock in every square of 22 tiles, one of 1 or 2 tiles of vein in every square of 23, one shale field in every square of 100, along or across, none within 10 tiles of the start. Within 25 tiles of a stop that is about 410 stone and 310 ore on average, as before; never less than 90 and 80 at 1,200 stops. Four dark eras of driving in a straight line add less than 20 kB of crushed rocks to a saved game.
  - *Crushed* counts the 3 tiles around the machine too: nothing may stand there, and the machine is there already.
- **B2-R92 Driving in a raid does not pay [measured].** The same 46 bases (three raids each in 17 games, on days 3, 5 and 7, with 17, 26 and 33 monsters) met the same raid in six ways. Per raid: lost runs of 46 / walls / turrets / otters down. Standing and fighting 4 / 2.0 / 0.1 / 0.3; driving away until the first strike 4 / 2.4 / 0.2 / 0.5; to and fro for 20 s more 5 / 3.7 / 0.4 / 1.1; round and round for 20 s more 4 / 4.2 / 0.5 / 1.0; four tiles to and fro every 45 s of fighting 9 / 3.0 / 0.4 / 1.0; every 15 s 41 / 4.0 / 0.6 / 2.8. The bots are `runs`, `zigzags`, `circles`, `hopsSeldom` and `hops`.
- **B2-R93 The numbers of the bots for driving anywhere.** `sensible`, 24 games to day 25: 22 pass the first dark era, 20 are alive on day 25. Two tanks, full, when the first dark era starts; 105 shale (74 to 114) left after it. Stone never fills the racks. The rig stands on a field 86% of the time it stands, and is without room 16% of it. Without work in working hours, day 1 to 11: 1, 26, 15, 5, 13, 8, 20, 40, 56, 68, 3%. Steel piles up to about 800 on day 25.
- **B2-R94 After the review of the first stage [Claude, for testing].**
  - *Departing.* Once the machine is to leave, whoever is aboard takes up nothing any more that lies over the ground: no work, meal, bed or pastime. Whoever stands in a part that has no way over the deck comes over; a part behind doors is aboard. The headless runs check that nobody goes off again and that the wait stays within a bound that comes from the walk home. In about 500 orders at random hours, most of them to bots without doors, the longest wait was 16 s.
  - *A part that everybody has left may be walled up*, also with a bed or a stove in it.
  - *Behind a locked door* neither fuel nor food counts as time left; the word about goods out of reach names it.
  - *The rig* fills those tanks first that can be reached on the road.
  - *A gap that is about to be closed.* Nobody chooses a place to stand or to pass its time behind a last wall that waits for them to be on the right side.
  - *The watch.* The most rested one goes to bed early, also in the evening before the dark, and is up as soon as its rest lasts until the morning or the light. Share of the dark night (22:00 to 6:00) with somebody up, `sensible`, 11 games, before and now: day 8 to 9: 12 to 16%, now 92% (least 70%); day 9 to 10: 69 to 77%, now 96% (90%); day 10 from 22:00: 34 to 44%, now 99% (99%). It costs about 2.1 otter-hours of work in the whole dark era, against 1.7 before. The least rest of a watcher was 57, of anybody 12.
  - *Narrow bases.* With nothing better free, an otter passes its time in a passage, and at last on the tile where it stands. It goes on when somebody needs the way.
  - *The stove.* What lies in it counts for the days of food with its own nutrition, not with that of the dish to come. Without a limit the cook fetches for one stint (2 hours), so 5 mushrooms for simple meals. Switched off, the stove is emptied by whoever hauls: into a rack, or else on the floor beside, where it can be eaten. What a begun dish needs stays in.
- **B2-R95 After the review of the second stage [Claude, for testing].**
  - *The word about the fuel* reckons with the goal: it is silent while the machine will stand again more than 2 hours before the dark. Closer to it, the way to the goal and the dark era together must fit into the fuel aboard.
  - *A dry generator* does not end the way. The machine anchors and goes on by itself with fuel for the rest of the way, or for 5 hours; also when nothing more can be fetched. A mere direction is kept only in the dark, where the first piece is enough; in the light the machine stays where it stopped. While it waits, otters bring small amounts too. The button calls the waiting off until the dark comes; in the dark it reads Depart, since standing there is the end.
  - *Pointing at the machine itself* stops it in the light, on the tile it is about to reach. In the dark the order is refused.
- **B2-R72 What the bots made of the new start.** Seeds 1-24 to the end of day 25, with everything up to B2-R75. `sensible` closes the cut, `wraps` puts walls around both modules. Nothing was tuned afterwards. A round before B2-R73 to R75 and the third case of B2-R69 gave nearly the same (alive after day 25: 19 and 20), but for the beds, which came 1.4 and 2.3 hours later.

  | | sensible | wraps |
  |---|---|---|
  | base closed after, hours | 1.8 | 5.3 |
  | a bed for each after, hours | 7.7 | 8.5 |
  | alive after the first raid (day 2) | 24 | 23 |
  | through the first dark era | 24 | 23 |
  | alive after day 25 | 20 | 22 |
  | fuel when the dark came / when the light came, hours | 67 / 58 | 64 / 58 |
  | the rig without room, of the time the machine stands | 16 % | 16 % |
  | shale / ore / stone dug a day | 84 / 107 / 6 | 83 / 101 / 13 |
  | nothing to do, light / dark | 3 % / 76 % | 4 % / 78 % |
  | otters down a raid | 0.5 | 0.6 |

  Six of the 48 games were lost: one in the first raid, the others in raids from day 12 on; none ran out of fuel, starved or got stuck. The rig stood over a field 85 to 87 % of the time, because the bot looks for one; on bare ground it pumps a third as fast. In the dark the crew still has little to do.
- **B2-R29 The build bar in a raid [Claude, for testing].** It stays, with the two orders for everybody above it.
- **B2-R17 Research** is a column of the table although there is nothing to research yet, because the director decided on eight columns. *(2026-12-24: since build 3 there is.)*

**To ask:**
- **The second module comes at a price.** Each further module raises the fuel for driving by half, so the dark era takes 750 shale instead of 500. Joined before the first dark era it cost every bot its run. Its walls take about 250 stone, more than the collector's limit of 100 lets aboard. Should the screen warn about the fuel before the steel is paid?
- **Food around days 3 and 4.** Mushrooms take 72 hours, so the first meals are ready when the 15 preserved ones are nearly gone. It is enough, but a player who marks no more tiles sees the warning. Is that the pressure wanted?

**Bots** (seeds 1 to 100 to the end of day 11, seeds 1 to 20 to the end of day 25; `npm run selfplay -- 100 sensible,noCook,noShale,overwork 1 days=11`):

| | sensible | never cooks | never digs shale | overworks everybody |
| --- | --- | --- | --- | --- |
| Lives through the first dark era | 100 % | 100 % | 0 % (swallowed on day 9) | 99 % |
| Nothing to do in working hours (build 1: 54-70 %) | 43 % | 47 % | 41 % | 35 % |
| Hunger gauge, mean | 59 | 53 | 59 | 57 |
| Exhaustion, mean / worst | 0 / 0 % | 0 / 0 % | 0 / 0 % | 34 / 86 % |
| Mood, mean | 61 | 55 | 62 | 57 |
| At the first warning: food / fuel | 3.2 days / 50 h | 1.7 days / 50 h | 3.5 days / 10 h | 3.3 days / 50 h |
| Second module joined | day 11, 100 % | day 11, 100 % | never | day 11, 99 % |
| Alive after day 25 | 16 of 20 | 16 of 20 | 0 of 20 | 3 of 20 |
| Module closed with walls, 25-day games | day 12, 100 % | day 12, 100 % | never | day 17, 55 % |

The bots join the module only after the first dark era (see "To ask"). In the 25-day games, leaving out the bot without shale, 20 of the 25 losses were raids between days 16 and 25 in which every otter went down; the other five were overworked runs swallowed by the second dark era.

**After the second review (2026-12-23).** The table above is older than the products on the floor (B2-R25); 20 games also say little about survival. 200 games of the sensible bot to the end of day 25, seeds 1 to 200, with and without the second module, everything else equal:

| | with the module | without it |
| --- | --- | --- |
| Alive after day 25 | 119 of 200: 60 % (95 % sure between 53 and 66 %) | 158 of 200: 79 % (73 to 84 %) |
| How it was lost | all 81: a raid in which every otter went down | all 42: the same |
| When | 27 before day 20, 54 from day 21 on; half of them by day 22 | 10 before day 20, 32 from day 21 on; half of them by day 23 |
| Lost in a raid, on average: walls / turrets / otters down | 2.8 / 0.6 / 0.4 | 2.0 / 1.0 / 0.4 |

The difference is 20 points (95 % sure between 11 and 28). The longer wall is not the reason, as was first supposed here. The third review measured it (60 games each on the same seeds to day 25): without the module 51 alive, with it 33, with it but the signal of one module 46. With the same 12 turrets against 45 monsters, 49 outer walls lost 8.5% of the fights and 31 walls 6.8%. Most of the gap is the module's own signal, 3 more a day, which makes the raids about a tenth larger from day 18 on, for a bot that uses the new room for nothing. Nothing was changed because of it: the worth of the module is the director's to decide. **An ore trap** showed on the way: without the module the bot filled its racks with ore it could not use, had no room for shale, and the second dark era swallowed 42 of 200 games. Both bots now leave the drill off when there is ore and shale enough; the one with the module never needs to. A player can fall into the same trap.

## Build 1: dig, hold out, run (2026-12-22)

Built from the director's decisions of 2026-12-22 up to addendum 7. Where this list and "First playable" below differ, this one is what the code does (no generator upgrades, no materials for a won raid, prices in goods).

### Claude's choices (built this way, not approved yet)

Time and start:
- **B1-R1 The first day.** A run starts on day 1 at 7:00. Dark begins at midnight, at the start of day 9. The first raid comes at a random hour of day 2.
- **B1-R2 The alarm and the speed.** The alarm sets 1x once, when it sounds, and so does the first strike of a raid. A pause stays a pause, and a player who speeds up again is left alone. The same goes for the warning, the low-fuel warning, the notice before the light, the light, and every start of a stop in the dark (`docs/design/raids-screen.md`, 1.6).
- **B1-R3 The last two hours.** Between the warning and the dark, otters are awake and work, whatever the hour. *(Build 2: until the machine departs; on the move they sleep, `docs/design/otters-day.md`, 5.10.)*
- **B1-R4 The second start.** A finished base with 380 shale, 25 steel, 8 turrets and a mortar, signal 125, on day 8 at 7:00.
- **B1-R5 Start places.** Beds stand side by side so that machines find room. An otter without a bed sleeps where it stands.

Goods:
- **B1-R6 Racks.** Every rack takes everything at first; a new one copies the rack it touches. Otters carry to racks only, never from rack to rack unless the rack no longer takes the item. A trip gathers from places up to 3 tiles apart.
- **B1-R7 Overflow.** What does not fit spreads to the nearest tiles that can be reached, then to floor that cannot. Only when every tile is full does one bare floor tile go over its limit; it is the one exception to the capacity rule. A rack never holds more than fits, and nothing is put on a ruin. If there is no bare floor at all, the pile lies where a plan or a piece of furniture is. What a demolition frees may lie on the tile it frees.
- **B1-R8 Prices.** *(The drill: changed 2026-12-23, see B2-R37.)* Drill 120 steel (40 at first; the bots then won by building two at once), door 15 stone, firing step 10 stone.
- **B1-R9 Building time.** Walls and doors take 16 s (2 s before), so that tearing a wall down and building it anew is never quicker than repairing it. *(Since the new start of 2026-12-23 it is 10 s, with repairs five times as fast between raids instead of four: the rule still holds, see B2-R57.)*
- **B1-R10 Plans without goods.** A plan may be placed before its goods are there. It waits, is passed over by the otters and says why, with the names of the goods it lacks.
- **B1-R11 Machines.** Trays hold 75 (drill, collector) and 50 (smelter); a smelter has room for 40 ore. *(Build 2: machines lay what they make on the floor beside them, see B2-R25.)* The collector stops at 100 stone aboard, a limit the player can change. *[Claude, for testing]: 100 stays after a comparison with 480, what a whole dark era would bring (40 games each of the bot with one module, seeds 1 to 40, to the end of day 25). With 100, 35 of 40 were alive and the racks as good as full 17% of the time; with 480, 1 of 40 and 51%: the stone took the room of the shale, the drill stood without room, and 38 were swallowed on day 20. The bot builds three racks and never changes the limit; a player who builds more racks can raise it.* A moved rack or machine takes its contents along.

Work:
- **B1-R12 Order of work.** Urgent fuel, damaged walls, building, refuelling below half until full, loading the smelter, carrying, drill; within one kind the nearest. An otter leaves the drill after 2 hours and chooses again.
- **B1-R24 Whose goods come first.** Rule 8.11 of `docs/design/work-goods-building.md`: plans that what lies free is enough for, the nearest first, then the others. Added by Claude: among the others the one short of the fewest pieces is first, so that a turret planned after a drill gets the next steel; repairs come before all, and steel is brought to a broken turret while the wall under it is still being repaired; otherwise a drill for 120 steel would take the last pieces. *(Replaced 2026-12-25, see B2-R105: whoever is planned first gets its goods first. Repairs still come before all.)*
- **B1-R13 In a raid with the lever up** work goes on, broken outer walls first; plans can be made at any time in a raid and are worked on once the lever is up (`docs/design/work-goods-building.md`, 8.16). Turrets are moved between raids only [director].
- **B1-R14 Arming one otter.** Beside the two buttons for everyone, each otter has its own combat stance; it ends with the raid.
- **B1-R15 Waking for fuel.** Below 5 hours of fuel one sleeper is woken, only while the machine moves or the dark is less than a day away, and only when nobody else is free or already on the way.

Moving:
- **B1-R16 The lane.** The rows of the machine and 3 tiles on either side never hold rocks. *(Replaced 2026-12-24: the machine crushes them, see B2-R91.)*
- **B1-R17 Turning back.** Unfolding a half-folded anchor takes only the time spent so far, and the other way round.
- **B1-R18 Left behind.** A monster that the ground carries off the map comes back on from the edge. One that stands in front of the bow holds on.

Raids and the dark:
- **B1-R19 Monsters per signal.** Signal / 5 *[ops, for testing]*. On paper it was decided as / 8; with 8 the bots never lost to a raid, so Claude built / 3.5; 5 is ops' value between the two. **The director judges it by playing.**
- **B1-R20 Quiet times.** A raid that would fall into the quiet time comes at a random hour of the day after it. A raid that the dark cuts off does not make the next one harder, but an otter down or a turret lost still makes it easier (1.2.4). A raid with no room on its side takes another side.
- **B1-R21 Monsters at dark.** They are gone from the simulation at once and do nothing more; the screen lets them fade for up to 3 s.
- **B1-R22 The low-fuel warning** comes back only after fuel was 2 hours above what is needed. Shale being carried counts.
- **B1-R23 Save slot.** *(Build 2 has five slots, see B2-R16.)* It stays after a loss, and the result screen offers to load it, with day and hour, when it belongs to the lost run (same start, seed and orders up to then). "To the title" saves first, but not a run that is over. A new game asks once when there is a saved one, and then takes its place at its first save.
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
  - *(Since 2026-12-26 the clock runs in a raid, and the line stands with the lever down as well.)* In a raid with the lever down there is no red button. With the lever up it says how long there is and to depart.
  - Folding burns no fuel but is counted as if it did, which leaves 5 s to spare. The alarm still sounds from the warning on, as decided (addendum 5), but the button turns red only when it is right to leave.
  - Followed to the letter over a grid of fuel, hour, digging or not, driving or not, with 1.5 s to react: a loss that leaving at the very last moment would have avoided remains only for a machine that ends up with 47.5 or 47.6 hours, one or two pieces of shale wide. It is swallowed as the light comes.
  - Not covered: a machine that drives its fuel away earlier than the last day of light gets no line before that day begins.
  - *(Changed 2026-12-26 [ops, for testing], after the director followed the line and saw 96 / 97 hours all through the dark.)* The line wants 1 hour to spare (`era.spareHours`): "depart now" and "depart in so many seconds" are said only with that much left over. When the fuel suffices but no waiting leaves an hour, the line says that it only just lasts, and names both ends of the time to depart; more fuel moves it up by itself. On the way and in the dark nothing asks for the spare hour.
  - *(The same day.)* Hours and pieces of fuel that are set against each other never look short for the rounding, and always do when they are short. A machine that departs a few seconds early on this line is not told to anchor again: until it rolls it burns nothing.
  - Checked with the director's own game: loaded at the warning, it is lost by leaving at once and reaches the light by following the line.
- **B1-R30 Moving a thing [director].** It is no tool in the bar any more. A click on a thing opens its panel, which offers to move it, take it down or repair it, or to call off what is planned for it. A click on a planned place opens the panel of the plan, which calls it off too. ~~Dragging a thing with the mouse still works.~~ *(Over since 2026-12-25 [director]: who wants to drag the view must never pick something up. A thing is moved only from its panel: "Move", then a click on its new place; a right click or Esc puts it back.)* Take-down and repair stay in the bar for many tiles *[ops, for testing]*.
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
- **FP-R31 The power bar.** *(Changed 2026-12-23, see B2-R33; standby is gone since 2026-12-26.)* The standby draw against the output shows all the time, "turrets on" only in a raid with the lever down.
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

## The first otters (build 4, 2026-12-25)

Built from `docs/DECISIONS.md`, 2026-12-22 (addendum 4), addenda 35 and 39 of 2026-12-25 (on `main`), and sections 11 and 12 of `docs/design/power-research-craft-skills.md`. Drawing: `src/sim/battle/crew.ts`, numbers `src/config/crew.ts`; screen: `src/ui/startScreen.ts`. Pictures of the built screen: `docs/art/start-otters-838.png`, `start-otters-1680.png` and the two with `-locked`.

### Claude's choices (built this way, not approved yet)

- **CO-R1 Names and looks are drawn too** (settled by the director, 2026-12-25, passed on by ops: drawing anew changes name and markings; the scarf stays with the place). How it is built is CO-R9 to CO-R12.
- **CO-R2 Every otter can be locked, all three as well** (addendum 39; before, only one). With all three locked there is nothing to draw and the button is off.
- **CO-R3 Words of the jobs.** Builder, technician, researcher, doctor, guard, cook, farmer, miner, raw talent; in Korean 건설공, 기술자, 연구원, 의사, 경비병, 요리사, 농부, 광부, 원석. The talents are "passion" and "genius", 열정 and 천재. The titles of the old game are open and not drawn. *[Claude, for testing]*
- **CO-R4 One flame is a passion, two are a genius,** behind the bar of the skill. *[Claude, for testing]*
- **CO-R5 Back** (button, Esc or right click) leads to where one came from: to the title, or to the run as it was. Nothing is saved or lost before "Begin".
- **CO-R6 "This start again"** after a lost run brings the same ground and the same three otters; "From the beginning" opens the choice.
- **CO-R7 The two starts for testing** keep the three fixed otters and skip the choice, and so do all older saves and records.
- **CO-R8 No help for bad luck.** A set may have nobody who can build or craft; drawing anew is the only remedy, as decided.
- **CO-R9 Thirty names** *[director 2026-12-25, for testing; to be replaced later]*: `OTTER_NAMES` in `src/config/crew.ts`, texts in `src/ui/startTexts.ts`. In Korean all thirty begin with another syllable. Mori, Duna and Pebble are not among them: they belong to the fixed three. No name is drawn that lies on the table at that moment.
- **CO-R10 The coat** *[director 2026-12-25, for testing; to be replaced later]*: eight furs in four shades (light, brown, dark, grey), and the three of one draw have three different shades; four light patches (snout, cheeks, throat, mask); five marks (one pale ear, pale brows, a stripe on the nose, a pale crown, a white tail tip), of which each otter has one. A pale ear stands in the place of the nick in the ear: a nick cannot be seen from above. Sheet: `docs/art/start-otters-coats.png`.
- **CO-R11 In combat gear** the helmet hides the crown and most of what is on the head; fur, tail and scarf stay.
- **CO-R12 The hats, goggles and bows of the ten old looks** stay with the fixed three and are not drawn for others.
- **CO-R13 The gold mark on a bar** explains itself when the mouse is on the bar: the most this otter can learn there, and what one or two flames make of it.
- **CO-R14 When the test set is replaced** (the director's word, passed on by ops: later all names are replaced with a set made for English-speaking players first, and portraits and 3D otters are both redone). Read and tried, 2026-12-25; nothing built:
  - *Names* are data: ids in `src/config/crew.ts`, texts in `src/ui/startTexts.ts`; the fixed three have theirs in `src/ui/i18n.ts`. One test asks for thirty different first syllables in Korean and goes with the old set.
  - *Furs* are data: the table in `src/config/crew.ts`, colours in `src/ui/coats.ts`. *Patches and marks* are listed as data but drawn by code in three places (`src/ui/coats.ts`, `src/ui/art.ts`, `src/ui/look/models/kit/otter.js`). *Portraits* all come from one function, `otterFace`. No rule reads a coat.
  - In the way: a look with other properties than fur, patch and mark (say, one picture per otter) changes the shape of `Coat`, which the draw, the check of the command and the save know.
  - *(Changed 2026-12-26: all that an otter is drawn by is part of the config's hash now, order and all, because the fourth otter is drawn in the run itself. A save or a record from before a change of names or coats is refused, and the rest of this point no longer happens.)* Older saves: names and coats are not part of the config's hash, so a save from before the swap still opens. A name that is gone shows as its key. A fur that is gone breaks the portrait and the plain picture (error); the full picture shows a white otter. A patch or mark that is gone is left out (the portrait's SVG then holds the word "undefined"). "This start again" and the replay of a record are refused their otters and begin with the fixed three, without a word.
  - Way out *[Claude, proposal]*: give the config a new `version` with the swap. Saves from before are then listed as "From another version" and do not open; no other code is needed. Should they open, retired ids have to stay in the tables or the looks need a fallback.
- The job and the age are kept in the run, but no window of the game shows them yet, and the cells of the work table have no flames yet; both wait for the new screen.

### Measured: how much luck decides

**The draw** (60,000 sets of three, `crewplay odds`): a genius is in 30% of the sets, two or more in 3.5%, three in 0.1%. For any one skill, in about 4% of the sets nobody has a level at all, in about 20% the best of the three has at most 1, in about 38% somebody has 4 or more; in 47% nobody has a talent for it. Whoever locks and draws until all three have a genius presses the button 13 times in the median (28 times in the unluckiest tenth). Three geniuses in the main skill of their job, one each for mining, crafting and construction ("dream"), take 171 presses in the median.

**Played by the bot "sensible"**, 10 grounds, up to 30 days, the same grounds for every group (60 games, no fault). Median, and in brackets the lowest and highest. Rules as before the merge of the power rules and the flame turret of 2026-12-25.

| Otters | days survived | 4 more turrets, day | refinery researched, day | refinery stands, day | turrets on day 10 |
| --- | --- | --- | --- | --- | --- |
| the fixed three | 21.3 (15.2-30) | 2.1 (1.4-2.3) | 2.8 (2.3-3.0) | 5.2 (4.5-7.8) | 10.3 |
| weak (lowest tenth) | 21.3 (15.7-30) | 1.8 (1.2-8.2) | 3.3 (2.5-8.9) | 5.3 (3.3-9.1) | 9.4 |
| usual | 21.3 (11.1-25.8) | 2.0 (1.3-4.4) | 3.3 (2.1-4.4) | 5.1 (3.3-7.8) | 9.3 |
| strong (highest tenth) | 22.6 (11.4-30) | 2.2 (1.3-7.0) | 3.3 (2.2-7.4) | 4.9 (3.1-7.8) | 9.4 |
| every one a genius | 21.3 (11.1-30) | 2.6 (1.3-8.2) | 3.4 (2.2-9.3) | 5.2 (3.4-9.4) | 9.7 |
| dream | 21.3 (10.8-30) | 1.3 (1.2-2.0) | 3.7 (2.3-9.2) | 4.0 (3.2-9.4) | 11.8 |

- **Luck in the draw does not show in how long the bot lives.** The grounds differ by far more (15 to 30 days with the same fixed three) than the groups do. Ten games a group cannot show a difference of a few days, only that there is no large one.
- **Redrawing to geniuses does not break the game for the bot.** The dream team has its turrets sooner and one or two more of them up to day 10, then the others catch up, and it lives no longer. The bot dies in raids it does not know how to hold, whoever its otters are; a good player may get more out of geniuses.
- **Nobody for an early job** costs time, not the game: with a best crafting level of 0 or 1 (7 sets) the four turrets stood on day 3.0 instead of 1.4 with 4 or more (26 sets), with construction 0 or 1 (8 sets) on day 2.3 instead of 1.4, with research 0 or 1 (10 sets) the refinery was researched on day 4.1 instead of 3.2. They lived as long as the others, and all of them got everything.
- In 6 of the 50 drawn games the refinery was researched only on day 7 to 9: one weak, one strong, one genius and three dream sets. Why has not been looked into.

**A second batch on ten new grounds**, with the rules of play-notes at 632ebd3 (30 games, no fault), median (lowest-highest):

| Otters | days survived | lost before day 30 | 4 more turrets, day | refinery researched, day | turrets on day 10 |
| --- | --- | --- | --- | --- | --- |
| the fixed three | 30 (14.8-30) | 2 of 10 | 1.5 | 3.0 (3.0-3.1) | 10.4 |
| weak | 30 (21.1-30) | 2 of 10 | 1.8 (up to 6.5) | 3.4 (2.4-4.2) | 9.9 |
| dream | 27.9 (10.3-30) | 5 of 10 | 1.3 | 3.2 (2.3-10.2) | 12.9 |

- Again no gain from geniuses for the bot. The dream team was even lost more often; ten games are too few to say that it is worse. Over both batches it lived shorter than the fixed three on 9 of 20 grounds and longer on 3. More turrets early may draw larger raids; that has not been checked.

## The right button gives orders (2026-12-25)

The director decided: the left button chooses, the right one gives orders. An armed otter goes where the right button is pressed, at the press.

### Claude's choices (built this way, not approved yet)

- **RB-R1 A window beside an armed otter.** *(Over since 2026-12-26 [director]: see RB-R6.)*
- **RB-R2 What a left click opens** with an armed otter selected: *(changed 2026-12-26, see RB-R6)* whatever it opens with nobody selected, but for the window of a room: bare floor still means nothing then.
- **RB-R3 Off the machine and on walls** an armed otter is refused with "Otters cannot stand here". One at work gets the same words there instead of "Arm this otter first", since being armed would not help. The right click never closes a window while an otter is selected; Escape does.
- **RB-R4 Two buttons.** The right button also counts while the left or the middle one drags the picture. With space held it moves the view, and only a click without a drag is an order.
- **RB-R5 The ring** closes in on the tile and fades within 0.45 s. There is only ever one: the next order takes it along, so five orders in a second are one ring that jumps and no field of flashes. The word beside the mouse stands 1.5 s.
- **RB-R6 A left click on a thing has nothing to do with the otter that was selected** [director, 2026-12-26]. It selects what is there and lets go of the otter, with its ring, its words beside the mouse and the right button's order. Bare floor on the deck means nothing while an armed otter is selected, as before. Claude's reading of the rest:
- **RB-R7 The wall under a turret** [director, 2026-12-26: clicking again and again takes turret, wall, turret in turn]. It holds for every kind of turret, for one that is only planned and for wrecks. Built this way, not approved yet:
  - Two clicks within 0.35 s on a turret that can be aimed by hand still pick all of its kind; from 0.35 s on the second one takes the wall. The time is that of the clicks themselves, so a slow computer changes nothing.
  - The words beside the mouse end with what the next click takes. The wall is framed at its foot and its top, without a field of fire; in the plain drawing the turret has a ring and the wall a square.
  - Each card has only its own buttons and tells only its own plans. "Repair" on one of them mends that one; a turret whose wall has fallen gets the wall ordered as well, since it cannot stand without.
  - A wall under a turret cannot be taken down, and its card says why. The tool for taking down means the turret.
  - The right click calls off what is planned for the turret first, then what is planned for the wall; with the wall's card open it is the other way round.
  - When the turret is gone its card closes instead of turning into that of the wall.
  - A wall that is being mended no longer keeps its turret from being moved or taken down; one that is raised never did.
  - It holds for an otter at work too. So the button "do this first" in the window of a thing is gone: it was there only for the otter selected before. The right click on the thing does the same, as before.
  - Rocks and veins are things: one click selects them. The empty ground outside lets go of the otter, as before.
  - Closing the window of the thing does not bring the otter back.
  - The field of fire of a firing step is painted only for an armed otter that is selected, while the mouse is over the step, and while a step is being placed. For an otter at work it is not, since it cannot be sent there.
- `tools/hand-check.mjs` plays all of it with a real mouse.

## Turrets aimed by hand (2026-12-25)

The director decided: turrets do too much by themselves. The flame turret aims at the nearest as before and never looks for shelled monsters by itself. A left click picks it, a right click on a monster sends it to that one, until the monster is dead or out of range. It works in a pause, and the order outlasts the rest of 3 seconds and a loss of sight. The double click, giving the order back, and what ends it besides are for testing.

### Claude's choices (built this way, not approved yet)

- **HA-R1 Out of sight, in range.** Such a monster can be ordered too: the turret aims by itself until it sees it, just as after a loss of sight. Out of range the order is refused; of several turrets those in range take it and the others say nothing. Whoever has left the range once is forgotten, also when it comes back.
- **HA-R2 With the lever up** *(over since 2026-12-26: turrets fire with the lever up as well)* nothing can be ordered: a right click on a monster says "Pull the lever first".
- **HA-R3 An armed otter beside the turret.** *(Over since 2026-12-26: a click on the turret lets go of the otter, see RB-R6.)*
- **HA-R4 The right click elsewhere.** It gives the order back, wherever it is; without an order it does what it always did (a plan is called off, else one step back). A drag moves the view and gives nothing back.
- **HA-R5 Clicking.** The order goes out at the press, since monsters run. The mouse means the nearest monster within 0.95 tiles. Another right click on the same monster within 0.35 s belongs to the first one and does not take it back. A double click counts within the same time; a single click on one of the picked turrets then picks that one alone.
- **HA-R6 What is drawn.** The build preview shows only the range, no cone. The picked turret shows its range too, and the cone toward the monster under the mouse, else toward the one it is sent to. The ring round that one is thin; round the one under the mouse it is fainter. With all of them picked their fields are one. Beside the mouse stands "Aim at this one" or "Let it aim by itself", and the card has one line about it.
- **HA-R7 Power.** A turret that is sent somewhere is as urgent as its target: one that is far from the walls may lose its power to others.
- **HA-R8 Basic turrets and mortars too** [ops, for testing: a commanding monster that stands behind the others is to be picked out by hand]. HA-R1 to R7 hold for them, and a double click picks all of that kind. Only these rules differ:
  - **Basic turret:** it must see the monster itself, as the flame turret must. Whoever stands in between stops no shot, as before, and its chance to hit is the same.
  - **Mortar, sight:** it is enough that any turret or otter sees the monster, as whenever a mortar fires.
  - **Mortar, where it aims:** at the tile where the monster stands when it fires, and not where a shell would hit the most. It does not aim ahead: one that runs on is out from under the shell, and at most the splinters get it.
  - **Mortar, too near:** nearer than its least range is out of its range, so the order is refused there and ends there.
  - **Drawn** is for a mortar the ground that its shell sweeps around the monster; for a basic turret only the ring.
  - **Power** (HA-R7) matters more here: a commander behind the others is far from the walls, and when power is short a turret sent to it is among the first to go dark. To be decided with the commander.
- **For bots:** `{ type: 'turret.aim', tiles, monster }`, at most when something changes, not every tick. `sameKind(board, tile)` gives the turrets, `aimProblem(board, tile, id)` is null when one can take the order, `sentTo(board, tile)` is whom it has now (all in `src/sim/battle/byHand.ts`). An order that changes nothing is refused as `unchanged`.
- `tools/aim-check.mjs` plays it with a real mouse and takes the pictures.

### Otters too (2026-12-26)

The director decided: the player must be able to let at least the otters attack the enemy that he or she wants. An otter in combat gear is chosen, and a right click on a monster has it shoot at that one from where it stands, as with a turret; a right click on a place still sends it there. Claude's choices, not approved yet:

- **HA-R9 A shot or a walk.** Where the otter could be sent, the mouse has to be on the body of the monster (within 0.55 tiles). Everywhere else, on walls and on the ground outside, one within 0.95 tiles is meant, as with turrets. The note at the mouse says which it will be.
- **HA-R10 Out of sight is refused** *(approved by the director, 2026-12-26)* ("It cannot be seen from there"), other than with turrets (HA-R1): an otter behind a wall would never see its target. This is the one new reason; all others are the turrets'. Once ordered, the target is kept through a loss of sight, and the otter takes others meanwhile.
- **HA-R11 On its way.** An otter that walks to a place is asked about that place: in a pause it can be sent to a step and told whom to shoot at from there. When it arrives and cannot hit its target, it aims by itself.
- **HA-R12 Letting go.** Another right click on the same monster lets it go, as with a turret. A right click on ground where it cannot stand is refused as before and takes nothing back.
- **HA-R13 With the lever up** it works for an otter that keeps its combat gear on. A left click on a turret lets go of the otter (RB-R6), which keeps its target; the next right click on a monster is the turret's.
- **One otter at a time:** the screen can choose only one. The command takes several: `{ type: 'otter.aim', otters, monster }`; `shootProblem(board, id, monster)` is null when one can take it.

### Growing racks: one for another, and crops that are not ripe (2026-12-26)

The director decided: a mushroom rack turns into a potato rack by itself again, and what is not ripe gives something, in proportion to how far it has grown but clearly less than that. The share of one half is ops' number, for testing (`unripeShare` in `src/config/day.ts`). What Claude chose *[for testing]*:

- **GR-R1 One job, not two.** The otter that builds the new rack takes the old one down as a part of the same work, as with a wall that is raised. The time is that of both. So the old rack stays in use a little longer than "until everything is aboard": until everything has been brought to it. From then on nobody sows or harvests it, but it goes on growing until it is gone, and whoever is at it finishes.
- **GR-R2 The way back.** Ordering the crop that stands there while another is planned in its place calls the plan off.
- **GR-R3 A stroke** that begins on bare floor passes racks over, and one that begins on a rack takes only racks of that kind down.
- **GR-R4 Harvest now** waits for room like any harvest, and is over when a crop withers until it gives nothing. It cannot be ordered for a rack that is about to go: its crop comes with it.
- **GR-R5 Several at once.** The game has no way to choose several racks. As with the lamps there is a second button for all racks of the same crop that give something now, with the pieces they give together.
- **GR-R6 Where the pieces lie.** Beside the rack where another takes its place, and where the rack stood when it is taken down.

"Harvest now" could stand for hours although there was room. Since the 14th file it goes before other work (ops, for testing). How that works is Claude's choice, and ops lets it stand for testing; **each line is the director's to change:**

- **GR-R7 Only in working hours.** An otter that sleeps, eats or has free time is not called for it.
- **GR-R8 Only those who may grow.** Every otter whose growing mark is not ✕, however low the mark is.
- **GR-R9 It calls an otter off other work.** What it carries is brought where it belongs first, and a dish it has begun is finished first.
- **GR-R10 One that digs outside** fills its load before it comes in for it.
- **GR-R11 One otter for each rack.** Ten racks ordered at once call every otter that may grow, and all their other work waits meanwhile.
- **GR-R12 What still goes first:** needs, a fight, an order by hand, and mending after a raid.

### Raw fuel dug by hand (2026-12-26)

The director decided (addenda 46 and 47): otters dig raw fuel out of the bare ground anywhere outside the hull, ordered by the same tool as stone and ore, 2 an hour at mining level 5, three times that on a fuel field, whose store it uses up like the rig. Nothing new lies or is drawn on the land; the panel of the spot says who gets how much in an hour. What follows is Claude's reading.

- **FD-R1 Rocks and veins first.** An otter digs what is marked of rock and vein before it goes to bare ground, however near that is. Bare ground never ends, so whatever else is marked would wait for ever.
- **FD-R2 Two hours at a time.** On bare ground an otter works as long as at a machine (`otter.stintHours`), finishes the piece it is at, brings in what it has and looks again at what there is to do. At a rock it stays until it carries a full load, as before.
- **FD-R9 Last of its mark** [director, 2026-12-26]. Among work with the same mark bare ground comes after everything else, crafting and research too; rocks, veins and fuel fields keep their place. Whoever has a higher mark for digging than for the rest still digs first (ops' wording). *Claude's reading:* with a field and bare ground both marked, the field comes first, however near the other is.
- **FD-R10 New work calls one in** [ops, 2026-12-26, for testing]. Off a field a stint also ends after any piece when other work of the table waits; what the otter has dug it brings in. *Claude's choices:* goods that only have to be carried to a rack call nobody in, for some lie about all day; only one comes at a time, the others go on until it has put down its load; one that was sent there by hand (FD-R8) stays.
- **FD-R3 What a frame means.** With a rock or a vein in it, it marks those alone; without one, the ground. One click on bare ground is one tile. A frame that begins on something marked takes all marks in it off, the ground's as well.
- **FD-R4 The order stays.** One otter to a tile. A field that runs dry goes on as bare ground, at its pace. The mark on a rock ends with the rock, although there is ground under it. The mark goes when the machine leaves, or when the ground comes under the machine.
- **FD-R5 The panel** opens by a click on marked ground; bare ground without a mark has none. Marked tiles that touch are one spot; a field and the ground beside it are two. It names every otter that digs there with its pace, or the one that would go first: by its mark for mining, then by its skill. With the tool in hand the same words stand at the mouse over any ground, before anything is marked.
- **FD-R6 Where it goes.** Like any raw fuel: to the generator when that asks for some, else to a tank, else to the floor. When there is no room left for a load, digging waits and the note about it stands on the screen, for as long as the mark is there.
- **FD-R7 The guide's line about ore** is not met by marking bare ground.
- **FD-R8 Sent there by hand** [ops, 2026-12-26: a right click with an otter chosen sends it to marked ground, as the only way to say "you, fuel, now"]. Until now an otter could not be sent to a marked rock or vein either; all of them take the order now, by the same click. It comes before the rocks that are marked and before other work, whatever the otter's mark for mining says. Whoever digs on that tile makes room, and nobody else takes it while a load is brought in. *On ground* it goes on in turns of two hours, through bedtime too like any order by hand, until the player gives another order, the mark goes, or a need that comes before an order calls (hunger below 15, hunger 0, rest 0): that ends it, or an order without an end would keep it up for good. *At a rock or a vein* it sees to the need and comes back, as to a plan, until that tile is dug out. An alarm, the dark coming near and the departure end it. It is refused with the reason when nobody may go out, when there is no way or no room for what is dug.
- *Counted:* digging alone, levels 0 / 5 / 12 bring 1 / 2 / 4.2 an hour out of bare ground and 3 / 6 / 12.7 out of a field, so one otter empties a field of 480 in 160 / 80 / 38 hours of digging (the rig: 60, and 80 until 2026-12-26). *Measured* over three days, one otter with nothing else to do, two tiles from the hull, with its meals, walks and sleep: 8 / 18 / 39 a day and 27 / 56 / 119; fifteen tiles away a tenth to a sixth less.

### A flame turret at a place on the ground (2026-12-26)

The director decided: a flame turret picks its monster within 7 tiles as before, by itself or by hand, but heats further, 9 or 10 tiles, so that the player can send it at empty ground and soften those at the end of its reach. A right click on the ground outside points the picked flame turrets there. Settled by ops for testing: 10 tiles; while nobody stands in that cone the turret aims by itself *(approved by the director, 2026-12-26)*; a place further than 10 only gives the direction; a right click on a monster beyond 7 is taken as the place where it stands; only the flame turret takes a place. Claude's choices, not approved yet:

- **HA-R14 Beyond the heat too.** A right click on a monster further than 10 tiles away is taken as a place as well, just as the ground beside it is, so a flame turret says "out of its range" only of one that has broken into the machine. It does not follow the monster.
- **HA-R15 All of them picked.** Those within 7 tiles of the monster are sent to it, the others hold the place where it stands. The screen can pick one turret or all of a kind, not some of them.
- **HA-R16 Taking it back.** The same place again (its very tile), a right click on the machine, any other order, the lever going up (no longer since 2026-12-26), the turret wrecked, the end of the raid. For a flame turret a right click on the ground no longer takes back an order at a monster (HA-R4): it is the new order. Basic turrets and mortars are as before.
- **HA-R17 At the release.** Other than at a monster, the order goes out when the button comes up without a drag, so that the right button still moves the view.
- **HA-R18 What is drawn.** The strong edge is where the heat ends, the thin line inside where it begins to fire by itself, drawn only where the field goes on beyond it. While the mouse is on the ground its cone is shown, elsewhere the cone of the order it has. The place has the thin ring of a picked monster, half as large, with a dot in the middle, as long as the turret is picked. While it waits, the turret looks that way.
- **HA-R19 How urgent it is.** Its distance is that of the monster in its cone that is nearest to the walls, as with a mortar.
- **HA-R20 The view of which ground turrets cover** counts the 10 tiles too.
- **HA-R21 Where its fire reaches nothing.** A place is refused when the cone toward it holds no ground outside that the turret could heat, walls and machine in the way counted as they stand at the click (ops). Beside the mouse stands "Its fire reaches nothing that way", the click shows the sign of any other impossible order, and the order it has stays. A monster further than 7 tiles away on that side is refused in the same words. With several picked, those that can take the order and the others keep theirs. An order that was possible is not looked at again when a wall goes up later.
- **For bots:** `{ type: 'turret.hold', tiles, place }`, `placeProblem(board, tile, place)`, `placeOf(board, tile)`; taken back with `turret.aim` and -1.

## The field of fire without hatching (2026-12-26)

The director decided: only what can be fired at is painted, with the white edge that fades inward; for what a wall hides nothing is drawn. This replaces the hatching of 2026-12-19, in both painters and wherever a field is shown.

- **FF-R1 Lone tiles.** *(Settled 2026-12-26 [ops]: a tile that a gun sees only through a gap is painted too. What is painted is exactly what can be fired at.)*

## The view rests while the machine drives (2026-12-25)

The director decided: in the light the picture rests on the ground and the machine rolls across it; in the dark, where the way has no end, the view goes along as before.

### Claude's choices (built this way, not approved yet)

- **VW-R1 C on the way** brings the view back and it goes along with the machine from there, until the player drags it or the machine stands at its goal. *(Ops' reading, for testing.)*
- **VW-R2 The blue arrow** at the edge points to a machine that is wholly off the screen, also when the player has dragged the view away from one that stands. It does not blink. At the end of a way the view stays where it is; C goes to the machine.
- **VW-R3 The edge of the map.** The map reaches 96 tiles beyond the first module. On a longer way the view stops at that edge, the ground slides again and the arrow stands.
- **VW-R4 When the dark falls on the way** the view goes along from where it is just then; it does not jump to the machine.
- **VW-R5 A mouse that stands still** points at whatever passes under it. With a tool held down nothing is drawn or wiped on what has merely passed.

## The view goes along in a fight on the road, and always glides (2026-12-26)

The director decided: in a fight on the road the view follows the base, provided that it does so smoothly, and it moves smoothly at all times. Ops gave the rules for the easing, for a machine out of the picture and for the player's pan. This changes VW-R1: a drag no longer ends the going along after C, only a machine out of the picture does. It is the picture alone; the rules and the hashes know nothing of it (`src/ui/viewMotion.ts`).

### Claude's choices (built this way, not approved yet)

- **VW-M1 Behind on the way.** While the view takes up speed the machine runs ahead of it, by a quarter of a tile at 1x and three tiles at 12x. It stays that far ahead and is made good when the machine stops, so it ends where it was before.
- **VW-M2 Start, stop, a turn of the way and a change of the game's speed** are eased like the beginning and the end of a raid.
- **VW-M3 The edge of the map.** The view brakes before it instead of hitting it, so it may come to rest up to half a tile short of it at 1x, and about five tiles at 12x.
- **VW-M4 Pause.** The picture stands still at once and goes on at the same speed. A glide after C runs in the pause too.
- **VW-M5 A machine that rolls into the picture by itself** in a raid is followed once it is whole in it, or its middle if it is too large for the window; one that the player drags into it, or zooms out to, at once.
- **VW-M6 C in a raid** centres the machine; the view still rests on the ground when the raid is over. C pressed before the raid holds until the machine arrives.
- **VW-M7 The jumps to an otter, to the place of a chip and to the generator** glide like C.
- **VW-M8 The glide** takes half a second. Dragging or zooming ends it where it is. The wheel itself still zooms in steps.

## Speed falls back only for the ticks (2026-12-25)

On a slow computer 6x fell to 3x although the rules took less than a fifth of the time: slow pictures bring many ticks into one frame, and 8 ms for all of them were soon over.

- **SP-R1 The share decides** *(for testing; in place of the 8 ms, three frames in a row, of raids-screen.md 1.7.5)*: over stretches of one second of real time, ticks that take more than half of it cost one step of speed. A pause begins a new stretch. The rest of 1.7.5 stays: one step at a time, a short line about it, never below 1x and never up again by itself.
- **Measured** (cloud container, Node 22; four bot games of 21 days, their raids cut short so that they last; 455,000 ticks each): 0.07 ms a tick on average, from the first day to the last. One tick in 5,500 takes more than 5 ms. A whole second of 6x is about 13 ms of work.
- **The first tick of a game** takes 20 to 60 ms, once: rooms and other maps are worked out before the engine has warmed up.
- **The two worst causes after that:** (1) the tick of a raid's alarm, 12 to 25 ms: the ways over the whole map were worked out twice in that one tick, once for where the monsters start (`hullField`) and once for where they go (`refreshOutField`). *Mended:* the first search ends at the line they start from, and while every wall is whole the second takes over its result. The alarm took 10 to 24 ms and takes 7 to 10 on the same machine; 24 bot games end with the same hashes as before. (2) Not mended: otters looking for work, 5 to 12 ms: when several choose in the same tick, each goes through all tasks, stocks and distances (`decide`, `theTable`). This is the most frequent one, more than a quarter of the ticks above 5 ms; clearing away memory is behind another fifth.

## How it ran, in the record file (2026-12-25)

When the director says that it stutters, the file they send says why (ops). What stands in it is in docs/ARCHITECTURE.md at `tools/howitran.ts`. Chosen by Claude, all for testing:

- **HR-R1 One number more than asked:** all our code together, with the panels and the sound. Without it a slow panel would look like the graphics card. And for the latest picture of each stretch what it took, so that a single hitch has a side too.
- **HR-R2 The side:** our code is named when it fills half of the time between two pictures, and then the largest part of it; else the graphics card: known where the browser tells its time (one picture in 30 is asked about), and a guess with a question mark where it does not. "Far apart" = more than 25 ms on the average, or 100 ms once.
- **HR-R3 The draw time can hold some of the card's:** a browser may let the page wait in a drawing call when the card is behind. "Our drawing code" with few draw calls is therefore a doubtful verdict.
- **HR-R4 In memory only,** and written into a record file (ops): the saves do not carry it, so a file tells of the game since the page was opened or a save was loaded. The last 20 stretches stay whole; among the older ones neighbours that ran alike are joined, so that a bad half minute keeps its line. No more than 240 lines.
- **HR-R5 Not counted:** the title page, the speed measurement, a record being watched, and time in which the page was out of sight.
- **HR-R6 The test builds always keep it.** Only a release build asks for the developer mode, which today is `#dev` behind the address; the option in the menu is still to come.

## Fuel makes the power, and one clock (14th file, 2026-12-26)

The rules are the director's (`docs/DECISIONS.md`, addendum 46). What stands here was needed to build them.

### Claude's readings (built this way, not approved yet)

- **GP-R1 The fuel choice** stands at "refined first" until the player changes it *[ops, for testing; until 2026-12-26 "raw only", with which a machine was lost in the dark with 150 refined aboard]*. Refined fuel aboard that the generator does not take, at tier 1 or with "raw only", does not count in the hours of fuel; only what is in the generator already does.
- **GP-R2 Hours of fuel** are counted as if the generator ran, also while it is stopped: the generator's own burn at anchor, that and the engine's while driving.
- **GP-R3 Urgent fuel.** At anchor the few hours at which refuelling comes before all else are counted with the generator's burn alone. An otter may be woken for it when the generator has stopped.
- **GP-R4 The notice** *(decided by the director, 2026-12-26: on the road the engine counts too; before, the generator's burn alone, driving or not)* counts what is in the generator and what can be brought to it: at anchor at the generator's burn alone, while the machine drives at that of the engine and the generator together. It comes again only after there were two hours more, like the other warnings. What it says of driving goes when the machine stands *(ops, for testing)*. In the dark it does not count the engine: there the hours of fuel against the hours to the light speak.
- **GP-R5 The fuel to have before the dark** is still counted for the dark days and the two hours of warning, now with the generator's burn on top of the engine's.
- **GP-R6 A stopped generator** *(approved by the director, 2026-12-26)* still counts with its full output for the size of raids, or stopping it would be a way to smaller ones.
- **GP-R7 The lever in a raid.** Turrets take aims by hand whatever the lever, as long as the machine is anchored; raising the lever does not clear them, and neither does leaving the anchor (RD-R4).
- **GP-R8 The dark during a raid** *(approved by the director, 2026-12-26)* still takes the monsters and ends the raid, as before. Addendum 46 says that nothing special happens then.
- **GP-R9 Raids at a bunker** keep out of the last 6 hours like all others: a call for help goes out 6 hours before the dark at the latest, no longer 2.
- **GP-R11 In a fight with the lever down** the screen shows only words about the fight; "the generator has stopped" is one of them now. The line at the top about leaving for the dark stands there too, for the clock runs on. Departing is free with the lever down (RD-R1). In a raid a stopped generator's lever does not call to be pulled *(Claude's reading, 2026-12-26)*: down, it asks to be raised while there is fuel aboard to bring; else it says that there is no power.
- **GP-R10 Lights.** With the lever up a turret's searchlight and pilot flame are lit while it has power for a target.

### Found while building

- **GP-F1 Bare ground no longer carries the machine.** The rig brings up 1 raw fuel an hour there and a tier 1 generator burns 2, so a machine that stands off a field loses 1 an hour.
- **GP-F2 One number is not whole:** the output per point of signal is 2.5 kW (25 before).
- **GP-F4 The start one day before the dark** came 200 pieces short instead of 20, more than the rig brings up in a day. It has 192 pieces and a fuel tank more now, so it is as short as it was *[for testing]*.
- **GP-F3 `CLAUDE.md` still speaks of two clocks** (real and colony). It is left as it is.

### What relied on the clock standing still in a fight, and what happens now

- *Needs:* armed otters get hungrier, more tired and exhausted, and may collapse in a long fight. Malnutrition of those who lie down goes on; with the lever down nobody is free to feed or carry them. Mood drifts and memories fade.
- *Healing* goes on for whoever lies in a bed.
- *Food:* crops grow, and wither while the lever holds their power; freezer racks warm up (5 hours); food spoils.
- *Work:* research and machines still rest with the lever down, for want of power and hands, and go on with it up. Stock targets are looked at as always.
- *Fuel* burns all through the fight. With the lever down nobody can refill.
- *The calendar:* dawn, its save, the warning, the notices and the dark itself can come in a raid. A call for help can run out in one. The base's signal goes on. The next raid is still counted from the end of the last.

## Music and sound (2026-12-26)

Ordered by the director on 2026-12-26: the seat for the music, the quiet after a battle, volumes apart, stand-ins made in code. Nothing in the simulation changes. Nobody who built it could hear it: levels, bands, peaks and seams are measured, how it sounds is open.

### Claude's choices (built this way, not approved yet)

- **MU-R1 All stand-ins are for testing:** thirteen layers made in code, their levels and fades, the root (47 Hz, the generator's own hum) and the beat (100 a minute). They are to be replaced or tuned once the director has heard them.
- **MU-R2 "Before a raid"** runs from the alarm to the first shot of either side, or until the monsters touch the hull. The same piece sounds from the alarm before the dark, two hours ahead, until the dark.
- **MU-R3 What does not wait for the 20 seconds:** an alarm, the fight, the dark, the end of a fight, the title. Only the return to the quiet piece waits.
- **MU-R4 The time after a battle** lasts 50 real seconds after the two of quiet, the return of the light 60. Then the quiet day.
- **MU-R5 The quiet after a battle.** The three rising notes that said "raid over" are gone, because hardly anything is to be heard: three or four dry ticks of cooling steel and faint embers, all noise without a pitch. (The rolling case is gone since 2026-12-26: its row of pure tones sounded like a modem [director].) The generator's hum sinks to under a third for these two seconds. Embers are heard when a flame turret burned in that raid; there is no thermite yet. Sounds of things that really happen meanwhile are still heard.
- **MU-R6 A long pause** is one of more than 20 seconds: the music goes down to a quarter of itself within six.
- **MU-R7 The title** has music from the first click or key anywhere on the page. The generator's hum is not heard there.
- **MU-R8 Volumes.** "Volume" stays and governs all of it. Below it are music (70 at first) and effects (100). With music at 0, or with the sound off, no layer runs.
- **MU-R9 When a run ends,** lost or won, the piece after a battle plays.
- **MU-R10 Places for sounds to come,** silent now: last rounds of a magazine, empty breech, reloading, a case that falls, a case trodden on. Every shot already asks for the falling case; the others wait for a rule that knows of magazines or of cases on the floor.

- **MU-R11 The music makes way** [ops: the siren stays in front, and nothing may hide what the player needs to hear]. Under the siren it is at two fifths and rises within a second and a half when the siren ends. When a structure falls, the hull is breached or an otter goes down it is at under a half for about a second.
- **MU-R12 Files later.** A layer is a voice made in code or a file. Two versions of one piece run in step if they are equally long, and a file is fetched by its address, so it can lie beside the page or inside it. A page opened straight from the disk may not fetch a file beside it: there it has to be built in. A stereo track of three minutes takes about 66 MB of memory once it is unpacked. What is used is listed in `docs/design/audio-sources.md`.
- **MU-R13 Small loudspeakers.** On the director's computer the game was silent though the browser played it: nearly all of the music lay below what its loudspeakers give back, and the default was very soft. The director compared three versions there and chose the middle one ("소리 확인 2", B) [director 2026-12-26]. Since then the deep of music and effects gets overtones between 240 and 1700 Hz, the music's middle is raised, every piece has a loudness of its own, and quiet effects (not the work of the day) are nearer to the loud ones. For testing, by Claude: under shots the music goes down to two fifths and comes back within a second and a half; a lone shot is a quarter louder than its recording and gives way as more sounds at once; the sliders are straight up to 70 and rise gently beyond, so that a setting turned up in an older file does not blare.

### Found while building

- The effects alone went past the limit when many guns and blasts sounded together: well past it with "volume" at 100, as before the music, and just barely at the 70 it starts with. Mended with a soft ceiling at the very end [ops]: what is louder than 0.8 of the limit is bent and stays below 0.98 of it; everything quieter passes unchanged.
- The short melodies that were left (the light returns, the run is lost, power comes on) are gone [ops 2026-12-26]: they are now air and steel like the rest.

### The first full set of effects (2026-12-26)

Ordered for the morning file: rough allowed, the director tunes the weapons by ear afterwards. All is made in code. Nobody who built it could hear it.

- **SF-R1 All voices, loudness, gaps and pitches** are for testing (`src/ui/sfx/table.ts`, `voices.ts`). For each weapon two other ways lie on the listening board; the game plays the first.
- **SF-R2 The order when much sounds at once** is ops': otter down, wall breaks, alarm, the player's click, weapons, work. Whatever is further back steps back for a moment, to between a third and three quarters. In a fight the click is up to twice as loud as in the quiet.
- **SF-R3 The horn** blows three times for a raid, 2.5 seconds apart, and then is silent although the lever is still up; before, a siren wailed for up to 12 seconds. The warning of the dark is the same horn from far off, twice.
- **SF-R4 The lever:** the hum falls away with the lamps for about two seconds and comes back about a fourth deeper for the fight.
- **SF-R5 One dry stroke** stands for a finished research, the notice before the dark, the light that is near, a call for rescue and an era that falls short.
- **SF-R6 Fast time.** From speed 6 shots come at a third of their density and softer; hits, building, mending, digging and machines are silent. Between 1 and 6 they thin a little.
- **SF-R7 Zoom.** Work is heard in full up to 18 tiles from top to bottom and not at all from 34; the hum grows a little with height.
- **SF-R8 A pause** also stops what is still ringing of shots and work. Clicks and signals go on.
- **SF-R9 No compressor any more** for the effects: it pumped and lifted the quiet. Only the soft ceiling is left. The hum keeps its place beside the other effects.
- **SF-R10 The rig** sounds like a piece of rock that breaks out; mending is a file and a wrench, taking down like building.

## Power while placing and in a raid (2026-12-25)

*(Since 2026-12-26 turrets draw nothing on standby and also fire with the lever up; see "Fuel makes the power, and one clock".)*

The director built turrets that could not fire and did not notice, and asked for a warning without words or numbers. With a turret in hand the turrets that would fire there light up, those left without power get a red light, and the bar beside the pointer shows it. In a raid with the lever down a slim bar at the lever shows the same of what really happens. This takes the place of "standby power is shown only while a turret is being placed" of 2026-12-23.

### Claude's choices (built this way, not approved yet)

- **PW-R1 The monsters that are supposed** stand as a raid stands: one that strikes the wall in hand, and the two rows of its crowd. Where a rock leaves no room they stand before the nearest wall that can be struck. A mortar can take part although it cannot hit what stands right at its own wall, for it reaches the second row.
- **PW-R2 Who gets the power** is decided by the turrets' own rule, run once on a copy of the base (`src/sim/battle/outlook.ts`). A test compares it with the first tick of a real raid. A turret keeps its power for a moment once it has it, so later in a fight others may be the ones without.
- **PW-R3 The bar.** Its frame is the output. Those that fire come first, then in red those that do not; a red block begins where the last filled one ends, so that one sees how much is missing. With very many turrets the whole bar shrinks.
- **PW-R4 A turret being moved** is shown like a new one, at its new place only. Plans count as if they stood; wrecks do not count.
- **PW-R5 The low click** comes when the turret in hand leaves one more without power, itself or another. It sounds once, and again only after a place where all fit or after another turret was placed.
- **PW-R6 At the lever** (a part of its own, `#load`, that can be moved elsewhere) the bar stands under the words, only in a raid with the lever down. While the machine still anchors it is empty *(since 2026-12-26; turrets draw no standby any more)*.
- **PW-R7 How many can fire together** [director, 2026-12-25 and 2026-12-26: a span with examples in the generator's card, and the span before and after while a turret is in hand] is counted as if every working turret had a target, the lever down (`src/ui/together.ts`). Who comes first depends in a raid on the targets. The least is what fires when those that need the most power are served first, the most when those that need the least are; both ends come from `givePower`. *The examples* [the rule is Claude's]: only sets to which no further turret could be added, so none is part of another; of each number of turrets the set that uses the most power; of more than three numbers the smallest, the middle and the largest. No examples when all can fire, when there is but one kind of turret, or in a fight, where the line says how many fire and how many wait for power. In the rows of the card the kinds that draw the most come first. The rows have the columns of home, the one thing home has not is the line of blocks under a row, one for each turret. In hand, plans count as if they stood, as in the bar; the card counts what stands. A turret being moved is counted before and after, so the number stays.
- **PW-R7a Who would fire before this wall** [director, 2026-12-26]. With the generator's card or the power on the map open and nothing in hand, the outer wall under the mouse asks: the turrets that would fire are lit blue, those that reach it but get no power have a red rim, the others stay as they are. The turrets' own rule answers it, run once on a copy with ordinary monsters before that wall (`firingBefore`, as for a turret in hand). *Claude's reading:* it counts the turrets that stand, not the plans; it is the moment in which the fight begins, so nobody holds on to power yet; in a real raid it still speaks of that wall and not of the fight.
- **PW-R7b The buttons by the clock keep their place** [Claude, 2026-12-26, to be confirmed]. A line that came at the start of the dark (how long one may stop), or the bar of the fight with the lever, pushed the speed buttons up by 15 to 17 pixels; a click on them at that moment met the line about the dark instead and opened its window, which in half a window lies over the generator. Now the lines stand above, then the date, and the speed buttons are the lowest row, as in RimWorld.

## Fighting on the move (2026-12-26)

Decided in `docs/DECISIONS.md`, addenda 46 and 47; the rules as they are built stand in `docs/design/raids-screen.md`, 1.5.8.

### Claude's choices (built this way, not approved yet)

- **RD-R1 Depart and the lever.** During a raid departing leaves the lever where it is. When the raid is over and the lever is still down, departing raises it as before (1.5.4 there).
- **RD-R2 A machine that ran dry in a raid** keeps its goal and says once that there is fuel again. It goes on at the player's order (the button to depart, or the same place again), or by itself once the raid is over; the 5 silent seconds are the player's to choose *[ops, for testing]*. Once the dark has begun it goes on by itself with the first piece, for the dark ends the raid. Anchor calls the way off; the lever no longer does.
- **RD-R3 The generator and the engine** *(approved by the director, 2026-12-26)* are two things. After running dry the machine can drive on as soon as fuel is in the store, while the generator, and with it every turret, waits for the player.
- **RD-R4 Orders by hand** at monsters and directions of flame turrets hold through folding, the road and lowering, and can be given in all of them. Before, leaving the anchor wiped them. A direction goes with the hull.
- **RD-R5 Most of the monsters in a blast** *(approved by the director, 2026-12-26)* means more than half of all that are there, seen or not. Half and half: the shell belongs to the hull.
- **RD-R6 The last step.** A machine that is told to stop still finishes its step from tile to tile while the anchor goes down. Shells in the air that belong to the ground pass with it; the otters shoot with their full accuracy already.
- **RD-R7 The silence is no longer than the anchor takes** *[ops, for testing]*. All turrets reload meanwhile, with a target or without, and fire at once when it is over; one that finds its target only later aims for its whole reload time as ever. They draw nothing for it, but with the generator stopped they do not reload *(Claude)*. A flame turret's rest runs on meanwhile.
- **RD-R8 On the screen.** The line on the steps stands in a turret's or an otter's card only while the machine drives, not for mortars and flame turrets, and for otters only in combat gear. During the silent seconds the turret's card and the lever say "Silent while the anchor moves". The button to depart is no longer dimmed in a fight.
- **RD-R9 The bots** still have the machine stand for a fight: with the lever they give the order to anchor.

## Large guns: the autocannon (2026-12-26)

Decided in `docs/DECISIONS.md`, addendum 49; the rules as they are built stand in `docs/design/raids-screen.md`, 1.4.10 to 1.4.12.

Its price and its research are decided for testing (addendum 50). Mending a wreck of it and clearing one away go by the same shares of its material as with every turret.

### Claude's readings (built this way, not approved yet)

- **LG-R1 The middle.** Range is counted from the middle of the block, and shots leave from there.
- **LG-R2 A block in the hull.** Tiles of the block may themselves be tiles of the outer wall; then the gun fires over that line as well.
- **LG-R3 Corners.** The tile where two outer walls meet, at an outer or an inner corner, belongs to both lines, so a block that touches or takes that tile fires over both.
- **LG-R4 Beyond the end of a line** the gun also sees the ground that lies straight on from it.
- **LG-R5 Eyes.** What a large gun sees, mortars may fire at, as with what any turret sees.
- **LG-R6 Shifting.** A gun may be moved by less than its own size onto a block that overlaps the old one.
- **LG-R7 With the mouse** on any tile of a block the gun in hand goes onto that block. A stroke with the button held down draws no large guns.
- **LG-R8 The bots.** `cannoneer` plays like `grower`, finds out about the autocannon right after tier 2 and plans it before more modules and rigs. The other bots do not build it.
- **LG-R9 A gun that is longer than wide** (2 by 3) needs a way to be turned, which is not built.
- **LG-R10 Reaching over a block.** Whoever stands beside the block of a large gun, standing or fallen, reaches the walls right behind it. Without that the corner of the hull could never be mended or raised behind a gun in the corner, for every place within two tiles of it is wall.
- **LG-R11 The tray of the workbench** holds 80 steel and 6 components as before, and as much as an autocannon takes while one is planned, ordered or being made there.
- **LG-R12 A store that is too full.** A bench is fed once all that a piece takes is aboard. When the racks have no room for what is still to come, otters who haul bring what is there into the tray already. Before, a full base never got 160 steel together: the first of it lay in the way of the rest, and the smelter stood still. It goes for everything that a plan waits for or that is ordered at a bench, so for mortars too, but not for refined fuel, which has tanks of its own.
- **LG-R13 Volume.** An autocannon off its wall has volume 25, as the other turrets: one trip of an otter, one floor tile.

### Found while building

- **LG-F1 *(mended 2026-12-26, `booth.test.ts`)* An otter that is walled in** on all four sides, by walls or furniture, cannot be got at by monsters, for they have no free tile to strike it from. A raid with nobody else left stands still then and ends by the net for stuck raids, with a fault in the log. That is older than the large guns, but a block of walls beside a firing step in a corner makes it easier to come by. It was seen in the lab only, which no longer builds such a base.

## Ammunition for the turrets (2026-12-26)

Decided in `docs/DECISIONS.md`, addenda 46 to 48 and 56: power is the condition to fire and ammunition is how long one can fire; one shot is one round; every turret holds a store of its own (basic turret 150, autocannon 450); otters load by hand, by themselves in a fight too; steel rounds feed basic turrets and autocannons, high-explosive shells (2 steel and fuel worth 6 a batch) feed mortars, flame turrets burn refined fuel; a batch of rounds takes ten minutes of the clock at most; a turret that has just been built is empty, the one the game starts with is full. The state and the reading for the screen are in `src/sim/battle/rounds.ts`, who loads in `loading.ts`, `mind.ts` and `work.ts`, all numbers in the config.

### For testing [ops, 2026-12-26]

- **AM-R1 The otters' guns need no ammunition** in this file. That is also the floor under everything: a base without steel can still defend itself a little.
- **AM-R2 Batches.** 2 steel make 100 rounds in 10 minutes, and that from the start of the game; 2 steel and 6 raw fuel, or 2 refined when there is not enough raw fuel aboard, make 5 shells in 20 minutes, with the mortar's research.
- **AM-R3 Stores.** 12 shells in a mortar; in a flame turret refined fuel for 60 seconds of burning.
- **AM-R4 One raised again from its wreck is empty too** (`ammo.newIsFull` turns that round for both). 200 rounds lie among the goods of the first morning.
- **AM-R5 Between raids** every turret that is not full calls for an otter: first of all hauling after the generator's fuel. *Ops asked for a bound of two thirds; measured on 45 raids saved at the alarm, each played four times, 80% were held with it, 93% with full stores and 95% without ammunition at all, for turrets that go into a raid with 100 rounds run dry [Claude, for testing].*
- **AM-R6 In a fight**, from the first monster that a turret has in reach or that goes for a wall, or once the lever is down, it calls under one third. The nearest otter that is free goes, one to a turret, and at most a third of those on their feet at a time, but always one. Whoever mends a wall goes only when nobody else can and nobody is loading *[ops, for testing]*.
- **AM-R19 Too little for all.** An empty turret comes before a half-full one. A third of a store is held back for every other turret that stands empty, and between raids for every one that is being built or raised, or for which all goods are aboard and its own by the line of plans; a plan that lacks something holds nothing. *(It was held for every plan, for ever if nothing was there to build it of. Held only from the first goods at the place on, the last new turret stood empty in the first raid in 13 of 48 bot games.)* So what is too little for all is shared out. An otter sent by the player brings all it can.
- **AM-R7 Loading** takes some seconds, from inside, on the floor beside the wall. The turret fires on meanwhile.
- **AM-R8 Without a round** a turret does not aim, draws no power and is silent.

### Claude's readings (built this way, not approved yet)

- **AM-R9 Three seconds** of loading; the rounds go in all at once at the end.
- **AM-R10 Who is not free in a raid**: whoever bleeds, helps, eats, sleeps, brings the generator its fuel, does something by the player's order, or was sent to a tile by the player. Whoever mends a wall or shoots at a monster of the player's choice goes only if nobody else can.
- **AM-R11 The right click** on a turret sends the otter to load it, in combat gear too, however little is missing; afterwards it goes back to its place. A plan on that tile comes before it, dents in the wall come after it.
- **AM-R17 The lever.** Whoever is loading when the lever moves or a raid begins or ends finishes that first. An order by the player breaks it off.
- **AM-R18 Where to put a turret.** What the screen says about who would fire before a wall takes every turret for loaded.
- **AM-R12 The way of the rounds.** A turret that is moved keeps them, one that is taken down gives them back, one whose wall falls loses them. One that is to be taken down gets no more.
- **AM-R13 Stock.** What is in the turrets counts for no stock target and not for the fuel of the generator.
- **AM-R14 Pieces.** Eight rounds take the room of one steel, a shell that of two. A piece of refined fuel gives a flame turret 6 seconds of burning; a piece that is begun is off the books.
- **AM-R20 First at the bench.** While a turret has a third of its store or less and too little is aboard for it, what it fires is made before all that plans and other orders want, and its steel is kept for it; only what is being mended comes before that, and a piece that is begun is finished first. Only what is ordered is made, and an order that is laid aside is not. At the same mark in the work table the bench comes before research, as before *[ops, for testing; 24 games each with the bounds zero and any, 18 with a half, told no difference that is more than chance]*.
- **AM-R21 Little left.** Between raids a turret under a third of its store, with something aboard for it, is loaded before all other work but what stands at the highest mark, by any otter that may haul. From the alarm until the fight begins or the lever goes down everybody goes who is up and may haul, and fills what is not full; nobody is woken for it. *(Until then it went on with the lever up while the turrets fired: every shot called an otter, and more than half of the crew's time went into loading.)* While the lever stays down after a raid, loading goes on as in the raid *[ops, for testing]*.
- **AM-R22 One turret, one otter.** A turret that an otter was told to load is left to it, also while it still eats or changes its clothes. When the turret falls or goes, the order is forgotten and what was brought is put down.
- **AM-R23 Without an order** nothing is made: of 36 games in which nobody ordered rounds none reached day 13, and a third were lost in the second raid. So a notice says it as soon as none are aboard, none are ordered and a turret has less than two thirds left *[ops, for testing]*.
- **AM-R24 Behind the walls.** What the turrets of a base fire is better off in a rack or tank inside the closed walls, for nobody goes to the open deck in a raid: it goes there first, and what lies outside is carried over between raids as the last kind of hauling, never back. Without room inside it stays where it is *[ops, for testing]*. *(In 11 of 20 bot raids turrets called while all rounds lay on the open deck.)*
- **AM-R15 The presets** start with 400 rounds and some shells beside their full turrets.
- **AM-R16 The bots** that plan a base keep half of what their turrets hold in stock, once they have a bench. They count planned turrets too, so shells are ordered together with the mortar, and their smith makes rounds before it does research while the stores lack more than lies aboard.

## Small windows (2026-12-25)

The director asked for panels that fit when the game has half a screen. Below 1280 pixels of width or 700 of height the panels take a second arrangement; from 1280x720 up nothing moves.

### Claude's choices (built this way, not approved yet)

- **SW-R1 The bar** takes two rows in a narrow window: time, signal, power and the speed buttons above, stocks and food below. In any window, when large numbers would push the buttons at its end out, names give way step by step; the mouse still says them.
- **SW-R2 One strip at the bottom:** groups over tools, then the drive button, the fuel and a smaller lever. Cards, orders and the arrows for driving stand above it.
- **SW-R3 In a low window** the cards step aside while one of their things is in hand; the tool put away, or a click on the group, brings them back.
- **SW-R4 The first list** shows as many lines as the column has room for; a click opens it whole beside the column.
- **SW-R5 The panel of a thing** folds up to its title by a click on it. For an otter that can be sent somewhere it starts folded, for the next click belongs to the base.
- **SW-R6 The view** is centred in the part that the panels leave free, and again when the window changes, unless the player has moved it.
- `tools/fit-check.mjs` looks at every panel in nine window sizes and both languages.

## The look in the game (2026-12-22)

The look of round 7 is approved (`docs/DECISIONS.md`); these are the places where the real game needed something the round did not show.

### Claude's choices (built this way, not approved yet)

Light:

- **LK-R1 Searchlights follow slowly.** A light swings after its gun at 0.5 radians a second (up to four times as fast in a fast game), apart from the barrel, never aims nearer than 3.2 tiles and opens a little close by, so that the crowd at the wall is lit and does not flicker. When power moves from one gun to another, the lights fade over a moment. A light that points onto the hull burns at 30%, and by day every one burns at 30%: at full strength it only left a pale spot on sunlit ground. A gun without a target has its light off. The light starts beyond the edge of the hull, never on the wall tops, and is narrower and a third weaker than before (guard's finding, 2026-12-23: patches as bright as day on three sides, a crown of beams on the wall).
- **LK-R2 Headlights.** On while the machine is not anchored and there is no daylight, and all through the dark era; off in a raid. There are two on each side of the machine; the two foremost burn and point the way it goes (LK-R49).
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
- **LK-R25 A shockwave** has no rules in the game: the otters' launcher was taken out on 2026-12-26 (director). Its picture is kept for the pulse emitter, and `tools/range` shows it: no flash and no light, a front of bent air and swept dust that reaches the end of its cone in 0.42 s, monsters that slide back 2 tiles as one when it meets them, and stand dazed for the 2 s: flat, slow, eyes dim. In the black of night its front has a faint grey of its own, or one would not see where it went.
- **LK-R26 Power lines** are dark cables. Only the last tile, at the foot of its gun, is lit: bright when the gun fires, quiet when it waits, dark without power; such a gun also hangs its head. A pulse runs along the whole line only while it is switched on. Lit all the way, a dozen lines were a web of orange over every room (guard's finding, 2026-12-23). The director saw it on the firing range and wants it so (2026-12-23); it takes the place of the orange lines of 2026-12-20 and 2026-12-21, which `LINE.along` in `deck.ts` would bring back. No line is brighter than the colour scheme gives every line. For the same reason the mortar lost its orange ring, which said no more than its status light does: it has power.
- **LK-R27 Searchlights.** Six can shine at once. With more guns than that a lamp keeps its place while its gun has a target, guns without a lit neighbour come first, and one lamp goes down over half a second before another comes up. Before, twelve lamps changed places from picture to picture, which was the largest flash of all.
- **LK-R7 Exhaust.** The machine leaves sooty smoke behind it while it drives. Its pipes are always at the left end; when it drives that way they blow the smoke out past the hull first, so that it never lies over the base.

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
- **LK-R32 Not in the rules yet**, but with a shape that waits for them: fiberwood rack, combat lever in its room (hospital bed and potato rack have their rules since build 3, stage 4). The bar of that lever goes over in 0.4 s; the lever of the panel stays as it is. What each of them needs from the rules is listed in `src/ui/look/models/README.md`.
- **LK-R33 Mushrooms as goods** are still the red ones with pale dots, while the chosen mushroom rack grows pale ones. The director has not been asked.
- **LK-R34 Weak lamps outside**: at night the rig and every otter that digs have one (director, 2026-12-23). They are for the eye only: they reveal nothing to the guns. Their strength and reach are Claude's: as weak as a lamp can be that still shows the drill, off by day and while the machine drives.
- **LK-R35 An otter that digs** stands a quarter of a tile further from the rock than the middle of its tile, or the drill would vanish in the stone; at a vein, which lies flush, it stands at the edge, and half a tile from the middle when it is sent onto it. On the way it has the drill on its back, and coming home its load in its paws.
- **LK-R38 The deck of several modules** is one hull: pods and jacks under every part where its side lies open, bumpers and lamps on every side and exhausts at the left end of the whole, a dark seam with clamps where two parts join.
- **LK-R39 A module that lies open** has a floor of plain steel plates instead of the floor of a room, and gets that floor when walls have closed it. By night it is dark, but goods, plans and otters on it can be told apart (ops, 2026-12-23): it takes a little of the light of the rooms beside it, three small hooded lamps stand on each open side until a wall takes their place, and an otter there has the weak lamp of those that dig (LK-R34). The hooded lamps do not light the ground outside; the lamp of an otter at the rim reaches a little beyond it. Their number and strength are Claude's.
- **LK-R40 A torn side**: wherever the rim of the closed part has neither a wall nor the wreck of one, stumps of wall, bent plates and cable ends lie along it. They go when a wall is built there, tile by tile. Nothing in the rules marks a side as torn.
- **LK-R43 A door that was torn down** has its own picture (ops, 2026-12-23): the sill, two stumps of the frame and the two teal leaves, one folded over the sill and one hanging bent from its post, with no stone. So it cannot be taken for the wreck of a wall. A door with nothing built beside it, as in the cut at the start, stands along the edge of its module.
- **LK-R41 Goods on the floor** are one pile to a tile, higher the more there are (ops, 2026-12-23): short pieces of steel beam in two layers, tins on trays, boulders, ore and shale in heaps. Each tile is turned and shifted a little, and what lies on top may reach over to the next one. Meals in bowls and mushrooms, and tiles with several kinds, still show bundles. Otters and monsters climb over the piles; the rules know nothing of it. A rack still shows a bundle for every 12.5 of volume (LK-R10).
- **LK-R42 A crop** stands in its rack from the moment it is sown; a tile that is only marked for one shows the plan of the rack. Otters walk through the racks, as the rules let them.
- **LK-R44 Which design is in the game** is said in one table, `src/ui/look/models/chosen.js`, a line for each thing. Chosen by the director on 2026-12-24: the pebble board that is a round steel dish. On 2026-12-25: the material rack is the same case as the freezer rack, only of the granite of the walls, and the bed keeps its skeleton, of square stone bars; the frame called "돌 3". A second frame, "돌 4", was drawn (`docs/art/bed-stone.png`); the director took it back on 2026-12-25 beside the game: it looks more cluttered. Wall, door, mushroom rack and fuel tank are being drawn anew; until then wall, door and mushroom rack stay as they were, and the tank is a plain stand-in: a grey cylinder with one dark slot in which the black level grows, from left to right, or from below upward when the tank is turned. The level follows what is in the tank within about a second, so that it does not jump.
- **LK-R45 Pastimes and posts** are seen from what the paws do, because from above a posture hardly shows. [director 2026-12-24: standing in working hours, sitting in free time.] Read as: talking, drinking and looking on are done standing while others work and sitting in free time; what the rules always do sitting (rifle, nap, pebbles) is sat down for at any hour; looking over the wall and patting the generator are always done standing. A pebble grows a little as it flies, or nobody would see that it does. At a board the two throw in turns, and each throw takes a pebble out of the dish. Table: `src/ui/look/pastimes.ts`.
- **LK-R46 A post is named on the way, too**: the card of an otter on its round says so while it walks. Of an otter that is only on its way to a pastime it says nothing of it.
- **LK-R47 The signs of the goods** in bars, lists and panels are small drawings of the real thing in two or three flat tones, each with an outline of its own (direction accepted by the director, 2026-12-24); what lies on the floor and in paws keeps the same colours. Each is one bold thing that its outline alone tells: steel a short piece of a beam, stone a boulder, shale a burning lump, ore a rock with large pieces of metal in it. Stone is a cool grey with dark gaps: under the warm lamps a brownish one was lost on the floor. It stays darker than steel, and shale is nearly black, or sunlight makes it grey stone. Other drawings to choose from are in `tools/signs/candidates.ts`, outside the game. Signs for items that are not in the game yet wait in `src/ui/laterSigns.ts`.
- **LK-R36 A mark "to be dug"** is a pickaxe over the tile, half transparent (director, 2026-12-24), pale with a dark edge, and fainter at night so that nothing dazzles. It lies on the rock itself, and on a group each tile has its own. A rock or vein that is clicked gets one outline round the whole group. Rock, ore and shale keep their colours in every scheme: the ground is nature's.
- **LK-R48 A slanting way** is a stair of straight and slanting steps in the rules. The picture shows the straight line between its ends at one speed, half a tile beside the stair at most; after a change of mind it is on the new line within a second. Everything on the ground goes with it: rocks, ruts, dust, monsters, the outline.
- **LK-R49 The machine never turns**; the pods under it do, half a circle in less than two seconds, and the belts run the way it goes. The ruts keep every bend for 15 tiles. Dust, smoke and the light of the headlights follow the way, too.
- **LK-R50 A rock the machine crushes** breaks into chips that stay on the ground and a short cloud of dust beside the hull; nothing of it falls on the deck.
- **LK-R51 A vein lies flush** in darkened earth, with only its rough upper faces showing (director, 2026-12-24: the machine drives over it). Under the deck neither veins nor shale are drawn.
- **LK-R52 The outline of the goal** has no tint where it overlaps the base, or everybody's work would lie under it for the last tiles of the way.
- **LK-R53 Pictures on the build buttons** are drawn from the same models as the things in the base, whole, in one even light, a gun turned a little to the side. The plain drawing keeps its flat pictures, and so does the module, which has no model of its own.
- **LK-R54 Doors** begin to swing when a walking otter is 1.1 tiles away and heads for them, so that nobody walks through the leaf. In the rules the door still opens only when the otter steps into it.
- **LK-R55 Components and refined fuel** are toothed wheels with a copper bush and dark fuel cans with a handle, a cross pressed into the sheet and a spout, whose amber is their only colour (no band round the body: the director dislikes decorative bands), the same in their signs, in piles, racks and paws, and in the refinery's tray, where orange drums lay before. Nobody has settled their piles yet: these are quiet first ones.
- **LK-R56 The refinery's pot** holds lumps of shale while it waits, not cut stalks: the rules refine shale.
- **LK-R57 The workbench's top** is a matt plate, darker than in the first pictures: under the lamps of a room it was the brightest thing there. At work only the magnifier gives light, and at the research bench only the screens; what the refinery stirs gives none.
- **LK-R58 Work at a device**: an otter works on the part at the workbench, looks and writes at the research bench. Only the smelter sheds chips as a piece is done, and a device that makes more than twelve pieces an hour is not heard for each of them.
- **LK-R59 The research panel** shows the same pictures as the build buttons. What is locked stands dim, with a drawn lock that is not.
- **LK-R60 A turret or mortar as goods** is the settled gun itself at two thirds of its size, its lamp dark: on the workbench it is put together in three steps (ring or box, body, gun) while the magnifier swings aside; an otter carries it before its chest. One gun is one piece on the floor, in a rack (a well of its own) and in paws. When it has reached its wall, the gun itself stands there without power and settles while the otter fixes it; the blue likeness is only for a place that still waits.
- **LK-R61 The jet.** The rules say four times a second that a flame turret burns; the picture is one steady jet of baked fire that follows its nozzle lazily, bends when the turret swings, and dies out when the word stops. It leaves small fires on the ground for a few seconds, which hurt nobody. It is seen to end where the heat ends (measured on pictures: 10.0 to 10.3 tiles for a reach of 10), and its light and the small fires follow. It is drawn narrower than the cone the rules burn in (30 degrees each side): a monster at the edge catches fire although the jet passes beside it.
- **LK-R62 A hot monster** shows its heat on its own body: the stone glows in its cracks, and from about 160 degrees on it carries flames, full ones from 600 on, where the rules let it burn. A shelled one glows through the gaps between its plates and burns smaller. No bar and no number.
- **LK-R63 The shelled monster** is a grey boulder of plates, larger and paler than the black splinters of the others. A shot that glances off throws a short spark and rings; a soft shell takes hits like stone.
- **LK-R64 Guns wake in time.** A gun is awake after at most four fifths of the time to its first shot, so that the flame turret, which needs a quarter of a second, does not burn while its lid is still shut.
- **LK-R65 The plain drawing** shows the jet as flat tongues and a hot monster with a warm glow under it.

Speed:

- **LK-R13 Pixels.** The 3D picture has at most 2.1 million pixels in high quality, 1.1 million in low and 0.65 million in light, and is stretched to the window beyond that. Panels and text stay sharp.
- **LK-R66 The light picture** (director, 2026-12-25: the visuals may be cut, the way it plays may not) is the same picture with less work for every point of it. Gone are: the shadows of searchlights and blasts, the shimmer of hot air, two thirds of the motes. Simpler are: the gloss of metal, the contact shadow, the edges of fire and smoke. The sun's shadow is drawn with every second picture. Everything that tells the player something stays.
- **LK-R67 Its size follows the computer.** When fewer than 45 pictures a second come for a second and a half, the 3D picture loses a fifth of its points, three times at most, down to half; it grows back after 20 good seconds, and later each time that was too much. Panels, marks and text keep their size. If the script is what takes the time, nothing changes. *[Claude, for testing]*
- **LK-R68 A page for weak computers** (`node tools/build.mjs light`) starts in the light picture whatever another page has stored, and keeps its own choice of picture.
- **LK-R69 Where fuel is seen in the world** [director, 2026-12-26: colour where there is fuel, black where there is none; it was the other way round]. *The tank's window* is a black hollow when empty. The fuel in it is a thick liquid behind glass, dark amber, deep at the rims and clearer towards the middle, with a lighter edge where it ends; one faint gleam runs over fuel and emptiness alike [ops, 2026-12-26]. *The generator's bunkers* keep their lumps of shale, and their bare floor is a dark hollow [ops, 2026-12-26, a trial]. *Claude's choices:* the fuel takes nearly all its colour from a trace of light of its own, so that it is the same amber by day and on a deck without a lamp, never the red that the light of the night makes of it; the lumps are a touch lighter than they were, to be told from the hollow at night. The plain drawing of the tank and the refinery had it the right way round already; the rig shows no fuel.
- **LK-R20 A lost graphics card.** After the second loss within five minutes the plain drawing takes over and says so. The player's choice in the options stays; one click there, or the next start, brings the full picture back.
- **LK-R14 Measure speed** plays ten seconds six times: light, the plain drawing, low, high, high from far away (60 monsters each), and high with 200.
