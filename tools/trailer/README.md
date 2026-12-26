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
| `pictures/` | stills of the trial and the films: `real-3d-2.mp4` (three seconds), `real-3d-3.mp4` (four and a half, to the end of the shot) |

One tile of the game is 1.9 m, so that a concrete wall is two and a half metres high over the ground.

```bash
python3 -m venv <scratch>/v && <scratch>/v/bin/pip install bpy OpenEXR opencv-python-headless pillow   # 1 GB, keep it out of the repository
node tools/trailer/export-models.mjs <scratch>/models
g++ -O3 -march=native -ffast-math -fopenmp -shared -fPIC -o <scratch>/air.so tools/trailer/air.cpp
cd tools/trailer
<scratch>/v/bin/python stage.py --models <scratch>/models --work <scratch>/work --air <scratch>/air.so --shot low --frame 36
<scratch>/v/bin/python stage.py ... --shot low --frame 0-71 --blur        # the whole shot; run it again after a break
<scratch>/v/bin/python stage.py ... --shot fire --samples 24 --width 1280 --frame 0-107 --blur   # the shot to its end
```

Read by Claude, not decided by the director: the size of a tile in metres; cage lamps and searchlights on posts, which the game
does not have in this form; damage and claw marks on the wall; the monsters' build in `beast.py` (from above
they are slabs on claws, which reads as rock from a man's height); everything on the gun that the view from above does not show.

## Quick stills to choose scenes by

`export-otter.mjs` and `scenes.py` make rough stills at 960x540 (`--shot s1` to `s10`; pictures in `pictures/scenes-1/`).
They serve to judge composition, light and mood. The railgun, the monsters and the otter's shape come from the game's models (the
monsters as reworked in `beast.py`); the far base, the hull and tracks, the torn plates, the pieces of the wreck, the painted
smoke and the white beam with the gun it leaves are stand-ins, not designs.
The ninth and tenth were made again after the first round. The ninth is the starting base of the game, laid out after `beginning` in
`src/config/battle.ts` on `claude/build-3-pause`; the tenth the generator of that base by its own fire at night, with one otter as an
outline. `export-base.mjs` writes the game's models for both: generator, lever, door, steps, goods, otters; the turret comes from
`export-otter.mjs`. Stand-ins are the hull, deck, tracks and torn edge. The blocks of the wall, 1.4 to 2.5 m long in three courses,
are Claude's reading of "large dressed stone"; so are the haze, the sinking into the sand and the paler colours of the goods.

## What it costs

Measured on this trial's machine, four processor cores and no graphics card, with the shot `low`: motion blur, 48 samples behind and
24 in front. The first line is the mean of all 72 frames of the film; the others are single frames, so read them as a rough size.

| Picture | Behind | In front | Depth and shadow maps | Air and development | One frame | One second of film |
| --- | --- | --- | --- | --- | --- | --- |
| 1280x720, as delivered | 47 s | 19 s | 4 s | 8 s | 78 s | 31 min |
| 1920x1080, same settings (frame 30) | 108 s | 47 s | 7 s | 17 s | 179 s | 72 min |
| 1280x720, half the samples (frame 60) | 40 s | 12 s | 4 s | 9 s | 65 s | 26 min |
| 1920x1080, half the samples (frame 60) | 94 s | 32 s | 7 s | 18 s | 151 s | 60 min |

The film to the end of the shot (`fire`, 108 frames, half the samples, more bodies, clods and lights in the dust): behind 33 s, in
front 12 s, maps 5 s, air 22 to 39 s, together about 75 s a frame, **31 minutes per second of film**, a little over two hours in all.
The last 31 frames were computed twice, which cost 46 minutes more. What the halved samples saved, the thicker dust took back.

Frame 30 is a cheap one: at 1280x720 it takes 72 s. By that ratio, 2.5 times, a whole film in 1920x1080 would come to about 195 s a
frame, 78 minutes per second of film. Frame 60 is dearer than the mean, because the rails burn: at 1280x720 with all samples it takes 56 + 19 s for the two layers. Building
the scene comes on top, about a minute a run. This is computing time only; building
the models and finding the framing are not counted.

What makes it dear: the size of the picture, blur of what moves, and the full layer behind, which is computed anew in every frame.

What saves time:

- Half the samples: about a quarter less. No difference to be seen between the stills of frame 60, and in the first twelve frames of the second film sky, wall and ground flicker no more than in the first (measured).
- Air, beams, exposure and grain are laid on afterwards: a change to them costs 8 s a frame, not 78 (22 to 39 s in the dust of `fire`).
- Layers: a change to the front monster alone cost 36 minutes for the film instead of an hour and a half (done for this film).
- A camera that stands still: the wall, sky and sand need computing once. Not built or measured.
- Smoke, sparks and distant bodies painted in afterwards. Tried only roughly, in the quick stills; painted smoke was weak there.

## Which shots are worth it

Claude's judgement from the films and the ten quick stills, not a decision.

| Shot | Worth it? | Why |
| --- | --- | --- |
| Guns on the wall | yes | large steel, dust and lamps are what this does best |
| Horde at the wall | yes, as outlines at night | near and lit, the bodies read as lumps of rock |
| Base in the desert at night | yes, far away and short | cheap and calm; close up it needs a designed hull |
| Generator room lit by its fire | yes | the tenth still has the best mood of all; walls and pipes still need modelling |
| Otter from behind at a lever | not yet | the shape read as a toy; needs fur and a new body |
| Base torn apart | not as one long shot | needs broken parts and heavy smoke; short glimpses between other shots |

What is wrong with the film, `real-3d-2.mp4`: the gun is too dark in the first second; the nearest monsters are almost black masses;
the monsters go in jerks, step and stand, which may look mechanical; pale edges on their backs look a little like snow; the rail
light is even, like a lamp, rather than a charge.

What is wrong with the second film, `real-3d-3.mp4`: in the first frame of the flash the nearest monsters are still a little pale and
even, like cast stone; the line goes up and away over the horde, so what throws them is the blast, not a hit; the monster thrown over
before the lens ends as a dark heap that is hard to read, and one at the right keeps an arm in the air; the clods are few and plain;
the last second is very dark. In the first second a lamp shows for some frames between the spikes of the front monster.

Read by Claude, not decided by the director, in the second film: the lamps sink while the gun draws and nearly go out with the shot;
the rails glow dull orange toward the mouth instead of pure red, because red is for the monsters' eyes; the shape of the gun's foot,
its skirt, drum and block; more monsters than in the first film; that they freeze a third of a second before the shot.
