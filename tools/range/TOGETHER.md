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
| Thermite | `fx/thermite.ts`, `iron.ts`, `roots.ts`, `soaks.ts`, `embers.ts`, its model, `packs/thermite.ts`, sheets `baked/thermite/` |
| Beam | `light/*`, `packs/light.ts`, `fx/bleach.ts`, `glare.ts`, `shaft.ts`, `melt.ts`, `gl/whiteCloud.ts`, sheets `baked/light/` |
| Railgun | `rail/*`, sheets `baked/rail/` |
| Pulse | `fx/pulse.ts`, `models/kit/pulse.*`, `packs/pulse.ts` |

The sheets lie on the branches `claude/weapons-*-files` and go to `tools/range/baked/`, which git ignores.
