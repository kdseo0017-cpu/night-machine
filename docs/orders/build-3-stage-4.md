# Work order — build 3, stage 4: skills and food

**Base and branches (this paragraph overrides anything below that says otherwise).** Start from `claude/build-3-light` (rules of build 3 plus the look and its light quality) and work on `claude/build-3-skills`. Never push to `main`, `claude/build-3` or `claude/build-3-light`. The stage 2 session makes a small shared preparation commit first (`offered` worked out from the content, `outputOf(g)` and `moduleCap(g)` in `src/sim/battle/tier.ts`, `StructureDef.back` for refunds) and pushes it as `claude/build-3-prep`: merge it as soon as it is there, and begin with what does not touch those places. `claude/build-3` will receive addendum 34 (corner turrets, stock targets, mushroom rack; later the fronts of machines): merge it when ops says so, do not build it yourself. The orders of the other two stages are beside this one in `docs/orders/` on `claude/build-3-orders`.

**Pace.** Usage is not a concern now; waiting is. Run independent parts at the same time, the tests of the touched parts while working, and the full check, the browser walk and the long bot runs once for each part, in the background. Push after every finished part and report it in a few lines.

For a fresh session that sees only this repository. Base: `claude/build-3`. Your branch: `claude/build-3-skills`.
Two other sessions work at the same time from the same base: **stage 2** (generator tier 2, up to four modules, more rigs, fields that run dry, research room) and **stage 3** (wall steps 2 and 3, shockwave launcher, growth of raids).

Read first: `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` (on `main`; newest last, later entries override, follow the italic notes), `docs/design/power-research-craft-skills.md` sections 1–3, 10 and 11.13, `docs/design/otters-day.md` sections 12, 17–19, `docs/design/body-rooms-care.md` sections 2–9, `docs/design/raids-screen.md` 3.1–3.3, and the B3 readings in `docs/OPEN_QUESTIONS.md`.

Line numbers below are those of commit `af3bde8`. **Addendum 34 is not in that commit**: no starting stock targets, a front tile for machines, the mushroom rack that costs stone, corner turrets that see inside. Check that these are on `claude/build-3` before you branch. If the mushroom rack is not there yet, do parts A, C and E first and part B after merging it in.

How to read the marks: **[decided]** = in the decision log. **[design]** = in `docs/design/`, whose own tags say old, tuned or gap. **[Claude, for testing]** = nobody has decided it; build it, list it in `docs/OPEN_QUESTIONS.md`, turn it when play or bots say so.

## 0. The stage in one page

| Part | What | Waits for |
|---|---|---|
| A | Skills: levels, speed, experience, shooting, marks at the start | – |
| B | Potatoes: research, rack, power, withering, switch, limit | mushroom rack of addendum 34 |
| C | Luxury meals and the third value of the food switch | B's records in the config |
| D | Hospital bed and sick room | the director's answer (question 1) |
| E | How skills are shown | the director's choice among drawings (question 2) |

**Not in this stage:**
- Build 4: talents, passions and geniuses, jobs drawn at random, the start screen, ages, names, distress signals, wounds, bleeding, treatment, slow healing of health, fiberwood. (Addendum 7: build 4 is "the start screen, talents, wounds and care, distress signals". Addendum 8: "fiberwood to build 4, when new otters need beds".)
- Stage 2: the research room and generator tier 2. Stage 3: the launcher.
- Polymer (addendum 28).

## 1. The rules

### 1.0 The stage itself
- Addendum 28, 2026-12-24: "4 skills and food (skills, potatoes, luxury meals, hospital bed)". *Claude's choice there:* "a research project appears in the list only when its result is in the game."
- Addendum 9: the rules of the old game stand where the log is silent; medium and weak trouble is tuned without asking, only what is fatal goes to the director. Where the log and a design document differ, the log stands.
- Addendum 12: "no text or figures are added to the screen to explain a rule (director)"; "A thing is shown where and when the player deals with it, and rather as a shape than as a sentence."

