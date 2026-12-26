# Answered questions

Entries of `docs/OPEN_QUESTIONS.md` that a later decision has answered, replaced or withdrawn, moved here
word for word on 2026-12-27 and later, with their ids and under the headings they stood under. The line above
each names the entry of `docs/DECISIONS.md` that settled it. They are records, not rules: what holds today
stands in `docs/DECISIONS.md` and `docs/design/`.

## Base grid, paths and rooms (heritage port steps 2-3, 2026-12-19)

*Settled by DECISIONS, 2026-12-20 — base grid answers; walking directions: the later entry of 2026-12-20:*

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

## Build 3, stage 4: skills and food (2026-12-25)

### Claude's choices (built this way, not approved yet, all [Claude, for testing])

*Settled by DECISIONS, 2026-12-25 (addendum 40): wounds and care:*

- B3-F25 and B3-F26 (Medicine and the pace of rest in these beds) are gone with the trial.

## Build 3, stage 2: a growing base (2026-12-25)

### Claude's choices (built this way, not approved yet, all [Claude, for testing])

*Settled by DECISIONS, 2026-12-25 (addendum 37): design C, a second stage on the same shaft:*

- **B3-G20 Nobody has chosen the look of tier 2.** Until then the generator looks as it does at tier 1.

*Settled by DECISIONS, 2026-12-25 (addendum 40): the research stays at 48 hours:*

- **B3-G25 When tier 2 comes** [measured 2026-12-25 after stages 2 to 4 were merged; it replaces an earlier measurement; Claude proposes to keep 48 hours, nothing is changed]. The aim is days 11 to 13. The bot `grower`, which has the refinery researched first, seeds 1 to 20 to the end of day 15, calendar day of tier 2 in the middle of the games: 48 hours of research, as it is now: day 10 (10 to 12, all 20 games); 72 hours: day 12 (11 to 14, all 20); 96 hours: day 14 (13 to 15, 18 of 20). *(Answered since: 48 hours stay. DECISIONS, addendum 40.)*
  - *Power runs short at the third raid, on day 11 or 12.* At tier 1 the generator feeds three to five turrets at once, by what else runs and what they are. The first turret with a target and no power is seen on day 5 to 7, in the second raid, in 7 of 20 games and one turret only. In the third raid it is 16 of the 19 games still at tier 1 with 72 hours (one turret, at most three). The bot `sensible`, which never upgrades and buys turrets instead, lacks power in the third raid in 19 of 19 games, for 4 of its 10 turrets in the middle, and in the fourth, day 14 or 15, for 5 of 13. With 48 hours 17 of 20 games have tier 2 before the third raid, with 72 hours 1 of 20, with 96 none. No turret lacked power in any raid at tier 2.
  - *Tier 2 before everything else*, seeds 1 to 12, bench ordered on the morning of day 2 and standing that noon, 48 hours: with one researcher day 9 (8 to 9); with two, one by day and one by night, day 8 (8 to 9); and when nothing at all is bought until the goods lie ready and the third otter makes the components meanwhile, day 7 (11 of 12 games, the other one was lost before). With two researchers 72 hours give day 9 and 96 hours day 10.
  - *What it costs*, against the bot that has the refinery first: the refinery stands on day 10 instead of day 5; the mortar is researched on day 11, where `sensible` has it researched on day 5 and standing on day 8; five turrets instead of six on day 6 (three when nothing is bought). The third module does not come sooner for it: day 15 in the middle against day 14, since steel is short by then. Lost by day 15: 0 of 12 with one researcher, 3 of 12 with two, 3 of 12 when nothing is bought, 3 of 20 for the usual order; too few games to tell these apart.
  - *What holds it up.* First the research, 2.8 days with two researchers and 4.1 with one; then the 12 components, about 2 days more, because the same otter makes them after the research; then the work on the generator, over half a day. The components came last in every game except where they are made beforehand; the 60 steel alone held it up in one game only. (Components take 36 steel more.)

*Settled by DECISIONS, 2026-12-25 and 26 (addendum 41): the smelter is not made twice as fast:*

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

*Settled by DECISIONS, 2026-12-25 and 26 (addendum 41): the pace is matched to mining only later in the game:*

