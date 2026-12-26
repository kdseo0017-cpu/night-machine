# The railgun on the firing range

Pictures only: nothing here is a rule of the game, and every number is a number of the look, set for testing.

| File | What it is |
| --- | --- |
| `guns.js` | four bodies to choose from: `ship`, `jaws`, `blade`, `disc` |
| `shot.ts` | loading, the shot, what it does to crowd, target, ground and base |
| `wake.ts` | the shader that lights the computed dust, vapour and torn air |
| `hulk.js` | the large target with the thick shell; no monster of the game |
| `page.ts`, `page.html`, `build.mjs` | the page `dist/rail.html` |
| `film.mjs`, `sheet.mjs`, `sound.py` | clips and stills at true speed, the sheet of the bodies, the computed sound of a clip |
| `../bake/rail.cpp` | the four small gas simulations behind it |

The baked simulations are not in this branch. They lie on `claude/weapons-rail-files` under `baked/rail/`:

```bash
git fetch origin claude/weapons-rail-files
git archive origin/claude/weapons-rail-files baked/rail | tar -x -C tools/range
node tools/range/rail/build.mjs
```

To compute them again: build `tools/range/bake/rail.cpp` (the command is in its head), run it for `furrow`, `torn`, `muzzle`
and `earth`, and pack each with `tools/range/bake/pack.py`.

Flashes: `node tools/flash-check.mjs 60 5 --rail=ship1` (one gun) and `--rail=ship2` (two guns).