### 1.1 Skills
**What there is [decided]**
- Eight skills, levels 0 to 12, in this order: shooting, construction, crafting, farming, cooking, medicine, research, mining [design 10.1]. "mining is a skill of its own (director)" (2026-12-22, final entry).
- Speed: "0.5 at level 0 instead of 0.2, 1.0 at level 5, 1.64 at level 9, 2.12 at level 12 [for testing]. This holds for all work." By level 0–12: 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.16, 1.32, 1.48, 1.64, 1.80, 1.96, 2.12.
- "skill makes refining faster but never changes how much comes out (director)". This holds for every product.
- Addendum 4: "Experience per level follows the old game's last version, with no loss of unused skills." **Skills never fade.**
- Addendum 19: no otter's skill makes the rig faster. The rig has no worker.

**Which work uses which skill** (addendum 4; design 10.3; addendum 15 for digging outside)

| Skill | Work |
|---|---|
| Mining | digging stone and ore outside |
| Crafting | workbench, smelter, refinery |
| Construction | building, repair, tearing down, clearing wrecks, mounting, taking off and moving, the generator's upgrade |
| Farming | sowing and harvesting |
| Cooking | stove |
| Research | research bench |
| Shooting | personal guns: hit chance only |
| Medicine | hospital bed (part D); stopping bleeding in build 4 |
| none | hauling, refuelling, walking, changing gear, fetching, carrying material to a plan |

**Speed of work [design 10.2, otters-day 19.1]**
`speed = max(0.1, table[level] × malnutrition × (1 − injury)) × mood`, then × power share at a device, then × the kitchen's 1.3. Injury is 0 until build 4. The floor of 0.1 stands before mood and share.
- In a raid nobody repairs faster than 0.75 × one monster, whatever the skill or mood (work document 7.5, director 2026-12-20). `workOn` cuts the pace to 1 there already; keep it and test it with level 6 and a high mood.

**Shooting [design, raids-screen 3.1]**
- Level 5 is the zero line, 2 percentage points a level. `hit = (gun + skill + mood) × 0.5 if the target slips past`, cut to 0–1 at the end. With 0.8: 0.70 at level 0, 0.80 at 5, 0.94 at 12.
- The rate of fire never depends on it. Turrets have no skill.
- Launcher: it "always fires exactly where the player aims"; how much the skill changes the push is open. Until that is decided the skill changes nothing there.
- **No long run of misses** [design 3.3], otters' guns only: `chance = min(1, C × (misses in a row + 1))`, with C found by 64 halvings so that the long-run rate is exactly `hit`. A hit sets the count to 0, nothing else does. The count is saved. Chance 0 always misses, 1 always hits.

**Experience [design 10.5–10.10]**
- 100 per game hour of actual work, whatever the speed. Only ticks in which the work moves on count: none without power, material or room.
- Next level 0→1 … 11→12: 680, 1768, 3536, 5984, 8840, 10880, 12920, 14960, 18360, 22440, 31280, 46240. Surplus carries over; one gain may bring several levels.
- Highest level without a talent: 6. There, experience is kept only up to what the last step had cost (10,880). Passion (×2, up to 9) and genius (×4, up to 12) come in build 4: put the table for all three in the config now, and use only "none".
- Shooting: 16 × the gun's normal seconds between shots, for each shot fired, hit or miss; 16 for the otter gun. The launcher gives nothing.
- Medicine, in one sum when done: carrying somebody to a bed 150, feeding 100. Nothing if it is broken off. (Bleeding: build 4.)
- Pace without talent at 11 hours a day: 0→5 in 19 days.

**The three otters until the start screen exists [design 10.11, for testing]**
- Miner: mining 5, construction 3. Technician: crafting 5, research 3. Cook: cooking 5, farming 3. All other skills 1. Nobody has a talent.
- Marks at the start follow the skills [design 11.13]: main skill ★, second skill ○, hauling ○, every other column ▽, nothing ✕. Medicine is the column care. Shooting has no column: as main or second skill it sets construction to ○. This replaces the hand-made marks. The one visible change: the technician loses ○ in construction (B3-R11 falls).
- Skills set the marks **only at the start**. A level gained later never changes a mark of the player's.
- Design's own warning: "From build 3 an otter outside its own trade works at 0.5 to 0.8 … If the first dark era becomes too hard, the levels in rule 11 are the first thing to turn."

**Who helps a patient [design, body 4.4]:** within a group ★ before ○, then the higher Medicine, then the shorter way, then crew order. The groups are in the code; Medicine is new.

