# The great base: rough candidates

A picture on the range, not a rule of the game. Nothing here is read by `src/`.
Four outlines for the nine-module base of the prologue, drawn with the game's own
walls, floors, furniture, otters and with the weapons as they stand on their branches.

| id | name | shape |
| --- | --- | --- |
| `keep` | 성채 | closed 3x3, heavy core in the middle |
| `ship` | 전함 | stern, broad middle, narrow bow with both railguns |
| `star` | 별 요새 | four arms round a core, fire crosses in the corners |
| `convoy` | 대열 | four blocks joined by three narrow bridges |

## The pair that is torn off later

In every candidate the generator module has its corner at tile (0, 0) and the cargo
deck stands to its left at (-9, 0), as in `beginning` of `src/config/battle.ts`.
In the star the two are one whole arm; in the convoy they are one whole block.

## Making the pictures

    node tools/range/greatbase.mjs <folder> --bases=keep,ship,star,convoy --skies=day,night
    python3 tools/range/greatbase/sheet.py <folder> <round>

The baked sheets of the weapons (`tools/range/baked/`, git-ignored) come from the
`claude/weapons-*-files` branches. The sheet needs a Pretendard font in `~/.fonts`.

## What is arranged for the picture

- The weapons fire at set moments so that one still shows several at once.
- The railguns aim at a wreck put there for them; the beam's strike place is fixed.
- The crowd is placed round the base and then walks and fights for a few seconds.
- Power lines are hidden: drawn between nine modules they cross every room.
- The beam dims the base less than on its own page (`DIMS` in `greatbase.ts`).
- Bridges are a plain steel slab made here; the game has none.
