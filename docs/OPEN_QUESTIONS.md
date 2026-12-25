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

## Build 3, stage 1: materials and research (2026-12-24)

Built from the order for build 3, stage 1, and the director's decisions up to addendum 27. The numbers of the three
machines are those of `docs/design/power-research-craft-skills.md`, 6 to 8.

### Claude's choices (built this way, not approved yet, all [Claude, for testing])

- **B3-R1 One place at each machine.** The design gives the workbench two slots. It has one, like the smelter; a second bench does the same, and no window for slots is needed.
- **B3-R2 No orders at the workbench.** Only the stock target of the product, as at the smelter and the stove (addendum 10). Turrets and mortars are made here too since addendum 30 (B3-R18 and after).
- **B3-R3 Starting targets.** 6 components (one mortar), 100 refined fuel. The number goes up to 999, for components by 1 and 5, for steel and refined fuel by 10 and 50; the steps stand with the product in the config.
- **B3-R4 Steel of the plans.** The workbench takes only steel that no plan still lacks, and says "plans need the steel first" when nothing else is left. What lies in its tray goes to the plans too; a piece that is begun waits there, and its work is not lost. The one exception: when a plan waits for components, the steel for just these is the workbench's.
- **B3-R5 Which fuel first.** Otters carry shale first and refined fuel when there is no whole load of shale left; one trip brings one kind. In the store shale burns first. So the better fuel is what remains for the end.
- **B3-R6 What the refinery takes.** Shale from tanks and floor, never from the generator, and it does not ask whether the dark era needs it: two shale become worth three, so refining never costs hours. What waits in its trays counts in the fuel line and can be fetched from there, also while an otter works at it. Shale is brought to it in loads of 25 or more, like all fuel, and on the day before the dark none is brought to a refinery that would be out of reach on the road.
- **B3-R7 Choosing a project.** A click on a row starts it now; the one before it is next in line. The small button lines a project up, or takes it out again. The design said that the next one never starts by itself; the order for this stage says that it does when the player has lined it up.
- **B3-R8 Hours of the bench.** Research is work of the day like the smelter's: it stops at the end of the shift, and an otter gets up after two hours to choose again.
- **B3-R9 The research room** (a quarter faster) is not built.
- **B3-R10 Which machine first.** Between machines that make different goods an otter takes the one whose stock is furthest below its target, then the nearest. What a plan waits for comes before both. "No limit" counts as the target the product had at first. Without this a smelter with ore beside it keeps everybody from the workbench for good.
- **B3-R15 A piece begun counts as made** for the stock target, also in a machine that is switched off, as at the smelter before. For a plan it does not: another bench makes the piece. When the first is switched on again it finishes its own, so there can be one more than the target.
- **B3-R16 Plans before targets.** What a plan waits for is made whatever the target is, 0 included; the machine then rests again. This holds for every product. It looks back as far as the recipes go: with the target of steel at 0 the smelter also makes the steel for a planned turret and for a mortar's components. *(Until addendum 30 it looked one step back only.)*
- **B3-R17 "All who may do this are at other work"** is said of the research bench when at least one otter who may research is on duty and every one of those on duty has something else to do. While one of them eats or strolls, and at night, it says that no otter is at it.
- **B3-R11 Who researches at the start.** The otter whose first mark is crafting also has a normal mark in research; the two others only help out there.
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
- **B3-R27 A mortar that is begun keeps its components.** Plans may take the steel out of the bench's tray, as before, but not what only the bench itself can make. Without this a freezer rack could take a component out of a half-made mortar, and the bench would wait forever for one that nobody could make.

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