- **B3-G29 Mining against smelting over 20 days** [measured 2026-12-25 on 15159a9, 134 bot games; nothing is changed; Claude proposes to leave it]. The director asked whether the smelter's pace should follow the mining, with the first 8 days as they are. *(Answered since: the smelter is not made twice as fast; its pace is matched to mining only later in the game. DECISIONS, addendum 41.)*
  - *Experience in mining rises as written:* 100 points for every hour of digging, on veins, the lode and rocks, times the talent. It is slow because a miner digs about 4 hours a day; the smith works 8. The fixed three otters, evening of day 5 / 10 / 15 / 20: miner without a talent 5.2 / 5.3 / 5.6 / 5.7, with passion 5.4 / 5.6 / 6.1 / 6.4, as a genius 5.9 / 6.2 / 7.1 / 7.5; smith 5.1 / 5.6 / 6.0 / 6.4, 5.2 / 6.2 / 6.9 / 7.6, 5.5 / 7.1 / 8.3 / 9.2.
  - *Ore in an hour of work*, bot `sensible`, no talent, days 1-5 / 6-10 / 11-15 / 16-20: dug, with the ways and the carrying, 10.3 / 10.4 / 11.7 / 11.4; eaten at the smelter, with the carrying, 6.5 / 8.7 / 9.2 / 9.4. At the vein itself about 13, on rich ore about 22. So an hour of mining feeds about 1.2 hours of smelting from day 6 on, and the smith catches up. At the end of each dark era this bot has no ore left.
  - *Two ways to match them*, for the smelter alone, by the crafting level of the otter at it. A: from level 6 on 1.25, 1.5, 1.75, 2 times. B: 1.5 times from level 7 on. Steel by the evening of day 8 / 15 / 20 with passion: 204 / 668 / 1050 as it is, A 204 / 714 / 1130, B 204 / 668 / 1084; as a genius 209 / 711 / 1117, 221 / 835 / 1239, 209 / 819 / 1185. Nobody starts at level 7, so B leaves the first days alone for any otters.
  - *Limits:* the bot stops buying turrets at 11 and has 670 to 900 steel to spare on day 20, and it digs only while it has less than 240 ore.

## Build 3, stage 1: materials and research (2026-12-24)

### Claude's choices (built this way, not approved yet, all [Claude, for testing])

*Settled by DECISIONS, 2026-12-25 (addendum 37): what a machine makes is ordered in one of three ways:*

- **B3-R2 No orders at the workbench.** Only the stock target of the product, as at the smelter and the stove (addendum 10). Turrets and mortars are made here too since addendum 30 (B3-R18 and after). *(Over since 2026-12-25, addendum 37: see B3-R44 and after.)*

*Settled by DECISIONS, 2026-12-25 (addendum 40): plans are a queue, what was ordered first gets the goods first:*

- **B3-R4 Steel of the plans.** The workbench takes only steel that no plan still lacks, and says "plans need the steel first" when nothing else is left. What lies in its tray goes to the plans too; a piece that is begun waits there, and its work is not lost. The one exception: when a plan waits for components, the steel for just these is the workbench's. *(Changed 2026-12-25, see B2-R100 and B2-R105: a piece that is begun gives nothing back, and whoever is planned first gets its goods first.)*

*Settled by DECISIONS, 2026-12-24 (addendum 30): the bonus of the research room comes in stage 2 of build 3 (built, B3-G14):*

- **B3-R9 The research room** (a quarter faster) is not built.

### Turrets from the workbench, and the new start (addendum 30; built this way, not approved yet, all [Claude, for testing])

*Settled by DECISIONS, 2026-12-26 (addendum 44): the early raids:*

**Proposal:** leave bench and raid as they are. The first raid shows what one turret can do, the second asks for more. **To ask after play:** is a first raid without a scratch right for somebody who has built four turrets by then? *(Answered since: early on the otters, the one turret of the start and the walls hold a raid. DECISIONS, addendum 44.)*

### Raids every four days, the shelled monster and the flame turret (addenda 32 and 33; built this way, not approved yet, all [Claude, for testing])

*Settled by DECISIONS, 2026-12-26 (addendum 44): the early raids:*

**To ask after play:** should a player who adds no turret fall at the second raid in every game? If not, the smallest change is the growth of the raid with time (the signal), not the interval. *(Answered since: early on the otters, the one turret of the start and the walls hold a raid. DECISIONS, addendum 44.)*

## Build 3, stage 3: defence (2026-12-25)

### Claude's choices (built this way, not approved yet, all [Claude, for testing])

*Settled by DECISIONS, 2026-12-26 (addendum 48): the shockwave launcher and its charge go, for now:*

