# Models

`kit/`, `core/rng.js` and `view/dims.js` came from `look-kit/src/` on the branch `claude/look-kit`. Since then they are
edited here: do not copy them over again. `index.js` names the models in use, `index.d.ts` gives them types, `view/lit.js`
and `view/fx.js` stand in for the showroom's light and effects. Which model stands for which def id, and how the game's
state reads in a model's words, is in `../kit/`.

## Installing a chosen shape

The director chooses shapes on the picking page (branch `pick-stage`, `candidates/<object>/<round>/<number>.js`). So far in
the game: `kit/turret.js`, `kit/heart.js`, `kit/combatrack.js`. For the next one:

1. **The file.** Copy it over the model of today in `kit/`. Import from `./kit.js` instead of `../../kit.js`, drop `name`
   and `idea` (texts of the page), and give `build({ cap = 1 } = {})` its default. A `Rig` for ruins is named `<thing>Wreck`.
2. **What it imports.** If `kit/kit.js` lacks a name, bring it over from `candidates/kit.js`; if a colour slot is missing,
   its line from `candidates/palette.js`.
3. **Its line in `../kit/things.ts`.** `painted: true` (its colours come from the scheme already), the new `height`, and in
   `say` the words its `pose` reads. `made` and `posed` that corrected the old model go. What the stage says to it is in
   `tools/pick/stage.js` there: take over factors, such as the 1.3 on the heart's glow.
4. **Places on its body** that something else uses. A number the file knows is exported by the file, not written twice:
   guns `PLAN` (flame, casings, searchlight); beds `LIE`; racks `SHELF` and `shelves`; devices `tray`; the heart `EYE_AT`
   and `PILLARS`. A turned thing has its front to the right.
5. **A word the game does not say yet** (a rack that opens, a lid): a field in `KitState` with its rest in `rest()`, filled
   in `../world.ts` and eased there with `slide`, as the boxes of the combat rack are. Rules are never touched for it.
6. **A thing without a model so far** also needs its export in `index.js`, its type in `index.d.ts` and its def id in
   `../kit/index.ts`.
7. **Check.** Its triangle limit goes into "keep to their triangles" in `../look.test.ts`. Then `npm run check`, a look at it
   by day, in a night raid and in the dark era, and `tools/flash-check.mjs` if anything on it shines or moves fast.

With the mortar, `bigLight` and `gunLight` in `../kit/things.ts` have no user left and go as well.
