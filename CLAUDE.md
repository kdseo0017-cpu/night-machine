# Night Machine — working rules for Claude

## Language
- Everything in this repository is English: code, comments, docs, commit messages.
- Talk with the director in Korean, in plain words. The director does not read code; explain results, not implementation.

## Where the design lives
- The design document is written with the director in a question-and-answer loop and lands in `docs/design/` (English). Until a section is written there, it is not a rule.
- `docs/DECISIONS.md` is the log of director decisions, newest last, with dates. Never contradict it; if new work needs a change, ask the director and add a new entry.
- The newest log is always the one on `main` (`git show origin/main:docs/DECISIONS.md`); the copy on a working branch may be behind. Where two entries differ, the later one holds.
- Only rules validated by play (human or bots) get a short spec in `docs/spec/` and a locked test.
- Do not invent rules, numbers or lore that the director has not approved. When something is missing, propose it in the chat with a recommendation and wait for approval before building it.

## Architecture (see `docs/ARCHITECTURE.md`)
- `src/core/` is the engine: fixed tick, one clock (two, real and colony, until the 13th file), named RNG streams stored in the world, commands, events, save/load, hashing, replay. Game-agnostic in behavior; no game rules here.
- `src/sim/` is the game: state, systems, command handlers. Plain data state, deterministic systems.
- `src/config/` holds every balance number. Systems read numbers from the config, never inline.
- `src/ui/` is the browser front end. It sends the same commands the bots send and never mutates state directly.
- Hard rules for `src/core`, `src/sim` and `src/config` (enforced by tests and `tsconfig.engine.json`): no `Math.random`, `Date`, `performance.now`, timers, DOM, Node modules, packages or global mutable state; imports only from those three folders. Randomness comes from `ctx.rng('<stream>')`, one stream per domain.
- Every outside change is a command, including debug tools (`debug.*` commands; release builds accept them only while the player-facing developer mode option is on). The UI never writes to the world.
- Content is data: records in config tables looked up by id; systems read properties and tags, never content names (`kind === 'freezerRack'` is forbidden; switching on command, job or event types is fine). Assets are referenced by id through a manifest.
- No player-visible text in code or content records: the sim emits keys, the UI translates them with `t('key')` (English source; Korean ships in the first release).
- Do not build modding features now (mod loader, workshop integration, script sandbox).
- State must stay JSON-plain (no classes, Maps, `undefined`, `NaN`). Saves and hashes depend on it.
- Add the smallest state a rule needs when the rule is added. Do not pre-build large entities.

## Tests
- Tests derive expected values from the config, so tuning numbers does not break them. A spec value the director fixed is pinned in exactly one place.
- Every new system gets a determinism-relevant test (same seed + commands = same hash still holds) for free through `npm run determinism`; add it to the scripted command set in `tools/determinism.ts` when you add commands.
- Invariants are a required layer: when a rule can be stated as "always", add an invariant for it and check it every step in the headless runs (see `docs/ARCHITECTURE.md`, Invariants).

## Commands
```bash
npm run typecheck    # tsc --noEmit (strict), plus the engine-only config (no DOM, no Node)
npm test             # vitest
npm run determinism  # same seed + commands => same hash; save/load and replay agree
npm run check        # all of the above + build (this is what CI runs)
```

## Git
- The game is built on one trunk, `claude/build-3-play-notes`; the 14th file is joined on `claude/build-3-pause` until it is merged into the trunk. Only the trunk's keeper merges into it. `main` holds the newest documents (`docs/DECISIONS.md` above all) and is far behind in code: never start code from `main` and push no code to it. No pull requests unless the director asks. Which branch is alive: `docs/BRANCHES.md`.
- Run `npm run check` once before code goes to the trunk's keeper; while working, run the tests of what you touch. A change of documents or pictures alone needs no check.
- This repository is public. Never commit personal information, credentials, or private documents. Summarize ideas from private design notes in your own words; do not paste them.

## Main session and subagents

- Sessions that lead the hardest code run on Opus at effort `high`, sessions that lead ordinary code at `medium`; above `high` only when the director asks, such as for a large review (director, 2026-12-25).
- Agent files name a model family (`sonnet`, `opus`), not a version, so they follow the newest release of that family.
- Subagent effort is capped at `medium` by `CLAUDE_CODE_SUBAGENT_EFFORT` in `.claude/settings.json` (director decision 2026-12-19). Subagents without an `effort` field, and workflow agents, run at `medium` instead of inheriting the main session's level.
- Exception: spawn the final review agent with effort `high` in the Agent call.
- This applies only in single-repository sessions; multi-repository cloud sessions do not read a repository's settings `env`.
- Project agents live in `.claude/agents/` (director decision 2026-12-19; models and efforts updated 2026-12-22). Agents with an `effort` field keep their own value: the cap applies only to subagents without one.
  - `explorer` (sonnet, low): read-only code location index — files, symbols, references, signatures as `path:line` quotes. No doc comparison or design judgment.
  - `implementer-core` (opus, medium): core logic where several systems mesh (engine core, save/replay, cross-system logic) and rendering-pipeline code, after contracts, config and failing tests are committed.
  - `implementer` (sonnet, medium): closed-scope work inside one system, after contracts, config and failing tests are committed; hands core logic back.
  - Implementers never touch protected paths (docs, contracts, config, tests, tooling) and never change git state. Only the main session commits, after checking `git diff` against `HEAD` and running `npm run check`.

## Review
- Milestones are checked by an independent review agent (Opus, effort `high`) that did not write the code; the director may also ask outside reviewers. Keep each milestone's changes easy to review: a short summary of what changed, what was decided by whom, and what was interpreted by Claude.
