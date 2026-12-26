# Six weapons on one range: how they were joined

For looking only. No rule of the game is in it and none was changed. Without weapons on trial the game draws as before, with one exception:
**seen from near (less than 14 to 20 tiles from top to bottom), or with reduced flashing, the flame turret's jet burns more evenly**, and with
reduced flashing slower (ce7ae3a, `EVEN` in `flames.ts`): a mend against flashes, which costs up to four times the reads of its sheet. The
guard against flashes and the shake rule of a quarter are off in the game; whether it gets them is for the director. Taken from the trunk
`claude/build-3-play-notes` (3364de0), with rockets fbb30b2, autocannon 32bbbd8, thermite ae452bd, beam a4d81fa, railgun
2cc0461 and pulse 6fa870c. **Now in it** (2026-12-26, picture 7): rockets round 12 with the final body 5-3 (c2a2bfb, two by
three tiles), autocannon 6 (7e91b9f), thermite with body 4-1 (a9b5170, confirmed by the director) on round 6 of the common ground
(05a65a3), beam 7 (5bf1c01 and its mend bb5b638, sheets `baked/light-07/` of its files branch, put into `baked/light/`), railgun 3 (44116aa), pulse 7-1 (eee97ad, it acts on
monsters and the air only; not yet confirmed by the director). With the checks (61a9292) and the wind
(9627c67).

Of the autocannon only its own commits were taken: its branch also holds file 14 of the game, which is not in the trunk yet, and the
new strike of the game's ordinary turrets (9f4ce7a), which would be seen in the game.

**Whoever merges the branch of a weapon: never bring its pictures and films (`docs/art/`) into the trunk.** They stay in its branch.

Rounds 6 of beam and pulse were in this branch for a short time and were taken out again by hand (the director had turned them
down). Git counts them as merged and as undone here, so a later round of these two must not come in by a plain merge: what it still
shares with round 6 would be missing without a conflict. Take the weapon's own files (table below) whole from its branch, then add
the lines of the joining (`smokes`, `lies`, `shaft`, `firm`), and compare the weapon alone. Beam 7 and pulse 7-1 have come in that way.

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
| Pulse | `fx/pulse.ts`, `fx/press.ts`, `models/kit/pulse.*`, `packs/pulse.ts`; who stands still is told by `held` in `show.ts` and drawn by `models/kit/monster.js` |

The sheets lie on the branches `claude/weapons-*-files` and go to `tools/range/baked/`, which git ignores.
`tools/range/sheets.json` names the branch and folder of each and a number for its contents; the build stops when a folder holds other ones.
After fetching a new round (empty the folder first): `node tools/build.mjs together --take-sheets`, and commit the list. Then count again.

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

Again after the rounds named at the top, with everything below in place, one to three moments each; worst moment by night / by day:
rockets 0.15 / 0.16 (body 5; body 5-3 below), autocannon 0.00 / 0.00, pulse 7-1 0.00 / 0.00, beam 0.04 / 0.03, railgun 0.29 / 0.49 (the trail of the slug lies a
little under its own dust), thermite 0.29 / 0.18 (its flash smoke meets the ceiling). A part of it is, for rockets, pulse and
railgun, the fuel window of the stove, which the trunk has made dull since those branches left it. In the joined range the front of
the slug only makes the crowd stagger; the railgun's own range also throws them over. Wait until all sheets are unpacked before the
first picture (`range.ready()` after `range.start()`, which mounts the weapon anew; `bakedMB` does not count its sheets): a missing
fireball was taken for a difference three times.

Rockets with body 5-3 against c2a2bfb, by night and by day, 1.4 to 6 s: 0.13 to 0.17 where both pages draw the fireballs in the same
order, 0.65 at most where they do not. That order is the one in which the sheets finish unpacking, in the weapon's own branch, too.


## What is shared among weapons that fire together

