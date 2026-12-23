# Night Machine — look-dev: the dark comes, the dark swallows, the light returns

A real-time 3D mock-up of the dark era on the big base of the earlier rounds (24 x 20 tiles). It is a picture to judge a look by. It is **not game code and not a rule**: the game's `src/`, `docs/` and `lookdev-r7/` are untouched, and every time, distance and brightness in this folder is a value chosen to look at. What Claude chose without a decision of the director is marked **[Claude, for testing]** and listed in section 8.

Everything is made in code in this folder: no downloaded textures, models, fonts, sounds or packs. The page asks nothing of the network.

```bash
npm ci
npm run build              # dist/index.html, one file: open it with a double click
npm run shoot              # screenshots/*.png (not kept in the repository)
python3 tools/sheets.py    # sheets/*.jpg
npm run flash              # flash measurement (long: about 170 seconds of picture, frame by frame)
npm run check              # same address = same picture, every button, no request, speed test runs, baked values, weights
```

The photo, flash and check tools use `playwright`; the sheets and the packing of the bakes use Python with `Pillow` (AVIF) and `numpy`. The page and the build need neither. The page's words are Korean because it is the director's page.

## 1. The idea

**The dark is one heavy, matte, folded sheet that is drawn over the land.** It has a hem that lies on the ground, a wave behind the hem, folds that gather where it is held back, and creases where it lies flat. What it takes shows for a moment as a shape under it, and is then pressed flat.

- A machine that drives keeps a **hole** open in it. The faster it drives, the wider the hole.
- A machine that stands loses the hole. **The gap between hull and hem shows the grace that is left**, without a number.
- When the grace is over the hem climbs the wall and closes over the deck like an iris, over the heart last. The base stands under the sheet as a shape, room by room, then sinks. One sees what was lost, and why: it stood still.
- The home's light catches the folds of the hem. The light of the sky does not reach behind it. The passing gaze is a line of light that slides over the bends of the sheet as over a bent clear foil.

### Three ways were tried (`sheets/2-three-ways.jpg`, or `&way=plates|cloud|sheet`)

| Way | What it does well | Why not |
|---|---|---|
| Slabs of slate that tip over | hard, heavy, structure to the edge | reads as paving or rubble, the same language as the ground and the rocks; nothing in it can be *held open*, so standing still does not show |
| A heavy rolling cloud | moves by itself | unlit it is a black gradient, lit it is a fog bank: no weight, no edge. Both are what the art direction rules out |
| **A heavy sheet (chosen)** | has an edge and a weight, stays matte graphite and completely still, shows what is under it, and its hole is a gauge | needs folds that look right: they are worked out as real cloth (section 4) |

## 2. The scenes

Times are seconds of the scene. Scenes 1, 3, 4 and 5 start over through a short fade; scene 2 goes on for ever. The page opens with scene 1.

**1. It comes** (`come`, 14 s)

| Time | What happens |
|---|---|
| 0 | The last light: a low sun from the right, long shadows toward the side the dark comes from. The anchors are being folded (5 s in all; the scene joins in after 1.7 s). Monsters are on their way |
| 2.0 | The hem enters at the upper left. It travels 8 tiles a second and pushes a little dust before it |
| 3.3 – 5.2 | Monsters stop and turn to it. It passes over them, the first at 3.3 s, the last at 5.2 s (the rule gives 3 s, counted here from the first one caught); each is a shape that jerks under the sheet for a moment and is flat at most 1.5 s later |
| 3.3 | The machine rolls |
| 5 – 9 | It passes round the hull: a hole stays open. The headlights shrink from 14 to about 4 tiles |
| 9 – 12 | The front leaves at the lower right. Only the warm rooms are left |

**2. The run** (`run`, endless). Full speed. Ground, ruts and rocks appear at the front of the hole and go under at its back; rocks pass as bumps. The crew lives in amber rooms. A gaze passes after 7 s and then every 20 to 40 s; between two of them nothing outside moves but the land. Looked at again after 20 minutes of driving: the picture holds.

**3. It stands still** (27 s)