- **B3-R28 Fire.** The flame warms by 900 degrees a second at heat capacity 1, everything loses nine tenths of its heat in a second at heat capacity 1, and nothing gets hotter than 1000. So a flame that stays on something brings it close to 1000 degrees: a bare one in about three seconds, a shelled one in about ten.
- **B3-R29 Burning.** From 600 degrees on 20 health a second, whatever the shell. A bare monster is dead after three to four seconds in the fire, a shelled one soft after about seven. A death by burning counts for the flame turret.
- **B3-R30 The cone** is 30 degrees to each side of the nearest monster. Everything in it that the turret sees gets the same heat, near or far, one behind the other or not. Monsters do not shield each other.
- **B3-R31 Penetration.** Otters as the basic turret (25), mortar 40. A cold shell of 45 lets 23% of a basic turret's shot through and 47% of a mortar's; a soft one 92% and 98%.
- **B3-R32 The shelled monster** has 80 health, 1.6 times that of an ordinary one, not twice: with 100 and the room of 2.5 the fast builder below held the second raid in only 45 of 60 games. Speed and strikes are the same.
- **B3-R33 The mix.** From the second raid on one in eight, each taking the room of three. A raid that would have 30 ordinary monsters has 21 and 3 with a shell. The formula for the size is untouched.
- **B3-R34 Making it.** 90 s at the bench. It needs the refinery's research because of its fuel, and none of its own. Its plan makes the refinery refine what is missing.
- **B3-R35 The generator leaves refined fuel alone that a planned flame turret waits for**, unless the machine would soon stand still or the player orders filling. Without this a half-empty generator took it all and the plan waited forever. For a flame turret made for stock it is not kept back.
- **B3-R36 The third start.** One module, day 3 at 10:00, the alarm after half a minute, the first strike half a minute later. 34 ordinary and 6 shelled monsters. The flame turrets stand on two corners across from each other, so that every side has one. The lever alone holds it in 5 of 12 games; with basic turrets in place of the two it never does.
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

**Places that still assume the old rhythm** (light 8 days, dark 2, raids every one to three). The rules themselves read all of it from the config.
- Texts: the first screen says "every few days" and stays right. The first raid "on the evening of day 2" is written out in two texts (`intro.1`, `guide.turret`), in both languages.
- Starts: `lastDay` begins at hour 175 and its raid comes at hours 178 to 186, both counted by hand from a dark era at hour 192.
- Bots: the usual ones buy and store for a dark era that comes on day 9 (500 shale, a module no later than three days before). A game of self-play ends after 12 days, unless `days=` is given; one with a dark era on day 25 needs `days=` or a larger limit.
- Tests: the length of light and dark is pinned in `journey.test.ts`, in one place. The rest derives it.
- Browser walk: two checks name "day 8, 22:xx" and "day 9, 06:00" for the saves around the dark.
- Design: `raids-screen.md` 1.10.5 ("because raids come every two days") and `body-rooms-care.md` ("Raids come every 1 to 3 days here"), where the length of a hospital stay was weighed against it. Research of 16 to 48 hours a project was planned for a first dark era on day 9.

### Corner turrets, no stock targets, mushroom racks (addendum 34; built this way, not approved yet, all [Claude, for testing])

- **B3-R38 Who looks out through a corner:** whoever stands on top of a wall, so turrets, the cone of the flame turret and the sight a mortar shares. Otters on firing steps look from the outer walls they touch, so they see the inside as well; it changes nothing for them. Two walls that touch only at their corner still leave no gap for anyone on the floor.
- **B3-R39 Targets of the starts.** The new game and the big raid have none. The start on the last day comes with a kitchen at work and keeps its target of 6 simple meals; components are 0 there too, since it has no workbench.
- **B3-R40 A stove without a target rests** ("nothing to make now"), also when it has no mushrooms: lacking something is only said of a machine that is to make something.
- **B3-R41 The step "food" in the list of first things** is done when there are a stove, a mushroom rack and a target for some dish. Its line now also asks for the target.
- **B3-R42 Signs of materials.** All goods in the top bar open their description, food included; a price in a card does the same and leaves the card alone. For steel, components, refined fuel and meals the block of the target stands under it, as it did for steel before.
- **B3-R43 Mushroom racks** are planned, supplied, built and taken down like other racks. Two stone come back of five. A rack that is to be taken down is no longer sown or harvested, and its crop is lost with it. Goods that lay on the tile stay there.

