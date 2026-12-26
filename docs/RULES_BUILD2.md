# Rules of build 2, one by one

*An older state, kept as a record: it compares the documents of 2026-12-22 with the code of build 2. Much has changed since
(one clock, fuel and power, racks for crops, wounds, orders at machines). What holds today stands in `docs/DECISIONS.md` up to
addendum 58 and in `docs/design/`.*

Every rule marked for build 2 in the five documents of `docs/design/`, checked against the code (2026-12-22).

- **in**: the game does it.
- **different**: the game does something else, on purpose or because it is still missing in part. The reason stands beside it.
- **left out**: not in the game.
- **later**: the document itself puts it in a later build.

Numbers are those of the documents. A row with several numbers means every one of them. "Fixed" marks what the first
version of build 2 had missed. "Second pass" marks what followed after the second review, "audit" what an independent
check of every rule against the game found afterwards. `B1-R…` and `B2-R…` are entries of `docs/OPEN_QUESTIONS.md`.

## What is still different or left out

| Rule | What the document wants | What the game does | Why |
|---|---|---|---|
| work 8.7 (part) | a plan may be put where clearing is already ordered | the clearing has to be called off first | small; rubble without an order takes plans |
| work 8.20 | a finished door pushes nobody | an otter on the tile steps aside | else a door would wait for as long as somebody works there |
| work 10.8, otters 12.1 | everything may stand on the edge tiles of the open part; mushrooms anywhere | on edge tiles only walls, doors and turrets | B2-R6: walls have to go there |
| body 9.5 (part) | plans do not count for a room | a tile marked for mushrooms counts before it is sown | the mark costs nothing and is there at once |
| body 19.9 | a check: one use for each room, one bed in a bedroom | no check of its own | the room is worked out from exactly this, so it cannot be otherwise |
| power 3.4 | an order of refusals for the switch of a machine | one reason for both cases | the screen can send neither |
| raids-screen 2.6.1 | a check: nobody collapses from hunger with food in reach | checked in the seven days of driving, only reported in the bot games | a bot game may lock doors or call everybody to arms for days |
| raids-screen 1.8.1, first and fifth place of the order | the seconds to the dark, the grace and "fuel will not last" are chips of the stack | they stand in the line and the banner at the top of the screen | the same facts are not told twice; the director approved one line for the time and the fuel (`docs/DECISIONS.md`, 2026-12-22, addendum 5) |

Nothing marked for build 2 is left out altogether.

**Since 2026-12-23 there is no drill on the deck** (`docs/DECISIONS.md`, "mining goes outside"). Stone and ore are dug
outside by hand, shale comes from a rig on the hull. Where a rule below names the drill, it holds for digging outside or
for the rig as `docs/OPEN_QUESTIONS.md` B2-R46 and B2-R47 say.

## body-rooms-care.md

| Rules | Subject | State |
|---|---|---|
| 1.1–1.6 | going down | in |
| 1.7 | no door stays open for one that is down | in (fixed) |
| 1.8 | the notice names the cause; none when it gets up | in (fixed) |
| 2.1–2.4 | getting up | in |
| 3.1 | carry everybody first, then feed | in (fixed) |
| 3.2–3.6 | who is served, by whom | in |
| 3.7, 4.3 | bleeding | later |
| 4.1, 4.2, 4.4, 4.6 | who helps | in (audit: one awake on rest cure with ✕ was still taken) |
| 4.5 | the helper finishes only the piece in its paws | in (fixed) |
| 4.7 | not beside a monster, for feeding too | in (fixed) |
| 4.8 | an ordered helper goes through locked doors, both ways; every refusal has words | in (fixed) |
| 5.1–5.7 | carrying | in |
| 6.1–6.7 | feeding | in |
| 6.8 | the screen says that nobody can feed in combat gear | in (fixed) |
| 7.1, 7.2, 7.4–7.6, 7.8, 7.9 | rest cure | in |
| 7.3 | on rest cure called for fuel only when nobody else can go | in (fixed) |
| 7.7 | without anything to cure the button cannot be pressed, and says why | in (fixed) |
| 8.1–8.7 | beds; new ones in build 4 | in |
| 9.1–9.11 | rooms | in, but 9.5 in part: see above |
| 9.12 | a click names what spoils the room | in (fixed) |
| 9.13–9.16 | what a room gives | in |
| 10.1, 10.2, 10.4, 10.5 | alarm and care | in |
| 10.3 | the hurt give their gear back on the spot | in (fixed) |
| 17.1 | mood of the others | in |
| 17.2 | pain, sick room | later |
| 18.1 | "recovering n%" | in (fixed) |
| 18.2 | colour of the bar | in |
| 18.3 | the card says why nobody helps | in (fixed) |
| 18.4 | the room names what spoils it | in (fixed) |
| 19.1, 19.4, 19.5, 19.7, 19.8 | checks | in |
| 19.2 | check on bleeding | later |
| 19.3, 19.6 | checks: one that is down does not move by itself; up again within 80 hours | in (fixed) |
| 19.9 | check: one use for each room | left to the way rooms are worked out, see above |
| 20 | awkward cases | in; bleeding later |

