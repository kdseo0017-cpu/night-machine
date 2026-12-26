# The otters' day — old rules carried over

*(Changed 2026-12-23, director: there is no drill on the deck any more. Stone and ore are dug outside by hand, and a rig on the hull pumps shale. Where this document says drill, see `docs/DECISIONS.md`, "mining goes outside", and `docs/OPEN_QUESTIONS.md`, B2-R46 and B2-R47.)* *(Since 2026-12-26, addendum 47, shale is called raw fuel and chemfuel refined fuel.)*

This document carries the old game's rules for hunger, sleep, mood, the daily schedule, food and cooking over to the new game, by the director's order of 2026-12-22: the old rules are used almost as they are; each was first checked for the trouble it would cause here; medium and weak trouble was tuned and is marked; fatal trouble would go to the director.

**Open for the director:** nothing. No old rule in this field turned out to be fatal. The one closest to it, overwork, is cured by two numbers (rules 3.4 and 6.3–6.4).

Its neighbours in the same series: work, goods and building; raids and screen; power, research, crafting and skills; body, care and rooms. A rule that belongs to one of them is only named here ("see the ... document").

## How to read it

- `(old)` — stands as it was in the old game. `(decided)` — the director's decision for the new game, repeated where a maker needs it. `(tuned)` — an old rule that was changed; the italic line under it says how and why. `(gap)` — the old game had no answer because the thing did not exist there; a small rule that closes the hole, *[for testing]*.
- All numbers are *[for testing]* unless a decision fixes them.
- **Two units.** Needs, sleep, malnutrition, exhaustion, mood drift, memories, growth, spoiling and cold run in **game hours on the colony clock** (1 h = 30 s = 900 ticks at 1×). Work, eating, walking and gear changes run in **real seconds** (30 ticks/s). An old work amount of 100 is 10 s. Copying old tick numbers would make everything three times too fast.
- The colony clock runs on in a raid, whatever the lever *(Changed 2026-12-26, addendum 46)*. Until then it stood still while the lever was down in a raid.
- "At or below", "below" and "at or above" are meant exactly. Gauges run from 0 to 100, malnutrition and exhaustion from 0% to 100%. A value within 1e-9 of an end is set to the end, because "exactly 0" and "exactly 100" decide things. (old)
- Every check in a tick uses the values from the start of that tick. (old)

---

# BUILD 2

## 1. Hunger

1.1 Hunger starts at 100 and falls. Light work empties it in 16 h: 6.25 per hour. (decided)

1.2 The rate is multiplied by what the otter does: sleep 0.45, rest 0.70, light 1.00, heavy 1.35, which gives 2.81 / 4.375 / 6.25 / 8.44 per hour. (decided)

1.3 The first line that fits counts: down → sleep; asleep → sleep; eating → rest; carrying anything → heavy; walking → light; otherwise by the work in hand. Nothing in hand → rest. (old)

1.4 Work by tier. (tuned)
  - Heavy: drill, building, repairing, clearing and demolishing, sowing, harvesting, hauling, refuelling, loading a device.
  - Light: cooking, going to a patient and feeding it, workbench, smelter, refinery, research.
  - Rest: standing idle, changing gear, standing in combat gear.

  *Changed from the old game: the drill, refuelling and loading a device got a tier, because the old list does not know them; they follow their nearest old relatives (mining, hauling).*

1.5 Below 15 the otter is hungry, at exactly 0 it starves. Exactly 15 is not hungry. Hunger itself does no harm except to mood. (old)

## 2. Malnutrition

2.1 At hunger exactly 0 malnutrition rises by 100% in 72 h. At any hunger above 0 it falls by 100% in 120 h. (decided)

2.2 While malnutrition is above 0 and hunger is above 0, hunger falls 1.25 times as fast. (decided)

2.3 At or above 15%: work and walking 10% slower. At or above 40%: 25% slower. At or above 70%: 50% slower. Only the highest step counts. (decided)

2.4 At 100% the otter goes down. (decided)

2.5 Nobody dies of hunger or exhaustion. A downed otter gets up in the tick in which all of these hold: malnutrition below 70%, exhaustion below 50%, and its health allows it. The health part is in the body document. (old)

2.6 At the moment of going down the job ends, its reservations are freed and what the otter carries falls at its feet. (old)

2.7 When every otter is down the game is lost, whatever the cause. A sleeping otter is not down. (decided)

## 3. Rest and exhaustion

3.1 Rest starts at 100 and falls by 5 per hour while awake, whatever the otter does. (decided)

3.2 Asleep it rises by 12.5 per hour in a bed and by 8.75 on the floor (0.7 times). (decided)

3.3 At rest exactly 0, awake, exhaustion rises by 100% in 12 h. (old)

3.4 At rest above 0 exhaustion falls: by 100% in **72 h** for an otter that is up or in ordinary sleep; by 100% in **12 h** for an otter that is down or lying on rest cure. (tuned)

  *Changed from the old game: it fell in 12 h for everybody, because in the new day overwork would then cost nothing. See 6. The 12 h stay where the otter does nothing but recover.*

3.5 At 100% the otter goes down and gets up by 2.5, after about 6 h. While down it counts as asleep on the floor, also when it lies in a bed. (old)

3.6 Exhaustion has no steps of slowness. Its price is the mood loss at rest 0 (13.6). (old)

