# Monster behaviour lab

A throwaway headless experiment that prepares the next tuning topic, **monster behaviour**. It shows the director what happens under candidate numbers and behaviours so the director can decide. **Nothing here is a rule, a spec or config.** No number in this folder goes into `src/config`, and nothing here touches `src/`. The lab only imports the engine's random streams (`src/core/rng.ts`).

## Run

```bash
node experiments/monster-lab/experiments.ts        # all five questions → results/*.json (about 70 s)
node experiments/monster-lab/experiments.ts e3     # one question
pip install matplotlib                             # once, for the charts
python3 experiments/monster-lab/plot.py            # charts/*.png
npx tsc --noEmit -p experiments/monster-lab/tsconfig.json   # typecheck the lab
```

Node 22.18 or newer runs the `.ts` files directly. Every run uses fixed seeds (1000, 1001, …), so the JSON comes out the same each time; a second full run was compared byte for byte.

## What the model holds

**Facts taken from `docs/DECISIONS.md` (2026-12-19):**
- monsters are faster than the machine and follow to the end;
- nothing fires while the machine moves, nor during the 5-s anchor fold or deploy;
- combat means the lever is down (anchored, turrets on), and there is no repair then. A chase is peacetime, so the crew repairs while running;
- a partly damaged wall heals with work time only; fixing a wreck costs 25% (counted, not limited);
- monsters hit walls first. A falling wall drops and wrecks its turret, and a wrecked wall is a passable hole;
- no new raids during the dark-era warning; monsters still present at the dark era vanish (they deal no damage meanwhile);
- one game hour is 30 s; the warning is tested at 30 s and at 60 s (60 s was decided later on 2026-12-19).

**Simplified world (assumptions):** one 9×9 deck ringed by one wall (32 wall tiles), four turrets on the corner walls, the generator ("core") in the middle of an empty interior, three otters. Positions live in the machine's frame. Outside, monsters walk on the ring of tiles just outside the wall. A monster's speed toward a point depends on the machine's motion: it can reach any relative velocity inside a disc of radius `monsterSpeed` centred on `-machineVelocity` (`relSpeed` in `lab.ts`). Inside, monsters walk straight to the generator. Turrets shoot the nearest monster in range, inside or outside (the decided vision rule makes a wall turret see every direction from its tile, and the interior has no blockers here).

**Not modelled:** interior rooms and walls, otters being attacked, otters shooting (personal arms are still being discussed), first aid, ammo, rocks, darkness and sight, several decks, turret moving, the dark-era grace. Monsters inside attack only the generator.

## Assumptions (reference values, `REF` in `lab.ts`)

| Value | Reference | Why this number |
|---|---|---|
| Deck | 9×9, one wall ring | inside the director's leaning of 7×7–10×10 per deck block |
| Monster speed | 3 tiles/s | old game: 2.5 tiles/s base × 1.3 run |
| Speed ratio (monster ÷ machine) | 1.5 (machine 2 tiles/s) | swept 1.1–4 |
| Raid appears at | 90 tiles from the centre | about 28 s to contact when standing still (close to one game hour); 45 and 135 tiles also run |
| Group spread | ±30°, distance ±5 tiles | — |
| Wall | 300 HP | old game wall 300 |
| Monster | 100 HP, 10 wall damage/s (1 hit/s) | old game enemy ≈ 95 HP; three old raiders ≈ 31 structure damage/s |
| Turret | 10 damage/s expected (hit chance 0.8, shot every 0.5 s), range 10 tiles | old carbine ≈ 12 dmg/s nominal; range 10 covers every wall from at least two corners |
| Generator | 600 HP (sturdy variant 1500) | no source; 2 walls (5 walls) |
| Otters | 3, 3 tiles/s, repair 10 HP/s each, one otter per wall tile | 3 = the invariant gate's default base; 10 HP/s = one monster's damage. The old game repaired a full wall in half its build time (≈ 40 HP/s) |
| Chase strike | monsters hit at full rate while keeping pace | alternative: stop to strike, then catch up (strike share `1 − 1/ratio`) |
| Breach | monsters do not enter (e4) / do enter (e3 gamble, worst case) | e5 compares both |

Readable in seconds: a wall lasts **30 monster-seconds**, a monster lasts **10 turret-seconds**, and one otter repairs **as fast as one monster damages**.

