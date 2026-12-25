# The bench

Tools that measure the game with the game itself. Every shot, step, wall and watt is computed by `src/sim`; the tools only
choose the start and count. They change nothing in the game, and what they find is a finding, not a rule.

## The arena: one raid, many times

```bash
npm run arena -- day10                                   # a typical base of day 10, 40 seeds
npm run arena -- day10 "turrets=turret:8|turret:6,flame:2" "monsters=shard:30|shard:24,shelled:4" seeds=100
npm run arena -- plan.json out=result.json               # the same from a file
```

The first word is a preset (`day5`, `day10`, `day15`, `day25`; `door` and `bait` for what draws monsters) or a file
`{ "base": "day10", "set": { "tier": 2 }, "axes": { "turrets": [{ "turret": 8 }, { "flame": 7 }] }, "seeds": 100 }`.
`path=value` changes the base, `path=a|b|c` makes an axis of a sweep (four at most). One core stays free unless `workers=` says
otherwise.

| Setting | Values |
|---|---|
| `modules`, `tier` | 1 to 4 closed modules; tier of the generator |
| `walls`, `doors`, `inner` | step 1 to 3 for all sides, or `walls.north=2`; doors in the hull; walls between modules |
| `raised`, `raisedEvery` | walls raised one by one, a step above `walls`: a share of the hull in one stretch (`0.25`), or exact tiles in a file; every second or third tile (`2`, `3`) |
| `turrets`, `place` | `turret:6,mortar:1,flame:2`, spread `even`ly or `corners` first; or exact tiles in a file |
| `furniture` | `typical` (what the bots have in their first two modules) or `none`; or a list in a file |
| `doorways` | `free`, or `blocked`: a tank right behind each outer door |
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

Weak spots (rules ba2e882a), 120 raids of 24 bot games (four bots, six seeds, days 2 to 16) that were not used to look for faults,
four times each at their real size and at one and a half times that:

| | Game | Arena | Apart (90% range) |
|---|---|---|---|
| Held, all | 58.5% | 58.8% | +0.2 (-1.9 to 2.4) |
| Held, real size | 72.1% | 75.8% | +3.8 (0.5 to 7.0) |
| Held, one and a half times | 45.0% | 41.7% | -3.3 (-6.0 to -0.7) |
| Seconds to clear | 63.8 | 63.9 | +0.2 |
| Walls, turrets lost, otters down | 0.83, 0.05, 1.41 | 0.82, 0.05, 1.43 | within 0.02 |

With the weak spots as mended afterwards (save version 24), 130 raids of other games: 53.1% and 51.5%, -1.5 (-3.5 to 0.5); -1.9 at the
real size, -1.2 at the large one.

Light 8 with the mild weak spots (rules 55adcdf1), 158 raids of other games again: 70.1% and 69.1%, -0.9 (-2.5 to 0.6); -0.3 at the real
size, -1.6 at the large one.

By size it can be up to about 4 points off either way. So compare rows of the arena with each other, and do not take a share for that of the game to the
point.

It was wrong twice, and both times by what stands inside:

- **Furniture** (12 points too hard without). A stove, a workbench, a smelter and a tank hold up the monsters that got in, and the
  guns have longer. The arena furnishes a base by itself. What one can walk over does not count.
- **A thing right behind a door** (7.6 points too hard under the weak spots, 12 at the real size). Some bots have a tank on the tile behind
  the west door. Monsters go for the door because it is weak, break it, and nobody gets in there. In twelve raids of day 11
  and later, 16 times each, the eight bases that had this tank held 0 to 9 times, and never without it; put into the four
  others it helped each of them by 5 to 7. The bench, the pebble board and the refinery changed nothing to speak of. So the arena takes
  it as a part of the door: `doorways=blocked`.

Not covered by the test: bases the bots do not build (concrete, flames, more than two closed modules), a raid in which the
player gives orders. **Run it again whenever the rules of a raid change**: the weak spots alone put the arena off by 7.6 points.

### First question: which turrets for the same steel?