- **B3-D8 to B3-D13 The shockwave launcher:** gone, the director took it out of the game on 2026-12-26 (`docs/design/raids-screen.md`, 3.4).

## Build 2: the otters' day (2026-12-22)

### Claude's choices (built this way, not approved yet)

*Settled by DECISIONS, 2026-12-23 (addendum 18): a new start, two modules with almost nothing built:*

- **B2-R4 Start places** of the stove, the freezer rack and the six mushroom tiles; the second start has food as well.

*Settled by DECISIONS, 2026-12-23 (addendum 18): a new start; beds can be bought:*

- **B2-R5 No beds for sale.** New beds come in build 4 (`docs/design/body-rooms-care.md`, 8.7), so the three beds of the start can only be moved; they cannot be taken down either, because none could be bought back. Moving beds or the stove behind walls and a door is how a bedroom or a kitchen is made. *(Changed 2026-12-23: the new start has none of these, so beds, the combat rack and the collector can be bought, see B2-R54.)*

*Settled by DECISIONS, 2026-12-25 (addendum 38): the bar counts what each turret draws in firing; 2026-12-26 (addendum 46): nothing is drawn on standby:*

- **B2-R33 The power bar beside a turret in hand [director; its look Claude, for testing].** *(Standby is gone since 2026-12-26. Changed 2026-12-25, see "Power while placing and in a raid".)* Hatched: what all turrets draw standing by, planned ones and the one in hand included. Blocks: one for each basic turret that could fire at once. A block that the turret costs is broken in two, with one low click. The top of the screen says nothing about turret power in a fight: neither the standby draw nor how many turrets are on. The bar is there only over a place that can take the turret. While the button that placed one is held it speaks of that one; then it is gone until the mouse is on the next such place.

*Settled by DECISIONS, 2026-12-23 (addendum 15): mining goes outside, the trial of addendum 14 ends:*

- **B2-R36 The drill digs stone [trial, director 2026-12-23].** *(Over since 2026-12-23, see B2-R46.)* Ore, shale or stone, whichever the player chose, and nothing else until they choose again; stone comes twice as fast. *[Claude, for testing]:* stone has no stock target, like ore and shale, and the collector goes on stopping at its own limit of stone aboard, whoever dug it.

*Settled by DECISIONS, 2026-12-23 (addendum 15): mining goes outside, the trial of addendum 14 ends:*

- **B2-R37 The drill is one tile and costs 40 steel [trial, director 2026-12-23]** *(Over since 2026-12-23, see B2-R46.)* (before: two tiles, 120). Power, its otter and "only while anchored" are as before. With fewer tiles beside it less can be put down there; the tray is as big as before.

*Settled by DECISIONS, 2026-12-23 (addendum 18): the line of the first steps about digging ore outside stays as it is:*

- **B2-R49 The first steps.** The step about the drill is gone. In its place stands "Have ore dug outside: drag across a vein." The gesture has no button, so nothing else on the screen would tell a new player about it. *(The director answered on 2026-12-23: the line stays as it is.)*

### The new start (batch 9, 2026-12-23)

*Settled by DECISIONS, 2026-12-24 (addendum 30): losing the first raid stays a defeat; 2026-12-26 (addendum 44): the early raids:*

- **B2-R61 The first raid.** It has 12 to 15 monsters, as before. With the cut closed, two turrets with steps and three otters in gear won all the fights that were tried. With both modules wrapped, three turrets won five of six: there is twice as much wall to hold. Two turrets won only two of six there. Whoever has built nothing loses the run in this raid. **To ask:** is losing the run right for that, or should it only hurt? *(Answered since: early on the otters, the one turret of the start and the walls hold a raid. DECISIONS, addendum 44.)*

*Settled by DECISIONS, 2026-12-25 (addendum 38): what goes into a rack is chosen for each single rack:*

- **B2-R66 Racks fill with stone.** The 400 stone go into the racks as soon as there are any, and fill four of them; shale and ore then find no room. The rack's own switches help, and more racks are cheap. **To ask:** leave that to the player, or should racks at first not take stone? *(Answered since: what goes into a rack is chosen for each single rack. DECISIONS, addendum 38.)*

*Settled by DECISIONS, 2026-12-25 (addendum 37): an order to dig is carried out, and what the racks cannot take lies on the floor:*