### 1.2 Potatoes
- "the potato the better crop, which needs power for its grow lights" (2026-12-22, last). Research "Grow lights, 16 hours: potatoes, and with them luxury meals" (addendum 3).
- "The better crop yields 5 in 4 days and withers backwards during a power cut [for testing]"; "a power cut costs the good meals, not the ordinary ones".
- Power: "one tile of potato 10 … all the time". "freezer racks and potatoes get their power first, and only … the working devices slow down". Running: the engine first.
- Order of power [design, power 2.2, 2.7]: engine → freezer racks → potato tiles that are switched on → devices share the rest. If racks and potatoes together exceed what is left, potato tiles go without first, then freezer racks; within a kind the tile farthest from the generator first (columns plus rows from its middle), on a tie the higher tile number. Exactly equal: nobody goes without. With the lever down home gets nothing, so potatoes neither draw nor grow; the colony clock stands still in a raid, so nothing withers in it.
- Withering [otters-day 17.2, 17.3]: without power at half the speed it grows, ripe ones too, down to 0 (8 days from ripe). It does not die and grows on from there. It is sown without power as well. A ripe crop that falls below 100 % while it is harvested stops the harvest.
- Changing what a tile grows wipes out its growth; choosing the same crop again does nothing (17.5).
- Raw potato: nutrition 30, mood −4, keeps 480 h, volume 4, eaten only as a fallback like a raw mushroom. In the fallback raw food at 20 % freshness or less comes before fresher raw food (17.6).
- Own stock limit, 4 per otter by default, separate from the mushrooms' 8 (17.7).
- Switch per tile, several at once; if one tile of the selection cannot be switched, the whole order is refused. Switched off it withers like one without power. Torn down, its setting is forgotten (power 3.5). Setting the state it already has does nothing.
- A potato tile without power shows it on the tile only, no alarm (power 2.13). The list behind "home power" names potatoes as a line of its own (2.12), as it does freezer racks.
- Addendum 34: "a mushroom rack costs a little stone and takes a moment to build (approved)"; taking it down gives half back. The potato rack is built the same way.

### 1.3 Luxury meals
- "only luxury meals need the better crop … Luxury meal: 2 basic and 1 better crop" (2026-12-22, night); repeated in addendum 19.
- 24 s, nutrition 80, volume 10, keeps 72 h. **Only a stove in a kitchen makes it.** Order luxury → fine → simple. While food is short only simple meals are made, as for fine meals (18.1, 12.12).
- A luxury meal begun in a kitchen is finished if the room loses its use (body 9.13).
- Target 0 at the start. **Contradiction, resolved by the newest:** design and addendum 19 give simple meals a starting target of 6; addendum 34 starts the stove with none at all. So all three dishes start at 0, and "What a placed plan needs is still made".
- Mood +20 for 24 h. It wipes out the memory of a fine meal, and a fine meal eaten while it lasts leaves none (18.2).
- Food switch, third value **luxury** ("luxury joins in build 3", addendum 9): luxury → fine → simple → fallback. A meal starts at hunger 25 or below, and already at 65 or below when a luxury meal can be reached and no luxury memory runs (18.3).
- Normal and sparing otters never eat a luxury meal, even if nothing else is left (18.4). A downed one is fed by its own switch, like today.
- The value "luxury" and the dish appear only once grow lights are researched (the rule of addendum 28 applied to a switch) **[Claude, for testing]**.

### 1.4 Hospital bed
What is decided:
- Research "Medical bed, 12 hours: hurt otters heal faster, and the sick room bonus becomes possible" (addendum 3). "Medicine: how fast an otter heals in a medical bed" (addendum 4). "A sick room is recognised by medical beds, not ordinary beds."
- **Contradiction:** the design documents offer this project from build 4 on; addendum 28 is newer and puts the bed into this stage. But wounds and the slow healing it speeds up are build 4.
- 1 × 2, can be turned, walked over, needs no power. **A healthy otter never sleeps in one**, it rather takes the floor. A patient (down, or on rest cure) takes: hospital bed in a sick room → other hospital bed → ordinary bed outside a bedroom → bedroom's bed (body 8).
- Sick room: closed, at least one hospital bed and nothing but hospital beds. Healing an hour: ordinary bed 8, hospital bed 10, in a sick room 16, × (1 + 0.03 × Medicine). Patients there: mood +6, and mood rises at 20 an hour instead of 12 (otters-day 20.2, body 9).

