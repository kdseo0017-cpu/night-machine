# The bench

*The results on this page are older than the rules of today: they were measured on 2026-12-25, before turrets fired on the road,
before fuel made the power (DECISIONS, addendum 46) and before ammunition (addenda 56 to 58).*

Tools that measure the game with the game itself. Every shot, step, wall and watt is computed by `src/sim`; the tools only
choose the start and count. They change nothing in the game, and what they find is a finding, not a rule.

## The arena: one raid, many times

```bash
npm run arena -- day10                                   # a typical base of day 10, 40 seeds
npm run arena -- day10 "turrets=turret:8|turret:6,flame:2" "monsters=shard:30|shard:24,shelled:4" seeds=100
npm run arena -- plan.json out=result.json               # the same from a file
```

The first word is a preset (`day5`, `day10`, `day15`, `day25`) or a file
`{ "base": "day10", "set": { "tier": 2 }, "axes": { "turrets": [{ "turret": 8 }, { "flame": 7 }] }, "seeds": 100 }`.
`path=value` changes the base, `path=a|b|c` makes an axis of a sweep (four at most). One core stays free unless `workers=` says
otherwise.

| Setting | Values |
|---|---|
| `modules`, `tier` | 1 to 4 closed modules; tier of the generator |
| `walls`, `doors`, `inner` | step 1 to 3 for all sides, or `walls.north=2`; doors in the hull; walls between modules |
| `turrets`, `place` | `turret:6,mortar:1,flame:2`, spread `even`ly or `corners` first; or exact tiles in a file. A gun that takes a block of walls stands right behind the hull, by its top-left tile, and its walls come with it |
| `furniture` | `typical` (what the bots have in their first two modules) or `none`; or a list in a file |
| `steps`, `otters` | firing steps; `otters.count`, `otters.arms` (`steps`, `rack`, `none`), `otters.shooting`, `otters.mood` |
| `monsters`, `side` | `shard:24,shelled:4`; `east`, `south`, `west`, `north`, or `all` = in turn |
| `lever` | seconds from the alarm to the lever |
| `rules.<path>=<number>` | another number of the battle config for this run, e.g. `rules.weapons.flame.range=7`; the output says that these are not the rules of the game |

What a raid does not need is left out through the start state, never through changed rules: goods, food, sleep, the rig.
The output says so each time. `~` marks rows that cannot be told apart from the best one with this many seeds, and a line in
capitals says when no two rows can.

### Can it be trusted?

```bash
npm run arena -- trust bank=<folder> seeds=5 days=25     # plays bot games first and keeps the worlds before each alarm
npm run arena -- trust bank=<folder> ways=plain,typical,furniture,places,ground,all sizes=1,1.5
npm run arena -- trust bases bank=<folder>               # the bases of those games: what the presets are set by
npm run arena -- trust lever=-1,60,40,20 bank=<folder>   # what a late lever is worth, in the whole game
```

Bots play the whole game; the world in the tick before each alarm is copied, and the raid is played out of the copies with the
same dice in the game and in the arena, which is given the walls, turrets, steps, otters and monsters and nothing else.

Rules bdd23606, 125 raids of 25 bot games (five bots, five seeds, days 2 to 25), four times each at their real size and at one
and a half times that:

| | Game | Arena | Apart (90% range) |
|---|---|---|---|
| Held, all | 70.1% | 70.1% | 0.0 (-2.1 to 2.1) |
| Held, real size | 91.2% | 93.8% | +2.6 (0.2 to 5.0) |
| Held, one and a half times | 49.0% | 46.4% | -2.6 (-6.1 to 0.9) |
| Seconds to clear | 82.9 | 83.1 | 0.2 |
| Walls, turrets lost, otters down | 3.64, 1.20, 1.20 | 3.73, 1.18, 1.17 | within 0.1 |

The first arena had no furniture, and was 12 points too hard (6 at the real size, 18 at one and a half times). Putting things
back one at a time found the cause: with the furniture the gap was gone, with the ground or the otters' places of the game it
stayed. Of the furniture only what blocks the way counts: a stove, a workbench, a smelter and a tank hold up the monsters
that got in, and the guns have longer. So the arena furnishes a base by itself. It also says something about the game:
machines in the way inside save bases (18 points in a raid that is held about half of the time), and
it is only their being in the way that does it.

Not covered by the test: bases the bots do not build (concrete, flames, more than two closed modules), other
furniture than the typical, a raid in which the player gives orders.

### First question: which turrets for the same steel?

All mixes of basic, mortar and flame turrets for the price of the preset's (day 10: 420 steel, day 15: 545), 40 raids each,
against half as many monsters again as come on these days (at the real size nearly every mix holds): few with a shell
(3 of 51 or 54) and many (12 of 33 or 36). Two rows need about 18 points between them. Share held, few / many shelled:

| Day 10, 420 steel | Rules of this branch | With the flame turret of light 8 |
|---|---|---|
| 10 basic | 43 / 0 | 43 / 0 |
| 8 basic, 1 mortar | 68 / 5 | 68 / 5 |
| 3 basic, 3 mortars | 68 / 23 | 68 / 23 |
| 9 basic, 1 flame | 70 / 28 | 68 / 13 |
| basic with 2 or 3 flames | 73 to 100 / 33 to 75 | 80 to 98 / 70 to 80 |
| about as many flames as basic | 100 / 88 to 90 | 100 / 100 |
| flames alone (9; light 8: 14) | 100 / 100 | 98 / 100 |

Day 15 says the same under the rules of this branch: 13 basic hold 45 / 0, 11 basic and a mortar 38 / 0, and every mix with five
flames or more 100 / 100, among them eleven flames alone, with half the power.
With the flame turret of light 8, 18 flames alone and mixes with 11 or more hold 100 / 100, four flames 83 to 88 / 78,
one or two 48 to 70 / 5 to 63.

- **Too good: the flame turret of this branch** (46 steel, burning 20 health a second). Every one put in the place of a basic
  turret makes the base stronger, up to the last; flames alone lose the fewest walls and otters and take half the power. What
  this leaves out: each also takes 40 shale, and a research project comes before the first (its two components are in the price).
- **With the numbers of light 8** (30 steel, range 7, burning 3 a second) flames still win, and flames alone hold as much as
  the best mixes, but the first two or three help less, and otters go down more often than before.
- **Useless against shells: basic turrets alone or with one mortar.** They hold next to no raid with a third of the monsters shelled.
- **The mortar is not worth its steel** in any of these: put in the place of two basic turrets it helps a little, one or two flames
  for the same steel help more.

The column for light 8 is this branch with three numbers changed (`rules.` above), not light 8 itself. The bases with
flames are not covered by the trust test, because the bots of that test built none.

## A person beside the bots

```bash
npm run rules -- <commit> out=<folder>                   # the rules and bots of one version in one file
npm run compare -- <record.json> rules=<folder>
```

It plays a record without a picture and prints day by day what was there, what was built when, how each raid went and
what was ordered, beside bots on the same seed. It checks that the end is the recorded one, and says so loudly when not.

- One file for each version that is handed out, `rules-<config hash>-<commit>.mjs`, is kept outside the repository. Any can be
  made again from its commit. `bots=<commit>` gives it the bots of another version, when its own were broken.
- A record that went on in a later version (`"a+b"`) is played by the rules of a, saved, and loaded by b. The tick is not in
  the record: the game's own saves are tried, the newest first. `switch=<tick>` says it.
- Records are never committed.
- A late lever is a choice and not slowness: the otters work until it falls. The table shows the work done until then, how
  near the monsters were, and for how long one was in range of a turret without power.

### Why the director does better than the bots

One recorded game of 15 days (seed 663856526, played in light 6 and light 7, end hash met) beside the bots of light 7 with
their digging repaired. About as much steel was made (774 against 753 to 890), so it is not the economy.

1. **More places to shoot from.** 16 firing steps more than at the start, around both modules; the bots keep the first four.
   The otters make 37 to 48% of the kills, those of the bots 12 to 22%.
2. **Both modules in one closed hull, and the turrets spread over all of it.** Eight turrets give three to four on every
   side, as many as the 11 to 13 of the bots give around the core alone.
3. **Hurt otters are called inside** (raids 2 and 3). Nobody was ever down.
4. **No third module.** The bot that had one met 36 to 39 monsters on days 11 and 15, instead of 27 to 28.
5. **Steel is never left lying.** Mortars and flames came late, and turrets were moved to make room; the flames made 13 of 28
   kills on day 15. Work goes on into the evening before the dark.

A weak side: 30 of 36 hours of the shift idle in the dark, and a smelter only on day 4. The lever came 1 to 8 seconds after the
alarm, no monster was in range of a turret without power, and 5 to 31 otter-minutes of game time were worked until then.

One game of one person shows what is possible, not what is usual.

## What raids cost the crew

```bash
node dist/tools/recovery.mjs bots=standard from=1 seeds=3 days=20 out=a.json   # parts can run side by side
node dist/tools/recovery.mjs sum a.json b.json
```

Bots play whole games, and every otter is looked at six times an hour of the colony: otters beaten down a raid, otter-hours in
bed and down, the share of the working hours in which nobody works because somebody lies there (a crew that never recovers),
and the health at each alarm. `stops=50` presses "Stop bleeding" for the bots at less health than that. Results:
`docs/OPEN_QUESTIONS.md`, "Build 4: wounds and care".

## Three people instead of thirty bots

The settings are in `tools/bots/people.ts`. They have been measured in whole games once, 20
seeds each (`docs/OPEN_QUESTIONS.md`, "Build 4: the long rhythm"), before the rules of the 14th file.

## The watchman

Every bot run is watched (`tools/bench/watchman.ts`). A report opens with `INVALID` and the reasons when a bot gave no order to
build, make or find out anything for two days (of light, with the machine standing) while goods piled up, or never had a
thing that was open and paid for. What a bot means to do without is written in `tools/bots/leaves.ts`, and the report
repeats it.

The bots have not been gone through yet: until `leaves.ts` is filled, `never had a ...` may mean that a bot does without on
purpose.