- **Great flashes** (`src/ui/look/sharing.ts`): one budget, `FLASHES` in `fx.ts`. A light that would be a great flash when the
  budget is spent is held down until it is over; the hit, its fire and its smoke stay. Around the beam's strike (0.2 s before to
  0.8 s after) the budget is the beam's alone.
- **Light of two weapons at one place** adds like the sides of a right angle, not like a sum. One weapon alone is untouched.
- **Lines of light**: the strongest eight. **Lamp with shadows**: stays with one weapon and does not jump.
- **Smoke, sparks and scraps** of `strokes.ts`: when their pool is tight, the small and faint go first, softly (`gl/crowding.ts`).

`pictures/six-together-0.jpg`: all six, by night and by day, before the weapons act on each other (thermite round 9, pulse round 3).

## Weapons that act on each other (order of ops, 2026-12-26)

No code for pairs of weapons: each writes into a few common parts and reads from them. Order: height, light, wind (all done).
The ground is the thermite session's, scenes and limits are the checks session's.

**Height and thickness: one map of the smoke** (`src/ui/look/gl/veil.ts`). Sorting draw calls cannot do it: a cloud is one
draw call of many pieces, and its foot lies below what its head hides. So before the picture is drawn, all that smokes is
drawn once into a small map (a quarter of the size, an eighth in light quality): how thick the smoke is at each place, and
how high its middle lies. The same shaders do it, with thickness instead of colour.
  - what smokes: `smokes(mesh, { at, y, low, late, own })` after the mesh is made, once. No other change to its shader.
  - what is white-hot and is drawn over the clouds: `underSmoke(material, height, light, middle)`; smoke of others above it dims and
    reddens it, it glows a little wider there, and only a thick core (2.2 to 4) hides it
  - a light from the sky: `shaft(x, z, radius, strength)` in `light()`; it tears a ragged hole with a bright rim into all smoke but its own
  - ceiling: beyond a thickness of 3 (95 %) the lower clouds give way to the upper ones, and all together stay under 4.4
Proof, each weapon alone, before and after, held clock, night: rockets, autocannon, pulse, rail and beam differ by 0.18 of 255
in the middle at most; thermite by 0.36 at 2.4 s, where its own flash smoke is thicker than the ceiling. No difference to the eye.

**Light: the strongest four of the moment light everybody's smoke** (`greats` in `gl/veil.ts`; two in light quality). Whoever
asks the common lamps for a light (`rig.flash`, `rig.blast`, `rig.line`) takes part, without another call. Those of one weapon
within 5 tiles count as one; those higher than 10 tiles are light of the sky and do not count. Its light falls off with
the square of the distance, and after 6 tiles once more. Clouds take the light on the
side that faces it, by their own baked shading; thin smoke takes it evenly. A weapon's own smoke is left out: its maker has
lit it already. For that each weapon gets a scene of its own within `stage.scene` and `stage.over` (`fx.ts`, `invite`).
Lights are counted after the limit for flashes, so a flash that was held back is held back here, too.
Proof as above: a weapon alone gives the same numbers to the last digit, with this light and without.

`pictures/six-together-1.jpg`: number 0 beside number 1 (the rounds named at the top, height, light, common ground), night and day.

**What lies on the ground but is drawn over the picture** (molten iron): `lies(material)`. Low smoke that was drawn with the world
stands above it. `quiet` in `smokes` is for smoke that should give way to the clouds of others but hides no sparks of its own weapon.

