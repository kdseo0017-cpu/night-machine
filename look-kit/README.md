# Look kit: everything that stands, walks and crawls in the base

Models and motions for the MVP in the look of look-dev round 7, made in code (no textures, fonts, sounds or packs from
elsewhere). `src/kit/` is the part meant for the game; the rest is the stage and the director's page. Pictures: `sheets/`.

```bash
npm ci
npm run build                          # -> dist/index.html, one file, opens without a server
node tools/shoot.mjs --out=DIR "scene=home&t=20=name" ...   # frozen pictures;  tools/show.mjs: showroom entries, fast
node tools/check.mjs                   # budget, errors, outside requests, buttons;  tools/flashcheck.mjs: flashes
node tools/report.mjs / tools/cost.mjs "scene=raid&t=16"    # what one thing costs / where a scene's triangles go
```

## Using a thing

```js
import { KIT } from './kit/index.js';
const drills = KIT.drill.build({ cap: 4 });          // one Object3D = ONE draw call for all copies; grows by itself
scene.add(drills);
drills.begin();                                      // every frame
for (const d of list) KIT.drill.pose(drills, d, time);   // d = plain values, for example { x: 4, z: 7, mode: 'work' }
drills.end();
for (const d of list) KIT.drill.air?.(fx, d, time);  // optional smoke, sparks, muzzle flames (view/fx.js or a stand-in)
```

- One unit = one tile; `x, z` = the middle of the footprint on the map (z runs down the picture), `y` = what it stands on.
  `yaw` turns a thing; at yaw 0 its front faces +z (down the picture). Angles `face` and `aim`: 0 = +x, a quarter turn = +z.
- `pose` is a pure function of state and time: any moment can be drawn on its own, nothing is remembered between frames.
- A single copy needs no begin/end: `pose(object, state, time)` alone. `src/stage/props.js` does the loop for a whole scene.
- Same language on every device: `mode: 'idle' | 'work' | 'nopower'`, `hurt: 0 | 1`. Lamp: dim warm = idle, green = working,
  slow red pulse = no power, amber blink = damaged. Every module lists ready states in `states`.
