# What the next file for the director holds

Kept with every merge into `claude/build-3-pause`, the trunk, where work is joined; `claude/build-3-play-notes` always points at the last file given to the director (`docs/BRANCHES.md`). Every file for the director is built from the trunk: `npm run build` → `dist/night-machine.html`. When a file has gone out, its part moves down under "Handed out".

## Not in it yet, though the director asked for it

| What | Where it stands |
|---|---|
| ~~Monsters go for weak spots~~ | withdrawn on 2026-12-25 (DECISIONS, addendum 40); a softer pull to the generator and the gate took its place and is on trial |

## Next file

Compared with the last one, `b59760c4`. Its saves do not open (save version 48 instead of 46: other work calls in whoever digs bare ground, and rounds are stored and held back differently).

- **Great battles run more smoothly.** With hundreds of monsters the screen, the walls and the guns are worked out with less effort; no rule differs. The page of "Measure speed" plays a great battle too.
- **A base of up to sixteen modules** is lit rightly however its modules lie, with the ground beside it and the blur of the drive. Before, it was four parts at most.
- **Bare ground is dug last:** otters do all other work of the same mark first, and one that digs there comes in after the piece it is at when other work waits, also when a turret has less than a third of its ammunition. A fuel field keeps its place, and so does a spot you sent an otter to by hand. On trial.
- **Rounds go behind the walls:** a rack inside comes first for what your turrets fire, and between raids otters carry in what lies in racks outside, since nobody goes to the open deck in a raid. Refined fuel for flame turrets counts as well. On trial.
- **Rounds are held back** only for a turret that is being built or that has all its goods aboard, no longer for a plan that lacks something. On trial.
- **In a fight** one otter goes to load even when all are mending walls, but only one. On trial.
- **The first steps** in the guide name only what is still missing for food, and the one about turrets asks for an order of steel rounds as well.
- **No workbench yet?** The notice about rounds and the turret's card in the build drawer say that it has to be built first. A turret that is just being loaded, and a bench that an otter has yet to come to, are no longer told of as faults; only a bench that has waited more than two working hours is, in yellow.
- **The pickaxe over what is to be dug** keeps its dark edge from far away.
- **At more than three times the speed** a shell's burst lights its surroundings less than half as strongly, on trial.

## Handed out

### `b59760c4`, 2026-12-27, the file with ammunition

Given to the director as it is (DECISIONS, addendum 58). Compared with the one before, `3306320`. Its saves do not open (save version 46 instead of 38: the generator can stop, there is one clock, shells may stay with the ground, guns may take several tiles, and turrets have a store of ammunition). `adef504e`, the same file without ammunition (save version 44), is kept as the one to fall back on.

- **Turrets use ammunition, and otters make and load it.** Without an order nothing is made: order steel rounds at the workbench in the first days. In the bots' games nobody who never ordered lived to see day 14. All numbers are on trial.
  - Every turret has a store of its own: a basic turret 150 steel rounds, an autocannon 450, a mortar 12 high-explosive shells, a flame turret refined fuel for a minute of burning. One shot is one round. It still needs power to fire. Without a round it is silent, does not aim and draws no power.
  - **The workbench makes it:** 2 steel become 100 rounds in ten minutes of the clock, from the first day on; 2 steel and 6 raw fuel (or 2 refined, when raw is short) become 5 shells in twenty minutes, once the mortar is researched. The bench keeps the stock you set. What an almost empty turret lacks is made before components and turrets.
  - **Otters load by themselves.** Between raids they fill every turret that is not full, and from the alarm until the fight begins everybody who is up helps. In the fight only a turret under a third calls: a third of the otters at most are away for it, but always one, and nobody leaves the mending of a wall for it. With an otter chosen, a right click on a turret sends it to load.
  - **A turret that has just been built is empty,** and so is one raised again from its wreck. Those the game starts with are full, and 200 rounds lie among the goods of the first morning.
  - A turret that is moved keeps its rounds, one that is taken down gives them back, one whose wall falls loses them. One that no otter can get to says so.
  - **The screen:** the card of a turret and the words at the mouse show its store and what lies in the base; an empty one has a sign. A notice comes early, when the turrets lack more than lies aboard and nothing is on order; a click on it opens the workbench at the rounds.
  - The otters' own guns need no ammunition.
  - It is a little harder than without: of 60 bot games each, 36 were alive on day 33, and 43 without ammunition.
