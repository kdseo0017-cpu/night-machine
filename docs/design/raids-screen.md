# Raids, battle and the screen: old rules fitted to the new game

This document carries old rules over by the director's order of 2026-12-22: the old rules were tuned with care and are used almost as they are; trouble they would cause here is graded, medium and weak trouble is tuned without asking, and only fatal trouble goes to the director. It covers raid pacing and the end of a raid, what is left of the old enemies' behaviour, who shoots at whom and how well, mood in battle, alarms, automatic slowdown, information on screen, guidance, saves and automatic long runs.

Nothing in this part turned out fatal. Only section 4.1 waits: it belongs to the rules of rescues, which the director keeps open.

**How to read it**
- *(decided)*: a director's decision, repeated only where a rule needs it. It stands above everything else here.
- *(old)*: an old rule carried over unchanged, apart from units and names.
- *(tuned)*: an old rule changed to fit. The italic line under it says what changed and why.
- *(added)*: a small rule without which an old rule does not work here. All of them are for testing.
- *[for testing]*: a number to try out. Numbers go into the config, never into the rules.
- "Hour" and "day" are colony time: 30 s and 12 min at 1×. There is one clock: it runs on in a fight, whatever the lever *(Changed 2026-12-26, addendum 46)*; until then it stood still while the lever was down in a raid. "Seconds" are real seconds at 1×.
- A raid is **on** from its alarm until its last monster is gone.
- Neighbouring documents: *work, goods and building* (with the one list of who comes first, 13.8), *otters' day*, *body, care and rooms*, *power, research, crafting and skills*. Each owns its own rules; here they are only pointed to.

---

## Build 1: dig, hold out, run

### 1.1 When raids come

1. *(decided)* The first raid comes on day 2. Later ones come ~~1 to 3~~ 3 to 5 days apart, ~~two~~ four on average *(changed 2026-12-24, addendum 32, on trial)*. None starts in the last 6 hours before the dark era *(two until 2026-12-26, addendum 46; the warning still comes 2 hours before it)*, in the dark era or in the first 12 hours of light. *(Decided 2026-12-26, addendum 55, not built: the great battles at the end of the demo happen inside the first dark era; how is on trial.)*
2. *(old)* The gap is counted from the tick in which the last raid **ended**, not from its alarm. It is drawn once, in that tick.
3. *(old)* Every length between 3 and 5 days is equally likely *(1 and 3 until 2026-12-24)*. No other shape: a long tail would break the promise "at most five days".
4. *(old)* There are never two raids at once.
5. *(tuned)* A raid whose time falls into the quiet time (rule 1) is not dropped and does not wait at the door. It gets a new time, any moment of the 24 hours after the quiet time, all equally likely *[for testing]*.
   *Changed from the old game: it had no quiet time and could only push a raid to the end of the one before; because a raid pushed to the edge would always come exactly 12 hours after the light, and a dropped one would thin out the raids.*
6. *(old)* If the side drawn has no tile for monsters to start from, another side is taken. Only if no side has one is the raid skipped, and the next gap is drawn at once.
7. *(tuned)* Side and number of monsters are drawn once, at the alarm, and stored with the raid. Nothing that happens later changes them, and nothing is drawn again when a panel is opened.
   *Changed from the old game: it fixed them a day ahead, at its first notice; because here nothing is shown before the alarm. If a notice ever comes earlier, they are fixed at that moment (see "On the shelf").*
8. *(old)* A test switch turns ordinary raids off. It is a developer option, not a game setting.

*(Counted with raids 1 to 3 days apart and a dark era in every ten days; both ended on 2026-12-24, addenda 31 and 32.)* What this gave (own calculation, 20,000 cycles): 4 raids in a ten-day cycle (3 to 5 in 99 of 100 cycles), half of the gaps longer than 2.3 days, and never more than about 6.6 days without a raid, around a dark era.

### 1.2 While a raid is on, and how it ends

1. *(old)* A raid ends in one way only: no monster is left. It has no time limit. The old retreat of a beaten enemy does not exist here (decided: the last monster has to go).
2. *(decided)* While a raid is on and the lever is up, all work goes on. Broken outer walls come first (work document 7.4), and repair in a raid has a limit (7.5 there): one otter repairs more slowly than one monster breaks, whatever its skill. So one monster kept alive in order to hold off the next raid costs walls the whole time. *(Whether it costs enough is for play and the bots to show.)*
3. *(old)* Every end counts as a raid held: killed to the last, or taken by the dark. (Build 2: both give the victory mood.)
4. *(tuned)* The hidden adjustment moves up by 8% only if the last monster was killed. If the dark took the rest, it stays as it is; the 15% down for an otter down or a turret lost still applies.
   *Changed from the old game: there every end counted the same; because the new hidden adjustment would otherwise make raids harder after a fight that was never finished.*
5. *(old)* In the ending tick, in this order: write the result into the raid's record, move the hidden adjustment, clear shells, strike places and aiming, end every otter's own combat stance, (build 2) change the mood, draw the next gap, show the result note.
6. *(old)* The run is lost the moment the last otter on its feet goes down, whatever the cause. That is a state of the run, not an end of the raid.

### 1.3 Monsters without anything to do

1. *(old)* Monsters never go for an otter that is down, never strike it, and drop it as a target in the tick it falls.
2. *(added)* A downed otter does not block its tile. Monsters and otters walk over it.
3. *(tuned)* A monster that is awake and for 6 s *[for testing]* has neither moved, struck nor pushed forgets its place, path and target and chooses again. Waiting because every strike place and every place in a crowd is taken is not idleness; it takes the next place that falls free.
   *Changed from the old game: there an enemy without a target walked two tiles on after 6 s and hunted from room to room; because monsters here already walk to walls and otters by themselves, and only a monster that got stuck needs help.*
4. *(added)* Safety net: if for 30 s *[for testing]* no monster has moved, struck, pushed or lost health, the raid is stuck. The monsters left are removed, the raid ends by rule 1.2.1, and a fault is written into the log. A test run with even one such fault fails; a player never sees more than the end of the raid.
5. *(old)* **Break or go round, inside the base.** A way through a wall or a closed door costs as much as the walk a monster could make in the time a full crowd needs to break it: 1 + **full** health × 0.1 tiles. If a way round is not longer, they go round. An open way is always taken.
   - 0.1 is the walking speed (3 tiles/s) divided by the damage of a full crowd (10 × 3 a second). It is worked out from the config, so it follows those numbers. It happens to be the old number.
   - 300 health = 31 tiles, 500 = 51 tiles.
   - Full health, never what is left: otherwise the whole crowd would turn round at every strike.
   - Each tile counts with its own full health, not with that of the strongest building.

### 1.4 Who shoots at whom, and how well

1. *(old)* Turrets and otters shoot at the nearest monster they can see and reach. Equal distance: the one that stands first in the raid's list. There is no "everyone on that one" order. (Mortars and the order in which turrets get power are decided elsewhere.)
2. *(old)* One chance number per shot. A gun that cannot shoot uses none.
3. *(old)* A shooter starts waiting for its next shot only after it has really fired. An otter whose gun is ready fires at once when a target appears. *(decided: a turret aims for its full reload time first.)*
4. *(old)* Exactly at the edge of the range is still in range.
5. *(decided 2026-12-26)* From the running machine whatever fires straight, turrets and otters alike, hits less often: 0.9 of its chance at monsters that come along with it, 0.5 at those on the ground *[for testing]*. All of it: 1.5.8.

**Shells, heat and fire** *(decided 2026-12-22, late night, and 2026-12-24, addendum 33; built 2026-12-24 on trial; all numbers [for testing])*

