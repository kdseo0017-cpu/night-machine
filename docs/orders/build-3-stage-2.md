# Build 3, stage 2: a growing base — work order

For a fresh session that sees only this repository. All paths are relative to it. Line numbers are those of commit `af3bde8`; they shift, so search for the names.

**Branch:** start from `claude/build-3-light` (rules of build 3 plus the look and its light quality), work on `claude/build-3-grow`. Never push to `main`, `claude/build-3` or `claude/build-3-light`. Two other sessions work at the same time: stage 3 (wall steps 2 and 3, shockwave launcher, growth of raids; `claude/build-3-defence`) and stage 4 (skills, potatoes, luxury meals, hospital bed; `claude/build-3-skills`). Section 3 says how the three stay apart.

**First step, before all else:** the preparation of 3.1, without any change of behaviour, pushed at once as `claude/build-3-prep` as well as on your own branch. The other two sessions wait for it.

**Later merges:** `claude/build-3` will receive addendum 34 (corner turrets, stock targets, mushroom rack; then the fronts of machines). Merge it when ops says so; do not build it yourself.

**Order of the parts:** as in section 9. Start as many helpers at the same time as really are independent; tests of the touched parts while working, the full check, the browser walk and the long bot runs once per part, in the background. Usage is not a concern now; waiting is. Push after every finished part and report it in a few lines.

**The two open points:** the look of the tier 2 generator and how the next field is found are with the director. Build everything else; ops brings the answers.

**Read first:** `CLAUDE.md`; `docs/DECISIONS.md` addenda 18 to 34 (take the newest file from `main`); `docs/design/power-research-craft-skills.md` sections 2, 6, 8, 9; `docs/design/work-goods-building.md` 8 to 10 and 15; `docs/design/body-rooms-care.md` section 9 and Part 2; in `docs/OPEN_QUESTIONS.md` "Build 3, stage 1" and B2-R47 to B2-R94. Where a design document and the log disagree, the log stands. Later entries of the log override earlier ones.

---

## 1. The rules

"D" = decided by the director or approved by them. Numbers in all entries are *for testing* unless marked fixed. Quotes are from `docs/DECISIONS.md`.

### 1.1 Generator tier 2