## Questions and results (`[measured]`, under the assumptions above)

### e1 — alarm to contact, by speed ratio (`c1_contact_time.png`)
- Standing still: 28 s. Running from an anchored start (5-s fold first), monsters from behind: 145 s at 1.2×, 75 s at 1.5×, 52 s at 2×, 40 s at 3×, 36 s at 4×. From the side: 47 / 36 / 32 / 30 s. From ahead: 17–24 s, sooner than standing still.
- From behind, running stretches the wait by about `ratio / (ratio − 1)`: 3× at 1.5, 2× at 2, 1.5× at 3.
- Random directions, running at once: the share of raids that touch the machine within 60 s is 74% at 1.5× and 100% from 1.75× up; within 30 s it is 40–54% (1.5× and up).
- Spawn distance scales everything: at 45 tiles, standing still gives 13 s and running from behind at 2× gives 22 s; at 135 tiles, 43 s and 82 s.

### e2 — repair against damage: when can a chase go on forever (`c2_chase_repair_heatmap.png`, `c3_endless_chase_boundary.png`)
- With one otter per wall tile, a wall falls when the monsters on it out-hit the one otter on it. So focused behaviours (nearest, weakest, turret walls) need one otter's repair ≥ (monsters on that wall) × 10. Measured: 1 monster → 10, 2 → 20, 3 → 20–30, 4 → 30–40, 5 → 40 or more, 6 or more → above 40 HP/s.
- Spread monsters are out-repaired by the crew's total: surround needs 10 HP/s per otter for up to 3 monsters, 15 for 4, 25 for 6, 35 for 8, above 40 for 10.
- At the reference (10 HP/s per otter = one monster), a chase is endless only against 1 monster (focused) or up to 3 (spread). Below that, it buys this much time from contact to the first wrecked wall: 38 s against 2 monsters, 21 s against 4, 15 s against 6, 10 s against 12.
- If monsters must stop to strike (1.5×), each hits at a third of the rate and the thresholds fall to about a third: at 10 HP/s, endless up to 3–4 (focused) or 8 (spread).
- At the old game's repair speed (40 HP/s), chases are endless against 4–5 focused or 8 spread monsters, and against 12 if monsters stop to strike.
- If any number of otters may repair one wall, the crew's total counts everywhere: 10 HP/s each holds 3 focused monsters.
- Anchored with the lever up during a raid (peacetime, no fire): with 10 HP/s or more, one otter keeps one living monster from ever breaking a wall, so a raid can be kept "active" forever.
- If wrecked walls may be rebuilt during the chase (no entry), 40 HP/s per otter keeps the hull nearly closed even against 12 monsters (about 2 of 32 walls down at a time) by rebuilding about 12 walls a minute: three walls' worth of material per minute.

### e3 — the run-and-hold gamble before the dark (`c4_gamble_survival.png`, `c5_gamble_or_fight.png`, `c6_gamble_lead_and_ratio.png`)
Setup: the raid alarm comes just before the warning, the machine is anchored at the alarm and runs at once, monsters enter through a breach, and the run fails if the generator falls before the dark.
- Warning 30 s: the generator survives in 97–100% of runs at every tested size; the dark arrives before a breach turns deadly.
- Warning 60 s (wall 300 HP): 100 / 66 / 54 / 51 / 46 / 40% for 2 / 4 / 6 / 8 / 10 / 12 monsters. A 600-HP wall gives 100 / 92 / 61 / 55 / 53 / 48%; a 150-HP wall gives 100 / 56 / 49 / 43 / 40 / 34%.
- Direction decides most of it: from behind, the monsters never reach the machine before the dark (100%). From the side: 100 / 96 / 78 / 44 / 12 / 6%. From ahead: 100 / 53 / 2 / 0 / 0 / 0%.
- A raid that started earlier is much worse: 8 monsters starting 15 s before the warning give 27%; 30 s before, 5%.
- Speed ratio, 6 monsters: 56% at 1.2×, 54% at 1.5×, 37% at 2×, 10% at 3×.
- Gamble or fight (same raid): staying anchored with the lever down saves the generator in 100 / 100 / 100 / 80 / 4 / 0%. Fighting is better up to 8 monsters and the gamble is better at 10–12. With a 1500-HP generator, fighting holds up to 10 (44% at 12) and the gamble gives 100 / 100 / 74 / 56 / 54 / 51%.
- Without entry, the gamble always saves the generator and costs 0.3–5 walls. If monsters stop to strike, it gives 100 / 100 / 100 / 75 / 60 / 55%. Crew repair during the gamble adds only 0–9 points.

