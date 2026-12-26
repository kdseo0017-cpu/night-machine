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
| `otters.posts`, `otters.retreat` | who stays back in a raid, and at which share of its health an otter is called in |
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

**Late bases are not solved.** 110 raids of 8 games of `grower` (days 2 to 31, up to four modules, rules 25f0e32), three times each. With each
base's own furniture (`ways=all`) the arena is right: +0.6 at the real size, -3.0 at the large one, both within chance. With the typical set
(`TYPICAL`, from the third module on `TYPICAL_LATE`) it depends on the size of the base; held, apart (90% range):

| Modules | Real size | One and a half times |
|---|---|---|
| 2 | -1.3 (-3.6 to 0) | **-20.5 (-26.7 to -14.1)** |
| 3 | +4.8 (0 to 13.3) | -4.8 (-11.1 to 2.6) |
| 4 | **+15.6 (2.0 to 35.7)** | +4.4 (-10.5 to 23.8) |

So do not read a row on two modules at one and a half times, or one on four, as the game's: rows can be compared, shares cannot.
Look for a better set on other games than these.

In the first tests, by size, it was up to about 4 points off either way. So compare rows of the arena with each other, and do not take a share for that of the game to the
point.

It was wrong twice, and both times by what stands inside:

- **Furniture** (12 points too hard without). A stove, a workbench, a smelter and a tank hold up the monsters that got in, and the
  guns have longer. The arena furnishes a base by itself. What one can walk over does not count.
- **A thing right behind a door** (7.6 points too hard under the weak spots, 12 at the real size). Some bots have a tank on the tile behind
  the west door. Monsters go for the door because it is weak, break it, and nobody gets in there. In twelve raids of day 11
  and later, 16 times each, the eight bases that had this tank held 0 to 9 times, and never without it; put into the four
  others it helped each of them by 5 to 7. The bench, the pebble board and the refinery changed nothing to speak of. So the arena takes
  it as a part of the door: `doorways=blocked`.

Not covered by the test: bases the bots do not build (concrete, flames), a raid in which the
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

| | 39 + 6: by the rule | 48 + 3: few | 21 + 12: many |
|---|---|---|---|
| 10 basic | 14 | 61 | 0 |
| 8 basic, 1 mortar | 39 | 79 | 0 |
| 8 basic, 2 flames | 69 | 79 | 41 |
| 7 basic, 4 flames | 80 | 85 | 78 |
| 5 basic, 6 flames | 74 | 74 | 81 |

The first column of every table is the raid as the rule sends it (one in eight shelled, a shelled one in the room of three), here half as
many again; judge by that one. Raids with fewer or more shells stand beside it as the extremes.

Flames alone hold none of the extremes (40 raids each); by the rule they were not tried.

### What "held" hides

A raid is lost when all otters are down, so "held" is survival and no easy win: read "nobody down %" beside it. The presets have firing steps
on the corners only, and there one otter always stands far from the raid. With 18 steps all around the hull the lever sends all three to the
attacked side. Rules 25f0e32, day 10, 26 + 4 shelled, 80 raids a cell; held % / held with nobody down %:

| | 8 basic | 10 basic | 7 basic, 1 mortar, 2 flames |
|---|---|---|---|
| all around, as the lever sends them | 31 / 16 | 60 / 23 | 65 / 45 |
| all around, the third kept inside (`otters.posts=oneInside`) | 75 / 5 | 90 / 8 | 99 / 19 |
| all around, the third on the far side (`oneAway`) | 76 / 8 | 94 / 15 | 96 / 25 |
| corners only, as the lever sends them | 100 / 0 | 100 / 3 | 100 / 13 |

`otters.retreat=0.4` calls hurt otters in, and changes nothing: monsters often stand around them already, and the game refuses the order.

### Raids 5 to 7 on the second generator

Rules 25f0e32, three modules, tier 2, raids by the rule only, 40 raids a cell; held % / held with nobody down %. The arena is a little too easy
here if anything (see the trust test).

| | Steel | 33 + 5 | 41 + 6 | 47 + 7 | 33 + 5, double walls | 41 + 6 | 47 + 7 |
|---|---|---|---|---|---|---|---|
| 10 basic | 400 | 63 / 3 | 20 / 0 | 0 / 0 | 100 / 8 | 70 / 0 | 28 / 0 |
| 14 basic | 560 | 100 / 0 | 80 / 0 | 35 / 0 | 100 / 38 | 100 / 13 | 100 / 3 |
| 18 basic | 720 | 100 / 25 | 100 / 3 | 83 / 0 | 100 / 93 | 100 / 57 | 100 / 23 |
| 12 basic, 3 flames | 579 | 100 / 5 | 85 / 0 | 73 / 0 | 100 / 63 | 100 / 15 | 98 / 0 |
| 12 basic, 1 mortar | 578 | 98 / 18 | 90 / 0 | 88 / 0 | 100 / 73 | 100 / 43 | 100 / 25 |
| 10 basic, 2 mortars | 596 | 100 / 35 | 98 / 15 | 93 / 0 | 100 / 100 | 100 / 88 | 100 / 73 |

Basic turrets alone last through raid 7 if one goes on building. What mortars buy is otters that stay on their feet, for less steel.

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

Plans that stall are told apart from that, as `STALLED PLANS` (`tools/bench/waits.ts`), and the numbers of the game stay good: all goods for a
plan lie ready, or what they are made of does, and in more than 12 hours of work nobody does anything for it. Hours count only while the
machine stands, no raid is on, the place is free, somebody is in the shift, and no plan placed earlier got on. The line says what
the bench had to say and where the otters were that have its work marked highest: that tells the game's fault from the player's own table of work.

60 games of the three people to day 16 (rules 25f0e32) had 32 of them in 26 games. In 21 (19 games) the bench held a begun component and the smith, with crafting marked
first, sat at the smelter: the bench is judged by the piece begun on it, and the plan that waits for a turret there is not seen. In 9
the standard had research marked above crafting by then, and in 2 the smith sat at the refinery and nothing was begun. With one line of
`atDevice` changed, so that a bench counts as pressing when a plan waits for any of its products, 2 of the 32 were left, both among the
exploiter's; about as much steel was made (865 against 872 by day 15), and days lived and raids held could not be told apart.
