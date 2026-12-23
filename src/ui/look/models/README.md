# Models

`kit/`, `core/rng.js` and `view/dims.js` came from `look-kit/src/` on the branch `claude/look-kit`. Since then they are
edited here: do not copy them over again. `index.js` names the models in use, `index.d.ts` gives them types, `view/lit.js`
and `view/fx.js` stand in for the showroom's light and effects. Which model stands for which def id, and how the game's
state reads in a model's words, is in `../kit/`.

## Installing a chosen shape

The director chooses shapes on the picking page (branch `pick-stage`, `candidates/<object>/<round>/<number>.js`). So far
in the game: turret, mortar, heart (generator), combat rack, bed, hospital bed, stove, workbench, research bench,
material and freezer rack, the three crops, smelter, refinery, collector, lever, the rig, the hand drill, and what is dug
outside (rock, ore, shale). What several of them share is a file of its own: `case.js` (racks), `growshelf.js` (crops),
`bedparts.js` (beds), `cabinet.js` (smelter, refinery, collector). For the next one:

1. **The file.** Copy it over the model of today in `kit/`. Import from `./kit.js` instead of `../../kit.js`, drop `name`
   and `idea` (texts of the page), and give `build({ cap = 1 } = {})` its default. A `Rig` for ruins is named `<thing>Wreck`.
2. **What it imports.** If `kit/kit.js` lacks a name, bring it over from `candidates/kit.js`; if a colour slot is missing,
   its line from `candidates/palette.js`.
3. **Its line in `../kit/things.ts`.** `painted: true` (its colours come from the scheme already), the new `height`, and in
   `say` the words its `pose` reads. `made` and `posed` that corrected the old model go. What the stage says to it is in
   `tools/pick/stage.js` there: take over factors, such as the 1.3 on the heart's glow.
4. **Places on its body** that something else uses. A number the file knows is exported by the file, not written twice:
   guns `PLAN` (flame, casings, searchlight, the mouth of the mortar); beds `LIE`; racks `shelves`; the heart `EYE_AT` and `PILLARS`.
   A turned thing has its front to the right.
5. **A word the game does not say yet**: a field in `KitState` with its rest in `rest()`, filled in `../world.ts` and eased
   there with `slide`, as the boxes of the combat rack are. Rules are never touched for it.
6. **A thing without a model so far** also needs its export in `index.js`, its type in `index.d.ts` and its def id in
   `../kit/index.ts`.
7. **Check.** Its triangle limit goes into "keep to their triangles" in `../look.test.ts`. Then `npm run check`, a look at it
   by day, in a night raid and in the dark era, and `tools/flash-check.mjs` if anything on it shines or moves fast.

Broken things are used by nobody [director 2026-12-23]: a wreck (`hurt`, from stage 5) needs no picture of somebody in it.

## Waiting for the rules

These shapes are installed, but the rules here do not know the things yet. As soon as an object has the def id, it is
drawn; what else each of them needs:

- Whatever breaks: stage 5 instead of 0 in the call of `shape` in `World.furniture`; every shape here has its wreck.
- `hospital` (1x2): `bed: true` in the config, as every bed, so that the patient lies in it and under the blanket.
- `refinery` (1x2, reads the item it makes), `lever` (1x1, follows `leverDown` by itself): nothing.
- `stove`, `workbench`, `research`: nothing, whether the rules have them 2x1 or 1x2 (`wide` in `../kit/things.ts`).
- `freezerRack`: `state.off` when it has no power and `state.warm` = how far it has thawed, 0 to 1, in `World.furniture`.
- `mushroom`, `potato`, `fiberwood`: crops are no objects, so `World` needs a loop of its own that puts them on their
  tiles with `state.grow` (0 to 1) and for potatoes `state.wither` and `state.off`.
- Racks at a click: `show.lids.clicked` = the id of the rack, or -1. All that touch it open with it; the list of goods is
  for `racksTouching` in `../../racks.ts`, which names the same racks.
- The mining outside is in `../outside.ts`: somebody fills a `Yard` for each picture (`World.yard`), or calls one function
  for each thing. `node tools/build.mjs outside` makes a page with all of it.
  - The rig (`rig`, def id `rig`): the middle of its place on the edge of the hull and the way out, how far it is let down
    (as the anchors are), `pumped`, which grows by its pace each second, whether it works and whether it has power.
  - Rock, ore, shale (`ground`, def ids `tallRock`, `oreVein`, `field`): the tile, its column on the endless ground, the
    share that is left, its eight neighbours (`joinsOf`), whether it is marked. `tallRock` still has the shape of before in
    `../kit/index.ts`; `rock` in `../kit/things.ts` takes its place, and `../kit/rock.ts` goes.
  - An otter that digs: put it where `digsFrom` says, draw it at the time `steady`, then call `tool`; `tool` also hangs the
    drill on the back of one that walks. All this is in `World.mining`.
  - `lamps`: the weak lamps at night over the rig and over everyone who digs.
