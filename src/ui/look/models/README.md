# Models

`kit/`, `core/rng.js` and `view/dims.js` came from `look-kit/src/` on the branch `claude/look-kit`. Since then they are
edited here: do not copy them over again. `index.js` names the models in use, `index.d.ts` gives them types, `view/lit.js`
and `view/fx.js` stand in for the showroom's light and effects. Which model stands for which def id, and how the game's
state reads in a model's words, is in `../kit/`.

## Installing a chosen shape

The director chooses shapes on the picking page (branch `pick-stage`, `candidates/<object>/<round>/<number>.js`). So far
in the game: wall, door, turret, mortar, heart (generator), combat rack, bed, hospital bed, stove, workbench, research bench,
material and freezer rack, the three crops, fuel tank, smelter, refinery, lever, the rig, the pebble board, the hand drill, and
what is dug outside (rock, ore, shale, the great iron lode in `lode.js`). What several of them share is a file of its own: `case.js` (racks), `growshelf.js`
(potatoes and fiberwood), `bedparts.js` (beds), `cabinet.js` (smelter, refinery). `bunkerparts.js` holds the place, the door and the earth of the old bunker. For the next one:

1. **The file.** Copy it over the model of today in `kit/`. Import from `./kit.js` instead of `../../kit.js`, drop `name`
   and `idea` (texts of the page), and give `build({ cap = 1 } = {})` its default. A `Rig` for ruins is named `<thing>Wreck`.
2. **What it imports.** If `kit/kit.js` lacks a name, bring it over from `candidates/kit.js`; if a colour slot is missing,
   its line from `candidates/palette.js`.
3. **Its line in `../kit/things.ts`.** `painted: true` (its colours come from the scheme already), the new `height`, and in
   `say` the words its `pose` reads. `made` and `posed` that corrected the old model go. What the stage says to it is in
   `tools/pick/stage.js` there: take over factors, such as the 1.3 on the heart's glow.
4. **Places on its body** that something else uses. A number the file knows is exported by the file, not written twice:
   guns `PLAN` (flame, casings, searchlight, the mouth of the mortar); beds `LIE`; racks `shelves`; the heart `EYE_AT` (its four posts are in `HEARTS`, `../kit/things.ts`, one line for each tier; what of a tier lies on the one before while otters fit it is its `parts`, and `off` names what that one has lost by then).
   Every model has its front at +z. A turned thing has it to the right; a machine with a tile for its otter
   (`DeckObjectDef.front`) looks at that tile in all four directions, see `../facing.ts` and the sheet `docs/art/fronts-four-ways.png`.
5. **A word the game does not say yet**: a field in `KitState` with its rest in `rest()`, filled in `../world.ts` and eased
   there with `slide`, as the boxes of the combat rack are. Rules are never touched for it.
6. **A thing without a model so far** also needs its export in `index.js`, its type in `index.d.ts` and its def id in
   `../kit/index.ts`.
7. **Check.** Its triangle limit goes into "keep to their triangles" in `../look.test.ts`. Then `npm run check`, a look at it
   by day, in a night raid and in the dark era, and `tools/flash-check.mjs` if anything on it shines or moves fast.

`chosen.js` says in one line which file is used of the things that were chosen last: put a new one beside the old one and
change the name in that line.

## The generator's third tier

`kit/heart-3.js` is a drawing for later: nothing in the game names it. Before it goes in, its eye should be a little larger
still: by day and from the game's distance it is hard to tell from the second tier (`docs/art/heart-three-tiers.png`).

## The wall

The wall is not a model that is put on every tile: joints would show. `wall.js` lays one tile as it stands among its
neighbours (`layTile`), and `../walls.ts` keeps all of them in one mesh, in which every tile has a place of its own. A tile that
changes is laid anew together with those that are `REACH` tiles around it, a few milliseconds of a picture at most. So what
`layTile` draws may depend on tiles up to `REACH` away and on no others. The `build` of `wall.js` is one block by itself, for plans.

Paint of roughness 1 on a thing with `rock` in `../kit/things.ts` gets the grain of rock or of soil from `../gl/rock.ts`.

Broken things are used by nobody [director 2026-12-23]: a wreck (`hurt`, from stage 5) needs no picture of somebody in it.

## Waiting for the rules

These shapes are installed, but the rules here do not know the things yet. As soon as an object has the def id, it is
drawn; what else each of them needs:

- Whatever breaks: stage 5 instead of 0 in the call of `shape` in `World.furniture`; every shape here has its wreck.
- `lever` (1x1, follows `leverDown` by itself): nothing.
- `piece` (a turret or a mortar as goods): items with the ids `turret` and `mortar`, and a device with a `plate` that makes them.
- `fiberwood`: its entry in `DayConfig.crops`; `World.crops` draws every crop there is, withered and unlit as well.
