# Six weapons on one range: how they were joined

For looking only. No rule of the game is in it and none was changed; nothing here is in the game. Taken from the trunk
`claude/build-3-play-notes` (3364de0), with rockets fbb30b2, autocannon 32bbbd8, thermite ae452bd, beam a4d81fa, railgun
2cc0461 and pulse 6fa870c.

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
| Thermite | 0.288 | the floor of the range under the gun is wall now, so an otter stands one tile aside and the lamp falls differently; the weapon itself does not differ |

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

## Next: weapons that act on each other (order of ops, 2026-12-26)

No code for pairs of weapons: each writes into a few common parts and reads from them. Order: height, light, wind, ceiling for smoke.
The ground is the thermite session's, scenes and limits are the checks session's.

**Height and thickness: one map of the smoke** (`gl/veil.ts`). Sorting draw calls cannot do it: a cloud is one draw call
of many pieces, and its foot lies below what its head hides. So before the picture is drawn, all that smokes is drawn once
into a small map (a quarter of the size) that keeps, for each place of the picture, how thick the smoke is in all and at
which height its middle lies. It takes no new shaders: the same ones write thickness instead of colour when `uVeil` is on.
Whoever is drawn later asks the map with its own height: `nmOver(height)` = what is left of a light that has to come up
through the smoke above it.
  - sparks, glows, embers, tracers: dimmed by the smoke above them, untouched above it
  - fire inside smoke: seen through what lies over it, and it lights the smoke by its lamp as before
  - a light from the sky (`uBeam`: foot, radius, strength): smoke within it thins out to a hole with a bright rim
  - ceiling: where all smoke together is thicker than the ceiling, each cloud gives up its share, and eyes shine through
A picture without smoke skips the map. In light quality the map is an eighth of the size.