## 4. What an otter does first

4.1 **What comes before what stands in one list for all five documents: work document, 13.8.** The needs in it, from the top, and when each holds: (old)

| Line | Holds when |
|---|---|
| Critical meal | hunger is 0, or malnutrition ≥ 40% and hunger < 15 |
| Forced sleep | rest is 0; an otter on overwork instead: it is worn out (6.4) |
| Warning meal | hunger < 15 |
| Ordinary meal | the start line of its food switch (7.1, 7.2) |
| Ordinary sleep | see 5.6; overwork 6.2; rest cure always |

  Between the warning meal and the ordinary meal stand repairing outer walls in a raid, mending after one and giving the gear back; urgent fuel and care stand above all of them.

4.2 All three meal lines also need two things: the meal condition of the food switch, and food the otter can reach and may eat (7.4, 8.6, 8.7). If one is missing, the line does not hold and the next one is looked at in the same tick. So an otter without food goes on working. (old)

  Care for a downed otter picks its helper before this list; the helper is off the list until the care is done (body document). (old)

4.3 Critical meal, forced sleep and warning meal cut any work on the spot. What the otter carries falls at its feet. The ordinary meal, ordinary sleep and giving back the gear cut only jobs that 4.4 does not protect. (old)

4.4 Protected from the ordinary lines, that is, finished first: cooking, from the first ingredient fetched to the finished dish, and any load in hand until it is where it belongs. The rule stands in the work document (11.4). (old)

  Everything else is dropped at once for them: drill, building, repair, sowing, harvesting, research, workbench. (old)

4.6 No need ever cuts: a meal under way (walking to it included); a move the player ordered; stopping bleeding, carrying or feeding a patient; an urgent refuelling trip under way; a change of clothes that has begun. (tuned)

  *Changed from the old game: the refuelling trip was added, because a tired otter would otherwise drop the shale and pick it up again every tick; the change of clothes, because the call to bed would begin it anew every tick (4 s, work document 13.7).*

4.7 An otter called to fight (lever down, or its own stance on) skips the whole list. It neither eats nor sleeps by itself. (decided) Its hunger, rest and exhaustion go on meanwhile, in a raid too *(Changed 2026-12-26, addendum 46)*; no rule keeps it awake.

4.8 A sleeping otter does not use the list. It wakes only by 5.9. (old)

4.9 Work cut off by any of these lines keeps its progress and its materials in the thing worked on, and any otter may go on with it: the dish in the stove, the half-sown or half-harvested tile, the wall. (tuned)

  *Changed from the old game: cooking, sowing and harvesting lost their progress when cut, because the director decided on 2026-12-19 that domestic work keeps progress and materials.*

## 5. The day, sleep and beds

5.1 **The day** (decided): bedtime 22:00–6:00, free 6:00–7:00, work 7:00–19:00, free 19:00–22:00.

5.2 **Night shift** (decided), switched per otter: the same day moved by 12 hours. Bedtime 10:00–18:00, free 18:00–19:00, work 19:00–7:00, free 7:00–10:00. Wherever this document names an hour, the night shift reads it 12 hours later.

5.3 From 19:00 to 22:00 an otter takes no new job, and from 6:00 to 7:00 it eats and gets ready. What is finished, what stops at 19:00 and what is taken at any hour stands in the work document (2.3, 2.8, 2.9). (old; tuned for the hour from 6 to 7)
    - An otter that has had two hours of the evening to itself keeps a small good memory of it: mood +3 for 24 hours *[for testing]*. A meal in between is part of the evening; work, a raid and the hours before the dark are not. On overwork there is no evening. There is no gauge for it. (decided 2026-12-23; the size for testing)

  *Changed from the old game: there otters took work from 6:00, because the director decided "work from 7".*

5.5 In work time low rest alone never sends an otter to bed. Only rest 0 does. (old)

5.6 **Normal sleep** holds outside work time when rest is 25 or below; and in bedtime also when rest is below 75. An otter with rest 75 or more in bedtime that has not slept yet goes on taking work until it falls below 75. (decided)

5.7 A sleeper stays in bed until its rest is 100 **and** its bedtime is over. Asleep in work time (after rest 0) it gets up at rest 100. (decided)

5.8 An otter whose sleep was cut in its own bedtime goes back to bed when the reason is gone, whatever its rest is, until bedtime ends. (tuned)

  *Changed from the old game: at 75 or more it went to work in the middle of the night, because there nothing bound sleep to the clock; now "in bed until 6" does.*

5.9 What wakes a sleeper: a critical meal, if the lines of 4.2 hold; the alarm; the call for urgent fuel (section 9); a move ordered by the player; its bed going away; going down; its activity switch turned to or from rest cure. On rest cure also an ordinary meal, and the call to carry or feed somebody when nobody else can (body document 4.2). From build 4 also a call to stop bleeding. After a meal it goes back to bed. (old)

5.10 **Ordinary sleep is off** for every otter that is not on rest cure (tuned)
  - from a raid's alarm to the end of the raid while the lever is up;
  - from the departure warning (two hours before the dark era; no raid starts in the last six) until the machine departs or the dark era begins.

  Everything else stays: all meals, forced sleep, rest cure. Otters take work whatever the hour, in a raid the outer walls first (work document 7.4); an ordinary meal waits only for those walls.

  *Changed from the old game: it only slowed the stroll at an alarm, because here the alarm wakes everyone and the otters would lie down again in the next tick. The departure warning comes at 22:00, exactly at bedtime. An otter that lay down at 21:00 still has rest 27 at midnight.*

