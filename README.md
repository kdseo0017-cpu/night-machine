# Night Machine

A colony survival game about a small crew living aboard a huge tracked machine that crawls through an
endless night toward a destination. The machine's generator feeds three things at once — the engine,
the home, and the defenses — and when the alarm sounds, someone has to pull the lever.

**Status:** pre-production. Build 1 is playable: dig shale and ore, make steel, build turrets, hold out against raids
that a growing signal calls in, and drive through the dark era on the fuel you put by. There are two starts, from the
beginning and one day before the dark. Food, rooms and the otters' daily life come in later builds; the rules for them
are in `docs/design/`.

## Layout
```
src/core/     deterministic engine: ticks, clocks, RNG streams, commands, events, save/load, replay
src/sim/      game state and rules: the base grid, pathfinding, and build 1 (src/sim/battle)
src/config/   every balance number
src/ui/       the browser game: picture, light, sound, panels, mouse; it only sends commands
tools/        build script and command-line tools (determinism check, self-play bots, replay, browser check)
docs/         decisions log, open questions, architecture, design documents
```

## Develop
```bash
npm install
npm run check
```
Requires Node 22 or newer. The build writes the whole game into one file, `dist/night-machine.html`: open it in a
desktop browser. `#seed=123` after the file name gives a new game that seed; `#dev` opens the developer mode. The game
keeps one save in the browser, made at every dawn, by hand, and on the way to the title.

```bash
node dist/tools/selfplay.mjs 40 all               # every bot plays 40 games through the first dark era
node dist/tools/selfplay.mjs 20 sensible days=25  # one bot plays 20 games on to day 25
node dist/tools/replay.mjs record.json            # replays a record saved in the game
node tools/build.mjs outside                      # dist/outside.html: the mining outside, to look at
node tools/build.mjs range                        # dist/firing-range.html: every weapon at work, before and after
node tools/browser-check.mjs 1280 720 shots       # plays both starts with a real mouse (needs Playwright)
```
