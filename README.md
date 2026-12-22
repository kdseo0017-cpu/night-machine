# Night Machine

A colony survival game about a small crew living aboard a huge tracked machine that crawls through an
endless night toward a destination. The machine's generator feeds three things at once — the engine,
the home, and the defenses — and when the alarm sounds, someone has to pull the lever.

**Status:** pre-production. The first playable is one battle: five raids on a finished base, to judge how combat
feels. The domestic systems come in later builds; the design document is being written.

## Layout
```
src/core/     deterministic engine: ticks, clocks, RNG streams, commands, events, save/load, replay
src/sim/      game state and rules: the base grid, pathfinding, and the battle (src/sim/battle)
src/config/   every balance number
src/ui/       the browser game: picture, light, sound, panels, mouse; it only sends commands
tools/        build script and command-line tools (determinism check, self-play bots, replay, browser check)
docs/         decisions log, architecture, design document, validated specs
```

## Develop
```bash
npm install
npm run check
```
Requires Node 22 or newer. The build writes the whole game into one file, `dist/night-machine.html`: open it in a
desktop browser. `#seed=123` after the file name starts that battle.

```bash
node dist/tools/selfplay.mjs 200 weak,normal      # bots play 200 battles each; balance report
node dist/tools/replay.mjs record.json            # replays a record saved in the game
node tools/browser-check.mjs 1280 720 shots       # plays a battle with a real mouse (needs Playwright)
```