5.11 **Which bed.** Beds have no owners. A healthy otter takes a bed in a bedroom first, then the nearest; the whole order, also for patients, is in the body document (section 8). (old)

5.12 Without a free, reachable bed the otter sleeps on the floor where it stands, and does not move over when a bed becomes free. (old)

5.13 When a bed goes away under a sleeper, the sleep ends and the list of section 4 decides anew. (old)

5.14 Turning an otter to or from the night shift takes effect at once. No transition is needed: whatever the hour, no exhaustion builds up (checked for all 24 hours). (gap)

5.15 **The watch of a dark night** (decided 2026-12-24; how, for testing). In the nights of the dark era one otter keeps the watch if it can do so without harm. In the evening, from 18:00 on, also in the evening before the dark comes, the most rested one goes to bed as soon as nothing is left for it to do. It gets up as soon as its rest lasts until the morning, or until the light if that comes first, and keeps the watch; while it does, ordinary sleep does not call it, and it takes no work but the generator's. When the watcher would be allowed to sleep (5.6) and another one is no longer sleepy and an hour of sleep ahead of it, they change places. While all are kept awake before the dark, nobody goes to bed early. Below rest 50 nobody keeps the watch: it goes to bed, and an empty post is better than a worn-out otter. Night shift, overwork, rest cure and combat gear keep an otter out of it.

*What this day looks like (own count): bed at 21:00 with rest 25, rest 100 at 3:00, up at 6:00, about 11.6 h of work. Hunger at 25 costs one meal, about 1.8 a day. An otter that goes to bed just above the start line reaches hunger 0 just before 6:00, so nobody starves in bed.*

## 6. The activity switch: normal, overwork, rest cure

6.0 One switch per otter, and one button that sets all. Setting the value it already has does nothing. (old)

### Overwork

6.1 Bedtime is 0:00–4:00, work time is 4:00–24:00; no free time. With the night shift: bedtime 12:00–16:00. (decided)

  The night-shift half is a *(gap)*: the old game had dropped its night shift before the switch existed.

6.2 In that bedtime it always goes to bed, whatever its rest. Outside of it rest 0 does not stop it. It gets no speed bonus and never strolls. (old)

6.3 It gets up when its bedtime is over, its rest is 25 or more and its exhaustion is **below 50%**. All three must hold. (tuned)

6.4 At exhaustion 85% or more it is **worn out** and is forced to sleep. It stays worn out until exhaustion is below 50%, also when an alarm or a trip for fuel wakes it in between. An otter whose bedtime ends with exhaustion at 50% or more counts as worn out as well. (tuned)

  *6.3 and 6.4 changed from the old game: it got up again just below 85%, and exhaustion faded in 12 h instead of 72 h (3.4), because the new day would make overwork free of charge.* The count behind it, one otter over 30 days:

  | | hours of work a day, mood counted in | against normal |
  |---|---|---|
  | Old game, normal | 17.7 (otters got up at 2:00 and worked) | |
  | Old game, overwork | 19.3 | +9% |
  | New day, normal | 12.5 | |
  | New day, overwork with the old numbers | 19.3 | **+54%, for good, at no cost** |
  | New day, overwork as tuned here | 13.7 | +10% |
  | — its first two days | 18.4 | +53% |

  So overwork is what it was: a push of about two days, paid back with a day in bed. The decided numbers (4 h of sleep, 20 h of work, the 85% line) stay. Watch in play: a player who switches by hand all the time, two days on and one off, or with rest cure in between, still gets about 36 to 39% more, for a switch a day.

6.5 When exhaustion reaches 50% on the way up, the game says once that this otter is overworking and close to exhaustion. The notice is ready again below 40%. Switching overwork on at 50% or more says it at once. (tuned)

  *Changed from the old game: the 40% is new, because without a gap the notice comes back whenever the value swings around 50%.*

6.6 A worn-out otter in bed shows how long it will sleep: (exhaustion − 50%) × 72 h, at most about 25 h. Rest cure is the quicker way: from 85% to 0 in about 10 h. (gap)

6.7 Turning a worn-out otter back to normal ends "worn out"; the rules of section 5 count from that tick. (gap)

### Rest cure

6.8 Rest cure stands in the body document (section 7): it lies down at any hour, gets up for an ordinary meal, is called for care and fuel only when nobody else can go, and turns itself back to normal when exhaustion is 0 and rest 100 (from build 4 also only at full health). Three things belong to the day:
  - Its sleep leaves no good-sleep memory. When rest cure ends in bedtime the otter stays in bed until bedtime is over, and that end counts as ordinary sleep. (tuned)
    *Changed from the old game: the second half is new, because 5.7 now binds sleep to the clock.*
  - The departure warning does not get it out of bed; the alarm lets it lie down again at once while the lever is up. The lever calls it like everybody. (decided for the lever; the rest is a gap)
  - Lying down does not heal malnutrition faster, so malnutrition is no reason to stay. (old)

## 7. The food switch: normal and sparing

