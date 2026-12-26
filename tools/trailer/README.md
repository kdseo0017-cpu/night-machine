# Trailer: photorealistic 3D shots (trial)

Pictures only: nothing here is a rule of the game, nothing in `src/` is changed or used by the game from here. The question
of the trial: how good can a shot of three seconds from a human eye height get, computed by code alone, and what does it cost?

The game's own models are read from the drawing code, refined for a near view and computed by Blender's path tracer (Cycles, on
the processor). The dusty air is not part of that: a small program integrates the light in it afterwards, without grain and in
a few seconds, so that haze, beams and exposure can be changed without computing a picture again.

| File | What it is |
| --- | --- |
| `export-models.mjs` | the game's railgun and monsters, with four seconds of the monsters' own movement, as plain JSON |
| `kit.py` | helpers: shaders in short, solids with true bevels, noise |
| `gun.py` | the railgun: the game's body welded into whole plates, and on it beads, bolts, hinges, clamps, pipes, copper, soot |
| `place.py` | the concrete wall, sand, stones, monsters, searchlights, cage lamps |
| `beast.py` | the monsters as bodies that are read from their outline: broken stone put up with shoulders, a low head, hooked arms; they stand, snap, stand |
| `shots.py` | the framings: where the camera is, how the gun turns and draws its charge, the air |
| `stage.py` | builds the scene and computes it layer by layer; what is there already is not computed again |
| `air.cpp` | the light in the dust, with shadow maps; `picture.py` joins it with the layers: lens glow, film curve, grain |
| `tune.py`, `sheet.py` | develop a computed frame again with other air or exposure; a sheet of stills |
| `pictures/` | stills of the trial |

One tile of the game is 1.9 m, so that a concrete wall is two and a half metres high over the ground.

```bash
python3 -m venv <scratch>/v && <scratch>/v/bin/pip install bpy OpenEXR opencv-python-headless pillow   # 1 GB, keep it out of the repository
node tools/trailer/export-models.mjs <scratch>/models
g++ -O3 -march=native -ffast-math -fopenmp -shared -fPIC -o <scratch>/air.so tools/trailer/air.cpp
cd tools/trailer
<scratch>/v/bin/python stage.py --models <scratch>/models --work <scratch>/work --air <scratch>/air.so --shot low --frame 36
<scratch>/v/bin/python stage.py ... --shot low --frame 0-71 --blur        # the whole shot; run it again after a break
```

Read by Claude, not decided by the director: the size of a tile in metres; cage lamps and searchlights on posts, which the game
does not have in this form; damage and claw marks on the wall; the monsters' build in `beast.py` (from above
they are slabs on claws, which reads as rock from a man's height); everything on the gun that the view from above does not show.

## Quick stills to choose scenes by

`export-otter.mjs` and `scenes.py` make nine rough stills at 960x540 (`--shot s1` to `s9`; pictures in `pictures/scenes-1/`).
They serve to judge composition, light and mood. The railgun, the monsters and the otter's shape come from the game's models (the
monsters as reworked in `beast.py`); the far base, the hull and tracks, the torn plates, the pieces of the wreck, the painted
smoke and the white beam with the gun it leaves are stand-ins, not designs.
The ninth is the starting base of the game, laid out after `beginning` in `src/config/battle.ts` on `claude/build-3-pause`; only its
turret is the game's model, its walls, hull, tracks, generator, doors and goods are stand-ins.
