# Director decisions

Newest last. Each entry: date, decision, and (where given) the reason. Claude records; only the director decides.

## 2026-12-18 — concept
- Target: PC first (Steam), English-speaking market.
- The base is a moving machine (a tracked land vehicle). Its engine draws power. Generator at the heart; its output splits three ways: **engine / home / defense**. *(Refined 2026-12-21: the tracks are track pods at the machine's corners, not long side tracks. See "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".)* *(Changed 2026-12-26: from the 14th file the engine burns fuel directly and takes no power. See addendum 46.)*
- Endless-night tone. Outside the machine is always dangerous. No scheduled day/night combat. *(2026-12-19: the moon still turns once every 24 hours, so there is a day, but it stays dim and overcast, in line with the director's 12-18 concept of darkness and a weak day. See the 2026-12-19 dark era lore.)*
- Raids are random, in the style of a storyteller that alternates tension and rest. **Every raid is announced by an alarm before contact.** (Surprise contact is deferred to later events.)
- Real time with pause and orders. No direct character control.
- **Clock freeze:** during a fight only slow processes stop (hunger, research, crops, journey days). Combat and the machine's movement keep running, so running away is possible. *(Superseded 2026-12-19: raids cannot be skipped by running away, and "combat" now means the lever is down. See the 2026-12-19 entry.)*
- Small elite crew of otters with names, traits, relationships and backstories. No personal weapons. Combat roles: crew a tower, one personal skill, first aid. *(Changed 2026-12-19: otters carry personal arms and do not crew turrets. See "2026-12-19 (later) — armed otters, turrets on their own, working title".)*
- Long campaign with an ending.
- The MVP focuses on the core with minimal graphics, to judge the *feel*. It must contain both hooks:
  1. crew members visibly working through a fixed job order (climate control, farming, workbench, research bench, bedrooms);
  2. the lever scene: home power floods into the defenses and the rooms go dark one by one. *(Changed 2026-12-20: the rooms do not black out; they change from warm light to cold blue-grey emergency light while the heart generator and orange power lines glow. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)* *(Changed 2026-12-23. See "2026-12-23 (addendum 11) — the director's eye: too many colours aboard; who checks the pictures".)* *(Changed 2026-12-23, the part about the power lines: the lines stay dark. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- Repository in English; conversations with the director in Korean.
- Process: foundations are specified first; game rules are found by prototype iteration; only validated rules become short specs with locked tests. The game must be playable and balanceable by AI agents, headless.
- Graphics stay minimal (playable frames only) until a later art overhaul. *(Changed 2026-12-22: graphics work is speeded up now, on branches of its own. See "2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead".)*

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
- New public repository `night-machine`. During the initial build-out, commits go straight to `main` with no pull requests. *(Changed 2026-12-25: the game is built on one trunk, claude/build-3-play-notes; main takes documents until the trunk is merged.)* *(Changed 2026-12-26: the trunk is claude/build-3-pause.)*

## 2026-12-19 — combat frame, time, map and checks
Status words: **Decided** (the director said so), **Leaning** (the director's current preference, not final), **Open** (not decided yet).

### Combat: what counts as combat
- **Decided — combat means the lever is down.** The machine is anchored and its turrets are switched on, with home power moved into the defenses. Every "during combat" rule below applies only in this state. A machine that is moving while monsters chase and hit it is in *peacetime*. *(Changed 2026-12-26: from the 14th file turrets may fire and the lever may be down while the machine drives, with less accuracy. See addendum 46.)*
- **Decided — the machine has two states, anchored and moving.** While moving, turrets cannot fire (vibration and aiming), and otters cannot shoot either. Starting and anchoring both take a short delay; turrets cannot fire while the anchor is folding or deploying. *(Changed 2026-12-20: otters now shoot whatever the lever; while the machine moves, shots at outside targets that do not move with it lose a lot of accuracy. Turrets are unchanged. See "2026-12-20 — otter guns, combat gear, rack".)* *(Changed 2026-12-26: from the 14th file turrets may fire and the lever may be down while the machine drives, with less accuracy. See addendum 46.)*
- **Decided — raids cannot be skipped by running away.** This replaces the 12-18 wording "so running away is possible". There is no artificial engine lock. Instead: *(Confirmed 2026-12-24: this stands with free movement too. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere", "Correction".)*
  1. monsters are faster than the machine; *(Changed 2026-12-20: twice as fast. See "2026-12-20 — monster behavior, speed, alarm, gear swap".)*
  2. turrets cannot fire while moving; *(Changed 2026-12-26: from the 14th file turrets may fire and the lever may be down while the machine drives, with less accuracy. See addendum 46.)*
  3. monsters follow to the end.
- **Decided — running to buy time while the outer walls hold is natural play.** An example is repairing the one thing that wins the fight. Because a chase is peacetime, work and repair go on during it. *(Confirmed 2026-12-24: this stands with free movement too. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere", "Correction".)*

### Combat: rules while the lever is down
- **Decided — the colony clock freezes during combat.** *(Narrowed later the same day: the clock freezes only while the lever is down and a raid is active. See "2026-12-19 (later) — lever and dark era".)* *(Changed 2026-12-26: from the 14th file the colony clock no longer stops in a fight. See addendum 46.)*
- **Leaning — what pauses and what keeps running.** The director's split is not final.
  - Paused: physiology, routine and domestic work. That covers food spoilage, bed healing, routine mood changes, day and weather timers (the weather effects already in place stay), construction, hauling, cooking and research. Mood changes only from combat events.
  - Real time: first aid, door use, ammo and fuel resupply, carrying the wounded, and combat actions. *(Changed 2026-12-20: nothing uses ammo now — turrets run on power and otters' guns need none — so only fuel resupply is left here. See "2026-12-20 — walking directions, otter gun ammo, darkness".)* *(2026-12-20, Claude's reading: fuel now burns only on the colony clock, so nothing is refuelled while the clock is frozen, and fuel resupply drops out too. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)* *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*
- **Decided — no repair and no new construction during combat.**
  - First aid during combat only stops bleeding and keeps a crew member alive. Health comes back only in bed.
  - Orders can be given at any time; the work happens after combat.
  - Domestic work cut off by combat keeps its progress and materials, and resumes afterwards.
- **Decided — anti-stall.** The goal is to stop keeping one monster alive for free domestic gains. Two parts:
  - monster behavior must keep fights from dragging on (one monster type for now);
  - the first-aid and repair limits above.

### Turrets, walls, doors, wrecks
- **Decided — turrets.**
  - Turrets are crafted at the workbench and built on top of walls. Attaching and detaching them costs no materials. *(Refined 2026-12-20: this holds for every turret kind, the mortar included; turrets are never built on floor tiles. See "2026-12-20 — mortar placement, aim and blast; placement preview".)*
  - A turret sees out from anywhere in its own tile: on a straight wall it sees 180° outward and 180° inward, and on a corner it sees 270° outward. *(Changed 2026-12-25: a turret on a corner also sees and shoots into the base. See "2026-12-25 (addendum 34) — build 3 with shelled monsters played: corner turrets, no stock targets, fronts of machines, a light version".)*
  - Turrets on lone single-wall pillars are allowed.
- **Decided — range display.** Only tiles that are in range and actually visible are painted, along tile edges. Hidden tiles are hatched. *(Refined 2026-12-20: while a turret is being placed, the painted area has a white edge that fades inward, and the tile it will take shows green or red. See "2026-12-20 — mortar placement, aim and blast; placement preview".)* *(Changed 2026-12-26: nothing is hatched any more; a field of fire shows only what can really be hit. See "2026-12-26 (addendum 43) — the 12th file played: clicks, building on what stands, the otters' guns, food, and the weapons' looks".)*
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
  - Partly damaged buildings heal with time only, no materials. Materials are needed only to fix a wreck. *(Changed 2026-12-20: clarified — otters repair partial damage without materials; nothing heals on its own. See "2026-12-20 — monster behavior, speed, alarm, gear swap".)*
  - Cancelling construction refunds 100%.
  - Normal demolition refunds 50%, also for partly damaged buildings. *(Changed 2026-12-24 for walls: all steel, no stone. See "2026-12-24 (addendum 24) — the wall track: seven steps of wall, each opened by a material and research".)*
  - Fixing a wreck costs 25%, and demolishing rubble refunds 25%.
  - Destruction in combat drops 0%.
  - Per material, repair rounds up and demolition rounds down.
  - Construction frames are not targeted and cannot be hit.
  - A turret must be detached before its wall is demolished.
  - The rounding risk on cheap buildings is accepted.
- **Decided — wrecked turrets move only after repair.** Demolishing their rubble is allowed, so deck tiles never stay blocked.
- **Decided — doors.**
  - An open door lets monsters through. It closes on its own shortly after an otter passes (about 0.5–0.8 s). *(Changed 2026-12-20: 0.6 s. See "2026-12-20 — base grid answers".)*
  - Only living, moving units stop a door closing (a monster standing in it, an otter passing), not corpses or items.
  - A door has the same health as a wall of the same material. *(Changed 2026-12-25: a door has 70% of the health of a wall of its step. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)* *(Changed 2026-12-25: weak spots and the door with 70% of its wall are withdrawn; a softer pull to the generator and the gate is being measured. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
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
- **Decided — the MVP has no outdoor activity.** *(Changed 2026-12-23: outside work enters the MVP. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Mining, farming and gathering all happen inside the machine. *(Changed 2026-12-23 for stone and ore. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Efficiency multipliers such as "moving gives 1.5×" are rejected.
- **Decided — continuous terrain from the start.** It is computed from the seed and coordinates, and only changed tiles are saved. The MVP world is a long forward-only strip of limited width: flat ground with rock obstacles, and a color that shifts with distance. *(Refined 2026-12-22: rocks block movement and sight as two separate properties. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)* *(2026-12-21: the MVP still runs forward only; after the MVP the travel direction follows the destination on the map. See "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".)* *(Changed 2026-12-24: not forward only; the machine can drive anywhere, crushing ordinary rocks in its way. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Decided — the drill mines endlessly while anchored (no depletion).** *(Refined 2026-12-20: otters work the drill and it draws power while it runs; in the MVP it mines one thing at a time, fuel ore or materials, as the player chooses. See "2026-12-20 — fuel only while running; the drill; no restart tool".)* *(Changed 2026-12-22: what it mines is ore or shale, the new name for "fuel ore". See "2026-12-22 (later) — storage racks, room bonuses, materials and devices, repair speed, feedback on the first playable".)* *(Changed 2026-12-23: stone and ore are dug outside from veins that run out; a rig pumps shale. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-24: from build 3 on a shale field runs dry. See "2026-12-24 (addendum 21) — rigs and shale fields in build 3".)*
- **Decided — a simple dark era in the MVP.**
  - It runs on a fixed cycle: for roughly 2–3 days in every ~10, standing still means game over. *(Refined later the same day: the dark era lasts 2 days to start with, and standing still at any point starts a 15-s grace before the machine is swallowed. See "2026-12-19 (later) — lever and dark era".)* *(Changed 2026-12-24: rarer and longer, numbers open. See "2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook".)*
  - A warning comes first. If the machine is anchored when the dark era starts, there is a grace period to fold the anchor. *(Refined later the same day: the warning lasts 2 game hours and the grace is 15 s. See the later 2026-12-19 entries.)* *(Changed 2026-12-22: one dark era now has 30 s of standing in all, at most 15 s at a stretch. See "2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead".)*
  - No raids come during the dark era. *(Changed 2026-12-26: the great battles of the demo happen inside the first dark era. See addendum 55.)*

### Checks, language, tools
- **Decided — invariant gates at two levels, both with raids and the dark era off.** Combat is checked separately by scenario tests.
  - Per-PR gate: the default 3-otter base runs 7 days with no intervention, with zero starvation, zero sleep collapse and zero job deadlocks.
  - Milestone gate: 30 days of survival with no intervention, with zero state drift and zero leaks. *(See also "2026-12-24 (addendum 32) — first numbers for the new rhythm: a raid every four days, the first dark era around day 25 for four days".)* *(Changed 2026-12-26: the first dark era comes on day 29 for testing. See addendum 56.)*
  - Reason: otherwise a failure could come from a domestic bug, an unfair raid or a weak bot, and bot code that the real game never uses would need fixing every time combat changes.
- **Decided — Korean ships in the first release.** It is machine-translated and reviewed by the director, a native speaker.
- **Decided — release builds keep the debug tools behind a RimWorld-style developer mode toggle.**

### Leaning (not final)
- Otters carry personal arms. This is the director's preference and is still being discussed. *(Decided later the same day. See "2026-12-19 (later) — armed otters, turrets on their own, working title".)*
- Moving turrets during combat is allowed. A turret is off while it moves; the trade is one turret's and one otter's firepower for strength where monsters gather. *(Changed 2026-12-25: turrets are not moved during a raid. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)*
- Expansion: each support (wheel) adds a square open steel deck block (7×7 to 10×10). Building happens only on decks, and the machine grows only while anchored. *(Decided 2026-12-21: the machine is built from identical square modules, open steel decks added from materials while anchored, and it starts with one. See "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".)*
- Separate domestic and combat screens.

### Open
- Whether the colony clock freezes when the lever is down while no raid is active. *(Decided later the same day; see "2026-12-19 (later) — lever and dark era".)*
- What happens to monsters still chasing when the dark era starts. *(Decided later the same day; see "2026-12-19 (later) — lever and dark era".)*
- Since a chase is peacetime and repair works during it, the crew's repair speed against a monster's wall damage now decides whether a raid can be dragged out forever. This is to be settled with monster behavior. *(Changed 2026-12-20: decided — one otter repairs at 0.75× one monster's wall damage, one otter per wall tile. See "2026-12-20 — monster lab round 1: repair, melee, breaches, dark era".)*
- Whether darkness affects combat rules (searchlights). Turret operation (automatic or crewed) and ammo. Mortars and sniper turrets come after these. *(Turret operation was decided later the same day: automatic. See "2026-12-19 (later) — armed otters, turrets on their own, working title".)* *(Changed 2026-12-20: turret ammo is decided — turrets use power only, with no ammo, now and later. Darkness and searchlights stay open. See "2026-12-20 — strike spots, firing steps, turret power, swarm".)* *(Changed later on 2026-12-20: darkness is decided too — no rule effect in the MVP, and searchlights are for looks only. See "2026-12-20 — walking directions, otter gun ammo, darkness".)* *(Changed later on 2026-12-20: the MVP has a mortar; the sniper turret comes later. See "2026-12-20 — crowd push, MVP turrets".)*

## 2026-12-19 (later) — lever and dark era

### Lever
- **Decided — the colony clock freezes only while the lever is down and a raid is active.** A raid is active from its alarm until the last monster dies. Lowering the lever cannot buy free time. *(Changed 2026-12-26: from the 14th file the colony clock no longer stops in a fight. See addendum 46.)*
- **Decided — the lever is locked until a raid's alarm sounds.** At the alarm it lights up and can be pulled.
- **Decided — after the raid, the player raises the lever by hand.**
  - Until then the machine is still in combat: no repair or construction, and the rooms stay dark. The colony clock runs again, though. *(Changed 2026-12-20: the rooms stay on cold blue-grey emergency light, not dark. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)* *(Changed 2026-12-23. See "2026-12-23 (addendum 11) — the director's eye: too many colours aboard; who checks the pictures".)*
  - Once raised after the raid, the lever locks again.
- *Claude's reading (not stated by the director):* during a raid the lever can be raised and lowered freely. While it is raised the machine is in peacetime and the colony clock runs.
- **Decided — anchoring and departing each take 5 s.**
  - Reason: 8 s would be tolerable only the first time or two.
  - Turrets cannot fire during these 5 s. *(Changed 2026-12-20: if the machine is already anchored when the lever goes down, there is no 5-s anchoring and the turrets switch on at once. See "2026-12-20 — monster behavior, speed, alarm, gear swap".)*
  - *Claude's reading:* the 5 s covers both lowering and folding the anchor, engine start included.

### Dark era lore
- **Decided — the eclipse.**
  - The moon turns once every 24 hours, which gives day and night.
  - Separately, a long total eclipse comes when the sun, the giant parent planet and the moon line up. The MVP uses a fixed 10-day cycle; it may become irregular later. *(Changed 2026-12-24: rarer and longer, numbers open. See "2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook".)*
  - For several days there is absolute darkness, and the remnant of a superintelligence on the parent planet swallows everything that stands still.
  - Lights do not protect.
  - This fits the 12-18 tone rule: an anomaly with one consistent rule, not a light mechanic.

### Dark era rules
- **Decided — no new raids start during the dark era warning.** *(Changed 2026-12-26: from the 14th file no raid starts in the last 6 hours before the dark era. See addendum 46.)*
- **Decided — monsters still present when the dark era begins are swallowed by the dark and vanish within 3 s.**
  - Presentation goal: a threatening enemy instantly overwhelmed by cosmic horror.
  - The MVP shows a simple version (darkness sweeps in, the monsters disappear). The full effect waits for the art overhaul.
  - *Claude's handling:* monsters deal no damage during the 3-s vanish.
- **Decided — the run-and-hold escape is allowed.** The machine runs from a raid that began just before the warning, the walls hold, and the dark swallows the monsters.
  - It is an intended high-risk gamble and a signature horror moment.
  - It is possible only in the short window before each dark era, not as a standing way to skip raids.
  - Turrets cannot fire while moving, so the walls take the damage, and wrecks cost 25% to fix. *(Changed 2026-12-26: from the 14th file turrets may fire and the lever may be down while the machine drives, with less accuracy. See addendum 46.)*
  - No slowdown rule is added.
- **Decided — standing still during the dark era starts a 15-s grace.** This applies at the dark era's start or at any later point. If the machine is not moving when the grace ends, it is swallowed (game over). *(Refined 2026-12-22: if the machine still stands when the dark era begins, the game first pauses itself once. See "2026-12-22 (addendum 5) — preparing for the dark era, warnings, departure".)* *(Changed 2026-12-22: one dark era now has 30 s of standing in all, at most 15 s at a stretch. See "2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead".)*
  - Reason: a misclick on "anchor" must not end the game at once.
  - A machine that stalls for lack of fuel or power also gets a tense last chance to restart while the dark closes in. *(Changed 2026-12-20: the MVP has no restart tool, so a machine out of fuel in the dark era is swallowed when the grace ends; the grace still covers a misclick on "anchor". See "2026-12-20 — fuel only while running; the drill; no restart tool".)* *(Changed 2026-12-26: from the 14th file a generator without fuel stops and the player starts it again by hand; otters can dig shale by hand. See addendum 46.)*
- **Starting value — the dark era lasts 2 days in each 10-day cycle.** It is a config value inside the director's "2–3 days". *(2026-12-22: in the MVP they bring no new events and are the time for housework. See "2026-12-22 (addendum 6) — what happens during the dark era".)* *(Changed 2026-12-24: rarer and longer, numbers open. See "2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook".)*

### Open
- Warning length: 1 game hour (30 s at 1×) or 2 game hours (1 min). It is a config value. The run-and-hold gamble must last at least the warning length. *(Decided later the same day: 2 game hours. See the last entry.)*
- Whether monsters get inside when a wall breaks during a run. Wrecked walls are passable, and nothing can shoot while moving. This is to be settled with monster behavior. *(Changed 2026-12-20: decided — they do. See "2026-12-20 — monster lab round 1: repair, melee, breaches, dark era".)*
- An auxiliary generator is not a decided device yet; the director used it as an example of a restart tool. It belongs to the generator topic. *(2026-12-20: the heart generator is now decided as built into the machine; the auxiliary generator stays open. See "2026-12-20 — breach entry values, mortar numbers, first strike kept; generator power and placement".)* *(Closed for the MVP 2026-12-20: no restart tool. See "2026-12-20 — fuel only while running; the drill; no restart tool".)*

## 2026-12-19 (later) — dark era warning
- **Decided — the dark era warning lasts 2 game hours (1 min at 1× speed).** It is a config value. *(Refined 2026-12-22: it is the second of three steps, and it sets the game speed back to 1×. See "2026-12-22 (addendum 5) — preparing for the dark era, warnings, departure".)*
  - No new raids start during the warning, so the run-and-hold gamble must last at least 1 minute. *(Changed 2026-12-26: from the 14th file no raid starts in the last 6 hours before the dark era. See addendum 46.)*
  - Reason: mood. The director had named 2 hours as the option "for atmosphere".

## 2026-12-19 (later) — armed otters, turrets on their own, working title
- **Decided — otters carry personal arms.** Guns and turrets are both crafted at the workbench.
- **Decided — otters do not crew turrets.** A turret fires on its own while the lever is down and it has power. *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*
  - From the 12-18 combat roles, "crew a tower" is dropped; "one personal skill" and "first aid" stay.
  - Still open, to settle with monster behavior and turret use: where otters shoot from (a firing platform inside the wall, doorways and breaches, or indoors only); whether otters refill turret ammo; and whether otters may shoot at monsters that got inside while the machine is moving. *(Changed 2026-12-20: the last part is decided — yes, at full accuracy. The other two parts stay open. See "2026-12-20 — otter guns, combat gear, rack".)* *(Changed later on 2026-12-20: the other two parts are decided too — otters shoot from firing steps, and turrets have no ammo to refill. See "2026-12-20 — strike spots, firing steps, turret power, swarm".)* *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*
- **Decided — the working title "Night Machine" stays for now.** The final name is chosen later, before the Steam store page opens, after a proper name and trademark check.
  - *Note:* a Steam game called Night Machine already exists, so this title is for internal use, not public promotion.

## 2026-12-20 — monster lab round 1: repair, melee, breaches, dark era
- **Decided — repair speed and limit.** One otter repairs at 0.75× one monster's wall damage, and only one otter works on a wall tile at a time. Peacetime repair uses the same speed. *(Changed 2026-12-22: repairs between raids become faster. See "2026-12-22 (later) — storage racks, room bonuses, materials and devices, repair speed, feedback on the first playable".)*
  - Only this ratio is decided. The lab's absolute numbers (such as wall 300 HP and 10 damage/s) are not.
- **Decided — melee.** A monster hits only when it is next to its target. *(Refined 2026-12-20: "next to" means one of the four facing tiles, never a diagonal one. See "2026-12-20 — strike spots, firing steps, turret power, swarm".)*
  - Inside the machine, monsters stop to strike, as in RimWorld, with a short pause after each hit. So otters can fall back while fighting indoors.
  - Outside, a physical monster that reaches the hull grabs it and is dragged along. It keeps striking at its full rate while the machine runs. A natural grabbing animation (a limb holding the hull) is wanted later; the MVP needs none.
  - *Claude's reading (not stated by the director):* the director approved the inside rule with "also approved". Ops read that as approving this outside rule too, said so on 12-20, and the director did not object.
- **Decided — a wall that breaks while the machine runs lets monsters in.** *(Refined 2026-12-20: not the whole swarm. The nearer a monster is to the hole, the more likely it goes in, and the rest keep striking their wall. See "2026-12-20 — first strike and step-up; who goes in through a breach".)*
- **Decided — wrecked walls may be fixed during a chase** (25% as usual, no exception). Only otters in work clothes can do it, because repair is non-combat work (see "2026-12-20 — otter guns, combat gear, rack").
- **Decided — dark era principle, after the MVP:** "The only place the dark cannot swallow is the inside of a moving machine, and only what is physically carried inside it survives."
  - The MVP stays simple: every monster still vanishes within 3 s when the dark era starts, inside too.
  - This keeps the decided run-and-hold gamble: monsters clinging to the outside are still swallowed.
  - Later monster kinds (the MVP has one type):
    - A physical monster grabs the machine and follows it, keeps its full damage while the machine runs, and survives the dark era once inside.
    - A metaphysical monster does not grab, so it does not move with the machine. While the machine runs it strikes only when it catches up (lower wall damage), and it vanishes in the dark era even inside.

## 2026-12-20 — otter guns, combat gear, rack

### Otter guns
- **Decided — otters' personal guns fire inside and outside, whatever the lever.**
  - While the machine moves, shots at outside targets that do not move with it lose a lot of accuracy.
  - Targets that move with the machine (monsters inside, monsters clinging to the hull) are shot at full accuracy. This is the director's "relative speed" idea.
  - Turrets still fire only while the lever is down and powered. They are the main firepower. *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*
  - Reason (director): fighting with otters alone while keeping power and repair (lever up) is little more than stalling, and not being able to shoot outside without the lever makes no sense.

### Combat gear
- **Decided — otters in combat gear do no non-combat work.** There is no speed penalty system.
- **Decided — clothing follows two switches, not a free choice.**
  - The lever, for the whole machine: lowering it sends every otter to the rack to change into combat gear; raising it returns the gear.
  - The manual combat stance, per otter: on = change into combat gear at the rack; off = return it.
  - Wartime in work clothes cannot be chosen. It happens only when an otter cannot get gear (no gear left, the rack is wrecked, or the rack cannot be reached).
- **Decided — repair is non-combat work.** Otters in combat gear cannot repair, during chases too.
- **Decided — guns are part of the combat gear set and come only from the rack.** Otters in work clothes are unarmed. So "otters shoot whatever the lever" means "otters in combat gear can shoot at any time".
- The four states that follow. The combat-gear action list reuses the 12-19 "real time" leaning list, which is still leaning.
  - Peacetime, work clothes: the colony clock runs. All work (domestic, construction, repair, hauling, treatment). Unarmed.
  - Peacetime, combat gear (manual stance): the clock runs. Shooting, stopping bleeding, carrying the wounded, door use, resupply (whether otters resupply turrets is still open). No domestic work, construction or repair. *(Changed 2026-12-20: turrets have no ammo, so otters never resupply them. See "2026-12-20 — strike spots, firing steps, turret power, swarm".)* *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*
  - Wartime (lever down), combat gear: the clock is frozen while a raid is active, and runs after it ends until the lever is raised. The same actions, plus moving turrets (leaning). No repair or construction. *(Changed 2026-12-25: turrets are not moved during a raid. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)* *(Changed 2026-12-26: from the 14th file the colony clock no longer stops in a fight. See addendum 46.)*
  - Wartime, work clothes (forced only): the clock follows the lever. Stopping bleeding, carrying, resupply, door use. No shooting. *(Changed 2026-12-26: from the 14th file the colony clock no longer stops in a fight. See addendum 46.)*
  - The colony clock depends only on the lever and an active raid. Clothing and the manual stance never freeze it. *(Changed 2026-12-26: from the 14th file the colony clock no longer stops in a fight. See addendum 46.)*
- *Claude's reading (not stated by the director), edge handling:* taking gear off works anywhere. If the rack is wrecked or out of reach, the gear is left beside it and goes back in once the rack is repaired, so otters never get stuck unable to work. Putting gear on needs a working rack, so if the rack is wrecked when the alarm sounds, nobody can change and only the turrets fight.

### Combat rack
- **Decided — the combat rack (the director's option 2).**
  - New crafting (turrets, guns, gear) happens at the workbench. The rack stores, swaps, repairs and distributes gear.
  - Rejected: option 1 (one big 2×3–2×4 rack that also builds turrets) and option 3 (a 1×1 rack per otter).
  - Default size 1×4. It uses no power for now. The starting machine has the rack and tier-1 gear. The rack can be wrecked.
  - It holds all gear an otter can equip, with no division: the assigned sets of up to 8 otters (the crew maximum the director gave), plus unlimited spare slots for older-tier or extra gear. Things otters do not equip, such as turrets and ammo, are not stored in it. No slot belongs to a particular otter. *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*
  - Swapping: an otter walks to the nearest free spot around the rack. Eight otters around a 1×4 rack all change at once; a rack built against a wall serves four at a time, in two rounds.
  - *Claude's reading (not stated by the director):* the spots are the four tiles along each long side; the two end tiles are not used. *(Changed 2026-12-20: approved by the director. See "2026-12-20 — monster behavior, speed, alarm, gear swap".)*
  - Gear swap and return happen automatically with the lever or the manual combat stance. New gear from the workbench goes to the spare slots.
  - UI: the rack does not move, so clicking it opens the "Equipment" window. It shows every otter's assigned weapon, armor and condition at once: assignment rows for 8 otters and unlimited spare slots. Swapping, handing down and dismantling happen there.
  - When the machine grows, more shared racks are added, and they share one armory window.
  - Later power upgrades add faster swapping, automatic gear repair, and charging for tier-2 and tier-3 powered personal gear.

### Open
- Where otters shoot from (a firing platform inside the wall, doorways and breaches, slits); whether otters refill turret ammo. *(Changed 2026-12-20: decided — otters shoot from firing steps, and turrets have no ammo to refill. See "2026-12-20 — strike spots, firing steps, turret power, swarm".)* *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*
- How the moving-shot accuracy loss is set (one value, or a scale by relative speed) and how large it is. *(Changed 2026-12-20: one value in the MVP; its size stays open.)* *(Changed later on 2026-12-20: the value is 0.5. See "2026-12-20 — push while running, moving-shot multiplier; look-dev round 3".)*
- Whether a new raid can start while one is active.
- Monster behavior (targets outside and inside), monster-to-machine and monster-to-otter speed, spawn distance, and an indoor-defense rerun of the lab with otter fire. *(Changed 2026-12-20: behavior, speeds and alarm-to-contact decided; the rerun with otter fire stays open.)*
- How long one gear swap takes (needed for the alarm-to-contact time). *(Changed 2026-12-20: 4 s.)*
- Where turret items and ammo are stored (heritage question 6). *(Changed 2026-12-20: turrets have no ammo. Where turret items are stored stays open with heritage question 6; whether otters' guns use ammo is a separate open question. See "2026-12-20 — strike spots, firing steps, turret power, swarm".)* *(Changed later on 2026-12-20: otters' guns have no ammo either, so only where turret items are stored stays open. See "2026-12-20 — walking directions, otter gun ammo, darkness".)* *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*

## 2026-12-20 — base grid answers
- **Decided — tiles that are not part of the machine cannot be entered by otters and count as outside for room checks.** Monster movement is decided separately.
- **Decided — a door is part of a room's wall whether it is open or closed.** An open door does not merge two rooms.
- **Decided — moves the player orders directly may pass a locked door.** Only automatic movement avoids locked doors.
- **Decided — door lock purpose** (said on 12-19, written down now). Automatic movement (first aid, rescue, turret recovery) never passes a locked door, so it cannot open a door in front of monsters. The lock also lets the crew seal sections after a retreat. The player toggles it by clicking the door, like RimWorld's "forbid".
- **Decided — no roof system in the MVP.** A room closed by intact walls and doors counts as roofed and indoors. Revisit with heritage question 8 or climate control.
- **Decided — a door closes 0.6 s after an otter passes** (inside the decided 0.5–0.8 s). The value goes into the config when otter movement is built.
- **Decided — every passable tile costs the same to cross for now.** Whether doors or rubble slow movers is decided with indoor-defense tuning, when it starts to matter. (The old game used door ×0.7 and built floor ×1.1.)
- **Decided — the starting layout and map size are decided with heritage question 6 (rooms and storage),** before the domestic systems and the 7-day gate need them. Until then, tests use the monster lab's 9×9 deck. *(2026-12-21: the start is one module; the module's size is still open. See "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".)* *(2026-12-22: the module is 9 × 9; the starting layout is still open. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)* *(2026-12-22, later: the starting storage racks are decided. See "2026-12-22 (later) — storage racks, room bonuses, materials and devices, repair speed, feedback on the first playable".)*
- **Decided — how monsters move on the grid is decided with monster behavior tuning.** *(Changed 2026-12-20: decided — 8 directions on the grid, with a flow field. See "2026-12-20 — walking directions, otter gun ammo, darkness".)*
- **Decided — the four readings from the PR #1 review (MAP-R11 to MAP-R14).**
  - A door's lock and its open/closed state are independent.
  - Locking is instant and remote (a click on the door).
  - Rooms connect only through shared edges, so walls that touch only at a corner still close a room.
  - Movement has 4 directions, no diagonals. *(Changed 2026-12-20: monsters and otters now walk in 8 directions. See "2026-12-20 — walking directions, otter gun ammo, darkness".)*

## 2026-12-20 — monster behavior, speed, alarm, gear swap

### Monster behavior
- **Decided — outside monsters strike the nearest wall.** Doors count as walls for this (a door has the same health as a wall). *(Refined 2026-12-20: the nearest wall with a free facing tile; when every spot is taken, the other monsters wait behind. See "2026-12-20 — strike spots, firing steps, turret power, swarm".)* *(Changed later on 2026-12-20: the nearest place with room, a free facing tile or a place in a crowd behind a striker; nobody waits in line. See "2026-12-20 — crowd push, MVP turrets".)* *(Changed 2026-12-25: monsters go for a weak spot close by, and a door has 70% of the health of a wall of its step. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)* *(Changed 2026-12-25: weak spots and the door with 70% of its wall are withdrawn; a softer pull to the generator and the gate is being measured. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- **Decided — monsters that got inside go for the nearest otter,** breaking closed doors and walls in the way. *(Refined 2026-12-20: which monsters go in when a wall falls is a distance-based chance. See "2026-12-20 — first strike and step-up; who goes in through a breach".)* *(Changed 2026-12-23. See "2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text".)*
- *Claude's reading (not stated by the director):* a lock does not stop monsters; only a closed door does, and they break it. Locks only steer otters' automatic movement.
- **Open — whether a monster can strike a wall from a diagonal tile.** This decides whether one or up to three monsters can hit one wall tile at once (the lab let monsters stack). To be asked before the lab rerun with otter fire. *(Changed 2026-12-20: decided — no. One monster stands in a tile and strikes only from the four facing tiles. See "2026-12-20 — strike spots, firing steps, turret power, swarm".)*

### Speed
- **Decided — monsters are twice as fast as the machine, made by slowing the machine.** Monsters and otters both move 3 tiles/s; the machine moves 1.5 tiles/s.
  - These are config values. The 2× is to be checked again in the lab rerun with otter fire.
  - So the same distance takes 4/3 as long as in the lab. The journey length is set when it is decided.

### Alarm and preparation
- **Decided — about 30 s from alarm to contact for a machine standing still.** That is one game hour; the lab's 90 tiles at 3 tiles/s gave 28 s.
  - The config stores the time. The spawn distance is derived from it and the monster speed, so changing the monster speed keeps the preparation time. *(Refined 2026-12-20: the distance is walking cost, so monsters start on a line exactly 30 s of walking away. See "2026-12-20 — walking directions, otter gun ammo, darkness".)*
- **Decided — in the MVP the alarm shows only the direction the monsters come from (an arrow).**
  - The number and kinds of monsters are decided with radar research (heritage question 5).
  - So is the old game's 24-hour advance notice.
- **Decided — if the machine is already anchored when the lever goes down (for example while mining), there is no 5-s anchoring, and the turrets switch on at once.**
  - This was ops' reading of "turrets cannot fire while the anchor is folding or deploying"; the director approved it.
- **Decided — one otter takes 4 s to change into combat gear, and 4 s to take it off.**
  - One value for every gear tier in the MVP. Whether heavier gear takes longer is decided with heritage question 5.
  - Eight otters around a free-standing 1×4 rack all change in 4 s. A rack built against a wall needs two rounds (8 s).

### Moving shots
- **Decided — in the MVP the moving-shot accuracy loss is one multiplier.** It applies only to outside targets that do not move with the machine (monsters still chasing it).
  - Its size is still open; it will be proposed with chase-while-moving tuning. *(Decided 2026-12-20: 0.5. See "2026-12-20 — push while running, moving-shot multiplier; look-dev round 3".)*

### Combat gear and rack
- **Decided — work clothes are the default outfit, not a managed item.** The old game had work clothes as an item; that item is dropped.
- **Decided — until the automatic-repair upgrade, otters repair gear at the rack, as non-combat work.** Repair cost and details come with heritage question 5.
- **Decided — swap spots are the 4 tiles along each long side of the rack; the end tiles are not used.** This was Claude's reading in the rack entry; the director approved it.

### Repair
- **Decided — partly damaged buildings do not heal on their own.** Otters repair them without materials, as non-combat work, at the decided speed (0.75× one monster's wall damage, one otter per tile). *(Changed 2026-12-22: repairs between raids become faster. See "2026-12-22 (later) — storage racks, room bonuses, materials and devices, repair speed, feedback on the first playable".)*
  - The 2026-12-19 words "heal with time only, no materials" meant "no materials".
  - This was raised by system catalog v0.1, question Q82.

## 2026-12-20 — monster size and light tiers

Answers given while reviewing the look mockups (branch claude/lookdev-v0). The look itself is not chosen yet.

### Monster size
- **Decided — the MVP monster fits inside one tile, about the size of an otter.** Its drawing matches its one-tile footprint in the simulation.
  - Reason (director): this monster will likely be the game's most basic enemy, so it starts small. A crowd of them reads as pressure, and larger monsters added later can stand clearly apart.
  - Medium and large monsters, with footprints larger than one tile, come later. Not in the MVP.
- **Open — the monster's look.** The current insect-like design is a rough placeholder and may change. *(Changed 2026-12-20: `docs/ART_DIRECTION.md` sets the direction — sharp, irregular, angular dark polyhedra with small glowing points; the size stays one tile. See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)* *(Changed 2026-12-21: a physical, asymmetric, angular shard creature; ghost-like formless shapes are kept for later. See "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".)*

### Light tiers
- **Name — the light era** is every part of the cycle outside the dark era. It has day and night, since the moon turns once every 24 hours.
- **Decided — three light tiers.** They set how each period looks; they change no game rule.
  - Light era, day: dim, overcast natural light over a grey-brown waste. Rooms are lit in peacetime. *(Refined 2026-12-20: a thin sun — the sky stays overcast and dim, but a weak sun from one side gives soft shadows and light on bevelled edges. See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)* *(Refined 2026-12-21: not a dead waste — sparse low grass and moss, traces of hardy life. See "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".)*
  - Light era, night: a deep navy black, almost black, with a faint glow reflected from the parent planet. Searchlights and muzzle flashes reach far and sharp. During a raid (lever down), the rooms inside are dark and only the generator glows. *(Changed 2026-12-20: during a raid the rooms are on cold blue-grey emergency light, and the heart generator and orange power lines glow. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)* *(Changed later on 2026-12-20: the parent planet's glow is almost invisible; outside is a clean, near-pure black. See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)* *(Changed 2026-12-23. See "2026-12-23 (addendum 11) — the director's eye: too many colours aboard; who checks the pictures".)* *(Changed 2026-12-23, the part about the power lines: the lines stay dark. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Dark era: pure black (#000000). Light is eaten by the dark a few tiles out. The machine is running with the lever up, so its rooms are lit and warm. *(Changed 2026-12-20: not pure black but a very dark matte grey, over which a "shallow gaze" now and then passes for an instant. See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)*
  - Director's summary: "pure black + light that gets eaten + a warm base." *(Changed 2026-12-20: the dark era is now a very dark matte grey, not pure black; the eaten light and the warm base stay. See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)*
  - Source: a conversation the director had with Gemini; the director agreed to its three-tier setting.
  - *Claude's reading:* this picks the option with a faint glow at night and none in the dark era. Claude had recommended keeping nights pure black and telling the two apart only by how far light reaches.
  - Starting values, to be tuned when the art is made: the night color is about #04070D, and light in the dark era ends about 3–4 tiles out. *(Changed 2026-12-20: night about #010204; dark-era grey about #0d0f13–#14171c; light in the dark era still ends about 3–4 tiles out. See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)*
- **Decided — while moving in the dark era, the machine shows forward lights, and the dark eats them after a few tiles.** For now they are only for looks; lights still do not protect.
- **Open — whether the dark-era forward lights reveal obstacles.** Gemini suggested rocks that show up only at the edge of the eaten light. That would make light part of the rules, against "no light-based mechanics" ("2026-12-18 — tone and threats"). To be settled with movement and terrain.
- **Note — raids stay random, by day or by night** ("2026-12-18 — concept"). The night tier shows how a night raid looks. A day raid's look has not been tested yet.
- **Later, with the art and sound overhaul (not in the MVP) — a sound switch at the eclipse.** When the dark era begins, outside sounds stop at once, leaving only the engine, the tracks and a low rumble.

## 2026-12-20 — strike spots, firing steps, turret power, swarm

### Where monsters strike
- **Decided — one monster stands in a tile, and it strikes only from the four tiles facing its target (up, down, left, right), never from a diagonal tile.**
  - So a straight wall tile takes at most one outside monster at a time, and a corner wall tile two. The more a wall tile sticks out, the more monsters fit around it.
  - The same rule holds when monsters strike doors, and when monsters inside strike otters.
  - Rejected: striking from diagonal tiles too (up to three monsters on a straight wall tile, five on a corner), and monsters stacking in one tile as in the lab.
  - Reasons (from ops' proposal): it pairs with the repair rule (one otter per tile at 0.75× one monster's damage), so one repairing otter keeps a wall tile hit by one monster standing four times as long, against only 1.3 times with three diagonal attackers; monsters line up one per tile along the wall, so it is easy to see how many there are and which wall is being hit; and one rule covers walls, doors and otters.
  - *Claude's reading (shown to the director with the proposal):* "outside monsters strike the nearest wall" means the nearest wall with a free facing tile. When every spot is taken, the other monsters wait behind. *(Changed 2026-12-20: the others no longer wait; they join a crowd and push. See "2026-12-20 — crowd push, MVP turrets".)*
  - Expected, not yet measured: walls last much longer than in the lab. With the lever down there is no repair, and a straight wall tile takes three times as long to breach as with diagonal strikes. The monster lab rerun with otter fire measures monster numbers and strength again, and checks how often walls still break during a run. *(Changed 2026-12-20: with crowd push, walls may not last longer after all; the rerun measures it. See "2026-12-20 — crowd push, MVP turrets".)*

### Firing steps
- **Decided — otters shoot over the outer walls from firing steps.**
  - A firing step is a 1×1 step built on a tile just inside an outer wall. Only an otter standing on it sees and shoots over the outer walls it touches; walls farther away still block sight. A step in an inside corner touches two outer walls. *(Refined 2026-12-22: it sees as widely as a turret on top of that wall. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)*
  - Steps may stand inside function rooms. The director saw no need for a rule against it (12-19).
  - Rejected: shooting only through doors and breaches; shooting from any tile next to an outer wall; a hatch set into the wall (the "slits" in the 12-20 open list).
  - Reasons (from ops' proposal): shots leave straight through the outer wall instead of crossing the rooms; an otter on a step stays behind the wall, out of reach of the monsters striking it; where to put steps, and how much room space to give up for them, becomes a design choice; and the sight rule gets only one exception.
  - *Claude's reading (shown to the director with the proposal):* shots follow the sight rule, so otters can also shoot through open doors and breaches, with no step.
  - *Claude's reading (shown to the director with the proposal):* crossing a step costs the same as any other tile ("every passable tile costs the same to cross for now", 12-20). The v2.0 one-second climb is looked at again in indoor-defense tuning.
  - Open: the step's materials and build time (with the build list); which otter goes to which step (system catalog question Q105: all automatic, a per-otter table, or automatic with per-otter overrides in the rack's Equipment window).

### Turret power
- **Decided — turrets use power only, with no ammo, in the MVP and later.** Power is their ammo: lowering the lever moves home power into the defenses, and the turrets fire. *(Refined 2026-12-20: power caps turret fire; with too little power, every turret fires more slowly by the same ratio. See "2026-12-20 — breach entry values, mortar numbers, first strike kept; generator power and placement".)* *(Changed 2026-12-26: turrets get ammunition after all; it is tried in a test file first, after the 14th file. See addendum 46.)*
  - *Claude's reading:* "later" covers the mortar and sniper turrets still to come. Ops had proposed looking at ammo again for them; the director's answer settles that.
  - So otters never refill turrets. Where turret items are stored stays open (heritage question 6). *(Changed 2026-12-26: turrets get ammunition after all; it is tried in a test file first, after the 14th file. See addendum 46.)*
  - Rejected: a magazine in each turret, refilled by otters carrying ammo crates; automatic supply from a linked ammo store. *(Changed 2026-12-26: turrets get ammunition after all; it is tried in a test file first, after the 14th file. See addendum 46.)*
  - Reasons (from ops' proposal): power is the game's identity, and the lever rule stays one line; the crew is only 3 to 8 otters, so every ammo carrier would leave a firing step empty; and ammo storage need not be decided now.
  - Trade-off accepted: the MVP has no scenes of otters running with ammo crates. A combat choice that stays is, for example, "shoot from a step, or carry a wounded crewmate".

### Open
- **Open — whether otters' personal guns use ammo:** (a) no ammo, as in RimWorld; (b) ammo refilled from storage. Ops proposed (a): guns come with the combat gear set from the rack (12-20), and separate ammo would add rack and storage rules. The director has not answered yet. *(Changed 2026-12-20: decided — no ammo. See "2026-12-20 — walking directions, otter gun ammo, darkness".)*
  - v2.0 had shared ammo types (standard and armor-piercing rounds). They are looked at again when gun types grow (heritage question 5). *(Changed 2026-12-20: ammo types are not used; gun tiers and gun attachments cover that role later. See "2026-12-20 — walking directions, otter gun ammo, darkness".)*

### Monster numbers
- **Leaning — many more monsters, each one weaker.**
  - Reason (director): more dopamine for the player, and a stronger feel of defending against a mass of enemies, like a swarm of zerglings rushing in.
  - Their movement should read as a crowd pouring in, not as one body moving in lockstep (the director).
  - The MVP still has one monster type.

### Look-dev
- **Note — the next look-dev round shows three scenes:** a day raid, a night raid, and domestic life during the dark era. The director picks the references and the direction before any prompt is written.
  - The earlier mockups (branches claude/lookdev-v0 and astra/peak-lookdev) are left as they are. The look is still not chosen. *(Refined 2026-12-20: after look-dev round 2, round 3 is a blank-slate showdown between two 3D builds, and the director picks from it. See "2026-12-20 — push while running, moving-shot multiplier; look-dev round 3".)*

## 2026-12-20 — walking directions, otter gun ammo, darkness

### Walking directions
- **Decided — monsters and otters walk in 8 directions on the grid.** The director set the condition: if a few tricks make natural movement almost free, go natural; otherwise keep 4 directions. Ops judged 8 directions on the grid almost free, and the director approved recording it.
  - A diagonal step is allowed only when both side tiles are passable. So walls that touch only at a corner still close a room for movement too (MAP-R13), and nobody enters a door diagonally, since the tiles beside a door are wall.
  - Step costs are whole numbers: 10 for a straight step and 14 for a diagonal one, so replays stay exact. At 3 tiles/s and 30 ticks/s, a straight step takes 10 ticks and a diagonal step 14.
  - "Every passable tile costs the same to cross for now" (12-20) still holds. A diagonal step takes longer only because it is longer.
  - Ties between equally good steps are broken in a fixed order and by the seed. The existing determinism check over 8 seeds catches drift.
- **Decided — fully free movement is not used.** Movement that is not tied to tiles (positions with decimals, monsters steering around and pushing each other) risks replays that drift between computers, needs collision handling, and clashes with "one monster stands in a tile".
- **Decided — three tricks make crowds move naturally.**
  - A flow field: every tile holds the walking cost to the nearest free strike spot, computed once, and each monster steps toward lower numbers, like water running downhill. Hundreds of monsters cost one computation. When a spot fills, the field changes and the crowd splits toward the next spots. Monsters inside use a field toward the nearest otter. *(Changed 2026-12-20: the field leads to the nearest place with room, a free facing tile or a place in a crowd. See "2026-12-20 — crowd push, MVP turrets".)* *(Changed 2026-12-23. See "2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text".)*
  - Small seeded differences per monster: speed, start time, and the choice between equally good steps. Crowds spread like a wave instead of moving as one body, and replays stay the same.
  - Smoothing in the drawing only: the path between tiles is drawn as a curve, with a slight body sway. The simulation is not affected.
- **Decided — otters use the same 8 directions.** There are only a few otters, so they need no flow field; the current pathfinding gains diagonal steps. This changes the 12-20 reading MAP-R14 ("movement has 4 directions, no diagonals").
  - The code (pathfinding rule PTH-01) and the MAP-R14 note in docs/OPEN_QUESTIONS.md still say 4 directions. They change when monster movement is built.
- **Decided — the 30 s from alarm to contact is measured in walking cost.** Monsters start on the line that is exactly 30 s of walking away, on the side the alarm points to, instead of on a circle.
- *Claude's reading (shown to the director with the verdict):* "one monster stands in a tile" applies to monsters standing still (striking or waiting). While walking, monsters may pass through each other, so crowds do not jam in narrow places and no tile-reservation logic is needed. Monsters cannot pass through a tile an otter stands in.
- *Claude's handling:* speed differences only go slower, so the fastest monster's first contact keeps the 30 s.

### Crowds and wall breaking
- **Leaning (the director's principle) — more monsters break walls faster, but not in direct proportion.**
- **Open — how.** With one monster per facing tile, many weak monsters would end up standing in line at the wall, which looks strange and lowers the tension (the director). Being discussed. *(Changed 2026-12-20: decided — monsters behind push, up to 3×. See "2026-12-20 — crowd push, MVP turrets".)*

### Otter gun ammo
- **Decided — otters' personal guns use no ammo either.** This answers the open line in "2026-12-20 — strike spots, firing steps, turret power, swarm". *(Changed 2026-12-26: otters' guns use ammunition too, together with the turrets' ammunition. See addendum 47.)*
  - Ammo tiers such as v2.0's standard and armor-piercing rounds are not used. Gun tiers and gun attachments are to cover that role later (the director).

### Darkness
- **Decided — in the MVP, darkness has no rule effect.**
  - Searchlights are for looks only: a light on each turret that follows its target. They are not built separately, and they change neither power use nor accuracy.
  - *Claude's reading (shown to the director with the proposal):* the same answer closes system catalog questions Q73 (a work penalty in dark rooms) and Q112 (a penalty in rooms darkened by the lever): no penalty.
  - The director said "in the MVP"; after the MVP is not decided.
  - So a night raid is no harder by the rules than a day raid. Night tension comes from the look and the sound.
  - Whether the dark-era forward lights reveal obstacles stays open, to be settled with movement and terrain (12-20).

## 2026-12-20 — crowd push, MVP turrets

### Crowd push
- **Decided — monsters behind push (ops' option (a)).** A wall tile is still struck only by the monster on a facing tile. Monsters standing in the two rows right behind that striker (3 tiles, then 5) push it and make its strikes stronger.
  - The strength grows with the square root of the crowd: a crowd of 4 (the striker and 3 pushers) strikes at 2×, and a full crowd of 9 at 3×.
  - **The maximum is fixed at 3× (the director).** The crowd's shape and the curve may be tuned in the lab rerun, but the maximum stays 3×.
  - With the lab's reference numbers, a wall tile falls in 30 s to one monster, 15 s to a crowd of 4 and 10 s to a crowd of 9.
  - Monsters that cannot strike do not stand in line. They gather in a fan behind the striker and, in the drawing, shove forward. When a fan is full, the crowd spreads to the next wall tile.
  - Each monster goes to the nearest place with room: a free facing tile, or a place in a crowd's fan. Monsters do not walk around the machine looking for free walls, so focused attacks, the strongest behavior in the lab, come out on their own.
  - The same rule applies to doors. Monsters inside that strike otters get no push.
  - Rejected: (b) diagonal strikes again, which grow in proportion only up to three monsters and then bring the lines back; (c) monsters stacking in one tile, which hides how many there are.
  - Reasons (from ops' proposal): one formula meets the director's principle (more monsters break walls faster, but not in direct proportion) and has a built-in maximum; "one monster stands in a tile", "strikes only from the four facing tiles" and visible counts all stay; a growing crowd shows which wall is about to fall, and shooting the crowd weakens it at once; and it works against stalling, since one repairing otter holds a wall four times as long against one monster but loses to a crowd of 4 (the wall falls in 0.8 of the time one monster needs without repair).
  - *Claude's reading (not stated by the director):* the 3× maximum is per striker. A corner wall tile has two facing tiles outside, so it can take 3× from each side, 6× in all, which makes corners weaker still.
  - *Claude's handling:* the order in which monsters fill a crowd, and which monster steps up when the striker dies. *(Refined 2026-12-20: the pusher that steps up takes over the striker's remaining cooldown, and strikes on arrival if that time has run out. See "2026-12-20 — first strike and step-up; who goes in through a breach".)*
  - The crowd shape (3 + 5 tiles) and the square-root curve are starting values for the lab rerun, which also measures wall health and monster strength again.
  - Open: whether monsters clinging to the hull push while the machine runs (with chase-while-moving tuning). *(Decided 2026-12-20: they push, by the same rule as when anchored. See "2026-12-20 — push while running, moving-shot multiplier; look-dev round 3".)*

### MVP turrets
- **Decided — the MVP has two turret kinds: the basic turret and a mortar.**
  - The mortar fires in an arc over walls and hits several tiles around where its shell lands. It cannot fire at close range, and it fires slowly. It is strong against crowds.
  - Like every turret, it uses power only.
  - The sniper turret comes later, when larger monsters give it a reason to exist (from ops' proposal).
  - *Claude's reading:* the other kinds the director named on 12-18 (incendiary, EMP, buff and so on) and turret tiers also come after the MVP.
  - Open, to be asked next: whether the mortar stands on a wall like other turrets or on the floor inside, since it fires over walls; what it aims at when it cannot see over a wall itself; and whether its blast hurts the machine's own walls and otters. Its range, minimum range, blast size and power use are numbers for the lab. *(Changed 2026-12-20: decided — walls only, shared sight, and the blast hurts monsters only. The numbers stay open for the lab. See "2026-12-20 — mortar placement, aim and blast; placement preview".)*

## 2026-12-20 — mortar placement, aim and blast; placement preview

### Where turrets stand
- **Decided — every turret, the mortar included, is built only on walls:** outer walls, inside walls and lone pillars, as decided on 2026-12-19. Turrets are never built on floor tiles.
  - Rejected: (b) walls and floors both (the director's first idea).
  - Rejected: ops' convenience "placing a turret on a floor tile builds a pillar there first". There is no automatic wall or pillar building for turrets (the director).
  - *Claude's reading (shown to the director with the proposal):* the mortar's natural spot is an inside wall or a pillar, since it cannot hit close targets and crowds cling to the outer walls. Its shells fly over rooms wherever it stands, because a mortar on an outer wall also arcs over the inside to reach crowds at other walls. This weighs against the 2026-12-19 wish that the inside feel safe and cozy while the walls hold; the director chose walls only after seeing it.

### Placement preview
- **Decided — while a turret is being placed, before it is built:**
  - its range is shown with a white edge that fades to transparent toward the inside (the director's reference: the range outline RimWorld shows while a pillar is being placed);
  - the tile the turret will take is marked under it, green where it can be built and red where it cannot, for example on a floor tile (the director's reference: building placement in Clash of Clans' base editing).
  - This makes the director's earlier idea concrete: beginners see the range before placing, so a basic turret placed inside a room shows at once that walls block everything.
  - *Claude's reading:* the 2026-12-19 range display still decides what is painted (only tiles in range and actually visible, along tile edges, with hidden tiles hatched). The white edge fading inward is how that painted area looks. *(Changed 2026-12-26: nothing is hatched any more; a field of fire shows only what can really be hit. See "2026-12-26 (addendum 43) — the 12th file played: clicks, building on what stands, the otters' guns, food, and the weapons' looks".)*

### Mortar aim
- **Decided — shared sight (ops' option (a)).** The mortar fires at monsters inside its range, and beyond its minimum range, that any of the machine's turrets or otters can see. Basic turrets still fire only at what they see themselves.
  - Rejected: (b) the mortar's own sight only.
  - Reasons (from ops' proposal): with its own sight only, a mortar inside would see nothing outside and be useless; guarding the "eyes" becomes part of the defense, since a side whose outer turret has fallen and whose firing steps are empty cannot be seen by the mortar; and it is a common pattern (StarCraft II's siege tank outranges its own sight and needs others to spot for it).
  - Darkness has no rule effect in the MVP (2026-12-20), so the mortar sees the same at night as by day.
  - *Claude's handling (starting values for the lab, shown to the director):* the mortar aims at the tile where its blast catches the most monsters. Its range display paints only the ring between its minimum and maximum range, and hatches tiles that nobody can see at that moment (the 2026-12-19 rule adapted to shared sight). *(Changed 2026-12-26: nothing is hatched any more; a field of fire shows only what can really be hit. See "2026-12-26 (addendum 43) — the 12th file played: clicks, building on what stands, the otters' guns, food, and the weapons' looks".)*

### Mortar blast
- **Decided — the mortar's blast hurts monsters only.** The machine's walls, doors and otters take no damage from it.
  - *Claude's reading (shown to the director):* shells that land inside rooms do not hurt furniture or facilities either.
- Open, for the next lab round: the mortar's range, minimum range, blast size, power use and firing interval. *(Decided 2026-12-20 after lab round 3: 15 damage per shell every 4 s, range 12, minimum range 3, a 3 × 3 blast; its power draw is set in lab round 4. See "2026-12-20 — breach entry values, mortar numbers, first strike kept; generator power and placement".)*

## 2026-12-20 — first strike and step-up; who goes in through a breach

### First strike
- **Decided — a basic trash monster strikes for the first time 0.3 s after it reaches its strike spot.** Striking the moment it touches looks very awkward (the director).
- **Decided — a pusher that steps up takes over the striker's remaining cooldown.** It does not start a new wait. The spot's clock keeps running while the pusher walks the one or two steps in.
- **Decided — when that time has run out by the time the pusher arrives, it strikes on arrival (ops' option (a)).** The walk in works as the wind-up, and the crowd keeps its strength.
  - Rejected: (b) always waiting 0.3 s after arriving, which shows a wind-up every time but costs up to 0.3 s at every step-up and makes swarms of trash monsters a little weaker again; (c) waiting at least 0.1 s, between the two.
  - Expected, not yet measured: about one or two step-ups in three strike on arrival. Lab round 3 measures this, and how much wall times differ from (b), in case it looks awkward on screen. *(Measured 2026-12-20: 60–75% strike on arrival, and option (a) is kept. See "2026-12-20 — breach entry values, mortar numbers, first strike kept; generator power and placement".)*
- **Leaning — the wind-up differs by monster kind.** Normal 0.4 s, elite 0.5 s and large 0.7 s are example values, fixed when each kind is designed.
- **Decided — the reversal at equal total health is acceptable.** In lab round 2, 6 elite-sized monsters broke walls more often than 48 trash monsters with the same total health. The director does not find this strange.
- Reason: the director pointed to the 1-s delay in lab round 2, which restarted at every step-up, and the lab README confirms it ("first hit 1 s after taking a strike spot, also after stepping up"). With the first hit at once instead, the share of raids with a wrecked wall rose from 66 / 69 / 49 / 23% to 89 / 97 / 99 / 97% (N = 6 / 12 / 24 / 48 with the same total health, every monster hitting for 10, wall 300 HP, square-root push), and the first wall fell 17 / 12 / 10.5 / 8 s after contact: more monsters broke walls faster again.
- *Claude's reading (not stated by the director):*
  - Only a pusher of that spot takes over the time. A monster that walks up to an empty spot from elsewhere waits the full wind-up.
  - Monsters inside do not push, so every monster that reaches an otter waits the wind-up.
  - The same rules hold at doors.
  - What a monster of another kind takes over stays open; the MVP has one kind.

### Who goes in through a breach
- **Decided — when a wall falls, monsters flock to the hole, but some keep striking the wall they were hitting.** It looks alive, as in other games the director has played, and it stops the whole swarm from pouring in, which would make the game too hard even with trash monsters (the director).
- **Decided — who goes in is a distance-based chance (ops' option (c)).** The nearer a monster is to the hole, the more likely it goes in, and the farther, the less likely. Each monster rolls once, from a seed, so a replay comes out the same.
  - Rejected: (a) a personality roll at birth, for example 30% "stubborn" monsters, which would still bring 70% of the monsters on the far side to the hole; (b) only monsters within a set number of tiles go in, which can look like a line cut with a knife.
  - Reason (from ops' proposal): the crowd near the fallen wall sees it and rushes in, while the far side keeps at its work, so the difficulty is held down on its own.
  - Open, for lab round 3: the chance right next to the hole, and the distance over which it falls off. Values per monster kind (trash flocking readily, elites more stubborn) come later. *(Changed 2026-12-20: monsters near a hole almost all go in; the values are picked from lab round 4. See "2026-12-20 — breach entry values, mortar numbers, first strike kept; generator power and placement".)*
- *Claude's reading (not stated by the director):*
  - Distance is walking distance, the cost monsters already walk by, measured when the wall falls.
  - Each monster outside rolls once per hole, so a second fallen wall means a new roll. Monsters already inside do not roll.
  - Monsters that stay carry on as before: a striker keeps striking its wall, a pusher keeps its place, and a walker still goes to the nearest place with room outside.
  - Monsters that go in follow the rule for monsters inside: they go for the nearest otter, breaking closed doors and walls in the way. *(Changed 2026-12-23. See "2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text".)*
  - A fallen corner tile alone opens no way in, since corners cannot be cut, so it is not a hole for this rule.
  - The rule is the same whether the machine is anchored or running.

## 2026-12-20 — push while running, moving-shot multiplier; look-dev round 3

### Chase while running
- **Decided — monsters behind push a clinging monster while the machine runs, too (ops' option (a)).** It is the same rule as when anchored: monsters in the two rows behind the striker (3 tiles, then 5) push it, the strength grows with the square root of the crowd, and one striker strikes at 3× at most. The director's picture: monsters swarming onto the walls of the running machine.
  - Rejected: (b) only the clinging monster strikes while the machine runs. Crowds could not form while it runs, and running would buy 1.2 to 1.8 times as long.
  - Reason (from ops' proposal): with push, running buys less time, so lowering the lever and fighting matters more. This fits the director's remark on 2026-12-19 that running on and on, because monsters cannot break a moving base, was never intended.
  - Lab round 2 (lab values; 6 / 12 / 24 / 48 monsters, every monster hitting for 10): with three otters repairing, the first wall fell after 26 / 21 / 16 / 14 s with push and 36 / 29 / 26 / 25 s without; with three otters shooting, after 18 / 16 / 13 / 11 s and 25 / 19 / 18 / 17 s. No chase kept the hull whole either way, so endless running stays closed.
  - Note: the run-and-hold gamble just before the dark era gets riskier.
  - *Claude's reading (not stated by the director):* pushers move with the machine as well. They keep their places behind the clinging monster instead of falling behind, and otters shoot them at full accuracy, like every target that moves with the machine. Lab round 2 counted them the same way.
- **Decided — the moving-shot multiplier is 0.5 (ops' option (a)).** While the machine runs, otters hit outside monsters that do not move with it half as often. Misses are felt, and shooting at monsters closing in still pays.
  - Rejected: 0.25 (one hit in four at monsters closing in) and 0.1 (they can hardly be hit, so only clinging monsters are worth shooting).
  - Reason: in lab round 2, 0.5, 0.25 and 0.1 moved the first wall's fall by less than 1 s, because otters mostly shoot clinging monsters, which keep full accuracy. So the size is a choice of feel.
- **Accepted — while the machine runs, repairing buys more time than shooting.** It did in every chase setup of lab round 2: otters on firing steps see only past the outer walls they touch, and clinging crowds gather at the corners. The director finds this fine. It also fits "2026-12-20 — otter guns, combat gear, rack": with the lever up, otters alone mostly stall, and turrets are the main firepower.

### Look-dev round 3
- **Decided — look-dev round 3 is a blank-slate showdown between two 3D builds.** Both follow the reference the director chose, the same 24 × 20 map and scenes as round 2, and the rules in this document, with a 90° top-down view and real-time rendering (60 fps target). *(Result 2026-12-20: See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)*
  - Astra's entry (max effort) starts from nothing. Its round-2 code is not used, and nothing is composed on a 2D canvas: ground, light and shadow are all real three.js 3D with physically based materials.
  - Fable's entry (xhigh effort) upgrades its own round-2 3D code to real time, with better textures and light.
  - The director then picks the better skeleton and look.
  - Rejected: both entries starting from Fable's round-2 code (ops' first proposal), which would test Astra on a re-skin rather than on its own 3D; and ending the comparison with Fable's build alone (Gemini's other option).
  - Reason: in round 2, Astra's 3D shots were its 2D picture with a few three.js shapes on top, so its real 3D skill was never seen. An independent review said so, and Claude measured that its 2D and 3D shots of the same scene differed in only 1–11% of pixels. That review and Gemini both recommended Fable's 3D build as the base.
  - A planned fourth round-2 entry was dropped.
- *Claude's reading (not stated by the director):* the look goes 3D, since both entries are 3D.
- *Claude's handling:* in round 3, UI means the placement preview only, since the game's screen UI is not designed yet. Each entry adds one shot of the night raid with the camera tilted to about 75°, for the camera question below.
- Open:
  - The camera angle. A camera tilted to about 70–75° shows wall sides and otters' faces without drawing tricks, but hides a little of the tiles just behind walls.
  - Whether and when the winning build becomes the game's renderer. Until that is decided, "graphics stay minimal (playable frames only) until a later art overhaul" stands, and round 3 stays out of the game code. *(2026-12-20: graphics go forward with Fable's entry's worker, on that entry's code; when look-dev work enters the game code is still open, so the minimal-graphics rule stands. See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)* *(Changed 2026-12-22: graphics work is speeded up now, on branches of its own, and none reaches main before the director has seen it. See "2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead".)*

## 2026-12-20 — breach entry values, mortar numbers, first strike kept; generator power and placement

Answers to monster lab round 3 (`experiments/monster-lab`, round 3). Unless stated, its numbers come from the 9 × 9 test deck with 6 / 12 / 24 / 48 monsters of the same total health, every monster hitting for 10; they are lab values, not rules.

### Who goes in through a breach: values
- **Decided — monsters near a hole almost all go in; only those farther away keep striking their own walls.** This sets the values left open by "2026-12-20 — first strike and step-up; who goes in through a breach". The rule stays a distance-based chance with one seeded roll per monster.
  - The director found ops' recommended middle setting odd: chance 0.7 next to the hole, falling to zero at 7 tiles. The lab counted a monster right next to the hole as 1 tile away, so even that monster went in only about 60% of the time, and 4 in 10 would keep scratching an intact wall beside an open hole.
  - The director's reference (from Gemini's advice): in RimWorld, They Are Billions and Factorio, the crowd near a breach pours in, and only groups at other or far walls keep at them.
  - Values, one of two: chance 0.9 next to the hole, falling to zero at 10 tiles (ops' option (b)); or certain entry within 1–2 tiles of the hole, then falling with distance to zero at 8–10 tiles. Lab round 4 measures both, and the director picks from the numbers. *(Decided 2026-12-20 after lab round 4: certain entry within 2 tiles, then a straight fall to zero at 10 tiles. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)*
  - Rejected: ops' options (a), 0.7 falling to zero at 7 tiles, and (c), 0.5 falling to zero at 4 tiles.
  - Lab round 3, wall 150 HP, first hole: under (b), 67 / 62 / 57 / 49% of the live monsters outside went in, a monster reached an otter in 86–100% of raids with a hole, and 0.4–1.9 more walls fell after the first hole. Under (a): 43 / 39 / 33 / 27%, 73–96% and 0.8–2.9. If nobody goes in, 1.5–4.4 more walls fall; if everybody does, almost none.
  - *Claude's handling (lab round 4 reference):* certain entry within 2 tiles of walking distance, then a straight fall to zero at 10 tiles.

### First strike: option (a) kept
- **Decided — keep option (a): a pusher that steps up strikes on arrival when the spot's time has run out.**
  - Lab round 3 measured 60–75% of step-ups striking on arrival, more than the one or two in three expected (wall 300 HP: 75 / 68 / 65 / 65%; wall 150 HP: 67 / 63 / 63 / 60%). Option (b) would delay the first wrecked wall by a median 0.3 s.
  - Otherwise the decided rule behaves almost exactly like lab round 2's "first hit at once": at wall 300 HP, 89 / 96 / 99 / 97% of raids wreck a wall, and the first wall falls 17.0 / 12.5 / 10.7 / 8.8 s after contact.
  - If striking on arrival looks abrupt in look-dev round 3's motion, a swing animation may be added without changing the rule (from ops' proposal).
  - Per-kind wind-ups of 0.4–0.7 s barely changed wall results (within 1 point and 0.5 s).

### Mortar numbers
- **Decided — the mortar's starting values (ops' option (b)): 15 damage per shell, a shell every 4 s, range 12 tiles, minimum range 3 tiles, a 3 × 3 tile blast, shell flight 1 s.** It is clearly stronger than one more basic turret and is balanced by drawing more power (see "Generator" below). *(Changed 2026-12-20 after lab round 4: range 16 tiles, and it draws the power of two basic turrets. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)*
  - Lab round 3, wall 300 HP, 4 corner basic turrets plus a mortar on the centre pillar or the middle of a face wall: 7–35% of raids wrecked a wall, against 49 / 67 / 73 / 76% with a fifth basic turret instead and 89 / 96 / 99 / 97% with the 4 basic turrets alone. The mortar made 14–41% of the kills.
  - Rejected: (a) 10 every 5 s, about as strong as a fifth basic turret (weaker against 6 tough monsters, stronger against 48 weak ones); (c) the lab's reference, 30 every 3 s, with which walls almost never broke (0–2%).
  - Range 12, because a mortar in the middle of a face wall with range 8 could not reach the far corners and sat idle 45–66% of the time. The minimum range made no difference on the 9 × 9 deck. Both are checked again on the 24 × 20 machine in lab round 4. *(Changed 2026-12-20 after lab round 4: range 16; the minimum range stays 3. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)*
  - Its power draw is set in lab round 4. *(Decided 2026-12-20: two basic turrets' worth. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)*

### Generator
- **Decided — power caps turret fire (ops' option (a)).** When the defense gets less power than its turrets draw, every turret fires more slowly by the same ratio: power available ÷ power drawn. *(2026-12-20, Claude's reading: the same ratio applies to home devices and the drill. See "2026-12-20 — fuel only while running; the drill; no restart tool".)* *(Changed 2026-12-22 for turrets: 10% standby, the rest only with a target, and turrets switch off instead of slowing. See "2026-12-22 (after the second playtest) — turret power by switching on and off; brown waste, smoke stops at the base; look-dev round 7 result".)* *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Example with made-up numbers: 100 power reaches the defense; four basic turrets draw 20 each and a mortar 40, 120 in all, so every turret fires at 83% of its speed.
  - Reasons (from ops' proposal): it shows "power is ammo" as it is; what is left on at home changes the defense's firepower, which gives the lever scene weight; to grow the defense the generator must grow, which fits the director's 2026-12-19 remark, in ops' notes, that home management matters only if power growth comes from it; and the mortar can be balanced by its power draw. *(Changed 2026-12-20: every home device now switches off when the lever goes down, so the second reason no longer holds; the defense's strength comes from the generator against the number of turrets. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)* *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*
  - The screen must show the ratio (for example "power 83%"); otherwise building more turrets without more power would feel broken. *(Changed 2026-12-22: the screen shows how many turrets are on, and the standby draw. See "2026-12-22 (after the second playtest) — turret power by switching on and off; brown waste, smoke stops at the base; look-dev round 7 result".)* *(Changed 2026-12-23. See "2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text".)*
  - Rejected: (b) turrets switching off one by one in a set order, which leaves the walls of switched-off turrets bare; (c) no cap, with power only darkening the rooms, which would leave the mortar to be balanced by building cost alone. *(Changed 2026-12-22: turrets do switch off, those whose targets are farthest from the walls first. See "2026-12-22 (after the second playtest) — turret power by switching on and off; brown waste, smoke stops at the base; look-dev round 7 result".)*
- **Decided — the heart generator is built into the machine at its centre (ops' option (a)).** It cannot be moved, and it is upgraded by research and crafting. *(2026-12-22: components are crafted, fitting them is construction work. See "2026-12-22 (addendum 5) — preparing for the dark era, warnings, departure".)*
  - Reason (from ops' proposal): the worry was that every player would put the generator room in the middle, so every base would set into one shape. Built in, its place is the same by design rather than by drift, and bases differ by what is built around it. It also makes the machine's heart easy to picture, like a tank's engine. The look-dev tile map already has it in the central hall.
  - Rejected: (b) one generator placed by the player, which would still end up in the middle; (c) several kinds built freely, as in v2.0.
  - The auxiliary generator (a restart tool) stays open. *(Closed for the MVP 2026-12-20: no restart tool. See "2026-12-20 — fuel only while running; the drill; no restart tool".)*
- *Claude's reading (not stated by the director):*
  - Monsters that get inside go for the nearest otter (2026-12-20), so the generator is not struck in combat, and losing it is not a defeat condition. *(Changed 2026-12-23. See "2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text".)*
  - The second decision also answers the system catalog's question on generator kinds (Q71): one heart plus research and crafting upgrades.
- Next to ask: what switches off at home when the lever goes down, the battery, and what the generator burns. *(Answered 2026-12-20. See "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel".)*

## 2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel

Answers to monster lab round 4 (`experiments/monster-lab`, round 4) and to the generator questions left by the entry above. Lab numbers are lab values, not rules; unless stated they come from the 9 × 9 test deck with 6 / 12 / 24 / 48 monsters of the same total health, every monster hitting for 10.

### Who goes in through a breach: shape
- **Decided — certain entry within 2 tiles of the hole, then a straight fall to zero at 10 tiles (lab round 4's reference, ops' recommendation).** One seeded roll per live outside monster per hole, as before, with the walking distance to the hole at the moment the wall falls.
  - Lab round 4, wall 150 HP, first hole: 89 / 86 / 76 / 68% of the live monsters outside went in. By walking distance: 100% within 2 tiles, 85% at 2–4, 59% at 4–6, 35% at 6–8 and 10% at 8–10. Of those that stayed, 97–100% were still at their walls 5 s later, and 0.21–1.26 more walls fell after the first hole.
  - Reason (from ops' recommendation): it shows the director's picture most clearly, a crowd pouring in at the hole while far groups keep at their walls, and a monster diagonally next to the hole (1.4 tiles) is certain too. Fewer extra walls fall, so a raid is fought over one hole.
  - Rejected: 0.9 next to the hole falling to zero at 10 tiles (67 / 63 / 57 / 49%, and only 76–83% of the monsters within 2 tiles went in); certain within 2 tiles falling to zero at 8 (84 / 80 / 71 / 59%); certain within 1 tile, which leaves the diagonal neighbours uncertain (92–98% of the monsters within 2 tiles went in).
  - Lab notes: on the 24 × 20 rooms map the shape changed otter losses by at most 0.4 otters when holding, but more monsters come in per hole (2.8 / 3.9 / 5.7 against 2.1 / 2.9 / 4.1 for 0.9 falling to zero at 10), so pulling every otter back through a corridor costs more. On the 9 × 9 deck 97% of the monsters were within 8 tiles of a hole; the far end of the curve shows on bigger machines.

### Mortar: power draw and range
- **Decided — the mortar draws the power of two basic turrets (ops' option (a)).**
  - Lab round 4 (wall 300 HP, a supply of 5 basic turrets, the mortar on the centre pillar): "4 basic turrets and a mortar" broke walls as often as "5 basic turrets" when the mortar drew 1.5 / 1.9 / 2.6 / 3.4 basic turrets against 6 / 12 / 24 / 48 monsters. At 2 the mortar is about fair against 12, a little weaker against a few tough monsters and clearly stronger against crowds.
  - Reason (from ops' recommendation): it fits "clearly stronger than one more basic turret, balanced by power", and matches the ratio of the made-up example in the entry above (basic 20, mortar 40).
  - Rejected: 3, fair only against big swarms; 1.5, with which the mortar would almost always win.
  - Lab note: the power cap is steep on the test deck, where 4 corner turrets are just enough at full speed. Slowing every turret by 9% raised the share of raids with a wrecked wall from 19–28% to 46–54%; at 80% supply 45–80% of raids lost a wall, at 60% almost all. Real values need slack, and the "power %" display matters. At 40% supply the otters' guns, which draw no power, made 29–47% of the kills.
  - The power draw was measured where the mortar's range did not matter; check it again in the next lab round with range 16.
- **Decided — the mortar's range is 16 tiles, up from 12 (ops' option (a)).** The minimum range stays 3 tiles; 2, 3 and 4 made no difference on either map.
  - Reason: range 12 was set on the 9 × 9 test deck, where it reaches everything. On the 24 × 20 rooms map a mortar on the inner wall at (11,13) is 12.5–17 tiles from the corner turrets; at range 12 it reached 23% of the outside tiles along the hull and stood idle 70% of the time. At 16 it reaches 88% and idles 15%, and otters down per raid fell from 1.37 to 0.58 (24 monsters).
  - The two farthest front corners (16.3 and 17 tiles) stay just out of reach, so where the mortar stands still matters, and a bigger machine will need a second mortar.
  - Rejected: 18, which reaches the whole hull (otters down 0.46) and leaves no choice of place; keeping 12.
- *Claude's handling (lab round 4, for testing):* a wrecked turret draws no power, so the turrets left fire faster.

### Retreat orders (measured, nothing decided)
- Lab round 4 on the 24 × 20 rooms map: with the 4 corner turrets only, no scripted retreat beat holding the firing steps. With the mortar, pulling back only the two otters nearest the hole, 2 s after it opened, was the best order measured, and no raid lost all four otters. Sending everyone to the hall the moment the hole opened was the worst order in 7 of 12 setups. A second exit from the east corridor changed losses by at most 0.15 otters.
- *Claude's reading:* this partial retreat can already be given with the decided direct move orders. When the combat screen is designed, a single "everyone back" button would be a trap.

### Lever: what switches off, and how it looks
- **Decided — when the lever goes down, every home device switches off, and the generator's whole output goes to the defense (ops' option (a)).** Everything switches back on when the lever is raised.
  - Reason (from ops' proposal): the colony clock is frozen during a raid, so a device left on would produce nothing and only slow the turrets. The lever rule stays one line. *(Changed 2026-12-26: there is one clock from the 14th file on. See addendum 46.)*
  - Rejected: (b) switching off, in a set order, only as much as the defense needs; (c) a per-device "keep on in combat" switch.
  - The power cap's reason that "what is left on at home changes the defense's firepower" no longer holds. The defense's strength comes from the generator's upgrades against the number of turrets.
- **Decided — the base does not black out in combat (director).** Peacetime rooms are lit warm yellow. When the lever goes down they change to cold blue-grey emergency light over the steel interior, and the heart generator and orange power lines glow, in the tone of Aliens: Dark Descent and Frostpunk. *(Refined 2026-12-21: the emergency light is dim, in narrow blue-grey pools, about 6–8% of the day-peace room brightness. See "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".)* *(Changed 2026-12-23. See "2026-12-23 (addendum 11) — the director's eye: too many colours aboard; who checks the pictures".)* *(Changed 2026-12-23: the lines stay dark, only the foot of a gun lights up. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Reason (director): naval combat information centres use blue or blue-grey combat lighting to cut glare on screens and raise tension. Warm yellow turning to cold blue-grey steel with a burning orange heart and power lines is a sharp contrast, and it suits an old diesel-and-coal steel fortress. *(Changed 2026-12-23, the part about the power lines: the lines stay dark. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - This replaces "the rooms go dark" in hook 2, after a raid until the lever is raised, and in the night light tier.
  - *Claude's handling (for testing):* the rooms change one by one, from the farthest toward the heart, over about 2 s; turret power arrives at once, without waiting for the change; the emergency lights are for looks and draw no power.
- *Claude's reading (not stated by the director):* with every home device off, the split of the generator's output between engine, home and defense follows the machine's state: home while anchored in peacetime, defense while the lever is down. How the engine and home share it while the machine runs is asked next. *(Answered 2026-12-20: while the machine runs, the engine takes power first. See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)*

### Battery
- **Decided — no battery in the MVP (ops' option (a)).** Power is the generator's output alone.
  - Reason (from ops' proposal): the "power %" display then explains slow turrets in one number, which a battery draining mid-raid would keep changing; the prototype was judged to hold too much. Within a raid the ratio changes only when turrets are wrecked.
  - Rejected for the MVP: (b) a battery that only the defense draws on while the lever is down; (c) v2.0's battery shared by home and defense.
  - To be looked at again after playing the MVP, if raids feel flat in power terms. The restart tool for a machine stalled in the dark era stays open.
  - *(2026-12-21: spells and the battery both come after the MVP. After the director's re-evaluation, the leaning is that a battery arrives with spells. See "2026-12-21 — tone of the game; battery and spells after the MVP; story parked; module overlap and size; look-dev rounds 5 and 6".)* *(Changed 2026-12-25: the leaning is now that what were to be spells become heavy guns on the base, aimed by hand. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*

### What the generator burns
- **Decided — the heart generator burns fuel ore mined by the drill (ops' option (a)).** The machine mines while anchored and burns fuel while running, so storing enough to run through the dark era becomes the survival plan. *(Clarified 2026-12-20: fuel burns only while the machine runs, at a steady rate per second of running; power while anchored costs no fuel. See "2026-12-20 — fuel only while running; the drill; no restart tool".)* *(Changed 2026-12-22: the fuel ore is now called shale. See "2026-12-22 (later) — storage racks, room bonuses, materials and devices, repair speed, feedback on the first playable".)* *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-26: from the 14th file the generator always runs at full output and burns a fixed amount of fuel by its tier. See addendum 46.)*
  - Reason (from ops' proposal): it ties the endless drill to the dark era that forces the machine to run, keeps "a machine that stalls for lack of fuel" possible, and leaves power growth to research and crafting upgrades, which are domestic work. The director sees room to grow the setting from it, and to tie it to domestic work. *(Changed 2026-12-23, the part about the endless drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Rejected: (b) farmed crops as bio-fuel, where food and fuel would compete for the same fields and could shake the 7-day no-intervention gate; (c) a fuel-free core, which would drop "out of fuel" and leave the drill mining materials only.
- **Decided — fuel burns only on the colony clock.** While a raid is active and the clock is frozen, the generator burns nothing, so fighting costs no fuel: fuel is the journey's resource, power the fight's. *(Changed 2026-12-26: from the 14th file the clock does not stop in a fight and the generator always burns a fixed amount of fuel. See addendum 46.)*
  - Rejected: burning fuel during a raid as the turrets draw power, which would let a long raid eat the fuel kept for the dark era.
- *Claude's reading (not stated by the director):*
  - Fuel resupply drops out of the real-time actions during combat, since nothing burns while the clock is frozen. *(Changed 2026-12-26: from the 14th file the clock does not stop in a fight and the generator always burns a fixed amount of fuel. See addendum 46.)*
  - A machine that runs out of fuel in the dark era cannot mine more, because standing still starts the 15-s grace, so a restart tool is needed. *(Changed 2026-12-20: the MVP has no restart tool; such a machine is lost. See "2026-12-20 — fuel only while running; the drill; no restart tool".)* *(Changed 2026-12-26: from the 14th file a generator without fuel stops and the player starts it again by hand; otters can dig shale by hand. See addendum 46.)*
- Next to ask: how the engine and home share power while the machine runs; how the drill splits its output between fuel ore and materials; the restart tool (the auxiliary generator is still open). *(The first was answered 2026-12-20: the engine first. See "2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks".)* *(The other two were answered later on 2026-12-20. See "2026-12-20 — fuel only while running; the drill; no restart tool".)*

## 2026-12-20 — engine-first power; look-dev round 3 result; art direction; night and dark-era looks

Answers given after look-dev round 3 and question ⑥-6, and the director's art direction. `docs/ART_DIRECTION.md` (new, v0.1) holds the visual details; this entry records the decisions and what they change here.

### Power while the machine runs
- **Decided — while the machine runs, the engine takes the power it needs first, and home gets the rest (ops' option (a)).** *(Changed 2026-12-26: from the 14th file the engine burns fuel directly and takes no power. See addendum 46.)*
  - Reason (director): survival in the dark era and chases depend on the machine's speed, so it must hold no matter what.
  - Rejected: (b) home first, the machine slowing; (c) both slowed by the same ratio, as turrets are.
  - Ops' note: home then needs its own "power %" display. Room lights show it too (see "Art direction" below).

### Look-dev round 3: result
- The two entries: Astra's entry (branch `astra/lookdev-r3`, f987740) and Fable's entry (branch `claude/lookdev-r3-fable`, 5aaf045). Ops' check: both changed only their own folders, all ten committed stills reproduce pixel for pixel, both are real 3D within the structure limits, and both keep the decided rules shown.
- Director's judgement: visually, Astra's entry suits the first design draft. Fable's entry handles light much better, and Astra's is crude. The light should go further than Fable's. The favourite picture is a high-contrast night raid from Fable's work in progress; its later versions with weaker contrast look worse.
- Measured by the director on a low-end PC with a late-2010s CPU, in three scenes: Astra's entry about 30 fps, Fable's about 10 fps. The director judges that normal Steam PCs will cope even as the base grows, and accepts some optimization debt, which agents can now pay off fairly easily.
  - *Claude's reading of the code:* Fable's entry keeps all 16 lights and 4 shadow-casting lights in every pixel's math, even when dark, so that shaders never recompile, and draws at a fixed 1920 × 1080 with 4× multisampling and a many-pass bloom. Astra's entry draws at the window's size and builds only each scene's lights.
  - An independent code review estimated from the code that Fable's entry would be lighter on low-end machines; the measurement showed the opposite.
- An independent code review recommended Fable's entry as the renderer's skeleton, on conditions: no new objects each frame, a resizable view instead of a fixed resolution, no silent 260-monster cap. It also suggested taking over Astra's entry's lighter bloom, placement preview shader, and mortar arc and beam shaders.
- **Decided — graphics work goes forward with Fable's entry's worker, building on Fable's entry's code (director).** *(Changed 2026-12-22: a Claude session at xhigh effort takes the work over. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)*
  - Reason (director): the long-term graphics worker has to be that one.
  - When look-dev work enters the game code is still open. Until then "graphics stay minimal (playable frames only) until a later art overhaul" stands. *(Changed 2026-12-22: graphics work is speeded up now, on branches of its own, and none reaches main before the director has seen it. See "2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead".)*

### Art direction
- **Decided — `docs/ART_DIRECTION.md` is the top-level visual grammar (director).** Look-dev briefs and all later art work follow it. The director wrote the draft with an outside assistant; v0.1 is that draft in English with the answers below and Claude's marked edits.
  - Settler camp (otters, furniture, floors, outer walls, doors, tracks, heart generator, power lines, turrets, mortar, firing steps): simple, rounded chunky low-poly in one tone, with clean colour fields and lively saturation. Hostile world (waste, rocks, monsters, later terrain features): sharp, broken, angular, matte, extremely low saturation. *(Decided 2026-12-23: see "2026-12-23 (addendum 13) — the colours of the base, every object chosen by the director".)*
  - Everything to do with light (beams, flashes, explosions, and dust, smoke and debris that react to light) gets extreme detail.
- Answers to ops' questions on the draft (director):
  - Day: a thin sun — overcast and dim, with a weak directional sun (ops' option (c)).
  - The hostile world shares the base's detail size (big chunky units, no fine photo noise) but turns form and material the other way, never into cute smooth low-poly (ops' option (a), with the outside assistant's warning).
  - Bevels: one fixed radius in world units for every settler object, 0.05–0.07 tile, clamped to 30% of the shortest side. The outside assistant's correction to ops' proposal of a share of each object's size, which would have made small and big objects equally round. *Claude's handling (for testing):* start at 0.07 tile.
  - In-world projected signs cover only what is drawn on the ground (placement preview, range, mortar arc); numbers, text and menus stay clean screen UI (ops' option (a)).
  - Frame rate: the structure limits stay hard; frames per second are measured each round on the director's low-end PC as a yardstick, not a pass mark (ops' option (b)). This replaces the draft's "never break 60 fps".
  - Room lights follow home power, dimming like incandescent bulbs: brightness down to a floor of 35–40%, the pool of light narrowing, the colour sinking to a deeper warm amber. No flicker in normal dimming; a very slow, faint wobble below 20% home power is left as a possibility (ops' option (a), with the outside assistant's detail).
- *Claude's reading (not stated by the director):*
  - This document sets how things look in look-dev and in the later art overhaul; the MVP game keeps minimal graphics.
  - The room-light dimming applies whenever home power is short, not only in the dark era; while the lever is down the rooms are on emergency light instead.
  - The draft allowed a little wet shine at monster joints and eyes; the later "fully matte" wins, and only small glowing eyes stay. *(Changed 2026-12-21: faint glints on a few sharp ridges are now allowed for monsters. See "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".)*

### Night and dark-era looks
- **Decided — light-era night: the parent planet's glow is almost invisible (director).** Outside is a clean, healthy, near-pure black, like a country night with no street lamps: no noise. Searchlights, muzzle flashes, explosions and lit dust stand out at full sharpness in it. Starting colour about #010204, down from #04070D.
  - Reference: the outside of `docs/art/ref/r3_wip_night_contrast.png`.
  - *Claude's reading:* this applies outside. Inside, during a raid, rooms on emergency light must still show their layout and key furniture ("no black crush" in `docs/ART_DIRECTION.md`).
- **Decided — the dark era is not pure black (director).** Outside is a very dark matte grey, set apart from the night's black (starting values about #0d0f13–#14171c).
  - The feel (director): the machine has entered the sphere of influence of something, and now and then, for an instant, a shallow gaze passes over it — a lower level of awareness than a gaze. Not TV static or any noise filter.
  - It is shown as a long, sharp, curved sheen that sometimes sweeps across part of the outer dark, like light on a thick clear plastic sheet bent under tension: cold silver-blue, no rainbow, low brightness, still for long stretches in between. Inside the hull there is no sheen; the rooms stay warm and clean.
  - *Claude's handling (for testing):* the sweeps follow the machine's speed and the 15-s grace, not the fuel level — rare and far off at full speed (about every 20–40 s), every 6–10 s when slowing, more and more often and closing in around the hull while it stands still.
  - The dark era's headlights are still eaten after about 3–4 tiles; they sink into the grey.
  - The astronomical explanations the director discussed are temporary and are not recorded as setting.
  - Ops' notes, not decided: monitors show near-black differently, so the two darks must be told apart mainly by the sheen and by how the headlights sink into the grey; a brightness calibration screen and a "reduce effects" setting will be needed for release.

### Screen UI (leaning)
- **Leaning (the director approved ops' handling) — the default screen has almost no permanent UI.** The player acts by clicking objects in the base, such as the lever, the gear rack and the otters, and a small popover opens beside the object; numbers appear on hover or when they matter. *(Changed 2026-12-23. See "2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text".)* *(Changed 2026-12-25: the screen has the baseline of addendum 39. See "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
  - The MVP uses plain popovers, the cheapest way. Look-dev round 4 draws no screen UI, except one shot of the lever's hover outline in the projected-light tone.
  - Still to be placed when the UI is designed: the pause and speed state, the raid alarm, the dark-era warning, the distance to the destination, and the turret power ratio. *(Changed 2026-12-23. See "2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text".)*
  - *Claude's reading:* showing the power ratio only when it is below 100% still fits "the ratio is shown on screen".
  - Ops' recommendations, not decided: drag selection of several otters in combat, and no single "everyone back" button (lab round 4); building starts by clicking the spot, with a hotkey.

### Look-dev round 4
- **Decided — look-dev round 4 is built by Fable's entry's worker on its round-3 code, following `docs/ART_DIRECTION.md` (director).** Ops writes the brief and shows it to the director before it is sent. *(Result and round 5: See "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".)*

- Next to ask: how the drill splits its output between fuel ore and materials; the restart tool (the auxiliary generator is still open). *(Answered 2026-12-20. See "2026-12-20 — fuel only while running; the drill; no restart tool".)*

## 2026-12-20 — fuel only while running; the drill; no restart tool

Answers to questions ⑥-7 to ⑥-10, the last of the generator topic for the MVP. The director wants the relation between the generator, fuel and power worked out in more detail later; the MVP goes with the rules below.

### Fuel while anchored
- **Decided — fuel burns only while the machine runs, at a steady rate per second of running (ops' option (a)).** Power while anchored costs no fuel; the generator's output cap still holds. This settles how to read "the machine mines while anchored and burns fuel while running" in "2026-12-20 — breach entry shape, mortar power and range; lever lighting, no battery, drill fuel". *(Changed 2026-12-26: from the 14th file the generator always runs at full output and burns a fixed amount of fuel by its tier. See addendum 46.)*
  - The fuel gauge then reads as how much farther the machine can run, and the fuel needed for the dark era is one number.
  - The director's reading: while anchored, the heart generator idles and keeps supplying power even with no fuel. *(Changed 2026-12-26: from the 14th file the generator stops when the fuel is gone and is started again by hand. See addendum 46.)*
  - Rejected: (b) fuel burns whenever the colony clock runs, by the power used, which would leave a base with no fuel dark even while anchored; (c) fuel burns only while running, but by the power the engine and home use.

### The drill: what it mines
- **Decided — in the MVP the drill mines one thing at a time, fuel ore or materials, and the player can switch it at any time (ops' option (a)).** Here "materials" is one bundle; which materials there are is the system catalog's question Q12. *(Changed 2026-12-22: fuel ore is now called shale, and the material the drill mines is ore; stone and wood fibre come from other sources. See "2026-12-22 (later) — storage racks, room bonuses, materials and devices, repair speed, feedback on the first playable".)* *(Changed 2026-12-23: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Reason (from ops' proposal): the drill never runs out, so the real budget is the time spent anchored, and spending it on fuel or on building becomes one visible choice between raids and dark eras. *(Changed 2026-12-23: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Rejected for the MVP: (b) both at a fixed ratio, changed by upgrades.
- **Decided — expansion plan (director): at the expansion stage, try output that depends on the ground (ops' option (c)).** Some ground holds more fuel ore and some more materials, found with a scanner, so where the machine stops matters. *(Refined 2026-12-23: the MVP has shale fields and veins. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

### The drill: who runs it
- **Decided — otters work the drill, and it draws power while it runs (option (b), like RimWorld's deep drill; director).** *(Changed 2026-12-23: mining goes outside, the drill on the deck is gone; the rig that pumps shale keeps the 150 power [for testing] but needs no otter. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Ops had recommended (a), otters without power, to avoid a loop of "no fuel, so no drill, so no fuel". The director pointed out that the fuel rule above already rules that loop out: while anchored the generator supplies power with no fuel, and if home devices and the drill together draw more than its output, they only slow down. *(Changed 2026-12-23: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - The director also noted that a drill drawing no power would leave the generator's output idle whenever the machine anchors. *(Changed 2026-12-23: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - **Leaning (director) — the drill draws power only while it runs, at about an engine's level.** The generator's load then hands over: engine and home while running, drill and home while anchored. *(Decided 2026-12-22: a drill draws half an engine's power, and there may be several. See "2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster".)* *(Changed 2026-12-23: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - **Leaning (director) — drill upgrades mine faster and draw more power.** The generator must then grow to run the drill, fields and research at full speed while anchored, not only to add turrets. *(Changed 2026-12-22: drills have no upgrades. See "2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster".)* *(Changed 2026-12-23: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - "The engine takes 50–60% of the output" was the director's example, not a value.
  - Open: how many drills — one built into the machine (ops' suggestion, not decided) or several built by the player. *(Decided 2026-12-22: the player builds several. See "2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster".)* *(Changed 2026-12-23: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- *Claude's reading (from the director's words that home devices and the drill "only slow down by the ratio" when they exceed the output):* whenever home devices and the drill get less power than they draw, all of them slow by the same ratio, as turrets do, whether anchored or running; room lights dim by that same ratio. In the MVP this takes the place of v2.0's load-shedding order (system catalog Q68). *(Changed 2026-12-22: freezer racks and potatoes get their power first; only drills and working devices slow down. See "2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster".)* *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

### Restart tool
- **Decided — no restart tool in the MVP (ops' option (a)).** A machine that runs out of fuel in the dark era is swallowed when the 15-s grace ends. The grace still saves a misclick on "anchor". The director: dying looks like the right direction. *(Changed 2026-12-22: one dark era now has 30 s of standing in all, at most 15 s at a stretch. See "2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead".)*
  - Part of the same option: an early warning when the fuel left will not last the rest of the dark era. *Claude's handling:* the warning shows at the dark-era warning, and whenever such a shortfall appears later. *(Refined 2026-12-22: a quiet notice also comes one day before, and one line always shows the hours of fuel. See "2026-12-22 (addendum 5) — preparing for the dark era, warnings, departure".)* *(2026-12-22: a shortfall that appears during the dark era also drops the speed to 1×. See "2026-12-22 (addendum 6) — what happens during the dark era".)*
  - Rejected: (b) a locked reserve tank opened with one button; (c) an auxiliary generator that an otter starts during the grace, burning building materials at a poor rate; (d) an emergency switch that lets the heart burn materials.
  - The 2026-12-19 picture of reviving an auxiliary generator as the dark closes in is not used in the MVP.

### To work out in more detail later (director)
- How many drills. *(Decided 2026-12-22: several. See "2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster".)*
- Numbers: the generator's output, the engine's and the drill's draw, fuel per second of running, and what one otter mines per hour. *(Test values set 2026-12-22. See "2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster".)*
- Whether otters carry fuel ore to the heart, or the heart draws it from storage. *(Decided 2026-12-22: otters carry it to the generator's own fuel store. See "2026-12-22 (addendum 7) — the order in which the MVP is built, what goes into build 1, the generator's fuel store".)*
- Running out of fuel while running in the light era: the machine stops, anchors and mines; whether the 5-s anchoring burns fuel. *(Changed 2026-12-26: from the 14th file a generator without fuel stops and the player starts it again by hand; otters can dig shale by hand. See addendum 46.)*
- What generator upgrades raise (output, fuel efficiency). *(Partly decided 2026-12-22: a higher tier allows more modules. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*
- The "power %" figures on screen for home and the drill.

- Next in the combat-frame order: checking the v2.0 sight rules against the decisions so far.

## 2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5

The director's answers after look-dev round 4, given after a conversation with an outside assistant about the art and the machine's movement. Ops judged that conversation; points from it are marked "outside assistant".

### Modules
- **Decided — the machine is built from identical square modules (director).** A module is an open steel deck; it brings no walls. The player builds walls, doors and rooms on it, as before.
  - New modules are built from materials while the machine is anchored, and attached to it.
  - Every module has the same size. The size is open (balance); the director's sense was about 10 × 10. *(Decided 2026-12-22: 9 × 9. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)*
  - A module has no set purpose. What it is for depends on how the player uses the space after it is attached.
  - This settles the 2026-12-19 leaning "each support (wheel) adds a square open steel deck block".
- **Decided — an attached module belongs to the machine for good; joints never break (director).** Breakable joints would make the game too hardcore.
- **Decided — the game starts with one module, and a second module becomes possible fairly early (director).** The director had first leaned toward two, since a 3 × 3 heart leaves one module cramped even at about 10 × 10. The size is balance work for later. *(Later the same day the director was weighing odd module sizes, with the start count following the size: 11 × 11 and one module, 9 × 9 and two, or 7 × 7 and two or three. See "2026-12-21 — tone of the game; battery and spells after the MVP; story parked; module overlap and size; look-dev rounds 5 and 6".)* *(Decided 2026-12-22: 9 × 9, starting with one. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)* *(Changed 2026-12-23: the game starts with two modules. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
- **Decided — a new module may touch the machine along as little as one tile of edge; corner-only (diagonal) contact does not count (ops' option (a), director).** *(Extended later the same day: a new module may also overlap the deck already there. See "2026-12-21 — tone of the game; battery and spells after the MVP; story parked; module overlap and size; look-dev rounds 5 and 6".)* *(Changed 2026-12-22: that extension is withdrawn; modules never overlap. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)*
  - Ops' notes: one-tile necks are allowed, and outlines can turn jagged, adding wall faces for monsters to strike. That is the player's choice.
  - Not chosen: (b) a full side must meet; (c) half-offset snapping, as in brickwork (outside assistant).

### Movement
- **Decided — the MVP runs forward only (director).** The 2026-12-19 forward-only strip stays. *(Changed 2026-12-24: the machine can drive anywhere in the MVP. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Decided — after the MVP, the travel direction follows the destination on the map (director).** *(2026-12-22: the leaning is an open world made of zones that can be revisited. See "2026-12-22 (addendum) — generator tier 2, how the crew grows, the shape of the world after the MVP".)* *(Changed 2026-12-24: this comes in the MVP; the player points at the ground. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Leaning (ops and the outside assistant; not answered yet) — the machine never rotates.** Its grid stays fixed to the world's grid, and a change of direction is a crab-walk. The grid rules (one monster per tile, strikes from the four facing tiles, wall-top turrets, per-tile sight, the 8-direction flow field) all assume the two grids match. *(Decided 2026-12-24: the machine never rotates. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
  - Open: where a change of direction shows. (a) Only on the map screen, while the machine always runs forward on screen, as Factorio's space platforms do; (b) forward, with sideways crab steps inside the strip, to dodge rocks or pick where to anchor; (c) free 360° travel. *(Decided 2026-12-24: the machine drives anywhere the player points. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
  - *Claude's handling:* the look-dev draw list carries a travel-direction value now, so the later options need no rework.
- **Decided — the machine moves on corner track pods (ops' option A, director).** Chunky track units sit at the machine's corners and stick out a little past the outline. They replace the long side tracks used in look-dev so far. *(Refined later the same day: the pods are half hidden under the hull; see the next point.)*
  - Real-world references: NASA's crawler-transporter (a tracked truck at each corner, levelled by jacks at the corners) and self-propelled modular transporters (identical modules coupled together, each axle steered through 360°).
  - Ops' note: from straight above, motion is sold by the world, not by the wheels: ground and rocks passing, ruts left behind, dust and exhaust trailing. The pods say what the machine is.
  - *Claude's handling (for testing):* pods sit on the exposed corners of the outline, and each leaves a pair of ruts. During the 5-s anchoring, hydraulic jacks at the corners press down and the hull lifts slightly.
  - Not chosen: outrigger legs, an air cushion, screw drums, hidden tracks with ground signals only, dragline-style walking shoes.
- **Decided — the pods are half hidden (ops' option (a), director).** Seen from above in a locomotion test toy, pods sticking out on round mounts showed too much (director).
  - Each pod sits mostly under a corner of the hull. About half a tile of track shows past the side, and a little past the front or back. There is no mount on the deck.
  - Reason (from ops' proposal): when the lever goes down the machine stands still, so ruts and dust are gone; the pods must still show that the base is a vehicle in the scene the player watches most. Large exposed pods also crowded the turrets on the corner walls.
  - Not chosen: (b) almost hidden, only a thin edge showing, like a car's tyres seen from above, with motion shown by ruts and dust alone; (c) unchanged, sticking out on round mounts.
  - *Claude's reading:* after the MVP, during a diagonal crab-walk, a pod turning under the hull may show a little more at its ends.

### Ground and room lights
- **Decided — the start terrain is not a dead waste (director).** The grey-brown waste carries sparse traces of hardy, post-apocalyptic life: low grass and moss. It stays in the hostile-world grammar (chunky, matte, very low saturation) and never outshines the base.
  - Ops' note: round 4's ground, neutral grey with a dark crack network, had drifted from the decided grey-brown. Its cracked rock is kept as a candidate for a later terrain theme.
  - More terrain themes come after the look is frozen and ported (ops' recommendation, with the outside assistant).
- **Decided — rooms light up by themselves; there are no placeable lamps (ops' recommendation, director).**
  - The light is a strip along the top inner edge of each room's walls. It reads as built in, like a base load that comes with making a room (director).
  - Reasons (from ops' proposal): darkness has no rule effect in the MVP, so placing lamps would be a chore with no choice in it; room lights that dim with home power work as a gauge only if every room is lit; the lever scene's room-by-room change needs every room lit.
  - *Claude's reading:* a room is a space closed by walls and doors, as already decided, so open deck outside rooms gets no strip.
  - Open: whether lighting draws base power per tile, as climate control did in the old mobile game. To be asked with the generator, fuel and power details.
- **Decided — night raid rooms are dim: narrow blue-grey pools of emergency light, about 6–8% of the day-peace room brightness on average (ops' option (b), director).** Round 4 measured 13%, an even wash that did not read as combat when seen alone. The heart and the orange power lines stand out from the dark. Walls and key furniture stay readable where the pools reach, so "no black crush" still holds. *(Changed 2026-12-23. See "2026-12-23 (addendum 11) — the director's eye: too many colours aboard; who checks the pictures".)* *(Changed 2026-12-23, the part about the power lines: the lines stay dark. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

### Monster look
- **Decided — the basic monster is a physical, asymmetric, angular shard creature (director, accepting the outside assistant's proposal).**
  - It behaves like an insect swarm: it beats on walls, clings to the running hull and bursts when hit. Its look comes from something foreign instead: a broken slate or obsidian body, asymmetric and spiky, with three to five bent spikes or claws of different lengths, and no tidy head, thorax, abdomen and six legs.
  - It is matte charcoal and dark brown, with faint glints on only a few sharp ridges, so a searchlight or a blast makes a whole crowd flash at once. Small glowing eye points stay.
  - Movement: jerky, stop-motion tics. It pauses, snaps to a new angle and darts, and its strikes against walls tremble.
  - Death: it crumbles into a few angular fragments and a puff of black ash that takes the light. No body fluids.
  - The size stays within one tile.
  - Reasons (from the outside assistant): a solid body keeps the feel of walls being beaten and of mortar blasts; it keeps the two darks apart, since the light era's enemy can be shot and the dark era's cannot; it fits the hostile-world grammar; and opaque instances stay light for 200 monsters.
  - Ghost-like formless shapes are kept for later: presences in the dark era, and a special mid- or late-game variant.
  - This replaces the insect-like placeholder and relaxes "fully matte" for monsters, which may now show faint ridge glints.
  - Open: where the monsters come from, native life or remnants of the parent planet's superintelligence. The answer tips the look toward shell and bone, or toward black mineral and artificial debris. *Claude's reading:* the slate and obsidian description leans mineral for now.

### Look-dev round 4 result
- Round 4: branch `claude/lookdev-r4-fable`, commit 3c4d198.
- Ops' check:
  - All 15 scenes re-rendered pixel-identical to the committed stills, with no outside requests.
  - Exactly 200 monsters with `count=200`. At 200 monsters: 53 draw calls, 6 scene lights, 2 shadow lights.
  - The root `npm run check` passes.
- The director: far less of the generic AI look than before.
  - The ground is too alien and grotesque for a start terrain.
  - There are too many lamps, and they look placed.
  - Peacetime and combat room light are hard to tell apart when each is seen alone, though clear side by side.
- Frame rate on the director's low-end PC: not measured yet.

### Look-dev round 5
- **Decided — look-dev round 5 is built by Fable's entry's worker on the round-4 code, covering both the first- and second-priority lists (director).** Ops writes the brief and shows it to the director before it is sent.
  - First priority: the start terrain, room light strips, night room brightness, softer searchlight cones, the new monster, corner track pods with ruts and passing rocks, and walls that read chunky from straight above.
  - Second priority: a one-module start scene with a second module attached by one tile, an anchoring scene with corner jacks, a stronger mortar, gear rack and breach, small fixes, and tilt comparison buttons.
  - *Claude's handling (for testing):* a searchlight with no target is off; the one-module scene uses a 12 × 12 module, a look-dev value only.
- Still open: the director's view on a slight camera tilt (the outside assistant suggested 75–82°), and the frame-rate measurement. *(Answered later the same day: a tilt of 80° comes first; the frame rate is to be measured later. See "2026-12-21 — tone of the game; battery and spells after the MVP; story parked; module overlap and size; look-dev rounds 5 and 6".)*

- Next in the combat-frame order: checking the v2.0 sight rules against the decisions so far.

## 2026-12-21 — tone of the game; battery and spells after the MVP; story parked; module overlap and size; look-dev rounds 5 and 6

The director's answers after a conversation with an outside assistant about the tone of the game, late-game firepower and the old game's spells, and after look-dev round 5. Ops judged that conversation; points from it are marked "outside assistant".

### Tone of the game
- **Decided — three lines for the tone of the game (ops' proposal; the third line rewritten by the director).**
  1. The world outside is vast and indifferent.
  2. Inside the base it is warm, and every action feels good in the hand.
  3. As the base grows, daily raids turn into a satisfying sweep. Late-game tension comes from late-only threats, such as boss fights and the gate battles needed to reach the ending, with a big step up in difficulty (director).
  - The director: daily raids losing their threat late in the game is a common weakness of the genre, but this game will not fight it by keeping late raids tiring on purpose. Ops' first wording of the third line, "barely hold on early, overwhelm in the mid and late game", was dropped as misleading.
  - Ops' notes: this fits "risk and reward rise as the machine nears its destination". The MVP has no late game, so the third line guides the design after the MVP. Story and ending are parked (below), so only the shape of a gate battle is recorded here, not its content.

### Spells and the battery
- **Decided — spells and the battery both come after the MVP (director).** The old game's spell numbers are not carried over now.
- The director's re-evaluation of "no battery", for after the MVP:
  - The old game's cost skeleton (battery energy and cooldowns) can be brought over as it is.
  - Spare power in peacetime gets a role.
  - The added system is not complicated.
  - Balance is easier than in the old game, where generators and batteries could be spammed; the old game even planned a leak in proportion to the charge to hold that in check. *(Corrected 2026-12-22: the leak was not only planned, the old game had it. See "2026-12-22 (addendum 9) — two switches per otter, five holes in build 2, how old rules are carried over".)*
- **Leaning (ops, after the director's re-evaluation) — after the MVP, a battery arrives with spells, on the old game's skeleton of battery energy and cooldowns.** *(Decided 2026-12-22. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)* *(Changed 2026-12-25: the leaning is now that what were to be spells become heavy guns on the base, aimed by hand. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
  - Reason (ops): the heart is the only generator and grows only through research and crafting, so a battery cannot raise income; it can only hold a capped income for later. Deck space on the modules also limits how many fit. A leak in proportion to the charge is probably not needed; that is to be judged in play.
  - Spare peacetime power gets a choice: use it now, or store it for a fight. Fuel stays the journey's resource and power the fight's.
- **Proposed (ops, not answered yet) — turrets never draw on the battery; it feeds spells only.** Turrets keep running on the generator's live output, so the "power %" display, the lever scene and "power is ammo" stay as decided. If turrets drew on it, more batteries would mean stronger turrets during a raid: the same spam in another form. *(Decided 2026-12-22 with one exception: a few top-tier turrets also spend stored energy with every shot. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)* *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*

### Story and ending
- **Parked (director).** Story and ending elements, including the old game's relay and the supply of an immunity patch, are kept out of decisions for now. The work focuses on the MVP and on judging the fun. Ideas for the ending from the outside assistant and from ops are not recorded as decisions.

### Modules
- **Decided — a new module may also overlap the deck already there (director).** Square modules attach with high freedom: touching along as little as one tile of edge, as decided earlier, or overlapping. Once attached, a module is permanent. The director expects players to avoid strange shapes anyway, since they are bad for defense. *(Changed 2026-12-22: withdrawn; modules never overlap. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)*
  - *Claude's reading:* the director's "one edge touching" is the rule already decided, so corner-only contact still does not count. Overlapped tiles are simply one deck. *(Changed 2026-12-22: there is no overlap. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)* The pods follow the convex corners of the joined outline, as round 5 already draws them.
- **Open (the director is weighing it) — the module size.** Odd sizes keep the 3 × 3 heart centred and the module symmetric: 11 × 11 with a one-module start, 9 × 9 with a two-module start, or 7 × 7 with a two- or three-module start. The start count may follow the size. *(Decided 2026-12-22: 9 × 9, starting with one module. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)*
- The look-dev big base (24 × 19 tiles below the lever room's bump) is not built from modules. It is to be reworked some day, not now (director).
  - Ops' check: none of the three sizes fits it without overlap. The nearest is six 9 × 9 modules, three across and two down (27 × 18).

### Look-dev round 5 result
- Round 5: branch `claude/lookdev-r5-fable`, commit cdc1fab.
- Ops' check:
  - All 26 stills re-rendered pixel-identical to the committed ones, with no outside requests and no page errors.
  - Exactly 200 monsters with `count=200`, at night and by day.
  - Night with 200 monsters: 74 draw calls, about 427,000 triangles, 6 scene lights (4 active) and 2 shadow lights, all within the limits.
  - 93 button switches ran without a reload or an error. The root `npm ci && npm run check` passes.
- Mid-work instruction from the director to Fable's entry's worker: the pods are about 3.4 tiles long and 1.5 wide, heavy gunmetal instead of yellow. About 0.5 tile shows past the side and 0.4 past the front or back. When ops asked whether the pods should show more, the director kept them as they are.
- Values Fable's entry's worker set for testing, among others: night raid rooms at 7.8% of the day-peace room brightness (within the decided 6–8%), night peace rooms at 60%, and a module assembled over 3 s. *(Changed 2026-12-23. See "2026-12-23 (addendum 11) — the director's eye: too many colours aboard; who checks the pictures".)*
- **Decided — the density of grass and moss stays as round 5 drew it (director).** No added design work.
- **Decided — a camera tilt of 80° comes first (director).** Round 5's buttons compared 90°, 80° and 70°. Tilting lets the south wall hide a little of a room's bottom row (about 0.36 tile at 70°).
- The frame rate on the director's low-end PC cannot be measured now. The director will report it later and judges it minor.
- *Claude's handling:* the director's answer on "how a module is assembled" is recorded above as the attach rule. The assembly animation stays as round 5 drew it, a frame and then deck plates settling in a wave over 3 s *[Claude, for testing]*.
- Still open: whether the monster's "spiky star" silhouette at the default zoom is all right.

### Look-dev round 6: firing range
- **Decided — look-dev round 6 is a firing range on round 5's night base (24 × 20, 200 monsters), built by Fable's entry's worker in the round-5 session (director).** Ops writes the brief and shows it to the director before it is sent.
  - It tests, from the player's game camera, how weapon light and effects read and how they cost. These weapons are not MVP weapons; the MVP keeps the basic turret and the mortar, which stand in the test as a scale reference.
  - The test has weapon buttons, slow motion and pause. The weapons sit on wall tops, one tile each, for testing only; the size of big weapons is open. Damage is a simple effects value, not a rule.
- The director's effect notes (for testing, not rules):
  - Rocket artillery (MLRS): 1 s to load each rocket (about 12 s for 12), then 12 rockets at 0.2 s intervals over 2.4 s, carpet-bombing a wide area; strongest against a swarm of 200. Later, aiming that concentrates fire where a rocket does not kill. The highlight is the backblast thrown out behind the launcher. Compare intervals of 0.1 s and 0.2 s. *(Changed 2026-12-26: 0.15 s between rockets and 1.8 s for the salvo, for testing; each rocket seeks its own best place instead of carpet-bombing one area. See "2026-12-26 (addendum 44) — the fourth otter, what shooting is worth, the early raids, and where rockets strike".)*
  - Thermobaric round: about 10 s to load, one shot. The highlight is impact, then a cloud, then a dome of fire, then a shockwave ring. *(Changed 2026-12-26: the thermobaric gun is given up as a weapon; its blast becomes the impact of the rocket launcher. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)*
  - Railgun: a shot every 1 s or every 2 s (compare both). Very strong against a single target, piercing in a straight line, drawn as a long blue-white line like a laser.
  - Medium-calibre rotary cannon: the core of damage per second in the mid and late game; not a decisive weapon. *(Changed 2026-12-22: the mid-game core is a 30 mm autocannon; a small-calibre rotary gun comes later. See "2026-12-22 (late night) — hard shells and the flame turret, the 30 mm autocannon, how damage and heat work".)* *(Changed 2026-12-26: the autocannon loses its calibre in its name and is a rotary gun with six barrels. See addendum 47.)*
  - The director is also drawn to an incandescent siege mortar and a heat-incinerating rotary gun, and above all wants a white beam that scorches the ground in a long sweep that lasts a while. *(Changed 2026-12-26: the beam does not travel in an arc or a sweep; it plunges into one round place that stands still for about 5 seconds. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)*
- From the outside assistant, used as starting values only: the beam charges 8–10 s and sweeps 45–60° over 2–3 s, its shadows turning, leaving a molten line; the railgun's line glows on for 0.3–0.5 s; the rotary cannon spins up for 0.3 s, with an amber to yellow-white muzzle and a glowing barrel. The outside assistant merged the incandescent siege mortar into the thermobaric round and the heat-incinerating rotary gun into the beam. *Open:* whether the director keeps that merge. *(Changed 2026-12-26: the thermobaric gun is given up as a weapon; its blast becomes the impact of the rocket launcher; the beam does not travel in an arc or a sweep; it plunges into one round place that stands still for about 5 seconds. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)*
- Background events for two themes (look only; light still changes no rule):
  - **Decided — grandeur works like thunder and lightning, in two versions (director).** A: a far flash, then a late shockwave and dust. B: irregular flickering brightness, like a variable star or a failing fluorescent tube, then stillness.
  - Cosmic horror *[Claude, for testing]*: something too large and indifferent, never a ghost or other supernatural thing, for example a vast shadow crossing the ground very slowly while the outside goes dim and the base lights stay clear.
- *Claude's handling (for testing):*
  - Flash safety follows WCAG 2.3.1: nothing large flashes more than three times a second. The MLRS backblast is one continuous glow over the 2.4 s, each rocket's own flash and the rotary cannon's muzzle flash stay small, and version B's flicker changes whole-scene brightness no more than three times a second. A flash-reduction button is included.
  - The beam sweeps a scripted arc on its own. Whether the player aims it is a rule question for after the MVP. *(Changed 2026-12-26: the beam does not travel in an arc or a sweep; it plunges into one round place that stands still for about 5 seconds, and only the player fires it. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)*
  - The railgun's blue-white is the director's colour; round 6 checks that it does not read as the blue-grey emergency light.
  - The director's reference photos are described in the brief in words and are not committed.
- **Decided — look-dev keeps the recipe, not the photos (ops' proposal, director).** The scenes are deterministic, so stills come back from the code with the same URL and time. From round 6 on, a look-dev branch commits code and at most a few small JPEG comparison sheets, no full-size PNGs. The playable single-file build is kept outside the repository.
  - Ops' measurement: GitHub reports the repository at about 450 MB, while `main` holds 1.5 MiB. The rest is PNGs on nine look-dev branches and the monster lab, and a default `git clone` fetches every branch. Cleaning up the old branches is to be asked after round 6.

- Next in the combat-frame order: checking the v2.0 sight rules against the decisions so far. *(Done 2026-12-22, except what to take from v2.0, which waits for an answer. See "2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker".)*

## 2026-12-22 — sight rules and rocks; 9 × 9 modules, no overlap; first playable; look goal and graphics worker

The director's answers to the sight questions, the module size and the plan for a first build to play, and after look-dev round 6.

### Sight
- **Decided — an otter on a firing step sees as if it stood on top of the outer wall the step touches (director).** It sees over that wall as widely as a turret on it would. A step in an inside corner touches two outer walls and sees over both. Walls farther away still block sight.
  - Rejected: a window one tile wide, seeing only through the wall tile in front of the step. The director: it would feel bad in real play.
  - Lab comparison (lab values, not rules): on the 9 × 9 deck with four corner turrets and three otters, steps in the middle of the walls gave the otters 5–20% of the kills with the one-tile window and 20–28% with the wide view, and walls broke less often with the wide view.
  - Ops' note: the otter now sees as widely as a turret and uses no power, so range and firepower have to keep the two apart.
- **Decided — how sight is computed (ops' option (a), director).** Lines run from five points of the shooter's tile, its centre and its four corners, to the centre of the target's tile. The target is seen if any one line is clear.
  - *Claude's reading:* ops' recommendation given with this option was accepted together with it: two walls that touch only at their corners leave no gap to see or shoot through.
- **Decided — the bodies of otters and monsters never block sight or shots (ops' proposal, director).**
- **Decided — sight has no distance limit; only weapon range limits a shot (ops' option (a), director).**
- **Proposed (ops, not answered yet) — what to take from the v2.0 sight rules.** *(Decided later the same day. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*
  - Kept: walls block sight completely, no peeking around a wall from beside it, and no fog of war over hidden tiles.
  - Left out of the MVP: cover chance, hiding on top of walls, corner aiming and the advance after 6 s, smoke, radar, and allies blocking the line of fire.
  - Injuries that reduce sight are looked at with the heritage question on health.

### Rocks outside
- **Decided — rocks outside carry two separate properties from the start: whether they block movement and whether they block sight (director).**
  - In the long run there are two tiers: low rocks, which block movement only, and tall rock walls, which block movement, sight and light.
  - Reasons (director): explosion flashes and searchlights are cut off sharply, which adds realism, and the mortar gains tactical value.
  - *Claude's reading:* the first playable has only the tall kind, and few of them; low rocks come later.
  - Tall rocks block sight by their shape. Light itself still changes no rule.
- **Leaning (ops) — the mortar keeps its shared-sight rule** ("2026-12-20 — mortar placement, aim and blast; placement preview"). It reaches over a tall rock to a monster that some other turret or otter can see. A monster nobody sees is not a target.
- **Proposed (ops, not answered yet) — no tall rock stands within 3 tiles of the anchored machine** *[Claude, for testing]*, so that no blind spot sits right against the walls. *(Decided later the same day. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*

### Modules
- **Decided — a module is 9 × 9 tiles, and the game starts with one (director).** This closes the open module size and answers part of heritage question 6; the starting layout, storage and room rules stay open there. *(Changed 2026-12-23: the start count is two; the size stays. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
  - Rejected: 11 × 11. It is too big, it leaves less freedom of shape, and fitting three or four rooms into the first module goes against the design: the player must have a strong reason to add modules. 7 × 7 was not chosen.
  - Early on the player places only a research bench, a stove, beds and a workbench, with no separate rooms.
  - Bonuses for separate rooms (research room, sick room, bedrooms, later one per otter, and kitchen) are the reason to expand from the early-to-mid game on. *(2026-12-22, later: bonuses for the four rooms are decided. See "2026-12-22 (later) — storage racks, room bonuses, materials and devices, repair speed, feedback on the first playable".)*
  - Ops' count: with outer walls all around and the 3 × 3 heart, one module leaves 40 tiles, and two joined along a full side leave 103.
- **Decided — modules never overlap (director).** A new module attaches along at least one tile of edge; touching only at corners does not count. This replaces the overlap rule of 2026-12-21. Attached modules stay for good, as before.

### First playable
- **Decided — the first build the director plays on the PC is one battle (ops' option (a), director).** Walls, turrets, firing steps, the alarm, the lever, a raid and the repair after it, with minimal graphics.
  - The domestic systems are layered on in later builds.
  - Rejected: (b) the domestic systems in the same first build, because much is still undecided and the first play would come later.
  - The director wants to keep making the rules concrete, play on the PC, and steer development with that feedback.
  - *Claude's reading:* this is a step toward the MVP, not the MVP. The MVP still needs both hooks ("2026-12-18 — concept").

### Look-dev: goal, worker and round 7
- **Decided — the look goal is fully realistic light (director):** screen shake, shock on the surroundings, bursts of light and fire that look as if a real physics engine drove them. The director accepts that building an engine of our own would be inefficient, and still wants the quality pushed up.
- **Decided — 3D, graphics and shader work is done by a Claude session at xhigh effort from now on (director).** It takes over from Fable's entry's worker. *(Changed 2026-12-25: high for the hardest work, medium for ordinary work. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- **Decided — look-dev round 7 is one scene of about ten seconds (ops' proposal, director).** A thermobaric round goes off, and after a far flash a shockwave sweeps over the base. The base stays a clean toy miniature, as `docs/ART_DIRECTION.md` says; only light, fire and shock become realistic. Ops writes the brief and shows it to the director before it is sent.
  - The MVP and the first playable keep minimal graphics.

- Next: the first playable's starting layout and raid strength, then rooms and storage (rest of heritage question 6), then the domestic systems *[ops' proposed order]*.

## 2026-12-22 — the first playable: one battle of five raids

*(History: this section describes a build that is long gone. Where a later entry differs, the later one holds. It stood only on the trunk until 2026-12-26.)*

- **Decided — the first playable starts with a finished base (director).** This build is for judging how combat feels. Starting from an empty deck comes with the domestic test and the commercial version.
  - One 9 × 9 module with walls on its outer ring and the generator, 3 × 3, at its centre. The generator cannot be moved and monsters do not go for it.
- **Decided — a battle is five raids, each larger than the last (director).** Beating the fifth wins. The player calls each raid with a button.
- **Decided — when every otter is incapacitated, the battle is lost; otters never die (director).** An incapacitated otter stays down until that raid ends.
- **Decided — a beaten raid pays materials, of one kind (director).** Between raids the player repairs and rearranges, and chooses between repairs, new turrets and generator upgrades. In this first build the generator is upgraded directly with materials.
- **Decided — left out of the first build (director):** running, the dark era, new modules, farming, cooking, sleep, research, morale, spells, the battery and fuel. First aid is left out too.
- **Decided — first-build limits (director):** turrets move only between raids; the alarm shows only an arrow toward the raid's side; one button calls everyone back inside; screen effects never flash big more than three times a second, and flashing and screen shake can be reduced.
- *[Claude, for testing]* Numbers tuned with the bots of `tools/selfplay.ts` (rules unchanged). The full list is in `src/config/battle.ts`.
  - Raid sizes 8 · 14 · 22 · 34 · 48 (ops' starting values were 6 · 10 · 16 · 26 · 40). Rewards 60 · 80 · 100 · 120; the start gives 60.
  - Walls and doors have 500 health (lab: 300), monsters 50 (lab: 40). Monsters set off up to 8 s apart.
  - Prices: wall 10, door 15, firing step 10, basic turret 60, mortar 200; generator levels 60 · 80 · 100 · 120. The generator feeds 5 basic turrets and 2 more per level.
  - Result over 200 games each: the bot that repairs and adds turrets and generator levels in turn beats all five raids in 57.5%, the bot that only repairs in none; both beat the first raid every time. A game takes about 10 minutes at normal speed.
- What Claude had to choose to build it is listed in `docs/OPEN_QUESTIONS.md`, "First playable".
- **Second pass, after the director played it (2026-12-22).**
  - **Decided (director):** repairs of wrecks and dents go faster while no raid is on; during a raid the repair rules and speed stay as they were. Raids 4 and 5 grow. The base starts with 3 material racks and 1 freezer rack along the inside of the outer walls.
  - *[Claude, for testing]* The racks are scenery for now, with no storage rule and no power draw; otters walk over them; they move between raids like other furniture.
  - *[Claude, for testing]* Repairs between raids are 4 times as fast. Raid sizes 8 · 14 · 22 · 40 · 62 (were 34 and 48 for the last two). Raid 4 pays 150 (was 120). Generator levels cost 40 · 50 · 60 · 70 (were 60 · 80 · 100 · 120). All other numbers above stand; these replace the ones listed there.
  - Result over 200 games each: the bot that saves for one mortar beats all five raids in 61%, the one that adds turrets and generator levels in turn in 18.5%, the one that only repairs in none. A won game takes about 7.5 minutes at normal speed, short of the 10 to 15 aimed for (`docs/OPEN_QUESTIONS.md`).
- **Third pass, after the second playtest (2026-12-22).** The rule for turret power and what the screen shows are decided in "2026-12-22 (after the second playtest) — turret power by switching on and off; brown waste, smoke stops at the base; look-dev round 7 result".
  - Changed: turrets draw standby power and switch on and off instead of slowing down; they aim for a full reload before the first shot; the bar, the map and the placing preview show it. The alarm's arrow no longer covers the messages, and "Repair all" says when nothing needs repair.
  - *[Claude, for testing]* Raid 5 has 60 monsters (was 62). Raids 1 to 4 (8 · 14 · 22 · 40), all rewards and all prices stay. A turret that is switched on holds its power for 1.5 s.
  - Result over 400 games each: the bot that saves for one mortar beats all five raids in 64%, the one that adds turrets and generator levels in turn in 17%, the one that only repairs in none. Over 200 games, putting everything into basic turrets wins 1%, into mortars 1.5%, into the generator none. A won bot game still takes about 7.5 minutes.
  - *[approved by the director]* Power is counted in large whole numbers, with a basic turret at 100. Approved as test values: the generator gives 500 at its first level, a mortar draws 200.
  - *[Claude, for testing; not part of that approval]* Each generator level gave 200 more. The change of scale left the balance as it was: 180 bot games end exactly as before. See "2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster".
  - At the old sizes the new rule made the game a little harder for the bots, not easier (52.5% and 11%).

- Next: the first playable's starting layout and raid strength, then rooms and storage (rest of heritage question 6), then the domestic systems *[ops' proposed order]*. *(2026-12-22, later: storage racks and room bonuses are decided. See "2026-12-22 (later) — storage racks, room bonuses, materials and devices, repair speed, feedback on the first playable".)*

## 2026-12-22 (later) — storage racks, room bonuses, materials and devices, repair speed, feedback on the first playable

The director's answers on storage, rooms, materials and devices, and repair, and feedback after playing the first playable. Some points come from an outside assistant that the director consulted; they are marked "outside assistant".

### Storage
- **Decided — no central store (director).** Storage is 1 × 1 racks, dragged out in rows: material racks, which draw no power, and freezer racks, which draw power and stop spoiling. It was the old game's default, and the director likes it. *(Refined 2026-12-24: shale has a store of its own, the fuel tank. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Decided — the first 9 × 9 module starts with 2–3 material racks and 1–2 freezer racks along the wall (director).** The look goal: racks visibly fill up, and freezer racks glow blue. *(Changed 2026-12-23: the player builds the racks. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
- **Decided — each rack tile has a total capacity, each item has a volume, and items mix in one rack (director).**
  - Rejected: one kind of item per tile.
  - Starting values, from the outside assistant *[for testing]*: capacity 100; materials 1–2; raw food 4; a cooked meal 10.
- Advice from the outside assistant that the director passed on and ops agreed with:
  - Freezer racks are for things that spoil, material racks for the rest. *(Refined later the same day: both kinds follow the same rules; a freezer rack only adds power use and stops spoiling. See "2026-12-22 (evening) — shale for the first dark era, floor stacks, the otters' day, crops, wood fibre".)* *(Changed 2026-12-24: shale no longer goes into material racks. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
  - The screen shows how full a rack is and its top one or two items.
  - Reservations are per rack, item and amount.
- **Decided — the player chooses what each rack accepts (director).**
  - *Claude's reading (shown to the director):* a rack starts by accepting everything that suits its kind; items are switched on and off by clicking the rack; touching racks of the same kind are set together.
- **Proposed (ops, not answered yet):**
  - When racks are full, goods pile up on the floor, where food spoils. *(Decided later the same day: a floor tile holds a volume of 25, the same for every item. See "2026-12-22 (evening) — shale for the first dark era, floor stacks, the otters' day, crops, wood fibre".)*
  - Otters carry materials from racks for building, crafting, cooking and fixing wrecks. *(Decided later the same day. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*
  - A freezer rack stays cold for 5 game hours without power. *(Decided later the same day. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*
  - A rack never breaks a room bonus. *(Decided later the same day. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*

### Room bonuses
- **Decided — bonuses for a research room, a sick room, a bedroom and a kitchen (director).**
  - A sick room is recognised by medical beds, not ordinary beds; the kitchen likewise by its cooking devices. The bedroom is approved too. *(2026-12-22: medical beds need research. See "2026-12-22 (addendum 3) — research in the MVP; first draft of generator tier 3".)*
  - *Claude's reading:* there is no penalty for not dividing rooms.

### No ammo, again
- **Decided — turrets and guns stay without ammo (director).** A passing mention of ammo the same day is to be ignored. *(Changed 2026-12-26: turrets get ammunition after all; it is tried in a test file first, after the 14th file. See addendum 46.)*

### Materials and devices (MVP: tiers 1 and 2)
- **Decided — supply differs per material, so that running and anchoring alternate (director).** Stone comes only while running; shale and ore only while anchored; wood fibre is grown indoors. *(Changed 2026-12-23, as a trial: the drill digs stone too. See "2026-12-23 (addendum 14) — build 2 played, stone from the drill, first answers on objects".)* *(Changed 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- The chain:
  - Running → collector → **stone** (tier 1): walls and floors, with no further processing. It takes the place of both wood and stone in the old game. *(Changed 2026-12-23, as a trial: the drill digs stone too; what the collector picks up stays as an extra. See "2026-12-23 (addendum 14) — build 2 played, stone from the drill, first answers on objects".)* *(Changed 2026-12-23, the trial that let the drill dig stone: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-24: the collector goes; stone is dug outside. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
  - Grow rack → **wood fibre** (tier 1): beds and furniture. It is wood and cloth in one. *(Refined 2026-12-23: not needed in large amounts early. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Drill → **ore** (tier 1) → smelter → **steel** (tier 2, the core material) → workbench → **components** (tier 2, for technical devices). *(Changed 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Drill → **shale** (tier 1; burns as it is, poorly) → refinery → **chemfuel** or **polymer** (tier 2). *(Changed 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- **Decided — five separate devices: collector, drill, workbench, smelter and refinery (director).** They open step by step, and the refinery comes with the second module. *(Refined 2026-12-22: only the refinery needs research; the other four can be built from the start. See "2026-12-22 (addendum 3) — research in the MVP; first draft of generator tier 3".)* *(Changed 2026-12-23: the drill is no device on the deck any more. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-24: the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)* *(Changed 2026-12-24: the refinery needs its research only. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)*
  - Rejected: merging them into three (drill, workbench, refinery).
- **Decided — the fuel the drill mines is called shale (director).** This names what earlier entries call "fuel ore". *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Rejected names: bitumen, crude, kerogen, carbon, coal.
- **Decided — the refinery makes one thing at a time, chemfuel or polymer, as the player chooses (director).**
  - Rejected: both at once from every batch.
- **Decided — ore has no direct use and must be smelted, while shale can be burned right away (director),** because the machine needs fuel to move from the start.
- **Decided — materials do not differ in weight or in the power needed to move them (director).**
  - Reason: it would be too complex, and it would put players off building with tier-1 materials early.
- More materials come after the MVP. They go into the single content table, as `CLAUDE.md` already requires.
- **Proposed (ops, shown to the director, not answered one by one):**
  - The game starts with enough steel for one smelter, which makes it the natural first goal. *(Changed 2026-12-23: 300 steel lies at the start. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
  - Refining is a gain, never a must: chemfuel runs longer for the same rack space.
  - The smelter runs on power only.
  - The MVP has one raw metal, ore; scrap comes later.
  - The collector works by itself, and the smelter runs by itself once loaded. *(Changed 2026-12-24: the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
  - Stone looks like smooth matt pressed blocks, since rough texture is kept for the hostile world.
  - Chemfuel and polymer are for longer running, combat gear, medicine and advanced turrets, not for ammo. *(Changed 2026-12-26: turrets get ammunition after all; it is tried in a test file first, after the 14th file. See addendum 46.)*
- **Open:** the Korean and English names of wood fibre; the starting numbers of every material; what each building costs. *(Later the same day: test values for the numbers and several costs were recorded; the names stay open. See "2026-12-22 (evening) — shale for the first dark era, floor stacks, the otters' day, crops, wood fibre".)* *(The names were decided later the same day. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*

### Repair
- **Decided — repair during a raid stays as it is (director):** none with the lever down; with the lever up, otters in work clothes may repair, and the turrets are then off.
  - Ops had proposed forbidding repair in an anchored raid altogether; not taken.
- **Decided — repairs between raids become faster (director).** *[Claude, for testing]* four times the raid speed, so one otter raises a wrecked wall in about 17 s instead of 67 s.
  - This changes "Peacetime repair uses the same speed" of 2026-12-20.
  - *Claude's reading:* the chase keeps the old speed.

### Later: what otters are for in the late game (after the MVP)
- **Leaning (director)** — when high-tier turrets far outgun otters, otters are the ones who use one-off, spell-like weapons (the old game's EMP pulse, an orbital beam that drains a large battery, a shield generator) and usable items at the right place and time.
  - These would feel wrong without a worker, or as a turret firing on a timer.
  - This is also why otters should not spend raids repairing walls.
- **Proposed (ops):**
  - Turrets are the steady fire, otters the decisive blow.
  - Big devices need an otter to go to them and set them off.
  - Items could be made of the new materials (chemfuel: incendiary; components: EMP; polymer: first-aid kit). *(Changed later the same day: no incendiary; the first item is a shockwave launcher that uses chemfuel. See "2026-12-22 (night) — cooking, basic crop yield, weapon realism, the otters' first usable item, damage types".)*
  - One or two item slots per otter. *(Later the same day: one charge per otter to start with. See "2026-12-22 (night) — cooking, basic crop yield, weapon realism, the otters' first usable item, damage types".)*

### The first playable
- Two builds were made from the same brief by mistake. **Decided — the one on branch `claude/practical-feynman-2l7vnb` (commit d293113) is the one that continues (director, after playing it).**
- The director's feedback: "quite fun".
  - Saving up for a mortar before the fourth raid by not building basic turrets was clearly fun.
  - So was building firing steps so that all three otters can shoot wherever the raid comes from.
- **Decided — the second pass (ops' proposal, approved by the director):**
  - It keeps the mortar's price of 200 and the firing steps as they are.
  - It makes raids 4 and 5 larger, because a mortar made the game too easy.
  - It speeds up repairs between raids and shows the starting racks.
  - It is merged to `main` only after an independent review and after the director has played it.

- Next: starting numbers for the materials, then the otters' day (meals, sleep, work), then usable items *[ops' proposed order]*. *(Later the same day: the numbers and most of the otters' day were recorded. See "2026-12-22 (evening) — shale for the first dark era, floor stacks, the otters' day, crops, wood fibre".)*

## 2026-12-22 (evening) — shale for the first dark era, floor stacks, the otters' day, crops, wood fibre

The director's answers on starting numbers, storage on the floor, and the otters' day. Numbers marked *[for testing]* are starting values to tune by play, not rules.

### Storage on racks and on the floor
- **Decided — preparing for the first dark era takes about five racks of shale (director).** The harder of the options ops offered. *(2026-12-22: the amount stays; 300 of the 480 now fit into the generator's own fuel store. See "2026-12-22 (addendum 7) — the order in which the MVP is built, what goes into build 1, the generator's fuel store".)* *(Changed 2026-12-24: shale is kept in fuel tanks, not racks. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Decided — one floor tile holds a volume of 25, the same for every item (director).** A rack tile holds 100, so the same goods take four times the room on the floor.
  - Reason (director): the point of a material rack is to store goods that do not spoil in less space. The limit goes by volume and covers all such goods, not only shale.
  - Ops' count: 480 shale fill five rack tiles or twenty floor tiles. *(Changed 2026-12-24: shale is kept in fuel tanks. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Decided — a freezer rack follows the same rules as a material rack as far as possible (director).** It differs in two things only: it draws power, and what it holds does not spoil. Reason: easier to understand and to manage.
  - *Claude's reading (shown to the director):* food may lie in a material rack or on the floor, but it spoils there.

### The otters' day
- **Decided — otters sleep together at night by default, and the player can switch single otters to a night shift (ops' option (a), director).**
- **Decided — hunger by kind of work, crop growth, free time and mood are tuned from the old game's values (director).** The director shaped those with great care.
- Old values taken over *[for testing]*:
  - Day: up at 6, work from 7, no new work from 19 (a job under way is finished), bed at 22. Night shift: sleep 10–18, work 19–7. *(Refined 2026-12-22: when otters lie down and get up in detail, and where the night shift hours come from. See "2026-12-22 (addendum 9) — two switches per otter, five holes in build 2, how old rules are carried over".)* *(Changed 2026-12-24: the day ends when the aftermath of a raid is done. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
  - Hunger runs from 100 to 0 in 16 game hours of light work (6.25 per hour). Factors: sleep 0.45, rest and eating 0.70, light work 1.00, heavy work 1.35 (mining, building, repair, farming, hauling). An otter eats at 25 or below. A cooked meal gives 80, raw food 30.
  - Rest runs from 100 to 0 in 20 hours. A bed fills it in 8 hours; the floor is 0.7 times as good.
  - Mood starts at 50. In five steps it changes work speed from 0.70 to 1.15 and fire rate from 0.80 to 1.15.
  - Mood gains: luxury meal +20, victory +12, own bedroom +10, fine meal +5, good sleep +5. Mood losses: exhausted −12, starving −10, an otter down −8, slept on the floor −4. *(2026-12-22: hungry −4, raw food −4 and malnutrition −8 / −14 join them. See "2026-12-22 (addendum 8) — what goes into build 2, starving as in the old game, look-dev round 7 closes".)*
- There is no recreation gauge, as in the old game's final version *[Claude, for testing]*.
- Ops' note: a game hour is 30 s here and was 37.5 s in the old game, while work runs in real seconds. An otter therefore gets about 80% as much done in a day, so the same numbers feel a little tighter.

### Crops
- **Decided — the MVP has two crops: one basic crop without power and one better crop that needs power (director).** *(Named later the same day: the basic crop is the mushroom, the better one the potato. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*
  - The basic crop needs no power and grows anywhere on the deck, inside walls or not. It is not described as "growing in the dark", because rooms light up by themselves and the phrase would mislead (director).
  - The better crop yields 5 in 4 days and withers backwards during a power cut *[numbers from the old game's mushroom, for testing]*.
  - Reason for a single basic crop (director): the old game's two, 3 in 3 days and 2 in 2 days, are worth almost the same.
- **Later (director):** several basic crops with real trade-offs, such as fast with a low yield, slow with a high yield, or immune to certain disasters.
- **Proposed (ops, not answered yet) — the basic crop yields 3 in 3 days,** rather than 2 in 2 days: the same yield per day with less planting and harvesting. *(Changed later the same day: 6 in 3 days, for testing. See "2026-12-22 (night) — cooking, basic crop yield, weapon realism, the otters' first usable item, damage types".)*
- **Decided — wood fibre yields 10 per tile every 3 days (ops' proposal, director)** *[for testing]*. The old game had no growth value for it.

### Cooking
- **Open —** the old recipes ask for different ingredients (two kinds for a fine meal, three for a luxury meal), which two crops cannot supply. *(Decided later the same day. See "2026-12-22 (night) — cooking, basic crop yield, weapon realism, the otters' first usable item, damage types".)*
- **Proposed (ops, not answered yet) — drop "different" and keep the counts:** simple meal 1 basic; fine meal 2 basic; luxury meal 2 basic and 1 better crop. The alternative is a simple meal of 1 basic and a fine meal of 1 basic and 1 better crop, with luxury meals later. *(Decided later the same day: the first option. See "2026-12-22 (night) — cooking, basic crop yield, weapon realism, the otters' first usable item, damage types".)*

### Starting numbers for the materials
Ops' proposals, recorded with the director's approval as test values; none of them is a rule. All *[for testing]*.
- Volume: every material 1, ore 2.
- Running burns 10 shale per game hour, so two days of the dark era take 480. One otter on the drill mines 10 per hour. *(Changed later the same day: that is one module; every further module adds 5. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)* *(Changed 2026-12-23, as a trial: one otter on the drill digs 15 an hour, and smelting takes twice as long. See "2026-12-23 (addendum 14) — build 2 played, stone from the drill, first answers on objects".)* *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-23: the 5 are added from the third module on. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)* *(Changed 2026-12-26: from the 14th file the generator always runs at full output and burns a fixed amount of fuel by its tier. See addendum 46.)*
- Running collects 10 stone per hour. One wall tile costs 10 stone. *(Changed 2026-12-24: 15 stone. See "2026-12-24 (addendum 22) — precious defences: dearer walls and turrets, reinforced concrete".)*
- Smelting: 2 ore make 1 steel. Crafting: 3 steel make 1 component.
- Refining: 2 shale make 1 chemfuel, which runs the machine as far as 3 shale; 3 shale make 1 polymer.
- Costs: smelter 30 steel; basic turret 20 steel; material rack 5 steel; freezer rack 10 steel and 1 component; mortar 40 steel and 6 components; the deck of a new module 100 steel. *(Changed later the same day: the deck of a new module costs 60 steel. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)* *(Changed 2026-12-23, as a trial: the second module comes with its outer walls, for 60 steel and 250 stone. See "2026-12-23 (addendum 14) — build 2 played, stone from the drill, first answers on objects".)* *(Changed 2026-12-24: turret 40 steel, mortar 80 steel and 6 components. See "2026-12-24 (addendum 22) — precious defences: dearer walls and turrets, reinforced concrete".)* *(Changed 2026-12-25: the smelter costs 30 stone and 20 ore, the material rack 10 stone. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
- The game starts with 60 stone, 60 steel, 100 shale, 20 wood fibre and 4 components. *(Changed 2026-12-23: the starting stock. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
- **Proposed (ops, not answered yet) — the second module is only just affordable right before the first dark era.** The alternative is day 4–5, with the deck at 60 steel. *(Decided later the same day: the alternative, day 4–5 at 60 steel. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*
- These numbers belong to the full game. The first playable keeps its own simpler prices.

### Still open
- Whether an otter woken by the alarm in the middle of its sleep gets a penalty *(proposed by ops: the alarm wakes everyone)*. *(Decided later the same day: no separate penalty. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*
- The names of wood fibre and of both crops. *(Decided later the same day: fiberwood, mushroom and potato. See "2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use".)*

- Next: cooking, then the otters' usable items *[ops' proposed order]*. *(Later the same day: both recorded. See "2026-12-22 (night) — cooking, basic crop yield, weapon realism, the otters' first usable item, damage types".)*

## 2026-12-22 (night) — cooking, basic crop yield, weapon realism, the otters' first usable item, damage types

The director's answers on cooking and usable items, after a conversation with an outside assistant about weapons. Numbers marked *[for testing]* are starting values to tune by play, not rules.

### Cooking and the basic crop
- **Decided — only luxury meals need the better crop (ops' option (a), director).** Simple meal: 1 basic crop. Fine meal: 2 basic. Luxury meal: 2 basic and 1 better crop. The old rule that ingredients must differ is dropped.
  - So a power cut costs the good meals, not the ordinary ones.
- **Decided — the basic crop yields 6 per tile in 3 days** *[for testing]* (the outside assistant's point; recommended by ops, approved by the director).
  - Reason: at 3 in 3 days, fine meals for three otters need about 11 tiles, too many for a first module with 40 free tiles. At 6 they need about 6. This departs from the old game's value because the base is much smaller.

### Weapons: what fits the game
- **Decided — our weapons are limited to ones with a root in reality (the director's idea; approved as a rule).** A weapon must exist, have been planned or researched, or be possible in theory; it need not have been in service. No fantasy elements such as poison or lightning towers.
  - Ops' reasons: the strange belongs to the monsters, the real to our side, which keeps one tone. Variety comes from the shape of the attack (single shots, lobbed shells, saturation, a piercing line, a sweep, a short cone, stopping a whole crowd), not from elements.
- **Proposed (ops) — three questions for a new weapon:** does its name tell what it does; does it have a real, planned or theoretical root; does its attack have a shape no other weapon has?

### Usable items for otters
- **Decided — an otter's usable item is a single decisive act that would not work as a turret,** because of balance, plausibility or the way it is used (the director's idea; approved as a rule).
- **Decided — the MVP's first item is a shockwave launcher (director).** An otter fires a cone-shaped shockwave that pushes the crowd off the wall. The model is the vortex ring gun the US Army researched. *(Changed 2026-12-26: the otters' shockwave launcher and its charge go, for now. See addendum 48.)*
  - It takes over the role of the old game's rampart pulse, without a battery.
  - Rejected: an incendiary grenade (area fire is a flame turret's job); a "concussion charge" with no real root (director); a frag-free blast grenade, which was the other option; a flare that lights up the dark, because light changes no rule.
- **Decided — it is used only from a firing step,** not through a wall (approved).
- **Decided — the player aims it directly,** also while paused; otters never use it on their own (approved). *(Refined 2026-12-22: it always fires exactly where the player aims, whatever the otter's skill. See "2026-12-22 (addendum 4) — choosing the first three otters, nine jobs, what the skills do".)*
- **Decided — an otter takes one charge from the combat rack when putting on combat gear** (approved).
- **Proposed (ops, test values):**
  - The cone reaches 3 tiles from the wall and is 5 tiles wide at its end.
  - Everything in it is pushed back 2 tiles together and stands still for 2 s, with almost no damage. The push and the 2 s are the old rampart pulse's values. Pushed monsters come back into the mortar's reach, whose minimum range is 3 tiles.
  - One charge costs 5 chemfuel. An otter may return to the rack for another during a fight, leaving its firing step empty.
- *Ops' note:* chemfuel needs the refinery, which comes with the second module, so the launcher is a reward for the second module. *(Changed 2026-12-22: the refinery and the launcher each need research. See "2026-12-22 (addendum 3) — research in the MVP; first draft of generator tier 3".)* *(Changed 2026-12-24: the refinery needs its research only. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)* *(Changed 2026-12-26: the launcher goes, for now. See addendum 48.)*

### Damage types: physical, thermal, electromagnetic
- **Leaning (director) —** bring the old game's three types over. If they come, thermal and electromagnetic turrets come too. *(Decided later the same day for physical and thermal damage, with new formulas. See "2026-12-22 (late night) — hard shells and the flame turret, the 30 mm autocannon, how damage and heat work".)*
- **Proposed (ops, not answered yet) — add each type as a pair, a new monster and the weapon that answers it:** *(Decided later the same day: the hard shell and the flame turret come first after the MVP. See "2026-12-22 (late night) — hard shells and the flame turret, the 30 mm autocannon, how damage and heat work".)*
  1. MVP: the one monster and physical turrets only; damage types do nothing yet.
  2. Then thermal: a monster with a hard shell, and a flame turret that burns chemfuel. Heat softens the shell so that physical damage works, as in the old game. *(Corrected later the same day: the flame turret uses chemfuel only to build it; firing uses power alone. See "2026-12-22 (late night) — hard shells and the flame turret, the 30 mm autocannon, how damage and heat work".)*
  3. Then electromagnetic, together with the battery: monsters bound together by a signal *[Claude's idea]*, and a pulse emitter. *(Decided later the same day: the signal monster. See "2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster".)*
- **Proposed (ops) — the pulse emitter** stands on a wall like a turret, draws on the battery, and is set off by the player as a cone in the direction it faces. It stops and disrupts; it does not push. It would replace the old game's free-aimed circular pulse. *(Changed 2026-12-26: the pulse emitter is a turret of 1 by 1 with a design of its own; whether it pushes is open. See addendum 48.)* *(Changed 2026-12-26: replaced: the player points at one monster and a pulse bursts around it, stunning; the emitter stands on one wall tile and takes a discharge chip a shot. See addendum 49.)*
- *Ops' reading:* a railgun does physical damage, since it strikes with a metal slug.

- Next: damage types and monster kinds, then the director's feedback on the second pass of the first playable *[ops' proposed order]*.

## 2026-12-22 (late night) — hard shells and the flame turret, the 30 mm autocannon, how damage and heat work

None of this is in the MVP. It sets the direction for the first steps after it. Numbers are starting values for testing.

### Order after the MVP
- **Decided — the first pair after the MVP is a monster with a hard shell and a flame turret (director).** Electromagnetic damage still comes later, with the battery. *(Pulled forward into build 3 on 2026-12-24. See "2026-12-24 (addendum 33) — a shelled monster and the flame turret come early, into build 3".)*
- **Decided — no field or hook for damage types goes into the MVP code (director).** They are added with this pair. *(Pulled forward into build 3 on 2026-12-24. See "2026-12-24 (addendum 33) — a shelled monster and the flame turret come early, into build 3".)*

### Flame turret
- **Decided — it is an early-to-mid-game turret, and its range is never stretched to keep it useful later (the director's idea).** Later it keeps a few places where monsters gather, for example beside a wall that tends to break. *(Changed 2026-12-26: its heat reaches further than the range in which it picks a target, for the base of the early and middle game. See "2026-12-26 (addendum 45) — reach of the flame turret, crops, the power card, and fuel before the dark".)*
- **Decided — range 4 tiles, and half the power of a basic turret** *[for testing]* (approved). *(Changed 2026-12-25: range 6. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)* *(Changed 2026-12-25: range 7. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)*
  - Reasons (ops): it covers the ground closer than the mortar's 3-tile minimum range, and monsters pushed back 2 tiles by the shockwave launcher are still within its reach. The generator's output is shared by every turret, so one facing away from the raid would otherwise cost too much.
- **Decided — chemfuel is spent only to build it; firing uses power alone (approved).** This keeps "turrets and guns stay without ammo". *(Changed 2026-12-25: building it costs 30 steel and no refined fuel. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)* *(Changed 2026-12-25: the flame turret costs 30 steel, 1 component and 20 refined fuel. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)* *(Changed 2026-12-26: turrets get ammunition after all; it is tried in a test file first, after the 14th file. See addendum 46.)*
- *Ops' desk check:* two flame turrets on the side the raid came from cut the time to clear 50 bare and 8 shelled monsters from about 140 s to 48 s; on the far side they changed nothing. Moving them before a raid is the point of this turret.

### 30 mm autocannon *(Changed 2026-12-26: the autocannon loses its calibre in its name and is a rotary gun with six barrels. See addendum 47.)*
- **Decided — the first turret of the middle game is a 30 mm autocannon (director).** The small-calibre rotary gun, which bounces off shells like the basic turret, comes later as raw damage to pair with heat. *(This replaces the look test's "medium-calibre rotary cannon" as the mid-game core.)* *(Changed 2026-12-26: the autocannon loses its calibre in its name and is a rotary gun with six barrels. This replaces "the small-calibre rotary gun comes later" for the look; the damage a second does not change by that. See addendum 47.)*
- **Decided — a higher turret tier must be better in damage per unit of power and in range too, not only in damage (director).** Otherwise covering the walls with basic turrets stays the best answer in the middle and late game.
- **Decided — 8 times the damage per second of a basic turret for 4 times its power (director), and a range of 15 tiles against its 10** *[range for testing]* (approved).
- **Decided — light, fast shots (director).** Ops had recommended one heavy shot a second, which wastes about half its damage on small monsters and would keep basic turrets useful for longer.
  - *[Claude, for testing]* 25 damage every 0.25 s with the basic turret's hit chance.
  - *Ops' desk check, equal power:* 62 bare monsters took 22 s, against 42 s with the heavy shot and 53 s with basic turrets alone; with 50 bare and 8 shelled monsters it was 31, 50 and 132 s.
  - *Ops' note:* basic turrets will therefore fade soon after the first autocannon. Its price and its 4 units of power are what hold it back, and raids after that point must grow to match.

### Physical damage against a shell
- **Decided — a weapon has penetration, a monster has a shell value, and a steep continuous curve compares them (director).** The old game's 100 / (100 + armour) is not used: it is so flat that softening the old heavy armour by 40% gave only about 1.2 times the damage.
  - share of damage that gets through = 0.10 + 0.90 / (1 + (shell / penetration)³) *[for testing; the outside assistant's formula, checked by ops]*
  - Penetration: basic turret and rotary gun 25, 30 mm autocannon 50, railgun 120. Shell: none 0, normal 45, thick 90 *[for testing]*. *(Changed 2026-12-26: the autocannon loses its calibre in its name and is a rotary gun with six barrels. See addendum 47.)*
  - Cold normal shell: 23 / 62 / 95%. Cold thick shell: 12 / 23 / 73%.
- **Decided — at least 10% always gets through (approved).** The colony clock stands still during a raid, so one monster that cannot be killed would lock the game. *(Note 2026-12-26: the clock no longer stands still from the 14th file on; the rule itself stands.)*
- **Decided — complicated formulas are fine as long as the director understands them and the player can feel what happens without knowing them (director).**
- Left out for now (approved): shells that wear away with every hit, which would open them without heat; penetration that falls with distance, which the player cannot see; resistance values against heat and electromagnetic damage, which come with the first monster that needs them.

### Heat
- **Decided — every monster has a temperature, and fire only raises it (director).** Heat works differently from physical damage by design. Fire has no hit damage of its own: above a certain temperature the body burns and loses health.
  - Bare small monsters heat up at once and burn to death. Shelled ones soften first.
  - A monster needs three values: health, shell, and the heat it takes to warm it (its heat capacity).
- **Decided — the hotter the shell, the softer it is, without a step (director).** This replaces the two states, cold and glowing, agreed earlier the same day.
  - It softens smoothly between 400 and 800 degrees, by up to 75% *[for testing]*. A normal shell at full heat lets 92% of the basic turret's damage through, a thick one 62%.
- **Decided — big monsters also cool more slowly (director).** Both warming and cooling are divided by the heat capacity. With cooling the same for all sizes, a steady flame that brought a small monster to 1000 degrees left one with 4 times the heat capacity at 500 and one with 12 times at 167, so elites never softened.
- **Decided — the glow is the gauge (approved).** No bar: the whole shell brightens from orange to yellow as it heats, so that it is not mistaken for the red eye points. The glow shows the real temperature.
- **Decided — late in the game only the thermobaric round heats shells; rocket artillery does physical damage (approved).** If both did, every late weapon would melt shells and the match-up would vanish. *(Changed 2026-12-26: the thermobaric gun is given up as a weapon; its blast becomes the impact of the rocket launcher, so this rule no longer stands; late heat comes from the flame turret and the thermite gun. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)*
- *[Claude]* The formulas should use only plain arithmetic (no `Math.exp` or `Math.pow`), whose results do not differ between browsers.
- Open: the temperature at which burning starts and how fast it hurts; the flame's strength; heat capacities.

### Ideas for later
- **Idea (director) — a monster that cools its surroundings,** after the MVP.
- **Leaning — electromagnetic damage slows a monster more and more as it builds up, then stops it.** It does not lower accuracy, since our monsters only strike at close range *[ops' point]*. Details are set when it is added.

- Next: the director's feedback on the second pass of the first playable, then the small open questions.

## 2026-12-22 (after the second playtest) — turret power by switching on and off; brown waste, smoke stops at the base; look-dev round 7 result

### Second pass of the first playable: feedback
- The director won both recorded games and found the second pass clearly tenser and more fun. It took 13 min 48 s, inside the 10 to 15 minutes aimed for; the last raid wrecked 6 walls and 2 turrets and downed no otter.

### Turret power
- **Decided — every turret always draws 10% of its power as standby, and the other 90% only while it has a target (director).** A wrecked turret draws nothing. Until now every turret drew its full power whether or not it had a target. *(Changed 2026-12-26: from the 14th file turrets draw nothing on standby. See addendum 46.)*
  - Reasons (director): with raids coming from one side, turrets facing away should not take firepower from the others; but with no standby at all, covering every wall with turrets would pay.
  - Ops' test in the game's own engine (generator output 5 basic turrets, one raid of 40, 24 to 40 games each, when overloaded turrets still slowed down): with no standby, 8 / 16 / 32 turrets took 37 / 29 / 26 s to clear the raid after contact, better without end. With 10%, 8 / 12 / 16 took 38 / 35 / 36 s and 32 won only 8 games of 24. With 15%, 16 turrets already did worse than 8. At output 13, 32 turrets still paid with 10%.
  - Rejected: slowing by the square of the ratio, with which one more firing turret weakens the whole defense; a minimum distance between turrets, and a cap per module or in total, which add rules to learn.
- **Decided — when the turrets with a target need more power than is left, some switch off and the rest fire at full speed (director).** This replaces "every turret fires more slowly by the same ratio". It is for turrets only; home devices and the drill still slow down together. *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Reasons (director): a whole base firing slowly looks wrong, and some turrets would lose little by firing slowly.
  - Ops' test, 40 games each with 5 to 32 turrets: both ways are about equally strong (8 turrets: 32 s slowed, 33 s switched; 12: 28 s both).
- **Decided — which turrets stay on (approved):** first those whose target is closest to an outer wall. A turret that is switched on stays on for at least 1.5 s *[for testing]* while it has a target. When the next turret in line does not fit into the power left, a later one that fits is switched on. *(Changed 2026-12-25: a mortar is measured by the monster its shell would hit; on a tie the most damage for its power goes first. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)*
  - This answers the 2026-12-20 objection to switching off, bare walls: the wall under attack keeps its turrets.
  - Left out for now: letting the player mark turrets to be supplied first.
- **Decided — a turret aims for its full reload time before its first shot (approved).** Until now every turret fired the moment a target came into range, however little power it had, so many underpowered turrets could shoot at once.
- **Decided — what the screen shows (approved):** how many turrets are on out of those with a target, and the standby draw, in place of "power %"; a red light on a turret that is switched off; the standby draw before and after when placing a turret. *(Changed 2026-12-23. See "2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text".)* *(Changed 2026-12-26: turrets draw nothing on standby. See addendum 46.)*

### Look: ground and smoke
- **Decided — the ground of the start terrain keeps its cracked relief and turns brown (director),** so that the grey monsters stand out from it. The relief's joints as small as a monster are thinned out, and the brown is a little lighter than the first try (approved after a comparison of four pictures).
  - This replaces "no network of dark cracks" in `docs/ART_DIRECTION.md`.
- **Decided — smoke and dust from outside stop at the base (director).** The base counts as a wall of any height: smoke and dust hit the outer walls and spread along them or fade, and never drift over the rooms, though the real walls are low. The late shock's dust flows around the base too.
  - *Claude's handling:* light, shaking and bending air still reach the inside.

### Look-dev round 7
- Branch `claude/lookdev-r7`, 6d0f3c2. Independent review: the baked fire and smoke are a clear step up; changes requested. Besides the ground and the smoke above: the fire swells twice, which a strict count reads as up to 4 large flashes in a second at the closest zoom, over the limit of 3; smoke at 3–4 s looks like a black cut-out; the late dust looks like standing streaks; the fireball at 1.7 s looks like petals.
- *Ops' choice:* flashes are counted the strict way, since this is a safety limit.
- Speed on the director's laptop, on its integrated graphics and in a 1707 × 769 window: 60 pictures a second on average with everything on, 59 in the slowest hundredth. This laptop is the reference from now on, not the old office-class PC measured earlier.
- *Ops' note:* the baked dust fits only this place, this base and this camera. Before it can go into the game it must work for any base shape.

- Next: the third pass of the first playable, the fixes to round 7, then the small open questions.

## 2026-12-22 (last) — generator tiers cap the modules, fuel by module count, second module, racks, crop names, sight, battery use

Numbers marked *[for testing]* are starting values to tune by play. "Approved" means ops' or the outside assistant's proposal that the director accepted.

### Modules and the heart generator
- **Decided — the heart generator's tier caps how many modules the machine can have (director).**
  - 2 modules at tier 1, 4 at tier 2, 6 at tier 3 *[for testing]* (outside assistant's example, approved). *(Confirmed 2026-12-24 for the start with two modules. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)*
  - At the cap the player cannot attach another deck, and the screen says that the generator must be upgraded. This way nobody builds a machine that cannot move when the dark era comes (outside assistant, approved).
- **Decided — every module costs the same (director).** The deck costs 60 steel *[for testing]*, whichever module it is; it was 100. *(Changed 2026-12-23, as a trial: the second module comes with its outer walls, for 60 steel and 250 stone. See "2026-12-23 (addendum 14) — build 2 played, stone from the drill, first answers on objects".)* *(Changed 2026-12-23: the module bought in play is now the third. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
  - Rejected: prices that climb with each module (the outside assistant's table). The higher materials go into the generator's upgrades instead: components for tier 2, polymer for tier 3 (approved).
- **Decided — the second module becomes affordable around day 4–5 (director),** well before the first dark era, so that the refinery can still help to prepare for it. *(Changed 2026-12-23: the second module is there from the start; the day for a bought one is open. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*

### Fuel while running
- **Decided — fuel use follows the number of modules: the first module counts as heavy, because it carries the generator, and every further module adds half as much (director).** This replaces ops' proposal of 15% more per module. *(Changed 2026-12-23: the half counts from the third module on. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)* *(Changed 2026-12-26: from the 14th file the generator always runs at full output and burns a fixed amount of fuel by its tier. See addendum 46.)*
  - With today's test value for one module that is 10 shale per game hour for the first and 5 for each further one *[for testing]*. A dark era of two days then takes 480 shale with one module, 720 with two, 960 with three, 1200 with four and 1680 with six. *(Changed 2026-12-23: two modules burn 10; the 5 are added from the third on. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)* *(Changed 2026-12-26: from the 14th file the generator always runs at full output and burns a fixed amount of fuel by its tier. See addendum 46.)*
  - *Ops' count:* burned as chemfuel, those become 320, 480, 640, 800 and 1120 shale mined. A machine with two modules that refines everything needs as much shale as one with a single module that burns it raw. *(Changed 2026-12-23: two modules burn 10 and the 5 are added from the third on, so the counts for two modules and more are lower. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
  - Building material still has no effect on weight. The engine's power draw does not grow with the modules (approved).

### Battery (after the MVP)
- **Decided — the battery stays where it was planned, after the MVP and together with spells (director).** For now it is the only auxiliary power device.
- **Decided — turrets run on live power. Spells, and a few top-tier turrets that plainly need enormous power, also spend stored energy; such a turret uses live power plus a share of the battery with every shot (director).** *(Changed 2026-12-26: the big spell guns use power chips made from left-over power, carried and loaded like ammunition; a fixed capacitor is dropped. See addendum 46.)*
  - *Ops' note:* ordinary turrets never draw on the battery, so more batteries do not make them stronger.

### Racks
- **Decided (ops' proposals, director):** otters carry materials from racks for building, crafting, cooking and fixing wrecks; a freezer rack stays cold for 5 game hours without power; a rack never breaks a room bonus.

### Crops and names
- **Decided — the names are mushroom (버섯), potato (감자) and fiberwood (섬유목) (director).** Fiberwood is what earlier entries call wood fibre. *Claude's choice:* the English word "fiberwood".
- **Decided — the mushroom is the basic crop, which needs no power, and the potato the better crop, which needs power for its grow lights (outside assistant, approved).** Ops had them the wrong way round. Yields stay as they were: 6 in 3 days for the basic crop, 5 in 4 days for the better one.

### Otters
- **Decided — an otter woken by the alarm gets no separate penalty (ops' proposal, approved).** It already loses rest and the mood gain of a good sleep. The alarm wakes everyone.

### Sight and rocks
- **Decided — no tall rock stands within 3 tiles of the anchored machine** *[for testing]* (ops' proposal, approved), so that monsters are always seen before they reach a wall.
- **Decided — what is taken from the v2.0 sight rules (ops' proposal, approved):** walls block sight completely, no peeking around a wall from beside it, and no fog of war. Left out of the MVP: cover chance, hiding on top of walls, corner aiming and the advance after 6 s, smoke, radar, and allies blocking the line of fire.

- Next: how many drills, then the monster that answers electromagnetic weapons *[ops' proposed order]*.

## 2026-12-22 (final entry) — drills and skills, power numbers in hundreds, the signal monster

Numbers marked *[for testing]* are starting values to tune by play. "Approved" means ops' or the outside assistant's proposal that the director accepted.

### Drills and work skills
- **Decided — the player can build several drills, and drills have no upgrades (director).** Each drill in use takes one otter and its own power, which limits their number; there is no cap per module (approved). *(Changed 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(2026-12-24: the same now holds for the rig, one for each module. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)*
  - Growing demand is met by better miners and more otters (director). Drill research and similar devices are not needed now; a few may be taken up later for balance. *(Changed 2026-12-23, the part about meeting demand for shale with miners and drills: a rig pumps shale. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - *Ops' count, with the old game's skill speeds:* the refined fuel for one dark era with six modules is 1120 shale. In 8 light days of 12 working hours, one level 9 and one level 5 miner bring in about 2500. Raids and running in the light era are not counted. *(Changed 2026-12-23, the part about miners bringing in shale: a rig pumps shale. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-23: two modules burn 10 and the 5 are added from the third on, so six modules need less. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
- **Decided — mining is a skill of its own (director).** In the old game it was part of construction. *(2026-12-22: the miner is a job too. See "2026-12-22 (addendum 4) — choosing the first three otters, nine jobs, what the skills do".)*
- **Decided — work speed by skill keeps the old game's table, with a higher floor (approved):** 0.5 at level 0 instead of 0.2, 1.0 at level 5, 1.64 at level 9, 2.12 at level 12 *[for testing]*. This holds for all work.
  - *Claude's reading:* a straight line from 0.5 to 1.0 between levels 0 and 5.
  - Reason: anyone can stand in for a hurt miner.
- **Decided — skill makes refining faster but never changes how much comes out (director).**

### Power numbers
- **Decided — power is counted in large whole numbers (director): a basic turret draws 100.** The old game had to multiply all its power numbers by 10 midway. Earlier entries that count in basic turrets are multiplied by 100.
- All *[for testing]* (approved):
  - Generator output: 500 at tier 1, 900 at tier 2, 1300 at tier 3. If 1300 proves too little in play, it is raised.
  - Engine 300 while running, whatever the number of modules. Drill 150. *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone; the rig that pumps shale keeps the 150 power [for testing] but needs no otter. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-26: from the 14th file the engine burns fuel directly and takes no power. See addendum 46.)*
  - Smelter and refinery 100 each; stove, workbench and research bench 50 each. These five draw only while they work.
  - Freezer rack 10; one tile of potato 10; both all the time.
  - Turrets: flame 50, basic 100, mortar 200, 30 mm 400, of which 10% is standby. *(Changed 2026-12-26: from the 14th file turrets draw nothing on standby. See addendum 46.)*
- **Decided — when home needs more than there is, freezer racks and potatoes get their power first, and only the drills and the working devices slow down (outside assistant, approved).** This changes "all of them slow by the same ratio". *(Changed 2026-12-23, the part about the drills: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

### The signal monster (after the MVP)
- **Decided — electromagnetic weapons get their pair: a signal monster (Claude's idea, approved).** It follows behind the swarm and makes the monsters within 6 tiles run 1.3 times as fast and strike walls 1.5 times as fast. Stopping or killing it ends that at once. About one in 15 monsters *[for testing]*.
- **Decided — it shows without drawn lines (director; staging by the outside assistant and Claude, approved):**
  - The plates on its back open and it gives a low roar. At the first roar the swarm turns its heads toward the base together, once.
  - Every 2 s a ripple of bending air runs out to 6 tiles, and gravel jumps where it passes.
  - The eyes of the monsters it strengthens light up in the same beat, and they run low. The eyes carry the effect at night, since dust and air show only in light.
  - When it is stopped, the ripple collapses inward, the eyes fall out of step and the monsters stumble once. No static noise.
  - Rejected: faint lines between the monsters.

- Next: what the upgrade to generator tier 2 costs and when it comes, then how the crew grows *[ops' proposed order]*.

## 2026-12-22 (addendum) — generator tier 2, how the crew grows, the shape of the world after the MVP

Numbers marked *[for testing]* are starting values to tune by play. The director asked to keep the rules for regions and rescues open for now, so only what is marked "Decided" is settled.

### Generator tier 2
- **Decided — the upgrade to tier 2 comes right after the first dark era, around days 11–13 (director).** It costs 12 components, 60 steel and 48 hours of research *[for testing]*. No date blocks it: a player who puts everything into research can have it earlier. *(Open again 2026-12-24. See "2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook".)* *(See also "2026-12-24 (addendum 32) — first numbers for the new rhythm: a raid every four days, the first dark era around day 25 for four days".)*
- **Proposed (ops, not answered one by one):**
  - One otter works on the generator for about 6 hours, and power keeps flowing meanwhile. A raid only pauses the work, as it pauses all domestic work.
  - While running, power goes to the engine first, then to freezer racks and potatoes, then to everything else. *(Changed 2026-12-26: from the 14th file the engine burns fuel directly and takes no power. See addendum 46.)*

### How the crew grows
- **Decided — new otters are found through distress signals, and a battle must be won to bring them in (director),** in the manner of some quests in RimWorld.
- **Decided — for now that battle is fought from the base, after the otter has been picked up (director).** More ways to join are to be looked for later.
- **Leaning (director) — the pace up to six otters stays as it is:** the old game's intervals, with the fourth otter on day 3 and the sixth around day 15 on average, about three hours at normal speed without the raids. *(Changed 2026-12-25: the fourth otter joins around days 11 to 13. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- **Open — everything else about rescues.** Ideas so far (ops, outside assistant):
  - The signal shows who it is, the distance, the monsters waiting and the time left.
  - The first signal is near and small. No ordinary raid falls on the same day. No signals come in the dark era or on the day before it.
  - A missed signal brings the next one sooner. Signals come again when the crew falls below eight.
  - The rescued otter hides inside during the battle.
  - The seventh otter comes around days 28–30 and the eighth around days 42–45.
  - A wreck outside the base that must be held until the battle is won.

### The world after the MVP
None of this touches the MVP, which stays one region with a run in one direction. The director called the points below a feeling and an outline, not rules.
- **Leaning (director) — a fairly long game.** Four regions of about 20 days each, 16 hours at normal speed, is a fair rough guess, but only a step on the way.
- **Leaning (director) — in the end the world should feel like an open world made of zones of rising danger.** The base moves by a map and can come back to earlier zones.
- **Leaning (director) — each region is recognised at a glance:** by its colours, the shape of its land, its mood and what the land does to play.
- **Leaning (director) — difficulty has several sources.** Regions differ by their own traits and by which monsters appear. The size of raids is also affected by the base. *(Decided for ordinary raids 2026-12-22. See "2026-12-22 (addendum 2) — ordinary raids: how often, how large, the base signal, hidden difficulty".)*
- **Later (director's ideas):** boss fights and quests, human-like enemies, getting off the machine to gather, and a living world, where what was built in a place is still there on coming back.
  - *Ops' note:* the terrain already comes from a seed with only changed tiles saved, which suits this. Building on the ground outside, and otters working and fighting outside, need rules of their own.
- *Ops' notes for later:* the ground of every region must keep the monsters easy to see; passages must be wide enough for the largest base.
- The outside assistant's detailed drafts of four regions, gates and endings are not recorded as decisions. The ending stays parked.

- Next: how often ordinary raids come and how large they are *[ops' proposed order]*.

## 2026-12-22 (addendum 2) — ordinary raids: how often, how large, the base signal, hidden difficulty

Values for the MVP; numbers marked *[for testing]* are starting values to tune by play. "Approved" means ops' or the outside assistant's proposal that the director accepted.

### How often
- **Decided — an ordinary raid comes every two days on average (director),** 1 to 3 days apart *[for testing]*, the first on day 2. None starts in the dark era or during its warning. *(Refined 2026-12-22: nor in the first 12 game hours after the dark era. See "2026-12-22 (addendum 6) — what happens during the dark era".)* *(Changed 2026-12-24: farther apart, number open. See "2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook".)*

### The base signal
- **Decided — raids follow a base signal made of three things: the generator's output, the number of modules and the number of active otters (director).**
  - Stored goods never count. Turrets do not count either (director): the output already limits how many can fire, and counting mounted turrets would charge for those that stay idle and would keep both sides equally strong for ever.
- **Decided — the signal builds up day by day, like pollution in Factorio, instead of being read straight from the generator (director).** This also puts some pressure on the player to grow.
  - Each day adds output ÷ 25 + 3 per module + 2 per active otter, and 10% of what has built up fades. It starts at 30 and moves smoothly, not in one step a day *[for testing]* (approved).
  - It counts the generator's full output, not the power in use, so nobody switches lights off to be left alone.
  - Running or standing still makes no difference (director).
  - A raid has signal ÷ 8 monsters *[for testing]*, before chance and the hidden adjustment. *Ops' count:* about 10 on day 2, 24 on day 8, 31 on day 12, 40 on day 15 and 52 on day 20 with normal growth. A base that stops growing at tier 1 with two modules and five otters levels off at 45. *(Changed 2026-12-22: a raid now has signal ÷ 5 monsters, for testing. See "2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead".)*
- **Decided — the player sees the signal as a measure of how far the base has grown, like colony wealth in RimWorld (director).** It makes raids roughly predictable, but it is not a display of raid strength.
  - One number, with no daily gain or loss shown and no number of monsters beside it. *Claude's handling:* hovering names the three things it is made of and shows its course so far.

### Hidden difficulty
- **Decided — the game quietly adjusts ordinary raids to how the last ones went; it gets harder when the player holds well (director).** The screen never shows it.
  - Values *[for testing]* (approved): 8% stronger after a raid with no wrecked wall, no wrecked turret and no otter down; 15% weaker after one in which an otter went down or a turret was wrecked; unchanged if only walls were wrecked. It stays between 0.8 and 1.3. Chance adds up to 15% either way.
  - The upper limit keeps "daily raids turn into a satisfying sweep" true.
- **Decided — rescue battles, bosses and gates neither use this formula nor change the hidden adjustment (director).** They are likely to get a formula of their own.

### Notes for later
- Balance: whether the hidden adjustment should ease when the base enters a new, harder zone.
- If auxiliary power is ever added: whether it counts toward the signal.
- Ideas (Claude, outside assistant): the signal gathers in the ground where the base stands, so that moving on leaves it behind; once there are several kinds of monsters, a raid's strength is a budget that buys them, and large raids come in waves.

- Next: generator tier 3, then the research list, then how the first three otters are chosen *[ops' proposed order]*.

## 2026-12-22 (addendum 3) — research in the MVP; first draft of generator tier 3

Numbers marked *[for testing]* are starting values to tune by play.

### Research in the MVP
- **Decided — the MVP starts with six research projects (ops' proposal, approved by the director).** Hours are for one otter at level 5 *[for testing]*. *(2026-12-24: reinforced concrete is a seventh. See "2026-12-24 (addendum 24) — the wall track: seven steps of wall, each opened by a material and research".)*
  - Refinery, 16 hours: opens chemfuel and polymer. It pairs with the second module. *(Changed 2026-12-24: the refinery needs its research only. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)*
  - Mortar, 16 hours: the first answer to large crowds.
  - Grow lights, 16 hours: potatoes, and with them luxury meals.
  - Medical bed, 12 hours: hurt otters heal faster, and the sick room bonus becomes possible.
  - Shockwave launcher, 24 hours: pushes a crowd off the wall. It comes after the refinery, because it uses chemfuel. *(Changed 2026-12-26: the launcher goes, for now. See addendum 48.)*
  - Generator tier 2, 48 hours: output 900 and up to four modules.
- **Decided — no other order is imposed (approved).** All six take 132 hours, about 11 days of work for one otter, so not everything fits before the first dark era. What to research first is meant to be the choice of each game.
- **Decided — these can be built from the start (approved):** collector, drill, smelter, workbench, stove, research bench, basic turret, firing step and racks. *(Changed 2026-12-23: no drill to build. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-24: the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
  - *Claude's reading:* so can what needs no technology, such as walls, doors, beds and mushrooms.

### Generator tier 3 (after the MVP)
- **Proposed (ops, not answered yet) — right after the third dark era, around days 31–33:** 150 steel, 30 components, 30 polymer and 120 hours of research *[for testing]*.

- Next: how the first three otters are chosen, then the dark-era warning and preparation screen, then the order in which the whole MVP is built *[ops' proposed order]*.

## 2026-12-22 (addendum 4) — choosing the first three otters, nine jobs, what the skills do

The director asked for the old game's way of starting, which ops had first described wrongly. "Approved" means ops' or the outside assistant's proposal that the director accepted. Numbers marked *[for testing]* are starting values to tune by play.

### The start screen
- **Decided — the start screen works as in the old game (director).** Three otters are shown at once. The player may lock one of them and redraw the others as often as wished.
  - Everything an otter has is shown: job, age, skills and talents. No talent is hidden for later.
  - Rejected: ops' "pick three out of six".
- **Decided — talents keep the old game's balance (approved)** *[for testing]*:
  - None: learns at normal speed, up to level 6. Passion: twice as fast, up to level 9. Genius: four times as fast, up to level 12.
  - In an ordinary job one talent is certain, and a genius comes 8% of the time. Further passions are possible in skills of level 2 and up.
  - A raw talent always has two talents. One of them is a genius 30% of the time and both are 6% of the time.
  - Experience per level follows the old game's last version, with no loss of unused skills.
- **Decided — the drawback of a genius stays off the screen until it has an effect (outside assistant, approved).** The old game only reserved a place for it. It is to be designed together with personalities.

### Nine jobs
- **Decided — eight jobs and the raw talent, all equally likely (approved).** A job has a main skill at 4–6, a second skill at 2–4 and the others at 0–3 *[for testing]*.
  - Builder: construction, then crafting.
  - Technician: crafting, then research.
  - Researcher: research, then medicine.
  - Doctor: medicine, then shooting.
  - Guard: shooting, then cooking.
  - Cook: cooking, then farming.
  - Farmer: farming, then mining (construction in the old game).
  - Miner, new: mining, then construction.
  - Raw talent: one skill at 1–2 and the others at 0–2, but with two talents.
  - Reason: each of the eight skills is a main skill once and a second skill once.
- **Open — the job titles on the cards.** If titles that do not fit this world are replaced, all of them are replaced together, not half (outside assistant). They are text only and can wait for the story.
  - Proposed (ops, outside assistant): hunter → outer scout, forest ranger → border guard, poaching warden → convoy guard, camp keeper → outpost watchman, lumberjack → mushroom grower, orchard keeper → hydroponic grower, lodge keeper → supply cook. Miner titles: miner, excavator operator, blasting technician, quarry worker.

### What the skills do
- **Decided — (approved):**
  - Crafting: workbench, smelter and refinery.
  - Construction: building, repair and the generator's upgrades.
  - Shooting: personal guns.
  - Medicine: how fast an otter heals in a medical bed, and how fast bleeding is stopped.
  - Mining, farming, cooking and research: what their names say. The collector needs no skill. *(Changed 2026-12-24: the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Decided — the shockwave launcher always fires exactly where the player aims (outside assistant, approved).** The shooting skill may change only how strongly it pushes, never where the shot goes; by how much is open. *(Changed 2026-12-26: the launcher goes, for now. See addendum 48.)*
  - *Ops' note:* the outside assistant also named a shorter cooldown, but the launcher has none. It is limited by its charges.
- Note for later (outside assistant): crafting and mining carry much of the early game; see whether the first distress signals should favour those skills.

- Next: the dark-era warning and preparation screen, then the order in which the whole MVP is built *[ops' proposed order]*.

## 2026-12-22 (addendum 5) — preparing for the dark era, warnings, departure

"Approved" means ops' proposal that the director accepted. How the screen looks is settled when the UI is designed; this entry says what it tells the player.

### One line that is always there
- **Decided — one line always shows the time left until the dark era and how many hours the machine can run on its fuel (approved),** for example "Dark era in 3 days · fuel 31 / 48 hours". *(Refined 2026-12-22: the fuel in the generator and in the racks is shown apart. See "2026-12-22 (addendum 7) — the order in which the MVP is built, what goes into build 1, the generator's fuel store".)* *(Open again 2026-12-24, because the dark era is a far goal. See "2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook".)*
  - Hours, not pieces of shale: shale and chemfuel count together, and the hours drop at once when a module is added, so the player sees that the machine got heavier.
- **Decided — opening it shows what is missing (approved):** the fuel still needed and when it will be full at the present rate, how many days the food lasts, and how many wall tiles are broken.

### Warnings
- **Decided — three steps (approved):**
  1. One day before: a quiet notice, only if fuel or food falls short.
  2. Two game hours before, the length already decided: the alarm sounds, a faster game speed drops to 1×, and a large "depart" button appears.
  3. If the machine still stands when the dark era begins, the game pauses itself once and says that it must leave within 15 s. The grace runs when the player ends the pause. *(Changed 2026-12-22: one dark era now has 30 s of standing in all, at most 15 s at a stretch. See "2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead".)*
  - Reason: a moment of looking away must not end the game.

### Departure
- **Decided — the player departs by hand (ops' option (a), director).** Rejected: departing by itself.
  - Reason: "dig a little longer or leave now" in the last minute is meant to be one of the tensest moments of the game.

### Smaller points
- *Claude's reading (shown to the director, no objection):* "the generator is upgraded by research and crafting" means that its components are crafted at the workbench; fitting them is construction work.

- Next: what the otters and the player do during the two days of the dark era (24 minutes at 1×), then the order in which the whole MVP is built *[ops' proposed order]*.

## 2026-12-22 (addendum 6) — what happens during the dark era

Numbers marked *[for testing]* are starting values to tune by play.

### A time for housework
- **Decided — in the MVP the dark era brings no new events; it is the time for housework (ops' option (a), director).** Outside, the crew piles up ore and food; in the dark it turns them into research, smelted goods, crafted goods, buildings and healed otters. *(Changed 2026-12-26: the great battles of the demo happen inside the first dark era. See addendum 55.)*
  - Put off: breakdowns or choices that come up during the run (option (b)). They are added only if play shows that the two days are dull.
- *Ops' count — what today's rules already do in those two days:*
  - The drill stands still and no raid comes, so the otters' hands are free. The collector brings in 480 stone. *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-24: the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)* *(Changed 2026-12-26: the great battles of the demo happen inside the first dark era. See addendum 55.)*
  - At generator tier 1 the engine takes 300 of 500. With five freezer racks and six tiles of potato, 90 are left, less than a research bench and a smelter need together. What to run becomes the choice. *(Changed 2026-12-26: from the 14th file the engine burns fuel directly and takes no power. See addendum 46.)*
  - Generator tier 2, 48 hours of research, takes two level 5 otters at two benches exactly two days of 12 working hours.

### Speed, and how it ends
*Claude's reading: the director's short answer accepts the proposals below, which were part of the same question; the director was told so.*
- **Approved — fast forward works in the dark era.** The old game's speeds were 1, 3, 6 and 12 times; at 3× the 24 minutes take 8, at 6× they take 4 *[for testing]*.
- **Approved — if fuel or food will not last to the end, the speed drops to 1× and the game says so,** whenever that becomes true.
- **Approved — two game hours before the end the game announces the light,** and the speed drops to 1× when it comes. The player chooses where to anchor.
- **Approved — no raid starts in the first 12 game hours of the light** *[for testing]*, so that the crew can dig shale again. *(Changed 2026-12-23, the part about digging shale: a rig pumps shale. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

- Next: the order in which the whole MVP is built *[ops' proposed order]*.

## 2026-12-22 (addendum 7) — the order in which the MVP is built, what goes into build 1, the generator's fuel store

"Approved" means ops' proposal that the director accepted. Numbers marked *[for testing]* are starting values to tune by play.

### The order
- **Decided — the MVP is built in five playable builds, the big loop first (ops' option (a), director).** Each build is a game file the director plays on the PC, and the feedback shapes the next one.
  1. Dig, hold out, run: the drill, storage, raids, the dark era. *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  2. The otters' day: hunger, sleep, mood, food, room bonuses.
  3. Growth: refinery, workbench, research, second module, generator tier 2, skills. *(Changed later the same day: the second module moves to build 2. See "2026-12-22 (addendum 8) — what goes into build 2, starving as in the old game, look-dev round 7 closes".)*
  4. People: the start screen, talents, wounds and care, distress signals.
  5. Polish: saves, guidance, sound, difficulty, 30-day runs.
  - Reason: digging, holding out and running from the dark is the frame of the game. If that is not fun, the rest cannot save it.
  - Rejected: the otters' day first (option (b)).
- **Proposed (ops, not answered yet) — the look-dev work enters the game after build 2,** when most of the furniture and devices on screen are settled. *(Changed 2026-12-22: ops' proposal is replaced; graphics work is speeded up now, on branches of its own, and none reaches main before the director has seen it. See "2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead".)*

### Build 1
- **Decided — what goes in (director):**
  - The drill digs shale or ore, and otters carry it to racks. The smelter makes steel, which pays for turrets, racks and drills. *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  - Ordinary raids by the rules of addendum 2, also while the machine runs.
  - Folding the anchor and running, stone from the collector, and the whole dark era with its line, warnings and departure. *(Changed 2026-12-24: the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
  - Otters work by day and sleep by night, without gauges for hunger or rest. Without sleep they would dig around the clock and fuel would be too easy. *(Changed 2026-12-23, the part about digging for fuel: a rig pumps shale. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- *Claude's reading (shown to the director, who then approved going on):* the answer "let's go with it" covers the rest of the same proposal, all *[for testing]*:
  - Left out: food, mood, research, components, the second module, skills and choosing the otters. The three otters work at the same speed.
  - The mortar stays, for 58 steel in this build only, because saving up for it was fun. That is its price with the components counted as steel. *(Changed 2026-12-24: 98 steel. See "2026-12-24 (addendum 22) — precious defences: dearer walls and turrets, reinforced concrete".)*
  - It starts with a base that is not finished: outer walls, generator, beds, combat rack, one drill, the collector, three material racks and two turrets. *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-23: two modules with almost nothing built. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
  - A result screen comes after the first dark era, and play may go on. A second way to start is one day before the dark era.

### The generator's fuel store
- **Decided — the generator has a fuel store of its own that can be filled in advance, and otters carry the fuel to it (director).** Rejected: ops' proposal that the generator takes fuel straight from the racks.
- **Decided — its numbers follow the old game's generator (approved)** *[for testing]*:
  - It holds 300 shale: 30 hours of running with one module, 20 with two. The old store held 30 hours too. *(Changed 2026-12-23: two modules burn what one burnt, so 30 hours with two. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
  - Otters refill it when it falls below half, and carry 75 at a time.
  - Below 5 hours, refuelling goes before all other work, and one sleeping otter is woken for it.
  - The line about the dark era shows the two apart, for example "generator 30 h + racks 10 h / 48 h". *(Changed 2026-12-24: shale is kept in fuel tanks, not racks. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- *Ops' count:* a full store leaves 180 shale to carry during the first dark era, about three trips. The shale in racks then fills about two tiles instead of five; the 480 to dig stay the same. The director was told so and went on. *(Changed 2026-12-23, the part about digging shale: a rig pumps shale. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-24: shale is kept in fuel tanks, not racks. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*

- Next: build 1 is made; meanwhile, what goes into build 2, the otters' day *[ops' proposed order]*.

## 2026-12-22 (addendum 8) — what goes into build 2, starving as in the old game, look-dev round 7 closes

"Approved" means ops' proposal that the director accepted. Numbers marked *[for testing]* are starting values to tune by play.

### Build 2: the otters' day
- **Decided — what goes in (approved):** hunger, tiredness, mood, the night shift, mushrooms, a stove with simple and fine meals, freezer racks, and the bonuses for a bedroom of one's own and for a kitchen. *(Refined 2026-12-22: start food, sleep, otters that are down, combat gear and the work table. See "2026-12-22 (addendum 9) — two switches per otter, five holes in build 2, how old rules are carried over".)*
  - Put off: potatoes and luxury meals to build 3, with research; fiberwood to build 4, when new otters need beds.
  - There are no components yet, so a freezer rack costs 13 steel in this build only: 10 steel and one component counted as steel *[for testing]*.
  - *Ops' count:* an otter on heavy work eats about 1.8 meals a day, so three need 5 to 6. That is about three tiles of mushrooms for simple meals and six for fine ones.
- **Decided — the second module moves from build 3 to build 2 (director).** One module has no room for a bedroom and a kitchen of their own, so the bonuses could hardly be tried without it. The deck costs 60 steel, as decided. *(Changed 2026-12-23, as a trial: the second module comes with its outer walls, for 60 steel and 250 stone. See "2026-12-23 (addendum 14) — build 2 played, stone from the drill, first answers on objects".)* *(Changed 2026-12-23: the second module is there from the start; the module bought in play is now the third. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*

### Starving
- **Decided — starving works as in the old game; its rules and values were thought through with great care and are taken over almost as they are (director).** What follows is the old game's last version, read again from its specification and settings:
  - Hunger alone does no harm. Below 15 an otter is hungry (mood −4); at 0 it starves (mood −10) and malnutrition starts to build up.
  - Malnutrition fills in 72 hours at hunger 0. It fades over 120 hours once the otter eats, and the otter then burns food 1.25 times as fast. One meal does not wipe it out.
  - From 15% (about 11 hours at hunger 0) work and walking are 10% slower; from 40% (about 29 hours) 25% slower and mood −8; from 70% (about 50 hours) 50% slower and mood −14.
  - At 100% the otter goes down. It does not die. Another otter feeds it in bed whenever its hunger is below 50, and it gets up when malnutrition is below 70%, about a day and a half later.
  - A sleeping otter wakes to eat only when its hunger is at 0, or below 15 with malnutrition at 40% or more, and only if there is food. Then it goes back to bed.
  - What it eats: a fine meal, then a simple meal, then raw mushrooms (30 instead of 80, and mood −4 for a day). While somebody is cooking, nobody falls back on raw food. With no food at all it goes on working.
- **Decided — very low mood slows an otter down and does nothing worse (approved),** as in the old game's last version, which had dropped mental breaks.
- *Ops' note:* all of this runs on the colony clock, so nobody starves during a raid. When every otter is down the game is lost, whatever the cause.
- **Proposed (ops, not answered yet) — the old game's two switches per otter.** Food: normal or sparing (one meal in 23 hours), with luxury added in build 3. Activity: normal, overwork (4 hours of sleep, 20 of work, until exhaustion reaches 85%) or rest cure (stays in bed and returns to normal by itself). *(Decided 2026-12-22: both come in build 2. See "2026-12-22 (addendum 9) — two switches per otter, five holes in build 2, how old rules are carried over".)*

### Look-dev round 7
- **Decided — the late smoke of the big blast goes back to being heavy and black (director).** It still keeps clear of the base. An independent review passed the rest of the round.
- Measured on the director's notebook, on its integrated graphics at 1707 × 769: 60 frames on average and 59 in the slowest 1% with everything on, 11.8 ms on the graphics chip. The director sees no worry about speed for now.

- Next: the two switches, then what the player sees of an otter's day, then build 3 *[ops' proposed order]*.

## 2026-12-22 (addendum 9) — two switches per otter, five holes in build 2, how old rules are carried over

"Approved" means ops' proposal that the director accepted. Numbers marked *[for testing]* are starting values to tune by play.

### Two switches per otter
- **Decided — both old switches come in build 2 (director).** Food: normal or sparing; luxury joins in build 3. Activity: normal, overwork or rest cure. The night shift stays a setting of its own.

### Five holes in build 2
- **Decided — for the five points below the old game's system is used as it is unless it has a big flaw in the present game; what the old game does not answer goes by ops' recommendation (director).** Read again from the old game by ops:
  1. Start food: 15 preserved meals, 80 each. They never spoil and are eaten after simple meals and before raw food. *Ops' count:* with the otters' own hunger that lasts about 3.5 days for three on heavy work; the first mushrooms come after 3. *(Changed 2026-12-23: 29 preserved meals. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)*
  2. Sleep: an otter lies down at rest 25 or below in free time and below 75 at bedtime, rest 0 forces sleep, it sleeps to 100, and of its own needs only a critical meal wakes it. Added: a sleeper whose bedtime is not over stays in bed until 6, because by the old rules alone otters drift to sleeping from 19 to 2. The night shift is the same, moved by 12 hours.
  3. An otter that is down: urgent bleeding, carrying to a bed, feeding below 50, treatment, in this order, with the old choice of helper. Carrying and feeding come in build 2, bleeding and treatment in build 4. Added: with no free bed it is fed where it lies.
  4. Combat gear and hunger: an otter called to fight does not eat or sleep by itself. When it is released, a meal, sleep, care or move order under way is finished before the gear goes back. Added: when a raid is over and the lever is still down, the screen says so and offers to raise it.
  5. Work table: the old one, with ★ ○ ▽ ✕; mark, then column, then distance. It comes in build 2; build 1 keeps a fixed order. *(Shown as 1, 2, 3 and empty since 2026-12-25, addendum 35.)*
- **Decided — mining stands in the table where RimWorld has it, right after growing (director).** The columns: care, cooking, construction, growing, mining, crafting, hauling, research. *Claude's reading:* the drill is mining; smelter, refinery and workbench are crafting; fuel is hauling, but urgent fuel stands above the table. *(Changed 2026-12-23, the part about the drill: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

### How old rules are carried over
- **Decided — an independent check first looks for the trouble each old rule would cause in the present game and grades it fatal, medium or weak. Medium and weak trouble is tuned without asking and the rule is carried over; only fatal trouble goes to the director, who tunes it (director).**
- **The first round of that is done.** It found no fatal trouble. About 395 rules stand as they were; 90 were tuned, 68 of them medium and 22 weak. They are in `docs/design/`, one document per field, and every tuned rule says there what changed and why.
  - All numbers in them are *[for testing]* unless this log fixes them. Where they and this log disagree, this log stands.
  - Two parts are drafts only and wait for the rules of rescues: new otters (section 13 of `power-research-craft-skills.md`) and rescue fights (section 4.1 of `raids-screen.md`).
  - *Ops' note:* the rules were checked by reading, by small scripts and in a small model without a map. Nothing of build 2 or later has been built or played.
- The old game's rules, numbers and limits are collected by field in a handbook in the old game's repository (`docs/handbook/`, in Korean). An old rule is looked up there first, not remembered.

### Corrections of earlier lines
- The old game did not only plan the battery leak, it had one: 2% per hour, also when switched off.
- The night shift hours (sleep 10–18, work 19–7) come from an earlier version of the old game; its last version had dropped the night shift. They stay as starting values *[for testing]*.

- Next: the director plays build 1.

## 2026-12-22 (addendum 10) — after playing build 1: standing credit, one stock target per product, the look goes ahead

The director played build 1 for one whole dark-era cycle and answered ops' questions. "Approved" means ops' proposal that the director accepted. Numbers marked *[for testing]* are starting values to tune by play.

### What the play showed
- Six raids (14 to 29 monsters) were all beaten. The machine then ran dry at 23:24 in the dark and was swallowed about 4 s before the light returned.
- *Ops' note:* the cause was build 1's own advice. It told the player to depart as soon as the warning came, almost two game hours early, and 17 shale were burned before the dark began. The advice, and the fuel amount it names, are being corrected in build 1.
- *Ops' count from the record:* with three otters, 54–70% of the working day went without work, and one drill was manned half of the time.

### The dark era
- **Decided — one dark era has a standing credit of 30 s in all, and 15 s of standing at a stretch is the end (director).** It replaces a fresh 15 s at every stop, which let a player rest again and again. Ops had proposed 15 s that fill up again over about five minutes of driving; the director found that too long.
- **Leaning (director) — why standing still kills gets a cause later:** something like a host of monsters nobody can withstand appears. *(Dropped 2026-12-24. See "2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook".)*

### Raids
- A raid has signal ÷ 5 monsters *[Claude, for testing]*. It was ÷ 8 on paper and ÷ 3.5 in the first version of build 1.

### Stock targets
- **Decided — the whole base has one target per product, shared by every machine that makes it (ops' recommendation, director).** It is not set machine by machine.
- **Decided — "keep this many in stock" is the way to order; "do it N times" and "go on for ever" are left out unless there is a good reason for them (director).** The director hardly used them in RimWorld. *(Changed 2026-12-25: an order may also be so many times or without end. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
- Three additions the director brought from an outside assistant, which ops judges sound. *Claude's reading:* they go in for testing.
  - Work starts again at a share of the target, not at a fixed difference: 80% *[for testing]*, so 150 → 120 and 40 → 32.
  - Raising the target starts work at once, without waiting for the restart line. An order by hand does the same.
  - A "no limit" switch stands beside the number, for "turn all ore into steel".

### Handling
- **Decided — moving a thing is ordered in the window that opens when it is clicked, and is no longer a button of the bottom bar (director).** The screen stays close to no permanent buttons.
- **Decided — an otter without combat gear is not moved by a left click (director).** Clicking it opens its panel. How single jobs are ordered by hand is open, see below. *(Changed 2026-12-25: an armed otter is sent with a right click, no longer with a left one. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
- **Decided — otters standing idle must be solved within the MVP (director).** How is open, see below. *(Decided 2026-12-24: what otters with nothing to do are seen doing, and a pebble board. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*

### Graphics
- Look-dev round 7 closes: on the reference notebook it runs at 60 frames on average with everything on, 56 in the slowest 1%.
- **Decided — the shockwave and the thermobaric blast are good enough for the MVP as they are (director).** *(Changed 2026-12-26: the launcher goes, for now. See addendum 48.)*
- **Decided — graphics work is speeded up now (director).** *Claude's reading:* this replaces ops' proposal to bring the look into the game only after build 2. Four works start on branches of their own, and none reaches main before the director has seen it: the look in the real game (`claude/game-look`); a full kit of furniture, devices, otters and the basic monster (`claude/look-kit`); the moments of the dark era (`claude/lookdev-dark`); build 2 (`claude/build-2`).

### Proposed (ops, not answered yet; the director reads them next)
  1. Drill: automatic, shale only or ore only. Automatic digs whatever is further below its target, with ore counted as the steel it becomes. When fuel for the dark era is short: only warn (recommended), or dig shale first by itself. *(Replaced 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  2. Orders by hand: "let … do this first" in the window of a thing, and a right click with an otter selected. *(Decided 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-26: the button "do this first" in the window of a thing is gone; the right click gives the same order. See "2026-12-26 (addendum 43) — the 12th file played: clicks, building on what stands, the otters' guns, food, and the weapons' looks".)*
  3. Repair by itself without the "repair all" button, and a switch "rebuild what was destroyed". *(Decided 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  4. No gauge for leisure. 19 to 22 becomes real free time, and about two hours of it give a little mood; overwork loses it. *(Decided 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  5. Firing steps as a layer that runs along the inside of the outer wall. The director expects steps to line the whole wall anyway and wants that to look like the natural design. Both ways are drawn in `claude/look-kit`. *(Decided 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

- Next: the director's answers to the five points, then build 1 with its corrections is played again.

## 2026-12-23 (addendum 11) — the director's eye: too many colours aboard; who checks the pictures

### Eight pictures, judged by the director
The director looked at eight pictures without being told where they came from or what had been changed in them, and gave each a verdict. Pictures of the game are from `claude/game-look`.

- The game at night, in a raid: a little too much. The light of the generator is rather strong, perhaps because the base is small. The rest is fine.
- Look-dev round 5, day: good. (The blast in it is an old one.)
- The game in the dark era: too much. The light around the base is too strong.
- The game by day: too much. The colours inside the base clash; many are complementary pairs. Perhaps because the base is small and everything stands close together.
- The blast of look-dev round 7, four moments: good.
- The game by day with only the ground made calmer and darker: still too much, for the same colours inside the base.
- Look-dev round 5, night raid: too plain. Even in a fight the inside must not be so dark and blue-grey that it looks dead. The director's own earlier instruction caused this, and it is to be corrected.
- The full kit of furniture (`claude/look-kit`) by day: far too much, for the same colours inside the base.

### What follows
- **Decided — the colours inside the base are what is overdone (director).** *Claude's reading:* the brown ground stays as it is; calming it did not help.
- **Decided — in a fight the inside of the base stays alive: brighter and less blue-grey than now (director).** This changes the dim emergency light of 2026-12-21. How bright is open until the director has seen pictures.
- **Decided — two kinds of light outside are told apart (director):** the light around the base, like the headlights of a car, and the searchlights that light what the turrets shoot at. *Claude's reading:* the even orange glow around the hull in the dark era is what was too strong. The director wants to add settings for this later; which ones is open.
- *Claude's reading:* on a small base the light of the generator is turned down.
- The blast of look-dev round 7 stays as it is.
- **Next — three ways to calm the colours inside the base, drawn on the same base by day, in a night raid and in the dark era (ops' proposal, director).** Nothing goes into the game before the director has chosen. *(Decided 2026-12-23: see "2026-12-23 (addendum 13) — the colours of the base, every object chosen by the director".)*
  - (a) Furniture in one family of tones, with colour only on small parts; strong colour is kept for otters, crops and status lights (ops' recommendation).
  - (b) One colour for each area.
  - (c) Today's colours, paler all over.

### Who checks the pictures
- Two outside eyes judged the same eight pictures twice, without the director's verdicts. Fable agreed with the director on 2 of 8 both times and changed its mind on 5 when the order was turned round. Neon gave the same answers both times and agreed on 1 of 8.
- **Decided — no model decides alone whether a picture is good; the director's eye is the standard (ops' conclusion, director).**
- **Decided — Fable guards the pictures while the director is away (director).** It gets the director's taste as written down in `docs/ART_DIRECTION.md`, section 8, and keeps the maker from drifting away from it. It does not judge by a taste of its own.
- **Decided — Neon is not used for pictures, because the director would have to carry every message by hand (director).** It stays the independent reviewer of rules and code.
- *Ops' handling:* the maker works, Fable sees only pictures and section 8, and names at most three breaks of it, one of them something to take away. The maker fixes each or says why not. At most two rounds; then the director chooses. Every earlier version is kept.

## 2026-12-23 (addendum 12) — monsters aboard, a closing crowd, no added screen text

### The screen
- **Decided — no text or figures are added to the screen to explain a rule (director).** The usual screen stays empty. A thing is shown where and when the player deals with it, and rather as a shape than as a sentence. Whoever proposes a line of text for the screen proposes the picture instead. *(This is about the usual screen of play, not about windows the player opens: 2026-12-25, addendum 35.)* *(Changed 2026-12-25: this covers only needless explanations of rules over the 3D world. See "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
- **Decided — standby power and the turrets that could fire are shown only while a turret is being placed (director).** This changes "what the screen shows" of 2026-12-22: the figure at the top during a raid goes. *(Changed 2026-12-25: a slim bar also stands at the lever during a raid. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)* *(Changed 2026-12-26: from the 14th file turrets draw nothing on standby. See addendum 46.)*
- **The bar beside the cursor (outside assistant's design, brought by the director; ops judges it sound, for testing).** It replaces the line "Standby 140 → 150 of 500". *(Changed 2026-12-25: the bar counts what each turret draws in firing, and a slim one stands at the lever in a raid. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)*
  - Its length is the output of the generator. From the left, hatched and dark: what all turrets draw standing by, planned ones included. The rest: blocks of what one basic turret needs to fire. *(Changed 2026-12-26: from the 14th file turrets draw nothing on standby. See addendum 46.)*
  - When one more turret costs a block, that last block is shown breaking, and a short low click sounds once.
  - Stronger turrets later take several blocks of the same bar.
  - *Ops' count:* 14 basic turrets leave exactly 4 blocks, 15 leave 3.
- In a raid the turrets themselves tell it, without text. The red light on a turret that is switched off is decided already (2026-12-22). *Proposed (outside assistant), for the look work:* the lines to firing turrets are bright and those to switched-off turrets dark, and a short relay click. *Ops' view:* the light does not blink fast; half a wall of blinking lights would tire the eye.

### A crowd at the wall
- The director saw gaps in a crowd that nobody fills when monsters in it die. It is a fault: monsters behind a gap never moved again. **Decided — those behind close up toward the wall (director).** The push and its cap of 3x stay.

### Monsters aboard, for build 4
- **Decided — monsters aboard can break furniture and machines from build 4 on (director).** Until then all of them go for the otters.
- The director asked for a look at related games first. In RimWorld, Dwarf Fortress and Valheim a person within reach comes before a thing; players dislike monsters that ignore somebody next to them, stand idle, or fall for a bait.
- **Decided — most chase the otters; a few go for things first and turn on an otter when they see one (director).** How many is tuned in build 4.
- *Claude's reading: the director's answer also covers the rest of the proposal, for testing.*
  - An otter within reach: the nearest one is chased. A thing is struck only when it is in the way.
  - An otter that hides behind a door: those that saw it beat on that door, the others turn to things nearby.
  - No otter within reach: the nearest things, then the doors toward the otters. Nobody stands idle.
  - A target is changed only when an otter comes into sight, the monster is hit, the target is gone, or a way opens or closes.

## 2026-12-23 (addendum 13) — the colours of the base, every object chosen by the director

### The colours inside the base
- **Decided — scheme c: today's colours at about half strength (director).** Chosen from three schemes drawn in the game: a) one tone for all furniture, b) one tone for each area, c) today's colours, paler.
- **Decided — things of exactly the same kind have the same colour (director).** Six beds in six colours, and hospital beds in different colours, are not wanted. This is put right when each object is worked out.
  - *Claude's reading:* otters keep their different scarves, because the scarf is how they are told apart.
- The same pictures carried these changes, drawn after the verdicts of addendum 11 *[for testing]*: a weaker generator on a small base; no glow around the hull in the dark era, two headlights at the front instead; a brighter base without blue in a raid; quieter power lines.

### Every object is chosen by the director
- **Decided — the shape and the colours of every piece of furniture, turret, machine and otter of the first release are settled one by one with the director, who looks at them in 3D from the game's view (director; the way of working proposed by ops, approved).** The models made so far were the maker's first guesses.
  1. The director says in a line or two what they have in mind; "I do not know" is an answer too.
  2. Six makers who do not see each other's work each build a different shape from a different real thing. *(Changed 2026-12-23: four. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
  3. The director picks, or combines parts of several, and says what they dislike and why. The reasons are added to `docs/ART_DIRECTION.md`.
  4. Four variants of the choice follow, in proportion, colour and detail. They pick one; its states and motion are made then.
  5. If nothing pleases after two rounds, the description is written anew instead of adding candidates.
- The candidates are judged at real game size in a real room. An AI checks them only against the rules of `docs/ART_DIRECTION.md` and does not say which is best.
- **First three (approved):** the combat rack, the mushroom rack and the basic turret. Then *[ops' proposed order]* the otter alone; the generator, beds and racks; the machines; walls, doors and floors; the monsters. *(Answered 2026-12-23. See "2026-12-23 (addendum 14) — build 2 played, stone from the drill, first answers on objects".)*

### Look
- **Decided — a base that is swallowed is covered by the dark itself (director).** Of the pictures drawn for that moment they chose this one. *Claude's note:* the pictures are on the branch `claude/lookdev-dark`.
- **Decided — the black smoke of look-dev round 7 stays as it is (director),** good enough for the MVP.
- **Decided — the weapons that the MVP really fires get their own round of work (director's point, ops' plan approved):** the basic turret first, then the mortar, the otters' rifle and the shockwave launcher. Until now the work went into weapons that come later. They are judged with many of them firing at once, on a firing range in one file. They enter the game after the director has approved them. *(Changed 2026-12-26: the launcher goes, for now. See addendum 48.)*

## 2026-12-23 (addendum 14) — build 2 played, stone from the drill, first answers on objects

### Playing build 2
- **Note — the director's game (commit `ec3f190`, seed 1088484586):** all three raids won, lost on day 9.9 to the dark, about 26 s before the light, for lack of shale. *Ops' count from the replay:* stone was at 10 or less from day 1.6 to day 6.8; the otters were idle 56% of the time in the dark era against about 20% in the light.
- **Director's findings:** stone only while running feels bad and is hard to believe with rock on all sides; a module costs only steel, so a player builds it early and then has no stone for its walls; the drill costs more than the mortar; there is too little to do in the dark era; the shale figure for the dark era left out what lies in the drills' trays; an otter lying on a bed cannot be clicked.
- **Decided — outside trips do not enter the MVP (director).** *(Changed 2026-12-23: outside work enters the MVP. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

### Supply — a trial, not final
The director: go with the proposal for now; it is not final and will be changed later. *Claude's reading:* the answer names stone and stands for the whole proposal, because its four parts depend on each other. All numbers are *[for testing]*.
- **Trial — the drill digs stone too.** The player chooses ore, shale or stone; stone comes twice as fast as ore. What the collector picks up while running stays as an extra. This replaces "stone comes only while running" for the time of the trial. *(Ended 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)* *(Changed 2026-12-24: what the collector picks up ends too; the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Trial — the drill is 1×1 and costs 40 steel** (before: 1×2, 120). *(Ended 2026-12-23. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- **Trial — the second module comes with its outer walls,** for 60 steel and 250 stone, so that nobody builds a module they cannot close. *(Changed 2026-12-23: this is now the third module; the trial goes on. See "2026-12-23 (addendum 18) — a new start: two modules torn off a big base".)* *(The trial goes on; with walls at 15 stone it comes to about 375. See "2026-12-24 (addendum 22) — precious defences: dearer walls and turrets, reinforced concrete".)*
- **Trial — digging is faster (15 an hour instead of 10), smelting takes twice as long,** so that ore is piled up in the light and worked in the dark. *(Changed 2026-12-23, the part about the drill's digging speed: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- **Put right without a new rule:** the shale figure counts the drills' trays; a lying otter can be clicked over its whole body, and clicking again goes on to what lies under it. *(Changed 2026-12-23, the part about the drills' trays: mining goes outside, the drill on the deck is gone. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

### Objects — the director's answers
- **Decided — combat rack: closed; no gear is seen from outside (director),** because gear will change in look, tier and even kind. It is designed with later upgrades in mind. All six of round 1 are rejected; six new ones exist, not answered yet. *(Decided 2026-12-23: the chest with eight sealed cells. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- **Decided — mushroom rack: the stepped shelf (director),** with the wooden boards of one variant and the number and size of mushrooms of another. *(Changed 2026-12-23: a steel rack without wooden boards, one design with the other grow racks. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- **Decided — food that needs light grows in the same kind of shelf (director):** three hydroponic modules joined, a light inside. One family, plainly different. Six candidates exist, not answered yet. *(Decided 2026-12-23: one design in different colours, after the laboratory shelf. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- **Decided — the basic turret has one barrel, with a searchlight on its other side (director).** Two barrels are rejected. Six candidates exist, not answered yet. *(Decided 2026-12-23: the cast-iron half dome. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- **Decided — the present bed and hospital bed stay (director).** Further versions are to look less processed, as if made by hand in an apocalypse, with RimWorld's design as reference. *(Changed 2026-12-23: the barrack bed of bent steel pipe and the steel sheet bed; "by hand in an apocalypse" is taken back. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- **Leaning — the generator:** between the round pressure furnace with one eye and the ring of copper coils, after real generators (director). Six variations are being made. *(Decided 2026-12-23: the one-eyed turbine. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*
- **Decided — racks are boxes (director),** in the feeling of a road case and of a bin with compartments. The freezer has nearly the same design, white and electric. *(Decided 2026-12-23: two looks, closed and opened. See "2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose".)*

### Look
- *Ops' note:* the look in the game (`claude/game-look`) passed its third independent review at `e526ffd`: at most two large flashes a second at every speed measured.

## 2026-12-23 (addendum 15) — mining goes outside, four designs instead of six, the objects the director chose

### Mining goes outside
- **Decided — digging inside the base ends; outside work enters the MVP (director).** Digging in the middle of a house felt wrong to the director, and outside work would have come later anyway. This replaces "the MVP has no outdoor activity", "outside trips do not enter the MVP" and the endless drill on the deck, and it ends the trials of addendum 14 that belong to that drill.
- **Decided — stone and ore are dug outside while the machine is anchored (director; the details below are ops' proposal, approved).**
  - The rocks that already stand on the ground give stone; digging them also opens the view of the turrets. Ore veins are new. Ore still goes through the smelter to become steel.
  - Every otter has a hand drill, which is seen only while it digs. The player only marks, by dragging, what is to be dug: which vein is marked, and where the machine stops, is the choice between materials. *(Refined 2026-12-24: a click only selects; "Dig" gives the order, also for a dragged area. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
  - An otter brings its load in when it is full, not piece by piece.
  - Veins run out. A stop holds two to three days of digging, and every place to stop has at least some stone and ore *[for testing]*.
- **Decided — shale is pumped by a rig on the outside of the hull (director's idea of an oil rig; details approved).** It works by itself while the machine is anchored and draws power, no otter. It pumps a little anywhere and three times as fast on a shale field. *(Changed 2026-12-24: there can be more rigs than one, one for each module. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)* *(From build 3 on six times: plain ground gives 1 an hour, a field still 6. See "2026-12-24 (addendum 21) — rigs and shale fields in build 3".)*
  - Reason (ops): with shale on fields only, a base that has run out of fuel elsewhere could not move and would be lost in the dark with nothing to be done.
- **Decided — otters outside (approved):**
  - At the alarm everyone runs in. There is no fighting outside in the MVP; an otter that is caught is hurt by the ordinary rules.
  - Departure waits until all are aboard. An otter that is down is carried in by another.
  - In the last two hours before the dark nobody goes out.
- *Ops' count:* with 75 pieces of stone to a load, an otter digs for about 150 s and walks for about 14 s to a place 20 tiles away and back; the alarm comes 30 s before the monsters, and 20 tiles take 7 s.
- *Claude's reading:* the collector and the pace of the smelter stay as they are until the director has played it. The second module with its outer walls, a trial of addendum 14, stays a trial. *(Changed 2026-12-24: the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*

### Rules approved as proposed (director)
- **Decided — orders by hand:** with an otter selected, a right click on a machine, a plan or a damaged thing lets it do that one job first; then it goes back to its own order of work.
- **Decided — otters repair by themselves.** The "repair all" button goes. A switch "auto rebuild", on at first, says whether destroyed things are built anew, since that costs goods.
- **Decided — 19 to 22 is real free time.** About two hours of rest give a little mood; overwork loses it. There is no gauge for it. *(Changed 2026-12-24: after a raid the otters repair first, at any hour, then rest. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Decided — firing steps are laid by dragging along the inside of the outer wall,** as much of it as the player wants. They look like one path along the wall and are yet set apart from the floor.
- **Decided — monsters that get in never hit the generator.** From build 4 on they break furniture and machines.
- **Decided — grow racks are made of steel (director).** This answers how far "no wood" goes: no wooden boards, there either.
- **Decided — fiberwood is not to be needed in large amounts early (director).** *Claude's reading:* what is built first costs stone and steel only.

### How objects are designed
- **Decided — four designs of entirely different form instead of six (director).** The old way was too inefficient. *Claude's handling:* where the director has already chosen the form and asks for a correction, one corrected version is made, not four.
- **Decided — all candidates come in one file (director).**
- **Decided — "apocalyptic, crude" is taken back as a description (director).** The furniture is neat, standard industrial equipment of steel, with straight, quiet outlines; no wood, pallets or rope in a steel base. This replaces "as if made by hand in an apocalypse" of addendum 14.
- **Decided — one medical mark, teal (or green), never a red cross on white (director).** *Claude's choice:* teal, since green is a status light.

### The objects
- **Decided (director):** the bed is the barrack bed of bent steel pipe; the hospital bed is the steel sheet bed with the white medical head. On both, damage must be far easier to see. *(Changed 2026-12-25: the bed keeps its shape but is made of stone. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
- **Decided (director):** the generator is the one-eyed turbine; the basic turret the cast-iron half dome; the combat rack the chest with eight sealed cells. Otter and monster stay as they are.
- **Decided — racks have two looks (director).** Normally a neat closed box. A click opens the rack and every rack that touches it, shows what is inside and lists the goods. The freezer is the white sister, with its blue mark at the corner. *Claude's note:* how full a rack is can then be seen only by opening it. *(Changed 2026-12-23: a rack also opens for a moment when an otter puts goods in or takes them out. See "2026-12-23 (addendum 16) — the furniture is settled, things have their true size, broken things cannot be used".)*
- **Decided — the three grow racks are one design in different colours, after the laboratory shelf (director).** The fiberwood rack grows an imaginary cotton tree.
- **Decided — the stove keeps its present design, with the finer finish of the new ones (director).**
- **Decided — the workbench keeps its scattered tools, and each must be known at a glance: caliper, hammer, saw and other fine tools (director).** Four new ones are being made. *(Changed 2026-12-23. See "2026-12-23 (addendum 16) — the furniture is settled, things have their true size, broken things cannot be used".)*
- **Decided — the research desk is a laboratory: burette, Erlenmeyer flasks, instruments, an open notebook (director).** Four new ones are being made. *(Changed 2026-12-23. See "2026-12-23 (addendum 16) — the furniture is settled, things have their true size, broken things cannot be used".)*
- **Decided — the mortar is a square armoured hatch (director, taking up an outside assistant's advice):** two thick square leaves open to the sides, a short black muzzle rises, dark iron, and the whole piece sinks heavily when it fires. A square battery cannot be mistaken for the round turret. Four new ones are being made. *(Changed 2026-12-23. See "2026-12-23 (addendum 16) — the furniture is settled, things have their true size, broken things cannot be used".)*
- **Open:** smelter, refinery and combat lever; collector, rig, hand drill and veins. *(Changed 2026-12-23 for smelter, refinery and combat lever. See "2026-12-23 (addendum 16) — the furniture is settled, things have their true size, broken things cannot be used".)* *(Decided 2026-12-23 for collector, rig, hand drill and veins. See "2026-12-23 (addendum 17) — the last machines, the tools for outside, lamps at night".)*

### Look
- **Decided — the weapons of the firing range go into the game as they are (director),** with power lines that stay dark and light up only at the foot of a gun. This changes the glowing orange lines of 2026-12-20.


## 2026-12-23 (addendum 16) — the furniture is settled, things have their true size, broken things cannot be used

### Rules
- **Decided — a broken thing cannot be used (director).** Nobody sleeps in a broken bed or works at a broken machine, so no such picture is made. *Claude's reading:* "broken" is the wreck; a thing that is only dented goes on working, as decided before.
- **Decided — a rack opens for a moment when an otter puts goods in or takes them out, that one rack only (director).** The player's click still opens the whole block.

### The objects
- **Decided — final (director):** the bed of steel pipe and the hospital bed with their new damage; the stove; the material rack and the freezer with lids; the three grow racks. *(Refined 2026-12-24: the director asks for a material rack that stands out from the floor and for soil that reads as soil in the mushroom rack. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)* *(Changed 2026-12-24: the material rack becomes dark slate blue. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)* *(Changed 2026-12-25: the bed and the material rack are made of stone. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
- **Decided — smelter, refinery and combat lever as proposed (director):** smelter and refinery are the same square steel housing with a tray in front, told apart by what lies in them; the lever is a knife switch, whose blades go over from the home side to the defence side.
- **Decided — the mortar joins two designs (director):** the battery whose two leaves slide apart while a platform lifts the barrel, with the octagonal muzzle. *Claude's reading:* the director wrote "turret"; the names are those of two mortars.
- **Decided — workbench (director, taking up an outside assistant's advice):** a calm steel top with a free front, a round magnifier lamp, a small vice, a bench drill, a grinder and the steel part being made. This replaces "caliper, hammer, saw" of addendum 15.
- **Decided — research desk (director, the same way):** a dark steel frame, the microscope with a black mineral or a piece of a monster, dark instruments with a screen, calm drawings. No flasks, no burette. This replaces the laboratory of addendum 15.
  - Reason: what is researched is generators, refining, turrets and armour, not chemistry.
- **Decided — at work only the magnifier or the screens light up softly (director).**
- **Open:** collector, rig, hand drill, veins. *(Decided 2026-12-23. See "2026-12-23 (addendum 17) — the last machines, the tools for outside, lamps at night".)*

### Look
- **Decided — props have their true size (director).** Tools as large as an otter look like icons of a phone game. *Claude's handling:* a machine is known by its own outline, not by blown-up tools; hand tools are left out when they are too small to be seen.
- **Decided — no wood and no strong or complementary colours come back inside (director).** The saw with a wooden handle, the red tool chest and the bright liquids are rejected for that.

## 2026-12-23 (addendum 17) — the last machines, the tools for outside, lamps at night

- **Decided — final as shown (director):** the metal workbench, the engineer's research desk and the lift mortar with the octagonal muzzle, all as described in addendum 16; the collector in the same steel housing as smelter and refinery, one tile large. *(Changed 2026-12-24: the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Decided — the rig is the nodding pump (director).** It leans against the hull, so that its beam is seen from above going up and down; on a shale field it goes three times as fast. Before driving it folds in. *(From build 3 on six times: plain ground gives 1 an hour, a field still 6. See "2026-12-24 (addendum 21) — rigs and shale fields in build 3".)*
- **Decided — the hand drill is the thick spiral drill (director),** carried on the back, held in both arms while digging.
- **Decided — rock, ore and shale are the strewn field (director):** rock as large pale blocks, ore as many mid-size reddish lumps, shale as flat fine black gravel. The lumps grow fewer and smaller as they are dug, so what is left is seen without a number.
- **Decided — outside at night the digging otters and the rig carry a weak lamp (director).** All else outside stays black. *Claude's handling:* the lamp is look only; it has no effect on monsters, sight or power.
- With this the shape of every machine and piece of furniture of the first release is settled. *[Ops' proposal, not answered yet]* walls, doors, floors, firing steps, tracks and carried goods are made once each to match and are judged in the game.
- *Claude's note on addendum 16:* "no strong colours inside" is about furniture and props; otters, crops and status lights keep theirs, as decided in addendum 11.

## 2026-12-23 (addendum 18) — a new start: two modules torn off a big base

Build 2 and the new look are one game file from now on. The director plays it to the end of the first dark era; numbers of the later days are tuned together after that.

### Why
- **The director's finding:** the start is tedious. The base is too cramped, nothing grows quickly in the first minutes, standing still is as good as growing, and shale presses from the first hour. In RimWorld one starts with nothing, and getting through the first night is the goal.

### The start
- **Decided — the game starts with two modules and room to grow; almost nothing is built, and the materials lie there (director).** This replaces the start with one module and the ready base of build 1. It belongs to build 2. *(Refined: basic guns only, a firing step at every corner and about one basic turret. See "2026-12-24 (addendum 30) — turrets come from the workbench, a start with one turret, answers on the dark era and raids".)*
- **Decided — the two modules have just been torn off a big base (director, taking up an outside assistant's advice):**
  - The core has the generator and its outer walls on three sides. The fourth side, where it was torn off, is open.
  - The cargo deck beside it is bare and carries the goods that were saved.
  - The choice of the first day: close only the open side and use the cargo deck as an open yard, or wrap both modules.
- **Decided — the generator starts full; two modules burn what one burnt until now, and each further one adds 5 an hour; the first steps speak of shale only after the first raid (approved).**
- **Decided — the first raid comes on the evening of day 2 (approved).**
- *Ops, for testing:*
  - 400 stone, 300 steel and 29 preserved meals. Closing the open side takes about two hours of the game, wrapping both about five.
  - The open side is the one toward the cargo deck. A wrecked door lies in its middle and a wrecked wall at each end, so that one sees where a door belongs; one door stands in the core's outer wall. *(Changed 2026-12-25: the door of the starting base is in the middle of the right-hand wall. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
  - Bed 10 steel, combat rack 25, collector 20. The module bought in play is now the third. *(Changed 2026-12-24: the collector goes. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)* *(Changed 2026-12-25: the bed costs 20 stone. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
  - Whoever builds nothing loses the first raid, and with it the game. *To ask after play:* is that too hard? *(Decided: it stays a defeat. See "2026-12-24 (addendum 30) — turrets come from the workbench, a start with one turret, answers on the dark era and raids".)*

### Modules, walls and the road
- *Ops, for testing,* after an independent review:
  - No wall is finished while it would cut an otter off from the generator, the goods or its bed; the gap stays open until there is another way. Furniture that would block the only way is refused.
  - A module joined over the only door brings a door in its own far wall, free.
  - The machine waits until everybody can reach the generator over the deck.
  - Fuel and food for the dark era count only what can be reached while driving. A notice names what is out of reach, and from the day before the dark on otters bring it over.

### Mining and stock
- *Ops, for testing:* the rig pumps 2 shale an hour, 6 on a field, instead of 5 and 15. The factor of three stays as decided. At 5 an hour the first dark era was provided for by the end of day 2. *(Changed 2026-12-24: from build 3 on plain ground gives 1 shale an hour; a field stays at 6. See "2026-12-24 (addendum 21) — rigs and shale fields in build 3".)* *(From build 3 on six times: plain ground gives 1 an hour, a field still 6. See "2026-12-24 (addendum 21) — rigs and shale fields in build 3".)*
- *Ops' reading:* steel gets no limit; a base whose racks are full has its rig standing still, and the existing notice says so. *(Changed 2026-12-24: shale has its own store, so full racks no longer stop the rig. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)*
- **Decided — the line of the first steps about digging ore outside stays as it is (director).**
- **Open, after the director's play:** how the rig keeps up with a growing base (a second rig, or a better one); what otters do in the two dark days, in which the bots' otters have nothing to do for three quarters of the time. *(Partly answered 2026-12-24: posts and a night watch for the dark days; upgrading the rig is a leaning. See "2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere".)* *(Decided 2026-12-24. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)*

### Order of work
- **Decided — rules and look are merged into one game file, and the director gets only that one (director).** It stays off `main` until the director says so.
- **Decided — the file comes before the fine balance (director).** Only the pace up to the first raid and faults that end or spoil a game were checked first.

### After the MVP (the director's picture, parked)
- At least four terrain themes and a map that holds them; an opening trailer.
- A tutorial that is a large battle with final weapons and spells: a big base is losing, some stay behind and others detach modules and flee. The new start is the moment after it. *(Confirmed as a hook 2026-12-24. See "2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook".)* *(Changed 2026-12-26: the player does not detach the two modules; the great base breaks apart by itself. See addendum 56.)*

## 2026-12-24 (addendum 19) — the first dark era played in the new look: fuel tank, the crew's life, moving anywhere

The director played build 2 with the new look (rules `e85503b`, seed 1673950502) through the first dark era and wrote 17 points. "Approved" means ops' or an outside assistant's proposal that the director accepted. The replay ends in the same world as the record.

- *Ops' count from the replay:* four raids (15, 24, 31, 34 monsters), one wall and one turret lost, no otter down. 198 shale were left after the dark era. After the raid of day 2, over at 19:12, eight damaged pieces waited until 7:12 the next morning; after that of day 7, over at 19:48, nine waited until 7:30. On day 8 the rig stood on a shale field but had no room for 80% of the day, because about 600 stone filled the racks. In working hours the otters had nothing to do for 13–23% of the time on days 1–4, and for 85% and 76% in the dark era.

### Fuel has a store of its own
- **Decided — stone must never stop the rig (director).** Shale leaves the material racks and gets a store of its own, the **fuel tank**. Refined fuel (build 3) uses the same tanks.
- **Decided — no pipes are built (approved).** What the rig pumps goes into the tanks by itself. Otters carry fuel from a tank to the generator, as before.
- **Decided — the tank shows how full it is by a gauge on its body (approved),** not by text. *(Refined later the same day: the level is seen to rise in a dark glass, with no scale and no needle. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)*
- *Ops, for testing:* 2×1 tiles, 240 shale, 20 steel; the rig holds 75 of its own and stops when that and all tanks are full. Two modules then need one tank for a dark era, and every further module one more. The start has no tank.
- **Decided — the collector goes (director).** Stone is dug outside.
- **Leaning (director) — the rig itself can be upgraded,** because no otter's skill makes it faster; refined fuel, more modules and the search for shale fields balance each other. *Ops' proposal for build 3, not answered in detail:* whatever the size of the base, one to three of the eight light days on a shale field are enough. *Ops' count today:* with 480 burnt in a dark era and 384 pumped on plain ground, two modules last through the third dark era and need about one day on a field in each cycle after that; three modules need three and a half, four need six, and five cannot be kept. *(Changed later the same day: more rigs instead of a better one, one for each module. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)*

### The crew's life
Ops had RimWorld, Oxygen Not Included, Barotrauma and Space Haven looked at first.
- **Decided — the day ends when the aftermath of a raid is done (ops' option (a), approved).** At any hour the otters first repair, then rest. The order: rescue and care of the wounded → walls with a hole and wrecked turrets → damaged walls. Missing goods or a worn-out otter do not keep anybody up.
  - Not chosen: (b) at night only what is badly damaged.
- **Decided — otters with nothing to do never stand and stare (director).** They change places every 20–40 s and look over the wall, talk face to face, drink from a mug, pat the generator, and now and then toss pebbles. Play always comes after work.
- **Decided — a pebble board (approved),** 1×1, 10 stone: otters gather there and play in turns, out of the way. It gives no mood. A calm steel plate with pebbles, in the tone of the base.
- **Decided — posts while driving (approved):** an otter without work tends the generator, then keeps a lookout, then walks the round of the walls. The only effect: the one at the generator is the first to refuel.
- **Decided — a night watch in the dark era (ops' option (a), approved with a condition):** the least sleepy otter takes it by itself. At a safe line of tiredness it hands over or goes to bed; nobody is made to stay up all night, and the next day's work must not suffer.

### Orders and windows
- **Decided — a click on a rock or a vein only selects it (director).** "Dig" gives the order, and a half-transparent pickaxe on it shows that it stands.
- **Decided — the work table is a main window (director),** large and in the middle of the screen, no longer small in a corner.
- **Decided — the freezer must not open and shut all the time while somebody cooks beside it (director).** The cook takes the ingredients of several meals at once (approved).
- **Decided — at the start only simple meals are on in the stock targets;** the player turns fine meals on (approved). Fine meals stay at two mushrooms; only luxury meals need the better crop. *(Changed 2026-12-25: the stove and the workbench start with no stock target. See "2026-12-25 (addendum 34) — build 3 with shelled monsters played: corner turrets, no stock targets, fronts of machines, a light version".)*

### Moving anywhere — after the points above
- **Decided — the machine can drive anywhere, not only to the right (director).** This replaces "the MVP runs forward only". A short move to a better place works the same way.
- **Decided — how (approved):** the player points at the ground and the machine drives there and anchors. It never rotates. In the dark era it can also be told only a direction. Before the order is given one sees the outline of the base at the goal, and whether the rig will stand on a shale field.
- **Decided — ordinary rocks in the way are crushed and gone; ore veins lie in the ground like shale fields, and the machine passes over them without destroying them (approved).**
- **Decided — moving must not be a trick in a fight (approved).** *Ops, for testing:* from the alarm until the last monster is dead an anchored machine does not depart and a driving one takes no new goal, but it may stop. This does not hold in the dark era and in the two hours before it. *(The part for testing was withdrawn the same day, before it was built. See "Correction" below.)*

### Looks, being drawn
- The director asked for: a stone wall that looks like stone, four versions, without seams between tiles; a door that is heavy and has nothing of glass; soil in the mushroom rack that reads as soil; a material rack that stands out from the floor. The fuel tank and the pebble board join them. *(Decided later the same day. See "2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3".)*

### Correction
- *Ops:* the lock on departing during a raid is withdrawn. It contradicted two decisions of the director from 2026-12-19: there is no artificial engine lock, and running to buy time is natural play. Tricks are prevented by the world instead: monsters are twice as fast as the machine and follow to the end, those that hold on stay with it in every direction, driving over them does nothing to them, and turrets rest while the machine drives. Whether hopping to and fro pays is measured by bots.

## 2026-12-24 (addendum 20) — looks chosen, resource signs, the door's price, how the base grows in build 3

"Approved" means ops' or an outside assistant's proposal that the director accepted.

### Looks
- **Decided — the wall is granite whose front is seen (director):** joined walls are one mass of rough, matt stone without seams or nets of cracks on top; only a narrow band at the lower edge shows large courses of stone. No steel rim: that is kept for a later steel wall. *(Refined later the same day: the next wall step is reinforced concrete, stone and steel. See "2026-12-24 (addendum 22) — precious defences: dearer walls and turrets, reinforced concrete".)*
- **Decided — the door is a stone leaf on iron hinges, with an iron plate across its middle (director),** so that it is believable that a door has the health of a wall. Locked = a heavy black bar across, no lights. *(Changed 2026-12-25: a door has 70% of the health of a wall of its step. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)* *(Changed 2026-12-25: weak spots and the door with 70% of its wall are withdrawn; a softer pull to the generator and the gate is being measured. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- **Decided — a door costs 10 stone and 5 steel (ops' proposal, approved);** it was 15 stone, for testing. Its health stays that of a wall. *(Changed later the same day: 15 stone and 5 steel. See "2026-12-24 (addendum 22) — precious defences: dearer walls and turrets, reinforced concrete".)* *(Changed 2026-12-25: a door has 70% of the health of a wall of its step. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)* *(Changed 2026-12-25: weak spots and the door with 70% of its wall are withdrawn; a softer pull to the generator and the gate is being measured. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- **Decided — the mushroom rack is the three-step shelf (director):** dark steel frames, soil lying lower inside, an unsown rack is an empty metal tray.
- **Decided — the fuel tank is the lying cylinder (director),** with a dark glass in which the level is seen to rise; no scale, no needle, no numbers.
- **Decided — the material rack becomes dark slate blue, and the pebble board is a round steel dish.** *Claude's reading* of the outside assistant's notes that the director sent along; the director was told and did not object. *(Changed 2026-12-25: the material rack is stone, not slate blue. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
- **Trial — mushrooms are ivory while they grow and coral red when they are ripe;** the strip of light along the inner edge of the walls is hardly seen. Both are ops' proposals, not answered.

### Resource signs
- **Decided — goods are no longer squares told apart by colour (director).** Every resource gets a picture that is recognised by its outline.
- **Decided — the pictures follow what people have in mind (director):** iron looks like iron, stone like stone, shale like a raw fuel, after looking at how at least three other games, RimWorld among them, do it.
- *Proposed (ops, not answered yet):* steel = stacked ingots, stone = two boulders, shale = black lumps with a flame. The piles on the floor and in the racks match the signs. *(Steel decided differently later the same day; the others are drawn again. See "2026-12-24 (addendum 21) — rigs and shale fields in build 3".)*

### Growth in build 3
- **Decided — the generator allows 2 modules at tier 1 and 4 at tier 2 (director),** as first planned. The start already has two, so the third module comes after the upgrade to tier 2.
- **Decided — the refinery needs its research only (ops' option (a), director),** not a further module.
- **Decided — a growing base gets more rigs, not a better one (director).** This takes the place of the leaning in addendum 19.
  - One rig for each module. The rig stands at that module's own outer side, so modules that end up inside have no room for one (director).
  - *Claude's reading* of the outside assistant's notes that the director sent along as advice: on plain ground all rigs together pump no more than one rig; each rig counts by itself whether it stands on a shale field; and the outline shown before driving marks the rigs that will. *(Changed later the same day: no such cap; the other two points stay. See "2026-12-24 (addendum 21) — rigs and shale fields in build 3".)*
  - Not taken: one rig for every two modules (outside assistant), because the director set one for each.
  - *Ops' count:* days on a shale field needed in eight light days, burning raw shale, everything else on plain ground: two modules with one rig 1.0, with two 0.4; four modules with two rigs 2.4, with three 1.5; six modules with three rigs 2.8, with four 2.0. Refined fuel about halves this. The aim of one to three days holds without changing what a rig pumps. *(Counted anew later the same day. See "2026-12-24 (addendum 21) — rigs and shale fields in build 3".)*
- **Noted — the director did not attach a third module on day 6 of the last game because there seemed to be no need for one.** *(Build 2 has no cap on modules yet; the cap comes with the generator's tiers in build 3.)*
- *Proposed (ops, not answered yet):* every rig after the first also costs components, so that it comes with the workbench; the first one can always be rebuilt with steel alone. *(Decided later the same day. See "2026-12-24 (addendum 21) — rigs and shale fields in build 3".)*

## 2026-12-24 (addendum 21) — rigs and shale fields in build 3

"Approved" means ops' proposal that the director accepted. All of this belongs to build 3; build 2 keeps its numbers.

- **Decided — the game starts with one rig, and a second one is an option of early growth (director).**
- **Decided — a further rig is dear (ops' option (a), director):** steel and components, and stone as well (director). *For testing:* 60 steel, 6 components, 80 stone. The first rig can always be rebuilt without components *(ops)*.
- **Decided — no cap for several rigs on plain ground (director):** that all of them together pump no more than one would be too artificial. This withdraws *Claude's reading* in addendum 20. Each rig still counts by itself whether it stands on a field.
- **Decided — plain ground gives half as much (ops' proposal, approved):** 1 shale an hour instead of 2 *[for testing]*. A field stays at 6. *(Changed 2026-12-26, for testing: 8. See addendum 55.)*
  - *Ops' count,* days on a field needed in eight light days, raw shale: two modules with one rig 2.4, with two 0.4; four modules with two rigs 2.4, with three 1.1; six modules with three rigs 2.4, with four 1.4.
- **Decided — a shale field runs dry as it is pumped (ops' proposal, approved),** like an ore vein, and is plain ground afterwards. This changes "the drill mines endlessly while anchored (no depletion)" of 2026-12-19. Reason: now that the machine can drive anywhere, a base that sits on one field through all light days has no more worries about fuel (independent review of build 2, stage 2).
  - *For testing:* one field holds about 480, enough for one dark era with two modules. The black ground grows paler as it empties; no number and no text are added to the screen.
- **Decided — the sign of steel is one short, heavy cut of a beam (director's picture),** wide on top, drawn in at the waist, with a wide foot. For all signs of resources: the shape itself must be iconic (director). The signs of stone, shale and ore are being drawn again by this rule.

## 2026-12-24 (addendum 22) — precious defences: dearer walls and turrets, reinforced concrete

"Approved" means ops' proposal that the director accepted. All numbers here are *[for testing]*. "Build 2" marks what already goes into the next page of build 2; the rest belongs to build 3.

- **Decided — the core of the game is outer walls that hold for a long time, and defences must feel precious (director).** In the last playthrough turrets and walls cost so little that they were not dear to the player. A wall upgrade and higher steel prices come together (director).
- **Decided — the second wall step is reinforced concrete, stone and steel, not pure steel (director).** It was a main idea of the old game: material is added to the wall that stands, nothing is torn down. *(How it is raised: decided. See "2026-12-24 (addendum 29) — how walls are raised, build 3 stage 1 reviewed".)*
  - One tile costs 40 steel and 20 stone on top of a stone wall, as much steel as a basic turret, and its health goes from 500 to 2000 *(ops' proposal, approved)*. If play shows that nobody builds it, 30 steel is tried next. *(Refined later the same day: 5 of the 40 go into a step of its own before it. See "2026-12-24 (addendum 24) — the wall track: seven steps of wall, each opened by a material and research".)*
  - The old wall holds until the work is done; damage it has stays; a turret on it stays in place; a row is ordered by dragging, but finishes tile by tile; no work during a raid; no research is needed, only material *(ops' proposal, approved)*. Doors get the same step. *(Changed later the same day: research opens it. See "2026-12-24 (addendum 24) — the wall track: seven steps of wall, each opened by a material and research".)* *(Changed 2026-12-24: a cracked wall comes out whole. See "2026-12-24 (addendum 29) — how walls are raised, build 3 stage 1 reviewed".)*
- **Decided — a breached wall of reinforced concrete keeps its bars (director).** It stays as a wreck, as every wall does, and is raised again for work, plenty of stone and a little steel: 8 steel and 20 stone. A wall that is damaged but not breached costs work only, as before *(Claude's reading: this goes on for both wall steps)*.
  - *Ops' note:* with no steel at all the wreck can be cleared, which gives 25% back under the old rule (10 steel), and a stone wall can be built in its place. No new rule is needed.
- **Decided — the stone wall costs less than ops had proposed (30) (director).** 15 stone *(ops, build 2)*; it was 10. One boulder gives two tiles. A door costs 15 stone and 5 steel *(ops, build 2)*.
  - *Ops' note:* the outside assistant proposed 20 to 25 stone with more stone at the start, and new modules without walls. With 15 neither is needed: a new module with its walls comes to about 375 stone, and the reason for its walls stands (a module nobody can close).
- **Decided — a basic turret costs 40 steel (it was 20), a mortar 80 steel and 6 components (it was 40 and 6) (ops' proposal, approved; build 2,** where the mortar costs 98 steel because there are no components yet).
- **Decided — how the upgrade feels (ops' proposal, approved):** bars rise from the stone, concrete is poured, it sets with a heavy thud. Neighbouring tiles of concrete lose their joint and become one mass. A breached one shows bent bars. No text and no numbers are added. Four looks will be shown to the director. *(Decided later the same day. See "2026-12-24 (addendum 23) — the look of reinforced concrete, start steel, growth by walls and turrets later".)*
- *Ops' note:* raids have to grow with walls that hold longer. That is tuned after the director has played. *(Decided how: walls do not count toward their size; their pace is raised as a whole. See "2026-12-24 (addendum 30) — turrets come from the workbench, a start with one turret, answers on the dark era and raids".)*
- **Decided — research on the web is given to one agent at medium effort that hands back a finished report** with facts and sources, its own estimates kept apart, and a conclusion (director).

## 2026-12-24 (addendum 23) — the look of reinforced concrete, start steel, growth by walls and turrets later

- **Decided — reinforced concrete is a pale block of concrete whose edges are held in thick black iron, with heavy iron shoes at ends and corners (ops' recommendation out of four looks, director).** The concrete becomes rougher and greyer than in the picture shown. Stages of the upgrade: rusty bars, wet dark concrete, set. Damage bares bent bars; a breach leaves rubble and bars. *(Changed later the same day: no iron at the edges. See "2026-12-24 (addendum 26) — walls after the second drafts: clean concrete, plain steel, the restrained last step".)*
  - Not chosen: ribs of rebar over the wall, dragon's teeth, granite framed in concrete.
- **Decided — the start stays at 300 steel with the new prices (ops' recommendation, director).**
  - *Ops' count* with bots that never change what they buy: the first raid is held in 12 of 12 games as before; the first dark era is reached and survived in 13 of 24 instead of 22. With 400 steel it was 11 of 12. If the director finds it too tight, 400 is tried next.
- *Ops, for testing:* a door of reinforced concrete costs the same step as the wall, 40 steel and 20 stone, and has the wall's health. *(Changed 2026-12-25: a door has 70% of the health of a wall of its step. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)* *(Changed 2026-12-25: weak spots and the door with 70% of its wall are withdrawn; a softer pull to the generator and the gate is being measured. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- **Leaning (director), only to be remembered; not before build 3 is done and playing time grows — growth through walls and turrets.** Whenever research opens a method of building, walls can be strengthened again, so that there are more than three or four steps. The same for turrets: sights and other gear are mounted on them as upgrades. *(Decided later the same day for walls. See "2026-12-24 (addendum 24) — the wall track: seven steps of wall, each opened by a material and research".)*
  - Open: how many steps; whether reinforced concrete is then opened by research; whether a turret takes all gear or has few places; prices against the length of a game.
  - *From the outside assistant, not decided:* steps as layers on two bodies (clamps, riveted plates, polymer); a wreck keeps its step and its gear; ordering by dragging and copying the gear of one turret to others.

## 2026-12-24 (addendum 24) — the wall track: seven steps of wall, each opened by a material and research

"Approved" means ops' proposal that the director accepted. All numbers here are *[for testing]*.

- **Decided — walls are a track of their own beside the main builds (2, 3, 4 ...), and it is the only extra track (director).** It covers the steps, the research they need and their looks.
- **Decided — the wall has seven steps (ops' proposal after the outside assistant's list and a study of real methods, approved).** Each is a real method of building or armour, laid over the one before; nothing is torn down. *(Changed later the same day: six steps. See "2026-12-24 (addendum 25) — the wall has six steps, and quiet tops".)*
  1. Granite: stone.
  2. Cramped stone: a thick iron cramp across every joint between two tiles. Stone wall plus 5 steel, health 800, no research. Cheap enough to close a whole ring early. *(Changed later the same day. See "2026-12-24 (addendum 25) — the wall has six steps, and quiet tops".)*
  3. Iron-edged reinforced concrete: 35 steel and 20 stone more, health 2000. The main wall. *(Changed later the same day: no iron at the edges. See "2026-12-24 (addendum 26) — walls after the second drafts: clean concrete, plain steel, the restrained last step".)*
  4. Tensioned fibre concrete: fiberwood and steel. Thick cables are drawn tight along the wall. Cracks do not spread, so it is repaired faster. *(Changed later the same day. See "2026-12-24 (addendum 25) — the wall has six steps, and quiet tops".)*
  5. Rolled steel armour: steel and components. Small claws hardly bite.
  6. Polymer composite armour: polymer and steel. Sloped plates over a black layer; a big monster's blow is halved.
  7. Active wall: steel, components and power. Its root is electric armour, two plates with a charge between them, which has been tested on vehicles. What strikes the wall is hurled back by the discharge; then the wall charges again from the base's power, which it shares with the turrets. Loaded or spent is told by the shape of the plates, not by lamps. *(Changed later the same day. See "2026-12-24 (addendum 25) — the wall has six steps, and quiet tops".)* *(Changed later the same day: small lamps tell it. See "2026-12-24 (addendum 27) — a wall tells its step by its surface".)*
- **Decided — steel up to reinforced concrete stays 40 in all (approved):** 5 for the cramps and 35 for the concrete. The study had advised 30; it is tried if nobody builds it.
- **Decided — reinforced concrete is opened by research, about 16 hours (approved).** This changes "no research is needed" in addendum 22. From step 3 on every step has its research.
- **Decided — demolishing a wall gives back all its steel and none of its stone (approved);** it was half of everything. Reason: a new module turns outer walls into inner ones (18 tiles from two modules to four), and with half lost nobody would strengthen walls and also enlarge the base. It fits the director's rule that the bars are used again.
- **Decided — the order follows the materials (approved):** fiberwood opens step 4, components step 5, polymer step 6, a bigger generator step 7. Build 3 brings steps 1 to 3; the others come after it, together with bigger monsters, a larger income and longer games. The wall's steps are a list in the config, never a fixed number in the code. *(Changed later the same day: components step 4, polymer step 5, a bigger generator step 6. See "2026-12-24 (addendum 25) — the wall has six steps, and quiet tops".)*
- Looks: all seven are being drawn as drafts for the director. *(Redesigned later the same day. See "2026-12-24 (addendum 25) — the wall has six steps, and quiet tops".)*
- Dropped: plain concrete, bitumen armour as a step of its own (its black layer lives on in step 6), a steel box as the last step, reactive armour with blocks that must be put on again.

## 2026-12-24 (addendum 25) — the wall has six steps, and quiet tops

- **Decided — the wall is redesigned after the outside assistant's plan, with six steps (director).** The first drafts of seven steps disappointed the director. This replaces the list of steps in "2026-12-24 (addendum 24) — the wall track: seven steps of wall, each opened by a material and research"; its prices up to reinforced concrete, the research and the refund stay.
  1. Granite: stays as it is.
  2. Stone bound with iron bands: two thin black iron bands run unbroken along both edges of the wall, iron caps only at corners. This replaces the cramps; price, health and "no research" stay (*Claude's reading*). *(Refined later the same day. See "2026-12-24 (addendum 28) — the walls' surfaces approved, build 3 begins".)*
  3. Reinforced concrete: the lightest and calmest step.
  4. Rolled steel armour: cold blue-grey ship plate, its top bent slightly to both sides, one long glint of metal, no bright rivets. *(Changed later the same day: no line. See "2026-12-24 (addendum 26) — walls after the second drafts: clean concrete, plain steel, the restrained last step".)*
  5. Polymer composite armour: dead matt graphite black with one thin band of dark brass or olive along its middle.
  6. Active wall (high-voltage armour): black iron with a conductor of dark copper around its outer edge; when charged, a soft warm amber shows at corners and wide intervals only. No blue light. What it does stays as decided: it throws back what strikes it and charges again from the base's power. *(Look chosen later the same day. See "2026-12-24 (addendum 26) — walls after the second drafts: clean concrete, plain steel, the restrained last step".)* *(Made plainer later the same day. See "2026-12-24 (addendum 27) — a wall tells its step by its surface".)*
- Dropped: tensioned fibre concrete.
- **Decided — rules for the looks of all walls (outside assistant's rules, director):** no pattern repeated on every tile; the top stays quiet; only long lines along the wall; steps differ by warmth, lightness and shine of the material, not by ornaments. Every new drawing shows neighbouring steps side by side on one base.
- *From addendum 24, for testing:* a door goes through the same steps at the same price as the wall. An intact wall gives back all its steel when demolished; the wreck of a breached one, if cleared away, still a quarter, because a breach is meant to hurt (*Claude's reading*).
- *Proposed (ops, not answered yet):* fiberwood goes into step 5 instead, as cloth soaked in polymer and pressed hard, a real material (cotton laminate); armour of steps 5 and 6 only on outer walls if its plates stand out.

## 2026-12-24 (addendum 26) — walls after the second drafts: clean concrete, plain steel, the restrained last step

- **Decided — reinforced concrete is plain, straight, cleanly finished concrete, without the black iron at its edges (director).** This replaces the iron-edged look of "2026-12-24 (addendum 23) — the look of reinforced concrete, start steel, growth by walls and turrets later". Its bars show only while it is built and when it is damaged or breached. *(Refined later the same day. See "2026-12-24 (addendum 28) — the walls' surfaces approved, build 3 begins".)*
- **Decided — rolled steel armour loses the bright line along its middle (director).** What is left is the cold blue-grey plate and its slightly bent top.
- **Decided — the active wall takes the restrained one of two drafts (director):** dark iron with a copper conductor around its edge and small amber lamps at corners. The bolder draft with an outer rampart and great corners is not taken. *(Made plainer later the same day. See "2026-12-24 (addendum 27) — a wall tells its step by its surface".)*
- *Ops, being corrected with the next drawing:* the iron of the active wall reads brown and should be black; the band of the composite armour reads like the centre line of a road; steps 1 and 2 are too close; steps 4 to 6 lose their outline at night; doors get a look per step.

## 2026-12-24 (addendum 27) — a wall tells its step by its surface

- **Decided — the core of the redesign (director):** players see from the texture of a surface and a slight difference in colour how hard a wall is and what has changed. Big fittings, big differences and extra things are not needed.
- **Decided — the last step is true to its model (director):** real armour of this kind is, to the eye, nothing but plates; the picture sent along shows a tank whose sides are covered in plain painted plates. Beyond that the active wall shows only a sign that it is supplied with power.
  - *Claude's reading:* this replaces the copper conductor around the whole edge and the massive corners of addenda 25 and 26; the same restraint holds for all six steps.
- *Clarified:* clean concrete also means no iron shoes and no roughness (addendum 23); whether the active wall is charged is told by its small lamps, not by the position of its plates (addendum 24).
- *Correction (ops):* the shale fields of build 2 do not run dry and plain ground still gives 2 an hour there; both changes belong to build 3.

## 2026-12-24 (addendum 28) — the walls' surfaces approved, build 3 begins

- **Decided — the looks of the six walls are right in their direction (director: "completely better"):** one straight body for all, told apart by surface and a slight difference in colour, doors in the material of their wall.
- **Decided — still to be refined (director):**
  - The side of the wall looks three-dimensional on every step, as it does on granite.
  - Step 2 gets neater, squarer cut stone than step 1 (ops' proposal, approved).
  - Reinforced concrete is not dead matt; some of the texture of concrete stays.
  - *Ops:* the active wall keeps its slight olive tone (shown to the director, no objection).
- **Decided — build 3 starts with its first stage (director).** Ops' order of the four stages, shown to the director before: 1 materials and research (workbench, refinery, research bench); 2 a growing base (generator tier 2, up to four modules, a second rig, shale fields that run dry); 3 defence (wall steps 2 and 3, shockwave launcher, stronger raids); 4 skills and food (skills, potatoes, luxury meals, hospital bed). Stages 2 and 3 wait for the director's word on build 2. *(Changed 2026-12-26: the launcher goes, for now. See addendum 48.)*
  - *Claude's reading:* polymer is not made in build 3, because nothing uses it yet (ops' proposal, shown to the director, no objection).
  - *Claude's choice:* a research project appears in the list only when its result is in the game.

## 2026-12-24 (addendum 29) — how walls are raised, build 3 stage 1 reviewed

- **Decided — raising a wall works like building (ops' recommendation, director):** the player picks the better wall in the build menu and draws over standing walls, one tile or a whole side. *Rejected:* clicking each wall and pressing "raise".
- **Decided — a cracked wall that is raised comes out whole (ops' recommendation, director).** Until the work is done the old wall stands and holds as it did. A raid stops the work, which goes on afterwards with its progress and materials kept, as all building does.
- **Decided — a new module always comes with walls of step 1 (ops' recommendation, director),** so that every extension opens a weaker side: extend or strengthen. *Rejected:* walls of the best step the player has, at a higher price for the module.
  - *Claude's reading:* doors follow the same three rules, since they have the steps and prices of walls.
- **Decided — the first stage of build 3 is put into the new look and given to the director as one play file (director).** It replaces the replay of build 2, whose rules it contains (ops' note).
- *Ops' note — independent review of stage 1:* passed with small fixes, no goods lost, no save or replay fault. Research before the first dark era costs turrets and delays the next module, and no gain in survival is to be seen in the bot runs. An earlier table that seemed to show a loss was not confirmed.
- *Proposed (ops, not answered yet):*
  - The first project is worthwhile before the first dark era, without being a must; to be judged after the director's play.
  - Basic turrets go on being built directly on the wall from steel, although they were decided to be crafted at the workbench; the mortar needs components from it. *(Not taken. See "2026-12-24 (addendum 30) — turrets come from the workbench, a start with one turret, answers on the dark era and raids".)*
  - The bonus of the research room comes in stage 2, with the room to build it. *(Decided. See "2026-12-24 (addendum 30) — turrets come from the workbench, a start with one turret, answers on the dark era and raids".)*

## 2026-12-24 (addendum 30) — turrets come from the workbench, a start with one turret, answers on the dark era and raids

- **Decided — every turret is made at the workbench, the basic one included (director).** This confirms 2026-12-18 and turns down ops' proposal in addendum 29 to go on building it directly from steel.
  - *Claude's handling, for testing:* the player marks the place on the wall as before; the workbench makes the piece for that plan, an otter carries it there and mounts it. Taking a turret off gives the piece back. The mortar works the same way.
- **Decided — how the game starts (director's own idea):** the otters have only their basic guns, there is a firing step at every corner of the base and about one basic turret. From the first day on the player feels pressed to add turrets. The guns of the crew and that one turret have to be enough to hold the first raid.
  - *Claude's reading:* the guns need the combat rack, so it stands there too; the corners are those of the module with the generator; the open side, the goods and everything else of the start stay as they are; "enough" means for a player who has closed the walls.
- **Decided — the dark era is filled with long research and large pieces of crafting (ops' recommendation, director),** the generator's tier 2 (48 hours) and its 12 components first of all. Choices on the road are added only if play shows that this is dull. *(To be looked at again for a longer dark era. See "2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook".)*
- **Decided — losing the first raid stays a defeat (ops' recommendation, director);** one goes back to the save of that dawn. No exception for the first time.
- **Decided — walls do not count toward the size of raids (ops' recommendation, director).** Raids go on growing with the days, the generator, modules and otters; their pace is raised as a whole, so that walls have to be raised in time.
- **Decided — the bonus of the research room comes in stage 2 of build 3 (ops' recommendation, director).**

## 2026-12-24 (addendum 31) — the dark era becomes rare and long, raids farther apart, a far goal, the tutorial as a hook

The director's goal is a game that sells well on Steam. The points below come from a conversation of the director in a separate market research session, brought here by the director. No numbers are set yet.

### The dark era
- **Decided — the ten-day cycle goes; the dark era becomes rarer and longer (director).** Reason: the cycle was made to force the base to move. Rigs, digging for stone and ore, and shale fields that run dry do that now. *(First numbers on trial. See "2026-12-24 (addendum 32) — first numbers for the new rhythm: a raid every four days, the first dark era around day 25 for four days".)*
- **Leaning (director) — it is the milestone of the early and middle game, perhaps even in the role of a boss.**
- **Decided — what swallows the machine is never shown (director).** The game claims to be realistic, so the dark era is to be singular and a cosmic horror.
  - *Claude's reading:* this ends the leaning of 2026-12-22 that a host of monsters nobody can withstand appears; the question put to the director set the two against each other.
- **Decided — signs in the light era (director):** now and then something astronomical happens, a shock wave or a huge shadow. In the first dark era the player is to understand with a shudder what it was. Sounds as if from very far away come later.

### Pace
- **Decided — raids come farther apart (director);** two days are far too short. *(First numbers on trial. See "2026-12-24 (addendum 32) — first numbers for the new rhythm: a raid every four days, the first dark era around day 25 for four days".)*
- **Decided — a game is long, about "semi-RimWorld" (director).** This goes for the time to an ending as well.
- **Decided — the great goal of the early game is to gather what it takes to get through the first dark era, and it is known from the start as a far goal, in the manner of RimWorld (director).** It must not feel like the goal of the moment: the player enjoys growing the base and holding raids several times while slowly getting ready.

### Tutorial and quests
- **Decided — the tutorial is a strong hook (director):** the player sees, and partly plays, the battle and the housekeeping of a finished late-game base, as a reason to go on through the slower beginning. The story: a big base; the front gives way; some stay and resist, some detach two modules and flee; all are scattered; the game begins. *(Changed 2026-12-26: the player does not detach the two modules; the great base breaks apart by itself. See addendum 56.)*
  - The staging of great battles is one of the things the director cares about most: multiple rocket launchers, thermobaric guns, railguns, and beam spells that draw on the capacitors of the base. *(Changed 2026-12-26: the thermobaric gun is given up as a weapon; its blast becomes the impact of the rocket launcher. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)* *(Changed 2026-12-26: the big spell guns use power chips made from left-over power, carried and loaded like ammunition; a fixed capacitor is dropped. See addendum 46.)*
  - *Not said:* whether it moves from "after the MVP" (addendum 18) into the MVP.
- **Leaning (director) — quests in the manner of a storyteller give the early game its goals.** The quest that brings the fourth otter is less random and largely fixed; something at that place, or left after the enemy is beaten, tells of the dark era and how to live through it. The otters under the player's command never speak to the player.

### To be worked out again
*Ops' list:* the day and length of the first dark era, the interval of raids and their size, fuel, tanks and rigs, the day of generator tier 2 (now "right after the first dark era, around days 11–13"), what fills a longer dark era, the line that always counts down to it, the 30 days of the MVP. *(First numbers on trial. See "2026-12-24 (addendum 32) — first numbers for the new rhythm: a raid every four days, the first dark era around day 25 for four days".)*

## 2026-12-24 (addendum 32) — first numbers for the new rhythm: a raid every four days, the first dark era around day 25 for four days

- **Trial — an ordinary raid comes every four days on average (ops' recommendation, accepted by the director),** 3 to 5 days apart *[for testing]*. The first stays on the evening of day 2.
  - *Ops' count, rough:* four days are about 48 minutes at 1×, and at the steel output of the bots about four tiles of reinforced concrete can be raised between two raids, against less than two before.
  - Fewer raids must not simply mean larger ones: how fast their size grows is lowered when the later days are tuned (stage 3 of build 3). *(Answered 2026-12-25, addendum 36.)*
- **Trial — the first dark era comes around day 25 and lasts four days (ops' recommendation, accepted by the director).** That is about five hours at 1×, after five or six raids. *(Noted 2026-12-26: still on trial, and now in the 12th file. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)* *(Changed 2026-12-26: day 29 instead of 25, by one raid more, for testing. See `docs/HANDOUT.md` on the trunk.)* *(Changed 2026-12-26: the first dark era comes on day 29 for testing. See addendum 56.)*
  - *Ops' count, for testing:* four modules running for four days burn about 1,900 shale, about 1,300 as refined fuel. Plain ground does not give that much in the time, so the refinery is needed, and about two shale fields have to be visited.
  - *Claude's reading, shown to the director as part of the same recommendation:* generator tier 2 keeps its days 11–13 and so comes before the first dark era; the goal of the MVP changes from surviving 30 days to getting through the first dark era and seeing the light. *(Corrected. See "2026-12-24 (addendum 33) — a shelled monster and the flame turret come early, into build 3".)*
- **Order (ops' recommendation, accepted):** the next file to play changes only the interval of raids. The dark era moves once stages 2 and 3 of build 3 give the longer light era something to do.
- **Proposed (ops, not answered one by one):**
  - In the dark the headlights now and then show the wrecks of other machines that stopped. Stopping for a moment to take components, or driving past, makes the 30 s of standing credit a real choice. The deeper into the dark, the more often the gaze passes, until the light comes back.
  - The line that counts down to the dark era goes; the far goal stands quietly in the list of goals, and the line appears when the dark is near.
  - At the place where the fourth otter is found, a recorder tells only how to survive, never why.
  - The tutorial is built after the MVP, because it needs the late weapons.

## 2026-12-24 (addendum 33) — a shelled monster and the flame turret come early, into build 3

- **Decided — the shelled monster comes into the game now (director),** ahead of "the first pair after the MVP" (2026-12-22, late night). It belongs to the early game.
- **Trial — the flame turret comes with it as its answer, if it can be made well (director).** If anything about it is doubtful, it waits for the director's tuning.
- The rules are those decided on 2026-12-22 (late night). *Claude's handling, for testing:* shelled monsters come from the second raid on; the flame turret needs the refinery's research and no research of its own; the remaining heat values. *(Changed 2026-12-25: the flame turret needs no research. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)*
- **The dark era stays as it is for now (director);** it is being tuned.
- *Correction to addendum 32 (ops):* the 30 days are the bar of an automatic check, not a goal of the player, and that check stays. "Getting through the first dark era and seeing the light" is a new proposal for the player's goal, not a change.

## 2026-12-25 (addendum 34) — build 3 with shelled monsters played: corner turrets, no stock targets, fronts of machines, a light version

The director played build 3, step 2, with the new look (seed 677727093) on a weak shared PC, lost to the second raid on day 5 and wrote four points. The replay ends in the same world as the record. "Approved" means ops' proposal that the director accepted.

- **Decided — a turret on a corner also sees and shoots into the base (approved).** This changes "Turrets" of 2026-12-19, where a corner turret saw 270° outward only. *Ops' note from the replay:* all four turrets stood on corners. After the wall broke, the three that were left fired no shot, although monsters walked about inside within their range. With the change the same battle ended with 3 monsters left instead of 8; it was still lost.
  - Otters still do not shoot while they walk; after "all inside" that took about four seconds.
- **Decided — machines that make several things start with no stock target (director):** the workbench and the stove make nothing for stock until the player asks for it, so that the player finds the way alone: wants a freezer rack or a mortar, sees the sign for components, clicks it, reads that it is made at the workbench, and orders it there. This replaces 6 components and, from "2026-12-24 (addendum 19)", 6 simple meals as starting targets. *(Changed 2026-12-25: every product is ordered in one of three ways. See "2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7".)* *(Changed 2026-12-26: confirmed: no order at the start stays, with one notice when the stove has nothing to cook. See "2026-12-26 (addendum 43) — the 12th file played: clicks, building on what stands, the otters' guns, food, and the weapons' looks".)*
  - The smelter and the refinery keep their targets (approved): they make one thing, and building one is the order.
  - What a placed plan needs is still made whatever the target is (approved, as before).
  - A click on the sign of a material names where it comes from (director).
- **Decided — a machine has a front (approved).** One tile before the workbench, the research bench, the stove, the smelter and the refinery is where an otter stands to work. It is shown on the floor while the machine is placed or selected, nothing can be built on it, and it turns with the machine. Until now any free side would do and nothing was shown.
- **Decided — the combat rack has no front and no back: all eight places along its two long sides serve (director).** Ops had proposed one side only. *Claude's reading:* the eight places are shown like the front of a machine; some of them may be built on as long as one can be reached, as before.
- **Decided — a mushroom rack costs a little stone and takes a moment to build (approved):** 5 stone and a few seconds *[for testing]*; taking it down gives half back, like other things. It was free only because it used to be a marked floor tile.
- **Decided — a light version of the picture for weak PCs (director):** the visuals may be cut, the way it plays may not, and the game itself does not change for it. The reference notebook stays the measure for the normal picture.
- **Decided — the screen fits a window of half a desktop screen (director):** the bar at the top and the buttons at the bottom show completely there. *(Changed 2026-12-25: main windows are at most 900 px, and the list of goods and the portraits shrink. See "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
- **Open:** how hard the second raid is, see "2026-12-24 (addendum 33)". *(Answered as a trial 2026-12-25, addendum 36.)*

## 2026-12-25 (addendum 35) — the best picture is the goal, lighter ones are choices

- **Decided — the game goes toward its best picture, and that picture is kept whole while it is made faster (director).** The light version exists only so that the director can test on a weak shared PC. Nothing is taken out of the high quality for the sake of the light one.
- **Decided — the goal at the Steam release is that as few people as possible have trouble because of system requirements (director).** The player can choose the graphics quality. Very large battles late in the game may need a graphics card of their own.
- **Decided — how skills are shown: like RimWorld (director, after an outside assistant's advice; the four drawings with filling cells, rings, ladders and stars were rejected).**
  - "No text or figures to explain a rule" (addendum 12) is about the usual screen of play. Windows that the player opens to manage or inspect, such as the work table and an otter's window, show words and numbers plainly. *(Changed 2026-12-25: narrowed to needless explanations of rules over the 3D world. See "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
  - The work table is only for giving out work, the otter's window shows what the otter can do; shooting is not in the table.
  - In the table the marks ★ ○ ▽ ✕ become the numbers 1, 2, 3 and an empty cell; the rule behind them does not change. The otter's level shows in the brightness of the cell's border and a slight difference of its background. Later talents are one or two small flames in the lower right corner.
  - The otter's window gets the tabs "state" and "skills". Skills are eight rows with name, number and a bar over 0–12 on which the limit (6, 9 or 12) is marked.
  - *Claude's reading:* three steps as before, not four as in RimWorld (the advice recommends three and to look at a fourth after play); two tabs rather than one long panel, also as recommended.
- **Decided — the draft of the work table and the otter's window is approved (director, 2026-12-25), after seeing it in the game.** Being corrected on ops' word: the table's background lets the top bar shine through, the steps of brightness lie too close together, and the luxury meal's sign can be taken for the mushroom. *[for testing]* the exact colours, the orange line at the limit, the darker blue of the next level.

## 2026-12-25 (addendum 36) — the look of wall steps 1 to 3 in the game

- **Decided — wall steps 1 to 3 and their doors look as in `docs/art/walls-steps-1-3-b.png` on `claude/build-3-defence` (director).** Step 2 is slightly warmer than granite, so that the two are told apart from afar; the side faces catch a little more light in a night raid; the concrete door has a plain pale frame of the same concrete round a darker field, no iron, no bands.
- **Decided — the generator's tier 2 is the same one-eyed turbine, grown (director).** Four designs that grow in completely different ways are being drawn for the director to choose from.
- **Trial — raids grow more slowly at first, then steadily on (ops' recommendation, accepted by the director).** For a base that stays as it is about 14 / 21 / 27 / 33 / 37 / 42 / 45 monsters on days 2 / 6 / 11 / 15 / 19 / 24 / 28; for a base that grows 14 / 21 / 27 / 36 / 48 / 59 / 68 *[for testing]*. Before: 24 on day 6 and 71 on day 28.
- **Trial — any real preparation holds the second raid (ops' recommendation, accepted by the director).** Whoever adds nothing falls; whoever strengthens the walls or adds two or three turrets holds it in most games, with losses. If too few are held, the next step in line is that shelled monsters come from the third raid on.
- **Trial — within four raids the attack comes once from each side, in a drawn order, then again from the start (ops' recommendation, accepted by the director).** The exact angle stays chance. Nothing is shown or explained.
- **Trial — while "Drive" is in hand, a small shale sign at the edge of the screen points to the nearest field that still holds something (ops' recommendation, accepted by the director).** No number, no text, no distance; it is gone when "Drive" is put down.
- **Trial — until wounds come in build 4 the hospital bed speeds up what patients do in bed today (ops' recommendation, accepted by the director):** recovery a quarter faster in the bed, twice as fast in a closed room with only hospital beds *[for testing]*. Rest cure takes about 10 or 6 hours there instead of 12.

## 2026-12-25 (addendum 37) — notes of the director while playing build 3, light versions 3 to 7

- **Decided — while the game is paused nothing moves, whatever is ordered (director).** An order given in the pause takes effect at once and not one tick passes. This replaces the old rule that the game moves on by one tick for each order.
- **Decided — plans may wait for each other (director).** A turret can be planned on a wall that is not built yet; something can be built where a thing stands that has been ordered to be moved away. The otters do one after the other by themselves. *Claude's reading, for testing:* the same holds for what is ordered to be taken down; materials are made in advance but carried only when the place is ready; a plan goes when the order it waits for is cancelled; two things cannot swap places.
- **Decided — the bed is made of stone, in price and in look (director):** a right-angled frame of stone instead of the streamlined steel one. 20 stone instead of 10 steel *[for testing]*. *Claude's reading:* the hospital bed stays the steel field cot.
- **Decided — the generator's tier 2 is design C, a second stage on the same shaft; tier 3 will be A and C together (director),** the great eye with its heavy ring and the second stage with steam pipes, drums and copper. From four designs, `docs/art/heart2-four-designs.html` on `claude/build-3-heart2`. Tier 3 itself stays after the first release; only its drawing is made now. *(Changed 2026-12-26: leaning: the generator does not end at tier 3; up to six tiers are thought of. See addendum 56.)*
- **Decided — a wall is raised by clicking it, too (director).** Going from step 1 to step 2 does not tear it down; the window of a standing wall offers the next step. *Claude's reading:* the same for doors and from step 2 to step 3; drawing over a line of walls stays for many at once.
- **Decided — the smelter costs stone and ore, never steel (director).** A player who had fallen below 30 steel without a smelter could never make steel again. 30 stone and 20 ore instead of 30 steel *[for testing]*.
- **Decided — the material rack becomes a stone bin (ops' recommendation, approved by the director).** 10 stone instead of 5 steel *[for testing]*; a low square bin of granite slabs with a dark inside and a thick pale rim, so that it stands out from the floor. Two drawings, open and with a stone lid, are being made for the director. This replaces the dark slate blue case of 2026-12-24. The freezer rack stays a steel machine with 10 steel and 1 component.
- **Decided — plans are cancelled by sweeping over them (ops' proposal, approved by the director).** Pressing the right button on a plan and dragging cancels every plan of the same kind on the way; the first one decides the kind. The "take down" tool does the same with the left button: begun on a plan it only cancels like plans, begun on a standing thing it only orders like things to be taken down. One "undo" brings the whole sweep back. Started on bare ground, the drag moves the view as before.
- **Decided — digging stone becomes quicker and simpler (director).** 60 stone an hour for an otter instead of 30 *[for testing]*. Selecting a rock with a click and then pressing "Dig" stays as it is (director, asked again). *Claude's reading:* this is the answer to ops' question about more stone at the start, which stays at 400.
- **Decided — a new plan takes the place of what was there (director).** Building where another plan lies no longer answers "something else is here"; the newer plan counts. *Claude's reading, told to the director:* a thing that already stands is taken down first and stays in use until the goods for the new one are aboard; the generator, the rig and the outer walls are never replaced this way. *(Changed 2026-12-26: only a plan not yet built gives way to a newer plan; nothing is built over what stands finished, only walls and doors are the exception. See "2026-12-26 (addendum 43) — the 12th file played: clicks, building on what stands, the otters' guns, food, and the weapons' looks".)*
- **Decided — the door of the starting base sits in the middle of the right-hand wall (director),** no longer in the middle of the lower wall.
- *Claude's choice after the director's note, told to the director [for testing]:* the price on a card is red only when the goods are really not aboard; when they are, but older plans have a claim on them, it is yellow and the card stays bright. The director had read the red as a fault, with 400 stone in the bar and most of it promised to a row of walls.
- **Decided — the left button selects, the right button gives orders (director, after ops' research into RimWorld, FTL, StarCraft II and others).** An otter called to arms is sent with a right click, no longer with a left one; the order goes out as the button goes down, another click redirects it, and the otter stays selected. A right click does one thing only, in this order: it calls off a tool or an aim; with an otter selected it is an order (armed: go there; at work: do this first); with nothing selected it cancels a plan, wipes plans or closes a window, as before.
  - Exceptions to older rules, each only while an otter is selected (approved with it): with an armed one a right drag does not move the view, so that no order is lost to a slip of the hand; a right click no longer deselects (ESC, the cross or a left click outside the base does); a left click on bare floor does nothing.
  - Later, not now: selecting several otters with a box. *(Changed 2026-12-25: box selection comes now. See "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
- **Fault found by the director — otters stood idle in working hours though a vein was marked.** Nobody went out while the racks had no room for a full load, a rule of Claude's own that the screen never mentioned. An order to dig is now carried out, and what the racks cannot take lies on the floor, as decided on 2026-12-22. Only when the floor is full too does digging stop, with a yellow line at the edge of the screen that says so.
- **Decided — the stove costs far less steel (director).** 20 stone and 10 steel instead of 36 steel *[for testing]*, the same as the workbench and the research bench.
- **Decided — the material rack and the bed keep their present shape; only the material becomes stone (director, after seeing drawings of an open bin, a lidded bin and a bed of slabs).** The rack keeps its lid; it and the freezer rack should differ in colour and texture alone. The bed stays a skeleton that shows its bars, with right angles instead of round pipes. The stone is matt and rough like the stone wall, not clean and shiny like iron. This replaces "a low square bin of granite slabs" above.
- **Decided — in a fight, thin health bars show over the few walls that will fall first (director's wish; ops' recommendation accepted, for testing).** Three at most, no numbers or words. The order is time until breach: health left against how fast it is falling now, so a worn wall nobody hits is left out and a half-whole wall under a crowd is shown. Neighbours hit together share one bar, so another side that is giving way is seen too. A bar stays a few seconds, then fades once the blows stop; it goes from yellow to red like that of an otter.
  - While Alt is held, every damaged wall shows its bar, after a raid too.
  - A wall about to fall outside the picture puts a small red piece of wall at that edge of the screen.
  - *Claude's reading:* doors and a mounted turret's wall count as walls; turrets get no bar of their own.
- **Fault found by the director — a mortar and a refinery planned together, and nobody built either.** Each could be built with what was aboard, both together could not (steel 117 of 120, components 6 of 8), and each held what the other waited for. Cancelling the refinery set the mortar going. *Ops' note from the replay (6th file, seed 663856526):* the mortar was already being made; when its otter left for a moment, the refinery took 40 of its 80 steel out of the workbench, and both stood still for about ten hours. *Claude's handling (for testing):* plans are finished one at a time, the one placed first before the later one; a later plan gives back what an earlier one needs. *(Changed 2026-12-25: plans are a queue, what was ordered first gets the goods first; a plan that can be finished at once no longer goes ahead. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- **Decided — the flame turret becomes a cheap turret of the early game (director).** Against shelled monsters it is next to indispensable, but its price kept the director from having half as many as basic turrets. Price and research go down, its damage goes down, its reach grows a little, so that two basic turrets to one flame turret cover raids from four sides fairly well from early on. *(Changed 2026-12-25: the flame turret is a turret of the second tier that softens rather than kills. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
  - *[for testing]:* 30 steel, no components and no refined fuel; no research; range 6 instead of 4; burning costs 8 health a second instead of 20; it softens shells as before; power 50 as before, so four basic and two flame turrets use exactly the 500 of the first generator. *(Changed 2026-12-25: range 7. See "2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly".)* *(Changed 2026-12-25: the flame turret costs 30 steel, 1 component and 20 refined fuel; it opens with the refinery's research (Claude's reading); it softens, with 3 s of fire and 3 s of rest, burning 1 a second, and it heats and cools differently. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
  - This replaces "chemfuel is spent only to build it" and the range of 4 tiles of 2026-12-22, and the need for the refinery's research of addendum 33.
- **Decided — the flame turret is the answer to shells; equipment for otters is put off to later (director).** When it comes, a flamethrower is not standard gear: it is made at the gear rack for steel and shale and carried by one or two otters to cover a weak side (outside assistant's advice, which the director passed on as the answer).
- **Decided — what a machine makes is ordered in one of three ways, as in RimWorld (director):** so many times; until there are so many; without end. A stock target makes no sense for basic turrets, mortars, flame turrets and components. *(Changed 2026-12-25: the three ways are chosen in one line for each order. See "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
  - *Claude's reading, for testing:* all three can be chosen for every product; turrets and components start on "so many times" at 0, what is used up from store (steel, meals, refined fuel) on "until there are so many". What a plan waits for is still made without an order and does not count down the number.
- **Decided — a click on the rig shows the exact place it pumps from (director).** *[for testing]:* the one tile before it is marked on the ground, orange on a shale field and grey on plain ground; its window says which of the two and how much an hour; nearby the tiles that count as field are outlined. *Ops' note:* until now a field counted when any part of the machine touched it, which nobody could see; now only that one tile counts, as decided for several rigs.

## 2026-12-25 (addendum 38) — light version 7 played to day 15: flame turrets, weak spots, iron lodes, power shown truly
- **Observation (director, 6th and 7th file) — steel is the tightest thing in the game and has become what keeps the base moving; fuel is not tight,** a visit to a shale field now and then is enough.
  - *Ops' count from the director's record (seed 663856526, day 1 to 10):* 467 ore dug, 223 steel made, about 28 a day from the day the smelter stood. Otters had nothing to do for 6 to 23 of their 36 working hours a day.
- **Decided — great iron lodes lie here and there on the ground (ops' proposal, "a must" for the director):** a rare, rich place whose find is a thrill and a reason to drive there, against or instead of a shale field.
  - *[for testing]:* one in about 110 × 110 tiles, 16 to 24 tiles in a bent band, 700 to 1,000 ore, dug at 25 an hour instead of 15; while "Drive" is in hand a small iron sign at the edge of the screen points to the nearest, as for shale. The small veins stay.
- **Decided — shale fields get an irregular outline (director; "not very important").**
- **Decided — what goes into a rack can be chosen for each single rack, not only for all that stand together (director).** Stone had filled the racks and kept out the ore that was needed.
- **Confirmed (director) — turrets are not moved during a raid,** from the alarm on; otherwise every raid would begin with carrying all turrets to its side. *Ops' note:* the game has worked this way since build 1; the line of 2026-12-19 "Moving turrets during combat is allowed" is out of date and gets a note.
- **Decided — the flame turret must reach further (director: "far too small").** *[for testing]:* 7 tiles instead of the 6 of addendum 37; the basic turret has 10. *Ops' count* for the start base of two modules, tiles outside the wall within reach, out of 54: two turrets at opposite corners 16 at range 4, 24 at 6, 28 at 7; four corners 32, 42 and 46. *(Changed 2026-12-26: it picks its target within 7 tiles, but its heat reaches 9 to 10 tiles (10 for testing). See "2026-12-26 (addendum 45) — reach of the flame turret, crops, the power card, and fuel before the dark".)*
- **Leaning (director) — the flame turret gains value in three ways:** cheaper to build, a longer reach, and monsters that gather at a weak spot one can foresee, for instance a door with somewhat less health than a wall. This would change "a door has the same health as a wall" and "outside monsters strike the nearest wall". *(Changed 2026-12-25: weak spots and the door with 70% of its wall are withdrawn; a softer pull to the generator and the gate is being measured. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- **Decided — monsters go for a weak spot close by, whatever it is (director; ops' recommendation instead of doors alone):** a door, a wall left at a lower step, a cracked wall. A raid can come from a side without a door; there one low wall becomes the bait. *(Changed 2026-12-25: weak spots and the door with 70% of its wall are withdrawn; a softer pull to the generator and the gate is being measured. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
  - *[for testing]:* close by = at most 8 tiles further than the place it would take today; among those it takes what is reached and broken soonest; a door has 70% of the health of a wall of its step (350 instead of 500). When the spot is full the rest spread to the walls beside it, as before. *(Changed 2026-12-25: weak spots and the door with 70% of its wall are withdrawn; a softer pull to the generator and the gate is being measured. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
  - This replaces "a door has the same health as a wall" (2026-12-19) and refines "outside monsters strike the nearest wall" (2026-12-20). *(Changed 2026-12-25: weak spots and the door with 70% of its wall are withdrawn; a softer pull to the generator and the gate is being measured. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- **Decided — a thing is moved only by clicking it and pressing "Move" (director).** Dragging no longer picks things up; it moves the view, also when it begins on a thing.
- **Fault found by the director — turrets beside the monsters stood dark for want of power while mortars far away fired.** *Ops' note, shown again in a test:* the rule says the turret whose target is nearest a wall goes first; for a mortar the tile its shell lands on was measured, which is often the wall itself, so it always won. Two mortars took 360 of the 375 left for firing.
  - *Ops' handling, for testing:* a mortar is measured by the monster its shell would hit. When targets are equally near, the turret goes first that does the most damage for its power, so the flame turret before all, a mortar only against a crowd.
- **Decided — while the base drives by the player's order, the view stays where it is (director);** the machine rolls across the screen. *Claude's reading, for testing:* in the dark era, where it drives without an end, the view follows it as before; C brings it back.
- **Decided — power is shown truly, by shape alone (ops' recommendation, accepted by the director after turrets were built that could not fire).** While a turret is being placed, the turrets that would fire at the same place light up and those without power for it are red; the bar counts what each draws in firing, and what does not fit sticks out in red. During a raid a slim bar stands at the lever: used, and lacking in red. This changes "shown only while a turret is being placed" of 2026-12-23.
- **Observation (director) — without the generator's next tier there is nothing left to grow into after about 15 days** of build 3, light version 7; the weak PC lowered the speed from 6x to 3x. *Ops' note:* the drop comes from a limit that counts the time of one picture, not the share; it is being mended.
- **Decided — the lode's look is the first of three drafts (director),** `docs/art/iron-lode.png` on `claude/build-3-grow`: leaning slabs of ore, rust red and dark steel. Dug tiles leave a trench. **There is none at the start (director).** *Claude's reading, for testing:* at least 35 tiles away, out of the otters' reach from there, so that the first is always one to drive to.

## 2026-12-25 (addendum 39) — the baseline for the whole screen

The director worked out this baseline with an outside assistant and passed it on as decided, to be tried in play at once. Points marked otherwise are ops'.

### Principles

- **Decided — what "no text or figures" covers (director):** only needless explanations of rules laid over the 3D world. The standing display (day, clock, goods, alarms) and every window or inspector the player opens use words, figures and bars as usual. This narrows addendum 12 of 2026-12-23 further than addendum 35 did.
- **Decided — no new shapes invented, no rows of drafts for the screen (director).** This one baseline is built straight away and tried in play. Since the game may still change, the screen stays a clean prototype that is easy to change, without polish.
- **Decided — half a desktop screen (director):** main windows are at most 900 px wide; at 960 px the list of goods starts folded or narrow and the bar of portraits shrinks by itself, so that nothing is cut off. *Ops' note:* the director's own half window is 838 px wide, so that is the narrowest width to hold; windows are then as wide as the page allows.
- **Decided — one function, one entrance (director).** What belongs to a facility (workbench, stove, refinery, gear rack, lever, racks) is done by clicking that thing in the world, and has no second button in the bar at the bottom.

### The frame: RimWorld's four corners and a small bar

- **Decided (director):**
  - Top middle: the bar of otters, always there, as in RimWorld: face, name, weapon and a thin mood bar for each. Click selects, double click moves the view there. It shrinks at 960 px or with eight otters.
  - Top left: the list of goods, upright, folding.
  - Top right to middle: letters for single events, closed by hand; below them the list of alarms for lasting states.
  - Bottom right: day, clock and speeds, and three overlay switches: room bonuses; power and turret sight; where nothing can be placed or moved. Hovering names them and their key. Taking a tool for building in hand turns the fitting overlay on by itself, putting it down turns it off.
  - Bottom: only Build, Work table, Research, Menu (Esc).
- *Ops, for testing, for what the baseline does not place:* dig, take down, repair, auto rebuild and undo go into the "Orders" drawer of Build and keep their keys; days of food head the list of goods; the time to the dark era and the hours of fuel stand with the clock; "all to the steps" and "all inside" appear only during a raid.
- *Ops, for testing:* the lever and "Drive" stay where they are in the first version, because the switchboard the baseline names is not a thing in the game yet. *(Changed 2026-12-25: the lever and "Drive" go into the generator's card, which takes the place of the switchboard. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*
- *Proposed (ops, not answered yet):* the generator carries the lever and "Drive", so that no new thing is needed; the keys stay, and a click on the alarm of a raid moves the view there. *(Changed 2026-12-25: answered: the generator carries them, in a card opened by a click. See "2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter".)*

### Inspectors: bottom left, without a pause, with action buttons at the right

- **Decided — an otter (director):** the card shows name, what it does, and three thin bars for mood, fullness and tiredness without opening a tab. Tabs: needs (mood, where it is going, its causes with the time left); skills (eight rows as in addendum 35); health with progress bars for wounds, bleeding and healing (build 4). No tab for belongings or relations. Action buttons: arm, activity, food, shift.
- **Decided — machines and racks (director):** one click opens the card with the orders, or with the goods a rack takes, straight away; no tabs and no second window. The top line says state, power and why it stands still, and a small sign over the machine in the world says that it does.
  - One line for each order: sign, name, − amount +, without end, pause. The list for adding shows signs and what is needed and there.
  - Racks: tick boxes, "all" and "none", together for racks that touch.
  - *Claude's reading:* the three ways of ordering of addendum 37 (so many times, until there are so many, without end) stay and are chosen in that line; choosing for a single rack, addendum 38, stays beside "all that touch".
- **Decided — the gear rack (director):** a window in the middle with a row for each otter (portrait, name, shooting level, what it carries) and the spare gear below, to exchange and take apart. *Ops' note:* there is only one kind of gear so far, so this comes when there is something to choose.
- **Decided — the research bench (director):** an ordinary card, and one button that opens the research window, the same as the one from the bar.

### Main windows and handling

- **Decided — the work table (director):** as in addendum 35, in the middle, at most 900 px, pauses the game. Eight columns, care, cooking, building, growing, mining, crafting, hauling, research, without shooting, then shift, activity and food. New: 1 bright green, 2 bright yellow or white, 3 dull grey; the mouse wheel changes a cell too; row and column light up under the mouse; holding Shift shows the skill figures in all cells; one line on hovering (level, speed, limit). Hauling has a neutral border. The flames of talents come in build 4.
- **Decided — the research window (director):** one tree in the middle with time, lines from what must come first, signs of what it opens, chosen with one click.
- **Decided — building (director):** four or five drawers at the bottom left (Orders, Defence, Production, Living, Expansion). Raising walls by drawing over them stays. New: a button "build another" on a thing that stands.
- **Decided — combat (director):** the lever is switched by a click in the world, at once, without an otter walking there. Several otters are selected by dragging a box and sent one by one with the right button; they do not line up by themselves; the reach of the selected ones is shown. This brings forward the box selection that addendum 37 left for later.
- **Decided — the start screen (director; build 4, choosing three otters):** three cards side by side with job, age and the eight rows; each can be locked, one button draws the others anew.
- **Order (director):** first the work table, the otter's inspector, the one-click inspectors for machines and racks, and the frame for half a screen. *Ops' decision, asked for by the director:* it goes into the merged build 3, which follows light version 8; light version 8 does not wait for it.

## 2026-12-25 (addendum 40) — the generator at the centre, one trunk, softening flames, the gate, wounds, the fourth otter
- **Decided — what decides over the base is done at the generator (director):** switching power to combat, and things of that kind, belong to the generator, which stands in the middle of the base. A click on it opens the card with them. This takes the place of the switchboard named in addendum 39 and answers ops' proposal there. *Claude's reading:* the lever, "Drive", the fuel, the power and later the raising to the next tier are in that card; the keys stay; a click on the alarm of a raid moves the view to the generator and opens the card.
- **Leaning (director) — if an "overload" of the generator or the like is added later, it goes into the same card.** Whether there is one is not decided.
- **Decided — balance is measured with the game's own rules, in three layers (director, after reviews by ops and an outside assistant):** an arena that starts at the alarm with a chosen base; bots that play whole games; a comparison of a person's record with the bots on the same map. The director had thought of a much simplified battle for speed; it is not built, because one raid takes about half a second in the real rules and a second set of rules would lead to wrong numbers.
- **Decided — bots are few: a novice, a standard and an exploiter, one policy with different numbers (director's wish for three or four kinds, the form from the reviews).** Records of the director are compared with them each time; the bots' numbers are changed by hand at milestones, not automatically.
  - *Ops' count, one game (seed 663856526, light version 7):* the director lived to day 15 with no otter down in four raids; bots that put everything into turrets also lived, with one or two down; the all-round bot died on day 15 with more turrets. Bots on the light branch stood still from day 2 on because of a fault, so whole-game figures from that branch after 2026-12-25 are void.
- **Decided — checks of the screen are made faster (director):** clicking and layout without drawing the picture, fixed scenes with one sheet of before and after, the full walk once for each file handed out.
- *(light version 8, 882eac5) [for testing]:* the flame turret burns for 3 a second instead of 20, because from 4 on it held every raid alone.
- **Observation (director) — when to pull the lever is a choice, not a matter of reaction.** Whoever is ready goes on working after the alarm and pulls it late, which gains work; a novice pulls it at once. The bots follow this.
- **Decided — the material rack of stone is right as it is (director),** `docs/art/stone-rack-case.png` on `claude/build-3-play-notes`.
- **Decided — the bed is the one built of stone bars (the drawing "stone 4"), with two corrections (director):** the bars at the head must be seen to stand upright, as the rail of the steel bed is; and no stone frame may be left over around the mattress. *(taken back the same day, see "the bed stays as it is" below)*
- **Decided — the flame turret is a turret of the second tier and costs 30 steel, 1 component and 20 refined fuel (director, after seeing it for 30 steel alone in light version 8).** This changes "30 steel, no research" of addendum 38. A turret that is meant to stand beside every two basic ones has to cost about twice as much as one of them. *Claude's reading:* it opens with the refinery's research, as before; the generator's tier has nothing to do with it. Range 7 stays. *(Changed 2026-12-26: it picks its target within 7 tiles, but its heat reaches 9 to 10 tiles (10 for testing). See "2026-12-26 (addendum 45) — reach of the flame turret, crops, the power card, and fuel before the dark".)*
- **Idea for later (director), not decided — less housekeeping and turrets that must be supplied with ammunition or fuel.** A flame turret could then be built with refined fuel and fire with shale. The director doubts whether the otters' mood has a real effect on battle today. Until then turrets need no ammunition, as decided on 2026-12-20. *(Changed 2026-12-26: turrets will use ammunition; it is tried after the 15th file. See addenda 46 to 48.)*
- **Decided — plans are a queue: what was ordered first gets the goods first (director).** "If the first thing I ordered keeps waiting while smaller things get built, it drives one mad." A plan at the head keeps what is aboard and what comes in, also when it cannot be finished yet; later plans get only what those before them do not need. This replaces ops' handling of 2026-12-25 in addendum 37, by which a plan that could be finished at once went ahead of one that could not.
  - *Claude's reading:* it is counted item by item, so a stone wall goes up while a mortar waits for steel. What an otter is told to do by hand, and repairs, stay ahead of the queue. Work follows the same order; a row of walls drawn in one stroke is one order, and within it the nearest comes first.
  - *Claude's handling:* one exception. When a plan lacks something whose machine is itself only planned (components and the workbench, steel and the smelter), that machine comes just before it, or both would wait for ever.
- *Fault found by the director in light version 8:* the computer kept up worse than in version 7. While plans were waiting the rules cost three times as much (0.89 against 0.30 ms a tick on the first half day), because the order of the plans was counted again for every machine and item.
- *Measured (stage 2, d754781), few games each:* a great iron lode holds 720 to 1,080 ore and is dug out in two to three days of a game's first week; steel smelted by the evening of day 8 rises from about 220 to 333 with one smelter and 402 with two, the middle of five seeds. The next lode is about 71 tiles from the last one. No lode lies within 35 tiles of the start; the nearest is 53 tiles away in the middle of 200 maps, 88 at worst (ecd289a). With a lode the smelter becomes the bottleneck.
- **Decided — the generator's card shows how the power is shared out (director):** in peace among the things at home, in a fight among the turrets. *Ops' form, for testing:* two bars one above the other, each as long as the output, with a row per kind under them; the one that holds now is bright. Home: engine, freezer racks, light over crops, machines, the rest free, in the order in which the rules give it. Fight: standby of all turrets, then those that fire; in peace it shows what it would take if all fired at once. What lacks power is red; pointing at a row lights up those things on the base.
- **Decided — one trunk (director):** all work of build 3 comes together in one branch, and every file the director plays is made from it. Urgent faults are mended and handed out at once, all else in two bundles a day. Reason: a turret on a planned wall was missing from light version 8, because it had been built on another branch. Each file comes with a list of what is new, which numbers changed and what the director has asked for that is not in it yet; its cost in computing is compared with the file before.
- **Decided — two large independent pieces start now (director's wish, chosen by ops):** the high picture made faster without a visible difference, and the start screen on which three otters are chosen (first piece of build 4). The look of the great late weapons waits until the merged file has been played (director). *(changed later the same day: it starts at once)*
- **Decided — both power blocks of the generator's card have exactly the same form, told apart by colour alone, and show what each element draws in blocks (director, after seeing the first card, 501d9cf).** *Claude's reading:* one block for each single thing, as wide as its draw; a row per kind with count, the draw of one and the draw of all; the same scale and the same mark for the generator's output in both; what lacks power is red in both. This takes the place of ops' form above (colours per kind at home, a hatched part for standby). *(Changed 2026-12-26: standby and firing are told apart again since addendum 45, by shade only. See "2026-12-26 (addendum 45) — reach of the flame turret, crops, the power card, and fuel before the dark".)*
- **Decided — drawing the otters anew changes their names and their markings too (director, 2026-12-25; build 4, start screen).** About 30 names; the shade of the fur, the light patches and one small mark vary; the scarf's colour stays with the place. The list of names and the looks go to the director before they enter the game. *Ops' proposal, approved.*
- **Trial — how the work is done (outside review of the workflow, checked by ops; the director asked ops to start what holds, 2026-12-25).**
  - Tools (layout check, tick cost, fight arena) go into the trunk before game branches. The trunk gets an outside check on GitHub; single work branches do not.
  - The keeper of the trunk alone gives the save version. After every merge the config records of both parents are compared with the result.
  - The record file also carries how the game ran on the player's machine, beside the commands, without personal data.
  - Approved looks are guarded by drawing the older and the newer commit on the same machine and comparing per object.
  - After build-3-screen is in: the largest shared files are split by domain, one command for the balance report, a status map made by a script.
  - After the merged file is played and reviewed the trunk goes to main. Old branches are kept.
  - Not taken over: a hash of the state's shape instead of a save version; files for the director as downloads from GitHub; deleting old branches; fixed goals of 25 seconds and 3 minutes before anything was measured.
- **Decided — monsters go for a near weak spot, in a mild form (director, 2026-12-25, after the measurements; ops had advised to leave the rule out for now).** Weak is a door or a wall of a lower step than its neighbours, within 8 tiles; a crack no longer counts (*changes the director's earlier words, put to the director and accepted*); at most 4 monsters choose the same spot; a door has 85% of its wall instead of 70%. Measured (4 basic turrets, 30 monsters, 100 battles): held 68% with a door against 69% without the rule, and the same 93% in a base without a door; 68 to 77 of 100 monsters go first to the door against 56 to 57. *Numbers for testing.* The harsh form (door 70%, no limit) held 4% and is not used. *(withdrawn the same day, see "neither weak spots nor a letter")*
  - *(after a second outside review, checked in the code)* The light quality, which the director plays, gets a test of its own; prices in balance reports count steel, shale, otter time and power; src/ui/words.ts and this document are the first to be split. Every invariant stays checked at every step.
- **Decided — the staging of the late weapons starts now, beside the merged file (director, 2026-12-25; earlier the same day it was to wait for that file):** multiple rocket launcher, thermobaric gun, railgun, and the white beam that sweeps the ground, on the firing range only. *[Claude, for testing]* three forms of each in the first round, shown as a page to try and as clips. None enters the game before the director has chosen and the build that needs it has come. *(Changed 2026-12-26: the thermobaric gun is given up as a weapon; its blast becomes the impact of the rocket launcher; the beam does not travel in an arc or a sweep; it plunges into one round place that stands still for about 5 seconds. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)*
- **Director's reason for weak spots (2026-12-25):** when wanting to build a flame turret, there was no telling where to put it. The rule is judged by whether a player can know beforehand where monsters strike. *Ops' note:* the mild form cost a base with one door about 20 points in a stress test (94% to 73%), not the 1 point told before; it stays out of the trunk until the director has seen a new table. *Ops' leaning:* only doors count.
- **Decided — the next file has the generator's upgrade (director):** the director had already filled the largest base that tier 1 can power. Tier 2 in its chosen look (design C) is in the merged trunk: 48 hours of research, 60 steel, 12 components, output 500 to 900, modules 2 to 4.
- Trial *[Claude, for testing]* — in the strict line of plans, a plan that cannot be worked on while the machine drives (a module, for instance) lends its goods and leaves the line until the machine is anchored again; then it takes its old place. *Reason:* the independent review found that a module ordered before a drive held back every bed behind it.
- **Independent review of the merged trunk (632ebd3), 2026-12-25:** no crash, no lost feature, no number lost over 93 merges. One change needed before main, the black picture at each change of resolution in the light quality; mended in e66e47e, the file given to the director the same day (ninth file).
- *Ops' measurement (2026-12-25):* no form of weak spots tells a player where to put a flame turret: beside the door it does 7 to 8% of all damage, elsewhere 5 to 10%. The side of the raid does: on that side two flames do 30% of the damage, on the opposite side 1%; against 58 monsters the base held 74% and 44%. Moving a flame turret takes 11 to 21 s and costs nothing.
- **Proposed by ops — instead of weak spots, the side of the next raid is known a day ahead,** so that turrets can be moved in peace. *(turned down by the director the same day)*
- *Ops' correction (same day):* at today's raid sizes, two flames at opposite corners hold as well as two moved to the raid's side each time (99 to 100% up to day 16, day 20 within chance); moving saves 0.3 to 1.8 walls a raid. Flames can even be moved after the alarm, before the lever: 21 to 22 s, the first monster at a wall after 31 to 34 s. So a day's warning gives calm and planning, not a new possibility. Time of the next raid is fixed 3 to 5 days ahead already; the side is, except for the first of every four raids.
- **Three ways of ordering are built** (`claude/build-3-order-ways`, comes with the new screen). *[Claude, for testing]*: the workbench first makes what planned things need, then the orders in the order they were given, one piece at a time each; "without end" comes last and makes what there is least of; goods that an earlier order still lacks are not used by a later one, except for what becomes part of the earlier one; plans never use up a count; charges for the launcher are kept "until there are so many", 0 at first; crops have automatic / until / without end, since a count does not fit them.
- **Decided — the flame turret does not kill, it softens (director, 2026-12-25).** "It was never a damage turret; it exists to soften by heat, above all shelled enemies." Its damage is cut massively, and the damage structure is designed anew before it goes in. *Ops' finding:* already cut from 20 to 3 a second, twelve flames for the price of ten basic turrets still held everything, because burning is counted for every monster in the cone.
- **Decided — neither weak spots nor a letter a day ahead (director: "half-baked").** This withdraws the weak spots of addendum 38 and the mild form accepted earlier today. How a player can foresee the side and the stretch of wall is tuned along the outside assistant's advice, for a later version.
- **Leaning (outside assistant's advice, brought by the director; being measured) — monsters are drawn to what makes the signal,** the heart generator and perhaps a working derrick: they come from any side, but gather softly at the 6 to 8 tiles of hull across from it. *(Changed 2026-12-26: it was decided that the pull goes into the game, but it is switched off in the 12th file; a form that draws only on longer sides is being tried. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)* *(Changed 2026-12-26: the new form is decided, on trial: monsters draw together only on a side longer than one module; on a side of one module nothing changes. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)*
- **Leaning (director) — the pull to the generator, and with it the gate.** The director likes monsters being drawn softly to the generator, wants a good measure of chance to stay, and adds: as in a siege, the main thrust goes for the gate. A door has 90 to 95% of the health of a wall of its step, and the chance of being chosen leans softly to doors and to weaker outer walls. *(Changed 2026-12-26: it was decided that the pull goes into the game, but it is switched off in the 12th file; a form that draws only on longer sides is being tried. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)* *(Changed 2026-12-26: the new form is decided, on trial: monsters draw together only on a side longer than one module; on a side of one module nothing changes. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)*
  - *Ops' handling, being measured, nothing in the game yet:* one lottery for each monster among the hull tiles near its arrival: every tile has a ticket, more near the generator's axis, more for a door (by being a door, not by its health), some for a wall of a lower step than its side; no tile above about 15%; never round a corner to another side. *Ops' count in a plain model:* the assistant's weights would hardly show (the best 7 of 18 tiles get 45% of the strikes, 41% without any rule), so the rule is set by the share wanted (50, 60 or 70%), not by weights.
- **Decided — about six of ten monsters of a side gather at its main stretch, the other four strike elsewhere (director).** It goes into the game after the director has seen the pictures and what it costs in raids held. *(Changed 2026-12-26: it was decided that the pull goes into the game, but it is switched off in the 12th file; a form that draws only on longer sides is being tried. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)* *(Changed 2026-12-26: the new form is decided, on trial: monsters draw together only on a side longer than one module; on a side of one module nothing changes. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)*
- *Ops' measurement (160 bot games):* the generator's second tier stays at 48 hours of research. Usual order (refinery first): ready on day 10; researched first from day 2: day 9 with one researcher, day 8 with two. The third raid (day 11 or 12) is where tier 1 runs out of power (4 of 10 turrets dark); with 48 hours 17 of 20 games have tier 2 before it, with 72 hours 1 of 20. After the research the 12 components hold it up for about two days.
- **Decided — the flame turret (director, 2026-12-25, for testing; replaces ops' own design of the same hour):** the turret of before with burning cut from 3 to 1 health a second, and it no longer burns without a break: with an enemy in range it burns for 3 seconds and rests for 3. Cone, heating, cooling, range and power stay. *(numbers replaced by "the last form" below)* *Ops' readings:* a turret without a target recovers; while resting it keeps its place in the power.
- *Ops' note:* the three simulated people stand (18 games each, to day 15): novice 5 alive, standard 14, exploiter 14; the standard is still weaker than the director (otters make 26% of its kills, the director's 37 to 48%).
- **Start screen of build 4 is built** (`claude/build-4-start`, not in the trunk): three cards, a lock on each, draw the others anew; name, fur, patch, mark, job, age, skills change, the scarf stays with the place. 30 names, eight furs, four light patches and five marks are *proposed, shown to the director 2026-12-25*. *Ops' measurement (60 and 30 bot games):* a lucky draw hardly changes how long a base lives.
- **Decided — the drawn otters' looks and the 30 names stay as they are for now (director).**
- **Decided — the last form of the flame turret (director, with the outside assistant's advice; replaces the entry above):** burning 1 a second, 3 seconds of fire and 3 of rest, but it heats faster (about 1500 instead of 900) and heat fades half as fast (0.45). Cone 30 to 35 degrees each way, range 7, power 50 and the price stay. *Pass mark (director):* against half as many monsters again as on day 10, flames alone hold at most 20%, basic turrets with a few flames at least 80%. *(Changed 2026-12-26: it picks its target within 7 tiles, but its heat reaches 9 to 10 tiles (10 for testing). See "2026-12-26 (addendum 45) — reach of the flame turret, crops, the power card, and fuel before the dark".)*
- **Decided — how fast a monster heats follows its size, not its shell (director).** A small one with a hard shell heats fast, a huge one with a thin shell slowly. Size is a third value beside health and shell. *[for testing]:* bare monster 1, shelled 2 (it was 4). *Reason:* the flame turret weakens hard shells, it is not there to kill bare monsters.
  - *Idea (outside assistant), not decided:* size could later also weigh in pushing and against the shockwave; monsters of four kinds by size and shell.
- *Ops' measurement — the pull to the generator alone (no gate yet), 200 battles a row:* 80% of the first strikes fall on 8 to 9 of 18 tiles instead of all 18; bases hold as before at today's sizes (one module alone on day 16: 98 to 96% in the middle form); crowding all turrets there does not pay (70% against 81% spread evenly).
- *Ops' measurement — build 7 (62507c6) against build 9 (e66e47e), today's bots, 20 games a cell to day 20, no flame turrets in any:* alive after day 20: standard 6 -> 9 of 20, grower 16 -> 18 of 20 (points to easier, not proven). Raid 2 is smaller by about 4 monsters in 39 of 40 pairs. Steel made by day 8 is lower by about 40% (206 -> 129, 217 -> 115); not caused by the signal, cause not known yet, being looked for.
- **Decided — the names, portraits and 3D otters are for testing (director).** Later all names are replaced with a set made for English-speaking players first, and both the portraits and the 3D otters are redone. *Ops' note:* the entry "looks and names stay for now" above is to be read this way. When: open.
- *Ops' measurement — why the plain form (heat 900, cooling 0.9, size 4) was not kept:* arena, day 10, 1.5 times the raid, 40 raids a cell, few / many shelled: 10 basic 60 / 0; 8 basic + 2 flames 50 / 0 (with cooling 0.45 70 / 25; before the change 98 / 80); 12 flames 0 / 0; 5 basic + 2 mortars 85 / 68 without any flame.
- *Ops' measurement — smelting beside a lode, 96 games on 632ebd3, two smelters:* the smelters stand idle about half of the day waiting for an otter, so a third smelter would not help. Steel smelted by day 8: as it is 277; one otter bound to crafting 289; smelting a quarter faster 346; twice as fast 418. Faster smelting does not bring the generator's tier 2 sooner. *Proposed (ops), to be asked with numbers:* faster smelting, or a smelter that runs by itself once loaded. *(Changed 2026-12-26: answered: the smelter is not made twice as fast. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)*
- **Leaning (director, from the outside assistant; "I like it very much") — the mortar's direct hit keeps penetration 40, the splinters on the eight tiles around have 20.** Range, minimum range, time between shells, damage, power and price stay, and so does the number of shelled monsters. *(decided later the same day, below)*
  - *Ops' measurement (arena on 81b2572, 40 raids a cell; two cells need about 18 points between them), 1.5 times day 10, 3 of 54 / 12 of 45 shelled.* As it is: 8 basic + 1 mortar 70 / 5, 5 + 2 mortars 70 / 45, 4 + 1 mortar + 4 flames 83 / 55. Direct 40, splinters 20: 68 / 0, 57 / 0, 83 / 40. Everything 20: 70 / 0, 48 / 0, 83 / 40, so nearly the same as the split: the shell is aimed where it hits the most monsters, and the one in the middle is seldom the shelled one.
  - *Proposed (ops):* among places that hit equally many, the shell lands with its middle on a shelled monster: 68 / 0, 57 / 0, 80 / 55.
  - *Early raids (day 5, 4 basic + 1 mortar):* 2 shelled of 17: 100 in every form; 4 shelled of 26: 100 now, 85 with the split, 90 with the aim; 7 basic turrets alone 98. So an early base without a flame does not fall by this.
- **Decided — the mortar's direct hit keeps penetration 40, its splinters on the eight tiles around have 20; among places that hit equally many monsters the shell lands with its middle on a shelled one (director).** Number hit first, as before. Everything else of the mortar stays, also the number of shelled monsters.
- **Decided — the flame turret does not look for shelled monsters by itself (director).** It goes on aiming at the nearest.
- **Leaning (director) — turrets can be aimed by hand, the flame turret above all:** "playing with one's hands is part of the true taste of a game, and the turrets do too much by themselves"; it aims alone as now, and the player can take over. How: open.
  - *Ops' measurement of what the right target is worth (arena, 1.5 times day 10, 40 raids, heat 1800, cone 35):* 7 basic + 4 flames 65 / 23 with the nearest target, 75 / 70 if the flames always take a hard shell first; 5 + 1 mortar + 3 flames 73 / 50 -> 93 / 63 (mortar already split). So a hand on the flame is worth much against many shells.
- *Ops' note:* flame numbers as measured best: heat 1800, cone 35 degrees each way, size of the shelled 2. The mark "flames alone at most 20%" is met (0), "basic with a few flames at least 80%" is not: 78 with few shells, 36 with many, without a mortar.
- *Ops' note — the lottery for the gate and the generator:* monsters draw from the whole side the raid comes from (drawing from other sides too opened a second front and cost much). On a side of 18 tiles the best 7 take 47% today and 61% at the level chosen; on a side of 9 the crowd fills it all and nothing shows.
- **Decided — the flame turret is aimed by hand by picking a monster (director).** Alone it aims at the nearest as now. Left click on the turret, right click on a monster: it burns that one until it is dead or out of range, then aims by itself again; also while paused. Build after the coming file. The outside assistant advised a direction instead, because single monsters get tiring with many turrets. *Ops, for testing:* a double click picks all flame turrets, so that one click sends them all. *(Changed 2026-12-26: it can also be sent at empty ground, to soften those at the end of its reach. See "2026-12-26 (addendum 45) — reach of the flame turret, crops, the power card, and fuel before the dark".)*
- **Leaning (director) — what were to be spells become heavy guns that stand on the base and are aimed by hand.** "The most fun would be to click a strong one-shot turret late in the game and choose where it strikes"; spells never quite fitted the game. The player picks the gun and the point of impact.
  - *From the outside assistant, not decided:* three ways to handle weapons: wholly automatic (basic, mortar, later 30 mm), automatic with a hand on it (flame), by hand only (rocket battery, thermobaric gun, railgun, beam fed by the battery); no bar of skills at the bottom; aiming pauses the game as with the shockwave launcher; never firing by themselves; a glow and one sound when loaded; keys 1 to 3. *Ops' note:* 1 to 4 set the speed today, so other keys would be needed. *(Changed 2026-12-26: the thermobaric gun is given up as a weapon; its blast becomes the impact of the rocket launcher. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)*
  - *Fits:* top-tier turrets may already draw on the battery ("2026-12-22 (last)"). *Open:* what this leaves for the otters' one-off weapons (leaning of 2026-12-22), and whether heavy guns stand on walls or on the deck. Nothing is built for it now. *(Changed 2026-12-26: a gun of 2 by 2 tiles stands on a block of wall of 2 by 2 tiles; the beam gun is 3 by 3 tiles and stands on the base. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)* *(Changed 2026-12-26: the big spell guns use power chips made from left-over power, carried and loaded like ammunition; a fixed capacitor is dropped. See addendum 46.)* *(Answered 2026-12-26: heavy guns stand on walls; only the beam gun stands on the floor. See addendum 49.)*
- *Ops' measurement — why there is less steel than in build 7:* about 70% of the loss comes from the skills: at the start most work goes at 0.6 of the old speed. Prices did not change it. The rest is being looked for. One game with a smelter that runs by itself once loaded: 429 steel by day 8 instead of 284.
- *Ops' measurement (arena; form with heat 900, cooling 0.45, before the last numbers and before the new mortar), real size:* day 15 every mixture holds 100; day 20 (36 monsters, 5 shelled) 16 basic turrets alone 53, 14 + 2 flames 90, 12 + 5 flames 93, 11 + 2 mortars 90. So from about day 20 basic turrets alone are not enough behind walls of step 1.
- *Correction to the day 20 measurement above (lab):* the 53% of 16 basic turrets was a shortage of power, not of turrets: they ask for 1600 and the first generator gives 500. With 12 to 14 basic the first generator holds 95% at real size; with tier 2 every number from 10 up holds 100. On tier 1 more than about 14 turrets make a base weaker (standby power is the suspect, not proved).
- **Decided — the whole check stays and is never skipped before a file goes to the director; it is to become short (director).** *Ops' handling:* spread over several of GitHub's free machines first; then cheaper invariants. Not taken from the outside advice, after measuring: saving and loading less often (2 to 6% of the time, and it finds faults that show only at certain moments), and test files without isolation (seconds).
- *Ops' measurement, final numbers with the new mortar (arena, 1.5 times day 10, 80 raids, few / many shelled), before -> after:* 12 flames 96 / 96 -> 0 / 0; 7 basic + 4 flames 94 / 81 -> 74 / 36; 6 basic + 1 mortar + 2 flames -> 82 / 42; 8 basic + 1 mortar 74 / 5 -> 72 / 0. At the real size every mixture but flames alone holds. The director's mark for flames alone is met; the mark of 80 for basic with a few flames only nearly, with few shelled. Aiming by hand is to give the rest.
- *Ops' note:* the third start (a big raid at once) cannot be held any more by the lever alone: 0 of 40, before 5 of 40.
- *Ops' measurement (lab, final rules, 40 raids a cell):* days 15 and 20 at real size hold as before, but for 14 basic + 1 mortar on the first generator (90 -> 70). At 1.5 times on the first generator, day 20: 11 basic + 2 mortars 63 -> 3, 9 + 2 mortars + 2 flames 80 -> 60: mortar and flame need each other. With the generator's tier 2 everything holds, 80 to 100% even at 1.5 times with basic turrets alone. Whether tier 2 makes flames pointless is being measured against raids 5 to 7.
- **The 10th file of build 3 (25f0e32, save version 24) went to the director:** the flame turret's and mortar's new rules, a lighter tick, the corner mended. Full check green. Beside the 9th a tick takes: busy base -55%, dark drive -29%, the director's own base of day 15 -47%, of day 8 -12%, at rest -15%.
- *Ops' measurement (lab, its own day 10 base, 40 raids a cell, 1.5 times, few / many shelled):* 7 basic + 4 flames 88 / 90, 6 basic + 1 mortar + 2 flames 95 / 57, 12 flames 0 / 0: on this base the director's mark is met. On the other base (basic 10 hold 40, not 60) it was 74 / 36; why the two differ is being asked.
- *Ops' note:* third start, lever alone: 0 of 200 (before 14 of 200). Fewer monsters or more turrets are being measured; the start is for trying, not a rule.
- *Ops' correction (lab):* the two tables on the pass mark differ by their raids only (48+3 against 51+3, 21+12 against 33+12). On the raid the rule itself sends, 39 bare + 6 shelled at 1.5 times, 80 raids: 7 basic + 4 flames 80, 8 basic + 2 flames 69, 8 basic + 1 mortar 39, 10 basic 14: at the director's mark of 80. With 12 shelled of 45 it is 36. This replaces "is met" above.
- *Ops' measurement:* three otters on corner firing steps are worth about one basic turret together on day 10; not too strong. Steps all around and better skill not measured.
- **Order (director, 2026-12-25, about 10:45 UTC): play begins at 13:00 UTC; until then put in as much of what is still missing as can be finished, tell how it will be made, and keep the bounds tight so that nothing goes astray without the director.** *Ops' choice, only things whose rules are written and decided:* the new screen, three ways to order, goods for one rack, aiming a turret by hand, the bed, the start screen, wounds and care (docs/design/body-rooms-care.md, Part 3). Left out on purpose: generator tier 3 (decided: after the first release), distress signals (rules open), monsters breaking furniture (health and repair of things not decided), new dark era (being tuned).
- *[For testing, ops' choice from the lab's two]:* the third start gets one basic turret, two flames and a mortar more (5 basic, 4 flames, 1 mortar); its 40 monsters stay. Held 64% of 200 raids by the lever alone, before 0. *Lab:* on the first generator more turrets than it can feed make a base weaker again (8 basic + 4 flames 28%, 10 + 4 18%).
- *Ops' measurement — why the bots make less steel by day 8 than in the 7th file:* the skills (otters begin slower than before), all of it for one bot, 70 to 85% for another; for a bot that goes for tier 2 early also its 48 hours of research. Not the lodes, not the prices, not the starting marks. Ore is not short: about 270 lie unsmelted; the smelter lacks an otter's hours.
- *Ops' measurement — standby (lab, day 10, 45 monsters, basic turrets only, first generator):* 4 turrets can fire at once with 8 to 14 on the walls, only 3 with 15 to 20. Held: 10 34%, 12 43%, 14 53%, 15 29%, 16 15%, 18 3%; without standby 74, 84, 94, 96, 99, 98. At real size (30 monsters) all hold 96 to 100. *Open, put to the director:* show how many can fire at once, or lower standby.
- *Ops' measurement — raids 5, 6, 7 on tier 2, three modules, about 580 steel of turrets, walls of step 1 / 2:* 14 basic 100, 55, 33 / 100, 100, 70; 10 basic + 1 mortar + 3 flames 100, 98, 93 / all 100. 18 basic (720 steel) hold about as well as the mixes. Flames and mortars save steel and are no must.
- **Decided — turrets keep their standby power, and the screen shows how many can fire at once (ops' recommendation, director):** in the generator's card and, before and after, while a turret is in hand. Rejected: no standby power. *(Changed 2026-12-26: from the 14th file turrets draw nothing on standby. See addendum 46.)*
### The fourth otter
- **Decided — the fourth otter joins around days 11 to 13 of today's rhythm (director),** because three otters were felt to be too few just after the first dark era of the game as played. This replaces "the fourth otter on day 3" (2026-12-22, a leaning).
- **Decided — some time after the third raid; the fight is 1.1 to 1.2 times the raid before it, of bare and shelled monsters; the monster after the shelled one is a commander, and it first appears in this fight (director).** *Claude's reading:* the commander comes as a second step. *(Noted 2026-12-26: the size of this fight has been measured and 0.9 to 1.0 times is proposed, not answered yet; the number in the file is still the director's. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)* *(Changed 2026-12-26: 0.9 to 1.0 times is refused; the guard stays at 1.1 to 1.2 times the last raid. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)*
- *Baseline of the outside assistant, sent on by the director; numbers for testing:* a signal 18 to 24 hours after the third raid's end, open for 3 days; a bunker 40 to 70 tiles away; the base anchors within 10 to 15 tiles and fights from where it stands; then the otter joins with a set of combat gear and a recorder on how to live through the dark era; the next raid is drawn anew. Its main skill is what the crew lacks most of crafting, building, research and mining, level 4 to 5 with a passion; a second skill of 3 or more. Its skills are not shown beforehand; those of later otters will be. The fifth to eighth later, every 8 to 12 days, by rescue or by a hunted otter that brings a stronger raid. *(Changed 2026-12-26: the fourth otter is a special one, with three talents or one genius and one talent, shooting among the skills it can bring. See "2026-12-26 (addendum 44) — the fourth otter, what shooting is worth, the early raids, and where rockets strike".)*
  - *Ops' changes:* no signal in the dark era, the day before and the 12 hours after it, so in today's rhythm it may come between days 11 and 14; a missed signal comes again; no free visitor "when two are left", since otters never die.
  - *The commander, draft of the outside assistant, not decided:* stays 7 to 8 tiles behind the wall's front; monsters within 6 to 8 tiles move and strike 25 to 35% faster; little shell; when it falls those near it are stunned for 2 to 3 seconds; it charges when nobody is left to command.
- **Decided — not in the file of 2026-12-25, 13:00 UTC (ops' judgement, left to ops by the director);** built for the one after it.
- **Decided — the bed stays as it is; "stone 4" is taken back (director):** more cluttered and tiring to read. This replaces "stone 4" of addendum 39.
  - *Session's readings before building (rescue):* the first blow falls about 30 s after the alarm, as in a raid; the 10 to 15 tiles count from the hull to the monsters; the way is refused if it would run over the bunker; 40 to 70 tiles cost only 9 to 16 shale; a signal ends at the dark's warning and comes again; combat gear is no counted thing, so the set it brings changes nothing today; an otter that finds the base closed climbs in over the wall.
- *Ops' measurement — the smelter, 15 days, 12 games a cell, two bots, steel by the evening of day 8 / day 15:* as it is 176 / 573 and 204 / 636; a quarter faster 208 / 649 and 245 / 738; twice as fast 249 / 801 and 311 / 878; running by itself 253 / 702 and 305 / 944 with 85 to 91 otter hours saved, more than half of them idle. The 7th file: 250 and 264 by day 8. Games lost do not differ. *Put to the director with "twice as fast" recommended.* *(Changed 2026-12-26: answered: the smelter is not made twice as fast. See "2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file".)*
- *Ops' measurement (day 10, real raid 26 + 4 shelled, 60 raids a cell):* with the lever alone, firing steps all around the hull hold LESS than steps on the corners: 8 basic 33% against 100%, 10 basic 58 against 100. The lever sends all three otters to the attacked side, all three fall, and the raid is lost by the rule "all down"; with corner steps the third stands far off. In all "held 100" tables mostly two of three otters are down at the end. Standby at 5 instead of 10 gives no more fire at once, 0 gives one turret more. *Open, to be put to the director:* what the lever does with the otters.
- *Session's measurement — the soft pull with the gates (strength six of ten):* the best 7 of 18 tiles take 47 to 48% of the strikes today and 60 to 66% with it at 34 monsters (76 at 20, 54 at 40, 44 at 60). Raids of the day are held as before; at 1.5 times on day 20 it costs 21 points. Turrets close on both sides of a gate do worse than evenly spread ones in the big raid (49 against 64%), a door far from the generator is worse (52 against 64), four doors as bait gain nothing. *Ops:* not in the file of 13:00 UTC; measured on older rules, and the gatehouse, the reason for the rule, does not pay yet.
- *Session's measurement — the full check:* split over nine jobs it takes about 4 minutes on GitHub instead of 10 to 13, and 12.5 instead of 19.6 on one machine, with the same tests, seeds and hashes; nothing was taken out. Still to be shown: that a planted fault turns it red.
- *Ops' measurement — what the lever does with the otters* (day 10, 26 + 4 shelled, 80 raids, steps all around; held % / held with nobody down %): as it is 31/16 (8 basic), 60/23 (10), 65/45 (7 + mortar + 2 flames); one kept inside 75/5, 90/8, 99/19; one sent to the far side 76/8, 94/15, 96/25; corner steps only 100/0, 100/3, 100/13. All three at the attacked side: more clean wins and more lost games. "Held 100" of earlier tables was survival, not an easy win. Open: a rule "the last otter does not go to the attacked side".
- *Correction to the tables of raids 5 to 7 on tier 2:* the arena was too hard there at 1.5 times the size by about 9 points (furniture of late bases); "basic turrets alone stop being enough at raid 6" is held back until the table is played again. *(played again, below: it was wrong)* Days 10, 15 and 20 are not touched.
- **Wounds and care built** (for testing; readings B4-W1 to W18 of docs/OPEN_QUESTIONS.md, not approved): bleeding never stops by itself: a free otter stops its own or another's, one at its post only when told; healing by where it lies; five injuries. A bleeding helper sees to itself first; one at its post goes on shooting until told; nobody goes out to a bleeding one in a raid without an order.
- **Hand aim for the basic turret and the mortar built** (99be04d, HA-R8, for the file after 2026-12-25 13:00 UTC): a basic turret has to see the monster itself; a mortar aims at the tile where it stands at the shot and does not lead. *Open, to be put to the director before the commander:* power goes first to turrets whose target is nearest the wall, so a turret sent by hand at a monster in the back may be the first to go dark: should turrets sent by hand get power first?
- *Ops' measurement — wounds against the rules before them* (12 games a bot to day 15): alive 5/9/7 before, 5/8/7 now; raids held 32 of 39, 39 of 43, 32 of 37 before, 29 of 36, 38 of 43, 31 of 35 now; the raid after one with otters down was held 10 of 10. No spiral seen by day 15.
- *Ops' measurement — the third start with wounds:* 127 of 200 held with the lever alone, as before; of 48 held ones 3 were lost within a minute after the raid, because the last otter standing bled out before it was stopped. *Open:* should a won raid still be lost that way?
- *Session's measurement — the gatehouse with the soft pull, on the rules of 25f0e32 (replaces the one above):* both flames right beside the door, basic turrets spread, a mortar in the middle, against the same turrets spread evenly: held with nobody down on day 8 54 to 72%, day 10 67 to 98, day 15 25 to 56, day 20 7 to 7. Part of that is the mortar's place; against flames on the two far corners it is +15, +16, +30, +5. Basic turrets crowded at the gate are a mistake, because power lets about four fire at once. At 1.5 times the size it does not pay (day 20: 10 against 26% held).
- *Fault found by the lab, old, to be mended after the file of 13:00 UTC:* a planned turret can wait up to three days although its goods lie ready, when the workbench holds a half-made component whose target is met; the smith then always prefers the smelter. A click that sends an otter to the bench ends it. *(three days was the longest seen; it is common, see below)*
- *Ops' measurement — raids 5 to 7 on tier 2, played again (three modules, corner steps, without wounds, 40 raids a row; held % / nobody down %), raid 7 of 47 + 7:* step 1 walls: 14 basic 35/0, 18 basic 83/0, 10 basic + 2 mortars 93/0; step 2 walls: 14 basic 100/3, 18 basic 100/23, 10 + 2 mortars 100/73, 10 + mortar + 3 flames 100/48. The second step of the wall is worth more than any turret here; the mortar buys whole otters. Basic turrets alone go on being enough up to raid 7 behind step 2 walls. At 1.5 times on two modules the arena is about 20 points too hard: those rows of earlier tables are doubtful.
- *Session's measurement — the gatehouse on 25f0e32, 200 battles a row, same turrets (flames beside the door / on the two far corners / all spread):* with the rule, nobody down on day 8 72/57/54, day 10 98/82/67, day 15 56/26/25, day 20 7/2/7; without it the place is worth 0, 10, 21 and 3 points instead of 15, 16, 30 and 5. Big raids on tier 1 get harder with it (day 20 at 1.5 times 36 to 19% held); on tier 2 that price is gone and nobody is down in 82/68/42 on day 20. Power is the limit. *Session and ops advise:* take the rule into the next file without changing another number (commit 3ba1f49). To be put to the director.
- *Ops' measurement — the stalled turret plan is common:* 19 of 60 games to day 16, 13 to 34 hours of work each, on days 4 to 7 as well as later; the components need not be at their target. Mended first after the file of 13:00 UTC.
- **Decided — a save need not open in a later file.** The director starts anew with every big change and paces that alone; no work carries the condition that old saves go on. A game saved and loaded within one file still goes on exactly. (director)
- *Session's measurement — the checks:* the whole check on one machine of four cores 19.6 to 7.6 minutes, on GitHub 9.6 to 13.5 to 3.3. Nothing asked less often: 797,000 questions compared with the old invariants, not one answer different; three planted faults were caught. This replaces the times above.
- **Decided — how hard the working sessions think (director):** the hardest work that leads code at high effort, ordinary work that leads code at medium effort (sessions opened from now on), explorer and implementers as set in their files. Above high only later, for a large review or advice, or where a large direction is chosen. *(Changed 2026-12-26: made plainer in addendum 52.)*
- **The staging of the late weapons went on at 12:47 UTC (director's word);** both sessions had been stopped by a usage limit before anything was made.
- *Fault made and mended the same day:* in a merge the light quality lost two names of its shader, and the whole base was black in the dark while every test was green. Ops saw it on a picture before the file went out. Since then a message of WebGL, also a warning, fails the walks, a test reads every shader, and ops opens each file in light, medium and high, by day, in a raid at night and in the dark era.
- **The 11th file of build 3 (f392dfe, save version 27) went to the director at 12:56 UTC:** the new screen with the generator's card, three otters chosen at the start, wounds and care, three ways to order, goods for one rack, flame turrets aimed by hand, a base that goes dim in a raid. Full check green (1,551 tests). Beside the 10th a tick takes 1 to 4% more, 8% in the director's own busiest hour. Not in it: the fourth otter, the pull to the gate, basic turret and mortar by hand, the front tile of machines, the smelter's pace, the new dark era, the commander, the late weapons.
- *Ops' order of the next trains:* the stalled turret plan and the quicker checks; then hand aim for basic turret and mortar; then the fourth otter's rescue. The pull to the gate, the smelter's pace and the machines' front wait for the director.

## 2026-12-25 and 26 (addendum 41) — the great weapons, the bunker, the first dark era on day 25, the 12th file

### How the work is done
- **Decided — the director tunes the staging of the late weapons personally,** by pictures and short clips; the sessions show rough work early and change what the director names. The director named four things for the night: the look and body of the rocket launcher, of the thermite gun and of the beam gun, and a file to play in the morning.
- **Sound (director):** made later from free assets or tuned with care, because it matters a great deal; no work on it in the clips.

### Iron
- **Decided — the smelter is not made twice as fast (director).** The want of iron is part of the fun and need not be solved: a second smelter and more otters at it are the player's way out. If mining experience rises as it should, the pace of smelting is matched to that of mining in the middle and late game, without upsetting the early game.
  - *Ops' measurement (134 bot games, days 1 to 20):* mining experience rises correctly but slowly, since the miner digs about 4 hours a day and the smith works 8. From day 6 on an hour of mining feeds about 1.2 hours of smelting. *Ops' advice, told to the director:* no change of the smelter.

### The weapons as a family
- **Decided — physical weapons (director):** against single targets the basic turret, the 30 mm autocannon and the railgun; against crowds the mortar and the rocket launcher. The 30 mm is the bridge and stays useful against small ones. The railgun is for a lone boss, very strong and of high penetration. *(Changed 2026-12-26: the autocannon loses its calibre in its name and is a rotary gun with six barrels. See addendum 47.)*
- **Decided — heat (director):** the flame turret, then the thermite gun. A second level of heat weapon is a must: late shells that a flame turret cannot soften in practice.
- **Decided — electromagnetic (director):** the pulse emitter, and one more weapon to be found later. The beam gun stands apart as a spell.
- **Decided — the thermobaric gun is given up as a weapon (director).** Its blast, a little smaller and twelve times at 0.2 s, becomes the impact of the rocket launcher. This takes the place of "only the thermobaric round heats shells" (2026-12-22) and of every role written for that gun before. *(Changed 2026-12-26: 0.15 s between rockets, for testing; each rocket seeks its own best place. See "2026-12-26 (addendum 44) — the fourth otter, what shooting is worth, the early raids, and where rockets strike".)*
- **Decided — the standard of "real" for every great weapon is that same blast (look-dev round 7) (director).** The first standing pillar of light was judged too artificial. *Ops' reading:* draw the matter the light falls on (dust, smoke, wall, ground, exposure), not the shape of the light.
- **Decided — their colours never overlap (director).** Railgun: blue, electric. Beam: pure white with a fine trace of prism. *As it stands after the change of weapons:* rockets orange and red with black smoke; thermite pale cream-gold with grey-white smoke.
- **Decided — a gun of 2 by 2 tiles stands on a block of wall of 2 by 2 tiles that is built first (director),** said of the thermobaric gun and the railgun. It is the rule "turrets only on walls" at a larger size. **For now (director):** if one of the four walls falls, the gun is out of action. *Claude's reading:* the rocket launcher and the thermite gun follow the same rule; the gun drops with the wall and must be repaired, as every turret does. *(Changed 2026-12-26: the railgun stands on 2 by 3 tiles; whether its deck stands on the floor or on a wall is proposed, not decided. See addendum 48.)* *(Changed 2026-12-26: every gun stands on walls except the beam gun; the railgun's block is 2 by 3, deck included; the large guns that fire straight fire over the whole line of the outer wall that touches their block. See addendum 49.)*
- **Decided — no highest temperature for each fire (director); ops' proposal of one is dropped.** That a flame turret cannot soften the late shells comes from the mechanism itself: 3 s of fire, 3 s of rest, and how much heat a big body swallows. Two turrets firing for more than a minute may do it.
  - *Ops' count with today's numbers:* a body of size 12 is fully soft after 13 s of one flame turret, so today's numbers alone do not give this. At size 120 one turret needs 134 s, two 60 s, four 28 s; such a body then stays partly soft for about 3 minutes.
  - *Ops' count, a late shell of 180, damage that passes cold / softened by 75%:* basic turret 10 / 23%, 30 mm 12 / 62%, railgun 31 / 95%.

### Rocket launcher
- **Decided — look and staging (director's order, checked by ops):** an open bundle of twelve long tubes, 3 rows of 4, with thick collars, raised 35 to 45 degrees; not a box. Zigzag order; backblast, flight and twelve impacts overlap; one amber glow for the field; at the end the base's own searchlights come back. *Ops' changes:* the shield turns fire and smoke sideways along the wall, because the rear points at the rooms; the backblast is one continuous glow with no flash for each rocket; the last three rockets land almost together; craters are black, not glowing, since glow means "hot and soft" in this game. *(Changed 2026-12-26: the launcher grows to 2 by 3; the tubes stay to be seen, held in an armoured frame. See addendum 53.)* *(Changed 2026-12-26: the twelve tubes now lie inside an armoured pod. See addendum 54.)* *(Changed 2026-12-26: two long pods of six tubes replace the armoured single pod. See addendum 56.)*
- *Made in the night, not in the game (`claude/weapons-fire`, clip on `claude/weapons-fire-files`):* 74.8 MB in high and 21.4 MB in light, at most one large flash a second also with four launchers. No speed is known on a real graphics card.

### Thermite gun
- **Decided — the thermite gun, 테르밋포 (director).** A canister bursts in the air; burning lumps rain down, cling to shells and burn on, others lie as molten iron; no blast, no pressure, no shake. A short, very thick barrel on an armoured turntable, an open rack of three canisters, cooling ribs, two recoil cylinders. The director had the order strengthened: sputtering out of step, colours of cooling iron, smoke lit from below. *(Changed 2026-12-26: the thermite gun has an open inclined rail instead of a barrel, a rack of three and recoil cylinders. See addendum 53.)* *(Changed 2026-12-26: there is no canister any more; the gun throws one lump of liquid iron. See addendum 54.)*
  - *Ops' changes:* pools burn 4 to 6 s; shells glow orange to yellow and not red, since red belongs to the eyes; one light field instead of many lights; the canisters are a picture of the reload, because turrets have no ammunition. Metal powder and refined fuel are read as its building price *(Claude's reading)*.
  - *Open:* whether pools heat those who walk through them (ops recommends yes); what the gun costs. *(Changed 2026-12-26: pools of molten iron heat the monsters that walk through them; how much is open. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)*
- *Made in the night, not in the game (`claude/weapons-thermite` c3a54b4, clips on `claude/weapons-thermite-files`):* the iron is computed as a liquid that runs over the relief and sets as a crust. Left out so far: shimmer over the pools, sparks that split. Weak: by day the smoke hides much of the iron. Four at once must be tried on a real graphics card.

### Beam gun
- **Decided — a spell-like turret (director).** It is 3 by 3 tiles, stands on the base and is joined to the generator and to the capacitors. Only the player fires it. The capacitors are a finite store, hoarded in quiet days and spent in a raid, so one shot has to turn the battle; that the battery does not refill quickly in battle is meant. In firing mode the game shows the place where it does the most; a click, or marking a monster, fires at once. *(Changed 2026-12-26: the big spell guns use power chips made from left-over power, carried and loaded like ammunition; a fixed capacitor is dropped. See addendum 46.)*
- **Decided — no travelling arc (director; the sweep and the arc planned earlier the same day are dropped).** The light plunges into one round place that stands still and for about 5 seconds, with shaking, sears and evaporates everything in it. Sizes of 5, 7 and 9 tiles were shown; none is chosen. What gives the rush (director): the charging, the shake at firing, and what the heat does around the place. *(Changed 2026-12-26: the beam sears a place 9 tiles across; 5 and 7 are dropped. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)*
- **Decided — prisms (director).** The gun can fire directly: then walls block it and the range counts from the gun. Through a prism the range counts anew and the beam goes over the wall. A prism is a small building of one tile on any wall, outer or inner, and turns by itself. The beam may pass two prisms in a row, for bases of 10 to 15 modules and more. The stretch between them is limited; about 18 tiles *[ops, for testing]*.
  - Intent: in a late base the gun is hidden deep inside and prisms stand in a ring near the outer walls.
  - *Claude's reading:* two prisms are the most; the game chooses them; between them the beam runs above inner walls, furniture and otters.
- **On trial — the sky version (director):** the gun shoots upward and the light, turned by a prism, falls out of the sky on the target; the version that aims goes on beside it. *Ops made the sky version the main one after the first pictures and told the director.*
  - *Open:* whether the prism is then something high above or still the building on the wall (ops recommends the building); the size; whether the first touch pushes or stuns, and what the halo around the circle does; whether the gun may stand on the floor; whether a light this great drives the darkness back in the dark era. *(Changed 2026-12-26: the prism is a building on the wall, also when the light falls out of the sky; the place it sears is 9 tiles across. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)* *(Answered 2026-12-26: the beam gun, 3 by 3, stands on the floor inside and fires through prisms. See addendum 49.)*
- *Proposed (ops, not answered yet):* exactly one supreme attack spell, and the pulse battery drawing on the same store; a gun on the floor fires only through a prism. *(Changed 2026-12-26: the big spell guns use power chips made from left-over power, carried and loaded like ammunition; a fixed capacitor is dropped. See addendum 46.)*

### The fourth otter and the bunker
- **Decided — the bunker is the last module of an older machine (number 2 of three pictures) (director).**
- *Ops, for testing:* the window of the call shows how many monsters stand there beside the size of the last raid.
- *Ops' measurement of the guard's size (40 seeds a row, to day 16):*
  - 1.1 to 1.2 times the last raid, as the director set it: a standard bot held 29 of 35 fights and a novice 13 of 29; alive after day 16, 28 and 7 of 40.
  - 0.9 to 1.0 times: 34 of 35 and 26 of 29; alive 31 and 17.
  - 0.7 to 0.8 times: 35 of 35 and 29 of 29; alive 34 and 20.
  - Never going: alive 30 and 20.
  - Waiting until the crew is whole changes nothing on the same seeds; the size decides.
  - A stronger bot to day 28, through the first dark era: alive 17 of 20 with the rescue, 18 of 20 without, which is no difference. It won 15 of 15 fights against 24 to 31 monsters and 2 of 5 against 33 and more; all three losses with the rescue were at the bunker. A lost rescue is a lost game.
- *Proposed (ops, not answered yet):* 0.9 to 1.0 times. The number in the file is still the director's. *(Changed 2026-12-26: 0.9 to 1.0 times is refused; the guard stays at 1.1 to 1.2 times the last raid. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)*

### The rhythm
- **On trial, now in the file — the first dark era on day 25, four days long** (director asked for it; on trial since addendum 32). *Ops' measurement:* bots stored enough and none was lost to the dark. *Weak side:* idle for 61 to 90% of the working hours in the dark as the bots play, 3 to 25% with 300 ore more aboard; nothing on the screen says that ore and steel should be brought. *(Changed 2026-12-26: the preparation for the dark era also shows how many days the ore aboard will last, beside the fuel; food and steel there are open. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)* *(Changed 2026-12-26: day 29 instead of 25, by one raid more, for testing. See `docs/HANDOUT.md` on the trunk.)* *(Changed 2026-12-26: the first dark era comes on day 29 for testing. See addendum 56.)*
- *[for testing]* refined fuel is kept up to 200 by itself instead of 100; food for the dark counts five days; the start "one day before the dark" has 640 shale instead of 560, since with 560 it could not be won.
- *Ops' measurement:* with a tier 1 generator and 23 basic turrets or more a novice bot held 3 of 19 raids, and 35 of 35 if waiting turrets took no power. The 10% is the director's decision and stays; whether a player can see it is open.

### The pull to the generator and the gate
- **Decided earlier the same day — it goes into the game (director).** **Not in the 12th file: ops switched it off and told the director.** In battles measured alone it was fair; in whole games it was not: 60 bot games, alive on day 13 48 without and 31 with it; the third start, lever alone, 57% held without and 32% with it. *(Changed 2026-12-26: the new form is decided, on trial: monsters draw together only on a side longer than one module; on a side of one module nothing changes. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)*
  - *Why:* raids before cost less, so the game sends larger ones; and on a side of one module 40 monsters fill the wall anyway, so the pull only spreads them out and mortars kill fewer.
  - *Being tried:* they draw only on a side longer than one module. The director is asked after the measurement. *(Changed 2026-12-26: the new form is decided, on trial: monsters draw together only on a side longer than one module; on a side of one module nothing changes. See "2026-12-26 (addendum 42) — how hard the game is, and five answers".)*

### The 12th file
- **The 12th file of build 3 (c69cc1e, save version 30) went to the director at 16:58 UTC on 2026-12-25.** New since the 11th: the first dark era on day 25, the fourth otter's rescue, a front for machines, basic turrets and mortars aimed by hand, plans that no longer wait for days. Full check green (1,624 tests); opened by ops in three qualities, by day and by night in a raid and in the dark. *Not in it:* the pull, the great weapons, a hint to bring ore for the dark.

## 2026-12-26 (addendum 42) — how hard the game is, and five answers

- **Decided — the bunker's guard stays at 1.1 to 1.2 times the last raid (director).** Ops' proposal of 0.9 to 1.0 times is refused, and with it a limit on the number of monsters.
- **Decided — how hard the game is (director, "keep this in mind"):** beginners and players of little skill are to taste failure and so go on looking for a better way. The game as it is now aims exactly at a middle difficulty, or a little above it.
  - Later the game gets 3 to 5 levels of difficulty (director).
  - *Ops' consequence:* that a novice bot often loses is no reason by itself to make a rule easier; balance is judged by the standard bot and the better ones.
- **Decided, on trial — the pull to the generator and the gate, in its new form (director, on ops' recommendation):** monsters draw together only on a side longer than one module; on a side of one module nothing changes. This replaces "it goes into the game" of addendum 41 in its old form.
  - *Ops' measurement:* on a side of 18 tiles the 7 tiles facing the generator take 61 to 67% of the blows instead of 39 to 43%. With one module's side closed, alive after day 14: 49 of 60 with it and 48 without. With both modules walled, 180 games: day 14 99 and 103; day 25 19 and 27, so a somewhat harder late game is likely, not proven. *(Changed 2026-12-26: measured again and corrected: the tiles facing the generator take about half of the blows with the pull and about a quarter without. See "2026-12-26 (addendum 43) — the 12th file played: clicks, building on what stands, the otters' guns, food, and the weapons' looks".)*
- **Decided — the prism is a building on the wall (director, on ops' recommendation),** also when the light falls out of the sky; it is not something that floats high above. This closes the open question of addendum 41.
- **Decided — the beam sears a place 9 tiles across (director, on ops' recommendation);** 5 and 7 are dropped.
- **Decided — pools of molten iron from the thermite gun heat the monsters that walk through them (director, on ops' recommendation).** How much is open.
- **Decided — the preparation for the dark era also shows how many days the ore aboard will last (director, on ops' recommendation),** beside the fuel, so that the player thinks of loading ore. *Open:* food and steel in the same place.

## 2026-12-26 (addendum 43) — the 12th file played: clicks, building on what stands, the otters' guns, food, and the weapons' looks

### Clicks and what is shown
- **Decided — with an otter chosen, a left click on a thing means that thing alone (director):** it is chosen as if no otter had been, and the otter is let go. A left click on bare floor does nothing, as before.
  - *Claude's reading:* a firing step shows its field of fire only while an armed otter is chosen and the mouse is on the step, and while a step is being placed.
  - *Follows from it:* the button "do this first" in the window of a thing, of 2026-12-22 and 2026-12-23, is gone, since no otter stays chosen beside that window. The right click gives the same order.
- **Decided — a field of fire shows only what can really be hit; nothing is hatched any more (director).** This replaces the hatching of 2026-12-19 and what followed from it. *Claude's reading:* a single tile seen through a gap is painted too; the picture never differs from what the gun can hit.
- **Decided — clicking the same place again and again changes between the turret and the wall under it (director).** Each has its own window; the wall is raised from the wall's window. A double click still chooses all turrets of the kind.
  - *Fault found by the director:* with a wall's raising planned, the turret on it could be neither moved nor taken down. It was the window, not the rule.
- **Decided — an armed otter shoots at the monster the player chooses (director: the basic turret need not be aimed by hand, the otters must be).** Choose the otter, right click on the monster. It shoots from its place, by the rules of a turret aimed by hand.
  - *Claude, for testing:* the same click again lets it go; it keeps its target when it is sent to a step; a monster that cannot be seen from its place is refused with that reason; where the otter could also walk, the mouse has to be right on the monster. One otter at a time.
- **Decided — the window of the fuel tank shows fuel as colour and emptiness as black (director).** It was the other way round. *Claude, for testing:* amber to orange-brown.

### Building where something is
- **Decided — nothing is built over what stands finished; only walls and doors are the exception (director).** The game says what stands there and that it has to be taken down first. This holds for beds, turrets and growing racks among themselves too: a hospital bed is for healing only, mushrooms and potatoes serve different ends, and quick replacing is "a convenience nobody needs". Ops had read the director's words of 2026-12-25 about plans too widely; they were about plans only. *(Changed 2026-12-26: a rack for one crop ordered on a rack for another takes its place by itself; beds, turrets and the rest still have to be taken down first. See "2026-12-26 (addendum 45) — reach of the flame turret, crops, the power card, and fuel before the dark".)*
  - A plan not yet built still gives way to a newer plan (2026-12-25).
  - A firing step is a thing that takes up its tile.
- **Decided — goods on the floor are carried aside before something is built there (director),** so that goods and things are never drawn on top of each other. It also gives a reason to build material racks.
  - *Claude, for testing:* clearing begins once the plan has all its material; to a free rack or tank, else to the nearest free floor behind the hull; with no room at all the plan waits and says so; a rack that will hold these very goods may be built over them when there is no other room, and takes them in; the harvest is laid beside its rack, no longer on it.

### The otters' guns
- **Decided — at the start an otter is about as strong as a basic turret (director).** Later it becomes stronger than one through better weapons. Raids get somewhat more monsters for it (director). *(Changed 2026-12-26: an otter's gun is worth 70 to 90% of a basic turret, 80% for testing, from the 14th file. See addendum 48.)*
  - *Ops, for testing:* 0.5 seconds between shots instead of 1, range 10 instead of 8, and no loss of aim at skill 0. Before, an otter did about 44% of a basic turret's damage.
  - *Ops' measurement (20 seeds, before raids were made larger):* the three otters make 47% of the kills of the first raid instead of 30%, and about 40% in the third and fourth instead of about 20%. The size of the raids is being measured.

### Food
- *Found in play:* on day 10 food ran short with four mushroom racks, because the stove had no order. No number had changed. *Ops' measurement (three otters with little work, four racks, 12 days):* without an order the 29 preserved meals were gone on day 9 and then about 10 raw mushrooms a day were eaten; with 6 simple meals kept in stock 3 a day were enough; with 6 fine meals 6 a day, which only just held.
- **Decided — no order at the start stays (director's own test: if most games of the kind do not give one, drop the idea).** In RimWorld the player has to add the order; for Oxygen Not Included and Going Medieval this is ops' knowledge and was not confirmed by a source.
- **Decided — one notice when the stove has nothing to cook (director, on ops' proposal).** *Ops, for testing:* it stands while a stove is there, raw food for a meal is at hand, no cooked meal is left and nothing is ordered; not in a raid, not with the lever down, not when the player paused the orders. A click goes to the stove.

### The pull, measured again
- *Ops' measurement on the state after the 12th file; it corrects addendum 42.* On a side of 18 tiles the 7 tiles facing the generator take about half of the blows with the pull and about a quarter without.
  - Two bots showed no clear effect on how long games last (alive after day 14, of 60: 45 with it and 44 without; 13 and 9). The standard bot did: day 14 35 and 43, day 25 28 and 39, a good part of it lost at the bunker. It is on trial still; it is measured once more with the stronger otters and with a bot that defends those tiles. *Open:* on or off.

### The great weapons
- **Decided — what the first clips lacked (director):** the rockets' back-blast must not go sideways, and the missiles need weight; the thermite gun's shot needs weight; the beam needs a shock wave, shaking, the form of a pillar and the chain through prisms. Of the rockets after the first change: "the direction is good, already far better than before".
- *Claude's working out, for testing, partly from an outside assistant's advice:*
  - Rockets: the back-blast strikes a steel plate behind the launcher inside its own place and rises steeply; fire at the front as well; 0.15 seconds between missiles. *(Changed 2026-12-26: the back-blast to the rear is taken. See "2026-12-26 (addendum 44) — the fourth otter, what shooting is worth, the early raids, and where rockets strike".)*
  - Thermite: a heavy crack in the air as the second blow, a body of fire that tears open, unlike lumps of iron that come down one after another.
  - Beam: from the gun over one or two prisms on the wall, then a pillar of light standing in the place it sears, growing for all 5 seconds.
  - *Refused from the advice:* star- and cross-shaped flashes, flat lens flares, a place of 5 tiles.

## 2026-12-26 (addendum 44) — the fourth otter, what shooting is worth, the early raids, and where rockets strike

### The fourth otter
- *Found in play (12th file, day 15):* the crew had a miner with a talent for research, a builder and a cook; the rescued otter was a second researcher. Research and mining were equally low, and research stands first in the list. It could shoot, but had no talent for it.
- **Decided — the fourth otter is a special one, near legendary: three talents, or one genius and one talent, and it fills the gaps of the crew (director).** The reason: a sure reward early in the game, and a balance that is easier to set up to the late game. This replaces "level 4 to 5 with a passion; a second skill of 3 or more" of addendum 40.
  - *Ops, for testing:* either form half of the time. Which skills: first those of shooting, crafting, building, research and mining that nobody has a talent for, the lowest first; then medicine, cooking and farming that nobody has a talent for; then crafting, building and mining, the least mastered by the crew first. Levels 5, 4 and 3 in that order; the genius goes to the first. The director's crew would have got shooting, mining and crafting.
- **Decided — from the fifth otter on the abilities are shown beforehand and drawn at random (director);** nothing is filled up for the player there. Not built yet.

### Shooting
- **Decided — each level of shooting is worth 5 points of hit chance instead of 2 (director, on ops' proposal).** *Ops, for testing:* counted from level 2, so 70% at level 0, 80 at 2, 90 at 4 and 100 at 6. With 2 points a talent for shooting could hardly be felt.
- **Decided — from level 7 on each level makes an otter fire 5% faster (director, on ops' proposal),** 30% at level 12. Only the gun an otter carries; it does not learn faster for it.

### The early raids and the basic turret
- **Decided — early on the otters, the one turret that is there from the start and the walls hold a raid (director).** *Claude's reading, for testing:* the first raid is held safely so, the second hurts, and from the third on a base without more turrets is losing. The worth of turrets comes from raids that grow.
- *Open (the director's question):* a basic turret that costs 1 component as well. *Ops' count:* it adds 3 steel and one hour at the workbench to 40 steel and two hours. *Ops advise against it:* a dearer turret makes one lean on the otters all the more, and a player who has ordered no component would wait. Both prices are being measured.

### Rocket launcher
- **Decided — the back-blast rises behind the launcher (director);** the form with fire at the front only is dropped.
- **Decided — each rocket seeks the best place of its own, as a mortar shell does (director).** When monsters come in masses, 4 to 6 of the twelve strike together and the others strike elsewhere all over the field. The aim may be made a little clumsy later for balance. This replaces the carpet on one area (2026-12-22).
  - *Proposed (ops, not answered yet):* each rocket leaves out the monsters that those before it have taken, so the split comes out of the crowd and is no fixed number; all twelve places are chosen at the first shot, so a crowd on the run is hit less well by itself. *Ops, for testing:* only in a fan of about 60 degrees to either side of the launcher.
- **Decided — aimed by hand, the rockets concentrate where the player clicks, and those left over choose their own places (director, on ops' proposal).**
- *For testing:* 0.15 seconds between two rockets, 1.8 seconds for the salvo. Earlier entries say 0.2 and 2.4.

### What the weapons' looks still lacked
- **Decided — rockets (director):** still "like a game", though good for one: the shock wave seems to come only at the end, and nothing disturbs anything else. Smoke must disturb smoke, a blast must push smoke away, and the base must bend it, as in the trial of the thermobaric gun.
  - *Ops' order, for testing:* blows near each other computed together in one simulation; blasts that shove what already hangs there; a low sheet of dust that parts at the wall; waves from the first blow on; one joined scorched ground instead of twelve dots.
- **Decided — thermite (director):** the direction is taken; still a little flat. The iron covers the whole area instead of chance places in it, "like a mosaic", and the heat shows in what lies around it.
  - *Claude's reading:* everybody inside the area is heated, those hit more.
  - *Ops' order, for testing:* 1.5 seconds after the burst at least 85% of the area is iron, crust or glowing ground; the area a third larger; wavering air, dust drawn inward, darkened sand, lit rocks, monsters that trail smoke and drops; less smoke in the middle by night too; light of the muzzle on the base. *Changed from the outside advice:* melting shells glow orange to cream, not red, since red is the colour of the eyes.

## 2026-12-26 (addendum 45) — reach of the flame turret, crops, the power card, and fuel before the dark

From the director's play of the 12th file, days 18 to 24.

### Flame turret
- *Found in play (day 21):* one flame turret on the long side of a base of two modules cannot soften anything at either end, while its fire is drawn further than its heat reaches. The heat ended at 7 tiles.
- **Decided — it picks its target within 7 tiles, by itself or by hand, but its heat reaches 9 to 10 tiles; the player can send it at empty ground, to soften those at the end of its reach (director).** *Ops, for testing:* 10 tiles, which covers the whole long side of a two-module base from its middle.
  - *Claude's reading, for testing:* sent at a place it keeps that direction and burns whenever a monster stands in that cone; while nobody does, it aims by itself. The order lasts until another order, until it is taken back, or until the raid ends. A click on a monster between 7 and 10 tiles counts as the place where it stands.
  - The screen shows both lines, and the fire is drawn no further than its heat.
  - *Ops' measurement (45 monsters, 60 raids a row, aiming by itself), raids held at a heat reach of 7, 9 and 10:* with 12 shelled ones, 4 basic + 2 mortars + 2 flames 18, 45 and 50%, 7 basic + 4 flames 33, 48 and 52%; with 6 shelled ones 75 to 78% throughout; twelve flames alone 0 to 2%, so the pass mark of addendum 40 still holds. Aiming at the ground by hand is not measured yet.
- *Ops' note:* on 2026-12-22 it was decided that its range is never stretched to keep it useful later; this reach is for the base of the early and middle game, and the range in which it picks a target stays 7.

### Growing racks
- **Decided — a rack for one crop ordered on a rack for another takes its place by itself (director, taking back part of addendum 43).** Nothing else changes: walls and doors, and now growing racks among themselves; beds, turrets and the rest have to be taken down first. The old rack grows on until the material for the new one is aboard.
- **Decided — an unripe crop that is harvested or taken down by force gives something in proportion to its growth, but far less than that share: 99% grown must not give 99% (director).** *Ops, for testing:* half of the share, rounded down to whole pieces. Mushrooms: 1 from 24 hours, 2 from 48, 6 when ripe; potatoes: 1 from 39 hours, 2 from 77, 5 when ripe. Harvesting early never yields more an hour than waiting.
  - *Claude's reading:* a ripe crop whose rack is taken down gives its whole harvest; until now it was lost. A button "harvest now" gives the early harvest without taking the rack down and says what waiting would give.

### Power in battle
- *The director found the generator's card not intuitive in battle:* the draw on standby and while firing was not shown for each kind of turret, nor which turrets can fire together. *Ops' order, after the outside assistant's advice, for testing:* the bar keeps the form it shares with the home block (addendum 40), and only a paler shade of its colour sets standby apart from firing; for each kind its standby and its firing draw; "3 to 5 at once" with examples; in battle the rows show live who fires and who goes without; with the mouse on an outer wall the map shows which turrets would get power if the raid came there, by the game's own rule. *Left out:* a calculator to click together, because the same squares would mean a trial in peace and real fire in battle. *(Changed 2026-12-26: from the 14th file turrets draw nothing on standby. See addendum 46.)*
- *Asked by the director, measured by ops:* 2 mortars + 4 basic + 2 flames on the first generator were no bad choice. Turrets use power in steps of 45, so any total from 510 to 950 leaves the same 405 for firing; without one flame or one basic turret nothing more could fire. Of 60 raids of 45 monsters they held 95%, without one of them 90%, without both 72%.
- *Asked by the director, measured by ops:* two mortars that fire by turns get nothing for free. A turret reloads only while it has power; in 72 raids no mortar fired more shells than its time with power allows.

### Fuel before the dark
- *Found in play (day 24):* "Depart in 28 s and the fuel will last" was only just true, and then the line of fuel looked short for most of the dark era. *Ops' measurement:* 10 minutes of game time to spare, never truly short; but what is there was rounded down and the need up, so the line looked an hour short 80% of the time.
- *Ops' order, for testing:* the line looks short only when it is; "the fuel will last" means one hour to spare; when it will only just do, the game says so and gives the first and the last second to depart.

### Smaller points
- **The window of the fuel tank (addendum 43):** without a grain that looked like wood. *Ops:* the empty floor of the generator's bin is dark too, by the same rule.
- *Ops, for testing:* the notice about the fourth otter says what it has a genius and talents for.
- *Measured:* in 48 bot games the special otter was best in shooting 23 times, in building 11, crafting 9, mining 4 and research 1 time; of 26 crews without a talent for shooting 23 got a shooter.

## 2026-12-26 (addendum 46) — fuel makes the power, one clock, fighting on the move, ammunition after all, and the weapons' looks

From three long exchanges with the director on fuel, power and logistics, with an outside assistant's drafts, and from new pictures of the three big weapons. What this addendum changes in the rules is meant for the 14th file and later; the 13th file keeps the old rules.

### Fuel, power and the generator (14th file)
- *Claude's reading of how these were decided:* the director sent the outside assistant's draft as their answer, after ops had checked and corrected it. Points marked (director) are also in the director's own words.
- **Decided — ordinary turrets use only the power the generator makes at that moment (director).** No store of power feeds them.
- **Decided — power is written in kW, a tenth of the old numbers.** The first generator gives 50, the second 90. Nothing in the balance changes by that.
- **Decided — the generator always runs at full output and burns a fixed amount of fuel:** 2 an hour for the first tier, 3 for the second. What is not used is lost. This replaces "fuel is burnt only while driving".
- **Decided — the engine burns fuel directly and takes no power.** The draw of 300 while driving goes.
- **Decided — turrets draw nothing on standby.** This replaces the tenth of 2026-12-22. *Ops' note:* in an earlier trial more turrets were always better when their material was left out of the count, so this is measured again.
- **Decided — turrets also fire in peacetime with the power that is left over.** The lever takes the home's power away and gives it to the turrets, and arms the otters.
- **Decided — when the fuel is gone the generator stops, and the player starts it again by hand.** There is no switch to turn it off in ordinary times, so that nobody saves fuel by switching.
- *Ops' measurement (the director's 12th game, days 1 to 15):* the home used 11 to 25 kW of 50 on average, 40 at most. Fuel in proportion to use would be about 23 a day, no more than one derrick on bare ground gives; the fixed amount is 48 a day.
- *Ops' calculation:* the four dark days need about 1,150 fuel with two modules instead of 960. The fuel up to day 25 is adjusted in the 14th file. *(Changed 2026-12-26: the first dark era comes on day 29 for testing. See addendum 56.)*

### One clock (14th file)
- **Decided — the colony clock no longer stops in a fight.** It replaces the decision that it freezes while the lever is down and a raid is active. *Ops' measurement:* a raid takes 60 to 110 seconds standing, 2 to 4 hours of game time; the cold rack's five hours without power, already decided, get their meaning from this.
- **Decided — no raid starts in the last 6 hours before the dark era;** it was 2.
- No new rule keeps otters awake in a fight: armed otters already neither eat nor sleep by themselves.

### Fighting on the move (14th file)
- **Decided — turrets may fire and the lever may be down while the machine drives.** This replaces "combat means a machine at anchor".
- **Decided — three steps of accuracy (director):** at anchor; driving, at monsters that hold on to the wall, a little less, because the hull shakes; driving, at monsters on the ground, much less. The director starts a balance test of it. *For testing:* 1.0, 0.8 and 0.5, for otters and for turrets that fire straight. *(Changed 2026-12-26: 0.9 on the wall instead of 0.8, for testing. See addendum 48.)*
- **Decided — the same three steps for the mortar:** shells at monsters on the wall land where they are aimed, shells at monsters on the ground fall behind.
  - *Ops' correction:* ops had proposed that every shell falls to the ground it was aimed at. Then a mortar hits hardly anything that clings to the wall, against the director's own principle that it makes no sense to miss what is beating on the wall.
  - *Ops' measurement (55 monsters, 60 raids, 4 basic + 2 mortars + 2 flames), raids lost:* standing 12, every shell to the ground 44, three steps 9. Turrets massed at the rear: standing 9, three steps 0. Five basic turrets against 28 monsters, 100 raids: standing 12, driving 25.
- **Decided — it is no fault if driving is a little better, as long as the difference is not large (director):** the fuel is the price.
- The flame turret keeps its reach while driving; a shorter one changed nothing in the trial.

### Digging shale by hand (14th file)
- **Decided — no emergency pumping; otters dig shale by hand (director).** Shale, ore and stone stand on the same lowest step; the derrick is the efficient machine one is given at the start.
- **Decided — shale is dug on bare ground anywhere, as the derrick does. No lumps of shale lie about (director).** Ops had proposed such lumps; rejected.
- *Pace, for testing:* 1.5 to 2 an hour; the director asked whether the derrick's own pace of 1 would do. *Ops' proposal, not answered yet:* 2 an hour at mining level 5, which makes an unskilled otter exactly as fast as a derrick on bare ground. *(Changed 2026-12-26: decided: 2 an hour at mining level 5, three times as fast on a shale field. See addendum 47.)*

### Ammunition, chips and robots (after the 14th file)
- **Decided — turrets get ammunition after all (director).** This takes back "turrets use power only, with no ammo, in the MVP and later" (2026-12-20). The director's reason: at the start there was too much to put in at once; now there is room for it. It is tried in a test file first.
  - **Power is the condition to fire, ammunition is the time one can fire (director, on ops' wording).**
  - Each family has its own: rounds, fuel, power chips. They are carried and loaded by hand; a turret holds a store of its own, so that in early raids an otter loads once or not at all (director). *(Changed 2026-12-26: the chips are called discharge chips. See addendum 47.)*
  - *Ops' warning, taken up in the draft:* rounds must be very cheap in steel, or a lost raid makes the next one harder.
  - *Ops' measurement (the 12th game):* a basic turret fired 30 to 80 shots in most raids, 137 at most.
- **Decided — the big spell guns use power chips that are made from the power left over, carried and loaded like other ammunition (director).** A fixed capacitor is dropped. A beam cannot be fired in a row because its cooldown is long and it uses many chips (director). *For testing:* one shot is worth about one day of left-over power; the charger works to a target number. *(Changed 2026-12-26: the chips are called discharge chips. See addendum 47.)*
- **Decided — carrying robots come first, mining robots later (director):** it is also more believable, since a carrier looks simpler to build. They are plain machines on tracks or wheels, never humanoid. Carriers come at a fairly low technology.
- **Decided — mining robots dig the stone and ore that lie on the land and never shale on bare ground (director).**
- *Order (roadmap):* 15th file: the smelter that runs by itself and the carrier; then the trial of ammunition and chips; then the mining robot. *Ops' proposal:* the floor their chargers take limits the number of robots, with no fixed cap. *(Changed 2026-12-26: ammunition for four turrets no longer waits for the smelter that runs by itself and the carrier. See addendum 56.)*
- **Decided — no trials with a hundred robots now (director).** Their cost is measured when they are built.
- *Ops' measurement (the 12th game, three otters):* of their working time carrying took 14 to 46%, the smelter 11 to 29%, digging 2 to 7%.
- **Open — the curve of growth.** The director does not want exponential growth, rather something near a straight line, and puts the question aside for now. *Ops' research:* other games bind growth by resources that run out, upkeep, room and population.
- *Noted for later, not designed:* a giant that lets others climb the wall, as a siege monster.

### The weapons' looks
- **Decided — every new picture or clip of a weapon carries a number or a time (director),** so that rounds can be told apart.
- **Beamfrost:**
  - **Decided — the prism towers stand much higher in 3D, and the beam goes gun, tower, tower, enemy in straight pieces (director):** up, level over the base, steeply down. The towers get a design of their own.
  - *Shown in round 3, not chosen yet:* four towers (lighthouse, lattice mast, needle, two posts) and heights of 6, 9 and 12 tiles. *Ops' recommendation:* the lighthouse at 9.
- **Rocket launcher:**
  - **Decided — smoke must be moved as physics would have it (director):** a passing warhead hardly touches the smoke, and clouds do not part like two equal magnetic poles. *Claude's reading:* a blast shoves the smoke that already hangs there; clouds pile up and mix, and no empty gap opens between them. The director may bring finer notes.
- **Thermite:** from outside advice the director passed on, after ops' check: much less orange, more pale yellow and white, black slag with thin cracks, a ragged rim with a few stragglers.

### Smaller points
- *How the flame turret was built (session's readings, for testing):* a click at ground or at a monster where no fire can reach from that turret is refused with one line at the mouse, and the turret keeps its order; when several were chosen, those that can take the order.
- *How the growing racks were built (session's readings, for testing):* the old rack goes when the whole material for the new one has come to it; choosing the old crop again takes the plan back; "harvest now" waits until there is room for the goods; one more button harvests every rack of the same crop, since racks cannot be chosen together.
- *Ops' measurement:* the early defeats of one kind of test bot came from its floor plan and not from the rule about the fronts of machines.

## 2026-12-26 (addendum 47) — the kinds of ammunition, the anchor's five seconds, and the looks of the autocannon and the railgun

### Changes to addendum 46
- **Decided — turrets stay silent for the 5 seconds in which the anchor folds and the 5 seconds in which it is lowered, also from the 14th file on (director).** Changing its stance is when the machine is at its weakest; it gives weight and a decision. Ops had wanted to drop the rule. Otters' own guns go on firing. If it feels too long in play it becomes 3 seconds.
- **Decided — otters' guns use ammunition too, with a store in the gun as turrets have (director).** This takes back "otters' personal guns use no ammo either" (2026-12-20). It comes together with the turrets' ammunition. *From the outside draft the director passed on:* the store fills by itself when an otter arms at the combat rack; only in long fights does it go back for more. *(Changed 2026-12-26: the otters' guns stay without ammunition in the first file with turret ammunition (Claude's reading). See addendum 56.)*
- **Decided — digging shale by hand: 2 an hour at mining level 5, three times as fast on a shale field;** an unskilled otter is then as fast as a derrick on bare ground.
- **Decided — a notice when the fuel lasts less than one more day.**
- **Decided — names: shale becomes "raw fuel", chemfuel "refined fuel"; the first generator takes raw fuel only, the second both,** with the two amounts shown apart and a choice of "refined first" or "raw only". *Ops, for testing:* a shale field becomes a "fuel field".
- **Decided — the fuel up to day 25 is tested with four modules and the second generator as well,** and standing on fuel fields must not take too much of the time. *Claude's reading:* not more than half. *(Changed 2026-12-26: the first dark era comes on day 29 for testing. See addendum 56.)*

### The kinds of ammunition (for the trial after the 15th file) *(Changed 2026-12-26: ammunition for four turrets no longer waits for the smelter that runs by itself and the carrier. See addendum 56.)*
- **Decided — few kinds, one for each family of weapons (director):**
  - **steel rounds** (steel): otters' guns, basic turret, autocannon, railgun
  - **high-explosive shells** (steel and fuel): mortar, rocket launcher
  - **refined fuel:** flame turret; whether it also takes high-grade fuel is settled when that fuel comes *(Changed 2026-12-26: the flame turret has an upgrade that burns high-grade fuel; the plain one goes on burning refined fuel. See addendum 51.)*
  - **high-grade fuel:** thermite gun
  - **discharge chips** (power left over): pulse emitter, beam and other spell guns. They are stored in the shape of chips.
- **Decided — names "steel rounds" and "discharge chip" (director).** The autocannon loses its calibre in its name.
- *Claude's reading:* with these names the director accepted ops' answers to the outside draft; numbers are for testing.
  - Better fuel does not make a stronger shell, only a cheaper one. Fuel counts by its heat, which the game already has: a batch of shells takes 2 steel and fuel worth 6, so 6 raw or 2 refined.
  - One shot uses more than one unit in the stronger guns: basic turret 1, autocannon 3, railgun 20, a rocket 2 shells. Otherwise a railgun would kill a boss for almost no steel. *(Changed 2026-12-26: one shot uses one round in every gun; the railgun takes slug cassettes, for testing. See addendum 48.)*
  - Store in the gun: 200 rounds for a basic turret and an otter; the autocannon needs more. *(Changed 2026-12-26: a basic turret holds 150 rounds, the autocannon 400 to 450 (450 for testing). See addendum 48.)*
  - A batch takes no longer than 10 minutes of game time at the bench: an early raid uses 500 to 800 rounds, six to ten batches of 80 to 100 for 2 steel each.
  - A chip is a third of a day of left-over power; a pulse takes 1, a beam 3.
- **On hold — the otters' shockwave launcher and its charge stay as they are (director);** they are tuned or dropped later. *(Changed 2026-12-26: the launcher and its charge go, for now. See addendum 48.)*

### Looks
- **Decided — three great weapons (thermite gun, beam, rocket launcher): the direction is good (director).** *Claude's reading, for testing:* the beam goes on with the lighthouse tower at 9 tiles and a last stretch that swells from the tower and is the column itself. *Ops, for testing:* the beam gun raises its barrel to fire.
- **Decided — the autocannon is a rotary gun with six barrels in an angular armoured turret, tried first at 2 by 2 tiles (director, with references).** It belongs to the demo as a regular turret. This replaces "the small-calibre rotary gun comes later" for the look; its damage a second does not change by that. Short, stout bundle; pierced clamp at the muzzle; it spins up; 10 to 15 amber tracers a second; brass cases; barrels that glow dully after long fire; hits of sparks and earth, no explosions.
- **Decided — the railgun is a low naval turret of 2 by 2 tiles with two long rails side by side (director, with references),** so that one looks into the slot between them from above. The ribs light up from breech to muzzle; the shot is a needle of blue-white for an instant, with rings of vapour that hang along its path; everything on the line is pierced. *(Changed 2026-12-26: the railgun stands on 2 by 3 tiles and turns through 360 degrees. See addendum 48.)*

## 2026-12-26 (addendum 48) — one shot is one round, the railgun's size and its ammunition, the otters' gun at 80%, the shockwave launcher goes

### Ammunition (changes addendum 47)
- **Decided — one shot uses one round, in every gun (director).** Ops had proposed 3 for the autocannon, 20 for the railgun and 2 shells for a rocket; rejected, because a railgun does not fire twenty bullets at once. *Claude's reading:* by the same principle one rocket uses one high-explosive shell.
- **Decided — the autocannon is better by its rate of fire, its penetration and a round that hits as hard or a little harder (director).** *Ops, for testing:* 12 shots a second at a third more damage than a basic turret's shot, which is just the "eight times a basic turret" decided on 2026-12-22; penetration 50 as before.
- **Decided — a basic turret holds 150 rounds (director);** in a fight otters load it again by themselves. The autocannon holds 400 to 450 (outside draft, accepted by the director); *ops, for testing:* 450, about 37 seconds of fire. This replaces ops' 200.
- **Decided — accepted as proposed (director):** a batch of high-explosive shells is 2 steel and fuel worth 6; a discharge chip is a third of a day of left-over power, a pulse takes 1 and a beam 3; a batch of steel rounds takes no more than 10 minutes of game time.
- **The railgun's ammunition was left to ops by the director,** who leaned to chip and steel rounds together, thought of a round of its own as well, and finds it odd that a basic turret's small bullet should fit a railgun.
  - *Ops' choice, for testing:* **a slug cassette:** 6 heavy slugs with one discharge chip in it, made at the workbench from 10 steel and 1 chip. It is one thing to make, to carry and to push into the socket; the chip is visible in the gun and gives 6 shots, as the director described. It needs no second store in one turret.

### Guns
- **Decided — the railgun stands on 2 by 3 tiles and turns through 360 degrees (director),** since monsters end up at the wall, where a gun with a limited arc has no shot. Form (outside draft, accepted by the director): a turret on a high ring of 2 by 2, which alone turns, and behind it a low fixed deck of 2 by 1 with capacitors, cooling fins and the sockets for the chips; the rails pass above it. This replaces its size of 2 by 2.
  - *Proposed (ops, being drawn):* the ring stands on a wall block of 2 by 2 and the deck on the floor inside, where otters load it. The other way is a wall block of 2 by 3. *(Changed 2026-12-26: dropped; the whole railgun stands on a wall block of 2 by 3. See addendum 49.)*
- **Decided — the autocannon is 2 by 2 (director),** so that already in the demo it feels like another class of turret.
- **Decided — the pulse emitter is a turret of 1 by 1 and gets a design of its own (director).** *Leaning (outside draft):* it takes over pushing, stunning and stopping monsters that build a way up the wall. *Open:* whether it pushes; the earlier proposal was that it stops and does not push. *(Answered 2026-12-26: it stuns and does not push (Claude's reading); it never fires by itself. See addendum 49.)*
- **Decided — the otters' shockwave launcher and its charge go, for now (director).** This replaces "on hold" in addendum 47 and "the MVP's first item is a shockwave launcher" (2026-12-22).
- **Decided — an otter's gun is worth 70 to 90% of a plain basic turret (director);** the outside draft says 75 to 80. *Ops, for testing:* 80%, by a slower rate (0.625 s instead of 0.5 s) with the same bullet. With the rules of the shooting skill an otter draws level at level 6. From the 14th file on; the 13th still has 100%.

### Fighting on the move
- *Ops' measurement (about 8,000 raids, turrets silent while the anchor moves, nothing on standby):* at 0.8 against monsters on the wall driving lost 15 points more raids than standing on average, at 0.9 4 more, at 1.0 8 fewer. Small bases with basic turrets only do better standing; middle ones with mortars do a little better driving. Folding and lowering again and again, circling, and stopping at the first blow bring no gain.
- *For testing (ops):* 0.9 on the wall instead of 0.8; on the ground 0.5 stays. The flame turret keeps its full effect. A mortar's shell stays with the hull unless most of the monsters it would hit are on the ground.

### The 13th file's raids
- *Ops' measurement, numbers for testing:* monsters in the ordinary raids for a standard player's bot, before and now: 14/14, 20/24, 28/34, 36/47, 39/51, 43/57; the bunker 32/39. It holds 98% of the ordinary raids, 95% before. With the first turret, otters and walls alone the first raid is always held, the second in 18 of 20 games with dressed walls and 9 of 20 with plain ones, the third seldom.

## 2026-12-26 (addendum 49) — every gun stands on walls, large guns fire over the outer wall, and the pulse emitter

### Where guns stand
- **Decided — every turret stands on walls, those that fire in an arc too (director).** One rule for all, with a single exception.
  - 1 by 1, on one wall tile: basic turret, flame turret, mortar, prism, pulse emitter.
  - 2 by 2, on a block of wall of 2 by 2: thermite gun, rocket launcher, autocannon. The first two fire over walls and will mostly stand on inner walls. *(Changed 2026-12-26: the rocket launcher grows to 2 by 3. See addendum 53.)*
  - 2 by 3, on a block of wall of 2 by 3: railgun, its low deck included. This closes the open question of addendum 48 about the deck; ops' proposal to stand the deck on the floor is dropped.
  - The exception: the beam gun, 3 by 3, stands on the floor inside, like the generator, and fires through prisms.
  - *From the outside draft the director passed on:* otters and later carriers load a gun from a floor tile beside its wall block. A block walled in on all sides therefore cannot be loaded; one side stays open.
- **Decided — the large guns that fire straight (autocannon, railgun) fire over the outer wall that touches their block (director).** Their barrels are long and they stand high. So they can stand in a second row right behind the outer wall, which may carry small turrets itself. The reason (director): one broken tile of the outer wall no longer silences a large gun; to silence it, monsters have to break through two tiles of wall, and that still makes danger felt.
- **Decided — they fire over the whole straight line of that wall, not only over the tiles that touch the block (director, on ops' measurement).** A second layer of wall, or a wall that does not touch the block, blocks them as it blocks everyone.
  - *Ops' measurement, with the game's own sight code, a base of 18 by 9, the gun behind the middle of a long wall:* over the touching tiles only, it reaches 8 of the 18 tiles where monsters stand against that wall; over the whole line, 18 of 18. From a corner 6 and 17 of 17. Of the outside within 15 tiles it sees 45% and 56%; a basic turret on the outer wall sees 62%. One tile further in it sees nothing either way.
  - *Claude's reading:* the line ends where the wall turns; a gun in a corner touches two walls and fires over both. A tile of its own block that breaks still silences it (director, addendum 41).
  - Small turrets keep the rule they have: what stands behind a wall does not fire over it. The outside draft also said that prisms are blocked by walls; the decision that the beam goes from tower to tower high over the base stands.
- *When:* the rule is built together with the first of these guns in the game.

### The pulse emitter
- **Decided — form (director, with references):** a stout pillar on a round base, two tall panels with cut corners and a fine metal mesh as wings, between them on top a round searchlight and a small camera. Matt gunmetal; small high-voltage stickers are the only accent. One open socket at the back holds the discharge chip and breathes violet while it is loaded.
- **Decided — role (director):** it never fires by itself. The player points at one monster in range; around it a pulse bursts, 3 to 4 tiles in radius. Everything in it stands stunned, commanders stop strengthening others, a giant that others climb loses its hold. One discharge chip a shot. *Claude's reading:* it stuns and does not push, which closes that open question. *(Changed 2026-12-26: the skill is a field that stops everything in it for a time, not a single burst; 3 tiles of radius and 3 seconds, 4.5 and 5 after its upgrade. See addendum 51.)*
- **Decided — staging (director):** waiting, the searchlight throws a thin beam into the dark; it catches the chosen monster; waves of pressed air run along that light as one cone; the pulse bursts at the target; the searchlight sinks softly once and comes back. No fire, no laser, no lightning in all directions. *(Changed 2026-12-26: a field stands over the place while the pulse is poured on it, instead of a single burst. See addendum 51.)*
  - *Ops, for testing:* the searchlight is cold white, since pale yellow belongs to the thermite gun; it is looks only and changes no rule of sight.

### Smaller points
- *Ops:* in the box with the clock the lines that come and go now stand above, and the date and the speed buttons are the two lowest rows. Before, a line that appeared when the dark began pushed the buttons by 17 pixels, and a click on a speed could open another window.
- *Ops' measurement, otters' guns at 80% with the monsters of the 13th file (20 games each):* too hard. Alive after day 16: the sensible bot 6 instead of 16, the standard bot 9 instead of 16. Smaller numbers of monsters are being measured for the 14th file.
- The 13th file was handed out on 2026-12-26 at 06:05 UTC.

## 2026-12-26 (addendum 50) — a smooth view, the autocannon's price, the turret's price stays, the pulse without fantasy, and old guidance cleared

### The view
- **Decided — in a fight on the road the view follows the base, on the condition that it follows smoothly; and the view moves smoothly at all times, in a fight and in peace (director).** Judgements stay on whole tiles; what is seen glides. In peace by day the view rests on the ground while the machine drives, as before.
  - *Claude's reading:* if the player has moved the view elsewhere and the machine is not in the picture, it is not dragged along. When the raid ends the view comes to rest on the ground again.
  - *Ops, for testing:* taking up and giving back the machine's speed takes about half a second.
- *Found in play (13-1): by day, with the base sent off and the view on its goal, the background trembled at 12 times speed.* Cause: above normal speed a picture is blended with the one before, and the old one was laid by the machine's place and not by the ground's. Mended for the 14th file.

### The autocannon in the game (after the 14th file)
- **Decided — the rules of the autocannon are built now, beside the 14th file, and go into the file after it (director).** Its look follows when its rounds are finished.
- **Approved, for testing (director):** 160 steel and 12 components at the workbench, the block of four wall tiles apart; research of 24 hours that opens after the generator's second tier. *Reason (ops):* it draws 40 kW and a first generator gives 50, so open from the start it would make the early raids too easy.
  - *Ops, for testing:* 8 hours at the workbench, 20 minutes to mount.
  - *Ops' readings:* walls of rooms that are not part of the outer line block it; a door in the outer line counts as part of the line; it fires by itself and can be pointed at one monster by hand; the three steps of hit chance on the move hold for it.
- **Decided — the six weapon looks are brought together on one firing range (director),** to find where flashes, colours and cost collide. Nothing of it goes into the game yet.

### The basic turret keeps its price
- **Decided — 40 steel and no component (director, on ops' measurement).** The director had thought of adding one component so that early raids rest on otters and walls.
  - *Ops' measurement (40 seeds a cell, rules of the 13th file, otters' guns at 80%, monsters as below, to day 16), 40 steel against 40 steel and 1 component:* alive on day 16: the standard bot 31 against 22 of 40, the sensible one 31 against 30. The second turret stands about 0.6 days later. It is a price that falls on the slower player only.
  - *Held at a fixed number of turrets (20 seeds):* two turrets carry through the second raid for the standard bot (19 of 20; the sensible one 13 of 20); from the third on every turret tells. With six, 7 and 5 of 20 live to day 16.
- *For testing (ops), monsters in raids from the 14th file on:* 3.5 for each otter and a start signal of 42, with otters' guns at 80%.

### Smaller readings for the 14th file *(Claude's, for testing; told to the director)*
- During the 5 seconds in which the anchor moves turrets are silent but go on reloading.
- If the fuel runs out in a raid the player gives the word to go on; once the dark era has begun, a machine that ran dry sets off by itself as soon as it has fuel.
- Digging fuel by hand: rocks marked by the player come first; an otter can be sent to a marked field or rock.
- The refinery's card says that a first generator does not burn refined fuel; the window about the dark era says how many more fuel tanks are needed.
- A call for help ends 6 hours before the dark era.

### Looks
- **Decided — the pulse emitter is less of a fantasy (director):** built on what a strong pulse that slows and confuses would really do, chiefly a strong shimmer of the air that lasts, with a little of a spell in it. The violet stays: it is no other weapon's colour. *(Changed 2026-12-26: the pulse is to look more destructive, like a supernatural power; the violet stays. See addendum 54.)*
  - *Ops, for testing:* sand in the radius stands up in needles like iron filings, trembles, and falls when the stun ends; by night the red eyes in the radius go out together and come back one by one; pale thin discharges; air drawn in for 0.1 s before it bursts. "Confusion" is looks only, no rule. The mesh is dark bare steel at rest. *(Changed 2026-12-26: sand hangs knee-high in the air with ripples in it, red eyes go almost out, and the sand drops at the end. See addendum 51.)*
- **Decided — the thermite gun's staging is good (director),** except for the cold ground by night, which looked like burnt bread. *Mended in round 9:* the cold iron and slag shone by themselves.

### How the work runs
- **Decided — faults found in play go to a session of their own at high effort; the ops session leads and stays free to talk (director).**
- *Ops' rule, told to the director:* whatever changes game code, or goes back and forth, runs in a session of its own; what changes no code and ends in one go (records, research, reviews) runs in the background.
- **Decided — old guidance is cleared up (director, after an audit):** the guides name the trunk, one clock and the present effort levels; old lines of this log get a note; a list says which branches live; nothing is deleted. The rule "nothing is built before the director approves it" stays as it is.

## 2026-12-26 (addendum 51) — upgrades of turrets, a pulse that stops things, and where the looks stand

### Upgrades of turrets
- **Decided — upgrades of turrets matter much more than upgrades of the otters' weapons (director).**
- **Decided — the flame turret has an upgrade that burns high-grade fuel (director);** the plain one goes on burning refined fuel. A late base then need not keep refined fuel aside for its flame turrets.
  - It heats faster and so gets hotter bodies hotter; its flame rises from deep orange to bright gold, white only at the nozzle. It does NOT leave burning matter on what it hits: that is the thermite gun's.
  - Research, materials and the change of form follow real flame-throwing technique.
  - **Approved as ops' reading, for testing:** no highest temperature for each fire, as decided before, so the upgrade raises the speed of heating, and the common ceiling of 1,000 degrees is raised with it; reach as before; the rest between bursts 2 s instead of 3 is tried first; blue-white only in the small pilot flame, since it is the railgun's colour; the name "high-pressure flame gun" (고압 화염포), with a silver bottle of oxygen; it is changed on the spot, as walls are.
  - **When (approved):** together with the thermite gun, high-grade fuel and monsters with thicker shells. *Ops' note:* today a shelled monster is as soft as it gets after about 1 second in the flame, so the upgrade would change nothing.

### The pulse emitter stops things
- **Decided — the pulse emitter's skill becomes a field that stops everything in it (director):** the air shimmers while a huge pulse is poured over the place, and monsters stand still. No shaking on the spot: that looks cheap. It is made for combinations: pulse, then the beam or massed fire. This changes the single burst of addendum 49.
  - **Approved, for testing:** one skill without modes; 3 seconds and 3 tiles of radius, after its upgrade 5 seconds and 4.5 tiles; a big body wakes sooner, but what it was concentrating on breaks at once; one discharge chip, whether the upgrade takes 1 or 2 is measured. Its rules are built after the 14th file.
  - **Approved, look:** sand hangs knee-high in the air; ripples in the sand, no rings of light; bodies slow within 0.2 s and stand pressed down; red eyes go almost out; the sand drops at the end. *(Changed 2026-12-26: stones and small bodies hang in the air; the combed sand is removed. See addendum 54.)*
- **Decided — a second electromagnetic weapon waits until there is a really good idea (director).**

### Looks
- **Decided — the thermite gun is final with round 9 (director).** *(Changed 2026-12-26: the staging stays; the body and what comes out at the launch are made anew. See addendum 53.)*
- **Decided — the rocket launcher is still a little short of it (director);** the beam's direction is right, but where it lands it looks like cotton wool or steam: less haze, a sharper core (director, agreeing with an outside assistant).

## 2026-12-26 (addendum 52) — six weapons on one range, and the next round of railgun and autocannon

### Weapons that fire together
- **Decided — the plan for six weapons that disturb each other in the picture is started (director).** No exceptions for pairs of weapons: every weapon writes to and reads from shared parts.
- **Decided — more working sessions are welcome where that is faster (director).** *Ops' split:* one session joins the weapons (order by height, light, wind, a ceiling for smoke), one has the ground (heat, soot, craters), one the test scenes, the limits and a speed test for the director's own computer.
- *Measurement:* all six stand on one base (`claude/build-3-fast-look`, 414b982); each looks as it did alone. Effects take 1.7 ms in the middle and 9.6 ms at worst with all six firing (aim: 3 and 6), without a graphics card.
- **Decided — four additions to the rocket launcher (director):** smoke throws a shadow by day, the rockets' trails, craters, and earth that leaps up before the fire.

### Railgun, round 3
- **Decided — the shot is too weak (director):** the round is so fast and hot that it reads as a very long thin blue ellipse or a line; the gun is brighter when it fires after charging; the sonic boom is driven as far as it goes. Whether the boom also knocks monsters over is open.
- **Decided — the body is tuned too (director; its direction stays):** two separate rails that get very slightly thinner toward the end, coils that spread less toward the end, blue light inside. This takes back the word of ops that the body was final.

### Autocannon, round 4
- **Decided — the shape is right, but it is too big (director).** Only what turns gets smaller, by 20 to 25 %; the barrels keep their length, so that it is plain to see that it fires over a wall of one tile.
- **Decided — a round that hits a monster ends there, with a visible strike (director);** the same goes for the basic turret.

### Shapes of the weapons
- **Decided — after seeing the weapons side by side, some of them are tuned a little, in shape only (director).** Which ones and how is open.

### Smaller things
- *[for testing]* (ops, told to the director) "Harvest now" goes before ordinary work.
- *Ops' note:* the independent review of file 13-1 found nothing fatal; one middling and four small faults went to the session for faults.

### How the work runs
- **Decided — ordinary work that leads code runs at medium effort, but hard work that would be costly to do over runs at high (director).** For now the working sessions stay at high.

## 2026-12-26 (addendum 53) — new bodies for the rocket launcher and the thermite gun

- **Decided — the order of rank that the bodies must show at a glance (director):** basic turret < mortar and flame turret < autocannon < thermite gun < rocket launcher and railgun. *Claude's reading:* the beam gun, 3 by 3, stays above them. *(Changed 2026-12-26: the railgun ranks above the rocket launcher. See addendum 54.)*
- **Decided — the rocket launcher grows to 2 by 3 tiles, as the railgun (director).** This replaces its 2 by 2 of addendum 49. *Claude's reading:* it stands on a wall block of 2 by 3; the bundle turns on the front 2 by 2, and a low fixed deck of 2 by 1 with spare rockets lies behind it.
  - *Ops, for testing:* twelve tubes stay to be seen as tubes, held by an armoured frame, so that "an open bundle, not a box" still holds; tips of rockets show in the mouths, in ochre and not in red, since red belongs to the eyes; the blast plate turns with the bundle and is not fixed on the deck, since the launcher turns through the full circle. *(Changed 2026-12-26: the tubes lie inside an armoured pod. See addendum 54.)* *(Changed 2026-12-26: two long pods of six tubes replace the armoured single pod. See addendum 56.)*
- **Decided — the thermite gun must stop looking like a large mortar; its form follows how such a thing would really work (director).** It stays 2 by 2 and is the great relative of the flame turret.
  - *From an outside draft sent on by the director, checked by ops, for testing:* no barrel; an open inclined rail with one canister in plain sight, pushed off by a ram, then the next one comes up. This replaces the short thick barrel, the rack of three and the recoil cylinders of 2026-12-26. *(Changed 2026-12-26: replaced by two side tanks, a crucible and a throat. See addendum 54.)*
  - *Ops' change:* the two vessels beside the rail hold pressed gas that drives the ram, not oxidiser and fuel: thermite carries its own oxygen. A clamp heats the canister before it goes, since thermite is hard to light. *(Changed 2026-12-26: replaced by two side tanks, a crucible and a throat. See addendum 54.)*
- The staging of both stays as approved, but for the flash and the gas at the barrel's mouth of the thermite gun, which has no mouth any more.
- **Leaning — the railgun may be matched to them (director):** looked at again when both new bodies are there.

## 2026-12-26 (addendum 54) — weapons that shoot the material itself, a beam that bears down, a stronger pulse

### Thermite gun and flame turret
- **Decided — both shoot the material they are loaded with, not a warhead (director):** nothing on the thermite gun may look packed.
  - *From an outside draft sent on by the director, checked by ops, for testing:* two side tanks of high-grade fuel, a ceramic crucible in the middle where the charge is lit and boils, as in thermite welding, and a rectangular throat that throws one lump of liquid iron. The lump tears itself apart in the air; the approved rain of iron after that stays. This replaces the open rail, the ram and the canister of addendum 53.
  - *Ops' change:* the throat leans about 35 degrees upward, so that the player, who looks from above, sees the white iron when it opens.
- **Trial (director agrees) — from a turret's body one sees what it eats and about how much is left.** The director's condition: it must not make a design odd. *Ops:* only through parts the machine needs anyway, no gauges or numbers; each weapon is shown with and without it and the director picks one by one.

### Beam
- **Decided — the direction of beam 5 is approved with great praise, and the white core stays 5 tiles wide, the same as the place it hurts (director).**
- **Decided — the beam bears down two or three times during its five seconds, each time with a shock wave; its damage stays even (director).** *(Changed 2026-12-26: the two or three pushes are taken back. See addendum 56.)*
  - *Ops, for testing:* at 0, 1.6 and 3.22 seconds; calmer between them; the beam tightens for 0.15 s before each; the third does not ease off and ends when the light snaps off; the core grows from about 4 tiles to 4.5 and 5. *(Changed 2026-12-26: the two or three pushes are taken back. See addendum 56.)*

### Pulse emitter
- **Decided — the pulse is to look more destructive, like a supernatural power (director).** This is newer than "less of a fantasy" of addendum 50 and wins where they clash. The violet stays. It still does no damage *(Claude's reading: the director spoke of looks only)*.
  - *From an outside draft, checked by ops, for testing:* everything is drawn in, then the ground is slammed down as by a fist; space bends in the field; stones and small bodies are lifted and hang still, big bodies are pressed flat; at the end all of it drops at once. The combed sand is removed. Left out by ops: stones that circle, concentric circles, a blue-white rim, splinters of glass. *(Changed 2026-12-26: the pulse acts on monsters and on the air, not on the ground. See addendum 56.)*

### Rocket launcher
- **Decided — the staging is practically passed (director).** *Ops:* only the smoke of the last seconds is thinned so that monsters are seen.
- **Decided — the railgun ranks above the rocket launcher (director):** it uses special rounds and discharge chips, the launcher only the mortar's shells. This settles the order of addendum 53, where both stood on one step.
- **Decided — the direction of the new body is right, but it looks flat and awkward beside the railgun and is made again (director).**
  - *From an outside draft, checked by ops, for testing:* the twelve tubes lie inside an armoured pod with sunk mouths; spare rockets under a half-closed hatch; dark steel and olive. This replaces "an open bundle, not a box" of addendum 41. *Ops' change:* deep slots in the roof, since a plain roof looks flat from above. *(Changed 2026-12-26: two long pods of six tubes replace the armoured single pod. See addendum 56.)*

### Autocannon
- **Decided — rounds that end in the body are right, but the staging is still at the level of an ordinary turret (director).**
  - *From an outside draft, checked by ops, for testing:* a dense spread curtain of fire, a much larger torn muzzle flame, ground ploughed up where it lands, barrels that glow after about 3 seconds. Rate and damage do not change. *Ops' changes:* no star or cross, a steady light instead of one that beats, no sparks behind the body.

### File 14, numbers set by ops for testing
- The second tier of the generator takes refined fuel first; a refinery keeps 20 refined fuel in store unless told otherwise.
- The amount a base without fuel is told it needs to leave is the way to the field plus 5 hours of standing. *Measurement:* 5 of 8 dry bases reached a new field with 20 pieces, 8 of 8 with 30.
- During a raid the button that starts an empty base's generator is red.

### Faults, for the file after the 14th (ops)
- Monsters shall attack an otter who is walled in without a free tile beside it by breaking what surrounds it; today they stop and the raid ends for nothing.

## 2026-12-26 (addendum 55) — how far the demo goes, battles inside the first dark era, a turret cooler, traces of a battle, sound

### The demo
- **Decided — the demo planned for February goes as far as the autocannon; the great weapons are not in its regular game (director).** The rocket launcher, thermite gun, railgun and beam are a hook for the tutorial and the trailer, to show that the game really plays like that. Up to the autocannon and the long great battles of the first dark era it should take a skilled player a little over two hours.
  - *Proposed (ops), set aside for the full game:* the order of research, prices and ammunition of the great weapons.
  - *Ops' measurement (the 12th game, days 6 to 15):* a quiet day took the director 80 to 125 real seconds, a day with a raid 160 to 290; the end of the first dark era would then be reached after about 75 to 90 minutes.
- **Decided — the great battles at the end of the demo happen inside the first dark era, while the machine drives (director).** This takes back "the dark era brings no new events" of addendum 6.
  - *Trial (ops' proposal; the director ordered that bots try it):* the first day quiet; one chase in the second night, as large as the last raid before the dark; 1.2 times that in the third night; 1.5 to 2 times that in the last hours of the fourth day, until the light returns. Two and three days of dark are measured beside four.
- **Decided — the length and the time of the dark era and the whole tempo of the game are open to change at this early stage (director).**

### File 14: fourteen readings by Claude, looked at by the director
- **Decided — two of them change:** monsters rest 6 hours beside the bunker after an ordinary raid that ended there, not 2; the notice of low fuel counts the engine's share while the machine drives.
- **Approved — the other twelve stay as built (director: "as recommended").**
- *Ops, for testing, in the file after the 14th:* a derrick on a fuel field gives 8 an hour, not 6. *Measurement (200 games, two modules):* nobody was swallowed and no generator stopped; the share of time that has to be spent on fields falls from 55 to 59% to 39 to 42%.

### The turret cooler (after the 15th file)
- **Decided — one common part, the turret cooler, for the turrets that fire fast: railgun, autocannon, basic turret (director).** It raises the limit of the rate of fire. Without it nothing overheats and nothing is punished: a turret's own cooling and the air carry its ordinary rate, and its barrel glows. The player is expected to fit it to a railgun first, then an autocannon, then a basic turret.
- **Decided — research after refinery and autocannon (director, on ops' proposal);** *for testing:* 24 hours.
- **Agreed (director), for testing — price: 40 steel, 4 components, 10 refined fuel.** *Ops' reason:* a third more fire is worth about 69 steel on an autocannon and 14 on a basic turret, so the price itself makes the order above.
- **Open — how much it gives.** The director asks whether 35% is right and would move price and gain together. *Trial:* 35% at that price against 50% at 60 steel, 6 components and 15 refined fuel. *Ops, for testing:* one number for all three turrets; the extra draw is a fixed 4 kW, because a draw in proportion would eat the gain whenever power is short. *(Answered 2026-12-26: settled: 30% more shots for 20% more power; the fixed 4 kW goes. See addendum 56.)*
- *From an outside draft, for testing:* it can be taken off and fitted elsewhere; it looks like a closed oil cooler with copper fins.

### Traces and details of battle
- **Decided — what is left in a weapon can be seen on the weapon itself (director),** together with the trial of ammunition. *Ops' change to an outside draft:* the last rounds are not red, because red belongs to the monsters' eyes; pale green is proposed.
- **Decided — the base's lights sag when a railgun fires (director).** *Ops:* one soft dip of about half a second, shared by all railguns that fire together; it does not count as one more flash.
- **Decided — the traces of a battle stay (director):** on the ground *(ops:)* as long as the machine stands there, since raids come by day too; soot on a wall until it is repaired.
- **Decided — empty cases are gathered in a light way (director).** They fall inside the base and pile up *(from an outside draft)*; gathering comes with the carrying robot and gives 10 to 15% of the steel, for testing. Nothing is lost by leaving them. *Ops' count:* an early raid would give back 1 to 3 steel, so it is a picture and not an income.
- **Dropped (director) — cooling that depends on the weather.** No weather is planned.
- **Decided — turrets get no health of their own (the director sees no use for it; the wall under them is what falls).** *Claude's reading:* the sparks at the foot of a turret on a weak wall go as well, since the weakest walls already show a bar.
- *On hold:* a rack of ready ammunition behind a turret that can blow up; looked at again once ammunition has been played.

### Sound
- **Decided — sound and music are not urgent, but are prepared now (director).** Music may be made in code or come from open sources that fully allow commercial use.
- **Decided — after a battle the music holds back for a moment (director);** *for testing:* two real seconds with cooling metal, a last case, embers.
- *Ops:* the music follows the situation and not day or night, since a quiet day lasts a minute at the highest speed. Raw music files in this public repository only under CC0.

## 2026-12-26 (addendum 56) — the first dark era on day 29, the demo, the great base, the names, ammunition now, and the weapons' looks

- **Decided, for testing — the turret cooler gives 30% more shots for 20% more power (director).** The director's reason: if power grew as much as fire, it would hardly be worth having; and a gun that makes more heat should need more power for its cooling, so the draw is a share of the turret's own. Price as in addendum 55; it can be taken off and fitted elsewhere. For a railgun this is a pause 23% shorter. This settles what addendum 55 left open and replaces ops' fixed 4 kW.
  - *Ops' count:* a basic turret then draws 12 kW and an autocannon 48. With 8 basic turrets and one autocannon it is 15% more fire in all with enough power, and still about 8% when 90 kW have to serve 120. A magazine of 450 lasts 29 seconds, not 37.
- **Decided — body 3 of the railgun is final, with six slots that empty shot by shot (director).**
  - The director wished for a gap that widens a little toward the mouth and asked whether that is wrong. *Ops:* the faces that carry the current stay parallel, because the slug has to touch both; the casing around them grows thinner and its upper inner edge is cut back, so that the opening seems a little wider from above.
- **Decided — body 3 of the rocket launcher is the right one, but it feels packed too tightly (director).** *From an outside draft, checked by ops, for testing:* the olive plates of the roof go; the backs of the tubes show under two thick bands; dull brass tips in loaded tubes; faint light on the edges by night.
- **Decided — the thermite gun's shot of body 3 stays, its look at rest changes (director, on ops' proposal):** one thick lid with set runs of iron instead of a grid that looked like a manhole; a longer, thicker throat over the wall; crucible and throat larger on the same tiles, heavier than the autocannon. The fuel windows stay.
- **Decided — the first dark era comes later than day 25 (director).** *Ops, for testing:* day 29, still four days long; one raid more fits before it, near day 28. In the file of the morning of 2026-12-27; the day is settled after the director has played it.
- **Order (director): ammunition after that.** As in addendum 46 it follows the smelter that runs by itself and the carrier. *(Changed 2026-12-26: see "Ammunition comes now" below.)*
- **Decided — the pulse acts on monsters and on the air, on space itself, not on the ground, like strong telekinesis (director, on round 6).** *Ops, for testing:* no impact, no light on the floor, no cracks or torn stones; space clenches for an instant, all monsters are plucked off the ground together and hang gripped over their own shadows, the air bends in slow waves, then they drop together. Stills first.
- **Decided — beam 6 is a step back; beam 5 is the base again (director).** The three pushes look contrived; wanted is an output that is alive by itself, as in reality, with a slight tilt. This takes back the two or three pushes of addendum 54. *Ops, for testing:* never thinner than its base; an unbroken waver of 8 to 10%; the foot drifts by up to 0.3 tiles; one or two surges at irregular times without a warning; fewer, sunken cracks. The abrupt end stays.
- **Decided — the look of autocannon 5 is accepted but for hits close to the wall (director).** One more round: near the muzzle the streak reaches to the body, sparks go one way; then it is closed.
- **Leaning — scope of the demo (director, with an outside draft):** basic turret, mortar, flame turret, autocannon and cooler in the regular game; the great weapons in two hooks that the director likes very much: a prologue of about 3 minutes on the great base before it breaks, and a showpiece on a fully armed base that opens when the demo is finished; one great base serves both and the trailer. Advanced furniture is made by light changes to what exists. Tuning only until the director gives the word; no large work starts.
- **Decided — at the end of the prologue the great base breaks apart by itself; the player does not pull a lever to detach the two modules (director).** This changes the story of addendum 31, in which some detach two modules and flee. *Proposed (ops, not answered yet):* the front gives way, the outer modules go dark one after another, and something that is never shown tears the base; the first dark era lets the player understand it.
- **Plan (director):** the great base is finished for certain in the week of 2026-12-28, and a trailer is made after it, with the shots composed by the director and rendered by code in the same loop as the weapons. *Ops' answer:* agreed for a first cut; the final cut waits for sound and for the otters' final looks.
- *Ops, for testing:* cooling iron goes from white over yellow to a dull orange and black, never red, since red belongs to the eyes. Shown to the director in a pair of pictures (ground 3).
- **Decided — the soundscape made in code is the music of the demo; it is refined, not replaced by tunes (director, after listening).** *Reason:* it fits the game at least as well as music proper.
- **Order (director): the file of 2026-12-27 has the music and a first set of effects** for clicks, work, alarms and weapons, rough allowed; the director tunes the weapons' sounds by ear afterwards. *Ops, for testing:* autocannon and flame are running voices, not single shots; effects thin out at high game speed; a listening board with three versions of each weapon.
- **Decided — the rocket launcher becomes two long pods of six tubes each beside a narrow core, longer than before (director);** its single box looked flat beside the railgun. *Ops, for testing:* the pods lie low at rest so that their length shows from above, mouths cut at a slant, 2.4 to 2.6 tiles long as seen, the railgun stays longer; the pods fire in turn. This replaces the armoured single pod of addendum 54. The footprint stays 2 by 3.
- **Decided — the thermite gun stays as compact as body 4 (director):** it need not be bulkier than the autocannon; the flame turret too is no larger than the basic turret, since both are special weapons. Body 4's size, outline and shot stand. It is set apart by fineness: amber fuel windows that read at game size, a very weak deep-orange glow of the crucible at rest, true copper pipes, an edge light by night *(from an outside draft sent on by the director; strengths for testing)*. The rank of great weapons is one of role and make, not of bulk alone *(Claude's reading)*.
- **Decided — the great base is a shape that a player can really build in the game; no bridges (director).** *Ops:* modules may be joined at any offset along at least one tile of edge, so stepped and tapering outlines are legal; only the cap on modules is lifted for the pictures. The two modules that flee tear off along their seam. Bridges are not planned for the game: they cost, are weak and give nothing that a joined module does not.
- **Decided — the wind of a railgun shot throws small monsters over (director, on ops' proposal):** those within 1 tile beside the slug's path lie for about 1 second, without damage; armoured and giant monsters stay on their feet. *Tiles and time for testing.* It is built when the railgun enters the game, not now.

- **The great base as a battleship.** Decided (director): design it much closer to the typical shape of a battleship, even if it has to be larger than nine modules. *(Ops' note: everything else stays: only what a player can build, no bridges. The limit on the number of modules is lifted for this base of the trailer and the prologue only; the limits of the game itself do not change.)*

- **Fuel out of bare ground is dug last.** Decided (director): among jobs of the same priority in the work table, digging fuel out of bare ground comes after all others. Why: a mark on bare ground never ends, so three marked tiles kept all three otters digging while two ordered turrets and the research waited. Rocks, ore veins and shale fields keep their place; raising the mark for digging still puts it first. From the file after the morning file of 2026-12-27 on.

- **The thermite gun is finished.** Decided (director): body 4-1 with its firing is confirmed: the small 2x2 body, amber fuel windows, a faint deep glow at rest, copper pipes. Where it turns beside a rocket launcher or a railgun a small overlap is accepted; there is no rule of a free tile *(Ops' note)*.
- **The battleship base (continued).** Decided (director): it need not be symmetrical, and the number of its modules is limited to what a very late base with 1 beam gun, 2 railguns, 4 rocket launchers, 6 thermite guns, smaller weapons, 8 otters and several robots would really need.
- **Trailer.** Decided (director): made by code; besides the view from above it is to have photorealistic 3D shots. A trial of one such shot is authorised. The director writes the scenario.
- **Also authorised (director, 2026-12-26):** making battles of 500 monsters smooth without taking anything from the picture; a read-only survey for tidying the repository; research on a Steam demo in February; an independent review of the morning file.

- **Empty cases pile up, and a gun shows what it has left.** Decided (director): under fire the cases of the guns lie scattered, then in a layer, then in a heap on the floor behind them, and fade after a day without a shot; for the look only. The thick heap comes only after about one large raid *[for testing]*. The autocannon shows its remaining rounds in the trough and hopper it already has; the basic turret gets a small slot behind the gun with its next five rounds (its approved look changes by that slot). The mortar shows nothing. Until ammunition is a rule both show "full".

- **Autocannon at the foot of the wall.** Trial authorised (director): the bots compare (1) it shoots first at monsters a little way off when there are any, and otherwise at those close by; (2) it cannot shoot at all below a certain distance, a smaller one than the mortar's. The director doubts (2): it fits the gun's use less and may upset the balance. What shows no balance problem goes into the game. *(Answered 2026-12-26: tried; neither rule goes in. See "Autocannon at the foot of the wall: neither rule goes in" below.)*
- **Generator.** Leaning (director): it does not end at tier 3; up to six tiers are thought of, matching the six steps of the wall. Output, price and number of modules of tiers 3 to 6 are open.
- **Demo and festival.** Decided (director): registration with Steam begins on Monday 2026-12-28; the demo comes out in February; small corrections and publicity follow; the Steam Next Fest of June 2027 is the main push for wishlists. *Ops' note, from Steam's own pages:* the February festival is cancelled; the June one runs 14 to 21 June, registration closes on 25 April; one festival per game.
- **The battleship base (continued).** Decided (director): outline 3 of the second sheet: 13 modules, short and heavy, a thick superstructure, slightly asymmetrical. Its weak spots are covered by basic turrets, autocannons and flame turrets together; the strategic weapons are placed so that guns of the same kind overlap as little as possible (launchers among launchers, thermite guns among thermite guns, railguns among railguns); different kinds may overlap, and the beam defends the whole base.
- **The battleship base (continued).** Decided (director): a small change of the hull or of guns' places is welcome where it makes the defence much better; three railguns; up to six pulse emitters, for the pulse emitter ranks with the autocannon and not with the great guns; the whole as a real player would build it.
- **Arc weapons stand further in.** Decided (director, on outside advice), for the battleship base: rocket launchers and thermite guns stand on inner walls or blocks, so that their blind ring falls inside the hull and they reach the foot of the outer wall. Railguns: two side by side at the bow and one aft at the upper left. *Ops' note:* how far in is computed, near the size of the blind ring and not a whole module. *(Changed 2026-12-26: the railgun places are changed, the twins at the bow are dropped. See "The great base is arranged for use first" below.)*
- **The rocket launcher's body.** Decided (director): body 5, two pods of six, 2 tiles wide, is confirmed in form and surface. Only the elevation changes: at rest 10 to 15 degrees, firing 32 to 38 degrees, so that the lift is seen and the tubes do not stare at the sky.
- **The battleship's guns are settled.** Decided (director): thermite guns right behind the outer wall (2 tiles in), rocket launchers 4 tiles in, six pulse emitters, three railguns. Ranges of the great guns are still assumed. *(Changed 2026-12-26: the places are changed. See "The great base is arranged for use first" below.)*
- **The rocket launcher's body is final in form.** Decided (director): body 5-1: a front cut almost square, 12 degrees at rest and 36 when firing. The colour gets one finish on outside advice: dark army olive on the back plates, darker gunmetal for frames and tubes, two seams, a little soot. A thin faded ochre band is shown with and without before it is chosen.
- **The rocket launcher's paint.** Decided (director): body 5-2, dark army olive with gunmetal, joints and soot, is the base. The ochre band is dropped. Trial — a wider band in matt, subdued oxide red (never glowing), as the weapon's own colour; the director picks between this and no band.
- **One subdued colour for each great weapon.** Leaning (outside advice passed on by the director): thermite copper and amber, railgun blue, pulse violet, beam white, rockets oxide red.
- **Colours of the main weapons.** Decided (director's wish): no showy colours, yet each main weapon can be told apart by its colour. The colour list above stays a leaning until the six are seen side by side.
- **Names.** Leaning (director's plan): the game is to be called "Bifrost Gate"; the great beam gun "Bifrost Tower", the prism tower "Bifrost Prism". The director sees the bridge of light, the skill's picture and the story (the old relay of the earlier game, dark era and bright era) all pointing to this name. "Night Machine" stays the working title in the repository until a proper name and trademark check. *Ops' note:* a first web search found no game of exactly this name; two others carry "Bifrost" in the title on Steam.
- **Bodies of the beam's two buildings.** The director wants them designed anew, as the most important tower and as centre of the trailer. Four pairs are being drawn; the light itself stays as in beam 7.
- **Traces of a battle.** *[for testing]* What great weapons leave on the ground stays until the base drives away; soot on an undamaged wall fades over about one game day. Not in the game yet.
- **The great base is arranged for use first (director).** Decided: romance and use together. No guns placed for their looks; the railguns as twins at the bow are dropped. Large guns that fire straight stand in the second row behind the outer wall (addendum 49), for instance on the inner 2 by 2 of a 3 by 3 block of wall at a corner (director's example). Fields, furniture and the generator are placed anew as a skilled player would; the generator stands in the middle. *Claude's reading:* then the two modules that survive the prologue lie in the middle and everything round them breaks away. This changes "the thermite, launcher and railgun places are settled" above.
- **The rocket launcher is final.** Decided (director): one wide band in matt oxide red on each pod (version C of body 5-3). Form, angles and paint are closed.
- **Sound on small loudspeakers.** Decided (director, after listening on the PC used for play): version B: overtones that carry the deep sounds on small loudspeakers, and a higher default loudness. *Ops' note:* version A was faint or not heard there.
- **Bifrost Tower, second round.** The director answered the first four rough pairs with two concept drawings and asked for variations based on them: four steel petals that open round a core of glass, a claw turret, a split obelisk, and a prism in an open frame. Not chosen yet. (The drawings stay out of the repository.)
- **Great base, third arrangement: direction approved** (director, on a rough plan; details still open). Railguns and autocannons on the inner 2x2 of the corner blocks, firing over both outer walls, small guns on the outer wall; three railguns spread over three sectors; the generator in the middle with the fuel round it and the refinery next door; growing room, kitchen and eight single bedrooms in a row inside; smelting beside the miners' doors.
- **Bifrost Tower, third round.** Decided (director): the pointed forms (pyramid, petals, claws) are dropped; they look stuck in the floor and are of another make than the other great guns. New direction: a long rectangular optical gun with cut corners on a high octagonal pillar with hydraulics; an open frame with four lenses in a line; at rest drawn back under two covers with a thin white line, on charging the covers slide apart, the barrel runs out and the lenses light one after the other; three chip slots; the prism in an angular frame on an octagonal pillar. *Ops, for testing:* lenses smaller toward the front; a second version hung in a fork. *(Changed 2026-12-26: dropped; see the fourth round below.)*
- **No analysis on the end screen.** Decided (director): the ops session's proposal to show three facts about why the base fell is refused. Even plain facts, once chosen for the player, feel like a lecture and break the mood. Lack of power and weak sides must be readable on the screen during the fight, not in words afterwards. The end screen stays plain; simple records (days survived, raids held, monsters killed) may come later, for the demo's finish.
- **Autocannon at the foot of the wall: neither rule goes in.** *Ops' measurement (hard scripted raids, 100 seeds each, gun on the hull):* held 73 with the rule of today, 35 and 27 with two forms of "first at monsters a little way off", 35 with "not below a certain distance"; with flame turrets beside it 64, 25, 13 and 25. The director's condition was that no balance problem shows, so today's rule stays *(ops, reported to the director)*. The changes of its look for shots close to the wall stand.
- **Trailer and prologue: the last picture is the base the game starts with.** Decided (director): two modules side by side, the generator in the right one, the torn seam. The great base should show something like it in a natural way, but loosely: licence of a trailer is allowed, tiles need not match, and a generator of a high tier may simply be one of tier 1 afterwards. *Ops:* in plan 3-2 of the great base the generator's module and the module left of it lie side by side; nothing more is forced.
- **Ammunition comes now.** Decided (director): ammunition for the basic turret, the autocannon, the flame turret and the mortar goes into the file of the morning of 2026-12-27 if it can be made safe by then; amounts are balanced by measurement. This takes back the order above and in addendum 46: it no longer waits for the smelter that runs by itself and the carrier. The kinds of addendum 47 and the stores of addendum 48 stand.
  - **Decided (director): a turret that has just been built is empty** and has to be loaded. The turret the game starts with is full.
  - *Claude's reading:* the otters' own guns stay without ammunition in this file, because the director named the four turrets only; that they get it is still decided (addendum 47).
  - *Ops, for testing:* 100 steel rounds for 2 steel in 10 minutes; 5 shells for 2 steel and heat 6 in 20 minutes; the mortar holds 12 shells, the flame turret 10 refined fuel for 60 seconds of fire; 200 rounds lie at the start. Between raids turrets under two thirds are filled as a carrying job; in a raid the nearest free otter fills one under a third, at most a third of the crew at once. Moved turrets keep their rounds, those taken down give them back, those whose wall falls lose them. An empty turret does not aim and draws no power. No stock is set at the start; a notice says when rounds run out. *(Changed 2026-12-26: every turret that is not full; see addendum 57.)*
  - *Ops' measurement (first 6 to 8 games a style):* all turrets of a base together fire 50 to 80 rounds in the first raid, 200 to 320 in the second and third, 435 to 560 with an autocannon; a turret that is full at the alarm does not run dry in raids 1 to 7. Steel is scarcest on days 5 to 11.
- **Bifrost Tower, fourth round.** The director dropped the gun on a pole as well: a head on a pillar reads as a surveillance camera or a street lamp. Decided (director): four or five new kinds are drawn. Seen from above too it must look like a gun and have the feel of light thrown by a mirror; from the side it towers. *From an outside draft, for the fiction:* light goes to and fro between two mirrors in an open gap between two tall rails, fed by three discharge chips, and a tilted mirror at the end sends it to the prism. Pure white only; the prism is a block of glass in an open steel frame.
- **The first stills for the trailer** (18 from the range and the file, 9 of the great base, 9 photorealistic trials) were shown to the director; none is chosen yet.

## 2026-12-26 (addendum 57) — the night before the morning file: ammunition's trial rules, what was measured, and the looks finished by night

Everything below was settled by ops during the night while the director was away, on the director's order to work on until the morning. It is for testing and is reported to the director in the morning, unless a line says otherwise.

- **Ammunition: rules added while it was built.** *Ops, for testing, on top of the amounts in addendum 56:*
  - Between raids every turret that is not full is filled, not only those under two thirds (this replaces the line in addendum 56). Empty turrets share what there is first.
  - By day a turret under a third is filled before other ordinary carrying. From a raid's warning until the otters are called to their places, every otter that is awake and can carry fills turrets; sleepers are not woken. One otter a turret. *(Changed 2026-12-26: "from the alarm on everybody who is awake fills every turret" is replaced: everybody fills only until the fight begins. See addendum 58.)*
  - The workbench makes ordered rounds for a turret under a third before components and turrets, and sets their steel aside; repairs of walls come before rounds.
  - Nothing is ever ordered by itself. Notices: a kind has no stock and no order; ordered rounds have not been made for six working hours; and an early one between raids, when a turret is under two thirds, nothing is on order and there is less in stock than the turrets lack. The early one stays until rounds are ordered or a raid begins. *(Changed 2026-12-26: the early notice about steel rounds comes when the turrets, planned ones too, lack more than lies aboard and nothing is on order. See addendum 58.)*
  - An otter can be sent to load a turret by a right click. A turret nobody can reach (the outer corner of a solid 3x3 block of wall) says so.
- **Ammunition: what it costs.** *Ops' measurement:*
  - Bots of three styles, 20 seeds each, alive on day 33: 36 of 60 with ammunition, 43 of 60 without. This may be chance; the best guess is one game in ten more lost for a player who keeps ordering. They lose it by time, not by silent guns: the second generator, tier 2 and the autocannon come 1.5 to 1.8 days later.
  - A bot that builds basic turrets only fell from 19 to 12 of 24 on day 21; with its habit mended (a turret it missed is bought later) it stood at 13 of 21 with ammunition and 14 of 21 without.
  - Who orders only when a turret is already empty: 9 of 20, against 14 for the careful ones on the same seeds. Who never orders: lost before day 13.5 in all of 36 games.
  - Steel a raid (median): 1 to 2 in the first, 5 in the second, 8 to 9 in the third, about 10 to 14 later. Loading and making take all otters together about 0.8 to 1.3 hours a day. A flame turret burns 3 to 5 refined fuel a raid.
  - Tried and refused: 400 or 600 rounds at the start (no gain), rounds always before components (6 of 20 alive).
- **Known fault, mended first after the morning file:** rounds are held back for turrets that are only planned. They shall be held only once goods are brought to the site or somebody works on it. *(ops, for testing)* *(Changed 2026-12-26: being changed for the next file. See addendum 58.)*
- **An independent review of the ammunition rules** (65 games, 147 raids, 941 saves) found no round lost or made from nothing and no save that differs. Its three findings about loading are mended, unless the morning file had to go out without them.
- **Open, for the director:** whether an otter on a platform leaves to load a turret before helping a bleeding comrade (it does today); what becomes of the rounds in a turret whose wall falls (lost, for testing).
- **The limit for flashes** (three great ones a second at most) is held by the autocannon in every case counted so far. *Ops, for testing:* its fire is therefore fainter than round 6, which the director had liked: a faint stream, thin tracers, darker ground. Round 8 (short single rounds) also holds the limit but differs little; it is not in the file. The director chooses from a film of 6, 7 and 8 side by side.
  - The flame turret is let through above the limit in one case: four of them at the closest zoom flash 5 to 6 times (11 to 12 before), 3 with "reduced flashes". Seen from near its jet now burns more evenly.
  - The guard against flashes belongs to the range of the great weapons only, not to the game.
- **Bifrost Tower, fourth round finished.** Five kinds, stills and films (0214 and 0303). *Ops recommends 4-2b*, 4-2 with rails one tile shorter: the only one that rises to fire. Not chosen yet.
- **Great base 5-2 replaces every earlier night picture of it:** the older ones lacked fire, smoke and blasts by a fault of the tool that took them. Plan 3-4: fuel for four days without light only if it is refined.
- **The wind of blasts** pushes other weapons' smoke, dust and sparks; joined with the six weapons on the range.

## 2026-12-26, addendum 58 (22:20 UTC): the morning file with ammunition

Nothing here is an answer of the director; they were away for the night. What is marked *for testing* was set by ops under the leave to work on through the night, and is put to them in the morning.

- **The file for the morning of 27 December carries ammunition** (`b59760c4` on `claude/build-3-pause`, page built from `3774be96`, save version 46). The same file without ammunition (`adef504e`, save version 44) is kept as the one to fall back on.
- **Loading in a fight** *[for testing]*. This replaces "from the alarm on everybody who is awake fills every turret" of addendum 57. Everybody fills only until the fight begins: a turret has a target in reach, or a monster goes for a wall; or the lever goes down. From then on, lever up or down, only a turret under a third calls, at most a third of the crew is away for it, one otter to a turret, and nobody is taken from mending a wall. *Ops' note: the first wording was a mistake of ops. With the lever up in a fight otters spent 54 to 83 % of their waking time on rounds; an independent review found it. After the mend it is 0 to 1 %.*
- *Known side effect:* while every otter mends walls, an empty turret waits. The player can send an otter by hand.
- **The notice about steel rounds comes early** *[for testing]*: when the turrets, planned ones too, lack more than lies aboard and nothing is on order.
- **Next change** *[for testing]*: rounds are held back only for a turret that is being built or whose material has begun to arrive, not for one that is only planned.
- *Ops' measurement, how hard it is:* of 60 bot games each, 36 were alive on day 33 with ammunition and 43 without; that may be chance (about one in four). Bots that never order rounds lose every game before day 14.
- *Ops' measurement, the lever:* a bot that pulls it 8 s after the first hit was alive on day 13 in 9 of 20 games, the same bot pulling before the monsters arrive in 14 of 20. No rule is proposed.
- **The hunt at the end of the first dark, two more settings measured** (29 games each, without ammunition). A pause between the waves makes the last night easier: at 2.75 times the monsters 24 games saw the light with it, 21 without. A larger store of stone and steel (300 more of each) stays nearly unused, since the waves break too little. *Proposed (ops, not answered yet):* keep the pauses and send more monsters that break walls rather than otters; measure again with ammunition. Nothing is built.