- **B2-R69 Who goes out to dig.** An otter goes out for stone or ore when a plan aboard waits for it, when the racks have room for a full load beyond those of the otters that dig for it already, or when there is less than one load of it aboard. Before, room for a single piece sent all three, and up to 390 pieces ended on the floor. *The third case is for the new start:* the 400 stone fill the first racks (B2-R66), so the step "Have ore dug outside" would have been marked and nobody would have gone. Now one otter brings one load, onto the floor if need be, and the next goes when that is used. Rock marked on day 1 still waits while there is stone enough and no room for more; nothing on the screen says so. *(Changed 2026-12-25, see B2-R101: what is marked is dug with full racks too.)*

*Settled by DECISIONS, 2026-12-26 (addendum 43): nothing is built over what stands:*

- **B2-R106 Building where something stands** *(Settled 2026-12-26 [director]: it is refused, and what stands is taken down first; only walls and doors give way to each other. See `docs/design/work-goods-building.md`, 8.23.)*

*Settled by DECISIONS, 2026-12-26 (addenda 46 and 48): turrets fire while the machine drives; the measurement is older than that:*

- **B2-R92 Driving in a raid does not pay [measured].** The same 46 bases (three raids each in 17 games, on days 3, 5 and 7, with 17, 26 and 33 monsters) met the same raid in six ways. Per raid: lost runs of 46 / walls / turrets / otters down. Standing and fighting 4 / 2.0 / 0.1 / 0.3; driving away until the first strike 4 / 2.4 / 0.2 / 0.5; to and fro for 20 s more 5 / 3.7 / 0.4 / 1.1; round and round for 20 s more 4 / 4.2 / 0.5 / 1.0; four tiles to and fro every 45 s of fighting 9 / 3.0 / 0.4 / 1.0; every 15 s 41 / 4.0 / 0.6 / 2.8. The bots are `runs`, `zigzags`, `circles`, `hopsSeldom` and `hops`.

## Build 1: dig, hold out, run (2026-12-22)

### Claude's choices (built this way, not approved yet)

*Settled by DECISIONS, 2026-12-25 (addendum 40): plans are a queue, what was ordered first gets the goods first:*

- **B1-R24 Whose goods come first.** Rule 8.11 of `docs/design/work-goods-building.md`: plans that what lies free is enough for, the nearest first, then the others. Added by Claude: among the others the one short of the fewest pieces is first, so that a turret planned after a drill gets the next steel; repairs come before all, and steel is brought to a broken turret while the wall under it is still being repaired; otherwise a drill for 120 steel would take the last pieces. *(Replaced 2026-12-25, see B2-R105: whoever is planned first gets its goods first. Repairs still come before all.)*

*Settled by DECISIONS, 2026-12-24 (addendum 19): ordinary rocks in the way are crushed:*

- **B1-R16 The lane.** The rows of the machine and 3 tiles on either side never hold rocks. *(Replaced 2026-12-24: the machine crushes them, see B2-R91.)*

### Changed after the director played it (2026-12-22)

*Settled by DECISIONS, 2026-12-22 (addendum 10): a standing credit of 30 s in all, 15 s at a stretch:*

- **B1-R27 The credit for stops [director].** One dark era allows 30 s of standing in all and 15 s in one stretch; whichever is used up first ends the run. Driving gives none of the 30 s back; the 15 s start anew once the machine really drives. Folding and lowering count as standing. The next dark era has a new credit. This settles the earlier question about a grace that could be reset for ever.

*Settled by DECISIONS, 2026-12-22 (addendum 10): moving a thing is ordered in the window that opens when it is clicked:*

- **B1-R30 Moving a thing [director].** It is no tool in the bar any more. A click on a thing opens its panel, which offers to move it, take it down or repair it, or to call off what is planned for it. A click on a planned place opens the panel of the plan, which calls it off too. ~~Dragging a thing with the mouse still works.~~ *(Over since 2026-12-25 [director]: who wants to drag the view must never pick something up. A thing is moved only from its panel: "Move", then a click on its new place; a right click or Esc puts it back.)* Take-down and repair stay in the bar for many tiles *[ops, for testing]*.

*Settled by DECISIONS, 2026-12-22 (addendum 10) and 2026-12-25 (addendum 37): an armed otter is sent with a right click:*

- **B1-R31 Sending otters [director].** Only an otter called to fight goes where the player clicks: armed by hand, or by the lever. A click on any other opens its panel. An order given before the lever goes up is still walked to its end.

*Settled by DECISIONS, 2026-12-26 (addendum 46): the generator burns fuel while the machine stands too:*

