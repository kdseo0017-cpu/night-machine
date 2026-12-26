# Checks: when to run what

When the full `npm run check` is run:
- documents or pictures only: not at all;
- on a working branch: the tests of what was touched while working, and the full check once before the work is handed to the trunk's keeper;
- on the trunk, and where a file is joined: before every push of code.

The table says what comes on top of it. Everything that opens a page needs `npm run build` first and a Playwright with Chromium on the machine.

| What was changed | Run | Takes here |
|---|---|---|
| rules, numbers (`src/core`, `src/sim`, `src/config`) | no browser | |
| panels, windows, words, style | `npm run fit` | 1 min |
| what a click or key does, a window that opens, saves | `npm run behave -- <parts>`; all parts before the push | 2 min for all |
| the picture (`src/ui/look`, `stage.ts`) | `npm run look`, and look at the sheet | 15 s for a scene, 2 min for all |
| how the view or the ground moves, the blend of a fast game, shadows (`flow.ts`, `gl/post.ts`, `lights.ts`, `show.ts`) | `npm run rest` | 2 min |
| an approved look: `tools/check/approved.txt` turns red | `npm run look -- stand,standRaid --base=<before>`; if the change was asked for, `npx vitest run tools/check/approved -u` | 1 to 2 min |
| anything, before a push that others build on | `npm run look -- all --alone` | 1 min |
| a file for the director | `npm run fit -- all all`, `npm run look -- all --base=<the last file's commit>`, `npm run behave -- all 1280x720 look`, `npm run behave -- all 1280x720 plain` | half an hour, 20 min of it the walk with `look` |
| the checks themselves | `node tools/check/faults.mjs` | 3 min |
| `tools/check-all.mjs`, `tools/determinism.ts`, the invariants | `node tools/check/red.mjs` | 9 min, the whole check among them |

The real walk with real drawing stays in the last but one row, once per file: it has found what no other check did, a light picture that was black by night and lamps that burn out.

## `npm run check`

Types, build, all tests and determinism, on all cores of the machine: 7 minutes on four cores. Types and build come first and end it when they fail; then the tests take all cores but one and determinism the last, and the others too once the tests are through. The last lines say which part failed and how long each took.
GitHub shares the same work out (`.github/workflows/ci.yml`): the tests over four machines, determinism over three (`--share=1/3`), and at the end `--gather` asks of all shares together that every kind of thing was met and every button pressed.
Each part of `tools/determinism.ts` runs in a process of its own. A single one by itself: `node dist/tools/determinism.mjs --part="battle 0:3"`. The second run of a game (`rerun`) comes after a stretch of another one in the same process, so that whatever a game leaves behind outside its world shows.
The invariants are asked after every tick, in the tests as well, so their price is paid everywhere: what follows from the config or the ground alone is worked out once (`StuckWatch.known`, handed to `checkBattle`), and whole tables are gone through with `Object.entries`, not looked up tile by tile.
No test reads the clock. The time limit is there for tests that hang: two minutes, and ten for the two longest files. The slowest under the two minutes takes half a minute here.
`tools/check/red.mjs` proves it: it puts faults into a copy of the game and asks whether the tests, and determinism, turn red.

## A page without its picture

There is no graphics card here, so one picture in the high quality takes about a second. With `#dev&blind` in the address the page runs whole: the rules, the panels, the mouse, the keys and what lies under a pixel, but nothing is drawn. Without `#dev` the word does nothing, and no option leads to it. `tools/check/kit.mjs` opens such pages; its list `AT` is the one place that names the buttons the new checks press.

The page has these for the tests, all only with `#dev`, on `nightMachine`: `blind(on)` stops the drawing or takes it up again; `hurry(ms)` lets the fastest speed play on for so many milliseconds more in every frame, so that hours pass in a moment; `rare(ms)` draws only so often; `film(seconds)` steps one picture by hand.