7.0 One switch per otter, and one button that sets all. (old)

7.1 **Normal**: the meal lines may start at hunger 25 or below. (old)

7.2 **Sparing**: they may start at hunger 20 or below **and** at least 23 h after the *start* of the last meal. Without a last meal the second part holds. This binds the critical meal too: a sparing otter at hunger 0 waits for the 23 h. (old)

7.3 The clock of 7.2 runs on for every otter whatever its switch, so switching back and forth does not reset it. Being fed (10.2) starts it anew. (old)

7.4 What each may eat, in order: (decided for normal; old for sparing)
  - Normal: fine meal → simple meal; if neither is there, the **fallback**: preserved meal → raw mushroom.
  - Sparing: simple meal → fine meal → preserved meal → raw mushroom. All of these are its regular food, so it has no fallback.

*What sparing costs (own count, simple meals): on heavy work 10% slower from day 5, down on day 10 (old game: day 9). On light work slower from day 11, down after about five weeks. Idle: never. For three to four days it halves the food at no loss of work: made for a shortage or a dark era.*

## 8. Eating

8.1 The otter reserves one piece, walks to it, takes it and eats it standing on that tile. Racks can be walked on. There are no tables. (old)

8.2 One piece takes 7.5 s. Only a finished piece counts: nutrition is added, what goes over 100 is lost. (old)

8.3 If hunger is then below 80, the same food lies on the same tile and nobody else has reserved it, it eats another. At exactly 80 it stops. (old)

8.4 A meal that is cut leaves the whole piece at the otter's feet and gives nothing. (old)

8.5 Nutrition: simple, fine and preserved meals 80, a raw mushroom 30. (decided)

8.6 Within one line of 7.4: least fresh first, then nearest (tiles across plus tiles down); food that never spoils last. Left out: pieces reserved by others, stacks reserved for hauling, food without a path. (old)

8.7 **While somebody cooks, nobody takes the fallback**, not even at hunger 0; the meal is seconds away. "Cooks" means: an otter has a cooking job, fetching ingredients included, **at a stove that gets at least 25% of the power it wants**. (tuned)

  *Changed from the old game: the condition on power is new, because the old stove stopped and dropped its dish when power failed, while here it only slows down. Otters would stand hungry beside mushrooms for a dish that never gets done.*

8.8 The ban of 8.7 does not hold for sparing otters: to them raw food is regular food. (old) What a patient gets while somebody cooks: see the body document.

## 9. Fuel, hunger and sleep

Who goes when fuel is urgent, who is woken and what a trip may be cut by stands in the work document (3.5–3.8); its place among the needs in 13.8 there. What concerns the day: a woken otter makes one trip and goes back to bed by 5.8, whatever its rest; an otter at rest 0 or worn out is woken only when there is nobody else, and its state does not send it back before the trip is done.

## 10. An otter that is down

Who helps, carrying, beds for patients, feeding and getting up are in the body document. What concerns this one:

10.1 While down, hunger falls at the sleep rate (2.81 per hour) and rest rises at the floor rate (8.75). (old)