- **Stops as a way to save fuel.** Standing burns nothing, so a machine that falls less than an hour short in the dark can live by using up its 30 s in two stops. Is that a welcome last resort that the screen should mention, or a hole? *(Void since 2026-12-26: the generator burns 2 or 3 an hour while standing too. DECISIONS, addendum 46.)*

*Settled by DECISIONS, 2026-12-22 (addendum 10): stock targets, idle otters; 2026-12-23 (addendum 15): the drill, orders by hand, repair, firing steps:*

- **Later, noted from the same game:** stock targets for smelter and drill, the drill's switch between ore and shale, otters with nothing to do, orders to work on one thing now, whether "repair all" stays, the look of the firing steps.

## First playable (2026-12-22)

### Claude's choices (built this way, not approved yet)

*Settled by DECISIONS, 2026-12-23 (addendum 18) and 2026-12-24 (addendum 30): the start is another one:*

- **FP-R1 Start layout.** Three firing steps stand in the middle of their faces, the south one a tile off: the 1 × 4 gear rack does not fit beside a middle step inside a 9 × 9 module.

*Settled by DECISIONS, 2026-12-22 (later): repair:*

- **FP-R6 Repair speed.** Answered by the director on 2026-12-22: repairs go faster while no raid is on, and stay at the decided 0.75 × of one monster's damage during one. The factor is 4 *[test]* (`work.calmRepairFactor`): one otter raises a wrecked wall in about 17 s between raids, 67 s during one.

*Settled by DECISIONS, 2026-12-25 (addendum 40): wounds and care take the place of full health after a raid:*

- **FP-R11 Recovery.** Otters still standing at the end of a raid are at full health. Those that were down are put to bed at once, get up after 8 s and have 60% health in the next raid.

*Settled by DECISIONS, 2026-12-26 (addendum 46): turrets fire with the lever up as well:*

- **FP-R15 Raised lever.** Raising the lever in a raid switches every turret off and clears its aim: with the lever down again, each aims for its full reload time first. (Changed in the third pass; the reloading used to freeze.)

*Settled by DECISIONS, 2026-12-25 (addendum 37): an order given in the pause takes effect and not one tick passes:*

- **FP-R17 Pause.** An order given while paused takes effect at once: the battle moves on by one tick (1/30 s) for it.

*Settled by DECISIONS, 2026-12-22 (last): the tiers of the generator:*

- **FP-R25 Cheaper generator.** Generator levels cost 40 · 50 · 60 · 70 instead of 60 · 80 · 100 · 120, and raid 4 pays 150 instead of 120. With raid sizes alone, a plan without a mortar fell to about 2% where the mortar-saving one won 60%.

*Settled by DECISIONS, 2026-12-26 (addendum 46): turrets draw nothing on standby:*

- **FP-R30 Standby when placing.** Turrets already planned count as built, so planning two in a row shows 40 → 50, then 50 → 60. Moving a turret changes nothing and shows nothing. *(Gone since 2026-12-26: turrets draw nothing on standby. DECISIONS, addendum 46.)*

*Settled by DECISIONS, 2026-12-23 (addendum 12): the bar beside the cursor; 2026-12-26 (addendum 46): nothing is drawn on standby:*

- **FP-R31 The power bar.** *(Changed 2026-12-23, see B2-R33; standby is gone since 2026-12-26.)* The standby draw against the output shows all the time, "turrets on" only in a raid with the lever down.

### Seen in the bot runs

*Settled by DECISIONS, 2026-12-24 (addendum 31) and 2026-12-26 (addendum 55): how long a game and the demo are:*

- **Missed: the length of a game.** A game the bots win takes 7.5 minutes on average, against 10.3 before. Faster repairs take away nearly three minutes, and larger raids give little back. The bots wait 20 s between raids and pull the lever after 2 s; a player who takes about a minute between raids is at 10 minutes. **To ask:** is a shorter game fine, or should something else fill the time? *(Answered since: a game is long, "semi-RimWorld", and the demo takes a little over two hours. DECISIONS, addenda 31 and 55.)*

## The first otters (build 4, 2026-12-25)

### Claude's choices (built this way, not approved yet)

*Settled by DECISIONS, 2026-12-25 (addendum 40): drawing the otters anew changes their names and their markings too:*

- **CO-R1 Names and looks are drawn too** (settled by the director, 2026-12-25, passed on by ops: drawing anew changes name and markings; the scarf stays with the place). How it is built is CO-R9 to CO-R12.

## The right button gives orders (2026-12-25)