**Ground**: `stage.soil` (`fx/soil.ts`, by the thermite session). Craters, melted lines and burnt places are written into it by
whoever makes them; whatever lies there gives way to what came later.
`pictures/six-together-2.jpg`: number 1 beside number 2: railgun 3, round 3 of the ground, sparks through smoke, light that falls off sooner.
`pictures/six-together-3.jpg`: number 2 beside number 3: beam 7, rockets 12 with body 5, autocannon 6, thermite body 4-1.
`pictures/six-together-4.jpg`: number 3 beside number 4: rockets with body 5-3, which is lifted before it fires and so fires 0.75 s
later, pulse 7-1, a firm base.
`pictures/six-together-6.jpg`: number 4 beside number 6: ground 6, the beam's mend, the guard against flashes. (In number 5 the guard
made the beam grey; that is mended, but for its tip in the first 0.2 to 0.3 s.)
`pictures/six-together-7.jpg`: number 6 beside number 7: the wind.
`pictures/lineup-1.jpg`: all guns but the beam in one row, at rest and awake, at the game's size and blurred (`tools/range/lineup.mjs`).

**A base does not bend** (`src/ui/look/gl/firm.ts`, order of ops). Whoever shows the picture beneath it a little beside its place
(bent air, rings, the beam's fronts, the pulse, the haze of the rockets, the slug's bow) hands its material to `firm(material)`,
once, before `smokes`. Then nothing is moved where the base lies, floor or top of a wall, and nobody beside it gets a piece of it.
It works for a base of any shape. The shimmer over the whole picture in `gl/post.ts` belongs to the game and is as it was.

**Lamps of the base** (`Guest.dim`, `Guest.sag`): of several weapons that dim them the darkest wish wins.

**The smoke of others beside the beam is not whiter than the beam's own dust** (asked by the ops session, found by the wind session): the
bright edge round a `shaft` in `gl/veil.ts` is warm and 0.32 strong instead of white and 0.8 [Claude, for testing]. Seen in B by night and
with all six by day, high quality.

**Wind: every great blow shoves the smoke, dust and sparks of all others** (`src/ui/look/gl/wind.ts`). A weapon writes its blows in
`light()`, as with `shaft`; whatever floats reads them. Nobody knows whose smoke it moves or whose blow moved it. Four kinds:

| call | who | what the smoke of others does |
|---|---|---|
| `wind.burst(owner, x, z, wide, age)` | rockets, mortar, the beam at its landing and with each surge of its light, the burst of the thermite gun (weak) | gives way outward, a little late farther off, swings a little too far, turns in eddies, comes back within 1 to 6.5 s |
| `wind.blows(...)` | the autocannon while it fires | a gentle push before the mouth, without a front |
| `wind.slit(owner, from, to, half, age, speed)` | railgun | a clean cut that runs along with the slug and closes unevenly within 0.3 to 2.7 s |
| `wind.press(owner, x, z, radius, pull, flat)` | pulse, from its own times | is drawn in, then lies flat until it ends; it is never pushed away |

  - a cloud keeps its volume: what lay r tiles off lies at the root of r2 + a2 afterwards. Nothing is deleted, only a cut is empty
  - a weapon's own smoke never feels its own blows, for its maker has drawn them. So `fx/push.ts` stays, for the rockets' own smoke only
  - a baked cloud looks back where its smoke came from (`WIND_BACK`, `windBox`), and so do the smoke over burning iron, the railgun's trail
    and the dust of its bow wave; puffs, trails, veils, sparks and embers are moved in the vertex shader (`WIND_ON`); the rockets' haze gets a jolt in its map of the air. New smoke: `feels(mesh)` once, and one of the two
  - a cloud is stretched, never folded over itself (that looks like stirred paint): unevenness stays small beside its own length
  - a cloud's rectangle grows only towards where it is shoved (`windBox`). To grow it on all sides doubled the cost of drawing it
  - not moved: marks on the ground, monsters, the base, lights, muzzle fire, ribbons of light, the dust motes in the lamps, the shadows that
    smoke throws, and the root of a flame (only what streams off it)
  - at most 20 blows at once, 4 for one cloud; the weakest fade first. Light quality: 8 and 2, without eddies
  - the game itself carries none of it: without weapons on trial no shader is changed