10.2 Being fed (hunger below 50, by the patient's own food switch; body document, section 6) does not wait for the 23 h and starts them anew. (old)

10.3 With food an otter that starved is up again after about 36 h (100% → 70% at 120 h), one that collapsed from exhaustion after about 6 h. (old)

## 11. Combat gear and needs

11.1 When an otter is released (lever raised, or stance off) and is eating, sleeping, carrying or feeding or under a move order, it finishes that first and then hands back its gear. (decided; how the gear goes back: work document 13.7)

11.2 Otherwise it goes back at once, before an ordinary meal and before **any** sleep. A critical or a warning meal comes first. At rest 0 the otter takes the gear off where it stands (4 s) and then goes to bed. (tuned)

  *Changed from the old game: there needs cut the way back to the rack and an otter could sleep eight hours in combat gear. Here such a sleeper cannot be sent for fuel, and a whole crew released at rest 0 could not have saved a machine that runs dry in the dark (work document 18.17).*

11.3 An otter in its own combat stance does not eat or sleep. The game says so once when it becomes hungry (below 15) and once when its rest reaches 0. (gap)

11.4 When a raid is over and the lever is still down, the screen says so and offers to raise it (decided). The offer names hungry (below 15) and tired (rest 0) otters. (tuned)

  *Changed from the old game: the names are new, because this is the one way a well-fed crew can collapse: rest 0 after 18 to 20 h, all otters down after about 30 h — five minutes at 3×.*

## 12. Mushrooms, kitchen, stores, rooms

### Mushrooms

12.1 A mushroom tile is marked anywhere on the deck, free of charge, and is there at once. It can be walked on, has no health, monsters ignore it, goods may lie on it. Removing it is immediate, takes the crop along and gives nothing back. (old)

  *Changed 2026-12-25 (director, addendum 34): the tile is a mushroom rack. It costs 5 stone and takes 4 s to build [for testing], brought and built by an otter like the other racks, and taking it down gives half back. Several are still planned with one stroke, and it can still be walked on. A crop on a rack that is to be taken down is neither sown nor harvested any more; it is gone with the rack [Claude, for testing].*

  *Changed 2026-12-26 (director): a crop that goes with its rack is not lost any more, see 12.5a. A rack for one crop is built over a rack for another without an order to take that down (12.5b).*

  It follows the old open field, not the old powered mushroom rack, whose rules go to the potato (build 3).

12.2 It needs no power and no light. It grows once a game hour by 1/72 and gives 6 mushrooms after 3 days. (decided)

12.3 Empty tiles are sown and ripe tiles (exactly 100%) harvested by themselves, one otter per tile, growing column. Sowing 10 s, harvesting 10 s. The harvest falls on that tile, fully fresh. (old)

12.4 A ripe crop waits on its tile and does not spoil there. (old)

12.5 **Stock limit.** Ripe tiles are harvested only while there are fewer raw mushrooms on hand (racks, floor, in hands) than the limit. Default: 8 per otter, so 24 for three — one freezer rack full. The player sets 0–200; until then the number follows the size of the crew. (tuned)

  *Changed from the old game: it harvested without end, because the old store was large and the new deck is not. Eight tiles for three otters leave 168 surplus mushrooms after 40 days, seven rack tiles full; with the limit it stays at 24 and nobody eats less.*

12.5a **A crop that is not ripe is worth something** *(director 2026-12-26: in proportion to how far it has grown, but clearly less than that)*. Harvested before it is ripe it gives half of the share that has grown, in whole pieces, rounded down *[half: for testing]*. A mushroom rack gives 1 from 24 h and 2 from 48 h on, and all 6 when it is ripe after 72 h; potatoes 1 from 39 h and 2 from 77 h on, 5 when ripe after 96 h. So waiting always yields more an hour. A withered crop counts by what is left of it.

  - Whoever takes a rack down, or builds another in its place, takes the crop with it: all of a ripe one, that share of one that is not. A cancelled order gives nothing.
  - **Harvest now:** the card of a rack has a button that has it harvested as it is, by whoever grows, in the time of a harvest; then it is sown again. It says what that gives and what waiting would give. The same button takes it back. A ripe rack that waits because there is enough is harvested by it as well. *(Added 2026-12-26 [ops, for testing]:)* such an order goes before all other work of the table for every otter whose growing mark is not ✕, one otter for each rack, also when it is at something else; a load in its paws and a dish that has been begun are finished first, and whoever digs outside fills its load. Needs, a fight, an order by hand and mending after a raid come before it. When there is no room to lay the harvest down the order waits, and the card says so.

12.5b **One crop in the place of another** *(director 2026-12-26)*. A rack for one crop that is ordered over a rack for another takes its place: the same otter takes the old one down and builds the new one. The old one grows on, and is sown and harvested, until everything the new one needs is there; nothing is given up in a raid. This holds among racks for crops only: everything else that stands is refused as before (`work-goods-building.md`, 8.23).

### The stove

12.6 A stove is 2×1, has 150 health, takes 30 s to build and costs 20 stone and 10 steel, like the workbench *(director 2026-12-25, amounts for testing; until then 36 steel)*. (tuned)

  *Changed from the old game: 30 steel and 2 components, because there are no components yet; one counts as 3 steel, as with the freezer rack. From build 3 on it was to be 30 steel and 2 components again; addendum 37 of 2026-12-25 replaced that with the price above.*

12.7 It draws 5 kW *(50 in the old numbers, addendum 46)* only while somebody cooks. When home power is short it slows down by the share it gets. While that share is below 25%, no new dish is started. (decided; the 25% belongs to 8.7)

12.8 Dishes: simple meal 1 mushroom, 12 s; fine meal 2 mushrooms, 18 s. Speed is 1.0 in this build, times mood (13.3), malnutrition (2.3) and kitchen (12.24). (decided)

12.9 One otter per stove, one piece at a time. It reserves the ingredients, fetches them all, then cooks. In one go it fetches for all the dishes that the targets still want, as far as it can carry and the stove holds (18 mushrooms *[for testing]*; director, 2026-12-24); without a limit, for as many as it makes in one stint of two hours. What lies in the stove shows in its window. While the stove is switched off it is carried out again, into a rack or else on the floor beside; only what a begun dish needs stays in. It takes the least fresh first, then the nearest. The dish falls at its feet, fully fresh. Cooking never fails. (old)

12.10 **Targets.** One number per dish for the whole base. Default: none, the stove cooks nothing until the player asks for it. (director, 2026-12-25, addendum 34; before it simple 6, and until 2026-12-24 fine 6, simple 3)

  *A stove without a target rests, and says so like any machine that has nothing to make. The start on the last day comes with a kitchen at work: its target for simple meals is 6 [Claude, for testing].*

  *Build 2 (director, 2026-12-22, addendum 10): meals follow the common rule for stock targets. Each product has one target for the whole base; work stops at it and starts again below 80% of it, or at once when it is raised above the stock; a "no limit" switch stands beside the number. The number runs from 0 to 99 [Claude, for testing]. The old limit of 30 and the one-by-one refill are gone.*
  *Changed 2026-12-25 (director, addenda 37 and 39): what a machine makes is ordered in one of three ways, for every product, one order per product for the whole base:*
  - *So many: that many more are made, whatever lies aboard. The number goes down by one with every finished piece, and at 0 the machine rests.*
  - *Until there are so many: the stock target above, with its restart line.*
  - *Without end: it takes the place of the "no limit" switch.*

  *Each way keeps its own number. Changing the way or the number lets a piece that is begun be finished. What a plan waits for is made without any order and is never taken off one. Turrets, mortars, flame turrets and components are ordered by so many, at 0 when a game begins; steel, refined fuel and meals until there are so many, with the numbers they had [Claude's reading of the director's words]. Whatever the document calls a target below stands for all three.*

12.11 Dishes are looked at in the order fine → simple. The first one whose count (racks, floor, hands and dishes in work) is wanted by its target (12.10) and whose ingredients are all there is made. Lowering a target does not stop a dish in work. (old)

12.12 **When food is short, only simple meals.** While all food on hand lasts less than 2 days (15.1), the stove makes simple meals only, until fine and simple meals together reach the two targets added up. The stove says why. (tuned)

  *Changed from the old game: fine meals always came first, because they take two mushrooms for the same 80 nutrition and the new fields are small. With four tiles and the default targets three otters spend 163 hours each at hunger 0 within 30 days; with this rule almost none (0.2 h). With six tiles it changes nothing.*

12.13 When the lever goes down or the cook is called away, dish and ingredients stay in the stove, do not spoil and are finished by whoever comes next. If the stove is wrecked or taken down, the ingredients fall on the floor. (tuned)

  *Changed from the old game: the dish was lost and the ingredients dropped; same reason as 4.9.*

### Spoiling and cold

12.14 Freshness runs from 100% to 0, once a game hour. Cooked meals last 72 h, raw mushrooms 480 h, preserved meals for ever. (old)

12.15 It is equally fast everywhere: floor, material rack, freezer rack without cold. There is no temperature. In a hand, in the stove and in a freezer rack that is cold it stands still. Cold never brings freshness back. (old)

12.16 The same food on one tile is one stack; putting more on it averages the freshness by number. Only the same food is averaged. (old)

12.17 At 0 the stack is gone, jobs aimed at it end, and the game says so. (old)

12.18 Each freezer rack has a cold gauge from 0 to 1: with power it fills in 1 h, without power it empties in 5 h. Above 0 it stops spoiling completely; at 0 not at all. A new rack starts at 0. (decided for the 5 h; old for the rest)

12.19 While the lever is down after a raid home has no power: the freezer rack shows how many hours of cold are left. (gap)

### Racks

12.20 Volumes, which rack is better for what, and when food moves from rack to rack stand in the work document (5.3–5.6, 6.4–6.6). In short: food that spoils goes to a freezer rack, else a material rack, else the floor; preserved meals to a material rack. A meal in a material rack moves on once a freezer rack has room, which build 1 does not do yet.

### Rooms

What counts as a kitchen or a bedroom, and what breaks it, is in the body document.

12.24 In a kitchen cooking is 30% faster. (old)

12.25 A good sleep in a bedroom gives +10 instead of +5, never both (13.7, 13.9). (old)

## 13. Mood

13.1 Mood starts at 50, also for newcomers. Its goal is 50 plus the sum of everything that holds now, kept between 0 and 100. (decided)

13.2 Every 4 game minutes (60 ticks) mood moves toward the goal and never past it: up at 12 per hour (0.8 a step), down at 8 per hour (0.533 a step). It is kept as a fraction and rounded only on screen. Downed otters count too. (old)

13.3 Steps; "from" includes the number. (decided)

| Mood from | Name | Work speed | Fire rate | Hit chance |
|---|---|---|---|---|
| 0 | listless | ×0.70 | ×0.80 | −8 points |
| 20 | gloomy | ×0.85 | ×0.90 | — |
| 40 | calm | ×1.00 | ×1.00 | — |
| 60 | lively | ×1.08 | ×1.08 | — |
| 80 | thrilled | ×1.15 | ×1.15 | +5 points |

13.4 Work speed counts for the drill, building, repair, sowing, harvesting, cooking, workbench and research. It does not count for walking, hauling, refuelling, loading, caring, eating and changing gear. Fire rate and hit chance count for the otters' own guns, never for turrets. (old)

13.5 **While a raid is active mood may slow a repair but never speeds it up** beyond the limit for repairs in a raid (work document 7.5). Between raids it counts both ways. (tuned)

13.6 What holds as long as the state holds: (decided)
  - rest 0: −12; rest above 0 and below 15: −4 *(old)*;
  - hunger 0: −10; hunger above 0 and below 15: −4;
  - malnutrition from 40%: −8; from 70%: −14 instead.

13.7 Memories. Each holds once; having it again only moves its end. It is over in the tick its time is up. (old)

| Memory | Mood | Lasts | Given when |
|---|---|---|---|
| Good sleep | +5 | 18 h | see 13.9 |
| Good sleep in a bedroom | +10 | 18 h | see 13.9; replaces the one above and the other way round |
| Slept on the floor | −4 | 18 h | whenever a sleep on the floor ends, for whatever reason; lying downed does not count |
| Fine meal | +5 | 24 h | a piece is finished |
| Raw mushroom | −4 | 24 h | a piece is finished; stands beside a fine meal |
| Kills | +1 each, at most 5 | 5 h | what earns a point is in the raids document |
| Victory | +12 | 24 h | a raid ends, whatever way, the dark era swallowing it included |

  Simple and preserved meals give nothing.

13.8 Kill, victory and "an otter is down" are shared by all and change the mood **at once** by the same amount; the goal changes too. (old)
  - An otter that is down: −8 for each of the others, at most two counted (−16); given back at once when it gets up.
  - Victory wipes the kill memories. In the goal it counts once, but each victory raises the mood at once.

13.9 Good sleep is given when the otter **leaves its bed with rest 100, whatever the reason**. Whether it was a bedroom is judged at that moment. (tuned)

  *Changed from the old game: it was given on waking up by itself at 100, because otters now lie in bed from 3:00 to 6:00 with rest 100 and an alarm in between would take the memory away for nothing.*

13.10 Below 20 the game says once that this otter's mood is very low; the notice is ready again at 25 or more. (old)

13.11 There are no mental breaks and no gauge for recreation. Switches carry no mood loss of their own; only what follows from them does. (decided)

*Known and left as it is: a fine meal with a shared bed reaches exactly 60, a simple meal with a bedroom also 60, both together 65. Either is enough for "lively"; having both is a cushion that pays after a victory (77) and once pain exists (build 4).*

## 14. Walking, giving way

Both stand in the work document: the stroll to an ordinary meal or to bed (12.3), and giving up the stove to somebody whose mark is better (2.11, 2.12: not from 50% of the dish on).

## 15. Food on screen

15.1 **Days of food** = nutrition of all food in racks, on the floor, in the stoves and in hands ÷ (otters × 150), downed otters included. Shown as whole days, rounded down; rules use the exact value. (old)

15.2 Green from 3 days, yellow below 3, red below 1. (old)

  *Known and left as it is: the default stock (9 meals, 24 mushrooms) swings around 3 days, so with six tiles the number is yellow on about half of the nights. Whoever wants more raises the targets. If yellow stops meaning anything in play, 2 days, the length of the dark era then (4 now, on trial), is the next value to try.* *(Changed 2026-12-25: there is no default stock of meals. See DECISIONS "2026-12-25 (addendum 34) — build 3 with shelled monsters played: corner turrets, no stock targets, fronts of machines, a light version".)*

15.3 The food crisis notice comes when the food lasts less than 1 day (exact value) and goes at 1.2 days. (tuned)

  *Changed from the old game: it came below 2 pieces per otter, because a raw mushroom counted as much as a meal there, and a harvest gives six.*

15.4 **Will the food last?** — for the quiet notice one day before the dark era, for the line that opens, and for the drop to 1× during it. Food lasts when (food on hand + 30 for every mushroom on tiles that are ripe or will be ripe before the light returns) ≥ 150 × otters × days left until the light. (tuned)

  *Changed from the old game: it only knew stock on hand, because the new game slows itself down when food falls short. In the count with four to six tiles, stock alone gave a false alarm on 4 to 29 of 35 nights although nobody went hungry; with the crops counted in, on 0 to 9. Of 151 nights before a real shortage (runs with too few tiles) it missed one.*

15.5 The notice comes once when the food no longer lasts, and is ready again only when there are 2 hours of food more than needed. (gap)

15.6 The mark for hunger (below 15) and sleep (below 10) over an otter stands in the raids document (2.4).

## 16. The start

16.1 Every otter starts with hunger 100, rest 100, mood 50 and no last meal. Newcomers too. (old)

16.2 15 preserved meals lie in the material racks. They cannot be made. (decided) *(Changed 2026-12-23, addendum 18: 29 preserved meals, lying on the cargo deck.)*

16.3 The starting base has a stove and six mushroom tiles, empty (the whole list: work document, section 14); the otters sow them on the first morning by themselves. Six suffice for fine meals for three, four for simple ones. (tuned) *(Changed 2026-12-23, addendum 18: the new start has neither stove nor mushrooms; the player builds both.)*

  *Changed from the old game: the player had to mark fields and research the stove, because here the food ends on the fourth morning, hours after the first harvest. Sown on day 2 each otter spends 17 h at hunger 0, on day 3 it is 41 h. The seven-day test without any order cannot pass otherwise.*

---

# BUILD 3

## 17. The potato

17.1 5 potatoes in 4 days; each tile draws 1 kW all the time *(10 in the old numbers, addendum 46)*. (decided)

17.2 Without power it withers at half the speed it grows, ripe ones too, down to 0 (8 days from ripe). It does not die, and grows on from there. (old)

17.3 It is sown without power as well. A ripe crop that falls below 100% while being harvested stops the harvest. (old)

17.4 Which tiles go without when power is short: see the power, research, crafting and skills document. (decided)

17.5 Changing what a tile grows wipes out its growth; choosing the same crop again does nothing. (old) *Since 2026-12-26 what had grown is laid beside it (12.5a and 12.5b).*

17.6 A raw potato is food like a raw mushroom: 30, mood −4, lasts 480 h, volume 4. In the fallback raw food at 20% freshness or less comes before fresher raw food. (old)

17.7 Potatoes have a stock limit as in 12.5; default 4 per otter. (gap)

## 18. Luxury meals

18.1 2 mushrooms and 1 potato, 24 s, nutrition 80, volume 10, lasts 72 h. Made only by a stove in a kitchen. Default target 0. Order: luxury → fine → simple. 12.12 holds back luxury meals as well. (old)

18.2 Mood +20 for 24 h. It wipes out the memory of a fine meal, and a fine meal eaten while it lasts leaves none. (old)

18.3 The food switch gets its third value, **luxury**: luxury → fine → simple → fallback. It starts a meal at 25 or below, and already at 65 or below when a luxury meal can be reached and no luxury memory runs. (old)

18.4 Normal and sparing otters never eat a luxury meal, even if nothing else is left. (old)

## 19. Skills touch this field

19.1 Cooking and farming times above are those of level 5. How skill, malnutrition and mood are multiplied is in the power, research, crafting and skills document; the kitchen's 30% is multiplied last. (decided)

19.2 The limit of 13.5 holds for the construction skill too (work document 7.5).

---

# BUILD 4

Bleeding, treatment, medical beds and injuries are in the body document.

20.1 Rest cure also waits for full health and no major injury (body document 7). (old)

20.2 Mood, as long as it holds: health below 75 −3, at 50 or below −6, at 25 or below −10; concussion −10; deep burn −6; a patient or an otter in rest cure on a medical bed in a sick room +6, and its mood rises at 20 per hour instead of 12. (old)

20.3 Mood for a talent, while the otter did work it has a talent for within the last game hour, the best one only: +4 or +8 (genius). In a raid an otter in combat gear counts as shooting. (old)

---

# Left behind for good

Not to be brought back: the recreation gauge; mental breaks; a loss for eating without a table; daily plans with 24 slots and presets; failed dishes; cooking orders by number; spoiling by temperature; the bonus for overeating; death by starvation; the automatic tenfold speed when all sleep; slower work in the dark; making preserved meals; berries, rice and sweet potatoes; the central store hatch.

---

# Awkward sequences, followed to the end

Each is worth a test.

1. **Alarm at 2:00.** All wake. Lever down: gear on; hunger and rest go on falling, nobody eats or sleeps *(Changed 2026-12-26, addendum 46)*. Lever up again: gear off (4 s), then bed until 6:00 at any rest (5.8). Those who had rest 100 keep their good sleep (13.9).
2. **Alarm at 2:00, lever stays up.** All are awake: broken outer walls first, then the table; nobody lies down until the raid ends (5.10), except at rest 0 or on rest cure.
3. **Raid won, lever forgotten.** The clock runs, home has no power, freezer racks stay cold 5 h, nobody eats or sleeps. The screen offers to raise the lever and names the tired. Forgotten still: all down after about 30 h, game lost.
4. **Released at rest 0 in combat gear.** The gear comes off on the spot (4 s), then the otter sleeps. If fuel is urgent, it can be woken for a trip like anybody else.
5. **Released at hunger 10.** Warning meal in gear, then gear back, then work. Nothing is cut by the next line.
6. **Fuel below 5 h, all asleep, machine running.** The best rested is woken, makes one trip, goes back to bed.
7. **Fuel below 5 h, the only awake otter reaches rest 0 on the way.** The trip is finished (4.6), then it falls asleep; if fuel is still urgent, somebody else is woken.
8. **All on overwork, all worn out on the eve of the dark era.** They sleep up to 25 h, or 10 h on rest cure. The machine still departs (the player does that), one is woken for fuel, the lever still calls all.
9. **The stove loses power in the middle of a dish** (lever, or share below 25%). The dish waits in the stove, the fallback is allowed again (8.7), later anybody finishes the dish.
10. **The cook gets hungry.** At 25 he finishes the dish (4.4) and eats; below 15 he leaves it if there is food he may eat, and it keeps its progress.
11. **The only cook sleeps, stock empty, somebody at hunger 0.** Nobody cooks, so the fallback is open: raw mushrooms.
12. **Sparing otter at hunger 0, meal 10 h ago.** Works on, malnutrition rises, slower from 11 h on. It may go down; then it is fed regardless of the 23 h.
13. **Night-shift otter during the departure warning.** It is awake anyway; its bedtime is untouched.
14. **Downed otter, the others asleep, night.** They sleep on, and in the morning it is carried and fed. It lost at most 8 h, about 23 hunger.
15. **Wall of the bedroom wrecked in the night.** The room is open, the morning gives +5 instead of +10.
16. **All tiles ripe at the stock limit.** They wait. As soon as mushrooms are used, harvesting goes on; nothing spoils on the tile.

Always true (for the invariant checks): hunger, rest and mood within 0–100; malnutrition and exhaustion within 0–100%; malnutrition rises only at hunger 0, exhaustion only at rest 0; an otter has at most one of good sleep / bedroom sleep; no otter in combat gear eats or sleeps while it is called to fight; reserved food is reserved by one otter only; no going to and fro between two jobs (the test: work document 17.1).

---

# Where the numbers come from, and what was not checked

- The counts above come from a small model written for this document: one otter's needs, mood and switches in steps of 18 to 30 s of game time, and three otters with one stove, shared food and 4 s of walking to each job. The count of overwork by hand switching covers 60 days. The new game was not run, and neither was the old one. The old game's settings and rules were read in its code.
- Not checked: whether two modules have room for a kitchen and bedrooms; raids in the middle of the counted days; more than three otters; how the 72 h of 3.4 feel in play; the interplay with the work table, skills, talents and new arrivals. The neighbour documents were written at the same time and joined with this one on 2026-12-22; rules that stood in two places now stand in one. The joined order of needs, fuel and care was followed in a second small model (work document, section 22).