## otters-day.md

| Rules | Subject | State |
|---|---|---|
| 1.1–1.5, 2.1–2.7, 3.1–3.6 | hunger, malnutrition, rest, exhaustion | in |
| 4.1–4.4, 4.6–4.9 | order of needs | in |
| 5.1–5.3, 5.5–5.8, 5.10–5.14 | the day | in |
| 5.9 | after a meal back to bed, for forced sleep too | in (fixed) |
| 6.0–6.3, 6.6, 6.8 | shifts, overwork | in |
| 6.4 | worn out counts at the end of bedtime, awake or not | in (fixed) |
| 6.5 | switching overwork on at 50% or more says it at once | in (fixed) |
| 6.7 | back to normal ends the forced sleep | in (fixed) |
| 7.0, 7.1, 7.3, 7.4, 8.1–8.3, 8.5–8.8 | food and eating | in |
| 7.2, 8.4 | sparing: 23 hours from the start of a finished meal; one that is cut gives nothing | in (audit: a meal that was cut started the clock) |
| 9 | fuel, hunger and sleep; the worn-out are woken last | in (fixed) |
| 10.1–10.3 | one that is down | in |
| 11.1 | released: it finishes its move first | in (fixed) |
| 11.2–11.4 | gear, notices | in |
| 12.1 | mushroom tiles | different: edge tiles, see above |
| 12.2–12.4, 12.7, 12.8, 12.10, 12.11, 12.13–12.20, 12.24, 12.25 | growing, cooking, targets, spoiling, cold | in |
| 12.5 | the limit for mushrooms, 0 to 200 | in (fixed) |
| 12.6 | the stove, with 150 health | in (fixed) |
| 12.9 | the cook takes the least fresh first | in (fixed) |
| 12.12 | only simple meals when food is short | in |
| 13.1–13.6, 13.8–13.11 | mood | in |
| 13.7 | memories; the floor is remembered when sleep ends by going down | in (fixed) |
| 14 | strolling | in |
| 15.1 | days of food as whole days | in (fixed); the alarm for less than one day names tenths |
| 15.2–15.6 | colours, crisis, will it last | in |
| 16.1–16.3 | start | in |
| sequences 1–16, "always true" | | in |

## work-goods-building.md

| Rules | Subject | State |
|---|---|---|
| 1.1–1.9 | the table of work | in |
| 1.10 | "nobody may do this work", with the way to the table | in (fixed) for machines, plans, hauling and mushrooms |
| 2.1–2.5, 2.7–2.9, 2.11–2.13 | choosing work | in |
| 2.6 | distance counts to the job, not to its goods | in (fixed) |
| 2.10 | leaving the drill | gone with the drill (2026-12-23) |
| 2.14 | what waits says why, "work starts at 7" too | in (fixed) |
| 3.1–3.7, 3.9 | fuel | in |
| 3.8 | the fuel line says that nobody can refuel in combat gear | in (fixed) |
| 4.1–4.10, 5.1–5.8, 5.10–5.12 | reservations, racks | in |
| 5.9 | without room a machine stops and says so, the stove too | in (fixed); what fills the racks is named |
| 6.1, 6.3–6.7 | hauling | in |
| 6.2 | lots of 25 | in (second pass) |
| 7.1–7.10 | repair; by itself since 2026-12-23, wrecks too, with one switch | in |
| 8.1 | drawing with the mouse, tile by tile | in (fixed) |
| 8.2, 8.4, 8.6, 8.8–8.10, 8.12–8.15, 8.17–8.19, 8.21 | plans | in |
| 8.3 | research first | later |
| 8.5 | undo of the last batch | in (fixed) |
| 8.7 | plans on rubble, a fallen outer wall too | in (fixed), but see above |
| 8.11 | the plan placed first goes first (director 2026-12-25), within one stroke the nearest | in (fixed) |
| 8.16 | plans during a raid | in (second pass) |
| 8.20 | | different, see above |
| 9.1–9.4, 9.6, 9.8–9.11 | taking down, moving | in |
| 9.5 | what stays | in (beds since the new start) |
| 9.7 | a thing works at its old place until the move is finished | in (fixed) |
| 10.1–10.7, 10.9, 10.10 | the second module, with its walls (trial, 2026-12-23) | in |
| 10.8 | building on the open part | different on edge tiles, see above |
| 11.1–11.7 | when work is cut off | in |
| 12.1, 12.2, 12.4, 12.5 | walking | in |
| 12.7 | "locked in" when locked doors alone keep an otter from every bed, all food, or all its work | in (audit: a bed or a rack in reach silenced it) |
| 12.3 | full pace between the warning and the dark | in (fixed) |
| 12.6 | no two stop on the same tile | in (fixed) |
| 13.1–13.4, 13.8, 13.9 | orders | in; only otters in combat gear take them (addendum 10) |
| 13.5 | in combat gear it stays where it was sent, outside a raid and through the alarm too | in (audit) |
| 13.10 | one job by hand (2026-12-23) | in |
| 13.6, 13.7 | a change of clothes that has begun is finished | in (audit: an order started the 4 s anew) |
| 14 | changes to build 1, start, saves | in, but 8.7 as above |
| 18.1, 18.16 | full floor, full tray | in (second pass) |
| 18.2, 18.4–18.8, 18.10–18.12, 18.14, 18.15, 18.17, 18.18 | awkward cases | in |
| 18.3, 18.9, 18.13 | nobody hauls; stove moved while cooking; wreck ordered in the evening | in (fixed) |
| 19 | the old machines | in; research later |