### Fronts of machines (addendum 34; built this way, not approved yet, all [Claude, for testing])

- **B3-R44 Two machines never share the place before them.** The one whose otter comes second would stand idle without the player seeing why.
- **B3-R45 Which tile it is.** Workbench, research bench and stove are worked at from a long side: seen from the otter that stands there, it is the tile before the right half. Smelter and refinery are worked at from a narrow end, where their models have the tray. Workbench, research bench, smelter and refinery begin with it below them, the stove with it to its right; R turns them clockwise.
- **B3-R46 A blocked front** can only come from outside the plans, since none may cover it: nobody gets there, or somebody who is down lies on it. Then the machine says "no way to get there". An otter that only passes its time there makes room.
- **B3-R47 What is shown.** Two feet in a dashed frame. With something in hand that takes floor, the places of all machines standing and planned show in blue; of the combat rack's eight, those in a wall are left out and those under furniture are faint.
- **B3-R48 Turning a machine on its place** is an order to move it, as it was with a bed.

**Measured after addendum 34** (60 games each, seeds 1 to 60, to the end of the second raid; raid sizes untouched)

| Player | First raid held (day 2.0, 14 monsters) | Second raid held (day 6.5 on average, 24 bodies) | Lost in the second: walls / turrets / otters down | Second raid without a wall or turret lost |
|---|---|---|---|---|
| (a) adds no turret | 60 of 60 | 0 of 60 | 4.8 / 0 / 3.0 | 0 |
| (b) turrets as fast as the bench allows, 8.6 by then | 60 of 60 | 58 of 60 | 2.1 / 0.8 / 0.4 | 6 |
| (c) builds on evenly, 5.0 turrets, never sets a target | 60 of 60 | 48 of 60 | 3.0 / 0.8 / 1.4 | 1 |

- **Against the runs before** (b held 58, with 2.1 / 0.8 / 0.5) this is no difference. The bots were given a new layout because of the fronts and keep six components in stock, so the two runs differ in more than the corner turrets.
- **Without any target nobody starves and nothing gets stuck.** In (c) no otter was at hunger 0. In three longer games without raids and dark eras (measured before the work tiles of smelter and refinery went to their narrow end), to day 17, the preserved meals were gone on day 7.5 to 8.3, then the otters ate raw mushrooms. An otter reached hunger 0 for the first time on day 10 to 17, and nobody went down.
- **The 29 preserved meals alone,** with no mushrooms at all, last until day 9.7. All three otters are down two days later.

### In the design, not in stage 1