- **The autocannon, a new large turret.** It stands on a block of 2 by 2 walls and fires over the outer wall that its block touches, doors in it too; in a corner over both. It has eight times a basic turret's damage a second, a range of 15, and draws 40 kW while it fires, so it is found out after the generator's upgrade (24 hours of research). The workbench makes it from 160 steel and 12 components in 240 s. It can be aimed by hand like every turret. Its bundle of six barrels spins up, glows after long fire and throws a curtain of bullets that end in bodies or in the ground; close to the wall it is a jet driven into the body (the director has not seen that last part yet). Its numbers are on trial.
- **Music** goes with what happens, for eight situations: the title, a quiet day, before a raid and before the dark, the fight, the time after it, the dark, a raid in the dark, and the return of the light. After the last monster it is quiet for two seconds. All of it is a stand-in made by the game itself, for the director to hear and judge. The menu's options have sliders for all sound, music and effects. It begins with the first click, for browsers allow no sound before.
- **A first full set of sound effects,** made by the game itself, for every weapon, for hits, walls, work and buttons. Effects and music are made to be heard on small loudspeakers too: strength B, which the director chose by ear on their own computer. The horn, a wall that falls and an otter that goes down are heard through any crowd; in a fast game small sounds fall away. After a battle there are two seconds of near silence with a few dry ticks.
- **The first dark era comes on day 29** instead of 25, on trial. It lasts four days as before, and one raid more comes before it.
- **The card of a bench** counts its tray against what the piece takes ("120/160"), and one that stands still names everything that is missing, with amounts. An autocannon over a single wall says that it needs a block of 2 by 2 walls, and at the hull the block in hand turns inward.
- **An otter walled in on all sides can be got at:** monsters inside break what stands round it. Before, they stood still and the raid ended by itself.
- **A bench holds in its tray all that a planned or ordered piece takes,** and otters bring it there already when the racks are too full for the rest. Before, a full base never got 160 steel together. It goes for the mortar too.

