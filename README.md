# Files of the rocket launcher (and of the dropped thermobaric gun)

The source is on the branch `claude/weapons-fire`.

The delivery of the launch-and-flight round (2026-12-26):

- `range-fire.html`: the firing range with the launcher (`node tools/build.mjs forms fire`), with the switch "backblast to the rear / front only"
- `salvo2-night.mp4`, `salvo2-day.mp4`: one salvo at game distance, 9 seconds, 60 pictures a second, no sound
- `salvo2-near-night.mp4`, `salvo2-near-day.mp4`: the same from near, with the backblast; `salvo2-front-night.mp4`, `salvo2-front-day.mp4`: without it
- `salvo2-stills.jpg`: 1.35 to 8 seconds of the first two clips
- `salvo-speed-rough.mp4`: the rough clip of this round, before the backblast and the front smoke

The delivery before it: `clip-salvo-final.mp4`, `salvo-final-stills.jpg`, `launcher-body-stills.jpg`.

Earlier rounds, kept to compare: `salvo-round*`, `salvo-test-*`, `pot-round2-stills.jpg`, `clips.html`, `clip-rockets-*`, `clip-thermobaric-*`, `moments-*`, `sheet-*`.

`baked/fire/` holds the simulated fires. The launcher needs only `slant`, `slantb`, `trio`, `plate`, `mouth` and `mouthb`: copy
these to `tools/range/baked/fire/` before building the page. All others belong to the earlier rounds and to the thermobaric
gun, and would only make the page larger. How each was made stands at the top of `tools/range/bake-*.cpp`.

## Round 11: shadow, trails, craters, weight (2026-12-26)

`rockets-11-{night,day}-far-true-1226-1814.mp4` (distance of the game, true speed), `rockets-11-night-near-quarter-1226-1814.mp4` (near, quarter speed), `rockets-11-night-far-light-quality-1226-1814.mp4` (light quality), `rockets-11-sheet-1226-1814.jpg`, `rockets-11-day-craters-1226-1814.jpg` (the ground after one salvo). Smoke throws a soft shadow by day; trails fray and later rockets tear them; craters of different size and outline; earth leaps up before the fire. The bakes `slant` and `slantb` are new. Filmed with the old body; `range-fire.html`, the light clip and the picture of the craters have body 1 already. Code: claude/weapons-fire, 5ac5231.

## Round 15: the final launcher filmed (2026-12-27)

The director chose the band of oxide red (C). Code: `c2a2bfb` on `claude/weapons-fire`; `range-fire.html` is its page. `rockets-15-night-far-true-1227-0004.mp4`, `rockets-15-day-far-true-1227-0004.mp4`, `rockets-15-night-two-far-true-1227-0004.mp4` (two side by side): at the distance of the game, true speed. `rockets-15-night-near-quarter-1227-0004.mp4`: near, a quarter of the speed.

## A band of oxide red, 5-3, and round 14 filmed (2026-12-26)