### e4 — four behaviours in an anchored fight (`c7_behaviours.png`)
Lever down at the alarm, no entry, 300 runs per point.
- Fight length after contact (median), 6 / 12 monsters: nearest 22 / 51 s, weakest 22 / 57 s, turret walls first 22 s / collapse, surround 15 / 29 s.
- Chance of at least one wrecked wall at 6 monsters: nearest 85%, weakest 97%, turret walls first 90%, surround 0% (surround stays below 1% up to 12).
- Turret walls first takes turrets out: 2.6 of 4 lost at 8 monsters, all 4 at 10 or more. With no turret left nothing kills the monsters, every wall falls and they walk in (generator lost in 99–100% of runs at 10–12).
- Surround is the weakest for monsters on this base: four corner turrets with range 10 see every wall, so spreading exposes the monsters to all four at once, and each wall takes too little damage to fall.
- Drag risk while running (from e2): the three focused behaviours need about the same repair speed to stall; surround stalls at lower repair speeds because the crew can rotate between lightly hit walls.

### e5 — a wall breaks while running: entry or not (`c8_breach_entry.png`)
- Monsters stay outside and the machine keeps running: the generator is safe while walls remain, but the hull peels. In 5 minutes, 2 monsters wreck 6 walls, 4 wreck 21, and 6 wreck 31. From 6 monsters up, every wall is gone within about 2–4 minutes and they walk in.
- Monsters come inside and the machine keeps running: nothing can shoot, and the generator falls a median 32 s after the breach against 2 monsters, 17 s against 4, 13 s against 6 and 10 s against 12.
- Monsters come inside and the machine anchors at the breach (5 s, then turrets see inside): the generator holds against 2–4 monsters and falls against 6 or more. With a 1500-HP generator it holds up to 8.
- Anchored fight from the start, with entry: the generator holds up to 6 monsters, 80% at 8, 4% at 10. Without entry it always holds (walls lost instead).

## Claude's reading (not approved; the director decides)
- The stall line is simple: **one otter's repair against the damage on one wall tile.** Keep one otter's repair a little below one monster's damage, and allow one otter per wall tile. Then no chase and no "keep one alive" raid lasts forever, and running still buys real time while the walls hold.
- "Monsters hit at full rate while chasing" keeps running costly. "Stop to strike" roughly triples every stall threshold and makes the gamble much safer.
- Monsters entering through a breach follows from the decided rule that wrecks are passable. It makes the gamble a real gamble, and it forces "anchor and fight" once a wall breaks. On this empty-interior base, the generator then falls within 10–30 s, so interior protection (a generator room, armed otters) matters a lot and belongs to later topics.
- A 30-s warning makes the gamble almost free. The decided 60 s makes it a coin flip that depends on the raid's direction, so the player can read the odds from where the monsters appear.
- Among behaviours, "nearest wall" is the most readable baseline. "Turret walls first" can wipe all turrets in big raids, which suits a later special monster rather than the single MVP type.

## Files
- `lab.ts` — the raid model (`runRaid(params, seed)`), reference assumptions `REF`.
- `experiments.ts` — the five experiments; writes `results/e1.json` … `e5.json`.
- `plot.py` — charts; `--labels file.json --out dir` redraws them with another label set.
- `charts/` — English charts; `results/` — raw numbers behind every chart and statement above.

---

# Round 2 — grid, crowd push, 8-direction crowds, otter fire

Round 1 above stays as it was. Round 2 is a new, separate model (`lab2.ts`) because the director decided many rules on 2026-12-20 that round 1 could not hold: one-tile monsters on a grid, strikes only from the four facing tiles, crowd push, 8-direction movement with one shared flow field, otters shooting from firing steps, moving shots, and the 30-s alarm measured in walking cost. Like round 1, **nothing here is a rule, a spec or config**, and nothing touches `src/` (the lab only imports `src/core/rng.ts`). The mortar is left out on purpose (its placement is still being decided); turret kinds are data (`TurretKind` in `lab2.ts`) so round 3 can add one.

## Run (round 2)

