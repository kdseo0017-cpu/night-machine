# Power, crafting, research, skills and the choice of otters — old rules fitted to the new game

*(Changed 2026-12-23, director: there is no drill on the deck any more. Stone and ore are dug outside by hand, and a rig on the hull pumps shale. Where this document says drill, see `docs/DECISIONS.md`, "mining goes outside", and `docs/OPEN_QUESTIONS.md`, B2-R46 and B2-R47.)*

This document carries rules of the old game over to Night Machine by the director's order of 2026-12-22: old rules are used almost as they are; an independent check looks for the trouble each would cause; medium and weak trouble is tuned here without asking; only fatal trouble goes to the director. **No fatal point was found in this part.** Section 13 is only a draft, because the director keeps the rules of rescues open.

What the director decided for the new game stands above everything here (decisions of 2026-12-19 to 2026-12-22; for this part above all those of 2026-12-22: the final entry, addenda 1, 3, 4, 6, 7 and 8, and the answers that came after them). Where a rule below only repeats such a decision, it is marked `[decided]`, so that the maker finds the whole system in one place.

## How to read it

- `[old]` — carried over unchanged. `[tuned]` — carried over and changed; the italic line says what and why. `[gap]` — the old game had no answer and the new game needs one; kept as small as possible. `[decided]` — already decided for the new game.
- Numbers marked *[for testing]* are starting values.
- A *game hour* is 30 s at 1×. *Work* is given in game hours or seconds at **speed 1.0** (skill level 5). All of it is counted per tick, so every game speed gives the same result.
- *Marks* are ★ ○ ▽ ✕ of the work table. *Clock* means the colony clock. It never stands still *(Changed 2026-12-26, addendum 46)*.
- Volumes: ore 2, every other material 1. A trip is 75 volume, a rack tile 100, a floor tile 25, a lot 25.

| Build | From this document |
|---|---|
| 1 | Nothing new. Its fuel store, drill, collector and smelter stay as made until build 2. *(The drill went on 2026-12-23, the collector on 2026-12-24.)* |
| 2 | 1 Working at a device · 2 Home power · 3 Switches · 4 Fuel with two modules · 5 Smelter |
| 3 | the build 3 parts of 2, 3, 4 · 6 Workbench · 7 Refinery · 8 Research · 9 Generator tier 2 · 10 Skills |
| 4 | 11 Talents and how an otter is drawn · 12 Start screen · 13 New otters |
| 5 | Nothing. |
| After the MVP | 14 Battery (reference only) |

---

## 1. Working at a device

Holds for the drill, smelter, refinery, workbench and research bench. The stove follows the otters' day document; only its power is settled here. Who works when, and who comes first, is in the work document; what happens at the device is here.

### Build 2

1. `[old]` A *place* is a drill, a smelter, a refinery, a research bench, or one of the two slots of a workbench. A place takes one otter. It is reserved from the moment the otter chooses it until the otter leaves.
2. **The 2 hours** after which an otter chooses again: work document 2.8. They hold at every place here.
   *(The old game had them for research only; a crafter stayed until all pieces of an order, up to 99, were done. The drill, the smelter and long orders never end by themselves.)* Urgent fuel does not wait for them: it takes the nearest otter at once (work document 3.5).
3. **The end of the shift:** work document 2.9. Drill, smelter, refinery and research bench stop at 19:00. A piece at a workbench is finished, but not beyond the 2 hours of rule 2; progress stays in the slot.
4. `[old]` Meals, sleep, urgent care and orders of the player interrupt device work in the order of the work document's one list (13.8). Nothing at a device is protected from them, because nothing is lost (rule 5).
5. `[old]` Progress stays in the device or slot, not in the otter. Any otter may go on with it.
6. `[tuned]` **Giving way** to somebody whose mark is better: work document 2.11–2.13. A workbench slot is given up only while the piece is below 50 %; at exactly 50 % it is finished first. All other places here are given up at any time.
   *Changed from the old game: the drill, smelter and refinery join the research bench as places that are given up at any time, because their progress stays in the device.*
7. ✕ stops the job at once: work document 1.6.
8. `[tuned]` **The worker fetches what the device needs himself; that is part of the job, not hauling.** One trip, up to 75 volume, from racks and the floor, from several places if needed. What he takes is reserved piece by piece the moment he chooses the job, and goods on their way count as taken.
   *Changed from the old game: there the materials of one piece vanished from the store at a distance. The director decided that otters carry materials. The worker does it, as the old cook did, so that a hauling column set to ✕ cannot starve a smelter or a workbench.*
9. `[tuned]` What he brings goes into the tray of the device and stays there when he leaves. If the job ends on the way, he puts the goods down where he stands. If the goods turn out to be gone, he brings what is left; with nothing left the job ends.
   *Changed from the old game: there was no way to the device, so nothing could be lost on it.*
10. `[gap]` Products collect in the device and are put out as goods next to it in lots of 25 volume, and all of them when the otter leaves or the order is done. From there it is hauling. Without room in the device and nearby the place is not offered and says "no room". *(As build 1 already does it for the drill.)*
11. `[tuned]` When a device is torn down, everything in its trays and the material of an unfinished piece comes out in full; only the price of the device itself is refunded by half. When it is moved, its switch, orders, trays and progress move along.
    *Changed from the old game: its crafting station could not be torn down at all, only moved. Here goods never vanish.*
12. `[tuned]` **The last drill and the last smelter cannot be torn down,** only moved.
    *Changed from the old game: this protected its last crafting station and control panel. Without a drill there is no fuel, and half the price does not buy a new one, so one wrong click would lose the game.*

---

## 2. Home power

