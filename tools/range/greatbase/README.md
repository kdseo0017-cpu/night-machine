# The great base: rough candidates

A picture on the range, not a rule of the game. Nothing here is read by `src/`.
Three outlines for the nine-module base of the prologue, drawn with the game's own
walls, floors, furniture, otters and with the weapons as they stand on their branches.

| id | name | shape |
| --- | --- | --- |
| `ship` | 전함 2 | long, stepped, narrow at both ends, the flanks unlike; railguns in the bow, the beam jumps forward along the hull |
| `star` | 별 요새 2 | four bastions of different reach round a core; fire from two of them meets in the bay |
| `grown` | 자라난 요새 | grown piece by piece, no symmetry; two arms close round a yard into which half the guns fire |

Bridges are out, and the convoy with them (director, 2026-12-26).

## A player can build it

    node tools/range/greatbase/buildable.mjs [id ...] [--plan]     # "buildable: yes", or what stands in the way
    npx vitest run tools/range/greatbase                            # the same as a test

`legal.ts` puts every module, wall, door, turret and piece of furniture through the game's own functions
(`moduleProblem`, `buildProblem`, `cropProblem`); only the cap on modules, research and prices are lifted. The game has no
rules yet for the great guns of the range, so `legal.ts` checks those itself, after the director's decisions: the wall
block of each gun, a free floor tile beside it for loading, half of the ground before it in its field of
fire, at most two prisms and at most 18 tiles between them, a way out, no room shut in. Modules join at any offset.

Furniture that finds no place is left out of the picture and listed.

## The pair that is torn off later

In every candidate the generator module has its corner at tile (0, 0) and the cargo
deck stands to its left at (-9, 0), as in `beginning` of `src/config/battle.ts`. Both lie at
the edge, and the seam with the rest is one line or one step: floor and walls can split along it.

## Making the pictures

    node tools/range/greatbase.mjs <folder> --bases=ship,star,grown --skies=day,night
    python3 tools/range/greatbase/sheet.py <folder> <round>

The baked sheets of the weapons (`tools/range/baked/`, git-ignored) come from the
`claude/weapons-*-files` branches. The sheet needs a Pretendard font in `~/.fonts`.

    node tools/range/greatbase/cost.mjs        # milliseconds of our own script for one picture

## What is arranged for the picture

- The weapons fire at set moments so that one still shows several at once.
- The railguns aim at a wreck put there for them; the beam's strike place is fixed.
- The crowd is placed round the base and then walks and fights for a few seconds.
- Power lines are hidden: drawn between nine modules they cross every room.
- The beam dims the base less than on its own page (`DIMS` in `greatbase.ts`).
- In the game the rooms fall back to a faint cold light in a fight. Here they keep a warm light
  (`rooms` in `greatbase.ts`), so that nine rooms can be told apart at night.
- The lamps' light is a deeper amber than the game's, benches and racks have a cold one (`ROOMS`).
- The sun stands lower than in the game, for longer shadows (`SUN_DIR`).
- The beam gun's push is stopped at the walls (`walls`): its own page knows only a square base.

## What a picture costs (`cost.mjs`, no graphics card, 500 monsters)

| base | our script, middle | slowest of twenty | draws | triangles |
| --- | --- | --- | --- | --- |
| `keep` | 15.7 ms | 23.6 ms | 289 | 2.4 M |
| `ship` | 16.9 ms | 25.5 ms | 281 | 2.6 M |
| `star` | 16.2 ms | 28.6 ms | 301 | 2.7 M |
| `convoy` | 41.8 ms | 183 ms | 291 | 2.7 M |

About 15 ms of it is the picture. The rest of the convoy's time is one search: in a raid an otter looks for shelter in every
tick (`pickShelter` in `src/sim/battle/otters.ts`), farthest tile first, with a whole search for a way to each. Where it cannot
get to most of the deck, that is hundreds of searches. The game knows no bridges, so in the convoy every otter is shut in.
