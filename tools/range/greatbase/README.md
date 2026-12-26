# The great base: rough candidates

A picture on the range, not a rule of the game. Nothing here is read by `src/`.
Four outlines for the nine-module base of the prologue, drawn with the game's own
walls, floors, furniture, otters and with the weapons as they stand on their branches.

| id | name | shape |
| --- | --- | --- |
| `keep` | 성채 | 3x3 with four corner towers standing out, heavy core in the middle, a gate below |
| `ship` | 전함 | long and narrow, the great guns on its axis, both railguns at the bow |
| `star` | 별 요새 | four stepped bastions round a core, fire from two of them meets in each bay |
| `convoy` | 대열 | four blocks joined by three narrow bridges |

## The pair that is torn off later

In every candidate the generator module has its corner at tile (0, 0) and the cargo
deck stands to its left at (-9, 0), as in `beginning` of `src/config/battle.ts`.
In the star the two are one whole arm (which is why that arm runs straight); in the convoy they are one whole block.

## Making the pictures

    node tools/range/greatbase.mjs <folder> --bases=keep,ship,star,convoy --skies=day,night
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
- Bridges are a plain steel slab made here; the game has none, and one plain lamp hangs over each.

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