All mixes of basic, mortar and flame turrets for the price of the preset's (day 10: 420 steel, day 15: 545), 40 raids each,
against half as many monsters again as come on these days (at the real size nearly every mix holds): few with a shell
(3 of 51 or 54) and many (12 of 33 or 36). Two rows need about 18 points between them. Share held, few / many shelled:

| Day 10, 420 steel | bdd23606, before the weak spots | ba2e882a, the first weak spots | 55adcdf1, light 8 and the mild ones |
|---|---|---|---|
| 10 basic | 43 / 0 | 8 / 0 | 30 / 0 |
| 8 basic, 1 mortar | 68 / 5 | 15 / 0 | 83 / 0 |
| 3 basic, 3 mortars | 68 / 23 | 23 / 8 | 65 / 33 |
| 8 basic, 2 flames | 73 / 33 | 78 / 23 | 98 / 65 |
| 7 basic, 3 (light 8: 4) flames | 100 / 75 | 95 / 48 | 100 / 80 |
| 4 (5) basic, 5 (6) flames | 100 / 90 | 100 / 80 | 100 / 100 |
| flames alone: 9 (12) | 100 / 100 | 100 / 98 | 100 / 100 |

A flame turret of light 8 costs 33 steel with its component, reaches 7 tiles and burns 3 health a second; before it was 46, 4 and 20. Day 15 was
played under the first two and says the same.

- **Still too good: many flames.** Under light 8 every mix with six flames or more holds everything, and flames alone hold as much as any
  mix, with 600 of power instead of 1000. Mixes with six flames lose about as many walls and otters as flames alone, so there is no
  reason to mix but the 40 shale each one takes and the research before the first.
- **Useless against shells: basic turrets alone or with one mortar** (0 of 40 under all three). One flame among nine is hardly enough
  either (13), two are (65).
- **The mortar** is now worth its steel beside flames and basic turrets (8 basic and one: 83 against 30 without shells), but two flames
  for less steel hold more (98 / 65).

The trust test does not cover bases with flames, because its bots built none.

#### The soft flame and the new mortar (36466d9, no weak spots, first generator)

Day 10, 80 raids a cell, seeds 1 to 80; bare + shelled monsters. Write raids down like this: "3 of 51" was read as 51 + 3 once, and two
tables of the same rules did not agree until that was found.

| | 48 + 3 | 21 + 12 | 39 + 6 (one in eight shelled, as the rule sends them, half as many again) |
|---|---|---|---|
| 10 basic | 61 | 0 | 14 |
| 8 basic, 1 mortar | 79 | 0 | 39 |
| 8 basic, 2 flames | 79 | 41 | 69 |
| 7 basic, 4 flames | 85 | 78 | 80 |
| 5 basic, 6 flames | 74 | 81 | 74 |

Flames alone hold none of the first two (40 raids each).

### Power comes first

Look at `powered` before blaming a turret. A basic turret waits on 10 and takes 90 more to fire, so the first generator (500) feeds four at once
while there are 8 to 14 of them and three from the 15th on: 45 monsters on day 10 are held 53% with 14 basic, 29 with 15, 3 with 18. With
`rules.power.standbyShare=0` it is 94, 96 and 98. The second generator (900) feeds eight. A row with more than 14 basic turrets on tier 1
says nothing about the turret.


### Doors

Base of day 10 (8 basic, 1 mortar), 3 shelled and 48 shards, 60 raids each: without an outer door 58% are held, with one 20%, with one
and a tank right behind it 35%; two rows need 15 points between them. At the real size 98 to 100% hold in every case.

### What a late lever is worth

60 raids of bot games at their real size, twice each with the same dice, in the whole game (rules ba2e882a). The otters
work until the lever is down.

| Lever when the nearest monster is at | Seconds | Work gained, hours of one otter | Held | Otters down |
|---|---|---|---|---|
| the alarm | 0 | 0 | 74% | 1.08 |
| 40 tiles | 15 | 1.1 | 73% | 1.07 |
| 30 tiles | 19 | 1.4 | 73% | 1.04 |
| 20 tiles | 24 | 1.7 | 71% | 1.16 |
| 10 tiles | 28 | 2.0 | 70% | 1.23 |
| 5 tiles | 30 | 2.1 | 63% | 1.33 |