6. A monster has health, a shell and a size, and none of them follows from another *(director 2026-12-25)*. A hit does its damage × (0.10 + 0.90 / (1 + (shell / penetration)³)): at least a tenth always gets through. Penetration: basic turret and otters 25; mortar 40 on the tile where its shell lands and 20 for the splinters around it, and among places that hit equally many it lands on a shelled monster *(director 2026-12-25)*. Shell: ordinary monsters 0, the shelled one 45, so a cold one lets 23% of a basic turret's shot through and a hot one 92%.
7. Every monster has a temperature. Between 400 and 800 degrees the shell softens evenly, by up to three quarters. From 600 degrees on the body loses 1 health a second, shell or not. It cools by 45% of its heat a second. Warming and cooling are divided by the size: 1, and 2 for the shelled one *(2026-12-25, for testing)*.
8. The flame turret has no hits of its own. It burns at the nearest monster it sees within 7 tiles for 3 seconds, rests for 3 seconds and burns again, and heats all it sees in a cone of 35 degrees to each side, up to 10 tiles away *(director 2026-12-26: 9 or 10; 10 for testing)*, never beyond 1000 degrees. By itself it never looks further than 7; the player can point it at a place on the ground outside, and then it burns that way whenever a monster stands in that cone, and aims by itself while none does *(director 2026-12-26)*. How fast a monster warms and cools follows from its size alone, not from its shell. A shelled monster of size 2 is soft after about a second; the burning itself takes only 1 health a second from each monster, so that basic turrets are needed beside it *(director 2026-12-25, numbers for testing)*. It never harms walls or otters.
9. Shelled monsters come from the second raid on, about one in eight, with 80 health instead of 50. Each takes the room of three ordinary ones, so such a raid has fewer monsters.

**Large guns** *(decided 2026-12-26, addendum 49; built 2026-12-26 on trial; numbers of ops, for testing)*

10. A large gun stands on a block of wall tiles as large as itself, which is built first; on planned walls it can be planned as well. The autocannon takes 2 by 2 tiles. If any tile of the block falls, the gun falls with it and must be repaired, as every turret; the walls of the block are repaired first.
11. A large gun that fires straight fires over the outer wall that its block touches: over the whole straight line of that wall, doors in it included, to where the wall turns. In a corner it touches two walls and fires over both. A second layer of wall, a wall that does not touch the block, or a wall of a room blocks it as it blocks everyone; one tile further in it sees nothing. If only the outer wall before it breaks, it fires on. Small turrets see over what they always did.
12. The autocannon: 12 shots a second, each 4/3 of the damage of a basic turret's shot at the same chance, penetration 50, range 15, 40 kW. That is eight times the damage a second of a basic turret for four times its power. It fires by itself, can be pointed at one monster by hand, and on the road has the three steps of accuracy (1.5.8). It is made at the workbench from 160 steel and 12 components, the block of walls apart, and opens with a research of 24 hours that comes after the second tier of the generator, because it draws 40 kW and a first generator gives 50 *(director 2026-12-26, addendum 50, for testing)*. 8 hours at the workbench, 20 minutes to mount *[ops, for testing]*.

### 1.5 The lever and leaving

1. *(tuned)* The lever moves the moment the player clicks it, up and down. No otter has to walk there.
   *Changed from the old game: the nearest otter ran to the switchboard and pulled for one second while the others waited to change; because the alarm leaves only 30 s, a machine in the dark only 15 s, and in the old game a hungry puller and its meal could cancel each other for ever. An otter may be drawn hitting the lever if one stands beside it; nothing waits for that.*