The saves the checks begin with are made by the rules themselves (`tools/scenes.ts`) and kept in `dist/scenes` until the rules change. Nothing of them is in the repository. An order that the rules refuse ends the making of a scene, so that no scene goes on without a thing it should have.

## `npm run fit -- [parts] [sizes]`

Every panel, card and window at 838x870, 960x870, 1680x900 and 1920x1080 (`all` as the second word: eleven sizes), in both languages: nothing outside the window or cut off, no boxes over each other, no words out of their box, every control reachable and, in small windows, at least 26 pixels. It finds controls and boxes by role, data attribute and style, never by place (`tools/check/survey.mjs`).
It cannot see what is wrong with the picture behind the panels, with colours, or with a panel that nothing opens. 
The letters are not the player's. The page asks for Pretendard, then Malgun Gothic; here it gets Inter for Latin letters and numbers and WenQuanYi Zen Hei for Hangul, on Windows with Korean it gets Malgun Gothic, unless Pretendard is installed. How wide that is cannot be measured here. So `fit` lets every letter be 8 % wider than it is, and what fits then counts as fitting (`FIT_ROOM=0` = the letters as they are; a fault that is gone then is one of the 8 %).

## `npm run behave -- [parts] [size] [painter]`

The parts of `tools/browser-check.mjs`, each in a browser of its own, side by side: first, day, table, dawn, hand, growth, base, gun, outside, raid, chase, fight, dark, still, lost. Real mouse, real keys. Only failures are printed; `VERBOSE=1` prints every question and its second. `CHECK_JOBS=2` when something else needs the machine.
With `look` or `plain` as the third word it draws for real and leaves its pictures in `dist/shots`: 20 and 4 minutes for all parts. The hours nobody looks at fly by there too; `tools/browser-check.mjs` called by itself plays them out as before.
A blind page still has its 3D painter, so what lies under the mouse is worked out as in the game. That costs little: with all 3D switched off in the browser the whole walk took 107 s instead of 112.
Without a picture it cannot see that a thing is drawn wrongly or not at all, how long a picture takes, or a fault that needs the slowness of real drawing. The hours do not end at the same tick every time, so a fault that hangs on the hour is found in some runs only: the panel of research is a line too long when it says that nobody works there.

## `npm run look -- [scenes|all] [--base=commit] [--twice] [--alone]`

Eleven fixed scenes (`tools/check/still.mjs`): base, walls, raid, driving, dark, windows, the light picture of four of them (baseLight, raidLight, drivingLight, darkLight), and the raid in the plain one. The clock and the dice stand still, and the picture is taken after the same number of frames, so the same page gives the same picture. The commit is built once and kept in `dist/look`, and so is every picture. With `--alone` nothing is compared: it only asks whether every scene is drawn at all, in the high and in the light picture. In both runs every shader is asked after, also in the light picture, where the game itself does not ask; the card must not refuse anything that is drawn, nor lose the picture. `dist/look/sheet.png` has a row for each scene that differs: before, after, and where. Without names it takes the scenes the changed files can touch (table `TOUCHES` in `tools/look.mjs`). It fails by itself when a picture is black, when the page reports an error, or when triangles have vanished and the picture with them although the rules are the same; fewer triangles alone, or with other rules, are only told. Whether a change is good is for the eye.
Two more scenes are a stand: one of everything the director has approved, each from near in a picture of its own and judged by itself. `stand` has the walls, doors, turrets, racks, bed, generator, rig, smelter and an otter, from the scene `four` of `tools/look-scenes.ts` at noon; `standRaid` has the flame turret and both monsters by day. Nothing walks there. Wall and light around a thing are in its picture, so a neighbour's shadow may show.
It cannot see what moves wrongly, what goes wrong later than a second and a half into a scene (lamps that burn out), what stands in none of the scenes, or a difference below 8 of 255 or 0.01 % of the picture. When the rules differ too, things stand elsewhere, and the sheet shows that as well.