- **Power is written in kW,** a tenth of the old numbers: the generator gives 50, later 90.
- **The generator always burns fuel:** 2 an hour, 3 after its upgrade, whatever is used. The engine burns its own on top while driving and takes no power any more.
- **When the generator's fuel is gone it stops,** and home and turrets have no power. Bring fuel, then press "Start again" in its card.
- **Two fuels:** raw fuel from the fuel fields, refined fuel from the refinery. After the upgrade the generator takes both, refined first; its card lets you choose raw only. When it then stands still while refined fuel lies in the base, the alarm says so.
- **Refined fuel is kept up to 20 by itself instead of 200,** enough for one flame turret: more would eat the raw fuel that the first generator burns. The order window raises it.
- **Turrets draw nothing while they wait,** and they fire with the lever up too, with what the home leaves over. The lever gives them everything and arms the otters.
- **The clock runs on in a fight.** Hunger, crops, cold racks and the way to the dark do not wait.
- **Raw fuel can be dug by hand,** out of the bare ground anywhere outside the machine: the tool for digging (`G`), one click on a tile. An otter with mining 5 brings 2 an hour, on a fuel field 6, and uses the field up as the rig does. The words at the mouse and the panel of the spot say who gets how much. Marked rocks and veins come first.
- **An otter can be sent to dig:** with an otter chosen, a right click on a marked rock, vein or piece of ground. It goes there before all other marks. On bare ground it digs on until it gets another order, is starving or worn out, or a raid, the dark or the departure ends it.
- **The otters' shockwave launcher is out of the game,** with its charges and its research.
- **No raid starts in the last 6 hours before the dark.**
- **The generator's card is new:** first whether it runs, then what the home and the turrets take, what is not used, and how many days and hours the fuel lasts, by what is in it and by all that is aboard. It says so when the turrets are silent because the anchor moves.
- **A base that ran dry** is told in the generator's card how much raw fuel is aboard and how much the drive to the nearest fuel field takes, with 5 hours of standing on top. The button to start again is quiet until that is enough: started with the first piece, the generator burns what the otters dig. In a raid it calls with any fuel at all, for without power the turrets are silent.
- **When the generator is off in a raid** the lever no longer asks to be pulled: it asks to be raised while there is fuel to bring, and else says that there is no power.
- **With the lever down nobody brings fuel;** the card and its button say so when the generator has run empty.
- **A turret's bullet ends on the body it hits,** with a spark, splinters and a jerk, and no longer flies on through the monsters. A miss strikes the ground close by.
- **The window before the dark** says how much fuel there is room for, and how many more tanks are needed. The days until all is gathered take off what the generator burns meanwhile, and it says so plainly when it never comes together. Tanks that are only planned are told apart, and tanks that nobody can reach on the road do not count as room. The window scrolls inside when there is little room, so its close button is always in reach. **The refinery** says that a generator of tier 1 does not burn refined fuel.
- **A stopped generator no longer glows:** its fire, its light on the floor and the current in the lines to the turrets die down in about a second, and come back when it runs.
- **"Harvest now" goes before other work** of an otter that may grow crops, on trial; before, the order could wait for hours. When there is no room for the harvest, the card of the rack says so.
- **A machine turned with `R`** no longer shows red tiles where it can be built.
- **The view glides.** In a fight on the road it goes along with the base, and rests on the ground again when the raid is over. `C` and the jumps to an otter or a place glide for half a second; a way of more than two screens is a cut. A base that you have dragged out of the picture is not followed. After a click on the alarm it goes along at every zoom, also when the machine is larger than the window.
- **On the road a bunker, a rock or a vein answers to the mouse where it is seen;** before, up to a tile beside it.
- **Ore veins or rocks no longer stay unseen,** or lie over the picture as a black wedge, when their number grew in the first moments after a start or a change of quality.
- **The ground no longer trembles** when the base drives by day at a fast speed: the ground, the shadows of the rocks and the signs on it go by evenly. At high speed the ground stays sharp too; the machine alone is blurred along its way.
- **Fighting on the move.** Turrets fire while the machine drives, with the lever up or down, and departing is free in a raid. While the anchor folds or is lowered, 5 s each, all turrets are silent and reload; the otters go on shooting.
- **Shooting from the running machine hits less often:** turrets and otters have 0.9 of their chance at monsters that hold on to the machine or are inside, half of it at those on the ground. A mortar shell lands where it was aimed on the machine; when most of the monsters in its blast stand on the ground it stays with the ground. Flame turrets are as at the anchor. The card of a turret or an armed otter says so while the machine drives.
- **Orders by hand** at a monster or a direction hold while the machine drives off, drives and anchors.
- **A machine that ran dry in a raid** says once when there is fuel again and waits for the player's order. After the raid, and in the dark, it goes on by itself.
- **The otters' gun shoots a little slower:** once in 0.625 s instead of 0.5 s. An otter with skill 6 is as good as a basic turret.
- **Raids are a little smaller to go with it,** the lab's numbers, on trial:

| Monsters in a raid, in brackets those with a shell | day 2 | day 6 | day 11 | day 15 | day 19 | day 24 | day 28 |
|---|---|---|---|---|---|---|---|
| The base stays as it is, 13th file | 14 | 21 (3) | 33 (4) | 41 (5) | 47 (6) | 53 (7) | 58 (7) |
| now | 13 | 19 (3) | 29 (4) | 35 (5) | 42 (5) | 47 (6) | 52 (6) |
| The base grows, 13th file | 14 | 21 (3) | 33 (4) | 45 (6) | 58 (7) | 71 (9) | 80 (10) |
| now | 13 | 19 (3) | 29 (4) | 42 (5) | 52 (7) | 66 (8) | 74 (9) |

- **One line of notice** when the fuel lasts for less than a day; on the road the engine's share is counted too.
- **A rig on a fuel field brings 8 an hour** instead of 6, on trial. A field still holds 480, and bare ground still gives 1.
- **The guard of a bunker rests 6 hours,** not 2, after an ordinary raid that ended beside it.
- **The red arrow of a raid** stands outside the whole base. When a raid came from the left it lay on the second module.
- **A base of four modules joined out of line** keeps its light in the dark; one whole room could stay black.
- **The autocannon's fire does not blink.** Its light is now a faint stream that lies along the barrel as long as the gun holds a target, with thin bright tracers in it, and it lights the ground less than half as much; while the gun swings to the next target, stream and flame sink, and from close up the flame is smaller. Before, two guns side by side made 13 large flashes a second by night.
- **Flame turrets seen from close up** burn more evenly and flash about half as often. With four of them at the nearest zoom it is still above the limit of 3 flashes a second (5 to 6, before 11 to 12); with "reduced flashes" in the options it is not. From the usual height nothing changes.
- **The first moment of a raid** asks less of the computer.
- The fuel in the window of the tank is a step brighter and more amber by day.