- Material and light come from `kitMaterial` in `kit/rig.js` (round 7's room light map). `kitMaterial.make` can be replaced
  before the first `build`, for a renderer with another light set-up. Shadows use the rig's own depth material.

## The things

| id | tiles | states and options (beyond x, z, yaw, mode, hurt) | triangles | calls |
| --- | --- | --- | ---: | ---: |
| `wall` | 1 x 1 | `hurt` 0..3, 'wreck'; `inner`, `long` (two tiles), `shade`, `turn`; `layout()` finds the blocks of a wall | 28 - 652 | 1 per stage in use, 6 |
| `door` | 1 x 1 | `open` 0..1, `lock` 0..1, `hurt` 0..3, 'wreck' | 600 - 736 | 2 |
| `deck` | 1 x 1 | `room` (hall, kitchen, bedroom, workshop, farm, sick, research, storage, corridor, deck); `edge: 1` = the kerb along the tile's +z side (turn it with `yaw`), `corner: 1` = the post at its +x +z corner | 30 - 180 | 4 |
| `pod` | 1.5 x 3.4 | `travel` tiles driven, `tuck` 0..1; `podAt(x, z, sx, sz)` puts it at a hull corner | 2,920 | 1 |
| `anchor` | - | `side`, `fold` 0..1, `down` 0..1, `lift`; `pod.anchorPhases(0..1)` gives all three | 342 | 1 |
| `collector` | 1 x 1 | no 'nopower' (it draws none), `fill` | 1,090 | 1 |
| `platform` | whole run | **step (c) joined platform** (asked for by the director on 2026-12-23: joins like (a), stands off from the floor like (b)): `build({ cells, isWall })` is one mesh; corners, ends, lone tiles by itself; build again on change | ~230 + 50 a tile, +200 a corner | 1 |
| `walkway` | whole run | **step (a) layer:** `build({ cells, isWall })` is one mesh; corners, ends, gaps by itself; build again on change | ~100 a tile | 1 |
| `step` | 1 x 1 | **step (b) single piece:** the wall lies toward -z at yaw 0 | 240 | 1 |
| `goods` | ~0.4 | `kind` (14), `scale`; `shown(volume)`, `floorSpot(i)`, `rackSpot(i, SHELF)` | 84 - 684 | 1 per kind |
| `rack`, `freezer` | 1 x 1 | the goods in them are `goods` at `rackSpot`; freezer: `warm` | 311, 560 | 1 each |
| `combatRack` | 4 x 1 | `sets` 0..8 or `taken` [8]; `spot(i)` = where otter i stands | 5,320 | 1 |
| `drill` | 1 x 2 | `ore`, `fill`; `WORK` = where the otter stands | 1,227 | 1 |
| `smelter`, `refinery` | 1 x 2 | refinery: `product` 'chemfuel', 'polymer', `WORK` | 1,020, 1,038 | 1 each |
| `stove`, `workbench`, `research` | 2 x 1 | stove: `dish` 0..1; `WORK` | 1,197, 777, 749 | 1 each |
| `bed`, `hospital` | 1 x 2 | `used`, `color`; the sleeper is an otter (act 'sleep') at `LIE` | 451, 738 | 1 each |
| `mushroom`, `potato`, `fiberwood` | 1 x 1 | `grow` 0..1 (stages 0, 1/3, 2/3, 1); potato: `mode`, `wither` 0..1 | 1,799, 1,769, 1,857 | 1 each |
| `heart` | 3 x 3 | `tier` 1, 2; `burn` 0..1.3, `fuel` 0..1 (ten lights and the shale in four bunkers) | 2,341, 3,075 | 1 |
| `lever` | 1 x 1 | `down` 0..1 | 314 | 1 |
| `turret`, `mortar` | 1 x 1 | `aim`, `beam` (turret: where the searchlight looks; turn it slowly, at most ~0.5 rad/s, or a crowd flickers), `wake` 0..1, `mode` 'on', 'nopower', `since` last shot, `shot` number, `hurt` 0, 1, 'wreck'; `mouth()`, `eye()` | 858, 794 | 1 + 1 for wrecks |
| `otter` | 1 | `act` (below), `prev` + `mix` to blend, `who` 0..9, `outfit` 'work', 'combat', `since`, `k`, `mood` 'tired', 'hungry', `step` | 5,568 | 1 for all |
| `monster` | 1 | `kind` 0..5, `act` 'walk', 'push', 'strike', 'cling', 'wait', 'die', `since`, `hit`, `speed`, `seed`, `scale` | 131 - 147 | 1 per body, 6 |

Otter acts: idle, walk, carry, dig, build, cook, plant, harvest, eat, sleep, ready, fire, hit, down, haul, carried, gear (`k` 0..1:
changing into combat gear; run it backwards to change out), relax, tired, hungry, study, reach. `hands()` = where goods lie in its
paws, `muzzle()` = the end of its rifle, `burden(state, who)` = the otter it carries. A dead monster falls apart within `GONE` seconds.

## Budget

Largest values with 10 otters and 200 monsters over the whole attack (limit 200 calls, 700,000 triangles, shadow passes
included): **148 draw calls, 577,000 triangles**, 5 lights of which 2 with shadows. The day: 85 calls, 398,000. Real frame rates
are not measured: there is no graphics card here. The page's "성능 재기" button measures them on the director's machine.

## Choices made here, not decided by the director  [Claude, for testing]

- The layout of the two-module base, the day's timetable, stocks, growth, the course of the attack and the attack by day are
  staging, not rules. Searchlights are off by day (nobody would see them, and two of them cost a shadow pass each).
- Drill, smelter, refinery and hospital bed take 1 x 2 tiles; stove, workbench and research bench 2 x 1; the lever 1 x 1.
- Drill and refinery look the same for both products except for the tray, the sight glass and the bottle.
- The ten otters' scarves, fur and features (straw hat, goggles, blaze, cap, flower, beanie, glasses, bow, band, mask) have no names.
- Coral caps for mushrooms, ringed canes with broad leaves for fiberwood, and the colours of the 14 goods.
- The fuel level shows as ten lights round the heart and as shale in four bunkers; under 18 % the lights turn red.
- An otter that is changing takes 4 s; combat gear hides the hat, the helmet's crest carries the scarf's colour.
- Turrets and mortars stand on wall tops; damaged ones go on firing in the attack scene, wrecks do not.
