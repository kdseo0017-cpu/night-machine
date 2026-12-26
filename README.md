# Night Machine

A colony survival game about a small crew living aboard a huge tracked machine that crawls through an
endless night toward a destination. The machine's generator feeds three things at once — the engine,
the home, and the defenses — and when the alarm sounds, someone has to pull the lever.

**Status:** in active development; the trunk is the branch `claude/build-3-pause`, where work is joined;
`claude/build-3-play-notes` always points at the last file given to the director.
The branch `main` has the newest documents but old code.

## Layout
```
src/core/     deterministic engine: ticks, one clock, RNG streams, commands, events, save/load, replay
src/sim/      game state and rules: the base grid, pathfinding, and the game itself (src/sim/battle)
src/config/   every balance number
src/ui/       the browser game: picture, light, sound, panels, mouse; it only sends commands
tools/        build script and command-line tools (determinism check, self-play bots, replay, browser check)
docs/         decisions log, architecture, design documents, art direction, open questions, branch list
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
node tools/build.mjs range                        # dist/firing-range.html: every weapon at work, before and after
node tools/browser-check.mjs 1280 720 shots       # plays both starts with a real mouse (needs Playwright)
```