## power-research-craft-skills.md

| Rules | Subject | State |
|---|---|---|
| 1.1–1.7, 1.11, 1.12 | working at a machine | in |
| 1.8 | what is needed is reserved the moment the work is chosen | in (fixed) |
| 1.9 | when a pile is gone it brings what is left | in (fixed) |
| 1.10 | products beside the machine | in (second pass) |
| 2.1–2.9, 2.11, 2.13 | home power, cold | in |
| 2.10 | room lights dim when power is short, to 40% | in (audit: it was 45%, the director chose 35–40%) |
| 2.12 | home power in percent, with its list and what is left while driving | in (fixed) |
| 3.1–3.3 | switches | in |
| 3.4 | order of refusals | different, see above |
| 4.1, 4.2, 5.1–5.3 | fuel, smelter | in |
| 4.2, rule 6 | all fuel aboard counts, also what lies in the tray of the rig | in (changed by the director, 2026-12-23) |
| 16.1, 16.4 | awkward cases | in |
| 16.2 | raid over, lever still down | in (second pass: with the button) |
| 16.3 | the list shows before the start what is left | in (fixed) |
| 16.5–16.10 and the rest | research, workbench, components, refinery, skills | later |

## raids-screen.md

| Rules | Subject | State |
|---|---|---|
| 2.1.1–2.1.8, 2.2.1–2.2.3 | mood and needs in a raid | in |
| 2.3.1 | food alarm red; the game slows only in the dark | in (fixed) |
| 2.3.2 | start reads "2 days" | in |
| 2.4.1 | colours of the mood, the lowest pulses | in (fixed) |
| 2.4.2 | faces | in (audit: "tired" began at rest 25; it begins below 15, where mood calls an otter sleepy, or at half exhaustion) |
| 2.4.3–2.4.5 | needs over the head, panel, cost of a switch | in |
| 2.5, table | food, cold racks, starving | in (fixed: goes only with 2 hours more than needed) |
| 2.5.1 | home power and dim rooms | in (fixed): one line "home power n%" on the left, no alarm for a single machine |
| 2.5.2–2.5.5 | lever, mood, spoiled food, module | in |
| 2.6.1 | check: no collapse with food in reach | different, see above |
| 2.6.2, 2.6.3 | checks: no switching to and fro, no going to and fro | in (fixed) |
| 2.6.4 | check: seven days of driving | in |
| 1.8.5, 1.8.6 | at most three notices, the next one moves up; gone with the cause or after 24 hours | in (fixed) |
| 1.6.5 | the notice one day before the dark does not slow the game | in (fixed) |
| 1.12.4 | walls are drawn with the mouse | in (fixed) |

### Rules marked for build 1

The first pass found 14 of them that the game did not follow. All were brought in after the second review. None
contradicts a later decision of the director; what comes near one is noted.

