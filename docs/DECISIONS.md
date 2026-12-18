# Director decisions

Newest last. Each entry: date, decision, and (where given) the reason. Claude records; only the director decides.

## 2026-12-18 — concept
- Target: PC first (Steam), English-speaking market.
- The base is a moving machine (a tracked land vehicle). Its engine draws power. Generator at the heart; its output splits three ways: **engine / home / defense**.
- Endless-night tone. Outside the machine is always dangerous. No scheduled day/night combat.
- Raids are random, in the style of a storyteller that alternates tension and rest. **Every raid is announced by an alarm before contact.** (Surprise contact is deferred to later events.)
- Real time with pause and orders. No direct character control.
- **Clock freeze:** during a fight only slow processes stop (hunger, research, crops, journey days). Combat and the machine's movement keep running, so running away is possible.
- Small elite crew of otters with names, traits, relationships and backstories. No personal weapons. Combat roles: crew a tower, one personal skill, first aid.
- Long campaign with an ending.
- The MVP focuses on the core with minimal graphics, to judge the *feel*. It must contain both hooks:
  1. crew members visibly working through a fixed job order (climate control, farming, workbench, research bench, bedrooms);
  2. the lever scene: home power floods into the defenses and the rooms go dark one by one.
- Repository in English; conversations with the director in Korean.
- Process: foundations are specified first; game rules are found by prototype iteration; only validated rules become short specs with locked tests. The game must be playable and balanceable by AI agents, headless.
- Graphics stay minimal (playable frames only) until a later art overhaul.

## 2026-12-18 — after playing the first prototype
- The prototype (in the previous repository) felt clearly more exciting and tense than the old game and "has taste", but it was hard to understand and tried to hold too much.
- The whole game is rebuilt in this new repository.
- The old game's "five axes plus space" survival design is to be re-examined and built upon.
- The old game's farming, research, crafting and morale systems may be carried over; the director shaped that home-management engine personally. The latest idea document (v2.0) is the reference version.

## 2026-12-18 — tone and threats
- **No ghosts, no light-based mechanics, no unintuitive fantasy-like elements.**
- Tone reference: the "anomaly" flavor of hard science fiction — unexplained, uncanny phenomena handled with consistent, physical rules. The game must not look like a clone of an existing colony sim; the reference is for tone only.
- Next step: rewrite the v2.0 idea document together into the new game's design document v1.0, cutting what does not fit and adapting what is close.

## 2026-12-18 — repository
- New public repository `night-machine`. During the initial build-out, commits go straight to `main` with no pull requests.
