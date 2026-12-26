# Thermite gun: pictures, clips and bakes

Files for the branch `claude/weapons-thermite`; no code here.

- `baked/thermite/`: the computed smoke (`root`) and the cold gas (`puff`). Copy it to `tools/range/baked/thermite/`, then `node tools/build.mjs forms thermite`.
- `round1/`: `sheet.webp` holds all stills; the single ones beside it are `w-` = distance of the game, `z-` = near, `body-` and `far-` = the gun.
- `round2/`: `night.mp4` = ten seconds at true speed with sound, distance of the game, high, 200 monsters; the shot comes at 0.8 s. `second-half.jpg` = twelve moments of it from 3.2 s on.
- `round3/`: `night.mp4` (distance of the game) and `night-near.mp4`; `skies-and-qualities.webp` = day, dark era, night in high, then low and light (light from one build before); `hot-shells-near.webp` = shells that have taken lumps.
- `round4/`: stills of the iron alone, and of the whole.
- `round5/`: `night.mp4`, `night-near.mp4`, and a sheet of twelve moments of each.
- `round6/`: the last round. `night.mp4`, `night-near.mp4`, `day.mp4`, a sheet of twelve moments of each; `dark-era-medium-light.jpg` = dark era in high, night in medium, night in light, at 1.6, 4 and 8.5 s; `range-page.html` = the range itself, to open in a browser.
- `round7/`: only the shot, 0 to 2.5 s. `rough-near.mp4` at true speed with sound (the shot comes at 0.8 s), `rough-near-quarter-speed.mp4` the same four times slower, `rough-20-moments.jpg` = its moments in seconds after the shot.
  `second-near.mp4`, `second-near-quarter-speed.mp4`, `second-20-moments.jpg`: the same after the first answer (streak of light, body of light at the burst, collar).
  `third-near.mp4`, `third-near-quarter-speed.mp4`, `third-game-distance-light.mp4` (838 x 870, light quality), `third-20-moments.jpg`: the burst tears open instead of opening like a firework.
  `fourth-near.mp4`, `fourth-near-quarter-speed.mp4`, `fourth-game-distance-light.mp4`, `fourth-game-distance-light-day.mp4`, `fourth-20-moments.jpg`: the fall is short and visible, the lumps are hard metal and strike in turn.
  `fifth-*.mp4`: thinner grey smoke by day, earth thrown up by the great blows, four guns by night and day, the calm option.
  `sixth-rough-*.mp4`, `sixth-cover-1.5s.png`: the whole range burns; the map beside it shows iron (pale), glowing ground (orange) and bare ground (grey) inside the oval, 1.5 s after the burst.
  From here on every round has a number and its time (Korean) in the name and in the picture. The sixth clips are number 6.
  `thermite-07-*-1226-1256`: great blows lead, pale iron on black slag with thin cracks, a torn rim with stragglers, scorched sand, air drawn in, an unbroken line of flight; four guns on one wall a third of a second apart, side by side and all on one place (these two carry no label in the picture).
  `thermite-08-*-1226-1531`: the last round of the look: one gun by night, near; four guns by day in light quality at the distance of the game; the course in twelve moments, in seconds after the shot. Code: commit 540e392.
- `round9/`: round 9, for one thing alone: by night the cooled ground no longer shines by itself. One gun by night, four guns by day (light quality, distance of the game), the course in twelve moments, and round 8 and 9 side by side, night, cooled (8 s after the shot). Code: commit aa39ab0.

## ground01 (2026-12-26)

The ground when two weapons strike one place: thermite, then twelve rockets. Left before, right after; 8.2, 12 and 14.5 s
(thermite fired at 1 s, rockets from 5 s). `bare` = the same moments with all smoke, fire and dust left out, to judge the ground alone.

## ground02 (2026-12-26)

The ground when several weapons strike one place. Upper row before (the six weapons joined, 60ffc17), lower row after;
seconds stand on each picture. `iron-then-rockets`: thermite at 1 s, twelve rockets from 5 s. `rockets-then-iron`: rockets
at 1 s, thermite at 6 s. `beam-over-both`: thermite 1 s, rockets 4 s, the white beam at about 9 s. `bare` = the same moments
with all smoke, fire and dust left out, to judge the ground alone.

## ground03 (2026-12-26)

Upper row = Ground 2, lower row = now; all without smoke and fire, to judge the ground alone. `beam-then-rockets` is new:
craters struck into glowing ground. `thermite-alone` is with smoke, and its upper row is the approved round: only the colour in which
the iron cools has changed, orange over a dull dark orange to brown-black, no red.

## ground04 (2026-12-26)

The traces of a battle stay. One large raid with all of it (rockets four times, thermite twice, the great beam once, railgun, autocannon):
`1-evening-night` and `2-next-morning-day` are one run, the raid by night and the same place in the morning; `3-evening-day` and
`4-next-night` the same raid by day and the night after it. Evening = 8 s after the last salvo; next morning and next night = 66 s
after it, when all has gone cold (no longer time was played: from then on nothing changes any more).
`5-driving-off`: the base leaves, the marks stay in the land. `6-…-one-place`: six salvos, four irons and two beams on one place.
`7-wall-soot-and-repair`: soot on the outer wall goes with the repair; the damage was set by hand for this picture.
`8-rockets-alone`: left before (b773fbea), right now. Code: commit 3f978de7.

## ground05 (2026-12-26)

Old marks gather dust and sand; rocks take soot; the wind cleans a whole wall within a day. Code: commit 49778354 (it holds the
joined weapons of 2f5f3a3c). `1` to `4` are one run: the evening of a large raid by night, then the clock was put on by 8 hours
(`2-next-morning`), by 16 more (`3-a-day-later`), and night again. `5` is the same raid by day. `6`: ground 4 left, ground 5 right.
`7`: a wall nobody has damaged, right after the last blow, 12 and 25 hours later. `8`: the mark of the beam alone.
The hours were skipped, not played.

## ground06 (2026-12-27)

The cold cracks of the beam are the joints of broken earth now. `1` to `3`: a large raid with the final rocket launcher, the same
evening, 8 and 24 hours later (the hours were skipped). `4`: the beam alone, hot, cold, a day later. `5`: a salvo on iron a day old;
`6`: light quality. `5` and `6` were taken from 49778354, the others from the merge with 29eaa335.