| Time | What happens |
|---|---|
| 1.2 | The fuel is out: headlights and tail lights die, the machine rolls to a stop (1.6 s) |
| 2.8 – 17.8 | 15 s of standing. The hem closes in, quickly at first and then ever more slowly, until it touches the hull (a third of the distance is left at half time). The sweeps come every 3 s, at the end every second, and closer. From second 2 to second 13 the rooms go out one by one, the farthest first. The crew walks to the heart |
| 17.8 | The grace is over |
| **3a** `lost` | The hem climbs the wall and closes in 3.4 s (with the host half a second later). The heart lights the folds round the last gap and dies with it |
| **3b** `host` | From second 11.6 of standing many small cold eyes open all round and stay still for about two and a half seconds. Then they come in from every side, bodies under the sheet, and push the hem before them over the deck. The eyes shut |
| 21.2 – 27 | The shape of the base stands under the sheet (1.3 s), sinks (3 s). One last slow gaze passes over the place |

**Chosen by the director (2026-12-23): 3a, the dark itself covers the base.** 3b stays in this folder only for comparison. The choice is about the picture of being swallowed; the leaning in `docs/DECISIONS.md` that standing still gets a cause later ("a host of monsters") is not settled by it.

No blood, no jump scare.

**4. Saved at the last moment** (`saved`, 14 s). Joins in at second 5 of standing. At second 12 (6.8 s of the scene) the engine catches: heart, headlights, then room after room from the inside out. The hem is thrown outward within two seconds, the home's light runs over the folds, the machine rolls. *How* the engine catches is left open: there is no restart in the first version of the game.

**5. The light returns** (`dawn`, 15 s). The dark draws back the same way it came. The first thin sun stands 16 degrees over the upper left; walls and rocks throw long shadows. The machine brakes from 7.2 s, lowers its anchors from 8 s to 13 s.

## 3. Address values

| Value | Meaning | Default |
|---|---|---|
| `scene=` | `come run lost host saved dawn` | `come` |
| `t=6` | frozen picture at that second | runs |
| `safe=1` | less flashing: the gaze is wider and weaker, the eyes dimmer, the engine catches more softly | off |
| `slow=0.25` | slow motion | 1 |
| `zoom=` | 1 near, 0.75 usual, 0.6 far | 0.75 |
| `way=` | `sheet plates cloud` | `sheet` |
| `q=low` | no MSAA, smaller shadow maps and bakes | `high` |
| `fps=1`, `tilt=80`, `ss=2` | numbers on the screen, camera tilt, supersampling | |

Buttons: the six scenes, camera near / usual / far, slow motion, pause, from the start, less flashing, measure speed (four scenes of 8 s, about 36 s), numbers.

## 4. How it is made

```
stage/scenes.js  what happens when (data)
stage/dark.js    from the game's values to the state of the dark (all numbers of the dark's behaviour)
stage/sim.js     a small stand-in for the game: machine, rooms, crew, monsters, gaze -> one draw list
view/darkfield.js  s = how many tiles behind the hem a place lies; the height and the folds that follow from it
view/under.js    what lies under the sheet: heights seen from above, spread out into tents
view/sheet.js    the surface, the shade under the hem, caught shapes, the host and its eyes
view/look.js     all colours and brightnesses
```

- **One field.** `s` comes from the line of the front and from the distance to the hull (worked out once per map, any map). The drawn sheet, its shadow, the shade under the hem, the eyes, beams, smoke and every surface that loses the sky read the same function, so nothing can disagree about where the edge is. Points in the ground hold the hem back: it is never a clean line.
- **What is baked** (`tools/bake/sheet.cpp`, own cloth solver, position-based with stiffness and creases that stay): `lip`, a sheet gathered along its hem and drawn over a rounded crest, and `lie`, a sheet pushed together from both sides. Stored are only relief and slopes, as six grey AVIF pictures. Light is never baked.
- **What is live**: the wave, the hole, the lid, the tents over rocks, monsters and the base itself, and all light: the low sun with shadows, headlights, room light per room, the heart, the gaze.
- **Nothing from outside covers the inside**: the sheet ends at the hull until the grace is over; smoke, dust and beams end at the hem.

Bake again: `tools/bake/bake.sh` (about 30 s on four cores; needs `g++` with OpenMP, Python with `numpy` and `Pillow`). The options of the solver are listed at the top of `sheet.cpp`; the values used stand in `bake.sh`.

## 5. What the game has to hand over

`stage/dark.js` turns this into the picture; nothing else is needed.

| Value | Used for |
|---|---|
| seconds until the front of the dark reaches the base, and the same for the light at the end | where the front stands |
| speed, as a share of full speed | how wide the hole is, how often the gaze passes |
| seconds stood at a stretch, and how many are allowed (15) | how far the hem has crept in |
| seconds since the grace ran out; seconds since the engine caught again | the lid; the push outward |
| fuel: engine running or not | headlights, exhaust, and here the order in which rooms go out |
| light level per room, crew, monsters, anchor state | as in the earlier rounds |