### `3306320`, 2026-12-26, the 13th file mended (13-1)

The 13th file, `eb18c14`, with two mends and nothing else. A game begun in that one goes on in it, and exactly the same.

- **When the dark falls the view goes back to the machine** if it has driven out of the picture. Until now the screen stayed black until C or the house button was pressed. A view that has the machine in it stays as it is.
- **The speed buttons keep their place.** The date and the buttons are the lowest rows of the corner with the clock now, and the lines about the dark and the power stand above them. Before, a line that came when the dark began pushed the buttons up, and a click on "1x" could open the window about the dark, which lay over the generator.

### `eb18c14`, 2026-12-26, the 13th file of build 3

Compared with the last one, `c69cc1e`. Its saves do not open (save version 38 instead of 30: where each monster means to strike follows a new rule, every otter remembers whom it was told to shoot at, goods never lie on what is built, and a crop can be ordered to be harvested at once).

- **Shooting skill counts for more:** each level is worth 5 points of hit chance instead of 2, counted from level 2 instead of 5. With the gun's 80 % that is 70 % at level 0, 90 % at level 4 and every shot from level 6 on. From level 7 on each level also fires 5 % faster; the window of the otter says so.
- **The otters' gun is a basic turret in the hand:** a shot every 0.5 s instead of every second, and 10 tiles of range instead of 8. How often it hits is still a matter of the skill.
- **From the third raid on more monsters come,** because the otters shoot so much better; the first keeps its size, and the second nearly does (24 instead of 21 in games played by bots). How many more is the lab's number, on trial. In whole games to day 24 the bots do a little better than before the new gun: the standard one held 202 of 206 raids (184 of 194 before), the weak novice 64 of 75 (57 of 73). Without luck and without the hidden help:

| Monsters in a raid, in brackets those with a shell | day 2 | day 6 | day 11 | day 15 | day 19 | day 24 | day 28 |
|---|---|---|---|---|---|---|---|
| The base stays as it is, before | 14 | 21 (2) | 27 (3) | 33 (4) | 37 (5) | 42 (5) | 45 (6) |
| now | 14 | 21 (3) | 33 (4) | 41 (5) | 47 (6) | 53 (7) | 58 (7) |
| The base grows, before | 14 | 21 (2) | 27 (3) | 36 (5) | 48 (6) | 59 (7) | 68 (8) |
| now | 14 | 21 (3) | 33 (4) | 45 (6) | 58 (7) | 71 (9) | 80 (10) |