*(Changed 2026-12-26, addendum 46.)* Power is written in kW, a tenth of the numbers used before. The sections below are brought in line with these rules:

- **The generator always runs at full output:** 50 kW at tier 1, 90 at tier 2. What nobody uses is lost; nothing stores power for ordinary turrets.
- **It burns a fixed amount of fuel for that:** 2 an hour at tier 1, 3 at tier 2, whatever is used.
- **The engine burns fuel directly** (section 4) and takes no power.
- **Turrets draw nothing on standby.** With the lever up they fire with what the home leaves over; with the lever down they get everything.
- **When its fuel is gone the generator stops:** no power for home or turrets. It does not start by itself. The player starts it again as soon as there is fuel in it. There is no switch to turn it off.

### Build 2

1. `[decided]` Generator 50 kW at tier 1, 90 at tier 2 (130 at tier 3, after the MVP). Drill 15, smelter 10, refinery 10, stove 5, workbench 5, research bench 5. Freezer rack 1 and potato tile 1, all the time. All *[for testing]*.
2. `[tuned]` With the lever up, power is dealt out anew every tick in this order:
   1. the freezer racks;
   2. the potato tiles that are switched on;
   3. all working devices together, from what is left;
   4. the turrets that have a target, from what is left then, in the same order as with the lever down.
   *Changed from the old game: it shut devices off one by one along a list of six grades. The director decided that freezer racks and potatoes come first and that working devices slow down together.*
3. `[tuned]` A device is *working* only in a tick in which an otter stands at it and it has power, material and room. Walking there and fetching draw nothing. A workbench draws 5 whether one or two otters work at it.
   *Changed from the old game: most devices drew all the time, even without anybody at them.*
4. `[decided]` Share = what is left ÷ the sum of the draws of the working devices, never more than 1. The progress of that tick is multiplied by the share. `[old]` If need and supply are exactly equal, everything runs at full speed.
5. `[tuned]` **Below 25 %** *[for testing]* a device counts as having no power:
   - a job at a device is offered only if the share *with this device counted in* would be at least 25 %;
   - when the share of the working devices falls below 25 %, the one that began last stops first (on a tie the higher number), one after another, until the share is 25 % or more or none is left. Its otter gets up and looks for other work.
   *Changed from the old game: a device without power was switched off whole and its otter got up. With slowing instead of switching off, otters would stand for hours at a device that hardly moves. Taking away the newest one at a time keeps them from all getting up and sitting down again in turns.*