`다연장 몸체 5-3 · 12-26 23-11.jpg`: A (no band) beside C (one band per pod in dull red oxide primer, 2.3 times as wide as B's was). Rest, firing, 45 degrees, day and night, large, at the size of the game and twice that, with the thermite gun, the railgun and the monsters' eyes.

`rockets-14-night-far-true-1226-2309.mp4`, `rockets-14-night-two-far-true-1226-2309.mp4`: at the distance of the game, true speed, one launcher and two side by side. `rockets-14-night-near-quarter-1226-2309.mp4`: near, a quarter of the speed, with the lift. All with the finish A.

## Finish of the body, 5-2 (2026-12-26)

`다연장 몸체 5-2 · 12-26 22-56.jpg`: colour and marks only, the form is that of 5-1. A dull, dark army olive plate on each back with two fine joints and worn edges; frames and tubes in gunmetal; a thin veil of soot at the mouths and on the blast plates. A without, B with one thin band of faded ochre behind the front frame. Rest, firing and 45 degrees, day and night, near and at the size of the game, beside the autocannon, the thermite gun and the railgun.

## New body, 5-1 (2026-12-26)

`다연장 몸체 5-1 · 12-26 22-45.jpg`: body 5 at 2.0 tiles (confirmed), laid down to 12 degrees at rest and 36 to fire, its front cut almost square: at rest the holes are a narrow edge. For comparison the same angles with the old slanted front. 0 and 45 degrees, day and night, near and at the size of the game, beside the railgun; two side by side.

## Round 13: body 5 filmed (2026-12-26)

`rockets-13-{night,day}-far-true-1226-2231.mp4` (distance of the game, true speed), `rockets-13-night-near-quarter-1226-2231.mp4` (launcher and near field, quarter speed), `rockets-13-night-two-far-true-1226-2231.mp4` (two launchers side by side without a free tile, true speed). Body 5 at 2.0 tiles; the width is not decided. Filmed from `range-fire.html`; the clip of two from a copy of that page in which "2" puts two launchers side by side (not committed). Code: claude/weapons-fire, a4c2a4d.

## New body, 5 (2026-12-26)

`다연장 몸체 5 · 12-26 21-05.jpg`: two long pods of six tubes, left and right of a low narrow core. One scale from above, day over night: autocannon, thermite gun, body 4, the railgun (its final body, 82e821a), body 5 at rest and raised, at 45 degrees, half fired; below larger, and at the size of the game. A still of the model only, still 2.4 tiles wide.

`다연장 몸체 5 두 폭 · 12-26 21-17.jpg`: 2.4 against 2.0 tiles over both pods, at the size of the game and larger, day and night, beside the thermite gun's body 4 and the railgun. With 2.0 two launchers side by side do not cut while they look straight ahead.

`다연장 몸체 5 나란히 · 12-26 21-34.jpg`: two launchers without a free tile between them, both turned by 17 degrees.

`range-fire.html` has body 5 with 2.0 tiles and the salvo fitted to it. Code: claude/weapons-fire, a4c2a4d. Filmed in round 13.

## Round 12: the body with its roof open, filmed (2026-12-26)

`다연장 12 몸체 · 12-26 19-34.jpg`: level and raised, day over night, the railgun between them, one scale. `rockets-12-{night,day}-far-true-1226-2003.mp4` (distance of the game, true speed), `rockets-12-{night,day}-near-quarter-1226-2003.mp4` (the field, quarter speed), `rockets-12-night-launcher-quarter-1226-2003.mp4` (the launcher itself, quarter speed). New against round 11: the body, and the smoke after the last blow. `range-fire.html` is the page they were filmed from. Code: claude/weapons-fire, e5a7915.

## New body, 3 (2026-12-26)

`다연장 몸체 3 · 12-26 18-58.jpg` (the same sheet) and `다연장 몸체 3 옆모습 · 12-26 18-58.jpg` (from low down, only to judge its depth; no view of the game). One armoured pod with sunk mouths, deep slots across its roof, dark gunmetal and olive. `range-fire.html` has this body, and the smoke that thins after the last blow (not filmed yet). Code: claude/weapons-fire, 51603f2 and de48b36.

## New body, 2 (2026-12-26)

`다연장 몸체 2 · 12-26 18-27.jpg`: lighter and cooler plates, dark tubes, 1.8 of 2 tiles wide, higher, thicker rams, a floor with rails under the bundle. `range-fire.html` has this body.

## New body, 1 (2026-12-26)

`다연장 몸체 1 · 12-26 18-03.jpg`: the launcher on 2 x 3 tiles beside autocannon, thermite gun, its old body and the railgun; one scale from above, day over night, raised and level, turned by 45 degrees, half fired; below larger, and at the size of the game. Only the front 2 x 2 turns.

## Round 10: the whole salvo (2026-12-26)

`rockets-10-night-far-true-1226-1605.mp4`, `rockets-10-day-far-true-1226-1605.mp4` (distance of the game, true speed), `rockets-10-night-near-quarter-1226-1605.mp4` (near, quarter speed), `rockets-10-night-far-light-quality-1226-1605.mp4` (light quality). Twelve rockets: three into the thick mass, computed in one gas; nine where the most monsters are left. `range-fire.html` is the range page of this round: a click on the ground sets the place of the thick mass for the next salvo. Code: claude/weapons-fire, fbb30b2.

## Round 9: the fire itself shoves the smoke (2026-12-26)

`rockets-09-{night,day}-near-{quarter,true}-1226-1433.mp4`: the same three rockets, 0.6 s apart. Left: round 8. Right: new (bake `trio`, computed anew). Nothing moves before a strike; the fire grows inside the older smoke and shoves it; both touch. `rockets-09-night-third-strike-1226-1433.jpg`: the new one, 20 stills 0.06 s apart, from 0.15 s before the third strike on. 

## Round 8, rough test: blows that disturb each other (2026-12-26)

`rockets-08-night-near-quarter-1226-1235.mp4` (quarter speed) and `rockets-08-night-near-true-1226-1235.mp4` (true speed): three rockets, 0.6 s apart, same places. Left: as now, each strike a picture of its own. Right: all three computed in one gas (bake `trio`).