- **The switch for automatic refilling** (`power-research-craft-skills.md`, 4-5). Without it the generator is filled before the refinery gets anything: in the independent review a nearly empty generator took 223 of 240 shale first. Nothing is lost by it, but whoever wants to refine first cannot hold the shale back.
- The research room, a quarter faster (8-14).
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
- **B2-R20 Undo** takes back the last thing placed, one stroke of the mouse as one: button in the bar and Ctrl+Z. It goes back one step, not further. What is finished stays.
- **B2-R21 Drawing with the mouse.** Everything that takes one tile is drawn with the button held down. With such a tool in hand the view moves with the middle or the right button, or with the space bar held down.
- **B2-R22 Room lights** sink to 40% of their light as home power runs short; the director chose 35–40%.
- **B2-R23 Home power** below 100% stands as a chip on the left, red while a freezer rack with food in it is without power. A machine that would get no power counts in it even while nobody is there. What each part draws, and what is left for machines while driving, opens under "Power" at the top.
- **B2-R24 Faces.** An otter's eyes show how it is: warning, tired, happy or calm. "Happy" begins above a mood of 50, "tired" below rest 15 (where its mood calls it sleepy) or from half exhaustion on.
- **B2-R25 Products on the floor [Claude, for testing].** "Beside the machine" are the tiles that touch it with a whole side; diagonal ones do not count. Only bare floor takes products: no racks, no place an otter needs to reach a machine, a bed or a gear rack, no tile that a plan will close. A lot of 25 lies on one tile. The tray fills only when no tile has room for a whole lot. When the otter leaves or the machine stops, what is left is put down as well.
- **B2-R26 Alarms [Claude, for testing].** A nearly empty generator: below 5 hours, until there are 6. After a raid the lasting word about broken outer walls takes the place of the notice that they fell. "Locked in" is told when locked doors alone keep an otter from every bed, from all food, or from all the work it may do; it takes the place of the word about the gear rack. For work the machines, plans, crop tiles and, for carriers, racks count. Fuel that will not last until the light is told by the red line at the top, not by an alarm: below 48 hours within a day of the dark, until there are 50.
- **B2-R27 Log [Claude, for testing].** Opened with J or its button; it stops the clock like every window. Spoiled food of the same hour is one line. It is written by the screen, so it is no part of the world or of a record.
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
- **B2-R33 The power bar beside a turret in hand [director; its look Claude, for testing].** Hatched: what all turrets draw standing by, planned ones and the one in hand included. Blocks: one for each basic turret that could fire at once. A block that the turret costs is broken in two, with one low click. The top of the screen says nothing about turret power in a fight: neither the standby draw nor how many turrets are on. The bar is there only over a place that can take the turret. While the button that placed one is held it speaks of that one; then it is gone until the mouse is on the next such place.
- **B2-R34 The number of shale at the top [Claude, for testing]** counts racks, floor, paws and trays: what can still go into the generator. What is in the generator stands beside it, and the line about the dark names both in hours.
- **B2-R35 Things that lie over each other [director; the order as in RimWorld].** An otter in a bed is clicked anywhere on the bed. Another click on the same place picks the next one below: otters, then the furniture, turret, wall, plan or crop, then the floor with its room, then the top again. *[Claude, for testing]:* so furniture in a room no longer closes with a second click; Esc, the right button and the cross close as before. Where only one thing is, a second click still closes it. A bed with an otter in it is dragged only once the bed itself is picked. An otter that is called to fight is still sent by a click wherever nobody is.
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
- **B2-R54 For sale from the start.** Bed 10 steel, combat rack 25 steel with the gear for its four places, collector 20 steel *(gone since 2026-12-24)*. The last combat rack still cannot be taken down; beds and the collector can.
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
- **B2-R69 Who goes out to dig.** An otter goes out for stone or ore when a plan aboard waits for it, when the racks have room for a full load beyond those of the otters that dig for it already, or when there is less than one load of it aboard. Before, room for a single piece sent all three, and up to 390 pieces ended on the floor. *The third case is for the new start:* the 400 stone fill the first racks (B2-R66), so the step "Have ore dug outside" would have been marked and nobody would have gone. Now one otter brings one load, onto the floor if need be, and the next goes when that is used. Rock marked on day 1 still waits while there is stone enough and no room for more; nothing on the screen says so.
- **B2-R70 Smaller edges after the review.** An order to help one that lies outside, with no bed free, brings it behind the hull, as the crew does by itself. Calling off the repair of a fallen wall calls off its turret too, and the steel for it is free again. Escape in the middle of a marking drag drops it.
- **B2-R71 The rig pumps 2 shale an hour [ops, for testing],** 6 on a field (before: 5 and 15). When it has had no room for an hour of the working day it now has the same yellow line at the edge of the screen as the smelter; its lamp and its panel said so before. All figures of B2-R50 are from the old pace. "Alive after day 25" varies by about 20 points over 24 games, so differences smaller than that say nothing.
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
- **B1-R24 Whose goods come first.** Rule 8.11 of `docs/design/work-goods-building.md`: plans that what lies free is enough for, the nearest first, then the others. Added by Claude: among the others the one short of the fewest pieces is first, so that a turret planned after a drill gets the next steel; repairs come before all, and steel is brought to a broken turret while the wall under it is still being repaired; otherwise a drill for 120 steel would take the last pieces.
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
- **FP-R31 The power bar.** *(Changed 2026-12-23, see B2-R33.)* The standby draw against the output shows all the time, "turrets on" only in a raid with the lever down.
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
