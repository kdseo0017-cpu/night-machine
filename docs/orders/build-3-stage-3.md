# Work order: build 3, stage 3 "defence"

**Base and branches (this paragraph overrides anything below that says otherwise).** Start from `claude/build-3-light` (rules of build 3 plus the look and its light quality) and work on `claude/build-3-defence`. Never push to `main`, `claude/build-3` or `claude/build-3-light`. The stage 2 session makes a small shared preparation commit first (`offered` worked out from the content, `outputOf(g)` and `moduleCap(g)` in `src/sim/battle/tier.ts`, `StructureDef.back` for refunds) and pushes it as `claude/build-3-prep`: merge it as soon as it is there, and begin with what does not touch those places. `claude/build-3` will receive addendum 34 (corner turrets, stock targets, mushroom rack; later the fronts of machines): merge it when ops says so, do not build it yourself. The orders of the other two stages are beside this one in `docs/orders/` on `claude/build-3-orders`.

**Pace.** Usage is not a concern now; waiting is. Run independent parts at the same time, the tests of the touched parts while working, and the full check, the browser walk and the long bot runs once for each part, in the background. Push after every finished part and report it in a few lines.

For a fresh session that sees only the repository. Work from `claude/build-3` on your own branch `claude/build-3-defence`. Two other sessions work at the same time: stage 2 (generator tier 2, up to four modules, more rigs, fields that run dry, research room) and stage 4 (skills, potatoes, luxury meals, hospital bed).

Read first: `CLAUDE.md`, `docs/ARCHITECTURE.md`, the newest `docs/DECISIONS.md` **from `main`** (up to addendum 34 at least; a branch may carry an older copy), `docs/design/raids-screen.md` 3.4, `docs/OPEN_QUESTIONS.md` (Build 3).

**What the stage delivers**
1. Wall steps 2 (stone bound with iron) and 3 (reinforced concrete), doors alike, raised by drawing over standing walls.
2. The breached concrete wall that keeps its bars; full steel back on demolition.
3. The shockwave launcher.
4. Raids that grow at the right pace.

**How to read the marks.** "Add. 24" = the addendum with that number in `docs/DECISIONS.md`. *[Claude, for testing]* = nobody decided it; put it into the config with that mark and list it in `docs/OPEN_QUESTIONS.md`. Line numbers are those of commit `af3bde8` and drift; search for the name.

**Three points wait for the director** (they are asked separately; section 7 has the value to start with): how fast raids grow; who may hold the second raid; how the side of a raid is drawn. Everything else can be built at once.

---

## 1. What is decided

### 1.1 The steps

| Step | Building | Added price | Whole price | Health | Research | Source |
|---|---|---|---|---|---|---|
| 1 | granite wall | – | 15 stone | 500 | none | add. 22 |
| 1 | granite door | – | 15 stone, 5 steel | 500 | none | add. 22 |
| 2 | stone bound with iron | 5 steel | 15 stone, 5 steel (door 10 steel) | 800 | none | add. 24, 25 |
| 3 | reinforced concrete | 35 steel, 20 stone | 35 stone, 40 steel (door 45 steel) | 2000 | `concrete`, 16 h | add. 24 |

