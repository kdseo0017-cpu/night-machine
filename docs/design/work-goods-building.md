# Work, goods and building: old rules fitted to the new game

*(Changed 2026-12-23, director: there is no drill on the deck any more. Stone and ore are dug outside by hand, and a rig on the hull pumps shale. Where this document says drill, see `docs/DECISIONS.md`, "mining goes outside", and `docs/OPEN_QUESTIONS.md`, B2-R46 and B2-R47.)* *(Since 2026-12-26, addendum 47, shale is called raw fuel and chemfuel refined fuel.)*

This document carries old rules over by the director's order of 2026-12-22: the old game's rules are used almost as they are; an independent check looks for the trouble each would cause here and grades it fatal, medium or weak; medium and weak trouble is tuned without asking; only fatal trouble goes to the director. It covers the work table and the choice of work, urgent fuel and refuelling, reservations, racks and floor, hauling, repair, building, taking down and moving, the second module, walking, the player's orders, and every device against otters going back and forth.

**No fatal point was found in this part.** Nothing below waits for an answer.

**It also holds the one list of who comes first (13.8)** for all five documents of this series, and what build 2 changes in build 1 (section 14).

## How to read it

- `[old]`: an old rule carried over unchanged, apart from units and names. `[tuned]`: an old rule changed to fit; the italic line says what and why. `[gap]`: the old game had no answer and this one needs one; kept as small as possible. `[decided]`: a decision of the director for this game; it stands above everything else here. `[build 1]`: already made that way in build 1 and kept.
- Numbers marked *[for testing]* are starting values. All numbers go into the config.
- *Hours* are colony hours (30 s at 1×). They never stand still, in a raid neither *(Changed 2026-12-26, addendum 46)*. *Seconds* are game seconds (30 ticks). Walking, building, repairing and carrying run on seconds, needs and spoiling on hours.
- A raid is *on* from its alarm until the last monster is gone.
- *Marks*: ★ first, ○ normal, ▽ helping, ✕ never.
- Volumes: ore 2, other materials 1, raw food 4, a cooked meal 10, a preserved meal 5 (rule 5.3). A trip carries 75, a rack tile holds 100, a floor tile 25.
- *Walking cost*: 10 for a straight step, 14 for a diagonal one, over the way that can really be walked.

| Build | What this document adds |
|---|---|
| 1 | Nothing that must be redone now. What build 2 changes in build 1 is listed in section 14. |
| 2 | Sections 1 to 13 |
| 3 | Section 15: skills, goods larger than a floor tile, plans of several materials, long jobs |
| 4 | Section 16: marks of new otters, the hurt |
| 5 | Section 17: what the long automatic runs must watch |

---

# Build 2

## 1. The work table

1. `[decided]` Eight columns in this order: care, cooking, construction, growing, mining, crafting, hauling, research. Every otter has one mark in each.
2. `[decided]` Drill = mining. Smelter, workbench, refinery = crafting. Fuel = hauling.
3. `[old]` Construction holds building, carrying goods to a plan, repair, taking down, clearing wrecks and moving things. Growing holds sowing and harvesting.
4. `[old]` A click runs ★ → ○ → ▽ → ✕ → ★.
5. `[old]` An order that changes a mark is refused in this order: no such otter → no such column → not one of the four marks. Setting the mark that is already there does nothing.
6. `[old]` Setting ✕ stops a job of that column at once, even while goods are in hand. Any other change counts from the next job on.
7. `[decided]` Nothing is ✕ at the start.
8. `[tuned]` **Marks at the start of build 2.** There are no skills yet, so the marks are given by hand *[for testing]*:

   | | ★ | ○ | ▽ |
   |---|---|---|---|
   | first otter | mining | construction, hauling | the rest |
   | second otter | crafting | construction, hauling | the rest |
   | third otter | cooking | growing, hauling | the rest |

   From build 3 on the marks follow the skills (section 15.1).
   *Changed from the old game: it filled the table from each person's main and second skill, and without skills everything would be ▽ except hauling ○. With equal marks the column order decides, and the drill, which never runs out, would stand before crafting and research for everybody.*
9. `[tuned]` Two things stand above the table: urgent fuel (section 3) and, while a raid is on and the lever is up, repairing outer walls and doors (section 7.4). Care is not a line that can be put lower; its column only decides who goes (body document).
   *Changed from the old game: there fuel was plain hauling and could run out because everybody was busy. The director put urgent fuel above the table; the walls join it only for the length of a raid.*
10. `[gap]` **When nobody may do a kind of work** because every otter on its feet has ✕ there, a plan, a dead device or a damaged wall that waits for it says "nobody may do this work" and leads to the table.

## 2. Choosing a job and keeping it

