# The first playable: a section that is not in the decision log of `main`

`docs/DECISIONS.md` on `main` does not have this section; it stood in the copies on the trunk and on `claude/docs-tidy`. It is
kept here word for word, so that the log can be the same everywhere. Where a later entry of the log differs, the later one holds.

## 2026-12-22 — the first playable: one battle of five raids

*(History: this section describes a build that is long gone. Where a later entry differs, the later one holds. It stood only on the trunk until 2026-12-26.)*

- **Decided — the first playable starts with a finished base (director).** This build is for judging how combat feels. Starting from an empty deck comes with the domestic test and the commercial version.
  - One 9 × 9 module with walls on its outer ring and the generator, 3 × 3, at its centre. The generator cannot be moved and monsters do not go for it.
- **Decided — a battle is five raids, each larger than the last (director).** Beating the fifth wins. The player calls each raid with a button.
- **Decided — when every otter is incapacitated, the battle is lost; otters never die (director).** An incapacitated otter stays down until that raid ends.
- **Decided — a beaten raid pays materials, of one kind (director).** Between raids the player repairs and rearranges, and chooses between repairs, new turrets and generator upgrades. In this first build the generator is upgraded directly with materials.
- **Decided — left out of the first build (director):** running, the dark era, new modules, farming, cooking, sleep, research, morale, spells, the battery and fuel. First aid is left out too.
- **Decided — first-build limits (director):** turrets move only between raids; the alarm shows only an arrow toward the raid's side; one button calls everyone back inside; screen effects never flash big more than three times a second, and flashing and screen shake can be reduced.
- *[Claude, for testing]* Numbers tuned with the bots of `tools/selfplay.ts` (rules unchanged). The full list is in `src/config/battle.ts`.
  - Raid sizes 8 · 14 · 22 · 34 · 48 (ops' starting values were 6 · 10 · 16 · 26 · 40). Rewards 60 · 80 · 100 · 120; the start gives 60.
  - Walls and doors have 500 health (lab: 300), monsters 50 (lab: 40). Monsters set off up to 8 s apart.
  - Prices: wall 10, door 15, firing step 10, basic turret 60, mortar 200; generator levels 60 · 80 · 100 · 120. The generator feeds 5 basic turrets and 2 more per level.
  - Result over 200 games each: the bot that repairs and adds turrets and generator levels in turn beats all five raids in 57.5%, the bot that only repairs in none; both beat the first raid every time. A game takes about 10 minutes at normal speed.
- What Claude had to choose to build it is listed in `docs/OPEN_QUESTIONS.md`, "First playable".
- **Second pass, after the director played it (2026-12-22).**
  - **Decided (director):** repairs of wrecks and dents go faster while no raid is on; during a raid the repair rules and speed stay as they were. Raids 4 and 5 grow. The base starts with 3 material racks and 1 freezer rack along the inside of the outer walls.
  - *[Claude, for testing]* The racks are scenery for now, with no storage rule and no power draw; otters walk over them; they move between raids like other furniture.
  - *[Claude, for testing]* Repairs between raids are 4 times as fast. Raid sizes 8 · 14 · 22 · 40 · 62 (were 34 and 48 for the last two). Raid 4 pays 150 (was 120). Generator levels cost 40 · 50 · 60 · 70 (were 60 · 80 · 100 · 120). All other numbers above stand; these replace the ones listed there.
  - Result over 200 games each: the bot that saves for one mortar beats all five raids in 61%, the one that adds turrets and generator levels in turn in 18.5%, the one that only repairs in none. A won game takes about 7.5 minutes at normal speed, short of the 10 to 15 aimed for (`docs/OPEN_QUESTIONS.md`).
- **Third pass, after the second playtest (2026-12-22).** The rule for turret power and what the screen shows are decided in "2026-12-22 (after the second playtest) — turret power by switching on and off; brown waste, smoke stops at the base; look-dev round 7 result".
  - Changed: turrets draw standby power and switch on and off instead of slowing down; they aim for a full reload before the first shot; the bar, the map and the placing preview show it. The alarm's arrow no longer covers the messages, and "Repair all" says when nothing needs repair.
  - *[Claude, for testing]* Raid 5 has 60 monsters (was 62). Raids 1 to 4 (8 · 14 · 22 · 40), all rewards and all prices stay. A turret that is switched on holds its power for 1.5 s.
  - Result over 400 games each: the bot that saves for one mortar beats all five raids in 64%, the one that adds turrets and generator levels in turn in 17%, the one that only repairs in none. Over 200 games, putting everything into basic turrets wins 1%, into mortars 1.5%, into the generator none. A won bot game still takes about 7.5 minutes.
  - *[approved by the director]* Power is counted in large whole numbers, with a basic turret at 100. Approved as test values: the generator gives 500 at its first level, a mortar draws 200.
  - *[Claude, for testing; not part of that approval]* Each generator level gave 200 more. The change of scale left the balance as it was: 180 bot games end exactly as before. See "2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster".
  - At the old sizes the new rule made the game a little harder for the bots, not easier (52.5% and 11%).
