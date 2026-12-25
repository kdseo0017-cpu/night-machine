# Checks: when to run what

`npm run check` before every push, always. The table says what comes on top of it. All commands need `npm run build` first; the ones in the browser need Playwright with a Chromium.

| What was changed | Run | Takes here |
|---|---|---|
| rules, numbers (`src/core`, `src/sim`, `src/config`) | no browser | |
| panels, windows, words, style (`src/ui`, not `look/`) | `npm run fit` | under a minute |

## A page without its picture

There is no graphics card here, so one picture in the high quality takes about a second. With `#dev&blind` in the address the page runs whole: the rules, the panels, the mouse, the keys and what lies under a pixel, but nothing is drawn. Without `#dev` the word does nothing, and no option leads to it. `tools/check/kit.mjs` opens such pages; its list `AT` is the one place that names the buttons the checks press.

The page has these for the tests, all only with `#dev`, on `nightMachine`: `blind(on)` draws again from now on or stops; `hurry(ms)` lets the fastest speed play on for so many milliseconds more in every frame, so that hours pass in a moment; `rare(ms)` draws only so often; `film(seconds)` steps one picture by hand.

The saves the checks begin with are made by the rules themselves (`tools/scenes.ts`) and kept in `dist/scenes` until the rules change.

## `npm run fit -- [parts] [sizes]`

Every panel, card and window at 838x870, 960x870, 1680x900 and 1920x1080 (`all` as the second word: eleven sizes), in both languages: nothing outside the window or cut off, no boxes over each other, no words out of their box, every control reachable and, in small windows, at least 26 pixels. It finds controls and boxes by role, data attribute and style, never by place (`tools/check/survey.mjs`).
It cannot see what is wrong with the picture behind the panels, with colours, or with a panel that nothing opens. The fonts are those of this machine: a name that just fits here may not fit elsewhere.
