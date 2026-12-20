# Look development v0 (mockups, not game code)

One target frame, built three ways, to choose an art direction and a renderer for Night Machine.
Nothing here is imported by the game. Everything is drawn in code: no downloaded images, fonts or models.

## Run it

```bash
cd lookdev && npm install && npm run serve
```

Then open `http://localhost:5178/a/`, `/b/` or `/c/`. The buttons at the top switch scenes.

Screenshots: `node tools/shots.mjs <a|b|c> <tag> [scene,scene|all] [patchJSON]` writes `screens/<a|b|c>/<tag>/<scene>.png`
(1280×720 at device scale 2 by default; `DSF=1` for quick checks). Lever GIF: `node tools/gif.mjs <a|b|c>`.

## The three approaches

| | What it is | Light |
|---|---|---|
| **A** | Pixel art, 16 px tiles, drawn at 640×360 and scaled up without smoothing | Shared 2D light, hard bands with ordered dithering |
| **B** | Smooth 2D shapes, extreme contrast, film grain, vignette, bloom | Same shared 2D light, soft edges, light haze in the air |
| **C** | Low-poly 3D (three.js), camera tilted 20° | Real lights and shadows, bloom, grain |

- A and B share `shared/light2d.js`. Each light gets a sight polygon by casting rays against wall and closed-door edges, and the polygon is then filled with a falloff.
- Light blocking follows the same rule as sight in the game config: walls and closed doors block, open doors do not.
- C uses its own lights, with the 3D models in `c/models.js`.

## Scenes (`shared/scene.js`)

1. Overcast day, peacetime, driving.
2. Lever before / after (night). The alarm sounds, the lever goes down, the room lights go off, the generator flares and the turrets wake.
3. Night raid, anchored.
4. Wall breach during a chase.
5. Dark era:
   - driving;
   - searchlight eaten by the dark;
   - swallowed: before / after.

Extras (top-bar buttons):
- the other searchlight color;
- a wide base (4–6 rooms);
- two **vision-off tests**. In these, black covers whatever no otter and no turret can see. Turrets see from anywhere in their own tile. Walls and closed doors block sight, and light plays no part.

## Principles taken from the references (no copying)

- **Light is the only safe ground.** The playable space is the pool of light; everything outside it is near-black, so the edge of the light is where tension lives.
- **Three tiers of value.** Warm interior → cold beams → black outside. Warm vs cold carries "home vs threat" before any detail is read.
- **Light has a shape.** Beams are cones with soft edges and visible haze, and shadows are cast from them. A breach reads as light pouring *out* and dark creeping *in*.
- **Unseen means black.** It is not dimmed and not fogged. This is used only in the vision-off test.
- **Grain and vignette** add grit and pull the eye to the centre. They are kept light inside lit rooms.
- **Cute characters inside a hostile world.** The otters are round and warm-colored. The monsters are dark, solid and many-legged, and are read mostly by silhouette and the light they block.

## What the mockup fakes

- Hand-placed scenes. There is no simulation, no animation (except the lever GIF), and no sound.
- The searchlights, otter firing spots and vision blocking are undecided rules, shown as looks only.
- The 3D light shafts are flat additive meshes. Volumetric light is faked.
- In the 3D version, the dark era is a black sheet with a hole cut in it.

## Results (v0)

Scored by an independent reviewer from the screenshots only. Rubric:
- readability 25
- light and color-temperature contrast 25
- horror tone 20
- otter harmony 15
- breach light leak 15

Any rule break or near-copy fails, whatever the score. Up to five fix rounds were allowed per approach, with a pass mark of 85. No approach reached 85. Each approach's final version was kept.

| Round | A | B | C |
|---|---|---|---|
| 1 | 66 | 62 | 61 |
| 2 | 74 | 73 (fail: ring-shaped monsters read as ghosts) | 76 |
| 3 | 66 | 73 | 69 |
| 4 | 73 | 75 | 76 |
| 5 | 73 | 73 | 78 |
| **Final side-by-side** | **75** | **83** | **79** |

Winner of the side-by-side: **B**. It reads fastest and the otters look most like otters. The lever switch also shows on screen as orange power lines running out to the turrets.

## Files

- `screens/<a|b|c>/final/`: the 9 scenes for each approach (1280×720 at device scale 2).
- `screens/compare.png`: 3 approaches × 6 scenes.
- `screens/b/lever.gif`: the lever switch for the winner.
- `screens/b/extras/`:
  - warm searchlights (`raidWarm`);
  - wide base raid (`raidWide`);
  - vision-off raid and breach (`fogRaid`, `fogBreach`);
  - serious otters (`seriousDay`, `seriousRaid`).