- Add. 24: "Stone wall plus 5 steel, health 800, no research. Cheap enough to close a whole ring early." and "35 steel and 20 stone more, health 2000. The main wall."
- Add. 24: "steel up to reinforced concrete stays 40 in all (approved)". "The study had advised 30; it is tried if nobody builds it." So 30 is the decided next try, not a new question.
- Add. 24: "reinforced concrete is opened by research, about 16 hours (approved)". This replaces "no research is needed" of add. 22.
- Add. 24: "The wall's steps are a list in the config, never a fixed number in the code." "Build 3 brings steps 1 to 3". Steps 4 to 6 (add. 25) are **not** built now and are not shown anywhere.
- Add. 25 replaces the iron cramps of add. 24 by "two thin black iron bands"; "price, health and 'no research' stay" *(Claude's reading)*.

### 1.2 Raising

- Add. 29: "raising a wall works like building (ops' recommendation, director): the player picks the better wall in the build menu and draws over standing walls, one tile or a whole side. *Rejected:* clicking each wall and pressing 'raise'."
- Add. 29: "a cracked wall that is raised comes out whole". This replaces "damage it has stays" of add. 22.
- Add. 29: "Until the work is done the old wall stands and holds as it did. A raid stops the work, which goes on afterwards with its progress and materials kept, as all building does."
- Add. 22: "a turret on it stays in place; a row is ordered by dragging, but finishes tile by tile; no work during a raid".
- Add. 29: "a new module always comes with walls of step 1 … so that every extension opens a weaker side: extend or strengthen." Rejected: walls of the best step at a higher module price.
- Add. 29 *(Claude's reading)*: "doors follow the same three rules". Add. 25 *(for testing)*: "a door goes through the same steps at the same price as the wall". Add. 23 *(ops, for testing)*: the concrete door "has the wall's health".

### 1.3 Breach, repair, demolition

- Add. 22: "a breached wall of reinforced concrete keeps its bars (director). It stays as a wreck, as every wall does, and is raised again for work, plenty of stone and a little steel: 8 steel and 20 stone. A wall that is damaged but not breached costs work only".
- Every other wreck: a quarter of its price, rounded up for each material (2026-12-19).
- Add. 24: "demolishing a wall gives back all its steel and none of its stone (approved); it was half of everything."
- Add. 25 *(Claude's reading)*: "the wreck of a breached one, if cleared away, still a quarter, because a breach is meant to hurt". Add. 22, ops' note: that is 10 steel for concrete, "and a stone wall can be built in its place".
- Unchanged from before: outer walls cannot be demolished; a called-off plan gives everything back; a turret comes off before its wall is demolished; between raids otters repair dents by themselves.

### 1.4 The shockwave launcher

`docs/design/raids-screen.md` 3.4 is the full rule set (11 points). Build it as written. The decisions behind it:
- 2026-12-22 (night): "An otter fires a cone-shaped shockwave that pushes the crowd off the wall." "It is used only from a firing step, not through a wall." "The player aims it directly, also while paused; otters never use it on their own." "An otter takes one charge from the combat rack when putting on combat gear."
- Add. 3: research 24 hours, after the refinery.
- Add. 4: "the shockwave launcher always fires exactly where the player aims … The shooting skill may change only how strongly it pushes, never where the shot goes; by how much is open." Until the director says more, skill has no effect.
- Add. 34: "machines that make several things start with no stock target". The charge is made at the workbench, so its target starts at 0 and the player sets it. This is newer than the design text, which says nothing of a target.
- Add. 34: the combat rack serves at all eight places around it.
- Look: add. 10 "the shockwave … good enough for the MVP"; add. 15 "the weapons of the firing range go into the game as they are". No new round is needed.

Values of 3.4, all *[for testing]*: tiles 1, 3, 5 in three rows straight out from the wall tile aimed at; push 2 tiles; 1 damage; stands 2 s; then 30 % slower for 3.5 s; up to 2 charges in the rack for each set of gear in it; 5 chemfuel, 30 s at the bench, volume 1; a trip back to the rack costs the 4 s of changing.

### 1.5 Raids

- 2026-12-22 (addendum 2): the signal gains output ÷ 25, 3 per module, 2 per active otter each day; a tenth fades each day; it starts at 30. "Stored goods never count. Turrets do not count either". Hidden adjustment ×1.08 / ×0.85 between 0.8 and 1.3; chance ±15 %.
- Add. 10: size = signal ÷ 5 *(Claude, for testing)*.
- Add. 30: "walls do not count toward the size of raids (ops' recommendation, director). Raids go on growing with the days, the generator, modules and otters; their pace is raised as a whole, so that walls have to be raised in time."
- Add. 32: "an ordinary raid comes every four days on average … 3 to 5 days apart. The first stays on the evening of day 2." And: "Fewer raids must not simply mean larger ones: how fast their size grows is lowered when the later days are tuned (stage 3 of build 3)."
- **Contradiction and how it is resolved.** Add. 30 raises the pace, add. 32 lowers it. The newer one holds: growth *per day* goes down, because the days between raids doubled. What stays of add. 30: walls do not count, and raids do not level off, so that step 1 is not enough for ever.
- Add. 33: shelled monsters from the second raid on *(for testing)*. Add. 34: "**Open:** how hard the second raid is".
- Add. 30: "losing the first raid stays a defeat". Do not soften the first raid.
- 2026-12-20: monsters go to the nearest place with room; "Monsters do not walk around the machine looking for free walls." So they do **not** look for the weaker wall. Do not add that.
- 2026-12-22: the signal may be shown as one number, never the number of monsters. Nothing new is written on the screen.
- Add. 32 and 33: the dark era moves to about day 25 only after stages 2 and 3 are in. **It is not moved here.**

### 1.6 Looks and general rules for this stage

- Add. 25: "no pattern repeated on every tile; the top stays quiet; only long lines along the wall; steps differ by warmth, lightness and shine of the material, not by ornaments. Every new drawing shows neighbouring steps side by side on one base."
- Add. 26: "plain, straight, cleanly finished concrete, without the black iron at its edges … Its bars show only while it is built and when it is damaged or breached." (Replaces add. 23.)
- Add. 27: how hard a wall is shows in its surface and a slight difference in colour.
- Add. 28: direction approved. Still to refine: the side looks three-dimensional on every step; step 2 has "neater, squarer cut stone than step 1"; concrete "is not dead matt; some of the texture of concrete stays".
- Add. 22: "bars rise from the stone, concrete is poured, it sets with a heavy thud. Neighbouring tiles of concrete lose their joint and become one mass. A breached one shows bent bars. No text and no numbers are added."
- Research: a project appears in the list only when its result is in the game. Switch on `concrete` and `shockwave` in the same commit as their results, not before.
- Add. 34 also decided: turrets on corners shoot into the base; a light version of the look for weak computers. Both are other sessions' work. Merge them in; do not redo them.

---

## 2. What the code has and what is missing

### 2.1 Walls

| Place | Today | To do |
|---|---|---|
| `src/config/research.ts` 19, 22 | `concrete` and `shockwave` with hours, `offered: false` | set to true when done; pinned in `research.test.ts` 34–38 |
| `src/config/battle.ts` 660–661 | `wall`, `door` with `hp`, `cost`, `buildSeconds`, `needs` | four new records |
| `src/config/index.ts` `buildings` | `wall`, `door` by properties (`blocksMove`, `blocksSight`, `roomBoundary`, `door`, `mountable`) | the same four |
| `src/sim/battle/placement.ts` 348 `buildProblem` | refuses a wall on a standing wall; `doorInWall` lets a door replace a wall without a turret | a case "raises a standing wall", also with a turret on it |
| `placement.ts` 110 `hasJob`, 310 `staysDoor`, 328 `raisesWreck` | one job for a tile; a door in a stroke of walls stays; a wreck is raised only by the same building | see 2.2 |
| `src/sim/battle/jobs.ts` 99 `orderBuild` | takes the whole price | the added price only |
| `jobs.ts` 151 `wreckPrice`, 170 `wreckTicks` | a quarter, rounded up; time from health | own price per structure; own time (2000 health would be 296 s in a raid, 59 s between raids) |
| `jobs.ts` 176 `isPlanned`, 233 `orderRepairs` | a plan on a tile stops the repair of its dents | a raise that waits must not stop repairs |
| `jobs.ts` 343 `jobShut`, 354 `replaces` | a job that replaces a standing wall rests in a raid | already right for raising |
| `jobs.ts` 401 `displaced`, 429 `demolishGives`, 434 `refund` | half of everything | for the ladder: all steel, no stone; nothing back when raising |
| `jobs.ts` 507 `complete` | removes and places anew; fails when a turret stands on it | one swap in place |
| `jobs.ts` 72 `dropJobsAt` | when the wall falls, its jobs end and goods are put down | right as it is; test it |
| `src/sim/map/edit.ts` 81–145 | place, remove, wreck, repair | a new edit that swaps the building and keeps turret, door state and lock |
| `src/sim/battle/monsters.ts` 235 `breakCost`, 515 `strikeWall`; `invariants.ts` | read health by building | nothing, but test: an inner concrete door against walking round it |
| `src/sim/battle/modules.ts` ~87 | new modules use `module.wall`, `module.door` | nothing; both stay step 1 |

### 2.2 How raising should work *[Claude, for testing, where no source is named]*

- **The list.** `src/config/walls.ts`: `ladder: [{ wall, door, adds, mend, mendSeconds, raiseSeconds }, …]`, in order. "Is this a better step of the same kind?" is answered from the list. No system names a building.
- **Price of a jump** = the sum of `adds` between the two steps. Step 1 to 3 costs 40 steel and 20 stone at once. Step 2 may be skipped.
- **On empty floor or on foreign rubble** the whole price is paid and the wall comes out in that step. On the wreck of a *lower* step the wreck must be raised first, or cleared, as today for other buildings.
- **A lower or the same step** drawn over a better wall does nothing for that tile and the stroke goes on. No message for each tile.
- **Doors in the stroke.** Drawing the wall of step 3 along a side raises its doors to the door of step 3 (add. 29: "a whole side"). They stay doors, with lock and open state. Drawing the *door* of a step on a standing wall makes a door, as today, if the wall is not better than the door; the price is what the step adds, plus the door's own 5 steel.
- **A granite door drawn on a better wall** becomes a door of the wall's step, for 5 steel. Otherwise cutting a door into a concrete wall would mean tearing it down.
- **Turrets** stay and go on firing while the work goes on. Orders for the turret and for the wall under it may exist side by side; the wall's work waits only while somebody is mounting or taking off that turret.
- **Dents and a waiting raise.** The repair goes on as before. When the raise is done the damage is gone, whatever it was; a repair order on that tile ends without cost.
- **Raid.** The job keeps `done` and its goods. If the wall falls in the raid, the raise is off, its goods lie on the ground, and the wreck is that of the *old* step.
- **Undo and calling off** work as for every plan.
- **The build menu** has one card for each step of wall and of door. The card of a step without its research is visible and shut, as others are.

### 2.3 Launcher

| Place | Today | To do |
|---|---|---|
| `src/ui/look` (`models/kit/gear.js`, `otter.js`, `fx.ts`, `gl/bend.ts`) | launcher on the otter, wave, bent air, stunned monster | nothing new |
| `src/ui/show.ts` 164, 532, 535, 749 | `wave(...)` and `launchers`, fed by nobody | feed them from an event of the rules |
| `tools/range/arena.ts` | makes a push of its own | a model for how it looks, not for the rules |
| `src/sim/battle/otters.ts` 48–58 | changing gear at the rack | take a charge with the gear, put it back with it |
| `src/sim/battle/goods.ts` 261 `room` | the rack takes no goods | takes charges, up to the cap |
| `src/sim/battle/work.ts` 184, 248 | hauling to shelves | haul charges to the rack while the lever is up |
| `src/config/battle.ts` 758 and `recipes` | bench makes turret, mortar, flame, component | `charge`; needs its own `needs: 'shockwave'`, because `isOpen` (`research.ts` 24) knows only structures and objects |
| `src/config/day.ts` `targets` | targets of all products | `charge`, start 0 |
| `src/sim/battle/commands.ts` 320, `src/sim/types.ts` | – | command `otter.shock { otter, wall }` |

New files: `src/sim/battle/shock.ts` (which tiles, who is pushed where, the two end times), its test, `src/config/shock.ts`.

State, as small as possible: on an otter `charge: boolean`; on a monster `stunnedUntil` and `slowUntil` (ticks); charges in the rack as ordinary goods of that object.

Order of a shock: check (3.4.4) → take the charge → list monsters on the tiles, farthest out first → move each up to two tiles straight out, stopping before rock, a standing monster or the edge → 1 damage → those that moved lose strike place, crowd place, path and half step → set both times to the later end → event with the otter, the angle and who moved how far.

### 2.4 Raids

`src/sim/battle/raid.ts`: `signalGain` 76, `runSignal` 82, `raidSize` 87, `nextAlarm` 94, `whoComes` 118. Config `battle.raids.signal`. Walls are already not counted: keep it so with a test. Add one number `pace` that scales the whole gain, then tune `pace`, `fades` and the starting signal only. Leave `perMonster`, the interval, chance and adjustment alone, so that one thing changes at a time.

---

## 3. Files and collisions

**Your own files (no collision):** `src/config/walls.ts`, `src/config/shock.ts`, `src/sim/battle/raise.ts` (which step, price, refund, problem), `src/sim/battle/shock.ts`, `raise.test.ts`, `shock.test.ts`, `growth.test.ts`, `src/ui/aim.ts`, `tools/bots/defence.ts`.

| Shared file | Who else | How to keep it small |
|---|---|---|
| `src/config/research.ts` + its test | 2 (`generator2`), 4 (`growLights`, `hospitalBed`) | each changes only its own line |
| `src/config/battle.ts` | both | records of yours come from `walls.ts` and `shock.ts`, spread in with one line each |
| `src/config/index.ts` `version` | both | see below |
| `src/config/day.ts` targets | 4 (meals), add. 34 (starts at 0) | one line |
| `raid.ts` `signalGain` | **2**: with tier 2 the output is state, not a constant; more modules | stage 2 owns the line for output and modules; you only multiply the sum by `pace`. Final tuning after stage 2 is merged |
| `modules.ts` | 2 | do not touch |
| `otters.ts`, `guns.ts` | **4**: shooting skill, sickness | one call from `otters.ts` into `shock.ts`; skill changes nothing in the push |
| `jobs.ts`, `placement.ts` | 2 (generator tier 2 is probably built in place too), 4 (hospital bed) | your logic in `raise.ts`; short branches in the shared functions. Tell the stage 2 session about the "swap in place" so that it is not made twice |
| `invariants.ts`, `commands.ts`, `types.ts`, `tools/determinism.ts`, `monkey.ts` | both | own functions in own files, one line each at the end of the list |
| `looks.ts`, `i18n.ts` | both | one block for each stage with a comment line above it; never sort or reformat |
| `tools/bots/battlebots.ts` | both | new bots in `tools/bots/defence.ts`, added to the list with one line |
| `docs/OPEN_QUESTIONS.md` | both | own section "Build 3, stage 3", readings numbered `B3-D1` and on (stage 2: `B3-G…`, stage 4: `B3-F…`) |

**Save version.** It is 17. Three branches that all write 18 would accept each other's saves. Proposal: stage 2 writes 18, stage 3 writes 19, stage 4 writes 20; whoever merges sets the highest plus one. Old saves are refused as before.

**Merging.** Order: stage 2, stage 3, stage 4; the light version of the look and the fixes of add. 34 first of all. Merge `claude/build-3` into your branch every day and at every finished part. Never rebase a pushed branch. After stage 2 is in: run the raid tables again (5.3) and only then fix the curve.

---

## 4. The look

### 4.1 What there is

The branch `claude/wall-ladder` has steps 1 to 3 finished as drawings and steps 4 to 6 as drafts:
- `src/ui/look/concrete.ts`: `stepAt(x, y)` gives 0 granite, 1 bound stone, 2 concrete, 3 to 5 later. It is a stand-in; tiles are set by a developer call in `src/ui/main.ts`.
- `models/kit/ladder.js`, `body.js`, `concrete.js`, `wall.js`, `door.js`: bodies, damage, wrecks and doors for each step.
- `src/ui/look/pour.ts`: the moment of 1.9 s (bars, wet, set), four at once at most; `walls.ts` gives the thud.

### 4.2 How to bring it in

1. Merge `claude/wall-ladder`. A trial merge onto `af3bde8` conflicts only in the import lists of `kit/index.ts` and `kit/things.ts`: keep both sides.
2. Replace `stepAt` by the place of the standing building in the config's ladder. Delete the developer call and the rest of `concrete.ts`.
3. Feed `Pour` from the event "wall raised" of the rules, not from a change of the drawing, so that loading a save does not pour every wall again.
4. Steps 4 to 6 stay on their branch: take them out of `ladder.js` and the skins of `door.js`, or check that they do not reach the game file.
5. The light version of the look must show the steps too (surface and colour are enough; the pour may be shorter there).
6. The plain painter and the portraits in the build menu need steps: `src/ui/art.ts` 357, 365, 1251; `src/ui/looks.ts` 199; `overlay.ts` 229; `stage.ts` 225.

### 4.3 What is missing

| Piece | How to get it |
|---|---|
| Check of add. 28 on the latest drawings: side, squarer step 2, concrete not dead matt, doors | one picture of steps 1, 2, 3 side by side with doors, day and night, whole, cracked and breached; the director judges it. A correction is one new version, not four (add. 15) |
| Raising step 2 | no drawing exists. *[Claude, for testing]*: the bands slide on from both ends of the tile and close with one short clang, 0.6 s. Shown in the same picture round |
| Sign for a charge, and charges in the open rack | the launcher's short canister from `gear.js`, small. Same manner as the other signs; one version |
| Aiming | lit tiles and lit monsters on them (3.4.3), with the sign style that exists. No words, no numbers |

Nothing here needs four designs to choose from. The forms are chosen; only the latest state has to be seen and approved.

---

## 5. Tests, invariants, measurements

### 5.1 Tests (values derived from the config; decided values pinned once, in `walls.test.ts`)

- Price of every jump; whole price = sum of steps; refund; clearing a wreck (concrete: 10 steel, 8 stone); raising a concrete wreck: 8 steel, 20 stone.
- Raising keeps the turret, its aim, the door's lock; rooms and paths stay the same; damage is 0 afterwards.
- A raid in the middle: progress and goods kept; the wall still falls at its old health; wall lost in between: goods on the ground, no job left, wreck of the old step.
- Save and load in the middle of a raise and while monsters are stunned.
- A stroke over a side with doors, a turret, a dented wall, a wreck and a better wall.
- Step 3 without research refused, but a concrete wreck may be raised without it (as other wrecks).
- New modules have step 1.
- Shock: each check in its order and without cost; the crowd moves as one; blocked by rock, a monster, the edge; two shocks do not add up; one that could not move keeps its place; monsters inside untouched; from a corner step both walls; while the machine runs.
- Charge: with the gear, back with the gear, lost when used, rack cap, target 0 makes none, research needed.
- Raids: two bases that differ only in walls get the same raid.

### 5.2 Invariants (checked every step)

- Damage of a wall is below the health of its present step.
- A raise job always has a standing lower step under it.
- The step of a tile rises only through a finished job, and never falls except to a wreck.
- Charges made = used + aboard + on otters + destroyed; a rack holds no more than its cap; no otter in work clothes has one.
- No monster stands on a blocked tile or outside the map after a push, and no push moves one inside.
- A stunned monster neither walks nor strikes.
- Goods balance with raising, calling off and demolishing.

New commands go into `tools/determinism.ts` and the monkey bot. `npm run check` before every push.

### 5.3 Bots and measurements

Known (from `docs/OPEN_QUESTIONS.md` and the last runs): the first raid has 14 monsters. The second has 24 (3 shelled) at a four-day interval. A bot that adds no turret holds the first in 60 of 60 games and the second in 0 of 60. Bots that add turrets as fast as the bench allows hold it in 58 to 60 of 60. The director lost twice at the second raid (21 monsters, 14 of them killed), with turrets on corners that could not yet shoot inside.

New bots in `tools/bots/defence.ts`:
- `banded`: ring of step 2 first, then turrets.
- `concrete`: turrets, research, then concrete on the sides, corners first.
- `wallsOnly`: better walls, no turret.
- `shocks`: like the sensible one, with charges, one shock for each otter when a crowd of six or more stands at a wall it can reach.

Tables, 60 seeds each, raids 1 to 6 (`days=26`; ordinary raids go on, the dark era as it is now): raid held; walls and turrets lost; otters down; steel spent on walls; tiles in each step at each raid; share of games in which concrete was built at all.

Questions the tables must answer:
1. Does `banded` hold the second raid more often than the bot without turrets?
2. Is concrete built at 40 steel? Two modules have about 50 outer tiles: a full ring is about 2,000 steel, and the bots earn about four tiles between two raids (add. 32). Run 30 as well. If concrete does not pay at 40, say so and propose the decided next try.
3. Does one launcher turn a lost raid into a held one by itself? It must not. A side that is never struck again is a fault (3.4.10).
4. Do raids 4 to 6 still endanger a base whose walls are all step 1? They should.
5. Repeat after stage 2 is merged (output 900, more modules).

Also: 200 monsters with a shock each second for the frame time; three pours at once in the light version.

---

## 6. Order of work and what can run at the same time

The main session writes types, config and failing tests first and commits them. Only then implementers start, each with its own files. They change no docs, config, tests or tooling and no git state.

| Part | Who | After |
|---|---|---|
| A. Contracts: `walls.ts`, `shock.ts`, types, commands, failing tests | main | – |
| B. Raising in `jobs.ts`, `placement.ts`, `commands.ts`; repairs beside a raise | `implementer-core` | A |
| C. Launcher: orders, gear, rack, monster state | `implementer-core` | A; at the same time as B |
| D1. `raise.ts`: prices, refund, which step (pure functions) | `implementer` (Sonnet) | A |
| D2. `edit.ts`: swap in place | `implementer` (Sonnet) | A |
| D3. `shock.ts`: tiles and push as a pure function | `implementer` (Sonnet) | A |
| D4. Bots, monkey, columns of the tables | `implementer` (Sonnet) | A; useful after B and C |
| D5. Texts in both languages, cards, plain drawing of the steps | `implementer` (Sonnet) | A |
| E. Merge the wall drawings, pour, light version, aiming | main | B for the event; the merge at once |
| F. Raid curve: `pace`, tables | main | B, D4; last run after stage 2 |
| G. Independent review (effort high), then the file for the director | main | all |

D1, D2, D3 and D5 can start together. B needs D1 and D2, C needs D3; both can begin on the job logic meanwhile. Balance runs load the machine: run them alone, not beside a browser check.

Good moments for a file to play: after B and E (walls), after C (launcher), after F (raids).

---

## 7. Numbers and small rules nobody decided

All *[Claude, for testing]* unless a source is named.

| What | Start with | Why |
|---|---|---|
| Seconds to raise to step 2 / 3 | 5 / 20 | a ring of step 2 in about four minutes for one otter; concrete feels heavy |
| Whole price paid at once: build seconds | 15 / 30 | the wall's 10 plus the step |
| Raising a wreck of step 2 | 4 stone, 2 steel | a quarter, rounded up (decided rule) |
| Raising a concrete wreck: work | 30 s between raids, 150 s in a raid | by health it would be 59 s and 296 s, so nobody would do it in a raid |
| Clearing a wreck of step 2 / 3 | 1 steel, 3 stone / 10 steel, 8 stone | a quarter, rounded down (decided rule) |
| Demolishing a granite door | 5 steel | all its steel (decided rule) |
| Repair of dents in concrete | same speed in health per second | decided: speed depends on the monster's strikes, not on the wall |
| Order in which otters raise tiles | nearest first, as other building | no new rule |
| Priority of a raise | after repairs and wrecks, as other building | walls that leak come first |
| Launcher values | as in 1.4 | from the design |
| Delay from the order to the shock | none if the otter stands on its step; its rifle reloads anew | the player aims exactly |
| Order for another charge in a fight | right click on the rack with the otter selected; it goes back to its step afterwards | the way orders by hand work |
| Otter goes down with a charge | the charge stays with the gear | no loss without a shot |
| Starting target of charges | 0 (add. 34); steps 1 and 5 | |
| Wreck of a rack | charges lie on the ground as other goods do | |
| Raid growth until the director answers | `pace` 0.55, `fades` 0.04, starting signal 48 | keeps the first raid at 14; second about 21 instead of 24; later raids grow on nearly in a straight line |
| Shelled monsters | as now | one change at a time |
| Side of a raid until the director answers | drawn as now: any angle, by chance (`drawDirection`, `raid.ts` 36) | if the answer is "every side once": the four quarters around the base go into a bag kept in the state, one is drawn for each raid, the angle inside the quarter stays by chance; the bag is filled again when empty. A quarter with no ground for monsters is replaced as now, and stays in the bag |

**Expected raid sizes with these numbers** (calculated, not played: middle value without chance and hidden adjustment; shelled ones in brackets; "growing" = tier 2 on day 12, third module on day 14, fourth on day 19, three otters):

| Day of the raid | 2 | 6 | 11 | 15 | 19 | 24 | 28 |
|---|---|---|---|---|---|---|---|
| base stays as it is | 14 | 21 (2) | 27 (3) | 33 (4) | 37 (5) | 42 (5) | 45 (6) |
| growing base | 14 | 21 (2) | 27 (3) | 36 (5) | 48 (6) | 59 (7) | 68 (8) |

**Report to the director at the end** in plain words: what a wall of each step withstood, how often raids 2 to 6 were held and by whom, whether concrete is worth its steel, and what is on trial.
