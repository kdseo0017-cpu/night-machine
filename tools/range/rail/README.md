# The railgun on the firing range

Pictures only: nothing here is a rule of the game, and every number is a number of the look, set for testing.

| File | What it is |
| --- | --- |
| `guns.js` | the body: a turning house of sloping plates with two free rails, and a low fixed deck with its charge; 2 x 3 tiles. The faces that carry the current run parallel; only the upper inner edges open by a tenth toward the mouth (`OPEN`). Six slots, one empties with every shot (`left`). Its steel in one table (`STEEL`) |
| `slot.ts` | the light that burns between the rails |
| `shot.ts` | loading, the shot, what it does to crowd, target, ground and base |
| `wake.ts` | the shader that lights the computed dust, vapour and torn air |
| `bow.ts` | the shock wave: a V that runs outward from the tip of the slug. The air it bends, the sand it throws up; `bowMeets` says when it reaches a place, `bowPushes` gives it as a list of pushes along the line, in the form of the rocket launcher's `fx/push.ts` |
| `trail.ts` | the slug itself, the core of ionised air behind it, and the straight trail of vapour |
| `rings.ts` | the torn wreaths of vapour that stand upright round the path |
| `plates.ts` | heavy broken plates of shell with a shadow of their own |
| `hulk.js` | the large target with the thick shell; no monster of the game |
| `page.ts`, `page.html`, `build.mjs` | the page `dist/rail.html` |
| `film.mjs`, `sheet.mjs`, `frames.mjs`, `sound.py` | clips and stills at true or slow speed, the sheet of moments and directions, the sheet with every picture of the first 0.3 s, the computed sound of a clip |
| `../bake/rail.cpp` | the small gas simulations behind it |

The baked simulations are not in this branch. They lie on `claude/weapons-rail-files` under `baked/rail/`:

```bash
git fetch origin claude/weapons-rail-files
git archive origin/claude/weapons-rail-files baked/rail | tar -x -C tools/range
node tools/range/rail/build.mjs
```

To compute them again: build `tools/range/bake/rail.cpp` (the command is in its head), run it for `furrow`
and `earth` (`torn` and `muzzle` belong to the first two rounds), and pack each with `tools/range/bake/pack.py`.

Flashes: `node tools/flash-check.mjs 60 5 --rail=1` (one gun) and `--rail=2` (two guns); `--gap=0.2` = seconds between the two.

Two things reach beyond the gun. At the shot the lights of the base sag once and come back: `RailTrial.dim` (numbers in
`SAG`), which the painter takes as `Guest.dim`; the eyes of the monsters and the controls do not sag. And a gun that fires
within a second of another adds little light of its own (`AFTER`), so that two guns stay at two great flashes a second.
