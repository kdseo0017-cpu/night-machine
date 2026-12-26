# Six weapons on one range: how they were joined

For looking only. No rule of the game is in it and none was changed; nothing here is in the game. Taken from the trunk
`claude/build-3-play-notes` (3364de0), with rockets fbb30b2, autocannon 32bbbd8, thermite ae452bd, beam a4d81fa, railgun
2cc0461 and pulse 6fa870c. **Now in it** (2026-12-26): rockets round 11 (5ac5231), autocannon 3 (75e18dd), thermite 9 with the
common ground (65e5dc1), beam 5 (b8161d8), railgun 2 (2cc0461), pulse 5 (256b267).

## Which version of each shared file

| File | Taken | Why |
|---|---|---|
| `fx.ts` (what a weapon may do in the picture) | written anew | The two families had two lists. One list now knows the words of both, so that a weapon's own files come in as they are. |
| `painter.ts` | trunk + both | Several guests side by side; `dismiss()` sends them away. The dazzled eye, sinking lamps and shimmer of all of them add up. |
| `fx/plumes`, `trails`, `scars`, `rockets`, `ring`, `gl/fire`, `stamp`, `kit.js` | rockets | The other two have older copies. `ring` also takes the order thermite asks for. |
| `gl/clouds.ts` | trunk + rockets; the beam's shader is `gl/whiteCloud.ts` | The rockets write their own shader by changing lines of this one, and the beam had changed the same lines: their smoke failed. Two shaders, and no other cloud pays for the white one. |
| `gl/baked.ts` | trunk + beam (`lean`, `tall`) + rockets | They add different things. |
| `jolt.ts` | beam (`quake`, `strike`) + rockets (a blow of any size) | They add different things. |
| `lights.ts`, `gl/lit.ts`, `gl/lean.ts` | beam (lights as long as a line) | Only this family changed them. |
| `gl/sprites.ts` | beam (lit by lines) + thermite (molten lumps) | They add different things. |
| `gl/post.ts`, `gl/bend.ts`, `flames.ts` | thermite | Only it changed them. The mending of the blending (claude/bugs) comes in from the trunk. |
| `fx/ribbon.ts` | beam + the pulse's `mesh` | The railgun has the older copy. |
| `fx/melt.ts` | beam; the thermite gun's is `fx/iron.ts` | Two different files had one name. |
| `light/great.ts`, `light/guns.js` | beam | The railgun has a gun of its own in `rail/`. |
| `arena.ts`, `forms.ts`, `pack.ts`, `flash-check.mjs` | all together | They add different things. |

## A new round of one weapon

Replace its own files and its sheets; nothing else.

| Weapon | Its own files |
|---|---|
| Rockets | `fx/rockets.ts`, `models/kit/rockets.*`, `packs/fire.ts`, sheets `baked/fire/` |
| Autocannon | `fx/autocannon.ts`, `models/kit/autocannon.*`, `packs/autocannon.ts` |
| Thermite | (its body in the moments of a shot, and beside the other great guns: `tools/range/bodies.mjs`) `fx/thermite.ts`, `iron.ts`, `roots.ts`, `soaks.ts`, `embers.ts`, its model, `packs/thermite.ts`, sheets `baked/thermite/` |
| Beam | `light/*`, `packs/light.ts`, `fx/bleach.ts`, `glare.ts`, `shaft.ts`, `melt.ts`, `gl/whiteCloud.ts`, sheets `baked/light/` |
| Railgun | `rail/*`, sheets `baked/rail/` |
| Pulse | `fx/pulse.ts`, `models/kit/pulse.*`, `packs/pulse.ts` |

The sheets lie on the branches `claude/weapons-*-files` and go to `tools/range/baked/`, which git ignores.

## How a new round of a weapon comes in

`git merge` its branch. Its own files are taken over whole; where it touched a shared part, only the lines that differ meet.
Lines that the joining put into a weapon's own file, and that must stay: `thermite.ts` imports `./iron` (not `./melt`) and
gives `Rings` its own `FRONT`; `fire.ts` one type. After it: `node tools/build.mjs together`, and the proof below for that weapon.

## Proof that each looks as in its own branch (2026-12-26)

Both pages, that of the branch (with the trunk merged in) and that of the joined parts, played with the clock and chance
held (`tools/look-rig.mjs`): 200 monsters, high, 960x600, day and night, two to four moments each. Difference of all pixels, of 255:

| Weapon | Mean, worst moment | What differs |
|---|---|---|
| Rockets, autocannon, pulse (rounds of 414b982) | 0.000 | nothing (one pixel in a million by 1 to 3) |
| Railgun | 0.034 | single scraps of stone |
| Beam | 0.096 | where a few of the driven monsters and scraps lie |
| Thermite (round 8) | 0.288 | the floor of the range under the gun is wall now, so an otter stands one tile aside and the lamp falls differently; the weapon itself does not differ |

Again after the rounds named at the top, with everything below in place, by night only, one to three moments each: rockets 0.12,
autocannon 0.09, pulse 0.07 (all three: otters that stand elsewhere, and the fuel window of the stove, which the trunk has made dull
since those branches left it), rail 0.05, beam 0.37 at 8 s (single scraps and monsters), thermite 0.44 at 2.4 s (its flash smoke
meets the ceiling). By day this has not been compared.

Whether a new round of one weapon leaves the others alone: build this page before and after it, then
`node tools/range/same.mjs <before.html> <after.html> --scenes=<the others>`.

## What is shared among weapons that fire together

- **Great flashes** (`src/ui/look/sharing.ts`): one budget, `FLASHES` in `fx.ts`. A light that would be a great flash when the
  budget is spent is held down until it is over; the hit, its fire and its smoke stay. Around the beam's strike (0.2 s before to
  0.8 s after) the budget is the beam's alone.
- **Light of two weapons at one place** adds like the sides of a right angle, not like a sum. One weapon alone is untouched.
- **Lines of light**: the strongest eight. **Lamp with shadows**: stays with one weapon and does not jump.
- **Smoke, sparks and scraps** of `strokes.ts`: when their pool is tight, the small and faint go first, softly (`gl/crowding.ts`).

`pictures/six-together-0.jpg`: all six, by night and by day, before the weapons act on each other (thermite round 9, pulse round 3).

## Weapons that act on each other (order of ops, 2026-12-26)

No code for pairs of weapons: each writes into a few common parts and reads from them. Order: height (done), light (done), wind.
The ground is the thermite session's, scenes and limits are the checks session's.

**Height and thickness: one map of the smoke** (`src/ui/look/gl/veil.ts`). Sorting draw calls cannot do it: a cloud is one
draw call of many pieces, and its foot lies below what its head hides. So before the picture is drawn, all that smokes is
drawn once into a small map (a quarter of the size, an eighth in light quality): how thick the smoke is at each place, and
how high its middle lies. The same shaders do it, with thickness instead of colour.
  - what smokes: `smokes(mesh, { at, y, low, late, own })` after the mesh is made, once. No other change to its shader.
  - what shines and is drawn over the clouds: `underSmoke(material, height, light)`; smoke of others above it hides it
  - a light from the sky: `shaft(x, z, radius, strength)` in `light()`; it tears a ragged hole with a bright rim into all smoke but its own
  - ceiling: beyond a thickness of 3 (95 %) the lower clouds give way to the upper ones, and all together stay under 4.4
Proof, each weapon alone, before and after, held clock, night: rockets, autocannon, pulse, rail and beam differ by 0.18 of 255
in the middle at most; thermite by 0.36 at 2.4 s, where its own flash smoke is thicker than the ceiling. No difference to the eye.

**Light: the strongest four of the moment light everybody's smoke** (`greats` in `gl/veil.ts`; two in light quality). Whoever
asks the common lamps for a light (`rig.flash`, `rig.blast`, `rig.line`) takes part, without another call. Those of one weapon
within 5 tiles count as one; those higher than 10 tiles are light of the sky and do not count. Clouds take the light on the
side that faces it, by their own baked shading; thin smoke takes it evenly. A weapon's own smoke is left out: its maker has
lit it already. For that each weapon gets a scene of its own within `stage.scene` and `stage.over` (`fx.ts`, `invite`).
Lights are counted after the limit for flashes, so a flash that was held back is held back here, too.
Proof as above: a weapon alone gives the same numbers to the last digit, with this light and without.

`pictures/six-together-1.jpg`: number 0 beside number 1 (the rounds named at the top, height, light, common ground), night and day.

**What lies on the ground but is drawn over the picture** (molten iron): `lies(material)`. Low smoke that was drawn with the world
stands above it. `quiet` in `smokes` is for smoke that should give way to the clouds of others but hides no sparks of its own weapon.

**Ground**: `stage.soil` (`fx/soil.ts`, by the thermite session). Craters, melted lines and burnt places are written into it by
whoever makes them; whatever lies there gives way to what came later.

Numbers to judge by eye, all [Claude, for testing]: `VEIL.thick`, `GREAT.sides`, `GREAT.thin`, the rim of the hole.