- The third start, a big raid at once, has 48 monsters instead of 40. The lever alone holds it 137 times in 200; with the new gun and 40 it was 198 times, with the old gun 127.
- **The fourth otter is a special one.** It has three talents, or a genius and one talent (half the time each), at levels 5, 4 and 3, in what the crew has nobody for: first shooting, crafting, building, research and mining, then care, cooking and growing, and else where many hands help. The green notice and the log say what it is good at when it joins.
- **The advice about fuel before the dark wants an hour to spare.** "Depart now" and "depart in so many seconds" are said only with that much left over. When the fuel only just lasts the line says so, and between which two moments to depart. Hours of fuel that suffice never look short for the rounding any more (96 / 97 all through the dark).
- **The flame turret heats 10 tiles far** instead of 7, and its jet is seen to end where the heat ends. By itself it still fires only at what comes within 7 tiles. **It can be pointed at the ground:** in a raid a right click on the ground outside with flame turrets selected has them hold that direction; they burn that way whenever a monster stands there and aim by themselves while none does. The same place again takes it back. Where its fire could reach nothing, as on the far side of the machine, the click is refused and says why.
- **Building takes nothing down any more.** Where something stands the tile is red and the words name it: "Material rack in the way. Take it down first". Only walls and doors still give way to each other, and a plan to a newer plan. What is ordered down already may be planned over; the new plan waits. Moving a thing onto another is refused in the same words.
- **A rack for one crop is built over a rack for another again,** without an order to take that down: mushrooms to potatoes and back. The old one grows on until everything the new one needs is there. All else that stands is still refused.
- **A crop that is not ripe is worth something:** half of the share it has grown, on trial. Mushrooms give 1 after a day and 2 after two, 6 when ripe after three; potatoes 1 after 39 hours, 2 after 77, 5 when ripe after 96. A crop whose rack is taken down or replaced gives that much too, and a ripe one all of it. "Harvest now" in the card of a rack orders it for one rack or for all with the same crop, and says what waiting would give.
- **A turret and the wall under it are chosen in turn:** each left click on the tile goes to the other one, and each has its own card, buttons and plans. Two quick clicks still pick all turrets of a kind. The tool for taking down means the turret.
- **Goods that lie where something is to be built are carried away first,** by the otters and by themselves, to a rack with room or to free floor. When there is no place at all the plan waits and says so. The harvest now lies beside its mushroom rack, not on it, so a base with many of them needs some floor or a rack nearby.
- **An otter in combat gear can be told whom to shoot at:** choose it, right click on a monster, and it fires at that one from where it stands until it is dead or out of range. The same click again lets it aim by itself. A right click on a place still sends it there; the words at the mouse say which it will be.
- **A left click on a thing means that thing alone,** also while an armed otter is selected: its window opens and the otter is let go. Bare floor on the deck still changes nothing. The button "do this first" in the window of a thing is gone, since no otter stays selected beside it; the right click on the thing does the same.
- **Fuel in the world has colour, and emptiness is dark.** The window of the fuel tank shows a thick, dark amber liquid where there is fuel and is black where it is empty; it was the other way round. In the generator's bunkers the lumps of shale lie on a dark floor instead of a bright plate.
- **A yellow word when the stove has no meal to make:** while nobody has told a stove to cook, although there is raw food for a plain meal and no cooked one aboard. Not in a raid. A click on it leads to the stove.
- **The field of fire shows only what can really be hit.** The hatching for what a wall hides is gone. A single lone tile seen through a gap is left out.
- **Monsters gather, on trial.** On a side longer than one module they no longer strike wherever they come to the wall: most are drawn to the stretch across from the generator, and to gates. In whole games played by bots the 7 tiles there, of 18, get about half of the blows instead of about a quarter; it differs much from raid to raid. A side of a single module is as before. A gate in the outer wall holds 475 instead of 500, and its card says so. In games played by bots about as many are alive after two weeks as without it.
- **The generator's card says how many turrets can fire together, and which.** Below the power for the home stands that for a fight: what all turrets draw while they wait, what is left for firing, from how many to how many can fire at once, and examples such as "Mortar 2 + Flame 1". In a raid it counts how many fire now and how many wait for power. A turret held for placing shows the same span before and after.
- **Pointing at an outer wall shows who would fire there,** while the generator's card or the power on the map is open: turrets that would fire are blue, those that reach it but get no power have a red rim.
- **The window about the dark era has a line for the ore:** how much is aboard and for about how many days the smelter can work on it, beside the length of the dark. Green when it lasts the whole dark, never red.
- In windows wider than 1000 px the corner with the clock is a little wider, and the box of the goods grows with its words: with wider letters than ours the English food numbers ran out of it, and "Night" was cut off.
- A base with many plans and many machines runs a little lighter; nothing in the game changes by it.

### `c69cc1e`, 2026-12-25, the 12th file of build 3

Compared with the last one, `f392dfe`. Its saves do not open (save version 30 instead of 27: a save holds the call for help and its bunker, and which way a machine faces).