1. `[old]` In every tick an otter goes down the one list of 13.8. Of all that is work the table is its last line: needs are asked before work, so nobody takes a job only to drop it for a meal.
2. `[old]` Work is given to an otter that is on its feet, in work clothes, without a job, a need or an order.
3. `[old]` From 19 to 22 no new job is given (night shift: 7 to 10); a job under way is finished. `[decided]` New jobs are given from 7 (19); from 6 to 7 otters eat and get ready. Taken at any hour:
   - urgent fuel and care;
   - `[decided 2026-12-23]` an outer wall or door that has fallen, and what the player orders by hand (13.10);
   - all work while ordinary sleep is off (otters' day 5.10): in a raid with the lever up, and from the departure warning until the machine departs or the dark begins;
   - all work for an otter whose bedtime has begun and that is not sleepy yet (rest 75 or more, otters' day 5.6);
   - all work for an otter on overwork, in all its waking hours.
4. `[old]` The jobs left after rule 5 are sorted by: mark → column → distance → tile number → kind of job → number of the thing. The last three only make sure that the same game always chooses the same. *(Decided 2026-12-26, addendum 56, for the file after the morning file of 27 December: among jobs of the same mark, digging fuel out of bare ground comes after all others.)*
5. `[old]` Left out beforehand: what somebody has reserved; what cannot be reached and left again on foot; what misses goods, power or room; what is not allowed at this moment.
6. `[tuned]` Distance is the walking cost from where the otter stands to where the job is done, not to where its goods lie.
   *Changed from the old game: it counted columns plus rows. Here otters walk diagonally, and in 40 tiles of free floor a wall or the generator often stands between two neighbours.*
7. `[old]` Nobody swaps a job for a better one that turns up. Only these take an otter off its job: an order or the lever, urgent care, urgent fuel, a need, ✕, giving up a place (rule 11), and the end of rule 8 or 9.
8. `[tuned]` **The two hours.** After 2 hours of work at one thing (drill, smelter, plan, wreck, later benches and the generator) the otter lets go and chooses again. If the same job is still the best, it goes on at once without leaving its place. The hours count from the first tick of work.
   *Changed from the old game: only research had this limit. The drill never ends, and a job that begins at 18:50 and takes 6 hours would run until 1 a.m.; now nothing that began before 19 lasts beyond 21.*
9. `[tuned]` Work at the drill, the smelter, the refinery and the research bench stops at 19 sharp (night shift 7), except in the times of rule 3 in which all work is taken.
   *Changed from the old game: "a job under way is finished" has no meaning for a job without an end.*
10. `[tuned]` The otter also leaves a drill when its tray is full and nothing can be put out beside it, when the anchor starts to fold, when the lever goes down, when the drill is switched off or gets less than a quarter of its power (power document), and when somebody orders it to be moved or taken down.
    *Changed from the old game: it had no device that works only while the base stands still.*
11. `[old]` **Giving up a place at a device.** The one who sits there gives way when all of this is true: its mark is ▽; the newcomer's is ★ or ○; there is no free place of the same kind that the newcomer can reach; and the newcomer would really take this place next. ○ never gives way to ★.
12. `[old]` At the stove this holds only while the meal is below 50 %; at exactly 50 % it is finished. The drill and the smelter are given up at any time.
13. `[old]` Whoever gives way puts what it holds down once, by rule 5.8.
14. `[tuned]` Ordered work that has to wait says why, in one word: "work starts at 7", "not enough steel", "no way there", "raid", "wall first", "nobody may do this work".
    *Changed from the old game: a plan without goods or without a way was skipped in silence. With wrecks ordered at 20:00 and everybody asleep the player would think the order was lost.*

## 3. Urgent fuel and refuelling

The store itself (300, what shale and chemfuel add, the switch for automatic refilling) is in the power document. Here: who goes, when, and how.

1. `[decided]` Fuel is **urgent** below 5 hours of running at the present size: below 50 with one module, below 75 with two. Fuel on its way counts as if it were there. *(Since 2026-12-26, addendum 46, it is 5 hours of what burns at the moment: with the two modules of the start and the first generator below 10 at anchor and below 60 on the road; power document, section 4.)*
2. `[tuned]` **When refuelling starts.**
   - While the machine stands and the dark is more than a day away: strictly below half (150).
   - While it runs, or with a day or less to the dark: as soon as a whole load of 75 fits.
   - Once started it goes on until not even one piece fits.
   - From build 3 on the switch for automatic refilling can hold it back while the machine stands (power 4.5).

   *Changed from the old game: it filled below half, always in one trip, because the tank was smaller than a load. Here two modules burnt 15 an hour when this was counted: a store at 151 at 19:00 is urgent at midnight, and a sleeper would be pulled out of bed. Filled up as soon as a load fits, a machine with two modules comes to 5 a.m. in the worst case and through the whole night in the usual one. A machine that stood burnt nothing then, and a store left at 160 by the last run would otherwise have stayed at 160 until departure. Since 2026-12-26 the generator burns 2 an hour (3 at tier 2) all the time, addendum 46.*
3. `[build 1]` Several otters may carry at once. Each takes at most what still fits after counting what is on its way.
4. `[tuned]` Ordinary refuelling is hauling work, but it comes before all other hauling.
   *Changed from the old game: there distance decided. Three devices put out goods without end, so the nearer tray would always win until fuel is urgent.*
   *Added in build 2 [Claude, for testing]: single pieces are taken off a drill that is running only once the dark is here. Before that they wait for a load of 25, urgent or not; otherwise the digger left the drill after every single piece.*
5. `[tuned]` **Who goes when fuel is urgent.** The first group that has anybody who can reach fuel sends the one with the shortest way to it:
   1. awake, without a job or at a device or a plan (their progress stays);
   2. awake, carrying goods, cooking or eating, once the hands are empty, the dish is done or the piece is eaten;
   3. awake otters whose hauling mark is ✕;
   4. **one** sleeper, by rule 6.

   An otter at hunger 0 or rest 0 goes only if nobody else in groups 1 to 3 can. Never: an otter under an order of the player, one that stops bleeding or carries or feeds a patient, one that is changing clothes, one that is called to fight (lever down, or its own stance). **One that has been released but still wears combat gear counts like any other: it takes the gear off where it stands (4 s) and goes.**
   *Changed from the old game: fuel had no priority at all. The groups follow its choice of a helper for the wounded, where ✕ also helps before anybody is woken. The sentence on released otters closes a hole that only showed when the documents were joined: a crew released at rest 0 would have slept in its gear, nobody in gear may carry fuel, and the machine would have stood still in the dark with 700 shale aboard (followed in a small model, section 18.17).*
6. `[tuned]` **Waking a sleeper.** Only if nobody of groups 1 to 3 can go and nobody is already on the way; only while the machine runs, the dark is a day or less away, or the player pressed "fill up now"; and only if there is fuel that can be reached. The most rested one goes. An otter that fell asleep at rest 0 or lies on rest cure is taken only if there is nobody else. It makes one trip and goes back to bed; if fuel is still urgent, the choice is made again.
   *Changed from build 1, which wakes the first sleeper in the list; the old game woke nobody. While the machine stands far from the dark, only the generator burns, 2 or 3 an hour (until 2026-12-26 nothing did), and the night can pass.*
7. `[tuned]` A fuel trip under way is not broken off by hunger, tiredness or bedtime. Such a trip takes well under a minute.
   *Changed from the old game: its worker at the switchboard was missing from the list of those whom needs leave alone; a hungry one was sent to the switch and to the table in turns, every tick, and neither was ever done.*
8. `[decided]` An otter that is called to fight does no hauling, fuel included. If every otter is called and fuel is urgent while the machine runs, the fuel line says "nobody can refuel: all in combat gear".
9. `[build 1]` "Fill up now" starts refuelling at any level. It ends when the store is full.
10. `[decided 2026-12-24]` **Where the fuel comes from:** a fuel tank or a stack on the floor; the rig's own store only when there is neither within reach. While the machine drives, ordinary refuelling goes to the otter at the generator first (12.9).

## 4. Reservations

1. `[old]` For one otter at a time: a plan, a place at a device, a wreck or damaged tile, a crop tile, a stove, a bed, a patient.
2. `[old]` **Shares are never stored.** What is promised is worked out each time from what the otters are doing now. When somebody falls or drops a job, its share is free in the same tick.
3. `[old]` Free to take = what lies there − what others are going to fetch.
4. `[tuned]` Free room = 100 (or 25) − the volume lying there − the volume on its way there.
   *Changed from the old game: a rack tile held one kind of thing, so the whole tile could be reserved. Here kinds mix; reserving the tile would block it for everybody, reserving nothing would overfill it.*
5. `[old]` Goods are fetched from the source nearest to where the otter stands, racks, trays and floor alike.
6. `[tuned]` At the same distance: floor before rack, then the lower tile number.
   *Changed from the old game: the central store came first; there is none here. Taking from the floor first clears it, and food on the floor spoils.*
7. `[old]` Goods that somebody will fetch for use are not hauled away, and goods that somebody hauls are not a source for others.
8. `[old]` Before picking up, the otter checks once more: are the goods there, is there still a way, is there still room? If there is less than planned it takes what is there; if one of them is gone altogether it picks up nothing and the job ends.
9. `[old]` The moment goods are picked up, what is left behind is free for others; the room at the destination stays reserved until they are put down.
10. `[tuned]` If the destination is gone on arrival (rack moved, filter changed), another place is looked for: where these goods are needed, then a rack, then the floor by rule 5.8.
    *Changed from the old game: it put them down where it stood and started again. A load of 75 would cover three tiles.*

## 5. Racks and floor

1. `[decided]` A rack is one tile and holds a volume of 100; kinds mix. A floor tile holds 25. A freezer rack follows the same rules, draws power and stops spoiling.
   `[decided 2026-12-24]` **Fuel has a store of its own.** A fuel tank (2 × 1, 20 steel) holds 240 *[for testing]* of whatever burns, and nothing else; racks take no fuel, and nobody carries any there. The rig keeps up to 75 *[for testing]* itself and passes what it pumps into the tanks by itself, wherever they stand on the deck, without pipes, power or otters; they fill one after the other. With all of them and its own store full it stops and says so. Fuel on the floor is brought to a tank or to the generator. A tank that goes leaves its fuel by the same rules as a rack (5.8, 5.12). A run starts without one.
2. `[decided]` The player chooses what a rack accepts; touching racks of the same kind are set together. *(Since 2026-12-25, addendum 38, each single rack can be set too.)* `[tuned]` At first a material rack accepts everything, a freezer rack everything that spoils.
   *Changed from the old game: racks had fixed ranks and nothing to choose. The start values keep the old behaviour, so a player who never opens the panel gets the old game's order.*
3. `[tuned]` Volume of a preserved meal: 5 *[for testing]*.
   *Changed from the old game: it counted pieces per tile, 10 cooked or 20 preserved meals. Half the size of a cooked meal keeps that relation: the 15 at the start take 75. At 10 each they would take 150 of the 300 that three racks hold.*
4. `[old]` **Rank of a place.** Things that spoil: freezer rack 2, material rack 1, floor 0. Things that do not spoil: a rack 1, floor 0. A rack that does not accept the thing counts as 0.
5. `[old]` Goods move only to a strictly higher rank, never between equal ones.
6. `[old]` The rank does not follow the power. A freezer rack without power stays at 2.
7. `[old]` Goods never vanish, and materials on the floor lose nothing. Food put together takes the average freshness, weighted by pieces and not rounded.
8. `[build 1]` **Putting down.** On the tile where the otter stands or the thing stood; what does not fit goes to the nearest tiles that can be walked to, racks included. Only when the whole machine is full does one tile take more than its limit. Never on doors, beds, firing steps, the combat rack or tiles with a plan. `[decided 2026-12-26]` Nor on racks for a crop, nor on anything else that is built and is no store. *[Claude, for testing]* When there is no other bare floor they lie where something is only planned; when every tile is built over, they fall on the ground beside the machine.
9. `[build 1]` **Too full.** A device whose products find no room stops and says so. A crop is harvested only if its yield finds room; ripe crops wait. The yield lies around the rack, never on it (rule 8).
10. `[old]` Floor goods never stop anybody from walking there, or from planning something there. `[decided 2026-12-26]` Before it is built they are carried away (8.24).
11. `[tuned]` **Changing what a rack accepts** ends every trip bringing the forbidden thing there, in the same tick; goods already in hand follow rule 4.10. What lies in the rack is carried out as soon as another rack has room, never onto the floor.
    *Changed from the old game: its last version had no filters. The version before had them, together with the rule that such trips are cancelled at once; the two belong together.*
12. `[old]` A rack that is taken down leaves its goods on the floor by rule 8; one that is moved takes them along.

## 6. Hauling

1. `[old]` One otter, one kind of thing, up to 75 volume: 75 shale, 37 ore, 18 raw food, 7 meals. No smallest amount from the floor or a tray that has stopped.
2. `[build 1]` A trip gathers the same thing from places within 3 tiles of the first. A running device puts its products out in lots of 25, and all of them when its otter leaves.
   *(The old game picked up one pile per trip; its piles were large.)*
3. `[tuned]` **Order inside the hauling column:** refuelling → everything else by distance.
4. `[tuned]` **Which rack:** the highest rank → a rack that already holds this thing and has room for the whole load → the nearest to the goods → the lower tile number.
   *Changed from the old game: "the less full pile of the same thing" and "nearest to the store" have no meaning with mixed racks. Keeping like with like is kept, because the screen shows the top one or two things of a rack.*
5. `[tuned]` **From rack to rack** (a freezer rack got room, a filter changed) only if at least 25 volume moves, or everything of that thing in that rack.
   *Changed from the old game: it had no smallest amount, because things came in piles of 20 to 30. Here each meal cooked frees room for one mushroom, and an otter would carry single mushrooms all day.*
6. `[old]` Such moves also wait: 1.5 s after the last one of any kind and 6 s after the last one of the same thing, counted over the whole base. From the floor nothing waits.
7. `[tuned]` Worker's errands are not hauling: goods for a plan belong to construction, ore for the smelter to crafting, ingredients to cooking. The one who does the work brings them.
   *Changed from the old game: some goods left the store from a distance. The director decided that otters carry them. With the worker as carrier, ✕ on hauling cannot starve a device.*

## 7. Repair

1. `[old]` Damage that did not wreck a thing is repaired without an order and without goods, by one otter per tile, column construction.
2. `[decided]` A wreck is raised again for 25 % of the price, each material rounded up. `[decided 2026-12-23]` This too needs no order as long as the switch "auto rebuild" is on, which it is at the start; it stands where "repair all" was, and that button is gone. With the switch off a wreck waits for an order. Turning it off calls off every wreck nobody has begun with. What the player calls off by hand stays off until it is ordered or the switch is turned on again. A wreck nobody has begun with makes room for whatever else the player orders there. *(The last three sentences: Claude, for testing.)*
3. `[decided]` With the lever down nobody repairs. With the lever up otters in work clothes repair, also in a raid and during a chase.
4. `[tuned]` **While a raid is on and the lever is up,** outer walls and doors, damaged or ordered, come before the table for every otter whose construction mark is not ✕ and that is not on rest cure; their place among needs and fuel is in 13.8. The tile that a monster strikes and that has the least health left goes first, then the nearest. All other work goes on by the table: drill, stove, building, hauling. (Only the second module's deck rests, 10.5.)
   *Changed from the old game: it forbade repair in raids and let all other building go on. The director allows repair with the lever up and lets work go on in a chase. By the table alone a miner with ★ on mining would dig on while the wall beside it falls. Rest cure is named because a wall and the bed would otherwise take the same otter from each other every tick (seen in the model).*
5. `[tuned]` **In a raid an otter never repairs faster than 0.75 × one monster's damage to walls,** whatever its skill or mood; a slow one is slower. Between raids the pace is four times as high, and skill and mood count in full.
   *Changed from the old game's reason, not from a rule of it: it forbade repairing in raids so that nobody could hold a wall for ever. Without this limit the hole is back from build 3 on: 0.75 × speed 1.16 (level 6) × mood 1.15 is just above 1. One such otter would hold a wall against one monster for ever, and as long as that raid lasts no other comes. With the limit a wall of 500 lasts 200 s against one monster.*
6. `[old]` What has been repaired stays repaired when the otter leaves; so does the progress in a wreck.
7. `[tuned]` The old lock, 4 s without repair after a hit, is not carried over.
   *Changed from the old game: a wall under attack is hit more often than every 4 s, so the lock would forbid what the director allows. Rule 5 does its job.*
   `[decided 2026-12-24]` **After a raid the crew mends first and rests then,** at any hour. The line holds while no raid is on and the lever is up, for outer walls, outer doors and turrets: wrecks that are on order and whose goods are within reach, and dents. Order: wrecked walls and doors → wrecked turrets → dents, the least health first; then the distance. One otter per tile; not those with ✕ on construction or on rest cure. It stands above giving back the gear, ordinary meals, ordinary sleep and the table (13.8). It wakes nobody; whoever finds no free tile goes to bed or has its evening, and nobody waits for goods that are missing.
8. `[decided 2026-12-23]` Order within the column: outer walls and doors → turrets → everything else that is broken → new building; within each by what can be finished, then by distance.
   *Changed from the old game: distance alone decided. Here a hole in the outer wall is a way in for the next raid, and nobody can close it from outside.*
9. `[old]` **Repairing must be quicker than taking down and building anew.** Any change of the times in section 9 keeps to this.
10. `[decided]` A turret on a fallen wall waits for the wall; ordering the turret orders the wall first.

## 8. Building

### Placing plans

1. `[old]` Dragging judges each tile by itself: good tiles are placed, bad ones are refused. `[decided 2026-12-23]` Firing steps are laid the same way, along the inside of the outer wall; the player decides how much of the wall gets them, and nothing is laid by itself. *[for testing]* With the mouse on the wall itself they go on the floor right behind it. Things of several tiles are placed whole or not at all. `[decided 2026-12-25]` **A plan on a plan:** what is placed where something else is only planned takes the place of that plan, also where the two only touch in part; the old plan is called off by rule 6. The very same plan again changes nothing. Undo takes the new plan back and gives the old ones back. A plan for a wall top and one for the floor are not in each other's way. What stands already makes room too, by rule 23.
2. `[old]` Only the first reason is given.
3. `[old]` A thing that needs research is refused before its place is looked at.
4. `[old]` A plan closes no way, makes no room, draws no power and cannot be hit.
5. `[old]` Undo takes back the last batch placed. What has been finished meanwhile stays. An order that placed nothing does not change what undo would take back. `[decided 2026-12-25]` What was called off last, one stroke as one, is planned again the same way; a plan whose place is taken by now is left out, and goods that had been brought are brought again from where they were put down.
6. `[old]` Cancelling returns everything brought there, by rule 5.8. A click on any tile of a large plan cancels it whole. `[decided 2026-12-25]` Wiping: the right button held down on a plan and dragged cancels every plan it crosses that is like the first (same kind of work, same thing). The tool for taking down does the same with the left button; begun on a finished thing it orders all like it to be taken down.
7. `[tuned]` **A plan on rubble is allowed.** Clearing the rubble comes first by itself and gives its 25 % back; cancelling the plan withdraws the clearing too, unless the player had ordered it before. The same building on its own wreck is not a new plan but an order to repair it. *(Build 2: the clearing is part of the plan's own work, and its 25 % comes when the plan is done [Claude, for testing].)*
   *Changed from the old game: there rubble gave nothing back and could not be raised again. Build 1 refuses such plans; the player would clear, wait and place by hand, which the old game had already found tiresome.*
8. `[build 1]` No plan may cut the deck in two, shut off a bed or a device, or leave the combat rack without a free tile beside it. Other plans count as if they were built.
9. `[decided 2026-12-25]` **A machine has a front** (addendum 34): workbench, research bench, stove, smelter and refinery. One tile before it is where its otter stands to work, and nowhere else. It turns with the machine through four directions, a quarter clockwise with each press of R.
   - Nothing is built or planned on it, mushroom racks included, and a machine is refused where it would not be free floor. Otters walk over it, and goods may lie there. *[Claude, for testing]:* two machines never share one. What stands there is not taken down for the machine, as it would be on the machine's own tiles (rule 23); if it is ordered away already, the machine waits for that (rule 22). What is planned on the old place of a machine that is to be moved or taken down waits until it has gone.
   - Goods come and go from any side, as before.
   - When nobody gets there, or somebody who is down lies on it, the machine says that there is no way *[Claude, for testing]*.
   - It is shown on the floor while the machine is in hand or selected. While anything that takes floor is in hand, the places of all other machines are shown as well *[Claude, for testing]*.
   - The combat rack has neither front nor back: all eight places along its two long sides serve, and are shown in the same way. Some may be built on as long as one can be reached.

### Bringing goods

9. `[old]` One otter at a time works on a plan. `[build 1]` Several may bring goods to it.
10. `[old]` Part deliveries are allowed. Building starts when everything is there.
11. `[tuned]` **Which plan is supplied first:** those whose whole missing price lies free on the machine, the nearest first; only then the others. *(Director, 2026-12-25: whoever is planned first gets its goods first and is built first, also when there is enough for a later one only; see `docs/OPEN_QUESTIONS.md`, B2-R105.)*
    *Changed from the old game: only distance counted. With 40 steel aboard, a deck for 60 beside the rack would swallow all of it and wait, while a turret for 40 could stand.*
12. `[old]` A plan that lacks goods or a way is passed over; it never stops the others. (It says why, rule 2.14.)

### The work itself

13. `[tuned]` The otter stands on any free tile beside the plan, diagonal ones included; if furniture or other plans take all of these, on the nearest free tile.
    *Changed from the old game: only the four sides counted. The four corner walls have no inner tile at their sides, and nobody can leave the deck.*
14. `[build 1]` Nobody stops to work on a tile that another plan will close.
15. `[old]` Progress and goods stay in the plan when the work is cut off.
16. `[decided]` With the lever down nobody builds. With the lever up building goes on while a raid is on `[old]`.
17. `[tuned]` Seconds of work at speed 1.0, all *[for testing]*:

    | Kept from build 1 | s | Taken from the old table | s |
    |---|---|---|---|
    | wall, door | 16 | bed | 20 |
    | firing step | 2 | stove | 30 |
    | drill, smelter | 6 | freezer rack | 12 |
    | turret | 4 | material rack | 6 |
    | mortar | 6 | | |

    *Changed from the old game: walls keep the 16 s that make repairing worth while. The material rack goes back from 2 s to its old 6 s, like the freezer rack. A tile of mushrooms is marked and is there at once (otters' day document). (Since 2026-12-25 it is a rack for 5 stone and 4 s of work, addendum 34.)*

### Finishing

18. `[tuned]` **What closes a tile is finished only when the tile is empty.** Otters on it step to the nearest free tile, goods have been carried away before (rule 24), monsters are waited for. If finishing would shut an otter away from the rest of the deck, it waits. The same holds for a wreck that is raised.
    *Changed from the old game: it pushed only to the four sides, and with none free somebody was walled in for good. On a crowded deck that would happen.*
19. `[old]` Whoever was going to fetch goods that are pushed aside chooses again.
20. `[old]` What can be walked over (doors, racks, beds, steps) pushes nobody.
21. `[old]` When a thing goes, every job in it ends in the same tick: nobody sleeps in a bed that is gone.

### Plans that wait for each other

22. `[decided 2026-12-25]` A plan may count on an order already given; the otters choose the order by themselves *[the details are Claude's reading, for testing]*.
    - A turret may be planned on, or moved to, a wall that is planned or to be raised, if that wall can carry one. It waits until the wall stands.
    - Anything may be planned on, or moved to, tiles that something leaves by an order already given: it is to be moved away or taken down. It waits until they are free. Chains are allowed: A to where B stands, B to C. Two things that want each other's place are refused, since nobody could begin.
    - What a waiting plan needs is made meanwhile, but nothing is carried to it before its turn.
    - When the order it waits for is cancelled or undone, the waiting plan goes with it, and what was made stays in store.
    - Refused as before is what will never be free. Ways, reach and everything else a plan is checked for are looked at as they will be when its turn comes.
    - A wall that falls while a turret waits for it is repaired first, and the turret goes on waiting; if the wall is not to be raised, the turret's plan goes.
    - The screen says nothing new: a waiting plan is drawn like any other, a turret on the ghost of its wall, and the line of a selected plan says what it waits for.
23. `[decided 2026-12-26]` **Building where something stands is refused:** what stands is taken down by the player first. The tile is red, and the words name what is there: "Material rack in the way. Take it down first".
    *Changed from 2026-12-25, when the new thing took the place of the old one: that a refinery is torn down because something else is drawn over it makes no sense.*
    - This holds for furniture, machines, racks, racks for a crop, firing steps, inner walls and turrets, whatever else is built there: also a turret over another turret, a hospital bed over a bed, a rack over a rack, and a wall or door over any of these.
    - One tile that is taken is enough to refuse a long thing. A line drawn with the button held down passes it over.
    - A rack for a crop gives way to a rack for another crop (director, 2026-12-26; `otters-day.md`, 12.5b).
    - Otherwise only a wall or door gives way to a wall or door: it is raised in its place, and the old one stands until that is done.
    - What cannot be taken down either is only named: the generator, the last combat rack, an outer wall *[Claude's choice, for testing]*.
    - A thing that is only planned gives way to the newer plan (rule 1), as before.
    - What the player has ordered down may be planned over: the new plan waits for its place by rule 22. When the order to take it down is called off, the plan goes with it; when the plan is called off, the order stays.
    - The very same thing in the very same place changes nothing. Moving something onto what stands is refused in the same words.

### Goods that lie in the way

24. `[decided 2026-12-26]` **Goods that lie where something is to be built are carried away first**, by the otters and by themselves; a tile never shows goods and a building at once *[what the director has not said is Claude's reading, for testing]*.
    - It is a part of the building: once the plan has all that it takes, the otter that comes to build does this first. One that hauls may do it too. It takes the ordinary time of carrying, and work begins when the place is clear. Until then the goods are seen as they lie.
    - They go to a rack or a tank that takes them and has room, else to the nearest free floor, 25 a tile: never onto a tile with a plan, before a machine, or into a doorway.
    - What the plan needs itself is taken from there first.
    - Goods that somebody is on the way to fetch are left to that otter.
    - A rack or a tank that will take the goods itself is built over them when there is no other room, as far as they fit into it; then they lie in it. The same holds for one that is moved there, with what it brings along.
    - When there is no place at all, the plan waits and says so.
    - When the plan is called off, what still lies there stays, and what is in somebody's paws gets to its place.
    - It holds for everything built on the deck: furniture, machines, firing steps, racks for a crop, walls and doors. A module and what hangs on the hull stand over the ground outside; what lay there comes aboard, as before.

## 9. Taking down and moving

1. `[decided]` Cancelling returns 100 %, taking down 50 % per material rounded down, clearing a wreck 25 % rounded down. *(Since 2026-12-24, addendum 24, a standing wall gives back all its steel and none of its stone.)* `[old]` Damage does not change it.
2. `[old]` Taking down takes half the building time. `[tuned]` At least 1 s; clearing a wreck takes as long as taking the thing down.
   *Changed from the old game: there rubble took a fixed 10 s, whatever it had been. Build 1 uses 1 s for everything: down and up again would take a wall 17 s, as long as repairing it from nothing (16.7 s), and could be used to make a badly damaged wall whole. With 8 s it takes 24.*
3. `[old]` Withdrawing the order to take something down loses its progress.
4. `[decided]` A turret is taken off before its wall is taken down. *(Since 2026-12-24, addendum 30: taking it off costs nothing and gives the finished turret back, which can be mounted elsewhere. A wreck cleared away gives a quarter of its material, as before.)*
5. `[tuned]` Not to be taken down: the generator; the last combat rack; the last drill and the last smelter (power document); a wall or door whose loss would open the inside to the ground (section 10.6).
   *Changed from the old game: its locker and its switchboard could not be taken down at all, so that a base can never be left without arms. The rest is the same thought.*
6. `[tuned]` **Moving.** All furniture and devices can be moved, for no goods and half the building time, at least 2 s *[for testing]*. The combat rack too, by order of the player only. The heart generator cannot.
   *Changed from the old game: only its two fixed devices could be moved; everything else was taken down at a loss of half and built again. On 40 tiles rearranging is part of the game, and half the price for each try would forbid it. Build 1 already allows it, in 2 s for everything.*
7. `[old]` Until the move is finished the thing works at its old place. Then everything goes along at once: contents, progress, cold, switch, orders, what a rack accepts, its number.
8. `[tuned]` The new place may touch the old one.
   *Changed from the old game: it forbade a single common tile. Here there is often nowhere else to go, and turning a bed on its place is a common wish.*
9. `[old]` Cancelling leaves the thing as it was.
10. `[gap]` A bed somebody sleeps in, and a rack while somebody changes there, is moved or taken down only when it is free. In a raid the combat rack is neither moved nor taken down.
11. `[old]` An order to take down or move is refused when another order already stands on the thing.

## 10. The second module

The old game had nothing like it; only the rules for plans and carrying apply.

1. `[decided]` 60 steel, 9 × 9, at least one tile of edge in common, no overlap, never taken off again, two modules at tier 1; built only while the machine is anchored. *(Since 2026-12-23 and 24, addenda 18 and 20, the start has two modules already: the one bought is the third, and it needs the generator's tier 2, which allows four.)*
2. `[trial, 2026-12-23]` **It comes with its outer walls.** On top of the 60 steel it costs the price of a wall for every tile of it that nothing joins: 25 tiles, 375 stone, along a full side; a few more when it is pushed along the side. The work is the 60 s of rule 2a and half of the walls' own time *[for testing]*.
2a. `[gap]` It is a plan like any other (section 8). Goods are brought to the inner tile nearest the joint, and from there it is built. **60 s** of work at speed 1.0 *[for testing]*.
3. `[gap]` Refused in this order: generator tier → the machine is not anchored → no common edge → overlap → rock.
4. `[gap]` **Rock:** no rock may stand on the 81 tiles or within 3 tiles around them; ore veins do not count since 2026-12-24. Since then rocks may lie on every side of the machine, in front and behind too. The screen says "a rock is in the way, drive on a little".
   *Counted on 3,200 places of build 1's ground, where the machine only drove east and west and no rock lay in its way: on one of the two flanks it fitted at once in 69 of 100 places, else after at most 51 tiles. Not counted again for the new ground.*
5. `[gap]` When the anchor folds or a raid begins, the work rests (the one exception to 8.16); goods and progress stay in the plan. It is not finished while a raid is on or something stands on its tiles. From then on the machine crushes the rocks in the way of the new part as well.
6. `[trial, 2026-12-23]` **The hull.** The new deck and its walls stand in the same tick, so that there is never a hole; the walls at the joint stay, and the player puts a door in them or takes them down. If a wall of the older part lies in rubble at that moment, the new part counts as open until it stands again, by the rule before:
   `[gap]` Until it is closed all around, the walls at the joint are still the hull: they cannot be taken down; the way in is a door (rule 10). As soon as the new part is closed by walls and doors, those at the joint are inner walls and may go.
   *Build 1 forbids taking down any outer wall; this is the same rule, worked out from "does the inside stay closed" instead of from the edge of the deck.*
7. `[tuned]` Walls and doors may be built on any free deck tile, the edge included.
   *Changed from build 1, which allows them on inner floor only: its edge was always walled.*
8. `[gap]` On the open part everything may be built and grown, but goods are not put down on its edge tiles.
9. `[gap]` **While a raid is on nobody takes a job on the open part**, and whoever is there goes inside. An order of the player may still send an otter there.
10. `[gap]` **A door may be ordered on a standing wall,** outer or inner. The otter works from inside; the wall stands until the door is finished and takes its place in the same tick, so the hull is never open. Price and time of a door; the wall gives back its half. A turret on that wall has to go first. Not while a raid is on.
    *The start has one door, in its south wall, and build 1 refuses a door where a wall stands. A deck joined on any other side could never be entered, so its walls could never be built, so the walls at the joint could never go. The old game changed its ramparts to a better kind in place; this is the same.*
11. *Before the trial of 2026-12-23, when stone came only while running:* joined along a full side the new part needs 25 walls, 250 stone and 400 s of work. Stone came only while running, 10 an hour. From the 60 at the start that is 19 hours of driving, 190 to 285 shale; the first dark era brings 480 by itself. So a deck bought on day 4 or 5 is likely to stay open until the dark. It is of use before that (mushrooms, devices), but if the director expects closed rooms by then, the price of a wall or the pace of the collector is the number to turn.

## 11. When work is cut off

1. `[old]` All reservations are free in the same tick, the way is forgotten.
2. `[tuned]` What is in hand goes to the floor by rule 5.8, unless the otter is allowed to finish (rule 4).
   *Changed from the old game: everything fell on one tile without a limit.*
3. `[tuned]` **Progress is kept in the thing, never in the otter:** plan, wreck, device, stove, crop tile, generator. Another otter may go on with it.
   *Changed from the old game: sowing, harvesting, cooking and the repair of devices began again from nothing. The director decided that work cut off by a fight keeps its progress and goods. Short acts (a bite, a change of clothes) still begin again.*
4. `[old]` **Protected.** An ordinary meal, ordinary sleep and the end of the working day wait for: a load in hand to be brought to its place; a meal at the stove, from the first ingredient fetched. `[tuned]` All loads count.
   *Changed from the old game: one kind of move was missing from its list by mistake.*
5. `[old]` Hunger 0, rest 0 and hunger below 15 (the two needs lines above the walls in 13.8) cut everything off except a meal under way, an order of the player, and care. `[tuned]` And a fuel trip (3.7) and a change of clothes under way (13.7).
6. `[decided]` The lever going down and a combat stance cut all work off at once. Only stopping bleeding and carrying a patient are finished first (body, care and rooms 10.1).
7. `[old]` After an interruption the otter chooses anew by the table; it does not have to come back to the old job.

## 12. Walking

1. `[decided]` Eight directions, no cutting of corners, 3 tiles a second, all tiles cost the same.
2. `[old]` Two ways of the same cost are always decided the same way.
3. `[tuned]` **Two paces.** To an ordinary meal or to bed an otter strolls at 0.8 (2.4 tiles a second). It walks at full pace instead while a raid is on, between the warning and the dark, on overwork, with hunger below 15, or at rest 0. Everything else is full pace.
   *Changed from the old game: it had a third pace, running at 1.3, in raids and on orders. Its raiders ran just as fast. Here monsters and otters both move 3 tiles a second by decision, and a faster otter could never be caught.*
4. `[old]` If the next tile is closed, the way is looked for again, at most once per tick; with no way left the job ends.
5. `[old]` Jobs the otter chooses itself lead only where it can also come back from. An order may lead one way.
6. `[old]` Otters walk through each other. `[build 1]` But no two stop on the same tile.
7. `[decided]` Nobody goes through a locked door by itself; an order does. `[gap]` When an otter stands behind locked doors with no way to a bed, food or work, a line says so: "Name is locked in". That is allowed; it is only never silent.
8. `[decided 2026-12-24]` **Nobody stares into the void.** An otter with nothing to do passes its time: it looks over the wall, talks, has a drink, pats the generator, cleans its rifle, dozes or tosses pebbles. After 20 to 40 s *[for testing]* it goes to another place, never the same twice running. Two within 2 tiles turn face to face. In working hours it stays on its feet; it sits down only in its free time. It keeps doors and narrow ways free if it can, makes room for whoever works, and is rest for hunger and for the restful evening. It costs and gives nothing. The pebble board (1 × 1, 10 stone) is what they like best in free time: two play, others watch; it gives no mood.
9. `[decided 2026-12-24]` **Posts on the road.** While the machine drives, otters without work take the first post that is free: at the generator → looking out on a firing step on the leading side, without one at that wall → round along the inside of the outer walls. Any work calls them away, the one at the generator last. Its only effect: that one is the first to refuel. The evening stays free.

## 13. Orders of the player

1. `[old]` Refused in this order: no such otter → down → off the deck → nobody can stand there → no way.
2. `[old]` An accepted order ends the job at once; the load goes to the floor.
3. `[old]` On the way neither hunger nor sleep, care or giving back the gear interrupts. `[tuned]` Neither does urgent fuel.
4. `[old]` In work clothes the order ends on arrival; the otter then chooses anew. *(Changed 2026-12-22, DECISIONS addendum 10: an otter without combat gear is not moved by a left click; clicking it opens its panel. How single jobs are ordered by hand: 13.10.)*
5. `[old]` In combat gear it stays where it was sent. *(Old game: only those called up stayed.)* It stays until the raid ends, the lever goes up, its stance ends or another order comes.
6. `[tuned]` **An order given before the change of clothes is kept:** the otter changes first and then goes there. If it cannot get gear, it goes unarmed.
   *Changed from the old game: there the order cancelled the change for good and the otter stood at its post without a weapon. That hole was known and never closed.*
7. `[old]` Giving the gear back waits for a meal, sleep, care, a move order that is **under way**. `[tuned]` The hurt, those at rest 0, those called for urgent fuel and those who cannot reach the rack take it off where they are. A change of clothes that has begun is finished (4 s) before any need or call is looked at again; only the lever and the stance turn it round.
   *Changed from the old game: there everybody but the hurt walked to the locker, and one at rest 0 slept in its gear. Here a sleeper in gear is lost for fuel and work (3.5). What is taken off is in the rack at once, or beside it when it is wrecked (decided 2026-12-20). The last sentence is needed: without it the call to bed starts the change anew in every tick, and it never ends.*
8. `[tuned]` **Who comes first. This is the only list; the other documents point here.** From the top:

   | # | Line | Conditions stand in |
   |---|---|---|
   | 1 | down: nothing else counts | body 1 |
   | 2 | lever down, or its own combat stance | body 10.1 for what is finished first |
   | 3 | order of the player | 13.1–13.6 |
   | 4 | urgent bleeding (build 4) *(open, for the director, addendum 57: whether an otter on a platform loads a turret before it helps a bleeding comrade; today it does)* | body 3, 4.3 |
   | 5 | urgent fuel | 3.5–3.7 |
   | 6 | carry, feed, (build 4) treat | body 3, 4.2 |
   | 7 | critical meal: hunger 0, or malnutrition 40 % and hunger below 15 | otters' day 4 |
   | 8 | forced sleep: rest 0, or worn out on overwork | otters' day 4, 6.4 |
   | 9 | warning meal: hunger below 15 | otters' day 4 |
   | 10 | the one job ordered by hand, then outer walls, while a raid is on and the lever is up | 13.10, 7.4 |
   | 11 | mending after a raid, while none is on (decided 2026-12-24) | 7.7 |
   | 12 | giving the gear back | 13.7 |
   | 13 | ordinary meal | otters' day 7 |
   | 14 | ordinary sleep, rest cure | otters' day 5.6, 6.8 |
   | 14a | a crop that the player wants harvested now ([ops 2026-12-26, for testing]) | otters' day 12.5a |
   | – | loading turrets: when it calls and who goes, in peace, from the alarm on and in a fight (addenda 56 to 58, for testing) | raids and screen 3.6 |
   | 15 | the table; since build 3 the workbench and the refinery are in its crafting column, the research bench in its research column | 1, 2 |
   | 16 | going to bed early for the watch of a dark night | otters' day 5.15 |
   | 17 | passing the time, posts on the road (decided 2026-12-24) | 12.8, 12.9 |

   - Lines 4 to 6 choose one otter for each case; whoever is not chosen goes on down the list. For fuel, carrying and feeding an otter that is itself at hunger 0 or rest 0, or has a job ordered by hand, is chosen last, so that nobody is brought down while another could go.
   - Lines 11 to 15 wait for what 11.4 protects. Any line cuts line 17 at once.
   - One exception, from the body document: in the dark, with an empty store and the 15 s running, line 5 comes before line 4 and may take even a helper.

   *Changed from the old game: urgent fuel and walls in a raid are new in it. The puller of the lever and the evacuation are gone, because the lever moves at the click and there is no safe zone; with them go four of its known holes, in which two rules took the same person from each other every tick.*
9. `[tuned]` This list is one table in the code. No rule outside it may take an otter off a job.
   *Changed from the old game: the order was spread over the steps of a tick and had to be pieced together; all its holes sat between two of them.*
10. `[decided 2026-12-23]` **One job by hand.** With an otter selected, a right click on a device, a plan or a damaged thing lets this otter do that one job first. *(Since 2026-12-26 also on a tile that is marked for digging, see `docs/OPEN_QUESTIONS.md`, FD-R8 [ops].)* *(The button for it in the window of the thing is gone since 2026-12-26: a left click on a thing lets go of the otter.)* Then the otter goes back to its own order of work. Ordinary hunger waits, and so do bedtime and the evening; hunger below 15, hunger 0 and rest 0 do not: it sees to that and comes back to the job. Otters that lie down or are called to fight are not concerned.
    - *[for testing]* A plan is one job until it is off the list, its goods included; a dish is one dish; a machine is one stint of two hours, also after 19:00. ✕ marks do not stand in the way, ✕ set afterwards does. Whoever is at it makes room; the last otter sent there counts. What was damaged and not on order is ordered with it.
    - *[for testing]* The order is off when the job cannot go on (no goods within reach, the machine stands still, a raid closes the site), when the otter is called to fight, goes down or is put on rest cure. It is refused, with the reason, when that is so from the start.

## 14. What build 2 changes in build 1

| Build 1 today | From build 2 |
|---|---|
| Fixed order of work | the table (1, 2); urgent fuel and walls in a raid stay above it |
| An otter leaves the drill as soon as anything more pressing than hauling turns up | it stays for its 2 hours; only 2.7 takes it away |
| In a raid with the lever up only repairs, their goods and fuel | everything, repairs first (7.4). *The decisions of 2026-12-19 and 12-20 say that a raid with the lever up is peacetime and all work goes on; the old game also kept building in raids. The narrower rule was a choice made in the code ("not approved yet" in its own list). The worry behind it, one monster kept alive to hold off the next raid, is answered by the limit in 7.5.* |
| Refuelling below half, always | also as soon as a load fits while running or a day before the dark (3.2) |
| The first sleeper in the list is woken | the most rested (3.6) |
| An otter in combat gear may bring urgent fuel in its gear | one that is called does not (3.8, decided 2026-12-20); one that has been released takes the gear off on the spot first (3.5) |
| Taking down 1 s, moving 2 s | half the building time (9.2, 9.6) |
| No plan on rubble | clearing comes by itself (8.7) |
| Walls on inner floor only, outer walls never down, no door where a wall stands | 10.6, 10.7, 10.10 |
| Prices of build 1 | `[decided 2026-12-24, for testing]` basic turret 40 steel (20 before), mortar 98 (58 before; 80 and 6 components counted as 3 each), wall 15 stone (10 before), door 15 stone and 5 steel (15 stone before). What fell comes back for a quarter of that, as before. A door that lacks steel waits; a wall, which needs none, may be built in its place. From build 3 a mortar is 80 steel and 6 components, after research (power 6); a freezer rack is 10 steel and 1 component. *(In force since build 3, stage 1.)* Since addendum 30 the same material goes into the workbench, and the finished turret is mounted. |
| What a run starts with | the list below |
| Racks accept everything | freezer racks only what spoils (5.2) |
| One save, written over at every dawn | see below |

**What a run starts with in build 2** (one list; the other documents point here) `[decided 2026-12-23]`: two modules side by side, torn off a big base.
- The core: the heart generator in the centre with 300 shale, one rig on the hull, outer walls on three sides with one door *(since 2026-12-25 halfway along the side across from the cut [director]; before, in the south wall)*. The side toward the other module, the cut, is open; the walls at its two ends are wrecks.
- The cargo deck: bare, without walls, with the goods in piles: 400 stone, 300 steel, 29 preserved meals `[for testing]`.
- *(Since 2026-12-24, addendum 30:)* in the core the combat rack with the basic guns, a firing step in each of its four inside corners, and one basic turret on the outer corner of the wall that is away from the cut, on the side opposite the door `[place: Claude, for testing]`.
- Nothing else. Beds (20 stone; until 2026-12-25 10 steel) and material racks (10 stone; until then 5 steel) are built like everything else `[for testing]`. *(Until 2026-12-24 the combat rack, 25 steel, had to be built too.)*

The player closes the cut (9 tiles) and uses the cargo deck as an open one, or wraps both modules (25 tiles and the two wrecks). Driving burns 10 an hour with these two modules and 5 more for each further one; the generator burns 2 an hour (3 at tier 2) on top, standing or driving *(Changed 2026-12-26, addendum 46)*. The first raid comes on the evening of day 2.

*(Until 2026-12-23: the closed base of build 1 on one module, with stove, freezer rack, mushroom tiles and 15 preserved meals.)*

**Saves, speeds, pause and warnings** are in the document on raids and the screen, and this part has nothing to add but two things:
1. `[tuned]` The three automatic saves in turn should come with **build 2**, not with build 5.
   *With one slot the dawn of day 9 writes over it when the dark has begun six hours ago. A machine without enough fuel is then lost for certain, and so is the save. With three, the dawn of day 8 is there until day 11.*
2. `[old]` A save holds jobs, loads and ways as they are; shares, rooms and ways through the deck are worked out again. After loading everything must run exactly as it would have without loading.

---

# Build 3

## 15. What growth adds

1. `[old]` **Marks from skills** replace the hand-made ones of 1.8: main skill ★, second skill ○, hauling ○, the rest ▽. The rule in full is in the power document (11.13).
2. `[old]` Skill changes the speed of work, never what comes out.
3. `[old]` The research bench is given up at any time (2.11); a workbench slot only below 50 %. When a project is done, everybody at a research bench is free. *(Build 3, stage 1: after a project the otter stays when another one is in line. A piece that is begun stays in the workbench or the refinery and is finished later.)*
4. `[tuned]` **Pieces larger than a floor tile.** A turret or mortar in store has the volume of its material (20 and 46). A single piece larger than 25 may lie on an empty floor tile, alone.
   *Changed from the old game: its floor had no limit. Without this a mortar could be put down nowhere once the racks are full.*
   *(Build 3, stage 1 [Claude, for testing]: both have volume 25, so they fit on a floor tile and this rule is not needed yet.)*
5. `[old]` **Plans of several materials** (freezer rack, mortar, generator): the materials are brought in one fixed order; one that is missing is passed over for the next. `[tuned]` Rule 8.11 stands above that: steel does not go to a plan whose components do not exist while another plan can be finished with it. *(Over since 2026-12-25, addendum 40: plans are a queue, and the one at the head keeps what is aboard and what comes in, also when it cannot be finished yet.)*
   *Changed from the old game: it would fill the first plan with steel and wait for components.*
   *(Build 3, stage 1 [Claude, for testing]: steel that plans still lack is theirs, and the workbench does not take it, unless one of these plans waits for components. What lies in its tray goes to them too. Since 2026-12-25 a piece that is begun keeps what it is made of.)*
6. `[old]` Rounding: a freezer rack taken down gives no component back (half of one). *(The director has accepted this kind of loss, 2026-12-19.)*
7. `[old]` The upgrade of the generator is supplied and worked like a building; the machine keeps its power meanwhile. 180 s of work, so rule 2.8 cuts it in three, and nobody misses bed for it.
8. **Both fuels are hauled by the rules of section 3;** which one is taken, and how much of it still fits, is in the power document (4.4).
9. `[tuned]` With three modules or more a night of running (19 to 7) takes more than the store holds above "urgent": 240 of 300 with three, 300 with four. *(Counted before addenda 18 and 46 changed what is burnt.)* Then a sleeper is woken every night in the dark, once with three modules, by rule 3.6. That is meant to be so; the cure is one otter on the night shift, and the line of the fuel store says at what hour fuel becomes urgent.
   *Changed from the old game in no rule; the numbers are new.*
10. `[tuned]` Repair in a raid stays limited (7.5) however high construction rises.
    *Changed from "skill counts for all work" in this one place, because the limit itself is an older decision of the director (2026-12-20).*

# Build 4

## 16. New otters and the hurt

1. `[old]` An otter that joins gets its marks by 15.1 and nothing else changes for the others.
2. `[old]` An otter on rest cure takes no work. Injuries slow work and walking; the kind of work stays open.
3. `[old]` The hurt take their gear off on the spot (13.7), so that care and the change of clothes never wait for each other.
4. `[old]` An otter that goes down drops its load and every reservation in the same tick.

# Build 5

## 17. What the long automatic runs watch

1. `[old]` **Look inside the tick.** An otter whose job is given and taken away again in every tick looks idle at the end of each tick; that is why the old game found its worst faults late. The runs count, per otter, how often the same job is taken up again within 1 s of being dropped. More than three times in 10 s is a fault *[for testing]*. This check belongs to every run from build 2 on; the slow kind of going to and fro is caught by raids and screen 2.6.3.
2. `[old]` Always true, checked at every step of a run:
   - the amount of every material = made + start − used;
   - no tile above its volume unless the whole machine is full;
   - nothing promised twice, no more on its way than fits;
   - no reservation without a job behind it;
   - no otter shut in by a wall or a device;
   - nobody works in combat gear.
3. `[gap]` Also counted, as numbers and not as faults: trips from rack to rack per day, share of the day spent walking, sleepers woken for fuel, plans waiting for more than a day.

---

## 18. Sequences followed to the end

Good cases for tests.

1. *18:50, a miner sits down at the drill; everybody else goes to bed at 22.* It stops at 19:00. What it dug is put out beside the drill; nobody hauls until 7.
2. *Running at night, two modules, store 160, everybody asleep.* In the old rule: 10.7 hours to empty, urgent after 5.7: at 22:00 that means a sleeper is woken at 3:40. In the new one the store was topped up until 19 and held at least 226 then: urgent at 5 a.m. at the worst, usually not before 6. *(Counted with 15 an hour; since addenda 18 and 46 two modules burn 12 at tier 1.)*
3. *Everybody has ✕ on hauling.* Trays fill, devices stop with "no room", the line says nobody may haul. Urgent fuel is still carried (3.5, third group). The machine never stands still because of a mark.
4. *The cook has the last two mushrooms in hand, the lever goes down.* They go to the floor where it stands. The clock runs on, so they go on spoiling *(Changed 2026-12-26, addendum 46)*. After the raid the cook picks up what lies nearest: those.
5. *A hungry otter carries 75 steel.* It brings them to the rack first, then eats. If hunger is critical it puts them down on three tiles and eats; the steel is hauled later.
6. *A chase, lever up, hull struck at two places, fuel below 5 hours.* The nearest otter fetches fuel, the two others repair one tile each. None digs: the anchor is up. When fuel is in, all three repair.
7. *One monster is left, the lever is raised, one otter repairs its wall to keep the raid alive.* It loses a quarter of the monster's damage each second; 200 s later the wall is down. Nothing is gained.
8. *A plan for a deck (60 steel) and one for a turret (40), 45 steel aboard.* The turret is supplied and built; the other 5 go to the deck. The next steel goes to whatever can then be finished. *(Over since 2026-12-25, addendum 40: whichever was ordered first gets the steel first.)*
9. *A stove is moved while a meal is at 40 %.* The cook goes on until the mover has finished its walk and work. Then stove, ingredients and the 40 % stand at the new place and the cook goes on there.
10. *A freezer rack loses power for 6 hours.* Nothing is carried anywhere, on purpose: the material rack would be no better. After 5 hours the food begins to spoil. The warning comes from the power document.
11. *A row of three racks, all full, is taken down on a crowded deck.* 300 volume needs 12 floor tiles. They fill from the nearest on. If the deck is full, the last tile takes more than 25 and the drill stops with "no room".
12. *An otter is sent out behind a locked door and forgotten.* It stands there, gets hungry, and the line "locked in" stays until the door is opened or an order brings it back.
13. *A wreck of an outer wall is ordered at 20:00.* The plan says "work starts at 7". If a raid begins at night and the lever stays up, it is worked on at once (7.4).
14. *The wall is raised at the moment a monster stands in the gap.* It waits. When the monster is gone, it is finished in the same tick.
15. *Two otters with ★ on crafting, one smelter.* The first sits there. The second does not push it away; it takes its next column. After 2 hours the first chooses again; if it stays the best for it, it stays.
16. *A ▽ helper sits at the drill, the miner comes back from its meal.* The helper gets up, what it dug is put out, and it chooses something else. If there is a second free drill, the miner takes that one and nobody moves.
17. *Three otters in combat stance for a whole night of chase are released at rest 0; the machine runs, fuel is urgent, 700 shale aboard.* The nearest takes its gear off where it stands (4 s) and carries. The two others take theirs off and sleep. As the five drafts stood before they were joined, all three slept in gear, nobody could be sent, and the dark took the machine.
18. *The second module is joined on the north side.* A door is ordered on one of the walls at the joint (10.10). Through it 375 stone go out. When the new part is closed, the other joint walls may go.

## 19. The old game's 54 devices against going back and forth

| What | Here |
|---|---|
| Only to a higher rank; claimed goods are not hauled and hauled goods no source; way and room checked before picking up; refused goods count as rank 0; rank does not follow the power; shares never stored | as they were (4, 5) |
| Waits of 1.5 s and 6 s between racks | as they were, plus the smallest amount (6.5, 6.6) |
| Reserving a whole rack tile; counting what is on its way to the store | became a reservation by volume (4.4) |
| Needs before work; trying first whether the newcomer would really sit down; 50 %; a free place of the same kind; research in 2 hours; freeing all researchers | as they were; the 2 hours hold for all long work (2.8) |
| Counting meals under way against the target | the otters' day |
| Everything around meals, sleep, rest cure and feeding | the otters' day and the body document |
| Giving gear back waits; the hurt take it off at once; the change is judged once per tick; a way to the same goal is not made anew | as they were (13); fuel trips added |
| Everything around the switchboard, the safe zone and climbing, with the open holes there | not needed: no puller, no evacuation, nothing to climb |
| Wrecks let go of their worker in a raid | only with the lever down (7.3) |
| 4 s without repair after a hit | dropped; the limit 7.5 does its job |
| Way looked for once per tick; only where one can come back from; jobs end with their thing | as they were (12, 8.21) |
| Pushing aside when finished, and its hole: walled in with no free side | closed: ever farther tiles, waiting (8.18) |
| An hour before a device switches on again | not needed: devices slow down together (power document) |
| Alarm with a gap between on and off; speed only drops by itself | as they were (raids and screen) |
| Open hole: more goods than the store holds | closed: volume on its way counts, and goods spread (4.4, 5.8) |
| Open hole: an order before the change of clothes | closed (13.6) |
| Open hole: nobody wakes for a bleeding otter | closed in the body document |

**New ones added here:** refuelling starts and ends at different levels (3.2); the fuel trip is protected (3.7); one sleeper per trip, chosen anew each time (3.6); the smallest amount between racks (6.5); filters cancel trips at once (5.11); the plan placed first comes first (8.11).

## 20. Not carried over

- **No place here:** the central store and its eight virtual tiles, supply crates, goods leaving the store from a distance, floors, roofs and their supports, wires, ramparts and gates, climbing, felling trees, digging rock tiles, fields, breakdowns and their repair with components, relocating as something only two devices can do, the switchboard and its puller, evacuation and its safe zone, the table of battle posts (firing steps are chosen by the side of the raid).
- **Later, if needed:** walls of better materials and their upgrade on the spot. *(Both came: addenda 22 to 29, wall steps 2 and 3 in build 3.)* *(Digging rock, listed above, came back as work outside the machine: addendum 15.)*
- **Dropped in the old game already and not brought back:** storage zones, their three priorities and presets, the table of 0 to 4 with ten columns, lists of cooking orders, emergency duty, power saving and ration orders, refunds by health, floor goods wearing out.

## 21. Where this meets the other documents

- **Owned here and only pointed to elsewhere:** the list of who comes first (13.8), who goes for urgent fuel and who is woken (3.5–3.7), when refuelling starts (3.2), the two hours and the end of the shift (2.8, 2.9), giving up a place (2.11–2.13), ✕ (1.6), volumes and ranks of goods (5, 15.4), the two paces (12.3), the limit on repair in a raid (7.5), the second module (10), the start list (14).
- **Owned elsewhere:** hunger, sleep, night shift, overwork, the stove, days of food (*otters' day*); going down, helpers, rest cure, rooms (*body, care and rooms*); power shares, the fuel switch, both fuels, what a device makes, experience, marks from skills (*power*); alarms, speeds, saves, shooting (*raids and the screen*).
- The five documents were joined on 2026-12-22. Two differences were settled then: work in a raid with the lever up (7.4; two of the others had build 1's narrower rule) and the order of needs, fuel and care (13.8; read together the drafts made a circle in which each rule could take the same otter from the next).

## 22. What was checked and what was not

- Read: the old game's collected rules on map, building, store, work, hauling, time and saves in full; parts of its code again (columns, starting marks, sorting, giving way, ranks and waits, pushing aside, paces, protected stages). They agree. Its tests were not run and it was not played for this.
- Read: all director's decisions up to 2026-12-22, and build 1's code for jobs, goods, hauling, otters, placing, the dark and saves, while it was still being finished; it may have changed since.
- Counted with small scripts: hours of fuel by number of modules, the night in the dark under both refuelling rules, repair against one monster by skill and mood, walls and stone of a second module, how often a rock is in the way of it.
- After joining: the list of 13.8, the fuel rules, care, meals, sleep and the start list were put into a small model without a map (walking takes a fixed 3 s): five days from the start with two raids, the dark era with two modules, and 1,500 random crews with random levers, stances and switches for four days each. No otter began the same job again and again, none that was free to act collapsed beside food or a bed, and the machine ran dry with fuel aboard only when the whole crew was called to fight. It says nothing about balance.
- Not checked: nothing here has been built or played. How much of a day otters spend walking on 40 tiles, whether three otters manage the housework of build 2 with these marks, and every time marked *[for testing]* are open until it runs.
