# Files of the rocket launcher (and of the dropped thermobaric gun)

The source is on the branch `claude/weapons-fire`.

The final delivery of the rocket launcher:

- `range-fire.html`: the firing range with the launcher (`node tools/build.mjs forms fire`)
- `clip-salvo-final.mp4`: one salvo by night, 10 seconds, no sound
- `salvo-final-stills.jpg`: 2.3, 4.2 and 6.2 seconds, by night, by day and in the dark era
- `launcher-body-stills.jpg`: the launcher close up, loading and firing (taken in round 3; since then its hot collars became a darker red)

Earlier rounds, kept to compare: `salvo-round*`, `salvo-test-*`, `pot-round2-stills.jpg`, `clips.html`, `clip-rockets-*`, `clip-thermobaric-*`, `moments-*`, `sheet-*`.

`baked/fire/` holds the simulated fires. The launcher needs only `slant`, `slantb`, `slantc`, `shield` and `dustfront`: copy
these to `tools/range/baked/fire/` before building the page. All others belong to the earlier rounds and to the thermobaric
gun, and would only make the page larger. How each was made stands at the top of `tools/range/bake-*.cpp`.