| Rule | Source |
|---|---|
| D: 2 modules at tier 1, 4 at tier 2. "The start already has two, so the third module comes after the upgrade to tier 2." | 2026-12-22 (last), confirmed in addendum 20 |
| D: "At the cap the player cannot attach another deck, and the screen says that the generator must be upgraded." | 2026-12-22 (last) |
| D: research project "Generator tier 2, 48 hours: output 900 and up to four modules". Needs no other project; no date blocks it. | addendum 3 |
| D: "It costs 12 components, 60 steel and 48 hours of research" (for testing). "No date blocks it" | 2026-12-22 (addendum) |
| D: output 500 at tier 1, 900 at tier 2 | 2026-12-22 (final entry) |
| Its time: "right after the first dark era, around days 11–13". Reopened in addendum 31; addendum 32 (*Claude's reading, shown to the director*): "generator tier 2 keeps its days 11–13", also when the dark era later moves to day 25. **It is a result to be measured, never a lock.** | addenda 31, 32 |
| D: "the dark era is filled with long research and large pieces of crafting", "the generator's tier 2 (48 hours) and its 12 components first of all." So research, crafting and the fitting must all work while the machine drives and in the dark. | addendum 30 |
| Components are crafted at the workbench; "fitting them is construction work" (*Claude's reading, no objection*). Construction covers "building, repair and the generator's upgrades" (D). | addenda 4, 5 |
| Fitting: 180 s of work (6 game hours) by one otter, in any number of turns; the material is carried to the generator first; progress and material stay in it; the machine runs on at tier 1 until the tick the work is done; cancelling gives all material back and loses the progress; work rests while the lever is down. | design, power 9.2–9.7; ops' proposal in 2026-12-22 (addendum), never contradicted |
| D: raids follow a signal of "the generator's output, the number of modules and the number of active otters"; it "counts the generator's full output, not the power in use". Tier 2 thus adds 16 a day. | addendum 2; confirmed in addendum 30 |
| Power goes to the engine first, then freezer racks (later potatoes), then everything else. Built already. | 2026-12-22 (addendum), (final entry) |

### 1.2 Modules three and four

- D: 9 × 9, attached along at least one tile of edge, corners do not count, no overlap, for good; every module costs the same; built only while anchored. (2026-12-21, 2026-12-22)
- Price: 60 steel, and its outer walls at the price of a wall, "about 375 stone" along a full side. A trial since addendum 14; it "goes on" (addendum 22).
- D: "a new module always comes with walls of step 1 […] so that every extension opens a weaker side: extend or strengthen." *Rejected:* walls of the best step the player has. Doors likewise. (addendum 29)
- D: every module beyond the two of the start adds 5 shale an hour to the 10 (addendum 18): 15 with three, 20 with four.
- D: a module joined over the only door brings a door in its own far wall, free of extra charge (addendum 18). Built.
- No limit to the variety of shapes; "one-tile necks are allowed, and outlines can turn jagged" (2026-12-21).

### 1.3 Rigs

- D: "a growing base gets more rigs, not a better one". "One rig for each module. The rig stands at that module's own outer side, so modules that end up inside have no room for one." (addendum 20)
- D: "the game starts with one rig, and a second one is an option of early growth" (addendum 21). So the second rig is possible at tier 1, on the second module, and needs no research.
- D: "a further rig is dear": 60 steel, 6 components, 80 stone. "The first rig can always be rebuilt without components *(ops)*." (addendum 21)
- D: "no cap for several rigs on plain ground". This withdraws the reading of addendum 20 that all rigs together pump no more than one. (addendum 21) *Wherever an older text says so, it is void.*
- D: "Each rig still counts by itself whether it stands on a field." The outline before driving marks the rigs that will. (addenda 20, 21) This changes the present rule that any part of the machine over a field is enough.
- D: plain ground 1 shale an hour, a field 6 (addendum 21). Before: 2 and 6.
- D: works by itself while anchored, draws power (150 each), no otter; what it pumps goes into the tanks by itself; it holds 75 of its own (addenda 15, 19). Built, for each rig.
- D: the rig is the nodding pump; it folds in before driving; it has a weak lamp at night (addendum 17). Built.
- Ops' count (addendum 21), days on a field needed in eight light days with raw shale: two modules with one rig 2.4, with two 0.4; four modules with two rigs 2.4, with three 1.1.

### 1.4 Shale fields run dry

- D: "a shale field runs dry as it is pumped", "like an ore vein, and is plain ground afterwards." Holds about 480. "The black ground grows paler as it empties; no number and no text are added to the screen." (addendum 21)
- Several rigs on one field empty the same 480. It stays dry when the machine comes back ("What was dug or crushed stays so when one comes back", `docs/design/raids-screen.md` 1.5.6).

### 1.5 Research room

- D: comes in this stage (addendum 30). "Research is 1.25 times as fast at a bench in a research room." A room closed by walls and doors with at least one research bench and nothing but research benches; racks do not spoil it; any number of benches; no penalty without it; needs no power to be one. (design, body-rooms-care 9.5–9.13 and Part 2.1; bonus decided 2026-12-22, later)
- When the room opens (a wall falls), the bonus stops at once.

### 1.6 Taking walls down

- D: "demolishing a wall gives back all its steel and none of its stone"; "it was half of everything". Reason: a new module turns outer walls into inner ones, "18 tiles from two modules to four". (addendum 24; "the research and the refund stay", addendum 25)
- "A door goes through the same steps at the same price as the wall. An intact wall gives back all its steel when demolished; the wreck of a breached one, if cleared away, still a quarter, because a breach is meant to hurt" (*Claude's reading, addendum 25*).
- So: stone wall → nothing; door → 5 steel; later steps → all their steel. Everything that is no wall or door stays at half (turrets come back whole, addendum 30).

### 1.7 Contradictions, and which side holds

| Older | Newer, holds |
|---|---|
| Third module buyable at tier 1 (`most: 3`, the game today) | cap 2 at tier 1, 4 at tier 2 (addendum 20) |
| All rigs on plain ground pump no more than one (addendum 20) | no such cap (addendum 21) |
| Plain 2/h, fields three times that, endless | 1/h, six times, runs dry (addendum 21) |
| Any part of the machine over a field is enough | each rig by itself (addendum 21) |
| Refinery pairs with a further module | research only (addendum 20) |
| Refund of half for walls | all steel, no stone (addendum 24) |
| Tier 2 "after the first dark era" as an order | no lock; "around days 11–13" is the aim (addenda 31, 32) |
| Dark era every ten days | will become day 25 and four days long, but "stays as it is for now" (addendum 33); it is being tuned. **Do not change `era`.** |

### 1.8 Not in this stage

Tier 3; polymer; battery; better rigs; the switch for automatic refilling; wrecks of other machines in the dark (addendum 32, unanswered); the new calendar; wall steps 2 and 3 and raid growth (stage 3); skills, potatoes, luxury meals, hospital bed (stage 4); monsters breaking rigs or machines (build 4).

---

## 2. What the code has, and what is missing

| Part | Exists | Missing |
|---|---|---|
| Output | one number `power.output: 500` (`src/config/battle.ts:862`), read directly in `power.ts:36` (`readPower`), `devices.ts:206, 254, 257`, `raid.ts:78` (`signalGain`), `invariants.ts:90, 456`, `src/ui/hud.ts:810`, `tools/range/arena.ts:182` | a tier in the state; one function for the output that all of these ask |
| Cap on modules | `day.module.most: 3` (`src/config/day.ts`), refusal `tier` (`modules.ts:24`), greyed button and `reason.tier` (`hud.ts:662, 695`), invariant (`invariants.ts:413`) | the cap from the tier |
| Joining a module | complete: `modules.ts`, `placement.ts:26–57`, walls of step 1, door, closing, fuel share | tests with four modules and odd outlines |
| Upgrade | `generator2` in `src/config/research.ts` with `offered: false`; carrying goods to a plan (`work.ts` `supply`), work on a plan (`jobs.ts` `workOn`), the bench makes what plans wait for (`food.ts` `owed`) | a job of its own kind, command, window, `opens()` for something that is neither building nor furniture (`research.ts:31`) |
| Rig | `objects.rig` (`battle.ts:721`): `onHull`, not buildable, not movable, `needed`; `rig.ts` (hanging, `hangAgain` after a module, `onField` for the whole machine); each rig already pumps and passes on for itself (`devices.ts` `runDevices`, `passOn`) | placing, price, one per module, `onField` for one rig, more than one in look, sound, pointer |
| Pace on a field | `perHour: 2`, `fieldPace: 3`; `groundFactor`, `paceHere` (`devices.ts:340, 383`) ask for the machine, not for the rig | 1 and 6; both ask for the rig |
| Fields | from the seed, at most one in every square of 100 tiles (`terrain.ts` `fieldOfSquare`, `fieldsOnMap`, `inField`); laid out in `derived.field` (`derive.ts:430`) | how much was pumped out of each |
| Research room | rooms are data (`day.rooms`), the bench has `roomTag: 'researchBench'`, `roomFactor` multiplies research too (`devices.ts:346`) | one record with `workFactor: 1.25`; name in both languages |
| Refund | `refund()` (`jobs.ts:434`), one share for all | a share by goods for walls and doors; hover text `about.demolish` |
| Ground growing paler | `GroundTile.left` exists and is always 1 for fields (`src/ui/look/world.ts:459`); `vein.js` `pose` ignores `amount` for shale; plain picture `stage.ts:195` | both read the share that is left |
| Order to drive | outline with the rigs lit all together (`overlay.ts` `courseSigns`, `outline`) | each rig lit by itself |

---

## 3. Files, and staying out of each other's way

### 3.1 First commit: a small preparation, shared by all three stages

Ask ops whether it is already in the base. If not, make it your first commit, with **no change of behaviour**, push it on your branch at once and tell ops its hash, so that it can go into `claude/build-3` and the other two stages:

1. **`offered` is worked out, not written.** A project is offered when something needs it. Remove the flag from `src/config/research.ts`; `offered()` asks `opens()`. For tier 2 `opens()` must also look at the tiers, and the research window then needs a picture for it (the generator itself). Otherwise three sessions change neighbouring lines of one list. `research.test.ts:47` pins the list; let it derive the list from the config.
2. **`outputOf(g)` and `moduleCap(g)`** in a new file `src/sim/battle/tier.ts`, for now returning the two config numbers. All readers of 2.1 go through them. Stage 3 works in `raid.ts` and needs only the call.
3. **`StructureDef.back`:** the share of each material that taking it down gives back; absent = `work.demolishRefund`. `refund()` reads it. No values yet. Stage 3 then only fills in its walls.
4. **Save version.** `src/config/index.ts:70` is 17. Reserve 18 for this stage, 19 for stage 3, 20 for stage 4; whoever merges sets the next free number. Saves of another version are refused, so none needs migrating.

### 3.2 Own files

| New file | Holds |
|---|---|
| `src/config/growth.ts` | the tiers (output, modules, cost, project, seconds of fitting), the field's amount |
| `src/sim/battle/tier.ts` + `tier.test.ts` | tier, output, cap, order and refusals, finishing |
| `src/sim/battle/rigs.test.ts` | more than one rig |
| `src/sim/battle/dry.test.ts` | fields running dry |
| `src/sim/battle/grow.test.ts` | three and four modules, refund, research room |
| `tools/bots/grow.ts` | the bot that grows (hooked into `battlebots.ts` by one line) |
| `src/ui/look/models/kit/heart-2.js` | the tier 2 generator, once chosen |

State, smallest form: `BattleState.tier: number` (1 or 2) and `BattleState.land.pumped: Record<string, number>` (pieces taken from the field of a ground square, key `sx,sy`; absent = none). New job kind `upgrade`. New command `generator.upgrade` (no payload).

### 3.3 Files all three touch

| File | This stage | Others | Proposal |
|---|---|---|---|
| `src/config/battle.ts` | line of `rig`; `power.output` leaves; `back` on `wall` and `door` | 3: new walls after `door`, launcher, `raids`; 4: bed, potato rack | change your lines only; never reorder or reformat |
| `src/config/day.ts` | `rooms.research`, `module.most` leaves | 4: `crops`, `items`, `diets`, `rooms` (kitchen, sick room) | put `research` between `bedroom` and `kitchen`; stage 4 appends after `kitchen` |
| `src/sim/battle/jobs.ts`, `placement.ts` | `upgrade`; `refund`; placing on the hull; `demolishTarget` for a rig | **3: raising a wall over a standing one (`replaces`, `displaced`, `complete`)** — the most likely real conflict | this stage owns `refund()`; stage 3 owns `replaces()` and everything a raised wall does. `complete()` gets one early branch `if (j.kind === 'upgrade')` that calls `tier.ts` |
| `src/sim/battle/raid.ts` | one call in `signalGain` | **3: pace of raids** | nothing else here. Do not tune raids in this stage |
| `src/sim/battle/devices.ts` | output, `groundFactor`/`paceHere` with the rig | 4: potatoes' draw in `homePower`, speed by skill | touch only these functions |
| `src/sim/battle/types.ts`, `commands.ts`, `src/sim/types.ts` | one field, one command each | 3 and 4 too | add beside what is related, not at the end of a list |
| `src/ui/i18n.ts` | names in English and Korean | 3 and 4 too | insert next to the related keys, not at the end of a block |
| `src/ui/words.ts`, `hud.ts`, `overlay.ts` | window of the generator, card of the rig, outline | 3: cards of walls; 4: panels of otters | the window's new part in a function of its own file `src/ui/generator.ts` |
| `src/ui/look/world.ts`, `kit/index.ts`, `chosen.js` | heart by tier, field, rigs | 3: walls; 4: potato, hospital | one line each |
| `tools/determinism.ts`, `tools/bots/monkey.ts` | commands | 3 and 4 too | own block with a comment |
| `docs/OPEN_QUESTIONS.md` | section "Build 3, stage 2", numbers `B3-G1` … | `B3-D…`, `B3-F…` | own section, own letters. Do not edit `docs/DECISIONS.md` |

**Meaning collisions, not only lines:**
- Speed of fitting must go through the same speed as all building (`workOn(g, j, speed)`), so that the skill "construction" of stage 4 works for it by itself; research likewise multiplies room and otter.
- Taking down a wall of step 2 or 3 gives all its steel: with `back` in place stage 3 needs no code for it.
- A module's walls are `day.module.wall = 'wall'`. Stage 3 must keep the id `wall` for step 1.
- Raid sizes are measured again only after stages 2 and 3 are together: tier 2 with four modules raises the signal, stage 3 changes its pace.

Merge `claude/build-3` into your branch at the end of every part of section 9, not once at the end.

---

## 4. The look

`docs/ART_DIRECTION.md` section 8 is the director's taste. Every object of the game is chosen by the director (addendum 13): four designs of entirely different form, all in one file, seen from the game's view (addendum 15).

| Thing | State |
|---|---|
| Generator, tier 1 | chosen: the one-eyed turbine (addendum 15), `src/ui/look/models/kit/heart.js` |
| **Generator, tier 2** | **nothing exists or was chosen.** Needs designs for the director. Until then build the rules with the present model. Ops asks the director whether it is the same machine grown or a new one; wait for that answer before drawing |
| Generator while it is being fitted | made after the choice: material lies in the machine, one otter works at it |
| Rig | chosen: the nodding pump, `kit/derrick.js` (not `rig.js`, which is the machinery for moving parts); the same for every rig. `World.rigs` already draws a list and turns each one to its side |
| Shale field | chosen: flat fine black gravel (addendum 17), `kit/vein.js`. Paler is the director's own rule and needs no choice: black goes over into the brown of the ground |
| Module, inner and outer walls, door, research bench | chosen and in the game |

Work here for the main session, not for helpers:
- `heart-2.js` exports the same places as `heart.js` (`EYE_AT`, `PILLARS`), because light and fuel are hung on them; same footprint 3 × 3. A line in `chosen.js` switches it.
- `vein.js` `pose`: `amount` tints shale; the flakes grow fewer, as with ore. Continuous, no steps. The plain picture does the same in `drawField`. The number of draw calls does not change.
- `show.ts:764` adds up the strokes of all rigs into one number: with several they would all nod several times too fast. One count for each rig id. With 6 instead of 3 on a field the pump may look hectic: tune `STROKES`, not the rule.
- Outline before driving: every rig pulses for itself, and only over a field that still gives something.
- Placing a rig: the places on the hull where it may hang are marked while it is in hand, as with turrets. A shape, no text.
- The moment tier 2 starts: the light of the generator sinks for a second and comes up stronger, with one deep note. No banner. Check with `tools/flash-check.mjs` (at most 3 large flashes a second).
- Speed: four modules in a night raid on the reference picture, and the light version if it is in the base. Compare with two modules.

No text, no number and no explanation is added to the screen (addendum 12). New words are only names, and the goods signs with amounts that every button of a plan has. The card of a locked thing already names its project. `about.demolish` gets shorter, because one share no longer holds for all; the window of a wall already shows what it gives (`demolishGives`). The panel must fit half a desktop window (addendum 34).

---

## 5. Details of building it

**Tier.** Order at the generator's window. Refusals in this order: highest tier → already ordered → not researched. Goods may still be missing. The plan counts as a plan: steel is kept for it, and the bench makes the missing components with no target set. Cancelling puts everything beside the generator (its own tiles are blocked). Refuelling goes on; both reach it from any free side. The new output and cap hold from the tick the work ends, so a turret waiting for power may switch on in that tick. The work goes on while driving and in the dark, unlike that on a module. It never counts as something that blocks a way.

**Rigs.** `build.place` with `def: 'rig'` on a hull tile. Refusals: no outer side or a corner (`outward()` is null) → that module has one already, or one is planned → a door or a plan on that tile → the ground tile before it is taken by another rig (inner corners of an L) → not anchored. Which module a rig belongs to follows from its tile; do not store it. `demolishTarget` finds furniture by `objectOn`, which a rig does not have: use `hungBefore` for a click on the ground tile. The last rig cannot be taken down (it is `needed`). A door may not be ordered on a rig's tile. When a module is joined where a rig hangs, the rig moves straight out to the new module's far side as today (`hangAgain`); this leaves the old module free for another. If that place belongs to a third module that has one, it takes the nearest free place of the new module. Goods in it go along.

**Fields.** `richAt(ground x, y)`: the field of the ground square, `inField`, and less pumped than it holds. A rig asks it for the ground tile it hangs over. `onField` for the whole machine is also read by `tools/selfplay.ts` and the bots; change them too. Do not take it from `derived.field`, which knows only the shape; then nothing has to be laid out anew when a field runs dry. In `finishPiece` a piece counts for the field that the rig stands on. From the tick the last piece is out the rig works at the pace of plain ground; its begun piece keeps its progress. The outline past the edge of the map must work too (`fieldsOnMap` with an origin).

**Four modules.** Four squares can stand like a pinwheel and close a piece of ground in. Nobody gets there: monsters must not count it as a goal, no rig may hang into it, otters must not be sent there, and nobody may be standing there when the last module is joined. Test it on purpose. A row of four is 36 tiles long; the map has 96 tiles of margin (`deck.margin`), so alarms and monsters still have room, but check the walk of the alarm on the far side.

---

## 6. Tests, invariants, measurements

**Tests** (values from the config; each new number pinned in one place)
- Tier: refusals and their order; twelve components are made without a target; two otters share the work; lever down in the middle and up again; order, cancel, order; save and load at half; output and cap change in the tick of the end and never before; tier 2 while driving in the dark.
- Raids: the signal rises by the difference in output only from then on.
- Rigs: each refusal; two rigs of which one stands on a field; price with and without components; tanks full with two rigs; a module joined over a rig in all four directions; a rig in an inner corner.
- Fields: exactly the amount comes out at the fast pace; two rigs share it; leaving and coming back; switched off at the last piece; save and load.
- Refund: stone wall, door, wreck of each, turret, furniture; the books (`made`, `used`) still balance.
- Research room: with and without a door, a rack in it, a stove in it, wall wrecked during research, two benches.
- Existing pins that change: `day.test.ts:35`, `outside.test.ts:388` (now 1, 6, 150, 75), `battle.test.ts:35` and `:602`, `daily.test.ts:31` and `:231`, `start.test.ts:114`, `journey.test.ts:228`, `research.test.ts:47`, `raid.test.ts:242` in `src/ui`, and `mostFor` in `testHelpers.ts`.

**Invariants** (`invariants.ts`, every step)
- The tier exists; modules ≤ the cap of the tier; at most one upgrade is planned, and none at the highest tier.
- The turrets never get more than the output of the tier.
- At most one rig for each module; each hangs on an outer side, no corner, no door; no two before the same ground tile. (The present check covers a part.)
- For each field: a whole number from 1 to its amount, and the square has a field. All of them together are no more than the shale dug.
- A field from which everything is pumped makes no rig faster.

**Determinism:** the scripted run orders the upgrade, places a rig, joins a third and fourth module, takes down a joint wall and empties a field (small amount and short hours in the config of the script). The monkey gets the new commands with nonsense too.

**Bots** (`tools/selfplay.ts`; 60 games, seeds 1 to 60; the longer ones 24)

One new bot, `grower`: refinery → tier 2 → third module → fourth, a second rig as soon as components allow it, a research room, drives to a field with something left. `toField` in `battlebots.ts` puts the middle of the machine over the field; it must now put the rigs there and leave dry fields out.

| To measure | Good, or the number to turn |
|---|---|
| Day of tier 2 and of modules 3 and 4 | tier 2 around days 11–13; else hours of research, or seconds of fitting |
| Days on a field in eight light days, by modules and rigs; fields emptied | one to three days (ops' aim, addendum 19) |
| **Do all rigs fit on one field?** Fields are 25 to 35 by 13 to 19 tiles, four modules in a square 18 by 18 with the rigs one tile outside: rigs on opposite sides cannot both stand on a narrow one. Ops' count assumed that all do | if the need rises above three days, `land.fields.half` is the number to turn |
| Fuel at the departure and when the light comes, 2, 3 and 4 modules | nobody swallowed with a rig working and a field visited |
| First dark era survived with plain ground at 1, no second rig | not below the figures of today by more than chance (about 20 points over 24 games) |
| Share of otter time without work in the dark | lower than 66–71 % (stage 1) |
| With and without a research room: day of tier 2, steel spent on walls | is it worth its walls? |
| Stone and steel for modules 3 and 4, against turrets given up | does the base fall in the raid after a module? |
| Third raid on, base with 4 modules at tier 2 against one that stayed small | for stage 3; report, do not tune |

Run the fuel figures a second time with the calendar on trial, without changing the config: `era.lightDays=24 era.darkDays=4 days=32`. Ops' count for it: four modules burn about 1,900 shale in four days, and about two fields have to be visited. Check whether 480 in a field, 240 in a tank and 300 in the generator hold for that, and report.

**At the end:** `npm run check`, the browser walk, one full run of `npm run determinism`, then one play file.

---

## 7. Work that can go to Sonnet helpers at the same time

After the main session has committed types, config and failing tests (helpers never touch those, never use git):

| Helper | Task | Files | After |
|---|---|---|---|
| A | refund by goods; hover text | `jobs.ts` (`refund` only) | preparation |
| B | fields run dry: `richAt`, pumped, pace for each rig | `terrain.ts`, `rig.ts`, `devices.ts` (three functions) | preparation |
| C | `grower`, readings of 6, second calendar | `tools/bots/grow.ts`, `tools/selfplay.ts` | types |
| D | plain picture: paler field; names; card of the rig | `stage.ts`, `art.ts`, `i18n.ts`, `hud.ts` | B's signature |

A and B share no file. B and the rigs both work in `rig.ts`: B first, or hand B the function `richAt` in `terrain.ts` alone.

Opus helper (`implementer-core`): placing, moving and refusing rigs with modules (`placement.ts`, `rig.ts`, `modules.ts`), and the pinwheel. Main session itself: tier and job `upgrade` (state, power, raids and work meet there), everything under `src/ui/look`, invariants, the review of every diff.

---

## 8. Numbers and small rules nobody decided

All **[Claude, for testing]**; put them into `docs/OPEN_QUESTIONS.md` as `B3-G…`.

| What | Suggestion | Why |
|---|---|---|
| Time to build a rig | 30 s of work, from inside behind the hull tile | as long as the research bench and other large machines; nobody has to go out |
| Rig built only while anchored | yes; work on it rests while driving | it stands on the ground |
| Price of a rig when none stands | 60 steel, 80 stone, no components | follows from ops' line. It cannot happen before things break (build 4); one test is enough |
| Taking a rig down | half back, like a machine; not the last one | general rule |
| Moving a rig | not possible, as today | keeps the choice of the side a choice; ask after play |
| Which tile decides about a field | the ground tile the rig hangs over | that is where the pump stands |
| What is left to see of a dry field | brown, with a last 10 % of the black | one recognises where one has been |
| Notice when a field is dry | none | the ground is pale and the pump nods slowly |
| Stone from the wreck of a wall or door | none; steel a quarter, rounded down | an intact wall gives none, so its rubble cannot give more |
| A door put into a standing wall | the wall's steel comes back, no stone | the same rule |
| Order of carrying for the upgrade | steel, then components | fixed order for all plans |
| Place of the upgrade among building plans | as any new building, after repairs | no rule of its own |
| Fuel store at tier 2 | stays 300 | with four modules a sleeper is woken in the dark; the design calls that intended (work 15.9) |
| Lines in the generator's window before ordering | none beyond the goods | the design wanted output and fuel "before and after" (raids-screen 3.5.4) and a word about larger raids (power 9.8); addendum 12 is newer |
| Taking down walls by dragging along them | yes, with a click for a single one as today | joining two modules leaves up to 18 walls to clear |
| Key of the research room in the config | `research` | beside `bedroom`, `kitchen` |

---

## 9. Order of work

| Part | Content | Size, roughly |
|---|---|---|
| 0 | preparation (3.1) | small; about 10 files, few lines each |
| 1 | tier and upgrade, cap on modules, window | medium; 12 to 15 files |
| 2 | fields run dry, rigs count for themselves, 1 and 6 | medium; 8 files |
| 3 | more rigs, placing, modules three and four, pinwheel | the largest rules part; 10 files, the most edge cases |
| 4 | refund, research room | small; 6 files |
| 5 | look: field, rigs, outline; then the generator after the director's choice | medium, waits for one answer |
| 6 | bots, both calendars, review, play file | medium; long runs |

Parts 2 and 4 can run beside part 1. Everything but the shape of the tier 2 generator can be finished without the director.

**Report to ops at the end:** what is in the game, the table of 6, the list of `B3-G…`, and these points to ask after play: Is the third module wanted, with three otters aboard? Is a second rig bought before tier 2? Is looking for the next field a pleasure or a chore? Should a rig be movable?
