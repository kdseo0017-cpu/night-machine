# Director decisions

Newest last. Each entry: date, decision, and (where given) the reason. Claude records; only the director decides.

## 2026-12-18 — concept
- Target: PC first (Steam), English-speaking market.
- The base is a moving machine (a tracked land vehicle). Its engine draws power. Generator at the heart; its output splits three ways: **engine / home / defense**.
- Endless-night tone. Outside the machine is always dangerous. No scheduled day/night combat. *(2026-12-19: the moon still turns once every 24 hours, so there is a day, but it stays dim and overcast, in line with the director's 12-18 concept of darkness and a weak day. See the 2026-12-19 dark era lore.)*
- Raids are random, in the style of a storyteller that alternates tension and rest. **Every raid is announced by an alarm before contact.** (Surprise contact is deferred to later events.)
- Real time with pause and orders. No direct character control.
- **Clock freeze:** during a fight only slow processes stop (hunger, research, crops, journey days). Combat and the machine's movement keep running, so running away is possible. *(Superseded 2026-12-19: raids cannot be skipped by running away, and "combat" now means the lever is down. See the 2026-12-19 entry.)*
- Small elite crew of otters with names, traits, relationships and backstories. No personal weapons. Combat roles: crew a tower, one personal skill, first aid. *(Changed 2026-12-19: otters carry personal arms and do not crew turrets. See "2026-12-19 (later) — armed otters, turrets on their own, working title".)*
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

## 2026-12-19 — combat frame, time, map and checks
Status words: **Decided** (the director said so), **Leaning** (the director's current preference, not final), **Open** (not decided yet).

### Combat: what counts as combat
- **Decided — combat means the lever is down.** The machine is anchored and its turrets are switched on, with home power moved into the defenses. Every "during combat" rule below applies only in this state. A machine that is moving while monsters chase and hit it is in *peacetime*.
- **Decided — the machine has two states, anchored and moving.** While moving, turrets cannot fire (vibration and aiming), and otters cannot shoot either. Starting and anchoring both take a short delay; turrets cannot fire while the anchor is folding or deploying.
- **Decided — raids cannot be skipped by running away.** This replaces the 12-18 wording "so running away is possible". There is no artificial engine lock. Instead:
  1. monsters are faster than the machine;
  2. turrets cannot fire while moving;
  3. monsters follow to the end.
- **Decided — running to buy time while the outer walls hold is natural play.** An example is repairing the one thing that wins the fight. Because a chase is peacetime, work and repair go on during it.

### Combat: rules while the lever is down
- **Decided — the colony clock freezes during combat.** *(Narrowed later the same day: the clock freezes only while the lever is down and a raid is active. See "2026-12-19 (later) — lever and dark era".)*
- **Leaning — what pauses and what keeps running.** The director's split is not final.
  - Paused: physiology, routine and domestic work. That covers food spoilage, bed healing, routine mood changes, day and weather timers (the weather effects already in place stay), construction, hauling, cooking and research. Mood changes only from combat events.
  - Real time: first aid, door use, ammo and fuel resupply, carrying the wounded, and combat actions.
- **Decided — no repair and no new construction during combat.**
  - First aid during combat only stops bleeding and keeps a crew member alive. Health comes back only in bed.
  - Orders can be given at any time; the work happens after combat.
  - Domestic work cut off by combat keeps its progress and materials, and resumes afterwards.
- **Decided — anti-stall.** The goal is to stop keeping one monster alive for free domestic gains. Two parts:
  - monster behavior must keep fights from dragging on (one monster type for now);
  - the first-aid and repair limits above.

### Turrets, walls, doors, wrecks
- **Decided — turrets.**
  - Turrets are crafted at the workbench and built on top of walls. Attaching and detaching them costs no materials.
  - A turret sees out from anywhere in its own tile: on a straight wall it sees 180° outward and 180° inward, and on a corner it sees 270° outward.
  - Turrets on lone single-wall pillars are allowed.
- **Decided — range display.** Only tiles that are in range and actually visible are painted, along tile edges. Hidden tiles are hatched.
- **Decided — hit order is walls first.** When a wall falls, the turret on it drops and is wrecked in place.
- **Decided — every destroyed building becomes a wreck, not removed.** A wreck:
  - is passable floor rubble;
  - does not block sight;
  - has aggro 0 and no function;
  - breaks room checks;
  - is immune to further damage;
  - is restored by repair.
  - Ordering repair on a turret queues the wall under it first.
- **Decided — repair and refunds.**
  - Partly damaged buildings heal with time only, no materials. Materials are needed only to fix a wreck.
  - Cancelling construction refunds 100%.
  - Normal demolition refunds 50%, also for partly damaged buildings.
  - Fixing a wreck costs 25%, and demolishing rubble refunds 25%.
  - Destruction in combat drops 0%.
  - Per material, repair rounds up and demolition rounds down.
  - Construction frames are not targeted and cannot be hit.
  - A turret must be detached before its wall is demolished.
  - The rounding risk on cheap buildings is accepted.
- **Decided — wrecked turrets move only after repair.** Demolishing their rubble is allowed, so deck tiles never stay blocked.
- **Decided — doors.**
  - An open door lets monsters through. It closes on its own shortly after an otter passes (about 0.5–0.8 s).
  - Only living, moving units stop a door closing (a monster standing in it, an otter passing), not corpses or items.
  - A door has the same health as a wall of the same material.
  - Closed doors block sight; open doors do not.
  - A door lock toggle is required.
  - Doors cannot share a tile with turrets.
- **Decided — retreat is a player order.** A late-game two-line defense (outer sections and core sections) is left possible.

### Time, saves, randomness
- **Decided — one game hour is 30 s at 1× speed.**
  - It is a single constant, tunable between 25 and 37.5 s.
  - Reason: the base is compact and there is no outdoor activity. The value sets the meal and sleep rhythm and the daily throughput, not raid timing.
  - Movement and work speeds are in real seconds. Needs, growth, spoilage, natural healing and day/night run on game time.
- **Decided — saves.**
  - During development, old saves are discarded when the numbers change.
  - No migration code is written before the public demo.
  - On a version mismatch the game cleanly rejects the save or resets.
- **Decided — weather and raids use strictly separate random streams.** Changing weather logic must not change raid patterns or replays.

### Map, movement, mining
- **Decided — no fixed-base map.** Risk and reward rise as the machine nears its destination.
- **Decided — the MVP has no outdoor activity.**
  - Mining, farming and gathering all happen inside the machine.
  - Efficiency multipliers such as "moving gives 1.5×" are rejected.
- **Decided — continuous terrain from the start.** It is computed from the seed and coordinates, and only changed tiles are saved. The MVP world is a long forward-only strip of limited width: flat ground with rock obstacles, and a color that shifts with distance.
- **Decided — the drill mines endlessly while anchored (no depletion).**
- **Decided — a simple dark era in the MVP.**
  - It runs on a fixed cycle: for roughly 2–3 days in every ~10, standing still means game over. *(Refined later the same day: the dark era lasts 2 days to start with, and standing still at any point starts a 15-s grace before the machine is swallowed. See "2026-12-19 (later) — lever and dark era".)*
  - A warning comes first. If the machine is anchored when the dark era starts, there is a grace period to fold the anchor. *(Refined later the same day: the warning lasts 2 game hours and the grace is 15 s. See the later 2026-12-19 entries.)*
  - No raids come during the dark era.

### Checks, language, tools
- **Decided — invariant gates at two levels, both with raids and the dark era off.** Combat is checked separately by scenario tests.
  - Per-PR gate: the default 3-otter base runs 7 days with no intervention, with zero starvation, zero sleep collapse and zero job deadlocks.
  - Milestone gate: 30 days of survival with no intervention, with zero state drift and zero leaks.
  - Reason: otherwise a failure could come from a domestic bug, an unfair raid or a weak bot, and bot code that the real game never uses would need fixing every time combat changes.
- **Decided — Korean ships in the first release.** It is machine-translated and reviewed by the director, a native speaker.
- **Decided — release builds keep the debug tools behind a RimWorld-style developer mode toggle.**

### Leaning (not final)
- Otters carry personal arms. This is the director's preference and is still being discussed. *(Decided later the same day. See "2026-12-19 (later) — armed otters, turrets on their own, working title".)*
- Moving turrets during combat is allowed. A turret is off while it moves; the trade is one turret's and one otter's firepower for strength where monsters gather.
- Expansion: each support (wheel) adds a square open steel deck block (7×7 to 10×10). Building happens only on decks, and the machine grows only while anchored.
- Separate domestic and combat screens.

### Open
- Whether the colony clock freezes when the lever is down while no raid is active. *(Decided later the same day; see "2026-12-19 (later) — lever and dark era".)*
- What happens to monsters still chasing when the dark era starts. *(Decided later the same day; see "2026-12-19 (later) — lever and dark era".)*
- Since a chase is peacetime and repair works during it, the crew's repair speed against a monster's wall damage now decides whether a raid can be dragged out forever. This is to be settled with monster behavior.
- Whether darkness affects combat rules (searchlights). Turret operation (automatic or crewed) and ammo. Mortars and sniper turrets come after these.

## 2026-12-19 (later) — lever and dark era

### Lever
- **Decided — the colony clock freezes only while the lever is down and a raid is active.** A raid is active from its alarm until the last monster dies. Lowering the lever cannot buy free time.
- **Decided — the lever is locked until a raid's alarm sounds.** At the alarm it lights up and can be pulled.
- **Decided — after the raid, the player raises the lever by hand.**
  - Until then the machine is still in combat: no repair or construction, and the rooms stay dark. The colony clock runs again, though.
  - Once raised after the raid, the lever locks again.
- *Claude's reading (not stated by the director):* during a raid the lever can be raised and lowered freely. While it is raised the machine is in peacetime and the colony clock runs.
- **Decided — anchoring and departing each take 5 s.**
  - Reason: 8 s would be tolerable only the first time or two.
  - Turrets cannot fire during these 5 s.
  - *Claude's reading:* the 5 s covers both lowering and folding the anchor, engine start included.

### Dark era lore
- **Decided — the eclipse.**
  - The moon turns once every 24 hours, which gives day and night.
  - Separately, a long total eclipse comes when the sun, the giant parent planet and the moon line up. The MVP uses a fixed 10-day cycle; it may become irregular later.
  - For several days there is absolute darkness, and the remnant of a superintelligence on the parent planet swallows everything that stands still.
  - Lights do not protect.
  - This fits the 12-18 tone rule: an anomaly with one consistent rule, not a light mechanic.

### Dark era rules
- **Decided — no new raids start during the dark era warning.**
- **Decided — monsters still present when the dark era begins are swallowed by the dark and vanish within 3 s.**
  - Presentation goal: a threatening enemy instantly overwhelmed by cosmic horror.
  - The MVP shows a simple version (darkness sweeps in, the monsters disappear). The full effect waits for the art overhaul.
  - *Claude's handling:* monsters deal no damage during the 3-s vanish.
- **Decided — the run-and-hold escape is allowed.** The machine runs from a raid that began just before the warning, the walls hold, and the dark swallows the monsters.
  - It is an intended high-risk gamble and a signature horror moment.
  - It is possible only in the short window before each dark era, not as a standing way to skip raids.
  - Turrets cannot fire while moving, so the walls take the damage, and wrecks cost 25% to fix.
  - No slowdown rule is added.
- **Decided — standing still during the dark era starts a 15-s grace.** This applies at the dark era's start or at any later point. If the machine is not moving when the grace ends, it is swallowed (game over).
  - Reason: a misclick on "anchor" must not end the game at once.
  - A machine that stalls for lack of fuel or power also gets a tense last chance to restart while the dark closes in.
- **Starting value — the dark era lasts 2 days in each 10-day cycle.** It is a config value inside the director's "2–3 days".

### Open
- Warning length: 1 game hour (30 s at 1×) or 2 game hours (1 min). It is a config value. The run-and-hold gamble must last at least the warning length. *(Decided later the same day: 2 game hours. See the last entry.)*
- Whether monsters get inside when a wall breaks during a run. Wrecked walls are passable, and nothing can shoot while moving. This is to be settled with monster behavior.
- An auxiliary generator is not a decided device yet; the director used it as an example of a restart tool. It belongs to the generator topic.

## 2026-12-19 (later) — dark era warning
- **Decided — the dark era warning lasts 2 game hours (1 min at 1× speed).** It is a config value.
  - No new raids start during the warning, so the run-and-hold gamble must last at least 1 minute.
  - Reason: mood. The director had named 2 hours as the option "for atmosphere".

## 2026-12-19 (later) — armed otters, turrets on their own, working title
- **Decided — otters carry personal arms.** Guns and turrets are both crafted at the workbench.
- **Decided — otters do not crew turrets.** A turret fires on its own while the lever is down and it has power.
  - From the 12-18 combat roles, "crew a tower" is dropped; "one personal skill" and "first aid" stay.
  - Still open, to settle with monster behavior and turret use: where otters shoot from (a firing platform inside the wall, doorways and breaches, or indoors only); whether otters refill turret ammo; and whether otters may shoot at monsters that got inside while the machine is moving.
- **Decided — the working title "Night Machine" stays for now.** The final name is chosen later, before the Steam store page opens, after a proper name and trademark check.
  - *Note:* a Steam game called Night Machine already exists, so this title is for internal use, not public promotion.
