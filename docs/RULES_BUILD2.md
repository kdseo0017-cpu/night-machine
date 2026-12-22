# Rules of build 2, one by one

Every rule marked for build 2 in the five documents of `docs/design/`, checked against the code (2026-12-22).

- **in**: the game does it.
- **different**: the game does something else, on purpose or because it is still missing in part. The reason stands beside it.
- **left out**: not in the game.
- **later**: the document itself puts it in a later build.

Numbers are those of the documents. A row with several numbers means every one of them. "Fixed" marks what the first
version of build 2 had missed. `B1-R…` and `B2-R…` are entries of `docs/OPEN_QUESTIONS.md`.

## What is still different or left out

| Rule | What the document wants | What the game does | Why |
|---|---|---|---|
| work 2.10, 6.2, 18.1, 18.16; power 1.10 | a machine puts its products on the floor beside it, in lots of 25 | they stay in its tray until somebody fetches them; a full tray stops it | B1-R11, B2-R3. It would change how much is dug, so it is the director's to decide |
| work 8.16; raids-screen 1.10.4 | with the lever up, new plans during a raid | plans already made are built; new ones are refused | as build 1 was approved and tested; the director's to decide |
| work 8.7 (part) | a plan may be put where clearing is already ordered | the clearing has to be called off first | small; rubble without an order takes plans |
| work 8.20 | a finished door pushes nobody | an otter on the tile steps aside | else a door would wait for as long as somebody works there |
| work 9.5 | only the listed things cannot be taken down | beds and the collector cannot either | neither can be bought back yet (B2-R5) |
| work 10.8, otters 12.1 | everything may stand on the edge tiles of the open part; mushrooms anywhere | on edge tiles only walls, doors and turrets | B2-R6: walls have to go there |
| body 9.5 (part) | plans do not count for a room | a tile marked for mushrooms counts before it is sown | the mark costs nothing and is there at once |
| body 19.9 | a check: one use for each room, one bed in a bedroom | no check of its own | the room is worked out from exactly this, so it cannot be otherwise |
| power 3.4 | an order of refusals for the switch of a machine | one reason for both cases | the screen can send neither |
| power 16.2; raids-screen 1.5.3 | the line after a raid has a button "Raise" | the line stands on the left; the large lever lights up with "Raise the lever" | one place for the lever |
| raids-screen 2.6.1 | a check: nobody collapses from hunger with food in reach | checked in the seven days of driving, only reported in the bot games | a bot game may lock doors or call everybody to arms for days |

Nothing marked for build 2 is left out altogether.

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
| 4.1, 4.2, 4.4, 4.6 | who helps | in (awake on rest cure with ✕: fixed) |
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
| 7.0–7.4, 8.1–8.8 | food and eating | in |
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
| 2.10 | leaving the drill | in, but nothing is put on the floor: see above |
| 2.14 | what waits says why, "work starts at 7" too | in (fixed) |
| 3.1–3.7, 3.9 | fuel | in |
| 3.8 | the fuel line says that nobody can refuel in combat gear | in (fixed) |
| 4.1–4.10, 5.1–5.8, 5.10–5.12 | reservations, racks | in |
| 5.9 | without room a machine stops and says so, the stove too | in (fixed); what fills the racks is named |
| 6.1, 6.3–6.7 | hauling | in |
| 6.2 | lots of 25 | in, but fetched from the tray: see above |
| 7.1–7.10 | repair | in |
| 8.1 | drawing with the mouse, tile by tile | in (fixed) |
| 8.2, 8.4, 8.6, 8.8–8.10, 8.12–8.15, 8.17–8.19, 8.21 | plans | in |
| 8.3 | research first | later |
| 8.5 | undo of the last batch | in (fixed) |
| 8.7 | plans on rubble, a fallen outer wall too | in (fixed), but see above |
| 8.11 | the nearest plan first | in (fixed) |
| 8.16, 8.20 | | different, see above |
| 9.1–9.4, 9.6, 9.8–9.11 | taking down, moving | in |
| 9.5 | what stays | different, see above |
| 9.7 | a thing works at its old place until the move is finished | in (fixed) |
| 10.1–10.7, 10.9, 10.10 | the second module | in |
| 10.8 | building on the open part | different on edge tiles, see above |
| 11.1–11.7 | when work is cut off | in |
| 12.1, 12.2, 12.4, 12.5, 12.7 | walking | in |
| 12.3 | full pace between the warning and the dark | in (fixed) |
| 12.6 | no two stop on the same tile | in (fixed) |
| 13.1–13.9 | orders | in; only otters in combat gear take them (addendum 10) |
| 14 | changes to build 1, start, saves | in, but 8.7 and 8.16 as above |
| 18.1, 18.16 | | different as 2.10 |
| 18.2, 18.4–18.8, 18.10–18.12, 18.14, 18.15, 18.17, 18.18 | awkward cases | in |
| 18.3, 18.9, 18.13 | nobody hauls; stove moved while cooking; wreck ordered in the evening | in (fixed) |
| 19 | the old machines | in; research later |