Cost, all six, 1680x1050, four runs in turn with the state before (8412c3a) on one computer, middle / worst hundredth: high 2.5 to 3.0 /
7.8 to 9.7 ms, before 2.7 to 2.8 / 7.7 to 8.8; light quality 2.5 to 3.3 / 6.2 to 7.0, before 2.5 to 3.1 / 6.5 to 7.1. So the middle keeps
its limit of 3 ms, and the worst hundredth is over its limit of 6 ms with the wind and without. Asking the wind takes less than 0.1 ms of a
picture (40 questions at most). No shader is built in play. Drawing without a graphics card, at its dearest of three moments: 2.05 s
instead of 1.67, light quality 0.58 instead of 0.53; what a player's card needs for it is not measured.
Proof as above, day and night, mean difference of 255 at the worst of three or four moments: autocannon 0.001, thermite 0.021, pulse 0.016,
rail 0.003, beam 0.010, rockets 0.09. What differs is the dust round the monsters' feet: it is nobody's own, so every blow moves it.
Mind with the rockets: which of their sheets of smoke lies on top follows from which was loaded first, so two loads of the same page can
differ by 0.24. It was so before the wind; compare only pairs with the same order.

Numbers to judge by eye, all [Claude, for testing]: `VEIL.thick`, `HOT`, `GREAT.falls`, `GREAT.sides`, `GREAT.thin`, the rim of the hole;
`WIND`, and beside each weapon how far it shoves: `AIR.shoves`, `MORTAR_AIR`, `THRUSTS`, `SLIT`, `BREATH`, `BURST.shoves`, `AFTER`.

## Five scenes, counted, and the limits for the whole picture

```bash
node tools/build.mjs together
node tools/range/five.mjs [--against=<older page>]      # sheets of the five scenes, by night and by day, in a few minutes
node tools/range/count.mjs [--open] [--calm]            # flashes, brightness, white, the monsters' eyes; --open = without the guard
node tools/range/cost-together.mjs --scenes=a,b,c,d,e   # script time, draw calls, memory
node tools/range/clip.mjs --scenes=c,d --against=<page> # clips side by side (ffmpeg)
```
`dist/together.html` is one file: it opens by a double click, plays the scenes and measures the speed on that computer.

- **Weapons on trial live only in pictures that are drawn.** Whoever skips pictures (`film(dt, true)`, `bench.dry = true`) sees them wrong;
  `bench.dry = 'picture'` leaves out only what goes to the window. The guard against flashes does not look at such a picture; it knows
  only what is drawn, so draw the last 1.2 seconds before a still (every second or third step is enough).
- **Flashes** (`src/ui/look/gl/guard.ts`, numbers in `src/ui/look/limits.ts`): the guard looks at the finished picture, whatever fires. A first
  flash and a blow pass whole; what flashes again in the same area within a second follows only slowly. A weapon need not do
  anything for it. Whoever calls `stage.hold` (0.2 s before the strike) may strike once whatever was there
  before. It cannot help against edges that jump because the camera shakes. Known gaps: it forgets while the camera is moved or zoomed
  (`watch` in `post.ts`), and during a `hold` it lets the light of others grow as well.
- **Shaking** (`jolt.ts`, `joint`): the strongest whole, a quarter of the rest (in the game itself the strongest only), never beyond `JOLT.most`. A weapon says `quake(k)` for itself only.
- **Particles**: the common pools (`gl/crowding.ts`).

## For later

- The first picture with all weapons takes about 290 ms (measured by the great-base session): `fx.prepare` builds the shaders of all
  weapons in one go. When the great weapons go into the game, build a few in each picture, or while the start screen stands.
- Cost with old marks on the ground (`cost-together.mjs --scenes=all --after=26`, no graphics card, our script alone, high, middle /
  99 % / worst): 2.6 / 3.8 / 5.8 ms with ground 6 and the guard, 2.6 / 4.1 / 5.8 before them. Without old marks 2.7 / 6.5 / 8.3.
