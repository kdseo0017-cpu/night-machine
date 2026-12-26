# The great base

A picture on the range, not a rule of the game. Nothing here is read by `src/`.
The base of the prologue, whole and fully armed: the battleship the director chose (2026-12-26), and three
smaller outlines of nine modules from the rounds before. Drawn with the game's own walls, floors, furniture, otters and with the weapons as they stand on their branches.

| id | name | shape |
| --- | --- | --- |
| `battleship` | 전함 3 | the chosen one, thirteen modules: a thick superstructure, short and heavy, the flanks a little unlike, a narrow bow, the generator in the middle |
| `battleship-2` | 전함 3 · 배치 2 | the same outline as the director sent it back (2026-12-26), kept to measure against |
| `ship` | 전함 2 | long, stepped, narrow at both ends, the flanks unlike; railguns in the bow, the beam jumps forward along the hull |
| `star` | 별 요새 2 | four bastions of different reach round a core; fire from two of them meets in the bay |
| `grown` | 자라난 요새 | grown piece by piece, no symmetry; two arms close round a yard into which half the guns fire |

Bridges are out, and the convoy with them (director, 2026-12-26).

## A player can build it

    node tools/range/greatbase/buildable.mjs [id ...] [--plan] [--order]     # "buildable: yes", or what stands in the way
    npx vitest run tools/range/greatbase                            # the same as a test

`legal.ts` puts every module, wall, door, turret and piece of furniture through the game's own functions
(`moduleProblem`, `buildProblem`, `cropProblem`); only the cap on modules, research and prices are lifted. The game has no
rules yet for the great guns of the range, so `legal.ts` checks those itself, after the director's decisions: the wall
block of each gun, a free floor tile beside it for loading, half of the ground before it in its field of
fire, at most two prisms and at most 18 tiles between them, a way out, no room shut in. Modules join at any offset.

Furniture that finds no place is left out of the picture and listed.

## The pair that is torn off later

In every shape the generator module has its corner at tile (0, 0) and the module that stays with it stands to its left at (-9, 0),
as in `beginning` of `src/config/battle.ts`. In `battleship` both lie in the middle of the ship and the left one holds bedrooms,
not an open deck: the start is recognised by its shape, the rest is the licence of a trailer (director, 2026-12-26).
In the other shapes both lie at the edge.

## How the battleship is laid out

Its rooms, walls, doors and furniture are drawn by hand (`draft` in `plans.ts`), in tiles of the outline, and moved so that the generator's
module is at (0, 0). Nothing stands there for its looks:

    node tools/range/greatbase/measure.mjs [file.json]              # tiles walked by the game's own path finding, and what the guns hold; before = battleship-2
    node tools/range/greatbase/guns.mjs --seed=1 --steps=150000 --fix=rail,autocannon,rockets,thermite   # all guns searched together (search.ts), and what is lost without each
    python3 tools/range/greatbase/sheet_plan.py <file.json> <out.png> <title>

`walks.ts` also asks whether one gets from door to door in every room without stepping over furniture or a field. Railguns and autocannons stand
in the second row: their block touches the outer wall and is never part of it (`legal.ts`; decision 49).

## Where the guns of the battleship stand

    node tools/range/greatbase/hulls.mjs <file.json> [drawn]           # outlines to choose from (hulls.ts), and whether they can be armed (arm.ts)
    node tools/range/greatbase/plan.mjs --bow [--out=file.json]        # works the places out (design.ts, place.ts); written into plans.ts by hand
    node tools/range/greatbase/covered.mjs <file.json> [before.json]     # what every kind of gun reaches (cover.ts)
    python3 tools/range/greatbase/sheet_cover.py <file.json> <out.png> <title> <before> <after>

These worked out the places of `battleship-2`. The director's rules for it (2026-12-26): guns of one kind share the round and overlap as little as they can, different kinds may
look at the same ground; pulse emitters on every side; small guns close what is thin, first of all inner corners and doors.
Basic turret, flame turret and mortar are measured with the ranges of the config. The great guns have none yet: `REACH` in
`cover.ts` is a thought for these maps. How many guns there are is a thought for the picture, no balance.