- **The rescue of the fourth otter.** Some 18 to 24 hours after the end of the third raid somebody calls for help over the radio, and can be heard for three days. A yellow notice says how many hours of driving it is and how many are left; a sign at the edge of the screen points there. An old bunker stands there, the last module of an older machine, with 1.1 to 1.2 times as many monsters around it as in the last raid. Nobody goes out: the base drives there, anchors, and fights from its walls. When the last monster is dead the door opens and the otter walks aboard, skilled in what the crew is worst at. It brings a recorder with five lines on living through the dark, kept in the log; their words are a draft. A call that was missed comes again after two or three days from another place. The window of the call says how many monsters stand there and how many came in the last raid. In Korean monsters are called 괴이 everywhere.
- **The first dark era comes on day 25 and lasts four days**, on trial; until now it came on day 9 and lasted two. Before it there is time for the whole base. Leaving stands among the first steps only from the day before the dark on, and the box of the food counts the days until the light only from then on. In 12 games played by bots 10 came to the dark, with fuel for 127 to 181 hours where 98 are needed, and all 10 into the light. The start for testing "one day before the dark" now begins on the morning of day 24, a little short of fuel: some hours of pumping on the nearest shale field are enough, and whoever stays where it begins runs dry before the light.
- Refined fuel is kept up to 200 by itself instead of 100. An otter that goes down on its night watch hands the watch on.
- **Machines have a front.** Stove, workbench, smelter, refinery and research bench need one free tile before them, where the otter stands to work. It is shown while the machine is placed or selected, nothing can be built on it, and `R` turns the machine in four directions. A machine cannot be placed where something stands on that tile, unless it is already ordered away.
- **A planned turret no longer waits for days with everything for it aboard.** A bench that can make what a plan waits for comes before the smelter, also while a component is begun on it. In 60 games played by bots a plan waited more than 12 hours of work 32 times before and 2 times now. That was measured on `25f0e32` with this change alone. As much steel is made as before, within 1 %; less of it lies about (on day 15, 23 pieces instead of 36).
- **Basic turrets and mortars are aimed by hand as well**, as the flame turret is: pick one, then a right click on a monster; a double click picks all of its kind. A basic turret has to see the monster itself. For a mortar it is enough that any turret or otter sees it, and it aims at the tile where the monster stands when it fires, not ahead of it; closer than its least range it refuses. A turret sent to a monster far from the walls is among the first to go dark when power is short.
- A refinery no longer stands still when the nearest tank holds less than a load of shale (25) and a full load lies further away, when several small heaps make a load together, when a plan needs less than a load, or when less than a load is all there is and no rig is pumping. While a rig pumps and only the stock is to grow, it still waits for a load.
- In a window 720 high the rows of the generator's card all fit. The English button for doing something first is shorter, so that long names stay inside it.

### `f392dfe`, 2026-12-25

Compared with the last one, `25f0e32`. Its saves do not open (save version 27 instead of 24: orders hold more, otters have a job, an age and looks of their own, and wounds).

- **Three otters are chosen before a new game.** Each has a job, an age, eight skills with the most it can learn in each, and its talents as flames. "Draw again" deals new ones and leaves those that are locked. The two starts for testing keep the three fixed otters. Names and coats are a test set.
- **Otters bleed when they are hit.** Bleeding does not stop by itself: a free otter comes to help, or the player selects the one that bleeds and presses "Stop bleeding". At 0 health an otter goes down. It gets up again once the bleeding is stopped and its health is back at 30, and it is neither starved nor exhausted. It heals slowly on the floor, faster in a bed, fastest in a medical bed in a sick room. Heavy hits can leave one of five injuries, which lasts until health is 80. An otter's card has a page for its health.
- **The new screen.** Stock at the top left folds up, otters stand in the middle, time, power and fuel at the bottom right. Building, the work table, research and the menu are four buttons at the bottom, with their keys beside them. During a raid the orders for all otters stand there too.
- **The generator has a card of its own**: the lever, driving off and anchoring, refuelling, and how the power is shared out, a block for every thing. It says how many turrets can fire at once, and so does a turret in the hand. `L` still pulls the lever.
- **Three ways to order what a machine makes**: so many; until there are so many; without end. An order for so many counts down and rests at 0; what plans wait for is made beside it. An order can be laid aside and taken up again. Machines take orders up as they were given.
- **A flame turret is sent to a monster by hand**: click the turret, then the right button on a monster; a double click takes all flame turrets. It holds until that monster is dead or out of range; a right click elsewhere lets the turret aim by itself again. Only while the lever is down.
- One rack alone, or all that touch it, gets its own switches for goods.
- While the lever is down the base takes only a fifth of the sun, so a raid by day has its red lamps and searchlights, too.
- Five quick presses on "+" count as five; before, two of them could get lost.
- Research is a window of its own, as one tree. Three overlays can be switched on over the picture. The result of a raid comes as a letter that stays until it is closed.
- **The picture takes less time to draw**: high by day about half, in a raid of 200 a quarter less, measured without a graphics card. Nothing is drawn anew in a pause while nothing changes.
- The third start, a big raid at once, has a mortar, a turret and two flame turrets more, and the research they need. The 40 monsters are the same. With the lever alone it was held 0 times in 200 before and 127 times now. Measured again with wounds: the same 127.