**What it does without wounds.** Three things already send an otter to bed as a patient: beaten down in a raid (up after 8 s in a bed, 32 s on the floor), collapsed from tiredness, and rest cure (exhaustion from 100 % to 0 in 12 hours). This is question 1. Build D only after the answer:
- *Answer (a), recommended:* the same proportions speed up these three: hospital bed ×1.25, in a sick room ×2, × (1 + 0.03 × Medicine). Rest cure of 12 hours becomes 9.6, or 6 in a sick room. Sick room mood as above. Hunger and malnutrition are not touched. In build 4 the bed heals health by the numbers of the design document, and nothing has to be taken back.
- *Answer (b):* the bed and its project move to build 4. `hospitalBed` stays `offered: false`; only the choice of beds in `findBed` is left for later. Part D falls away.
- *Answer (c):* slow healing comes forward. Stop and ask for a separate order; it changes raids and does not fit this stage.
- *No answer yet:* do everything else and leave `offered: false`.

## 2. What exists and what is missing

| Rule | In the code | Missing |
|---|---|---|
| Projects | `src/config/research.ts:20-21` grow lights 16 h, hospital bed 12 h, both `offered: false`; names in `src/ui/i18n.ts:78-79, 810-811`; hours pinned in `src/sim/battle/research.test.ts:35-36` | `needOf`, `isOpen`, `opens` (`src/sim/battle/research.ts:23-37`) look only at structures and objects: extend to crops and items |
| Speed | `workSpeed(g, o)` in `src/sim/battle/needs.ts:50` = mood × malnutrition. Called at `devices.ts:328`, `otters.ts:250` (jobs), `otters.ts:259` (crops), `outside.ts:220` (digging). Pinned in `day.test.ts:81` | the skill, the floor of 0.1 |
| Repair limit | `jobs.ts:477` | a test with high skill |
| Shooting | `guns.ts:241-250` `fireOtterGun`, `guns.ts:83` `fireLine` (adds the mood's points) | skill, run of misses, experience |
| Levels, experience | nothing | fields of `Otter` (`types.ts:212`) |
| Marks at the start | hand-made, `src/config/day.ts:359-367`; `startMarks` in `setup.ts:21` | derive from skills |
| Helper | `pickHelper`, `care.ts:94-122`: groups, then nearest | Medicine before the way |
| Crops | `CropDef` and `crops` `day.ts:315`; `Crop` `types.ts:70`; `cropGoal`, `cropCalls`, `tendCrop`, growth in `runFood` (`food.ts:108-190`); `markCrops`, `clearCrops`, `setCropLimit` in `commands.ts:276-310` | draw, project, own limit, switch, withering, change of crop that keeps the same one (`markCrops` resets growth whenever `cropProblem` allows it: check) |
| Limit | one number, `BattleState.cropLimit` (`types.ts:400`), command `crop.limit {amount}` (`src/sim/types.ts:147`) | one per crop |
| Power | `homePower` `devices.ts:200-250`, `homeLine` below it | potato tiles between racks and devices, in both; `driving` too |
| Dishes | `food.ts:251-285` works for any number of dishes; stove `battle.ts:688-716` | recipe with a potato: the stove's tray `takes` only mushrooms; use `parts`, as the workbench does for its further ingredients |
| Kitchen only | `nextPiece` `devices.ts:86-100`; a begun piece is finished already | a record field such as `needsRoom: 'kitchen'` on the recipe; one more filter in `open` |
| Meals | `mealDue` `food.ts:21`, `chooseFood` `food.ts:42`, diets in `day.ts` | the early start at 65; raw food at 20 % first |
| Memories | `remember` `needs.ts:74` with `replaces` | "leaves none while another one runs" |
| Beds | `findBed` `care.ts:31` (two ranks), `mendTicks` `care.ts:64`, rate of rest cure `needs.ts:245-246` | four ranks, no healthy otter in a hospital bed, the rates |
| Rooms | `rooms` `day.ts:317`, worked out in `derive.ts:295-325` from tags | record `sickRoom {tag: 'hospital', least: 1, most: 0}`; a hospital bed's tag spoils a bedroom by itself |
| Switches | device switches and their command | potato tiles |
| Work table | `tableHtml` `src/ui/panels.ts:178`; `needsHtml` `panels.ts:141`; `DIETS` `panels.ts:18` | skills (part E), the third diet |
| Crop panel | `cropHtml`, `cropLimitHtml` `panels.ts:240-262`; crop name fixed to "Mushroom tile" through `thing.crop` in `hud.ts:43` | names per crop, power state, switch |
| Bots | `tools/bots/battlebots.ts`, `monkey.ts:190-200`, `tools/determinism.ts` | see section 5 |

## 3. Files, collisions, small merges

**New files of your own** (nobody else touches them):
- `src/config/skills.ts`: the skills, speed table, steps of experience, gains, talents' table, skill of each work column, points of hit chance a level, levels of the first otters.
- `src/sim/battle/skills.ts`: `skillSpeed`, `learn`, `hitBonus`, `evenChance` (run of misses), `marksFrom`.
- `src/sim/battle/crops.ts`: crops moved out of `food.ts`, plus growing, withering, switch, `cropPower(g, left)`.
- `src/ui/skills.ts`: the drawing of skills.
- Tests: `skills.test.ts`, `potato.test.ts`, `luxury.test.ts`, `hospital.test.ts`.

**First commit: a pure move** of the crop functions from `food.ts` to `crops.ts`, no change of behaviour, same hashes. Do it after addendum 34's mushroom rack is on the base.

| File | You | Stage 2 | Stage 3 | How to keep it small |
|---|---|---|---|---|
| `devices.ts`, `homePower` and `homeLine` | potatoes | output by tier, more rigs | – | **The hottest spot.** Two lines each: after the racks `left -= cropPower(g, left).draw`. Leave `cfg.power.output` alone; stage 2 turns it into `outputOf(g)` |
| `devices.ts:328` | skill in the speed | research room factor in `roomFactor` | – | change only the inside of `workSpeed` and its arguments |
| `day.ts`, `rooms` | sick room | research room | – | one record each; stage 2 puts `research` before `kitchen`, you append `sickRoom` after it |
| `guns.ts` | `fireOtterGun` | – | launcher, perhaps new weapons | touch only `fireOtterGun`; pass the finished chance to `fireLine` |
| `jobs.ts`, `workOn` | nothing; the speed comes in from `otters.ts` | generator upgrade | raising walls | tell both: every new job kind gets construction by itself through the column |
| `config/research.ts`, `sim/battle/research.ts` | two flags, crops and items | `generator2` | `concrete`, `shockwave` | one flag a line; `needOf` is yours, the others leave it |
| `config/battle.ts` | bed, stove, items | generator, rig, modules | walls, weapons | own records at the end of their block |
| `types.ts`, `setup.ts` | fields of `Otter`, `Crop`, limits | travel, rigs, fields | walls, launcher | add at the end of an interface under a comment `// Skills and food` |
| `invariants.ts` | own checks | own | own | write yours in `src/sim/battle/invariants.skills.ts` and add one call |
| `i18n.ts` | strings | strings | strings | one block a language, headed `// Stage 4` |
| `commands.ts`, `src/sim/types.ts` | switch of tiles, limit, diet | – | launcher | own lines |
| `battlebots.ts`, `determinism.ts`, `monkey.ts` | crops, dishes, beds | modules, tier 2 | walls, launcher | new bot names instead of changes to `sensible`; see section 5 |
| `docs/OPEN_QUESTIONS.md` | readings | readings | readings | own section "Build 3, stage 4", ids `B3-F1` and up (stage 2: `B3-G…`, stage 3: `B3-D…`) |

**Save version** (`src/config/index.ts:70`, now 17): **20 is reserved for this stage** (18 for stage 2, 19 for stage 3), so that no branch accepts another's saves. Raise it in a commit of its own. Whoever merges sets the highest number plus one. Saves of another version are refused and no migration is written.

**Order of merging:** stage 2, stage 3, stage 4, as in the other two orders. But skills change how much a crew gets done and how well it shoots, so **the growth of raids must not be fixed before skills are in**: run stage 3's raid tables again after your merge, and tell the coordinating session so. Merge `claude/build-3` into your branch at every finished part and always before the final measurements.

## 4. The look

**Chosen and drawn already. Do not design again:**
- Hospital bed: "the steel sheet bed with the white medical head", final (addenda 15 and 16). Model `src/ui/look/models/kit/hospital.js`, wired in `kit/things.ts:133`, all beds of one colour (addendum 13).
- Potato rack: one of "the three grow racks", final (addendum 16). Model `kit/potato.js`: takes `grow` 0–1, `wither` 0–1, `mode: 'nopower'` for lamps out, and damage. Wired in `kit/things.ts:262`.
- Goods on the floor and in racks: `kit/goods.js:97` potato, `:119` luxury meal.
- `src/ui/look/models/README.md`, "Waiting for the rules", names what each needs: id `hospital` with `bed: true`; a record `potato` in the crops; `state.wither` and `state.off`, which `World.crops` (`src/ui/look/world.ts:486`) has to fill in.

**To wire up:**
- `World.crops`: for `wither` it has to know how far the plant had come. Keep the most a sown tile has reached in the crop (`peak`), draw `grow = peak / hours` and `wither = 1 − grown / peak` **[Claude, for testing]**.
- Lamps out = no power or switched off. That is the whole notice; no text, no alarm.
- Flat signs of potato and luxury meal are in `src/ui/laterSigns.ts`; move them to `ITEM_LOOKS` and `ITEM_SIGNS` in `src/ui/looks.ts`. Addendum 21: "the shape itself must be iconic (director)". Show both once in the same file as the drawings below.
- Build panel: the potato rack stands beside the mushroom rack, the hospital bed beside the bed. Locked things are shown as other locked things are.

**Needs designs the director chooses from (question 2): how an otter's skills are shown.** Four drawings of entirely different form in one file (addendum 15), in the real windows of the game at real size, wide and at half a desktop screen (addendum 34), in English and Korean. Rules for the drawings:
- Shapes, no added sentences and no figures. Both the level and how far the next one is must be readable.
- Eight skills; three otters now, up to eight otters later; levels up to 12, with room for a mark of talent in build 4.
- In the work table the mark ★ ○ ▽ ✕ stays the loudest thing in a cell.
- Until the choice is made, build the plainest version of the recommended form, so that the stage can be played.

A level gained is not announced: no line, no banner, no sound **[Claude, for testing]**.

## 5. Tests, bots, invariants

**Tests** take expected values from the config; what the director fixed is pinned once.
- *Skills:* speed at each level in each kind of work; the 0.1 before mood; output unchanged by skill; no experience while walking, fetching, without power, material or room; surplus and several levels in one gain; the stop at level 6; carrying and feeding pay once and only when finished; marks from skills, and a later level that changes no mark; helper with the higher Medicine; repair in a raid at level 12 stays within the limit.
- *Shooting:* points a level; the long-run rate equals `hit` within a tight bound for 0.35, 0.4, 0.72, 0.8 and 0.94; never two misses in a row at 0.8; the count survives save and load; turrets unchanged.
- *Potatoes:* order of power, farthest first, tie, exactly equal; engine start takes the power away; withering at half speed, down to 0, growing on; interrupted harvest; the same crop again keeps growth; switch refused as a whole; limit of its own; project gate.
- *Luxury:* only in a kitchen; begun piece finished; held back when food is short; start at 65 only without the memory; memory of the fine meal in both orders; normal and sparing starve beside a luxury meal; old raw food first.
- *Hospital bed:* order of beds; a healthy one takes the floor; sick room recognised and spoiled; times by the answer.

**Invariants, every step:** levels are whole numbers 0–12 and never fall; experience is 0 or more and below the next step (at the top at most the last step's cost); the count of misses is a whole number, and 0 after a hit; potato growth within 0 and its hours; power given to engine, racks, potatoes and devices never exceeds the output; no potato tile lit while a freezer rack that fits goes without; no luxury meal begun outside a kitchen; no healthy otter in a hospital bed.

**Determinism:** add the new commands (switching tiles, limit per crop, potato, luxury diet, hospital bed) to `tools/determinism.ts` and `tools/bots/monkey.ts`. The guns keep drawing once per shot from the stream `combat`.

**Bots** (`npm run selfplay -- 60 <names> 1 …`; same seeds before and after)
1. **Before any change**, record the base on 60 seeds: first and second raid held, walls lost, turrets on days 4, 8 and 12, day of refinery and mortar, first component, days of food, hours without work, 30 days survived.
2. The same with part A alone. **The gates:** the first raid is held in as many games as before (it was 60 of 60), because "The guns of the crew and that one turret have to be enough to hold the first raid" (addendum 30); at most a tenth fewer hold the second; nobody goes hungry in seven days without raids. A bot that fails is not a proof, so look at one game before turning a number.
3. If a gate fails, turn in this order: the "all other skills" level (1 → 2 → 3), then shooting alone (→ 3 → 5), then second skills. Do not touch the speed table; it is approved.
4. New bot `gourmet`: sensible, with grow lights, six potato tiles, a kitchen and all on luxury. Measure mood, what the +20 brings in work done, power left while driving, potatoes lost in a drive.
5. The bot `overwork` (it exists) with and without a sick room, for answer (a).
6. The seven days and thirty days without raids stay green.

Finish: `npm run check`, a table of the measurements in `docs/OPEN_QUESTIONS.md`, an independent review by an agent at effort `high`, then hand over the branch. No pull request to `main` and no merge without the coordinating session.

## 6. Who does what at the same time

You (main session) first commit the contracts: `types.ts`, all config records, command shapes, i18n keys, failing tests. Then, in one working tree with one owner per file:

| Packet | Agent | Owns |
|---|---|---|
| 1. Skills, speed, experience, shooting, plus every hook line in shared files | `implementer-core` | `skills.ts`, `needs.ts`, `guns.ts`, `otters.ts`, `outside.ts`, `devices.ts`, `setup.ts` |
| 2. Potato: growth, withering, switch, limit, `cropPower` | `implementer` (Sonnet) | `crops.ts`, crop commands in `commands.ts` |
| 3. Luxury meals: choice of food, start at 65, old raw food first, project gate for crops and items | `implementer` (Sonnet) | `food.ts`, `research.ts` |
| 4. Hospital bed, sick room, Medicine of the helper, experience for care | `implementer` (Sonnet), after the answer | `care.ts` |
| 5. The four drawings, then panels, signs, look | you | `src/ui/**` |
| 6. Bots, monkey, determinism, invariants | you | `tools/**`, `invariants.skills.ts` |

1, 2 and 3 run together, and 5's drawings beside them. 1 needs `cropPower` from 2 and `needsRoom` from the config: fix both signatures in the contracts. 4 starts when 1 is in. Implementers never touch docs, contracts, config, tests or tools, and never change git state. You read each diff against `HEAD` and run `npm run check` before you commit.

## 7. Numbers and readings nobody decided

All **[Claude, for testing]**; put them into `docs/OPEN_QUESTIONS.md`.

| What | Suggestion | Why |
|---|---|---|
| Shooting at the start | 1 for all, as the design has it: hit chance 0.72 instead of 0.80 | a tenth weaker guns; first number to check against the first raid |
| Highest level now | 6 | no talents yet |
| Experience in the state | whole numbers, in points × ticks of a game hour | no rounding in saves and hashes |
| Marks change with levels | never | the table is the player's |
| Run of misses | in; one count for each otter | design; makes nobody stronger |
| Potato rack | 5 stone and 5 steel, the mushroom rack's time | lamps are steel; stays cheap, power is the real price |
| Sowing, harvesting potatoes | 10 s each | as mushrooms |
| New potato tiles | switched on | as new devices |
| Potatoes the stove holds | as many as luxury meals fit its mushrooms: 9 | one trip for several dishes (addendum 19) |
| Which meal's leftovers | potatoes in the tray stay when the target falls to 0 and come out when the stove is torn down | as mushrooms today |
| Potatoes in "days of food" | counted as raw food, as mushrooms | same use in need |
| Hospital bed | 20 steel, 2 components, 20 s, no power | the design's 30 fiberwood does not exist before build 4; addendum 15: what is built first costs stone and steel, components come from the workbench |
| Medicine in a hospital bed, answer (a) | that of the otter that carried the patient; its own when it walked there | the design's "last treater" needs treatment |
| Potato limit | 4 per otter, up to 200 | design; same cap as mushrooms |
| Whose skill on a shared job | that of the otter working in that tick | progress lies in the thing, not the otter |