| Rule | What the game does now |
|---|---|
| 1.2.5, 1.10.5 | a small note after every raid: kills, walls, turrets and otters lost. It goes when it is closed or the next alarm sounds |
| 1.5.3 | the line about the lever has the button "Raise" |
| 1.7.1 | choosing a speed keeps the pause |
| 1.7.4 | Esc undoes one step: the tool, the panel or window opened last, the selected otter. A right click puts the tool away; with an otter selected it is an order and nothing else (an armed one goes there, at the press; one at work does "this first"); else it calls off a plan or closes what was opened last (director, 2026-12-25) |
| 1.7.5 | the speed falls one step when the ticks take more than half of a second of real time; slow pictures alone cost nothing |
| 1.8.1, tables of 1.8 | alarms for the raid, the coming light, a nearly empty generator, broken walls, a gear rack out of reach and a stopped drill; notices for walls and turrets lost, a dry generator and a failed save; all in the fixed order. For the dark see the first table; the line at the top is red when the fuel will not last until the light (audit: below 48 hours within a day of the dark, anchored too, until there are 50) |
| 1.8.3 | a click on any alarm shows the place and opens what it is about |
| 1.8.7 | with the lever down in a raid only the alarms about the fight stand |
| 1.8.8 | a log of the last 24 hours (J), at most 200 lines, a raid as one line. It is kept with the save |
| 1.9.3 | taking down names the goods that come back; the lever names what it stops; a turret in hand lights up all that would fire there and gives a red light to those the power would not reach, and in a raid a slim bar at the lever shows the same (director, 2026-12-25) |
| 1.9.6 | what cannot be taken down says why |
| 1.9.7 | one line of state in the order of the document (audit: "no otter at it" now stands before "no power"; a machine without power counts in the home power line, with or without an otter at it). That nobody may do the work is told beside "missing", "enough" and "no room" |
| 1.9.8 | the bar over an otter shows when it is hurt or a raid is on, yellow below 60%, red below 30% |
| 1.10.2 | from the first strike the alarm counts the monsters left; its panel shows the time since then |
| 1.10.4 | plans can be made, moved and undone in a raid; work on them begins when the lever is up. Turrets still move between raids only (`docs/DECISIONS.md`) |
| 1.12.1–1.12.3 | a notch zooms by 1.2; the middle and the right button, or the space bar held down, move the view, but the right one does not while an armed otter is selected; 8 pixels are still a click; the view stops 2 tiles beyond the map; C brings it back to the machine. In the light the view rests on the ground while the machine drives, in the dark it goes along (director, 2026-12-25) |
| 1.11 | a lost run goes to normal speed and pauses, and nothing sets it going again (audit). One window names the reason, offers the saves, and can be hidden to look at the base |

### Rules of the decisions log that no row above names

| Decision | What the game does now |
|---|---|
| Doors (2026-12-19) | an open door lets monsters through, an outer one too (audit). When it opens in a raid every monster outside rolls as for a fallen wall; when it shuts it is a wall again, and whoever was still on its way to it turns back to the walls `[Claude, for testing]` |
| Combat rack (2026-12-20) | the otters change on the tiles along its long sides, each at the nearest free one, by themselves with the lever or their own stance. There is one set of gear for everybody, so the rack has no window yet; monsters strike no furniture in this build (B2-R7) |
| Signal as a measure (2026-12-22, addendum 2) | one number. Under the mouse stand the names of the three things that raise it and its course so far, without any gain or loss (audit: the gain a day and the share that fades are gone) |
| Modules and the generator's tier (2026-12-22, last) | two modules at tier 1. At the cap the button says that the generator has to be upgraded (audit); the upgrade is not in this version |
| The collector goes (2026-12-24, addendum 19) | gone, with its limit; stone comes from digging only |
| Fuel tank (addendum 19) | in; B2-R83 names the edges |
| Mending after a raid (addendum 19) | in; B2-R84 |
| Pastimes, pebble board (addendum 19) | in; B2-R85 |
| Posts on the road, the watch of a dark night (addendum 19) | in; B2-R86, B2-R87 |
| Digging by order, not by a click (addendum 19) | in; B2-R88 |
| Large table of work (addendum 19) | in |
| Several dishes in one go, simple meals from the start (addendum 19) | in; B2-R89 |
| Driving anywhere, by goal or direction; ground without an end; rocks crushed, veins flush (addendum 19) | in; raids-screen 1.5.5 to 1.5.7, B2-R91 |
| Departing without fuel | refused with "There is no fuel"; the anchor stays down. In the dark the line says so with the seconds that are left (raids-screen 1.6.6) |