### Claude's choices (built this way, not approved yet)

*Settled by DECISIONS, 2026-12-26 (addendum 43): the clicks:*

- **RB-R1 A window beside an armed otter.** *(Over since 2026-12-26 [director]: see RB-R6.)*

## Turrets aimed by hand (2026-12-25)

### Claude's choices (built this way, not approved yet)

*Settled by DECISIONS, 2026-12-26 (addendum 46): turrets fire with the lever up as well:*

- **HA-R2 With the lever up** *(over since 2026-12-26: turrets fire with the lever up as well)* nothing can be ordered: a right click on a monster says "Pull the lever first".

*Settled by DECISIONS, 2026-12-26 (addendum 43): the clicks:*

- **HA-R3 An armed otter beside the turret.** *(Over since 2026-12-26: a click on the turret lets go of the otter, see RB-R6.)*

### Otters too (2026-12-26)

*Settled by DECISIONS, 2026-12-26 (addendum 55): the other twelve readings of file 14 stay as built:*

- **HA-R10 Out of sight is refused** *(approved by the director, 2026-12-26)* ("It cannot be seen from there"), other than with turrets (HA-R1): an otter behind a wall would never see its target. This is the one new reason; all others are the turrets'. Once ordered, the target is kept through a loss of sight, and the otter takes others meanwhile.

## The field of fire without hatching (2026-12-26)

*Settled by DECISIONS, 2026-12-26 (addendum 43): a field of fire shows only what can really be hit:*

The director decided: only what can be fired at is painted, with the white edge that fades inward; for what a wall hides nothing is drawn. This replaces the hatching of 2026-12-19, in both painters and wherever a field is shown.

- **FF-R1 Lone tiles.** *(Settled 2026-12-26 [ops]: a tile that a gun sees only through a gap is painted too. What is painted is exactly what can be fired at.)*

## Fuel makes the power, and one clock (14th file, 2026-12-26)

### Claude's readings (built this way, not approved yet)

*Settled by DECISIONS, 2026-12-26 (addendum 55): the other twelve readings of file 14 stay as built:*

- **GP-R6 A stopped generator** *(approved by the director, 2026-12-26)* still counts with its full output for the size of raids, or stopping it would be a way to smaller ones.

*Settled by DECISIONS, 2026-12-26 (addendum 55): the other twelve readings of file 14 stay as built:*

- **GP-R8 The dark during a raid** *(approved by the director, 2026-12-26)* still takes the monsters and ends the raid, as before. Addendum 46 says that nothing special happens then.

### Found while building

*Settled by DECISIONS, 2026-12-26 (addendum 46): one clock; `CLAUDE.md` says so since:*

- **GP-F3 `CLAUDE.md` still speaks of two clocks** (real and colony). It is left as it is.

## Music and sound (2026-12-26)

### Claude's choices (built this way, not approved yet)

*Settled by DECISIONS, 2026-12-26 (addendum 56): the soundscape made in code is the music of the demo:*

- **MU-R1 All stand-ins are for testing:** thirteen layers made in code, their levels and fades, the root (47 Hz, the generator's own hum) and the beat (100 a minute). They are to be replaced or tuned once the director has heard them.

## Fighting on the move (2026-12-26)

### Claude's choices (built this way, not approved yet)

*Settled by DECISIONS, 2026-12-26 (addendum 55): the other twelve readings of file 14 stay as built:*

- **RD-R3 The generator and the engine** *(approved by the director, 2026-12-26)* are two things. After running dry the machine can drive on as soon as fuel is in the store, while the generator, and with it every turret, waits for the player.

*Settled by DECISIONS, 2026-12-26 (addendum 55): the other twelve readings of file 14 stay as built:*

- **RD-R5 Most of the monsters in a blast** *(approved by the director, 2026-12-26)* means more than half of all that are there, seen or not. Half and half: the shell belongs to the hull.

## Large guns: the autocannon (2026-12-26)

### Found while building

*Settled by DECISIONS, 2026-12-26 (addendum 54): monsters break what surrounds an otter that is walled in:*

- **LG-F1 *(mended 2026-12-26, `booth.test.ts`)* An otter that is walled in** on all four sides, by walls or furniture, cannot be got at by monsters, for they have no free tile to strike it from. A raid with nobody else left stands still then and ends by the net for stuck raids, with a fault in the log. That is older than the large guns, but a block of walls beside a firing step in a corner makes it easier to come by. It was seen in the lab only, which no longer builds such a base.