### `25f0e32`, 2026-12-25

Compared with the one before, `e66e47e`. Its saves do not open (save version 24 instead of 23: a save holds how long each flame turret has burned).

- The flame turret burns for 3 seconds and rests for 3. While it rests it keeps its aim and its power. How fast a monster gets hot follows from its size, not from its shell.

| Flame turret | before | now |
|---|---|---|
| Health that burning takes in a second | 3 | 1 |
| Heat it gives a second | 900 | 1,800 |
| Its cone, to each side | 30 degrees | 35 degrees |
| Share of its heat that a monster of size 1 loses in a second | 0.9 | 0.45 |
| What a shelled monster counts for in heat | 4 | 2 |

- A mortar shell breaks a hard shell only where it lands: whoever stands on that tile is hit with a penetration of 40 as before, the eight tiles around get splinters with 20. Among tiles where it hits equally many it aims at a shelled monster.
- A monster that has just stepped up to a wall in a corner counts as standing there at once, so others no longer walk into it, and a saved raid goes on exactly as it would have.
- The game takes less time per tick: driving in the dark, and a base with much work and many plans.
- A mortar ordered for stock gets made when the same workbench makes its components. Before, otters carried them in and out for ever.
- A module or a rig that nobody can work on while the machine drives lends its goods to the plans behind it, and has its old place in the line again at anchor. The same for a module that waits for a rock to be cleared.
- In a window 1280 wide, in English, the line of the dark era no longer lies under an otter's window.
- A record file also says how smoothly the game ran on the player's computer: `npm run howitran -- <record.json>`. It is kept in memory from the moment the page was opened or a save was loaded, so the record has to be saved before the page is closed.

### `e66e47e`, 2026-12-25

Compared with the one before, light 8 (`882eac5`). Old saves do not open.

#### New

- **Building**
  - What is built where something stands takes its place; a plan can be made on a plan: a turret on a wall that is only planned waits for it, and both get built without another click.
  - Walls are raised in place: from stone (500) to bound stone (800) and reinforced concrete (2,000, after its research). A wall's window has a button for it.
  - Whoever is planned first is built first: a plan keeps the goods it still lacks, and those after it get only what it does not need. What it waits for comes before it: a wall under a turret, a planned machine that has to make its parts. The window of a plan says which other plan gets the goods first.
- **The base grows**
  - Second tier of the generator, after its research: 900 power instead of 500, four modules instead of two.
  - Rigs can be built, one for each module; a field of shale runs dry, and a sign at the edge of the screen shows the way to the next one.
  - Shale fields have irregular outlines.
  - A great iron lode in every 110 tiles of ground, never within 35 tiles of the start.
- **Otters**
  - Skills: seen in the table of work and in an otter's window; they rise with the work.
  - Grow lights, potatoes and luxury meals; research room, hospital bed and sick room.
- **Raids**
  - Each of the four sides once within four raids, in an order drawn anew for every four.
  - The combat rack holds charges, and shockwave launchers throw monsters back (after the research).
  - A turret in hand shows who would fire there and who would lack the power.
- **Looks**: material rack and bed of the walls' granite; the second generator; a lamp that hangs higher over diggers at night.

#### Numbers that changed

| | before | now |
|---|---|---|
| Signal of the base at the start | 30 | 48 |
| Signal that fades | 0.1 | 0.04 |
| Flame turret | from the first day | after the refinery's research; 30 steel, 1 component, 20 refined fuel, 90 s |
| Rig | came with the start only | 80 stone, 60 steel, 6 components |
| Rig, shale an hour: bare ground / over a field | 2 / 6 | 1 / 6 |
| A wall or door taken down gives back | half | steel only, all of it |
| Speed of an otter's work | the same for all | by skill, from 0.5 to 2.12 |

#### Rough edges known

- A module is 13 game hours of work for one otter, and idle ones do not join in: one otter at a time works on a plan (`work-goods-building.md`), several may bring goods.
- A door over a standing wall whose turret was ordered away is refused until the turret is gone.