```bash
node experiments/monster-lab/experiments2.ts          # all groups → results/r2_*.json (about 4 min)
node experiments/monster-lab/experiments2.ts a sens   # some groups (a, b, dir, scenes, sens)
node experiments/monster-lab/experiments2.ts check    # determinism: re-run a subset, compare with the saved JSON
python3 experiments/monster-lab/plot2.py              # charts/r2_*.png (needs matplotlib)
npx tsc --noEmit -p experiments/monster-lab/tsconfig.json   # typecheck (covers round 1 and round 2)
```

Measured on the lab container: group a 84 s, b 108 s, dir 17 s, scenes 0.1 s, sens 40 s; about 4 min 10 s in all. Every point uses **100 seeds** (1000–1099).

## What changed from round 1, and why

| Round 1 | Round 2 | Why |
|---|---|---|
| Monsters walk on a ring and stack on a wall | Grid tiles; one monster stands in a tile; strikes only from the 4 facing tiles (straight wall: 1 spot, corner: 2) | Decided 2026-12-20 (strike spots) |
| Extra monsters wait | Crowd push: up to 8 pushers in the 2 rows behind a striker; multiplier min(3, √crowd) | Decided 2026-12-20 (crowd push) |
| Straight-line movement | 8 directions, no corner cutting, step cost 10 / 14, one flow field to the nearest place with room | Decided 2026-12-20 (walking directions) |
| Spawn on a circle 90 tiles out | Spawn on the line exactly 30 s of walking away (walking cost 900) | Decided 2026-12-20 |
| Machine 2 tiles/s, monsters 3 | Machine 1.5 tiles/s (monsters twice as fast) | Decided 2026-12-20 (speed) |
| Repair 10 HP/s | 7.5 HP/s (0.75× one monster), one otter per wall tile | Decided 2026-12-20 (repair) |
| Otters do not shoot | Otters shoot from firing steps over the wall they touch; moving-shot multiplier swept | Decided 2026-12-20 (firing steps, otter guns) |
| Turrets see everything in range | Turrets need line of sight from their tile; walls block, wrecks do not | Decided (turret sight) |

## Decided rules the model holds