## `npm run rest [-- light,low,high]`

What rests on the screen while the machine drives must not tremble. `tools/rest-check.mjs` films the scenes `driving`, `dark` and `corner` by hand in uneven pictures (33, 50, 40, 67 ms) and compares each with the one before: the ground ahead of the machine at 12x and at 1x, and a wall of the machine at 12x after C, when the view goes along. No pixel may change by more than 12 of 255. Light and high unless told otherwise. Then nothing may smear: a picture on the way is held against the pause that follows on it, at 12x after C, in the dark, and at the inner corner of a base like an L; at most 4 of 100 pixels may differ. By day at 12x the machine itself has to be blurred, and the ground beside it as sharp as in the pause. It was made after the ground trembled at 12x (2026-12-26), which no still picture can show.
It cannot see whether what moves looks good, nor signs of the page over the picture; those have tests of their own (`view.test.ts`, `groundsigns.test.ts`).

## `tools/check/approved.txt`

Part of `npm test`, two seconds. Five marks for each approved look: its form, its paint, how it is posed in all it does, and the shader it takes its light with in the high and in the light picture, of which only the lines count that are switched on for it. (Work on the light of a picture turns its whole column, also when the shader is only written differently: the stand tells whether it looks the same.) So the rows that differ name what has changed and in what. It says "changed", never "wrong": look at it with `npm run look`, write the marks anew and let the commit say who asked for it. Its test case is the storage rack of 2026-12-25, a change nobody had asked for: put back, it turns the rows of rack and bed red and no other.
It cannot see what comes from the light of a scene, from smoke and fire, from numbers that are handed to the shader each frame, or how two things look beside each other. The second tier of the generator, the bound door and the turrets as pieces have marks, but do not stand on the stand.

## What the checks keep

In `dist`, by themselves the last three of each: saves by rules (`scenes`), pages and pictures (`look`), a folder of pictures for each page and painter (`shots`). Nothing goes within an hour of its last use, for another check may be at it.

## What became of the older checks

- `tools/fit-check.mjs` was rewritten. Its scenes are now parts: title, peace, first, windows, otters, things, things2, walls, goods, alarm, raid, beaten, lost, leave, dark, light, speed. It asks all it asked before, and does so without a picture.
- `tools/browser-check.mjs` is still there with all its questions, and runs as before with `plain`, `look` or `both`. Three parts were cut in two so that they can run side by side: table and dawn came out of day, chase out of raid. In `blind` a part begins with a save instead of playing the first day again; `first` and `day` still play it.
- Where each thing of the walk is asked now (`npm run behave -- <part>`):
  | Part | Asks about |
  |---|---|
  | first | title, options, both languages, the view and its edge, panels of rig, rack, tank and otter, arming an otter and sending it, moving things, the preview, the power bar, building a smelter, the question before a new game |
  | day | first steps, food, the stove |
  | table | the table of work, skills, a room, the cap on modules |
  | dawn | saves |
  | hand | steps laid in one drag, orders to an otter by right click and by button |
  | growth | workbench, turrets, research bench, projects, refinery, fuel |
  | gun | autocannon: lock, block of walls, mounting, card, save and load, fire |
  | base | the generator's second tier, a second module, more rigs, the way to shale |
  | outside | selecting outside, digging, waiting, driving, arriving |
  | raid | alarm, planning in a raid, turrets off and on, the note after it, the log, repairs |
  | chase | a raid while the machine drives |
  | fight | flame turret and shelled monsters |
  | dark | the warning, the dark era, the grace, the result |
  | still | anchoring, the automatic pause, being swallowed, digging, out of fuel |
  | lost | the end, with a save and without |
- Two questions are only asked with real drawing: the frame rate of a chase (`plain`), and the limits on draw calls, triangles and lights (`look`). They are in the row for the director's file.
- `tools/flash-check.mjs` is unchanged: by hand, for whatever shines or moves fast.