The standing credit of a whole dark era (30 s) is not shown: the hole only shows the stretch of the moment. If the machine stops with less than 15 s of credit left, hand over what is left as the allowed time: the hole then closes faster and the picture is right again.

The sheet lies in world coordinates, so a camera that pans or zooms only needs the usual view values. The gaze must follow speed and grace, never the fuel gauge (art direction 3.4).

## 6. Weights

Counted by `node tools/check.mjs weight` once a second over every scene (the run: its first 14 s), and on every picture of the flash measurement; the higher number stands here.

| | Most reached | Limit |
|---|---|---|
| Draw calls | 102 (it comes), 83 (the light returns), 70 (all others) | 300 |
| Triangles | 0.86 million (it comes), 0.86 (the light returns), 0.68 (all others) | 1 million |
| Lights on at once | 4, of these 3 with shadow (low sun, two headlights); 3 and 2 without the sun | 16, 4 |
| Baked pictures in graphics memory | 2.3 MB, low 0.6 MB | 256 MB, low 64 MB |
| The page | 785 KB, of which 0.1 MB baked | 20 MB |
| Script per picture | 0.1 to 0.7 ms on the machine that built this | |

**The real speed is not measured.** The machine this was made on has no graphics card and draws in software. What can be said: with the same software renderer at 1707 x 769 one picture of "it comes" took 2.8 s, against 2.3 to 3.0 s for round 7's explosion, which needed 11.9 ms on the reference notebook's graphics chip; the run took 1.3 s and the host 1.0 s. Software weighs the parts of a picture differently from a chip, so this is a hint and not a result. The button for measuring speed is there to get the real numbers.

## 7. Flashing

Measured frame by frame on the built page by `tools/flashcheck.mjs`, which follows WCAG 2.3.1 (three large flashes in a second at most; the target here is two). Two ways of counting run on the same pictures: A counts flashing places, B counts large areas that change at once. Red flashes are counted apart. The top of the tool explains both, and `--selftest` checks the meter on made-up pictures.

Large flashes in the worst second:

| Scene | A | B | Red, A | Red, B |
|---|---|---|---|---|
| 1 it comes, 0 – 15 s | 0.5 | 1 | 0.5 | 2 |
| 2 the run, 6 – 16 s (one gaze) | 0 | 0 | 0 | 0 |
| 3a the dark itself, 0 – 28 s | 0.5 | 0 | 1 | 0 |
| 3b a host, 13 – 28 s (before that equal to 3a) | 0.5 | 0 | 0.5 | 0 |
| 4 saved, 0 – 15 s | 1 | **2** | 1 | 2 |
| 5 the light returns, 0 – 16 s | 1 | 1 | 0.5 | 2 |

- The seconds with a count of 2 that the tool names all lie at **the seam of the loop** (fade out, fade in), which the game does not have.
- The busy moments of scenes 1, 3a, 3b, 4 and 5 were also measured near (`zoom=1`), far (`zoom=0.6`) and with less flashing (`safe=1`): at most 0.5 large and 1 red.
- Not measured: `q=low`, slow motion, the two ways that were not chosen, and the run beyond 16 s. The run repeats the same kinds of picture; its later gazes have the same strength.

## 8. Chosen by Claude, for testing

- The dark as a sheet with a hem, the hole as a gauge of the grace, the lid, the shape under the sheet and its sinking.
- The front: 8 tiles a second, from the upper left to the lower right, wave 3 tiles high. The light leaves and returns the same way.
- The hole at full speed: 5.0 tiles ahead, 3.1 beside, 2.7 behind. How it closes while standing: `(1 - share)^1.45`.
- The order and times in which rooms go out (farthest from the heart first, seconds 2 to 13) and come back (from the inside out, within 2.5 s); the heart dies with the lid.
- The crew walks to the heart when its room goes dark.
- Monsters stop and turn to the front when it is 5.5 to 8.5 tiles away; caught ones struggle for a moment under the sheet.
- The host: about 900 pairs of eyes, open at second 11.6, coming at 14.2.
- Rhythm of the gaze: every 20 – 40 s driving, 6 – 10 s slowing, 3 s down to 1 s standing. After the loss one last pass.
- Rolling to a stop without fuel: 1.6 s. Colours and heights of the sun at the last light and at dawn.
- Scene 4 shows an engine that catches again. The game has no such rule yet.