Taken from `docs/DECISIONS.md` on main (6b4ee07). Grid; one monster stands in a tile, walkers pass through each other but not through otters; strikes only from the four facing tiles; a monster hits only when next to its target; crowd push with the two rows behind (3, then 5), min(3, √crowd), the 3× cap per striker (so a corner can take 3× from each of its two sides — Claude's reading); nobody stands in line, each monster goes to the nearest place with room, a pusher steps up when a striker dies; 8-direction movement without corner cutting, 10 / 14 step costs at 3 tiles/s and 30 ticks/s; one shared flow field recomputed when places fill or free up or walls fall; per-monster seeded differences only in slower speed, start delay and the choice between equal steps; start line 30 s of walking away, spread around the alarm; machine 1.5 tiles/s; 5-s anchoring/departing; combat = lever down = turrets on, no repair; a chase is peacetime (repair works, turrets cannot fire); clinging monsters are dragged along and strike at full rate; repair 0.75× one monster, one otter per tile, repairing otters cannot shoot and shooting otters cannot repair; otters on firing steps see over the walls they touch only; no ammo; one moving-shot multiplier for monsters that do not move with the machine; turrets on walls, power only, sight from anywhere in their tile, a falling wall wrecks its turret, wrecks are passable; monsters inside go for the nearest otter.

## Round-2 assumptions (all lab-only; `REF2` in `lab2.ts` unless named)

| Value | Lab choice | Note |
|---|---|---|
| Deck | 9×9, outer ring = 32 wall tiles, interior 7×7 | as round 1 |
| Wall | 300 HP (150 and 600 swept) | |
| Base monster | 100 HP, 10 wall damage per hit, 1 hit per second | |
| Swarm split | same total 600 HP in N = 6 / 12 / 24 / 48 monsters (100 / 50 / 25 / 12.5 HP). D1: every monster hits for 10. D2: damage scales with HP (10 / 5 / 2.5 / 1.25) | |
| First hit | **1 s after taking a strike spot** (also after stepping up) | sensitivity: at once (`firstHitTicks`) |
| Turrets | 4, on the corner walls; 10 damage/s expected (hit chance 0.8, 6.25 per hit, a shot every 0.5 s); range 10 | as round 1 |
| Otter gun | 5 damage/s expected (hit chance 0.8, 6.25 per hit, a shot every 1 s); range 8 | 6.25 per hit kills every swarm size with no wasted damage (2 / 4 / 8 / 16 hits) |
| Targeting | turrets and otters shoot the nearest monster they can see in range; ties by monster number | |
| Sight test | a segment from any of 5 points of the shooter's tile (centre, 4 corners) to the target tile's centre; an intact wall blocks only if the segment passes through its inside (grazing a corner does not block) | otters use the same "anywhere in its own tile" rule as turrets (lab reading) |
| Range, positions | centre to centre; a monster in mid-step counts as on the tile it is leaving | |
| Firing steps | one in the middle of each face (4); the 3 otters take the step facing the alarm, then the 2 nearest (the side faces); the far face has no otter | catalog Q105 still open |
| Otters at the start | already on their steps (or at work) at the alarm | 30 s is far more than the 4-s gear swap |
| Alarm direction | uniform at random per seed (anchored and chase); `dir` group fixes it | |
| Start line | tiles whose walking cost to the nearest strike spot is in [900, 914) (the first band at or past 30 s), within ±30° of the alarm direction seen from the deck centre; N distinct tiles drawn at random | |
| Per-monster differences | speed 0–15% slower (uniform); start delay 0–2 s (whole ticks); equal-step choice from the `crowd` stream | |
| Fan shape | row 1: 3 tiles one step behind the striker; row 2: 5 tiles two steps behind, centred on the line from the wall through the striker. Neighbouring strikers' fans overlap | decided start shape |
| Shared fan tile | the monster pushes the striker with the smallest crowd, then the one for which the tile is more central, then the lower spot number | Claude's handling |
| Step-up order | row 1 centre, row 1 sides, row 2 centre, then outward; the chosen pusher walks to the spot (1–2 steps), the spot is held for it, its first hit comes 1 s after arriving | Claude's handling |
| Crowd details | pushers do not shuffle forward; when a striker's wall falls its pushers join another live fan their tile belongs to, or walk | |
| No place reachable | the monster waits where it is ("waiting"); in a chase it keeps pace with the machine | |
| P0 (baseline) | places are free strike spots only, anywhere around the machine: the earlier reading "the nearest wall with a free facing tile; wait when every spot is taken" | |
| P2 | multiplier 1 + 0.25 × pushers, cap 3 (a full crowd reaches 3×) | |
| After a breach | **base: a tile facing an otter (4 sides) is one more kind of place**, so monsters go inside only when that is nearer than the next wall's spot or fan. Sensitivity `goInside`: once a straight wall falls, every monster heads for the otters | not decided; round 1 used "everyone enters" |
| Wrecked corner | does not connect outside and inside (its two inside neighbours are walls, and corners cannot be cut) | follows from decided rules |
| Indoors | otters cannot be hurt; monsters next to an otter only count "otter-contact seconds"; turrets and otters shoot them | no indoor fight in this round |
| Flow field | Dijkstra over passable tiles (otter tiles blocked); recomputed at the start of a tick when places changed, and on demand; monsters act in number order within a tick | |
| Chase motion | the machine moves +x one tile every 20 ticks after the 5-s fold; in the machine's frame walking monsters slide back one tile; standing monsters (strikers, pushers, waiting) move with it; a walker the hull would run over is bumped along in front | |
| Chase steering | monsters walk to where a place is now (no leading) | |
| Moving shots | the multiplier applies to walking monsters outside; standing ones (clinging strikers, pushers keeping pace, waiting monsters) count as moving with the machine and are shot at full accuracy | lab reading of the director's "relative speed" idea |
| Chase crew | all 3 repair, or all 3 shoot from their steps | |
| Repair | 7.5 HP/s per otter, also in D2 (the base monster's 0.75×); each otter takes the weakest damaged wall no other otter has, re-checks every 1 s and switches only for a wall weaker by 10% of a wall; works from the inside tile (a corner from the diagonal inside tile); walks 3 tiles/s with simple 8-direction steps | |
| Run ends | anchored: all monsters dead, cap 600 s. Chase: **stops at the first wrecked wall** (the breach lets monsters in — decided — and the indoor part is out of scope), cap 600 s | |

## Results (`[measured]`, under the assumptions above)

### Alarm to first contact
- Anchored: median 31.3–31.5 s over all 7,200 anchored runs (10th–90th percentile 30.8–32.8 s). It sits a little above 30 s because the start delay (0–2 s) and slower speeds only add time. [measured]
- Chase from an anchored start (5-s fold), alarm from behind / the side / ahead: 57–59 / 33–37 / 22–23 s. Random direction: 28–31 s. [measured]

### A. Anchored fight (`r2_1_anchored_breach_share.png`, `r2_2_anchored_wreck_time.png`, `r2_4_raid_kills.png`)
- **Share of raids with a wrecked wall, wall 300 HP, N = 6 / 12 / 24 / 48:** P0 2 / 0 / 0 / 0%; P1 (D1) 66 / 69 / 49 / 23%; P2 (D1) 35 / 41 / 25 / 11%; D2 under P1 or P2: only N = 6 breaches (66% / 35%), 0% from N = 12. [measured]
- Wall 150 HP: P1 and P2 breach in 97–100% of raids under D1; P0 95 / 70 / 9 / 1%; D2 under P1 100 / 69 / 0 / 0%. Wall 600 HP: no breach in any run, any variant. [measured]
- **When a wall does fall** (runs with a wreck only), P1 D1: 20 / 16 / 14 / 14 s after first contact at 300 HP; 10 / 8 / 8 / 8 s at 150 HP. P2 is up to 3 s slower. [measured]
- **More monsters with the same total HP break walls less often, even under D1.** Small monsters die in 2–4 hits, often before or right after their first hit (which comes 1 s after they reach the wall). With the first hit at once (sensitivity, `r2_7_sensitivity.png`), D1 P1 at 300 HP breaches in 89 / 97 / 99 / 97% of raids, the first wall falling 17 / 12 / 10.5 / 8 s after contact: then more monsters do break walls faster. D2 stays at 0% from N = 12 either way. [measured]
- **Corners fall first.** Among raids with a wreck, the first wrecked wall was a corner tile (4 of the 32 walls) in 97 / 86 / 51 / 22% of P1 D1 raids at 300 HP. Each corner holds a turret, so a breach usually costs a turret (0.6 turrets lost per raid at N = 6–12). A corner has two strike spots, each with its own crowd and its own 3× cap. [measured]
- Raid length after contact (median), P1 D1 300 HP: 25 / 23 / 19 / 16 s; walls lost 0.67 / 0.72 / 0.50 / 0.23 per raid. Turrets make 85–96% of the kills; otters 4 / 8 / 12 / 15%. [measured]

### Crowds (`r2_3_crowds.png`, scenes)
- **Mean push multiplier per wall hit**, D1 300 HP, N = 6 / 12 / 24 / 48: P1 1.41 / 1.66 / 1.82 / 1.81; P2 1.31 / 1.53 / 1.66 / 1.63. The largest crowd in a median raid is 4 / 6 / 8 / 7; a full crowd of 9 (3×) appears in some raids from N = 12. Crowds stay small because neighbouring strikers on a straight wall share fan tiles (a straight wall full of strikers leaves about two fan tiles per striker) and because the shooters thin them. [measured]
- **The lines are gone:** in all 7,200 anchored runs no monster ever stood waiting outside a place, in every variant including P0. In P0 the extra monsters walk around the machine to free spots instead: on average 14 monsters are walking at any moment after contact at N = 48 (P1: 7; P2: 7). [measured]
- In the chase with push off (fans not used while moving), up to 13 monsters waited for a free spot at N = 48. [measured]

### B. Chase (`r2_5_chase_wreck_time.png`, `r2_6_chase_shooting.png`)
- **No setup held the hull.** Every one of the 6,400 chase runs wrecked a wall; none stalled, and the shooting crew never killed a whole raid. [measured]
- **Seconds from contact to the first wreck** (median), D1, push on, N = 6 / 12 / 24 / 48: repair 26 / 21 / 16 / 14; shoot 18 / 16 / 13 / 11. Push off: repair 36 / 29 / 26 / 25; shoot 25 / 19 / 18 / 17. [measured]
- D2 (weak monsters hit weakly), push on: repair 26 / 51 / 188 / 344 s; shoot 18 / 27 / 44 / 56 s. Push off: repair 36 / 91 / 167 / 434 s; shoot 25 / 34 / 63 / 122 s. At N = 48 one repairing otter almost balances a corner hit by two full crowds (2 × 3 × 1.25 = 7.5 HP/s), so walls fall only after several minutes. [measured]
- **Repairing bought more time than shooting in every chase setup tested.** The shooting crew kills few monsters before the wreck (D1: 0.1 / 0.6 / 1.5 / 3.3), because each otter sees only through the one wall its step touches and most clinging crowds sit at corners. [measured]
- **The moving-shot multiplier hardly matters here:** 0.5, 0.25 and 0.1 give median first-wreck times within 1 s of each other. Otters mostly shoot standing monsters (clinging strikers and pushers), which count as moving with the machine. [measured]
- Clinging push on vs off: push on brings the first wreck 3–11 s sooner under D1. Most first wrecks in a chase are corners (73–100% in D1). [measured]
- By direction (N = 24, push on, shoot ×0.25 / repair): behind 14 / 17 s, side 13 / 16 s, ahead 10 / 12 s after contact. Running mainly delays contact; once monsters cling, the hull breaks in about the same time. [measured]

### After a breach (sensitivity, `r2_7_sensitivity.png`)
- Base rule (nearest place): monsters almost never go inside. At 150 HP, where nearly every raid breaches and about 3 walls fall, a monster reached an otter in at most 1% of raids: the next wall's spot or fan is usually nearer than an otter. [measured]
- `goInside` (everyone heads for the otters once a straight wall falls), 150 HP: a monster reaches an otter in 83–90% of raids, a median 12 / 8 / 3.5 / 2 s after the first wrecked wall (N = 6 / 12 / 24 / 48), and fewer walls fall (2.0 down to 1.4). At 300 HP breaches come late, so only 0–9% of raids get a monster to an otter. [measured]
- A wrecked corner alone does not open the inside (no corner cutting), so monsters cannot enter through it. [measured, follows from the rules]

### Determinism
- `experiments2.ts check` re-ran 5 points (3 anchored, 2 chase) in a fresh process: identical to the saved JSON. The `dir`, `scenes` and `sens` files were regenerated in a separate process and compared byte for byte: identical. Adding later summary fields did not change any earlier value. [measured]

## Claude's reading (not approved; the director decides)
- **Push does what it was decided for.** No monster stands in line, crowds form at the nearest walls, and focused attacks come out on their own. But under these numbers the crowds rarely get near 3× (mean 1.4–1.9×), because fans overlap along a straight wall and the turrets thin them. The 3× cap mostly matters at corners.
- **"More monsters break walls faster" does not happen by itself.** With the same total HP, more and weaker monsters breach less often, because each small one dies around its first hit. Two lab-only choices decide this: when the first hit lands (after 1 s or at once), and whether weak monsters keep the full wall damage (D1) or lose it with HP (D2). With "first hit at once" and D1, the director's principle shows clearly (first wreck 17 s → 8 s from 6 to 48 monsters). With D2, a swarm of weak monsters cannot hurt a 300-HP wall at all. Both are worth a decision before monster stats are tuned.
- **Corners are the weak point** (two crowds, two 3× caps, and the turret on top). Whether that is wanted is a design question: it rewards guarding corners, but it also means the first breach usually costs a turret.
- **Chases never stall,** with either crew, so the anti-stalling goal holds. Repairing beats shooting while running, and the size of the moving-shot multiplier barely matters under the lab's reading (standing clingers and pushers are shot at full accuracy). If shooting while running should matter, the questions are rather which monsters count as "moving with the machine" and how many walls each otter can see over.
- **What monsters do after a breach changes the indoor danger completely** (about 1% vs 83–90% of breached raids reach an otter at 150 HP). The decided rules say monsters inside go for the nearest otter, but not whether monsters outside prefer the hole. This should be decided before the indoor-defense round.

## Files (round 2)
- `lab2.ts` — the grid raid model (`runRaid2(params, seed)`), reference assumptions `REF2`, turret kinds as data.
- `experiments2.ts` — groups a (anchored), b (chase), dir (chase by direction), scenes, sens (sensitivity), and `check`; writes `results/r2_*.json`.
- `plot2.py` — charts `charts/r2_1` … `r2_7` and the scene pictures `charts/r2_scene_n12.png`, `r2_scene_n24.png`, `r2_scene_n48.png` (P1, D1, wall 300, seed 1000, 5 s after first contact).