6. `[gap]` A stove without power in the sense of rule 5 does not count as "somebody is cooking". So the rule that nobody eats raw food while somebody cooks cannot starve anyone in a power shortage. The ingredients stay in the stove.
7. `[tuned]` If freezer racks and potatoes alone need more than there is, single tiles go without power until the rest fits: **first potato tiles, then freezer racks; within a kind the tile farthest from the generator first** (columns plus rows from the generator's middle tile), on a tie the higher tile number. Exactly equal means nothing goes without.
   *Changed from the old game: same order, but no hour of waiting before a tile gets power again. That hour was against flickering, and here supply changes only when the generator stops, is started or upgraded, or the lever moves. It also closes an old hole: switching a device or the lever cleared the wait.*
8. `[old]` A freezer rack stays cold for 5 game hours without power and is fully cold again after 1 hour with power; in between it gains or loses in proportion.
9. `[old]` Lever down, or the generator stopped: every home device is off at once, otters at devices get up, progress and trays stay. Lever up: everything that was switched on is on again. The switches of section 3 are not touched.
10. `[tuned]` **Room lights draw nothing** and are never counted. They only look dimmer when home power is short, down to the floor already decided.
    *Changed from the old game: lights drew 4 for every 25 tiles at night and went off first, and work in the dark was slower. The director decided that darkness changes no rule, so 0.4 to 0.8 out of 50 would only blur the numbers. This closes the open question whether lighting draws power.*

### What the player sees (build 2)

11. `[tuned]` One calculation feeds both the rules and the screen.
    *Changed from the old game: its screen forgot the racks, so a failed freezer went unnoticed.*
12. `[gap]` A line "home power n %" appears only while the share is below 100 % (rounded down), yellow; red while a freezer rack with food has no power. Opening it lists: output, freezer racks, potatoes, working devices, and what is left over for turrets. Devices that are off by the lever or by hand are not counted as short.
13. `[tuned]` A freezer rack that holds food and gets no power shows an alarm that stands as long as it is true (raids and screen 2.5). Potato tiles only show it on the tile.
    *Changed from the old game: large devices gave one notice when they went off and one when they came back, racks gave none, although spoiled food is the worst that a shortage does.*

*Counts at tier 1 with 5 freezer racks and 6 potato tiles (11 kW). Driving takes no power, so on the way only the drill is missing:*

| Situation | Left | Wanted | Share |
|---|---|---|---|
| Anchored: drill, smelter, research bench | 39 | 30 | 100 % |
| Anchored: 2 drills, smelter, research bench, stove | 39 | 50 | 78 % |
| Anchored: 2 drills and every other device | 39 | 65 | 60 % |
| Running: every device but the drill | 39 | 35 | 100 % |

---

## 3. Switches of devices

### Build 2

1. `[old]` Every home device that draws power has its own on/off switch: drill, smelter, stove, and from build 3 refinery, workbench, research bench and potato tiles. New devices are on.
2. `[old]` **Freezer racks have no switch,** so that nobody spoils the food by mistake.
3. `[old]` Off: the draw is 0 at once, the otter there gets up, orders and progress stay, the job is not offered. Off and on again has no waiting time.
4. `[old]` Refusals in this order: no such device → draws no power. Setting the state it already has does nothing.

### Build 3

5. `[old]` Potato tiles are switched per tile, several at once if several are selected. If one tile of the selection cannot be switched, the whole order is refused. A tile switched off by hand withers like a tile without power. When the tile is torn down, its setting is forgotten.

---

## 4. The generator's fuel store

*(Changed 2026-12-26, addendum 46.)* The generator and the engine burn from this one store. On the screen the two fuels are called raw fuel (shale) and refined fuel (chemfuel). A tier 1 generator takes raw fuel only. Tier 2 takes both, shows both amounts, and the player chooses "refined first", which it starts with *[ops, for testing]*, or "raw only". The choice rules which is brought and burnt first; with "raw only" nobody brings refined fuel, and what is in there already is burnt last. The generator never stops while any fuel is in it. While it stands still otters may bring fuel, and the machine can drive on it.

When refilling starts, who goes, who is woken and "fill up now" stand in the work document (section 3). Here: how much the machine burns, what goes in, and the switch.

### Build 2 (second module)

1. `[decided]` The generator burns 2 per game hour (3 at tier 2) all the time *(Changed 2026-12-26, addendum 46)*. Driving burns 10 on top with one module and 5 more for each further one. *(Since the start with two modules, 2026-12-23: 10 with these two, 5 more for each that is bought. The examples below still count in the old way.)*
2. `[gap]` All limits given in hours are worked out from that rate at every moment: "below 5 hours" is below 50 with one module and below 75 with two. *(With addenda 18 and 46, two modules and tier 1: below 10 at anchor, below 60 on the road.)* "Half" stays 150. The hours shown drop the moment the second module is attached.

### Build 3 (chemfuel, automatic refilling)

3. `[tuned]` **The store holds one number, counted in shale.** Capacity 300. One shale adds 1, one chemfuel adds 3. *(Changed 2026-12-26, addendum 46: the order in which the two burn is the player's choice, see above; a full store runs the tier 1 generator for 150 hours at anchor and 25 while driving with the two modules of the start.)*
   *Changed from the old game: it burned one fuel only, but its store too was one number worth 30 hours. If chemfuel counted by piece, a full store would last 90 hours and one filling would cover a dark era. The gain of chemfuel is less digging, a third of the rack space and a third of the trips.*
4. `[tuned]` An otter takes the nearest fuel of the kind that is chosen first; with "refined first" it takes shale only if no chemfuel can be reached *(Changed 2026-12-26, addendum 46)*. One trip carries one kind. The amount is the smallest of: 75 volume, what can be reached and is not reserved, and the room left in the store after counting fuel on its way, divided by what one piece adds and rounded down. Refilling is finished when not even one piece fits.
   *Changed from the old game: it had one fuel. Chemfuel goes last because the workbench needs it too; until 2026-12-26 it went in when no shale was left.*
   *(Build 3, stage 1 [Claude, for testing]: also in the store shale burns first *(until 2026-12-26)*. Crumbs of less than a load are left until there is nothing better, of either kind. Chemfuel that a planned flame turret waits for is left alone, unless the machine would soon stand still or the player orders filling.)*
   *(Added 2026-12-26 [approved, for testing]: one line of notice when the fuel in the generator and the tanks lasts for less than one day of running.)*
5. *(Not built in build 3, stage 1.)* `[tuned]` **Automatic refilling can be switched off** at the generator (default on). Off means that no new refuelling job starts *while the machine is anchored*, urgent ones included; otters already on their way finish. The switch turns itself on again at the alarm two hours before the dark era and whenever the anchor starts to fold. "Fill up now" works regardless.
   *Changed from the old game: the switch held always. Here a forgotten switch would mean standing still in the dark era. It is needed because the store would otherwise swallow up to 300 shale that the player wants to refine first.*
6. `[decided]` The fuel line adds shale and chemfuel in hours, generator and the rest apart. *(Changed 2026-12-23, director:)* everything aboard counts, also what lies in the tray of a drill; otters fill the generator from there too, while driving as well.

---

## 5. Smelter

### Build 2

1. `[tuned]` **From build 2 on an otter works at the smelter** (column crafting). Without an otter it stands still.
   *Changed from build 1, where it runs by itself: the director later decided that smelting is crafting, that skill makes it faster and that it has its place in the work table. None of that means anything without an otter at it. The old game had no smelter.*
2. `[tuned]` At speed 1.0 it makes **5 steel from 10 ore per game hour** *[trial, director 2026-12-23; before: 10 from 20]*, in steps of 2 ore → 1 steel (6 s). Input tray 40 ore, output 50 steel, as in build 1. Skill changes the pace, never the amount.
   *Changed from build 1: twice its pace, because it now costs an otter's time. Steel for one basic turret then takes 4 hours of digging and 2 of smelting. An otter at level 0 still makes the 5 per hour of build 1.*
3. The place is offered when it is switched on, has power (2.5), has room, and tray plus reachable ore come to at least 2. ~~There is no order and no limit.~~ *Replaced in build 2 (director, 2026-12-22, addendum 10): steel has one stock target for the whole base, 150 at the start [Claude, for testing], with a "no limit" switch; see `otters-day.md`, 12.10.* *(2026-12-25, director, addendum 37: three ways instead, so many, until there are so many, or without end; see `otters-day.md`, 12.10.)*

1 × 2 tiles, as in build 1. Price 30 stone and 20 ore, never steel `[decided, director 2026-12-25; amounts for testing]`: a base without steel must be able to make some. *(Until then 30 steel.)*

---

## 6. Workbench

### Build 3

**Orders**
1. `[old]` Two slots, independent of each other, one otter each: at most two otters at one bench. *(Build 3, stage 1 [Claude, for testing]: one place, as at the smelter; a second bench is the second slot. There are no orders at all, only the stock target: rules 2 to 5 have nothing left to say. The bench picks its next piece itself: first what plans wait for, then the first of its products that is below its target: turret, mortar, component.)* *(2026-12-25: orders are back, one for each product of the whole base, not of a bench; see `otters-day.md`, 12.10. After the plans the bench takes them up as they were given [Claude, for testing], see OPEN_QUESTIONS, B3-R44.)*
2. `[old]` An order is one item and ~~a whole number 0–99. The number counts how often the item is made.~~ 0 or "nothing" clears the slot. ~~There is no "keep n in stock" and no endless order.~~ *(Replaced 2026-12-22, DECISIONS addendum 10: the whole base has one stock target per product, shared by every machine that makes it; work starts again at 80% of the target [for testing]; a "no limit" switch stands beside the number.)* *(2026-12-25, director, addendum 37: three ways instead, so many, until there are so many, or without end; see `otters-day.md`, 12.10.)*
3. `[old]` Refusals in this order: no such device → not a workbench → no such slot → no such item → number not allowed → not researched. Clearing never asks for research.
4. `[old]` An order stands until it is done or changed. When the last piece is finished, the number is 0 and the item stays chosen, so the player only sets a new number.
5. `[tuned]` Choosing another item or clearing brings out everything: unused material in the tray and the full material of the piece under way, as goods beside the bench. Its progress is lost and the otter gets up. Changing only the number keeps the progress.
   *Changed from the old game: the material flew back into the store.*

**Materials**
6. `[tuned]` The worker brings material for as many pieces as fit into **25 volume**, at least for one piece and never for more than the order still needs. So components are made from lots of 24 steel (8 pieces), turrets one by one.
   *Changed from the old game: material of one piece was taken at a distance when the piece began. Carrying for one piece at a time would cost about a seventh of the crafter's time (about 5 s of walking for 30 s of work); more than one lot would tie up steel that others need.*
7. `[tuned]` A slot is offered only if its tray plus reachable, unreserved goods cover one whole piece, or if a piece is already under way. Freezer racks and the floor count like material racks.
   *Changed from the old game: it did not count goods on the floor and did not subtract what others had reserved, so two jobs could want the same steel.*
8. `[old]` The material is used up in the first tick of a piece. If anything is missing, nothing is used.

**Work**
9. `[old]` A finished piece lowers the number by 1; surplus work is dropped; the same otter goes on until its 2 hours or its shift end (1.2, 1.3).
10. `[old]` Skill changes only the speed, never number or quality.
11. `[tuned]` If the power goes (2.5), the otter gets up and looks for other work.
    *Changed from the old game: there the crafter stood and waited, unlike the researcher. One rule for all devices is easier to understand.*
12. `[tuned]` Products are put down beside the bench and hauled.
    *Changed from the old game: products appeared in the store.*

**What it makes** (all *[for testing]*)

| Item | Material | Work at speed 1.0 | Needs research | Volume |
|---|---|---|---|---|
| Component | 3 steel | 30 s `[old]` | – | 1 |
| Basic turret *(made here since 2026-12-24, addendum 30)* | 40 steel *(decided 2026-12-24)* | 60 s | – | 25 *([Claude, for testing]; 20 before)* |
| Mortar *(made here since 2026-12-24, addendum 30)* | 80 steel, 6 components *(decided 2026-12-24)* | 120 s | Mortar | 25 *([Claude, for testing]; 46 before)* |
| Flame turret *(made here since 2026-12-24, addendum 33)* | 30 steel, 1 component, 20 chemfuel *(director 2026-12-25)* | 90 s | Refinery | 25 |
| Autocannon *(2026-12-26, addendum 50)* | 160 steel, 12 components *(director 2026-12-26)* | 240 s | Autocannon | 25 *[Claude, for testing]* |

*(Steel rounds and mortar shells are made here too since the file of 27 December; their amounts and the rules of loading stand in raids and screen 3.6.)*

*(The charge of the otters' shockwave launcher stood here until the director took the weapon out on 2026-12-26; raids and screen 3.4.)*

13. `[tuned]` Component crafting needs no research.
    *Changed from the old game: it cost 8 hours of research there. The director's list of six projects does not contain it, and components are needed for the second generator tier.*
14. `[gap]` A turret is an item that lies on racks and floor like other goods (volumes and the floor: work document 15.4); one trip carries it, a rack tile holds five basic turrets or two mortars. Taking it off a wall gives the same item back.
    *(Built 2026-12-24 [Claude, for testing]: both have volume 25, which is one trip of an otter and one floor tile; a rack tile holds four.)*
15. `[gap]` Building a turret directly from steel, as in builds 1 and 2, ends with build 3. A turret placed on a wall without one in store stays a blueprint and says "no basic turret in store", with a button that adds one to a workbench order. Fixing it to the wall takes as long as in build 1.
    *(Built 2026-12-24, addendum 30: the plan is the order. The workbench makes what plans wait for before anything for stock, with no order and no button. Without a bench the plan says "needs a workbench", with one "waits for the workbench". Stock targets for finished turrets start at 0 [Claude, for testing], and since 2026-12-25 (director, addendum 34) the one for components does too: the bench makes nothing for stock until the player asks for it. What a plan waits for is made at target 0. Since addendum 37 of the same day all of them are ordered by number, not kept in stock: `otters-day.md`, 12.10. A click on the sign of a material, in the top bar or in the price of a build card, opens its short description, which says where it is made.)*
16. `[tuned]` Price of a workbench: 20 stone and 10 steel, 30 s, 2 × 1 tiles, no component, no research *[for testing]*. It must never cost a component, since it is what makes them.
    *Changed from the old game: wood and stone; there is no wood here, and stone comes in only while the machine runs.*

---

## 7. Refinery

### Build 3

1. `[decided]` Needs its research. One product at a time, chemfuel or polymer, as the player chooses. *(Build 3: no polymer, because nothing uses it yet. It takes shale from the fuel tanks, or from the floor, and never from the generator.)*
2. `[tuned]` It has **one order slot with the workbench's rules** (6.2–6.5, 6.7–6.12): product and ~~number 0–99~~. *(Replaced 2026-12-22, DECISIONS addendum 10: the whole base has one stock target per product, shared by every machine that makes it; work starts again at 80% of the target [for testing]; a "no limit" switch stands beside the number.)* *(2026-12-25, director, addendum 37: three ways instead, so many, until there are so many, or without end; see `otters-day.md`, 12.10.)*
   *Changed from the old game, which had no refinery: its order system fits as it is, and a number keeps the refinery from eating the shale for the dark era without end.*
3. `[gap]` One piece: *[for testing]*
   - chemfuel: 20 shale → 10 chemfuel, 15 s at speed 1.0 (20 per game hour);
   - polymer: 15 shale → 5 polymer, 15 s (10 per game hour).
   Input tray 75 shale; the worker brings a full trip, but not more than the order needs.
4. `[gap]` The order window says what the order does to the running time: a batch of chemfuel adds 10 shale's worth, a piece of polymer takes 15 away. If the order would bring generator and racks below what the next dark era needs, the number is red. It is not refused.
5. Nothing in builds 3 to 5 needs polymer yet; the window says so. (Its first decided use is the third generator tier, after the MVP.)
6. Price 40 steel and 2 components, 1 × 2 tiles, 30 s *[for testing]*.

*Why 20 per hour: for a dark era with two modules (720) *(counted for two dark days, before addenda 32 and 46)* raw shale costs 72 hours of digging; refined it is 48 of digging and 12 of refining, and the racks outside the generator's store shrink from 4.2 tiles to 1.4. At 10 per hour refining would save no work at all.*

---

## 8. Research

### Build 3

**Projects** `[decided]` (hours at speed 1.0, *[for testing]*)

| Project | Hours | Needs first | Opens |
|---|---|---|---|
| Refinery | 16 | – | refinery, chemfuel, polymer |
| Mortar | 16 | – | mortar |
| Concrete | 16 | – | reinforced concrete walls *(added with the order for build 3; offered from stage 3)* |
| Grow lights | 16 | – | potatoes, and with them luxury meals |
| Medical bed | 12 | – | medical bed, sick room bonus *(offered from build 3, stage 4: director, 2026-12-25)* |
| Generator tier 2 | 48 | – | the upgrade of section 9 |
| Autocannon | 24 | Generator tier 2 | autocannon *(director 2026-12-26, addendum 50)* |
| Turret cooler *(not built; after the 15th file)* | 24 *(for testing)* | Refinery and autocannon | a part for railgun, autocannon and basic turret: 40 steel, 4 components, 10 refined fuel; 30% more shots for 20% more power; it can be taken off and fitted elsewhere *(director 2026-12-26, addenda 55 and 56; the numbers for testing)* |

*(The shockwave launcher, 24 hours after the refinery, was taken out on 2026-12-26 by the director; raids and screen 3.4.)*

`[gap]` A project is offered only from the build in which what it opens can be used. Otherwise it would be a trap: the old game listed several things that were never made.

**Rules**
1. `[old]` One project at a time for the whole base. The work of several benches simply adds up.
2. `[old]` One otter per bench.
3. `[tuned]` Progress is counted in hours: per game hour of work, speed (section 10) × power share × 1.25 in a laboratory.
   *Changed from the old game: it counted 12.5 points per hour. Hours are what the player plans with.*
4. `[old]` Switching to another project keeps the progress of the old one, and otters stay at their benches.
5. `[old]` With no project chosen there is no research work. Taking the choice back makes all researchers get up at once; the progress stays.
6. `[old]` A project is done as soon as its hours are reached. Surplus is dropped. What it opens can be used at once. All researchers get up. **The next project never starts by itself.** *(Changed with the order for build 3, stage 1: the player can line projects up, and the next in line starts by itself. Without one the benches rest and say so.)*
7. `[tuned]` The notice "research done, choose the next" stays on screen until a project is chosen or none is left. The bench shows the same while nothing is chosen, also at the very start. *(Built 2026-12-24; without a bench there is no notice, because nothing could be chosen.)*
   *Changed from the old game: the notice passed, and a missed one left the benches empty for days.*
8. `[old]` Refusals in this order: no such project → already done → another project is needed first.
9. `[old]` State shown, first match: done → under way → needs another project → available. Only an available one can be chosen.
10. `[old]` Research is checked only when a blueprint is placed or an order is given. What stands already works regardless.
11. `[old]` Locked things are not hidden: the card is pale with a lock, and a click names the project it needs.
12. `[old]` If the bench is gone, switched off or without power, the otter gets up; the progress stays. Lever down does the same.
13. `[tuned]` The bench warns, first match: no project chosen; "research" is ✕ for every otter; every otter allowed to research is busy with work that comes before it. *(Built 2026-12-24. Only those on duty at this hour are asked; when all of them are off, the bench says that no otter is at it.)*
    *Changed from the old game: the third is new. Research is the last column and the drills never run out of work, so with equal marks nobody would ever research, and the player should learn why.*

**Laboratory** (+25 %) *(not in build 3, stage 1)*
14. What makes a room a laboratory, what spoils it and what does not is in the body, care and rooms document (section 9, "research room"). Any number of benches; each gets the bonus. Without it there is no penalty.

**Bench**
15. `[tuned]` Price 20 stone and 10 steel, 30 s, 2 × 1 tiles *[for testing]*.
    *Changed from the old game: 40 wood and 10 steel. With 20 stone, one workbench and one research bench fit into the 60 stone at the start; stone comes in only while running.*

*Count: the seven that are built take 148 hours, 118.4 in a laboratory; the turret cooler is not counted.*

---

## 9. Generator tier 2

### Build 3

1. `[decided]` 12 components, 60 steel, after its research. Output 90 kW, up to four modules; it burns 3 an hour instead of 2 and takes refined fuel too *(Changed 2026-12-26, addendum 46)*. No date blocks it.
2. `[old]` The upgrade is ordered at the generator, which stays where it is. It can be ordered without having the material yet. `[gap]` Refusals in this order: already the highest tier → already ordered → not researched.
3. `[old]` First the material is carried to it, in as many trips as needed, as for any building (column construction). Then one otter fits it: **180 s at speed 1.0 (6 game hours), construction** *[for testing]*. Material and progress stay in the generator; any otter may go on. The 2 hours hold here too.
4. `[old]` **The generator works on at tier 1 all the while.** The new output and the higher module cap hold from the tick the work is done. There is no moment without power.
5. `[old]` Cancelling returns all material beside the generator; the progress is lost.
6. `[tuned]` Like all building it rests while the lever is down and goes on afterwards, also in a raid with the lever up (work document 8.16). It is allowed while the machine runs and in the dark era.
   *Changed from the ops' proposal "a raid only pauses the work": the pause is the lever's, as for all work.*
7. `[gap]` Refuelling goes on during the work; both reach the generator from any free tile beside it.
8. `[gap]` The order window says that a stronger generator draws larger raids. *(With build 1's numbers, 40 kW more output are 16 more signal, ~~4 to 5~~ 3 to 4 more monsters per raid.)* *(Recounted: signal ÷ 3.5 is replaced by signal ÷ 5 [for testing], DECISIONS 2026-12-22, addendum 10.)*

*Count at speed 1.0, all with one otter each: 19 hours of digging, 10 of smelting, 12 of crafting, 48 of research, 6 of fitting: 95 hours. With a researcher of level 3 the research alone takes 60 hours, in a laboratory 48. At 11 working hours a day that fits days 11–13 if this project starts by about day 6.*

---

## 10. Skills

### Build 3

1. `[decided]` Eight skills, 0–12: shooting, construction, crafting, farming, cooking, medicine, research, mining. Speed by level: 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.16, 1.32, 1.48, 1.64, 1.80, 1.96, 2.12.
2. `[tuned]` **Work speed = the larger of 0.1 and (table × malnutrition × (1 − injury)), then × mood.** At a device the power share is multiplied last. The floor of 0.1 is applied *before* mood and share.
   *Changed from the old game: same formula and same 0.1. The new floor of 0.5 belongs to the table only, otherwise hunger and injuries would stop mattering for beginners. Darkness and exposure drop out, because the new game has neither.*
3. Which work uses which skill:
   - `[decided]` mining: the drill. Crafting: smelter, workbench, refinery. Construction: building, repair, generator upgrades. Farming, cooking, research: as named. Medicine: speed of stopping bleeding, healing in a medical bed.
   - `[old]` construction also: tearing down, clearing wrecks, fixing and taking off turrets, carrying material to a blueprint counts as its column but trains nothing.
   - `[old]` no skill: hauling, refuelling, walking, changing gear. 
4. `[old]` **Shooting changes the hit chance, and from level 7 on the rate of fire (director, 2026-12-26);** the speed table does not apply to it. The numbers are in raids and screen 3.1.

**Experience**
5. `[old]` **100 per game hour of actual work, whatever the speed.** Only ticks in which the work moves on count. Walking, fetching, hauling, refuelling, changing gear, eating and sleeping give none.
6. `[old]` Needed for the next level, 0→1 to 11→12: 680, 1768, 3536, 5984, 8840, 10880, 12920, 14960, 18360, 22440, 31280, 46240. Surplus carries over, and one gain may bring several levels.
7. `[old]` At the highest level of a talent experience is kept only up to what the last step had cost: 10,880, 18,360 or 46,240.
8. `[old]` Skills never fade.
9. `[tuned]` **Shooting:** 16 × the gun's normal time between shots in seconds, for each shot fired, hit or miss: 10 for the otter gun, which fires once in 0.625 s since 2026-12-26 (16 and once a second before), so a second of shooting teaches as much as it did. Mood and injuries do not change it.
   *Changed from the old game: same amount per real second. It hangs on the shot and not on game hours, because raids are short. It cannot be farmed, since a raid has a fixed number of monsters. At about 23 shots a raid that is about 370 a raid and 4,400 in 30 days, before talent; the old game gave about 3,600.*
10. `[old]` **Medicine,** in one sum when done: stopping one's own bleeding 300, somebody else's 400, carrying somebody to a bed 150, feeding 100. Carrying and feeding count from build 3, bleeding from build 4.

**Until the start screen exists (build 3 only)**
11. `[gap]` The three otters are fixed: a miner (mining 5, construction 3), a technician (crafting 5, research 3) and a cook (cooking 5, farming 3); all other skills 1 *[for testing]*. Nobody has a talent yet: experience × 1, highest level 6. Their marks at the start follow 11.13.

*To watch: builds 1 and 2 are tuned with every otter at speed 1.0. From build 3 an otter outside its own trade works at 0.5 to 0.8, so the same crew does less. If the first dark era becomes too hard, the levels in rule 11 are the first thing to turn.*
*Pace at 11 hours of work a day: no talent 0→5 in 19 days; passion 5→7 in 11 and 5→8 in 18 days; genius 5→9 in 13 days. A crew's main skills therefore reach 7 to 9 by day 30, as in the old game.*

---

## 11. Talents and how an otter is drawn

### Build 4

1. `[decided]` No talent: experience × 1, up to level 6. Passion: × 2, up to 9. Genius: × 4, up to 12. The talent's factor also applies to 10.9 and 10.10.
2. `[decided]` Nine jobs, all equally likely: builder (construction, crafting), technician (crafting, research), researcher (research, medicine), doctor (medicine, shooting), guard (shooting, cooking), cook (cooking, farming), farmer (farming, mining), miner (mining, construction), raw talent.
3. `[tuned]` Order of drawing: job, title, age, levels, talents, further passions, always from a **random stream of its own**, so that drawing otters changes neither the ground nor the raids.
   *Changed from the old game: otters were drawn after the map from the same stream.*
4. `[old]` Title: one of the job's titles, all equally likely, text only. Age 21 to 48, evenly, no effect.

**Ordinary jobs**
5. `[old]` Main skill 4–6, second 2–4, evenly. Every other skill 0 / 1 / 2 / 3 with 45 / 30 / 15 / 10 %.
6. `[old]` First talent: among the skills of level 2 and up take the two highest; if several share a level, lots decide. One of the two gets it, weighted by its level squared (6 against 3 is 36 against 9). It is a genius with 8 %, otherwise a passion.
7. `[old]` Every other skill of level 2 and up may get a further passion: level squared × 3.5 %, at most 85 % (level 2: 14 %, 3: 31.5 %, 4: 56 %, 5 and up: 85 %). At most one genius.

**Raw talent**
8. `[old]` One skill, all equally likely, 1–2. Every other skill 0 / 1 / 2 with 50 / 35 / 15 %.
9. `[old]` Talents go to that skill and to the highest of the others (lots on a tie; a level 0 skill may get it). 6 %: both genius. 30 %: the first a genius, the other a passion. 64 %: both passions.
10. `[old]` Any other skill of level 2 may get a further passion as in rule 7. So a raw talent has at least two talents, sometimes three.

**What is shown**
11. `[old]` Passion and genius have a sign beside the skill; no talent has none.
12. `[decided]` No drawback of a genius is stored or shown until it has an effect.

**Marks at the start**
13. `[tuned]` Every column ▽, hauling ○, the column of the second skill ○, the column of the main skill ★. Nothing is ✕. Medicine is the column care. Shooting has no column: as main or second skill it sets construction to ○. For a raw talent the two highest skills count as main and second; on a tie the order of 10.1 decides.
    *Changed from the old game: mining has its own column now; everything else is the same.*

*Counted with a million draws: one talent 36.5 %, two 50.7 %, three 11.4 %, four or more 1.5 % (old game 38.0 / 51.5 / 9.5 / 1.0). A genius in 11.1 % (11.5). The eighth skill brings slightly more passions; that is left as it is. Any one skill has no talent among three otters in 47 % of draws (old 43 %).*

---

## 12. Start screen

### Build 4

1. `[decided]` Three otters at once, everything shown. Lock one, redraw the others as often as wished.
2. `[old]` At most one is locked. Locking another moves the lock; clicking the locked one releases it. A redraw changes only the others.
3. `[old]` A redraw never changes the seed or the ground.
4. `[old]` Nothing is saved before the player confirms.
5. `[old]` On the first start there is nothing to cancel, and Esc and right click do nothing. Coming from a running game, "close", Esc and right click lead back to it with the pause and speed it had.
6. `[old]` "New game" from a running game opens the screen with a new random seed.
7. `[old]` Confirming starts the run as in build 1 (day 1, 07:00; the old game began at 06:00), 1×, not paused. Hunger and rest 100, mood 50, food normal, activity normal, marks as in 11.13. No attempt is made to balance the three; drawing again is the tool for that.
8. `[tuned]` The three chosen otters are written into the start of the game in full, not the number of redraws.
   *Changed from the old game: with a stream of its own (11.3) a replay needs the result only.*
9. `[decided]` There is a second way to start, one day before the dark era. `[old]` It is a button on the same screen and skips the choice; the crew is the fixed one of 10.11.

---

## 13. New otters

Decided is only that new otters come through distress signals and a battle fought from the base. **The director keeps all other rules of rescues open (2026-12-22),** so nothing in this section is settled: it is the draft that goes to the director together with the rescue rules, before build 4. The pace of rules 1 and 3 is the director's leaning ("the old intervals, fourth otter on day 3, sixth around day 15"). *(Changed since: the fourth otter is settled in section 6 of `raids-screen.md`; it joins around days 11 to 13, so rules 1 and 2 no longer hold. From the fifth on otters are drawn at random and shown beforehand, and nothing is filled up for the player; not built. DECISIONS, addenda 40 and 44.)*

### Build 4

1. `[old]` The first signal comes on **day 3 at 09:00**.
2. `[tuned]` The otter of the first signal is drawn as in section 11 and then raised: in **crafting or mining, whichever is weaker in the crew** (the lower highest level; on a tie crafting), it has at least a passion and at least level 4. A higher level or a genius stays. That column is at least ○.
   *Changed from the old game: it was always crafting. Here the drill feeds everything too, and a note of the director's round asks for both. The old marks could leave the guaranteed skill at ▽.*
3. `[old]` Every further interval in days = 2 + random(0–1) × (2 × mean − 4), mean = 4 × present crew ÷ 3. That is 2 to 8.7 days with four otters, 11.3 with five, 14 with six, 16.7 with seven.
4. `[tuned]` No signal during a raid, in the dark era, on the day before it, or in the first 12 hours of light after it. A signal that falls into that time comes in the first hour in which it is allowed. **The next interval counts from the day the signal was due, not from the day it came,** but there are at least 2 days between two signals.
   *Changed from the old game: only raids held it back. A rescue needs a battle at the anchored base, and there is none in the dark era. Counting from the due day keeps the pace: fifth otter on day 9.6 on average, sixth on 16.1, seventh on 24.1 (old rule 8.7, 15.4, 23.4). Counting from the late day the sixth would come on 16.9 and the seventh on 25.5.*
5. *Waits for the rescue rules:* in the old game 35 % of the otters after the first arrived down, with health −10 and not bleeding (body document, section 21). If that is kept, the signal should say so beforehand, because a rescue costs a battle here.
6. `[tuned]` No signals while there are eight otters.
   *Changed from the old game: at eight it closed for good. Nobody dies here either, so today this is the same; it only does not lock a door the director may want.*
7. `[old]` A new otter starts with mood 50, hunger and rest 100, both switches normal and marks as in 11.13.
8. `[gap]` It brings its own set of combat gear, which goes to the combat rack.
   *Reason: the old game's first gear set was free for everybody. Without this a new otter could not fight until somebody made one.*

---

## 14. After the MVP: battery (reference, not to be built now)

*(Changed 2026-12-26, addenda 46 and 47: there is no fixed store of power. The great spell guns use discharge chips that are made from the power left over, carried and loaded like other ammunition; decided, not built. What follows is kept for reference only.)*

1. `[old]` 1200 stored per battery, no loss on charging or discharging, 2 % of the content leaks per game hour, also when switched off. Tearing it down loses the content. A warning when the charge falls to 20 %.
2. `[old]` Spells may use only what lies above 20 % of the total capacity, all or nothing; exactly enough is enough.
3. *To check then:* the leak was meant to stop batteries from being piled up. It holds content at 50 × the surplus. The new generator leaves 400 to 500 spare while anchored, which allows about 17 to 20 full batteries, so the leak no longer holds anybody back here. Deck space and price must.

---

## 15. Not carried over

- **No place in the new game:** power lines and separate grids, shelter battery, solar, wind, wood generator, breakdowns and repair with components, climate control and its 2 hours of waiting, tiers of the combat rack, old-world relay, radar, EMP rounds, first-aid kit (it had no use even in the old game), the penalty for work in the dark.
- **Overdrive** (× 1.4 output, × 2 fuel, heat): left out. Its heat ran on game hours, and the clock stood still in a raid then, so it would have been free power.
- **Dropped in the old game already and not brought back:** order lists with ~~"keep n in stock" or "without end"~~ *(Replaced 2026-12-22, DECISIONS addendum 10: the whole base has one stock target per product, shared by every machine that makes it; work starts again at 80% of the target [for testing]; a "no limit" switch stands beside the number.)* *(2026-12-25, director, addendum 37: three ways instead, so many, until there are so many, or without end; see `otters-day.md`, 12.10.)*, skills fading, penalties for dirty, dark or cold laboratories.

## 16. Awkward sequences, followed to the end

Good cases for tests.

1. *Lever down while a crafter carries steel:* he puts it down where he stands and changes into combat gear; the slot keeps its order and tray; after the raid the steel is hauled or fetched again.
2. *Raid over, lever still down:* the clock runs, but no device works, freezer racks live on their 5 hours of cold, potatoes wither. The screen says so and offers to raise the lever.
3. *Freezer racks and potato tiles together want 51 kW of 50:* one potato tile, the farthest, goes without; then need and supply are equal and nothing else does. Nothing is left for the stove; its cook gets up, and otters may eat raw food. Nothing is left for the turrets either, until the lever goes down.
4. *A drill is switched off by hand while a trip of ore is on its way to the smelter:* nothing changes for the smelter; what lies in the drill is put out as the miner gets up.
5. *Two otters take the last 3 steel for a component and for a wall:* the first to choose reserves it; the other job is not offered.
6. *A ▽ crafter at 49 % of a mortar, a ★ crafter comes free, the second slot is empty but has no order:* the ▽ gives way. At 50 % he finishes.
7. *The number of an order is set to 0 while a piece is at 90 %:* its material comes out in full, the progress is lost. Lowering 5 to 1 instead keeps it and ends after this piece.
8. *All shale has gone into the refinery and the store falls below half:* at tier 2 with "refined first" chemfuel goes in, three for one. Otherwise the generator burns what it has and stops; the notice comes a day before *(Changed 2026-12-26, addendum 46)*.
9. *The tier 2 work is at half when the lever goes down:* it rests with material and progress in the generator; output stays 50 kW for the fight.
10. *Everybody has ★ on mining and there are as many drills as otters:* nobody crafts or researches, by the player's choice; the bench says why.

## 17. Open for the director

Nothing fatal. Everything above is built without asking, except section 13 (new otters): it waits for the rules of rescues.

## 18. What was checked and what was not

- Checked by small scripts: the draw of otters (a million), the pace of levels, shares of power, refining against digging, the bill of tier 2, the days on which signals come, the leak of batteries.
- Read in the old game's code and settings and found to agree with the handbook: power, crafting, research, experience, drawing of otters, start, joining, giving way. The old game's tests were not run.
- After the five documents were joined, fuel, the drill and the smelter ran in a small model (without giving way, power shares or skills, and without a map; work document, section 22).
- Not checked: nothing here has been built or played. Prices and times marked *[for testing]* that have no old value (smelter, refinery, turrets at the workbench, bench prices) are reasoned, not measured.
