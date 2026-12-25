# Checks: when to run what

`npm run check` before every push, always. The table says what comes on top of it. Everything that opens a page needs `npm run build` first and a Playwright with Chromium on the machine.

| What was changed | Run | Takes here |
|---|---|---|
| rules, numbers (`src/core`, `src/sim`, `src/config`) | no browser | |
| panels, windows, words, style | `npm run fit` | 1 min |
| what a click or key does, a window that opens, saves | `npm run behave -- <parts>`; all parts before the push | 2 min for all |
| the picture (`src/ui/look`, `stage.ts`) | `npm run look`, and look at the sheet | 15 s for a scene, 1 min for all |
| a file for the director | `npm run fit -- all all`, `npm run look -- all --base=<the last file's commit>`, `npm run behave -- all 1280x720 look`, `npm run behave -- all 1280x720 plain` | half an hour, 20 min of it the walk with `look` |
| the checks themselves | `node tools/check/faults.mjs` | half a minute |

The real walk with real drawing stays in the last but one row, once per file: it has found what no other check did, a light picture that was black by night and lamps that burn out.

## A page without its picture

There is no graphics card here, so one picture in the high quality takes about a second. With `#dev&blind` in the address the page runs whole: the rules, the panels, the mouse, the keys and what lies under a pixel, but nothing is drawn. Without `#dev` the word does nothing, and no option leads to it. `tools/check/kit.mjs` opens such pages; its list `AT` is the one place that names the buttons the new checks press.

The page has these for the tests, all only with `#dev`, on `nightMachine`: `blind(on)` stops the drawing or takes it up again; `hurry(ms)` lets the fastest speed play on for so many milliseconds more in every frame, so that hours pass in a moment; `rare(ms)` draws only so often; `film(seconds)` steps one picture by hand.

The saves the checks begin with are made by the rules themselves (`tools/scenes.ts`) and kept in `dist/scenes` until the rules change. Nothing of them is in the repository.

## `npm run fit -- [parts] [sizes]`

Every panel, card and window at 838x870, 960x870, 1680x900 and 1920x1080 (`all` as the second word: eleven sizes), in both languages: nothing outside the window or cut off, no boxes over each other, no words out of their box, every control reachable and, in small windows, at least 26 pixels. It finds controls and boxes by role, data attribute and style, never by place (`tools/check/survey.mjs`).
It cannot see what is wrong with the picture behind the panels, with colours, or with a panel that nothing opens. The fonts are those of this machine: a name that just fits here may not fit elsewhere.

## `npm run behave -- [parts] [size] [painter]`

The parts of `tools/browser-check.mjs`, each in a browser of its own, side by side: first, day, table, dawn, hand, growth, base, outside, raid, chase, fight, dark, still, lost. Real mouse, real keys. Only failures are printed; `VERBOSE=1` prints every question and its second. `CHECK_JOBS=2` when something else needs the machine.
With `look` or `plain` as the third word it draws for real and leaves its pictures in `dist/shots`: 20 and 4 minutes for all parts. The hours nobody looks at fly by there too; `tools/browser-check.mjs` called by itself plays them out as before.
Without a picture it cannot see that a thing is drawn wrongly or not at all, how long a picture takes, or a fault that needs the slowness of real drawing. The hours do not end at the same tick every time, so a fault that hangs on the hour is found in some runs only: the panel of research is a line too long when it says that nobody works there.

## `npm run look -- [scenes|all] [--base=commit] [--twice]`

Eight fixed scenes (`tools/check/still.mjs`): base, walls, raid, raidLight, plain, driving, dark, windows. The clock and the dice stand still, and the picture is taken after the same number of frames, so the same page gives the same picture. The commit is built once and kept in `dist/look`, and so is every picture. `dist/look/sheet.png` has a row for each scene that differs: before, after, and where. Without names it takes the scenes the changed files can touch (table `TOUCHES` in `tools/look.mjs`). It fails by itself when a picture is black, when triangles have vanished or when the page reports an error. Whether a change is good is for the eye.
It cannot see what moves wrongly, what goes wrong later than a second and a half into a scene (lamps that burn out), what stands in none of the scenes, or a difference below 8 of 255 or 0.01 % of the picture. When the rules differ too, things stand elsewhere, and the sheet shows that as well.

## What became of the older checks

- `tools/fit-check.mjs` was rewritten. Its scenes are now parts: title, peace, first, windows, otters, things, things2, walls, goods, alarm, raid, beaten, lost, leave, dark, light, speed. It asks all it asked before, and does so without a picture.
- `tools/browser-check.mjs` is still there with all its questions, and runs as before with `plain`, `look` or `both`. Three parts were cut in two so that they can run side by side: table and dawn came out of day, chase out of raid. In `blind` a part begins with a save instead of playing the first day again; `first` and `day` still play it.
- Two questions are only asked with real drawing: the frame rate of a chase (`plain`), and the limits on draw calls, triangles and lights (`look`). They are in the row for the director's file.
- `tools/flash-check.mjs` is unchanged: by hand, for whatever shines or moves fast.