2. *(decided)* It is locked until an alarm sounds; after a raid the player raises it by hand.
3. *(added)* When a raid is over and the lever is still down, a line stands on the screen until it is raised: "Raid beaten. The lever is still down: home devices are off", with a button **Raise**.
   *(Since 2026-12-26, addendum 46: turrets also fire with the lever up, with the power that the home leaves over. The lever takes the home's power away, gives all of it to the turrets and arms the otters.)*
4. *(tuned)* Pressing **Depart** while the lever is down and no raid is on raises the lever and starts folding the anchor, in one press. While a raid is on, Depart is free and the lever stays where it is (1.5.8).
   *Changed from the old game: there releasing the crew raised the lever by itself; because here the dark can take the monsters while the lever is down, and two presses would eat into the 15 s.*

5. `[decided 2026-12-24]` **The machine drives anywhere.** With **Drive** in hand (button and M) the pointer carries the outline of the whole machine with its rig; the rig lights up where it would stand over a shale field. A click sends it there: everybody comes aboard, the anchors fold, it drives in a straight line at 1.5 tiles/s, and anchors by itself. It never turns: it goes from tile to tile, straight or slanting, and always stops on whole tiles. A short move is the same order. It can stop at any time, and take a new goal on the way. While it drives, a dashed line and outline show the goal.
   - Pointing at the machine itself means to stop where it is. In the dark, where it does not stop, that changes nothing.
   - When the generator runs dry the machine anchors, but keeps its goal. It goes on by itself once fuel for the rest of the way is in the generator, or for 5 hours *[for testing]*. In the dark it goes on with the first piece. In a raid it waits for the player's order (1.5.8). **Anchor** calls it off; the lever does not (1.5.8).
   - The word that the fuel will not last looks at the goal: a machine that will stand again in good time before the dark is not told to anchor *(Claude, for testing)*.
   - A goal farther than the fuel aboard reaches is red and refused in the light *(Claude, for testing)*.
   - From the departure warning on and in the dark there are eight arrows as well: a mere direction, without an end. **Depart** then drives off at once along the way it last had, slanting too. A machine that reaches its goal in the dark, or less than 10 s before it, goes on in the same direction *[for testing]*.
   - Once it is to leave, whoever is aboard stays there: no work, meal, bed or pastime leads over the ground any more, only somebody who is down is still fetched.
   - Nothing holds it back in a raid, not even the lever (changed on 2026-12-26, 1.5.8).
6. `[decided 2026-12-24]` **The ground has no end in any direction.** Rocks where the machine comes, and within 3 tiles of it, are crushed for good and give nothing. Ore veins lie flush like shale fields: one walks, sees and drives over them, digs them from beside or on top, and not while the machine stands on them. What was dug or crushed stays so when one comes back. What lies loose on the ground stays there when the machine rolls off: it does not count as aboard, and is there again when one comes back *(Claude, for testing)*.
7. `[decided 2026-12-24]` **Monsters and the way.** Those that hold on, push behind them or are inside come along in every direction. Those on their feet on the ground fall behind by what the machine drives; those before the bow are pushed along and unhurt. One that is left behind past the edge of the map comes on from there.
8. `[decided 2026-12-26]` **Fighting on the move.** Turrets fire while the machine drives, with the lever down (all the power) or up (what the home leaves over). It drives, starts and anchors with the lever down, and pulling the lever does not touch the way.
   - While the anchor folds and while it is lowered, 5 s each, all turrets are silent. They draw nothing, but reload, and fire at once when it is over *[ops, for testing]*. The otters go on shooting, as well as ever.
   - Three steps of accuracy for basic turrets and otters' guns: at the anchor 1; on the road 0.9 at monsters that hold on, crowd behind those that do or are inside, 0.5 at monsters on the ground *[for testing]*.
   - The mortar has no such step. Its shell belongs to the hull and lands where it was aimed, unless more than half of the monsters in its blast stand on the ground when it is fired: then it stays with the ground and falls behind by what the machine drives, 1 to 2 tiles. Half and half counts for the hull *(Claude, for testing)*.
   - The flame turret is on the road as it is at the anchor *[for testing]*.
   - Orders by hand hold on the road and through the silent seconds, and can be given in both. The direction a flame turret holds goes with the hull *(Claude, for testing)*.
   - When the fuel runs out in a raid, the machine lowers its anchor in the usual 5 s. The generator has stopped as well, so no turret fires until there is fuel and the player starts it. The machine keeps its goal and says once that there is fuel again; while the raid goes on it sets out only at the player's order *[ops, for testing]*. The dark ends the raid, and from then on it goes by itself with the first piece.
   - A machine on the road leaves the dark behind that comes in a raid, as without one; one that stands has its 15 s.
   - Which turrets get the power is decided as at the anchor and does not look at the steps.
   - The card of a turret that fires straight and of an otter in combat gear has one line on the steps while the machine drives. Nothing of it stands in the world.

### 1.6 Automatic slowdown

One table, one place in the code. "To 1×" means: a faster speed drops to 1×; at 1× nothing happens.

| Moment | Speed | Pause |
|---|---|---|
| Raid alarm | to 1× | untouched |
| First strike of that raid on a wall or door | to 1×, once per raid | untouched |
| Warning, 2 hours before the dark | to 1× | untouched |
| Notice, 2 hours before the light (decided) | to 1× | untouched |
| The dark begins and the machine stands | to 1× | pauses once (decided) |
| Any later start of the 15-s grace *(Added from DECISIONS addendum 10 of 2026-12-22: one dark era has a standing credit of 30 s in all, and 15 s of standing at a stretch is the end.)* | to 1× | untouched |
| In the dark: fuel (build 2: or food) will not last until the light | to 1× | untouched |
| The light comes | to 1× | untouched |
| The run is lost | to 1× | pauses |

1. *(old)* A drop never changes a pause, and the speed never comes back by itself. Nothing ever speeds the game up by itself.
2. *(old)* It drops twice for a raid: when it is announced and when the fight begins. A player who speeds up between the two is overruled once more at the first strike, and then left alone.
3. *(tuned)* The grace drops the speed **every** time it starts, not only at the beginning of the dark era.
   *Changed from the old game: it knew only one moment that ends the run, everyone down; because at 6× the 15 s would last 2.5 real seconds, at 12× only 1.3.*
4. *(tuned)* The shortage warning comes once and is armed again only after there were 2 hours *[for testing]* more than needed. Fuel in the generator, in racks, on the floor and in an otter's paws all counts.
   *Changed from the old game: only the mood alarm had a gap between "on" and "off"; because fuel is used and carried all the time and the warning would ring again and again around the limit.*
5. *(old)* No other alarm slows or pauses the game. The quiet notice one day before the dark does not either.
6. *(added)* While the grace runs, the screen counts down to the **last moment to press Depart**, not to the end: grace left minus the time the anchor still needs (15 − 5 = 10 s from a full stop). While folding it shows the seconds until the machine rolls. If the generator is empty it says so instead: "No fuel in the generator", with the seconds left. *(Added from DECISIONS addendum 10 of 2026-12-22: one dark era has a standing credit of 30 s in all, and 15 s of standing at a stretch is the end.)*

### 1.7 Speed, pause and windows

1. *(old)* Speeds 1, 3, 6 and 12, and a pause of its own. Changing the speed while paused keeps the pause.
2. *(decided 2026-12-25)* An order given while paused takes effect at once, and not one tick passes: plans appear, amounts and refusals are up to date, undo works, but nobody moves, no clock runs and no job makes progress.
   *Changed from the old game, where each order moved the game on by one tick: with thirty orders the crew walked for a second.*
3. *(tuned)* A window that covers the base (result, help, later research, equipment, work table, saves, settings) pauses the game and gives back speed and pause as they were; if it was paused before, it stays paused. The small panel beside a clicked thing does not pause.
   *Changed from the old game: there nearly everything was a large window; because the new screen works with small panels, and pausing at every click would chop the game up.*
4. *(old)* ESC and a right click without dragging undo one step at a time, the first that fits: aiming or a chosen tool, then the panel or window opened last, then the selection. *(Changed 2026-12-25: with an otter selected a right click is an order and no longer deselects. See DECISIONS "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
5. *(old)* Overload guard: if working out the ticks of one frame takes more than 8 ms three frames in a row *[for testing]*, the speed drops one step, once, with a short line saying why. One frame below 8 ms, or a pause, resets the count. It never goes below 1× and never climbs back by itself. *(Changed 2026-12-25: the limit counts the time of one picture, not the share, and is being mended. See DECISIONS "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)*
   Measured with build 1 as it stood on 2026-12-22 on the test computer, not on the director's laptop: one tick with 200 monsters takes 0.14 ms in the middle and 0.9 ms in the slowest hundredth, so 12× (6 ticks a frame) stays well below the limit.
6. *(old)* A frame never catches up on more than 250 ms of real time (a shorter limit is fine). Time spent in another window is not made up.

### 1.8 Alarms: one stack

1. *(old)* All alarms stand in one place, in one fixed order, top to bottom: *(Changed 2026-12-25: letters for single events at the top right, the list of lasting states below them. See DECISIONS "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
   **dark era > raid > otter down > lever still down > fuel > food > cold racks and power > otters' state > the rest.** Event chips stand below all of them.
2. *(old)* **State chips** show something that is true now. They come and go with it, cannot be closed, and do not count toward the limit of rule 5.
3. *(old)* A click on any chip moves the view to the place and selects what is there. No chip offers to solve the problem, except **Depart**, **Raise** (the player's own levers).
4. *(tuned)* Whatever can be read from the state is a state chip. Only things that happened and leave nothing to look at are event chips.
   *Changed from the old game: there broken devices and downed people were event chips and stood for up to 24 hours after everything was fine again; because at two raids in four days the stack would mostly tell old news.*
5. *(old)* **Event chips:** at most 3. Same cause = one chip with a count, in the colour of its worst event. Order: red, yellow, green, then the newest. A click goes to the worst event, among equals to the newest. Closing one hides only what has happened so far; a new event brings it back with only the new ones counted. What was closed is not saved.
6. *(added)* An event chip also goes when its cause is gone (the wall stands again, the turret is repaired), and at the latest after 24 hours.
7. *(old)* While a raid is on and the lever is down, only chips about the fight show: raid, otter down, wall down, turret lost, combat rack out of reach, dark era. The others come back afterwards.
8. *(tuned)* The log keeps the last 24 hours and at most 200 entries. It leaves out everyday events: refused orders, plans, finished hauls and jobs, single shots. A raid is **one** entry whose numbers grow (monsters, kills, walls and turrets lost, otters down). Single kills and strikes are never entries.
   *Changed from the old game: there each kill was an entry, with at most 24 enemies; because 200 monsters would push every other entry out.*

State chips of build 1:

| Chip | On | Off | Colour |
|---|---|---|---|
| Leave now: n s | the grace runs *(Added from DECISIONS addendum 10 of 2026-12-22: one dark era has a standing credit of 30 s in all, and 15 s of standing at a stretch is the end.)* | it ends | red |
| Dark era in n s | warning, machine not moving or folding | it moves | red |
| Light in n s: choose a place to anchor | the last 2 hours of the dark | the light | green |
| Raid, with the arrow | a raid is on | it ends | red |
| Name is down | an otter is down | it is up | red |
| Raid beaten, lever still down | rule 1.5.3 | raised | yellow |
| Fuel will not last | in the dark: hours of fuel < hours to the light. Within a day of the dark: < 48 | 2 hours more than needed | red |
| Generator nearly empty | below 5 hours in its store while the machine moves or the dark is less than a day away | 6 hours *[for testing]* | yellow |
| Outer walls broken: n | no raid on, a wrecked outer wall or door | none | yellow |
| Combat rack out of reach | an otter on its feet has no way to a free place at a combat rack; locked doors count as closed | it has | yellow, red in a raid |
| Drill stopped: no room | in working hours for a full hour | it runs | yellow |

- The rack chip replaces the old "no combat locker yet": every run starts with a rack, but a locked door can shut an otter out, and a rack can be wrecked (decided 2026-12-19).

Event chips of build 1: wall or door fell (red), turret lost (red), the generator ran dry (red), could not save (yellow).

### 1.9 What is always there, and panels

1. *(decided)* One line always shows the time until the dark (or the light) and the hours of fuel, generator and racks apart. *(Changed 2026-12-25: the time to the dark and the hours of fuel stand with the clock. See DECISIONS "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
2. *(old)* Basic text is one or two lines. Formulas and causes stand behind a further click.
3. *(old)* Before a choice that costs something, the cost is shown; the choice is never blocked for it. In build 1: how many turrets can fire at once, before and after placing one (no standby power since 2026-12-26, addendum 46), materials given back when demolishing, seconds for folding and lowering, and what stops when the lever goes down. *(Changed 2026-12-23. See "2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text".)* *(Changed 2026-12-25: the bar counts what each turret draws in firing. See DECISIONS "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)*
4. *(old)* The screen never judges by itself. Whether a tile can be built on, whether a raid is on, whether fuel lasts: the screen asks the function the game itself uses. One question has one function, for every place that shows it.
5. *(old)* A click picks the first of these on a tile: otter, turret, machine or furniture, goods on the floor or in a rack, wall or door, floor. A second click on the same thing, or a click on empty ground, closes the panel. *(Changed 2026-12-23, director:)* a second click on the same place goes on to what lies under it, and from the floor back to the top; an otter in a bed is picked anywhere on its body.
6. *(old)* A panel shows only what can be done with that thing right now. If something is not possible, it says why.
7. *(tuned)* A machine shows one line of state, the first that fits: wrecked, all power goes to the turrets, switched off, works only anchored (or only moving), about to be moved, material missing, limit reached, no room, no otter at it, no power, working. *(Since 2026-12-26, addendum 46: beside a stopped generator every machine that needs power says "no power", whatever else it lacks.)*
   *Changed from the old game: its list was broken, switched off, no fuel, short of power, working; because machines here can also wait for the anchor, for room and for an otter.*
8. *(old)* The health of an otter is a bar over it, only when it is hurt or a raid is on: below 60% yellow, below 30% red. Negative health is never shown; a downed otter reads "down".

### 1.10 A raid on the screen

1. *(decided)* The alarm shows a direction arrow and nothing else: no number, no kinds, no countdown.
2. *(old)* From the first strike on, the raid chip shows monsters left out of all, and its panel the time since that first strike.
3. *(old)* The alarm does not switch to another screen. The lever is lit, and that is all.
4. *(old)* Building stays possible to plan during a raid; plans are worked on once the lever is up again.
5. *(tuned)* **Result note** after every raid: kills, walls lost, turrets lost, otters down. It is a small note at the edge, does not pause, and stays until it is clicked away or the next alarm sounds.
   *Changed from the old game: there it was a card that had to be confirmed, with power spent and loot; because raids came every two days when this was written (every four on average since 2026-12-24), there is no battery and nothing is dropped, and what is left are the numbers the hidden adjustment reacts to, which the player should at least be able to see.*
6. *(decided)* Neither the note nor any other place mentions that raids adjust to the player.

### 1.11 Losing

1. *(old)* When the run is lost, the speed drops to 1× and the game pauses, in that order.
2. *(tuned)* One window for both ways to lose, with the reason in its title: "Every otter is down" or "Swallowed by the dark". It cannot be closed. Buttons in build 1: load the last dawn, start this start again, start from the beginning. In build 5: load, new game. **Look at the base** hides it until the next click; the game stays paused.
   *Changed from the old game: it knew one way to lose and only two buttons; because the new game has two, and the player wants to see what broke.*
3. *(old)* The window follows from the state, not from an event: a lost run that is loaded shows it again.
4. *(old)* Closing any other window never sets a lost run going again.

### 1.12 View and mouse

1. *(old)* The wheel zooms by 1.2 a notch and keeps the point under the mouse in place. Dragging with the middle or right button, or with space held, always pans, except that the right button wipes plans when it goes down on one with nothing in hand and no otter selected *(decided 2026-12-25)*; dragging with the left button pans when no tool is chosen, on a turret or a piece of furniture too: nothing is moved by dragging it *(decided 2026-12-25)*. Only digging is still marked by a drag that begins on a rock or a vein.
2. *(old)* Up to 8 pixels of movement are still a click.
3. *(old)* The view stops 2 tiles beyond the edge of the map; a map smaller than the screen is centred. A key brings the view back to the machine.
   *(director, 2026-12-26)* The view moves smoothly at all times. While the machine drives it rests on the ground by day; in a raid, as in the dark, it goes along with the machine. *(ops)* It takes up the machine's speed and gives it back over about half a second, and the key glides there unless the way is longer than about two screens. A view that the player has dragged aside keeps its distance; a machine that is out of the picture drags nothing along until it is back in it. Details and choices: VW-M1 to VW-M8 in docs/OPEN_QUESTIONS.md.
4. *(old)* What is drawn as possible is possible: the preview runs the game's own check, and a refused tile says why. Dragging a wall marks a line or an outline, and only the tiles that are possible are ordered.
5. *(tuned)* A click orders at once; there is no confirm button. Cancelling a plan gives everything back.
   *Changed from the old game: marks were collected and confirmed with a button; because that was made for thumbs on a phone, and here a wrong click costs nothing.*

### 1.13 Tests that belong to build 1

1. *(old)* A fight can be reached in seconds at any time: a developer order calls a raid now, and a second start stands one day before the dark.
2. *(old)* The same seed and the same orders give the same run.
3. *(tuned)* Bots answer only the real alarm. They never put otters into combat gear before it.
   *Changed from the old game: it forbade answering the notice a day ahead, because the crew then collapsed from waiting; here the lever is locked, but the stance of a single otter is not.*
4. *(added)* Every bot run checks, in every raid: no fault by rule 1.3.4, no monster idle for more than 6 s, no two raids at once, no alarm in the quiet time.
   Seen in 50 bot games with 104 raids on 2026-12-22: none stuck, longest idle time 2.2 s, a raid takes 65 s from alarm to end (longest 76), the first strike comes about 31 to 36 s after the alarm.

---

## Build 2: the otters' day

### 2.1 Mood in battle

Mood runs from 0 to 100 in the decided five steps. Shared by the whole crew unless a rule says otherwise.

1. The steps, what each does to fire rate, hit chance and work, and every number of points stand in the otters' day document (section 13). Turrets do not care about mood.
2. *(old)* Only the lowest and the highest step touch the hit chance.
3. *(old)* Time between two shots = the gun's own time ÷ fire rate, rounded to ticks, at least one tick (1 s becomes 38, 33, 30, 28 and 26 ticks).
4. *(old)* Battle events change the mood **now** as well as the level it drifts to, and are cut to 0 to 100. The drift (12 up, 8 down an hour) goes on in a fight as well *(Changed 2026-12-26, addendum 46)*.
5. *(tuned)* **Kills:** +1 each time another fifth of the raid is dead, at most +5, whoever killed. It lasts 5 hours, or until the raid ends.
   *Changed from the old game: +1 for each of the first five kills; because with 20 to 200 monsters the five would be full in the first seconds and say nothing about the fight.*
6. *(old)* **Victory** (otters' day 13.7, 13.8) comes when a raid ends, however it ends. It wipes the kill points, and the kill of that last tick does not count extra.
7. *(old)* **Otter down** (otters' day 13.8): with three down, the first to get up changes nothing, because two count at most.
8. *(added)* A victory counts for 24 hours on the colony clock, so about 40% of all days are victory days (own calculation, with a raid every two days; fewer since 2026-12-24). With a bedroom and a fine meal an otter stands at 65, a victory takes it to 77: still "lively", so victories alone do not keep a crew on the top step.

### 2.2 Needs while a raid is on

1. *(decided)* Lever down: the clock runs on, so everybody gets hungrier and sleepier, and food in a rack that is no longer cold spoils *(Changed 2026-12-26, addendum 46)*. Armed otters still neither eat nor sleep by themselves.
2. *(tuned)* Lever up: the clock runs and so do needs. Bedtime waits until the raid is over, meals do not; an ordinary meal comes after the outer walls (otters' day 5.10, work document 13.8). An otter that is called to fight answers no need (decided 2026-12-22). Without this a long chase starves a crew that has food aboard.
3. *(decided)* The alarm wakes everyone. How released otters go back to their day: work document 13.7.

### 2.3 Food on the screen

1. Days of food, their colours, the food chip, and when food "will not last" in the dark stand in the otters' day document (section 15). Here only what the screen does with them: the chip is red, and "will not last" drops the speed to 1× once (1.6).
2. The start with 15 preserved meals reads "2 days", yellow, and in the small model of the first five days the red chip "less than a day" stands for some hours on days 3 and 4, until the first harvest is cooked. Nobody goes hungry by it. That is correct and stays.

### 2.4 The otters' state

1. *(old)* Colour of the mood wherever it is shown: gold from 80, emerald from 60, light grey from 40, dark orange from 20, crimson below, slowly pulsing (2 s there and back).
2. *(old)* Face on the otter's body, the first that fits: down = unchanged; **warning** = lowest mood step, starving or (build 4) in pain; **tired** = sleepy or exhausted; **happy** = mood above 50 (50 is not); **calm**.
3. *(tuned)* One small mark over the otter for its most urgent need: hunger below 15 counts 1 − hunger ÷ 15, rest below 10 counts 1 − rest ÷ 10, the larger wins, equal goes to hunger.
   *Changed from the old game: the mark sat on a permanent row of portraits; because the default screen shows almost nothing permanently, so it moves to the otter itself. The mark for heat and cold falls away.* *(Changed 2026-12-25: a bar of otters stands at the top again. See DECISIONS "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
4. *(old)* A click on an otter shows its mood, the level it is drifting to and in which direction, every cause that is not zero, and for causes that end the hours left, rounded up. Then hunger, rest, exhaustion, what it is doing, and its two switches.
5. *(old)* Switching an otter to overwork or sparing food says in one line what it costs before the click, and is not blocked.

### 2.5 Alarms added in build 2

| Chip | On | Off | Colour |
|---|---|---|---|
| Food for less than a day | otters' day 15.3 | 15.3 | red |
| Food will not last until the light | otters' day 15.4 | 15.5 | red |
| Cold racks without power | a freezer rack holding food gets no power; hidden while the lever is down in a raid | it gets power | red |
| Name is starving | hunger 0 | it has eaten | red |

1. *(tuned)* There is no chip for devices that are short of power. The line "home power n%" (power document 2.12) shows it, and the rooms get dimmer (decided).
   *Changed from the old game: it had a red "power crisis" when a device was cut off; because here devices only slow down, and in the dark era at generator tier 1 they nearly always do.*
2. *(tuned)* The line "lever still down" (1.5.3) turns red as soon as a freezer rack with food stands without power.
   *Changed from the old game: there cold racks kept their power with the lever down; because here every home device goes off, and after the raid the clock runs on.*
3. **Low mood** (otters' day 13.10) and **overwork** (otters' day 6.5) are yellow events.
4. *(old)* Food spoiled (green event, with the amount).
5. *(added)* A finished second module (green event). It says how the fuel hours changed; before ordering it, the panel shows the hours before and after.

### 2.6 Tests added in build 2

1. *(old)* Nobody collapses from hunger while edible food within reach exists: 0 cases.
2. *(old)* The same device switched by the game 4 times or more within an hour: 0 cases. (Count cold racks, stove and room lights; the player's own switching does not count.)
3. *(old)* No going back and forth between two tasks: an otter that starts the same two tasks in turn 4 times within an hour without finishing either is a fault. Look above all at handing back gear against eating, sleeping, care and carrying fuel. These pairs did it in the old game.
4. *(added)* A 7-day run in which every raid is fought with the lever **up** and the machine moving: nobody collapses from hunger while there is food (rule 2.2.2).

---

## Build 3: growth

### 3.1 Shooting skill

1. Each level is worth 5 percentage points of hit chance *(director, 2026-12-26, for testing)*, and level 2 is the zero line *(ops, for testing)*: level 0 −10, level 6 +20.
   *Changed from the old game: 2 points a level around level 5, which hardly told a shooter from any other otter.*
2. *(director, 2026-12-26, for testing)* From level 7 on each level lets the otter fire 5% faster: 1.05 times the rate at 7, 1.30 times at 12. The time between two shots is divided by 1 + 0.05 × (level − 6), together with mood and injury. The general table of work speed by skill does not apply to shooting.
   *Changed from the old game: there the skill never changed the fire rate; here all shots hit from level 6 on, so more levels would give nothing.*
3. *(old)* Hit chance = (base of the gun + skill + mood + injury) × the step of rule 1.4.5 on the road, cut to 0 to 1 at the end. With the gun's 0.8: 0.70 at level 0, 0.80 at 2, 0.90 at 4, 1 from 6 on; on the road 0.9 of the sum against monsters that come along and half of it against those on the ground. What a level above 6 adds makes up for a low mood, hurt eyes or the running machine; against a target that is hit anyway it gives nothing but the faster fire of rule 2.
4. *(director, 2026-12-26, for testing)* The gun fires the bullet of a basic turret, as far, but once in 0.625 s instead of 0.5: four fifths of its worth. With the skill an otter at level 6 is level with a basic turret, and above it passes it.
5. *(old)* Only the otters' guns. Turrets have no skill.

### 3.2 Learning to shoot

How much a shot teaches stands in the power document (10.9): 16 points a second of the gun's own time between shots, times talent, hit or miss. Who fires faster by skill learns as much by the hour as before, so less from each shot. An otter fires about 23 shots a raid in the bot runs, so about 370 a raid and 4,400 in 30 days, against about 3,600 in the old game. Level 5 to 6 costs 10,880. Shooting stays the slowest skill, as it was.

### 3.3 No long run of misses

1. *(old)* For the otters' guns only: chance of this shot = the smaller of 1 and C × (misses in a row + 1). C is worked out (64 halvings) so that over a long time exactly the hit chance of 3.1.3 comes out. It takes bad luck away and makes nobody stronger.
2. *(old)* A hit sets the count to 0, nothing else does: not a new gun, not a new target, not the end of a raid. It is saved.
3. *(old)* Chance 0 always misses, 1 always hits. Turrets are plain chance.
   What it gives (calculated): at 0.8 never two misses in a row (C = 0.75), at 0.4 at most four (C = 0.20).

### 3.4 The shockwave launcher

Taken out of the game on 2026-12-26 by the director. Crowds will be stopped by a turret that comes later, the pulse emitter (`docs/DECISIONS.md`, addenda 48 and 49).

### 3.5 Alarms and windows added in build 3

1. *(added)* Green events: research finished, generator tier fitted, new building or gear unlocked. *(The old game showed nothing at all for these; that was a gap, not a rule.)*
2. *(old)* Research and workbench say separately why nothing happens: no bench, no power, nobody allowed to, material missing, blocked by which research.
3. *(old)* Things still locked stay visible in the building list and name the research they need.
4. *(added)* Before a generator tier or a further module is ordered, the panel shows output and fuel hours before and after. It says that the base signal will grow, but not by how much (decided: no gain or loss is shown).

### 3.6 Ammunition

*(Added 2026-12-26 from DECISIONS, addenda 46 to 48 and 56 to 58. In the file for the morning of 27 December. "Decided" is the director's; "trial" was set by ops for testing.)*

**What it is**
1. *(decided, addendum 46)* Power is the condition to fire, ammunition is the time one can fire. Every turret has a store of its own; otters carry and load by hand.
2. *(decided, addendum 48)* One shot uses one round, in every gun.
3. *(decided, addendum 56)* It holds for four turrets now: basic turret, autocannon, mortar and flame turret. The otters' own guns stay without in this file *(Claude's reading, addendum 56)*; that they get it later is decided (addendum 47).

**Amounts**

| Turret | Takes *(decided, addendum 47)* | Holds |
|---|---|---|
| Basic turret | steel rounds | 150 *(decided, addendum 48)* |
| Autocannon | steel rounds | 400 to 450 *(decided, addendum 48)*; 450 *(trial, addendum 48)* |
| Mortar | high-explosive shells | 12 *(trial, addendum 56)* |
| Flame turret | refined fuel | 10, for 60 seconds of fire *(trial, addendum 56)* |

4. *(decided, addendum 56)* A turret that has just been built is empty and has to be loaded. The turret the game starts with is full. *(trial, addendum 56)* 200 rounds lie at the start.
5. *(trial, addendum 56)* An empty turret does not aim, is silent and draws no power.

**At the workbench**

6. Steel rounds: 100 for 2 steel in 10 minutes of game time *(trial, addendum 56; decided is only that a batch takes no more than 10 minutes, addendum 48)*.
7. Shells: a batch takes 2 steel and fuel worth 6, that is 6 raw or 2 refined *(decided, addendum 48; the count of the fuel, addendum 47)*; it gives 5 shells in 20 minutes *(trial, addendum 56)*.
8. *(trial, addenda 56 and 57)* Nothing is ever ordered by itself, and no stock is set at the start.
9. *(trial, addendum 57)* Ordered rounds for a turret under a third are made before components and turrets, and their steel is set aside. Repairs of walls come before rounds.

**Loading**

10. *(trial, addendum 57)* **In peace,** between raids, every turret that is not full is filled, as a carrying job, one otter to a turret. Empty turrets share what there is first. A turret under a third is filled before other ordinary carrying.
11. *(trial, addenda 57 and 58)* **From the alarm** until the fight begins every otter that is awake and can carry fills turrets that are not full. Sleepers are not woken.
12. *(trial, addendum 58)* **The fight begins** when a turret has a target in reach, a monster goes for a wall, or the lever goes down. From then on, lever up or down, only a turret under a third calls. At most a third of the crew is away for it, one otter to a turret, and nobody is taken from mending a wall. So an empty turret waits while every otter mends walls; the player can send one by hand.
13. *(trial, addendum 57)* A right click on a turret sends the chosen otter to load it.
14. *(open, for the director, addendum 57)* Whether an otter on a platform leaves to load a turret before it helps a bleeding comrade. Today it does.
15. *(trial, addendum 57)* Rounds are held back for turrets that are only planned. *(Changed for the next file, addendum 58, trial: only for one that is being built or whose material has begun to arrive.)*

**Moving, taking down, a lost wall**

16. *(trial, addendum 56)* A turret that is moved keeps its rounds; one that is taken down gives them back.
17. *(trial, addendum 56; open for the director, addendum 57)* One whose wall falls loses them.

**Notices** *(trial)*

18. A kind has no stock and no order (addendum 57).
19. Ordered rounds have not been made for six working hours (addendum 57).
20. The early one about steel rounds: the turrets, planned ones too, lack more than lies aboard and nothing is on order (addendum 58). It stays until rounds are ordered or a raid begins (addendum 57).
21. A turret that nobody can reach, such as one on the outer corner of a solid 3 × 3 block of wall, says so (addendum 57).

---

## Build 4: people

### 4.1 Rescue battles and ordinary raids

**Settled for the fourth otter on 2026-12-25: section 6.** For later ones it is a draft: the director keeps the rules of rescues open (2026-12-22). These lines go to the director together with them, before build 4. They only say how rescues and ordinary raids could share the time.

1. *(old)* While a rescue battle is on, no ordinary raid starts.
2. *(tuned)* When it ends, the next ordinary raid is drawn anew from that moment, 3 to 5 days, through the quiet-time rule 1.1.5.
   *Changed from the old game: its great battle was followed by at least 4 days of rest at an average gap of 4.5; because the gap here was 2 days when this was written (4 since 2026-12-24), and an ordinary gap from the end is the same rest in proportion.*
3. *(tuned)* An ordinary raid whose alarm has already sounded is fought first; the rescue battle cannot be started until it is over.
   *Changed from the old game: there an ordinary raid that was already planned still came during the great battle; because here two raids at once are ruled out and nothing is planned ahead.*
4. *(decided)* Rescue battles neither use the base signal nor move the hidden adjustment.
5. *(old)* Mood works in them as in any raid: kills, victory, otter down.

### 4.2 Wounds in a fight (the body document owns them)

1. Bleeding and first aid go by **real seconds**, so that they can be followed in a fight. Numbers: body document 11.3.
2. *(old)* Where wounds change shooting: an injured eye −15 percentage points (added in 3.1.3 before the half), an injured arm 12% fewer shots (multiplied with the mood's fire rate, rounded once).

### 4.3 Alarms and windows added in build 4

1. *(added)* State chips: "name is bleeding" (red; click selects it), "distress signal, n hours left" (yellow, rounded up).
2. *(added)* Green event: a new otter has joined; a click goes to it.
3. *(old)* Health in one line: on its feet "health n (rounded up) · bleeding · name of the wound"; down "down · bleeding" or "down · recovering n% (rounded down)".
4. The start screen with its lock and redraws stands in the power document (section 12).

---

## Build 5: polish

### 5.1 Saves

1. *(old)* Three automatic slots, used in turn, **already from build 2 on** (work document, section 14, with the reason), and in build 5 two of the player's own. An automatic save never touches the player's slots.
2. *(tuned)* It saves by itself once a day at **dawn** (6:00). If a raid is on or the grace runs, it waits until that is over.
   *Changed from the old game: it saved at midnight; because here the dark era begins exactly at midnight, and the slot would hold a machine with 15 s to live.*
3. *(added)* One extra slot is written at the warning, two hours before each dark era.
4. *(old)* Which slot: the first empty or damaged one, else the oldest. Oldest is told by a number that grows with every save, not by the computer's clock.
5. *(old)* A damaged slot shows as damaged and can be deleted; the list and the game go on.
6. *(old)* If loading fails, the reason is named: empty, damaged, no access to storage, older version.
7. *(tuned)* If a save fails, a yellow chip says so, also for automatic saves. A lost run is never saved.
   *Changed from the old game: a failed automatic save was silent; because the player finds out only when the last dawn is missing.*
8. *(old)* The state of chance, the misses in a row and the time already drawn for the next raid are saved: loading again gives the same result for the same orders.
9. *(old)* After loading: closed chips, aiming, selection and result note are cleared; the view stays where it is; if a window is open, the game stays paused.
10. *(old)* A slot reads "day n, hour:minute", empty or damaged. Settings are kept apart from saves and survive a new game. A save can be written to a file and read from one.

### 5.2 Shaking, stops and sound

Whatever of this appears in an earlier build keeps to the same limits.

1. *(old)* Shake = 7 pixels × impact², impact from 0 to 1, falling by 1.8 a second. A new impact never adds; only the larger one stays.
2. *(tuned)* Impact: shots of turrets and guns **0**; mortar shell landing 0.45; wall or door falling 0.9; the largest weapons after the MVP 1.
   *Changed from the old game: every shot counted 0.45; because eight turrets fire 16 times a second here, and the picture would tremble through the whole fight.*
3. *(tuned)* Short stops: wall falling 80 ms, never more than 150 ms together, at most one a second *[for testing]*, and none above 1×. The time is dropped, not caught up on. An ordinary kill never stops or shakes anything.
   *Changed from the old game: it had no limit per second; because a late raid can take six walls in a few seconds.*
4. *(old)* At most 160 effects at once; the oldest go first.
5. *(old)* Shortest time between two of the same sound: gunshot 45 ms, impact 35, kill 80, wall falling 150, raid alarm 1000, victory 1000. One frame plays each sound once.
6. *(tuned)* At most 10 sounds at once. When all are taken, a more important one pushes out the least important: alarm and victory > wall falling > mortar > kill > shot > impact.
   *Changed from the old game: a new sound was dropped when all ten were taken; because with 200 monsters the alarm or a falling wall would be lost under the guns.*
7. *(old)* The victory sound plays at the end of every raid. The alarm has its sound; the first strike has none of its own.
8. *(decided)* Nothing large flashes more than three times a second.

### 5.3 Automatic long runs

The two decided gates stay: 7 days for every change and 30 days for a milestone, both with raids and the dark era off, nobody starving, collapsing from lack of sleep, or stuck in work. Added beside them, with raids and the dark era **on**:

1. *(tuned)* 10 seeds, 30 days each. Fails if there is even one: collapse from hunger with food in reach, device switched 4 times within an hour, task loop (2.6.3), stuck raid (1.3.4), swallowed machine that had fuel in its generator, save that does not load to the same state.
   *Changed from the old game: 35 days and two of these checks; because three of the old game's worst faults were raids that never ended and tasks that cancelled each other, and only a run with raids finds them. 300 days take about 75 s of computing at the cost of build 1.*
2. *(old)* Each seed runs twice. **Fighting for real:** the results are reported, never a reason to fail. **Every monster removed at the alarm:** all ten must reach day 30; this checks that the way there is open, without judging the balance.
3. *(tuned)* Speed: 8 otters, 200 monsters, two modules, at night. Working out 6 ticks (one frame at 12×) takes less than 5 ms in 95 of 100 cases and less than 8 ms in 99 *[for testing]*, and the moment a wall falls is measured separately.
   *Changed from the old game: 8 people and 24 enemies, 2 ticks at a time; because the new game runs more ticks and far more monsters.*
4. *(old)* The seed of a run can be entered, and the same seed gives the same start.

### 5.4 Developer mode and guidance

1. *(tuned)* Skip time, call a raid, add goods, hurt, finish research, new ground, raids off: only in developer mode, which is off in a release (decided).
   *Changed from the old game: its developer page and the "straight to battle" button stood in every player's menu; because the decision puts them behind the toggle.*
2. Guidance: the old game never made one; it only had plans. There is nothing to carry over. The guide list of build 1 stays, and what build 5 adds is new design.

---

## 6 The rescue of the fourth otter (2026-12-25)

The first otter that is found. Numbers are in `src/config/rescue.ts`; those without a tag are the baseline of 2026-12-25, for testing. *(director)* = decided on 2026-12-25, *(ops)* = settled with the order for this work, *(Claude)* = a reading of what was not said, listed again below.

### 6.1 The rules

1. *(director)* The fourth otter joins about day 11 to 13, by a fight from the base, at a distance from the third raid: three otters are to be felt as too few first.
2. The call comes 18 to 24 hours after the end of the third ordinary raid. None goes out during a raid, in the dark era, on the day before it or in the first 12 hours of light; then it comes in the first hour in which it may. It can be heard for 3 days.
3. *(ops)* A call that was missed comes again after 2 to 3 days, from another place: the fourth otter is never lost for good.
4. The place is 40 to 70 tiles from the hull, on free ground from which monsters can walk to the base, never on a great lode or a field of shale. Where the map has none like that, the nearest that will do. It is drawn from the random stream `rescue`.
5. There stands an old bunker with monsters around it, as many as 1.1 to 1.2 times the last ordinary raid *(director)*, of the two kinds there are. Kinds are a list in the config; a monster that commands others has its first appearance later *(director)*.
6. No otter ever goes out to fight for it. Once the machine has anchored within 15 tiles of them, the alarm sounds, and it is a raid like any other. No ordinary raid starts meanwhile; the next one is drawn anew when it ends (4.1.2). It neither uses the base's signal nor moves the hidden adjustment (4.1.4).
7. When the last monster is dead the door opens. The otter walks to the base and joins with mood 50, hunger and rest 100, and combat gear of its own.
8. *(director, 2026-12-26)* It is a special one, near legendary: it has three talents with a flame, or a genius and one flame, and it fills the gaps of the crew. *(ops, for testing)* Half the time the one, half the time the other. Its three skills are the first of this row:
   1. of shooting, crafting, building, research and mining those for which nobody in the crew has a talent, the one whose best level is lowest first;
   2. of care, cooking and growing those for which nobody has one, in the same way;
   3. crafting, building and mining, the one in which the levels of the whole crew together are lowest first. Not research: one bench needs one researcher.

   The first is at level 5 and takes the genius, the second at 4, the third at 3; beside a genius the third has no flame and stays as drawn. It has no other talent. The rest is drawn as at the start screen, for the job of its first work, with a name and a look nobody has.
   *From the fifth otter on (director, 2026-12-26):* those are drawn like any otter at the start, they fill no gaps, and what they can do is shown beforehand. None of it is built yet.
9. It brings a recorder: five short lines on how to live through the dark era, never on why it comes. They stay readable in the log for good.

### 6.2 On the screen

1. A yellow notice as long as somebody calls: hours of driving there, and hours left. A click shows the place and opens its window.
2. A sign at the edge of the screen points there while it is out of sight, whatever is in hand.
3. A frame on the ground around the bunker. A click on it opens the window: distance, the way there in hours, fuel aboard in hours, time left, how many monsters stand there and, beside it, how many came in the last raid *(ops)*. What does not suffice is red; the monsters are two plain figures without a word of warning. The skills of who calls are not told: this one is a story, later ones will tell them.
4. A green notice when the otter has joined; a click goes to it. It names what the otter is a genius at and has a talent for, since this one is a special reward, and the log says it in the same words *(ops, 2026-12-26, for testing)*. A second line of the notice points to the recorder.

### 6.3 Claude's readings (built this way; approved where it says so)

1. **Where the machine stops.** *(the stop at 10 tiles approved by the director, 2026-12-26)* It stops by itself 10 tiles before the monsters, also when it only passes by. Whoever points at the bunker gets the fight at the shortest distance; whoever anchors between 10 and 15 gets it, too. In the dark nothing stops it. When an ordinary raid ends beside them, they leave the machine alone for 6 more hours *(decided by the director, 2026-12-26; 2 before)*: else one fight would follow the other with no time to mend anything.
2. **The size of things.** The bunker is 5 x 4 tiles with one free tile around it; the monsters stand within 4 tiles of it. Both distances are measured from the hull to the ground on which they stand.
3. **They come together.** *(approved by the director, 2026-12-26)* They turn to the base so that they arrive after the 30 seconds of the alarm. A hit on one of them wakes all.
4. **The call and the dark.** It goes out 6 hours before the dark at the latest, when the time without raids begins *(at the warning until 2026-12-26)*, even when its 3 days are not over.
5. **A missed bunker** *(approved by the director, 2026-12-26)* stays where it is, open and empty; whoever called goes on and calls from elsewhere. Empty ones are crushed by the machine like rocks, one with an otter in it is not.
6. **A full crew** hears no call. A call waits until the base stands still.
7. **Nobody digs** *(approved by the director, 2026-12-26)* within reach of the monsters, and no module is added that would come too near to them.
8. **The way in** *(approved by the director, 2026-12-26)* *(asked for)*. The otter comes in as any otter from outside does, through doors that let it and over parts of the deck that are still open. Where no way in is open it climbs over the wall. It comes out only while the machine stands in the light with more than an hour to the dark; if the machine has left, it comes from the side of the bunker once the machine stands again. When the dark falls it jumps on if the machine would run over its bunker. As long as it waits in the open bunker, a notice says so.
9. **A fight without an end.** *(approved by the director, 2026-12-26)* If the dark or the net for stuck raids ends the fight, the door opens as well.
10. **Combat gear** *(approved by the director, 2026-12-26)* is not counted in this game: every otter has a set in the combat rack. So the set it brings changes no number.
11. **Marks** on the work table: the first two of its three skills that are work, the first of them first, the other as a second skill has it at the start. Shooting is not on the table, so a shooter who mines starts with mining *(ops, 2026-12-26)*. It is not given a bed: the player builds one.

### 6.4 Measured (2026-12-25, one bot that always drives to the call, 20 grounds, to day 20)

| | without wounds | with wounds |
|---|---|---|
| Fight at the bunker won | 18 of 20 | 16 of 20 |
| Otter aboard, day (first to last) | 13.5 (12.5 to 14.5) | 13.4 (12.7 to 14.5) |
| Games lost by day 20, with the rescue / without it | 3 / 2 | 4 / 4 |
| Size at the bunker / of the raid before it (a shelled monster counts as three) | 42 / 36 | 42 / 37 |

With wounds every one of the 15 fights against 39 monsters or fewer (size 49) was won, and one of the 5 against 41 or more (size 51). A fight that is lost there ends the game. 20 games are too few to tell whether the rescue costs games or saves them. Here the dark came after 8 light days.

---

## On the shelf: after the MVP

Rules to take out again when the thing itself is decided.

1. **A notice before the alarm (radar).** Side, size and time are fixed and stored the moment anything is shown, so that switching the radar on and off cannot draw them anew. One function decides what is known, for every place on the screen. The old 24 hours would mean almost constant notice at a raid every two days (every four since 2026-12-24); start with 6 to 8 hours *[for testing]*. The notice slows the game like the alarm.
2. **Spells from a battery.** Checked in this order: waiting time, a powered target place, aim, discharge; nothing is spent when one fails. All or nothing; 20% always stays in the battery; each spell has its own waiting time; slows and stands do not add up. The old numbers are not taken over (decided 2026-12-21). *(Changed 2026-12-26, addenda 46 and 47: no battery; the great spell guns use discharge chips that are carried and loaded.)*
3. **Gate battles.** Progress counts only while the thing defended has power and never runs backwards; ordinary raids stop; it is won only when progress is complete, every wave has come, and no monster is left; then a rest. The old strength is not taken over: no automatic run ever won it.

## Not carried over

- The enemy's morale, retreat at 60% and the "mop up at 3×" button: the last monster has to go (decided 2026-12-19).
- Loot from the dead: otters do not go outside, and each material has its own source. A held raid is worth the victory mood.
- Cover, hiding on walls, walking on ramparts, smoke, siege rams: not in the MVP or gone. *(Ammunition and a commander among the monsters stood here too; both have been decided since, addenda 40, 46 and 47. Ammunition is in the file of 27 December, addendum 58; the commander is not built yet.)*
- The combat preparation window, the commander's chosen formation, evacuation: replaced by the lever, the firing steps and "fall back inside".
- The three pulses as they were, their battery and waiting times: the shelf rules take their place.
- Views for power lines and temperature, the outdoor temperature, the climate mark: nothing of the kind exists here.
- Phone things: portrait row, long press, swiping chips away, throwing the map, vibration, the notice to turn the phone. *(Changed 2026-12-25: the bar of otters at the top is part of the screen again. See DECISIONS "2026-12-25 (addendum 39) — the baseline for the whole screen".)*

## Awkward sequences, followed to their end

| Sequence | Without the rules above | With them |
|---|---|---|
| Alarm at 12× while everyone sleeps | 2.5 s until the first strike | 1×, 30 s to get up, change (4 s) and man a step (1.6) |
| The dark takes a raid while the lever is down | machine locked, 15 s run, two presses needed | a machine on the road drives on; one that stands needs one press, which raises and folds, and has 10 s to decide (1.5.4, 1.5.8, 1.6.6) |
| Raid over, lever forgotten, 12× | drill, stove and cold racks off for hours | line until raised, red when food warms (1.5.3, 2.5) |
| One monster kept alive to put off the next raid | no raid ever again | it breaks walls faster than one otter mends them, at any skill (1.2.2) |
| A monster wedged somewhere while the lever is down | the raid never ends | chooses again after 6 s, stuck raid ended after 30 s (1.3) |
| Generator runs dry in the dark at 12× | 1.3 s until lost | 1× at once, and the screen says what is missing (1.6.3, 1.6.6) |
| Door locked at bedtime, alarm at night | one otter stays unarmed, nobody notices | chip (1.8) |
| Chase of many hours with the lever up | crew starves beside full racks | meals go on, only bedtime waits (2.2.2) |
| Mushrooms ripen in the dark | "food will not last" every time | ripening tiles count (otters' day 15.4) |
| Midnight before the dark, automatic save | slot holds a lost machine | saved at dawn and at the warning (5.1) |

## Where build 1 differed from this on 2026-12-22

Seen by reading its code while it was still being made. Points 1 to 4 and the check for a stuck raid were brought in line with this document when build 1 was finished; the overload guard (1.7.5) was not and waits for build 2. The director then changed the grace: 15 s in one stretch and 30 s in one dark era (`docs/OPEN_QUESTIONS.md`, B1-R27).

1. The hidden adjustment also rises when the dark takes a raid that did no damage (1.2.4).
2. A later grace does not lower the speed (1.6.3), nor does the first strike (1.6.2). The countdown shows the end of the grace, not the last moment to depart (1.6.6).
3. Depart is refused with the lever down also when no raid is on (1.5.4).
4. Breaking through counts the health of the strongest building for every tile and one striker instead of a crowd: 151 tiles for 500 health instead of 51 (1.3.5). On one module this changes little; with two modules it decides whether a locked door is broken or walked round.
5. No check for a stuck raid (1.3.4), no overload guard (1.7.5). The rest of 1.1 to 1.4 matched, as far as it was read.