## power-research-craft-skills.md

| Rules | Subject | State |
|---|---|---|
| 1.1–1.7, 1.11, 1.12 | working at a machine | in |
| 1.8 | what is needed is reserved the moment the work is chosen | in (fixed) |
| 1.9 | when a pile is gone it brings what is left | in (fixed) |
| 1.10 | products beside the machine | different, see above |
| 2.1–2.9, 2.11, 2.13 | home power, cold | in |
| 2.10 | room lights dim when power is short | in (fixed) |
| 2.12 | home power in percent, with its list and what is left while driving | in (fixed) |
| 3.1–3.3 | switches | in |
| 3.4 | order of refusals | different, see above |
| 4.1, 4.2, 5.1–5.3 | fuel, smelter | in |
| 16.1, 16.4 | awkward cases | in |
| 16.2 | raid over, lever still down | different: no button in the line, see above |
| 16.3 | the list shows before the start what is left | in (fixed) |
| 16.5–16.10 and the rest | research, workbench, components, refinery, skills | later |

## raids-screen.md

| Rules | Subject | State |
|---|---|---|
| 2.1.1–2.1.8, 2.2.1–2.2.3 | mood and needs in a raid | in |
| 2.3.1 | food alarm red; the game slows only in the dark | in (fixed) |
| 2.3.2 | start reads "2 days" | in |
| 2.4.1 | colours of the mood, the lowest pulses | in (fixed) |
| 2.4.2 | faces | in (fixed) |
| 2.4.3–2.4.5 | needs over the head, panel, cost of a switch | in |
| 2.5, table | food, cold racks, starving | in (fixed: goes only with 2 hours more than needed) |
| 2.5.1 | home power and dim rooms | in (fixed) |
| 2.5.2–2.5.5 | lever, mood, spoiled food, module | in |
| 2.6.1 | check: no collapse with food in reach | different, see above |
| 2.6.2, 2.6.3 | checks: no switching to and fro, no going to and fro | in (fixed) |
| 2.6.4 | check: seven days of driving | in |
| 1.8.5, 1.8.6 | at most three notices, the next one moves up; gone with the cause or after 24 hours | in (fixed) |
| 1.6.5 | the notice one day before the dark does not slow the game | in (fixed) |
| 1.12.4 | walls are drawn with the mouse | in (fixed) |

### Rules marked for build 1 that the game does not follow

Found on the way. They are not part of build 2 and were left as they are.

| Rule | What is missing |
|---|---|
| 1.7.1 | choosing a speed ends the pause |
| 1.7.4 | Esc puts away tool, panel and selection in one step |
| 1.8.1, tables of 1.8 | no lasting alarms for a raid, the coming light, an empty generator, broken walls, a combat rack out of reach, a stopped drill |
| 1.8.3 | a click on the lever's notice does nothing |
| 1.8.7 | food and mood notices stay during a fight |
| 1.8.8 | no log |
| 1.9.3 | taking down names a share, not the goods; nothing says what stops with the lever |
| 1.9.6 | the last drill has no button for taking it down, and does not say why |
| 1.9.7 | another order of reasons for a machine that stands still |
| 1.9.8 | the health bar changes colour at 50% and 25%, not at 60% and 30% |
| 1.10.2 | no count of monsters left, no time since the first strike |
| 1.10.4 | no planning during a raid |
| 1.2.5, 1.10.5 | no note with the result of a raid |
| 1.12.1–1.12.3 | smaller steps of zoom, no dragging with the right button, a click may move 6 pixels, no key back to the machine |