## Making the pictures

    node tools/build.mjs greatbase                                  # first, after every change
    node tools/range/greatbase.mjs <folder> --skies=day,calm,night --size=960x540 --dots=2 --crowd=900
    python3 tools/range/greatbase/sheet.py <folder> <round>

The baked sheets of the weapons (`tools/range/baked/`, git-ignored) come from the
`claude/weapons-*-files` branches. The sheet needs a Pretendard font in `~/.fonts`.
They are unpacked by drawing them once: with `bench.dry` on before `range.ready()` all baked fire and smoke stays empty, without an error. All pictures
up to 5-1 lack it for this reason.

    node tools/range/greatbase/film.mjs <out.mp4> --to=10 --label="..."                      # the whole ship, 30 pictures a second, no sound
    node tools/range/greatbase/film.mjs <out.mp4> --mid=28,0 --view=26 --from=4 --to=10     # the bow
    ... --small=1                                                                          # first: a quarter as wide, and the count of great flashes

From nearer than about 26 tiles the great flashes come to more than the 3 a second that are allowed (17 tiles: 5 to 6), the guard
notwithstanding; so count every new cut, and once more at full size.

A wall that falls while the picture runs leaves its place and its dust black: the stronger lights of the fight take all places
for light. In `breach` the wall is therefore down from the start.

The moment of the battle picture: `--at=4.15`; the second one: `--when=rail:4.2,rockets:0.8 --at=4.55`.

    node tools/range/greatbase/cost.mjs [--why]        # milliseconds of our own script for one picture

`--scene=before|breach|dark|drive|start` gives the stills for the trailer: eyes all round and no shot yet, the wall broken at the
growing room, the stern without light, the ship under way (`--skies=day --warm=7 --rest=6`), the start of the game among wrecks
(`start.ts`; `--skies=calm`).
In `breach` the monsters on the deck and the four who give way are put there by hand (`enter`, `giveWay`): `--mid=4.5,14.1 --view=13 --at=3.8`.
`--mid=0,4.5 --view=30` is the frame of `start`: the same picture before and after.

## What is arranged for the picture

- The look knows a hull as four rectangles at most, the battleship needs more; the ground beside what is missing goes dark. For
  this page alone the build raises the number (`MAX_HULL`, tools/build.mjs).
- Every monster stands a little aside from its tile (`walls`), or a crowd at a wall looks like a grid.
- What still bends the picture over the deck (smoke, dust, heat) leaves it as it is (`stiffen`); the weapons' waves do so by themselves.
- The weapons fire at set moments so that one still shows several at once.
- The railguns aim at a wreck put there for them; the beam's strike place is fixed.
- The crowd is placed round the base and then walks and fights for a few seconds.
- Power lines are hidden: they would cross every room.
- The beam dims the base less than on its own page (`DIMS` in `greatbase.ts`).
- In the game the rooms fall back to a faint cold light in a fight. Here they keep a warm light
  (`rooms` in `greatbase.ts`), so that the rooms can be told apart at night.
- The lamps' light is a deeper amber than the game's, benches and racks have a cold one (`ROOMS`).
- The sun stands lower than in the game, for longer shadows (`SUN_DIR`).
- The beam gun's push is stopped at the walls (`walls`): its own page knows only a square base.

## What a picture costs (`cost.mjs`, no graphics card, 500 monsters)

| base | our script, middle | slowest of twenty | draws | triangles |
| --- | --- | --- | --- | --- |
| `ship` | 18.3 ms | 26.6 ms | 306 | 2.4 M |
| `star` | 18.9 ms | 27.2 ms | 315 | 2.4 M |
| `grown` | 19.3 ms | 29.3 ms | 311 | 2.6 M |

A battle this full with every weapon at once does not hold 60 pictures a second on this script time alone; it is the
heaviest moment there is, not a common one.