Down to 30 tiles waiting costs nothing that shows; from about 20 on otters go down more often, and at 5 the base is lost in 11
more raids of 100. What is gained is small: three otters work 36 hours a day, so 1.4 hours every few days is about 1% of the work.
The lever is hardly a matter of skill, as long as it is not pulled at the very last moment.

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

## Three people instead of thirty bots

`npm run selfplay -- 6 novice,standard,exploiter days=15`; the settings are in `tools/bots/people.ts`.

- **novice** pulls the lever at the alarm and loses that work, looks at the base every two hours, puts turrets last and side by side,
  does not look at the power, leaves the table of work as it comes. "Never repairs" is not among its faults: the game orders
  repairs by itself once the lever is up.
- **standard** is set by hand to the director's figures from the record: both modules in one hull, eight turrets spread around it by
  day 4, then a mortar and now and then a flame (under 1% of its kills, so it tells nothing about flames), firing steps on all sides, hurt otters called back, steel spent as it comes. The lever waits until
  monsters are 40 tiles away when everything stands, and falls at once when not. One person who made the game is no average: this
  is the upper middle. Leanings: `standardTurrets` (basic turrets only), `standardWalls` (fewer turrets, raised walls).
- **exploiter** has three basic turrets, then flames alone, two tanks (one of them comes to stand behind a door), the lever at 30 tiles.

To the end of day 15, rules 55adcdf1:

| | Games | Alive | Raids held | Otters down a raid | Lever after (median) | Steel used a day |
|---|---|---|---|---|---|---|
| novice | 18 | 5 | 39 of 52 | 1.0 | 2 s | 68 |
| standard | 18 | 14 | 54 of 58 | 0.35 | 15 s | 52 |
| exploiter | 18 | 14 | 54 of 58 | 0.3 | 19 s | 50 |
| standardTurrets | 6 | 3 | 15 of 18 | 0.56 | 16 s | 54 |
| standardWalls | 6 | 2 | 14 of 18 | 0.72 | 15 s | 57 |

The novice is clearly weaker, although it uses more steel. The standard and the exploiter are level: flames alone, strong as they are in
the arena, do not win more in the whole game. The leanings have too few games to be told from the standard; in its first six games it had 3 too, and 11 in
the twelve after them, so six games mean little. In one game of the standard the watchman objects (it never had a flame turret).
The standard still falls short of the director, whose otters made 37 to 48% of the kills (here 26%).

The settings are looked at again at milestones, with the output of `compare` in hand, and not in between.

Bots that nobody needs any more, as a proposal (none is used by a test): `mortarFirst`, `noResearch`, `wraps`, `turrets` (as `guns`),
`twoGuns`, `threeGuns`, `bound`, `noTurrets`, `growerNoRoom`, `hops`, `hopsSeldom`, `zigzags`, `circles`. Their questions are answered or
the people and the arena answer them better. To keep: `sensible` and `guns` as a yardstick, `grower` for the tiers, `runs` and
`stays` for the engine, `noCook`, `noShale`, `overwork`, `gourmet` for the needs, `banded`, `concrete`, `shocks` for the defence, `idle` and
`digger` as a floor.

## The watchman

Every bot run is watched (`tools/bench/watchman.ts`). A report opens with `INVALID` and the reasons when a bot gave no order to
build, make or find out anything for two days (of light, with the machine standing) while goods piled up, or never had a
thing that was open and paid for. What a bot means to do without is written in `tools/bots/leaves.ts`, and the report
repeats it.

It has found real faults: bots of light 7 that stood still from day 3 on, and in the three people, while they were being
written, a list that waited for ever for a place for a second smelter while 285 steel piled up. `idle`, `digger` and
`noTargets` are INVALID by what they are.
