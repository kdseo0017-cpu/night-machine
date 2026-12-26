# Night Machine

A colony survival game about a small crew living aboard a huge tracked machine that crawls through an
endless night toward a destination. The machine's generator feeds three things at once — the engine,
the home, and the defenses — and when the alarm sounds, someone has to pull the lever.

**Status:** in active development; playable builds are made on the branch `claude/build-3-play-notes`.
This branch, `main`, has the newest documents but old code.

## Layout
```
src/core/     deterministic engine: ticks, clocks, RNG streams, commands, events, save/load, replay
src/sim/      game state and systems
src/config/   every balance number
tools/        build script and command-line tools (determinism check; self-play later)
docs/         decisions log, architecture, design documents, art direction, open questions, branch list
```

## Develop
```bash
npm install
npm run check
```
Requires Node 22 or newer.
