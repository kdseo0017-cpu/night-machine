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

---

# Round 3 — first strike, breach entry, mortar, indoor defense

Rounds 1 and 2 above stay as they were (their files are unchanged and still reproduce). Round 3 builds on round 2's grid model. `lab3.ts` is round 2's model generalised to any machine layout (a character map), with the rules decided on 2026-12-20 that round 2 could not hold. Like before, **nothing here is a rule, a spec or config**, and nothing touches `src/` (the lab only imports `src/core/rng.ts`, and round 2's otter gun and push curve from `lab2.ts`).

## Run (round 3)

```bash
node experiments/monster-lab/experiments3.ts repro          # round 3 code with round 2's rules against round 2's saved rows
node experiments/monster-lab/experiments3.ts q1             # one or more groups: q1 q2 q2scenes q3coarse q3 q4 → results/r3_*.json
node experiments/monster-lab/experiments3.ts check          # determinism: re-run sample points in a fresh process, compare with the saved JSON
python3 experiments/monster-lab/plot3.py                    # charts/r3_*.png (needs matplotlib)
npx tsc --noEmit -p experiments/monster-lab/tsconfig.json   # typecheck (rounds 1–3)
```

Groups q2, q3coarse, q3 and q4 spread their points over 4 worker threads (`LAB_THREADS`); every point is seeded on its own, so the thread count does not change any number. Every reported point uses **100 seeds** (1000–1099); the mortar's coarse sweep uses 30 (1000–1029).

## What changed from round 2, and why

| Round 2 | Round 3 | Why |
|---|---|---|
| One 9×9 deck hard-coded | Any layout from a character map (walls, doors, turrets, blocking furniture, firing steps); the 9×9 deck is one map | Q4's 24×20 rooms layout |
| First hit 1 s after taking a spot, restarting at every step-up | **0.3-s wind-up on a fresh spot; a stepping-up pusher takes over the spot's clock and hits on arrival if it has run out** (`strikeRule: 'newA'`); round 2's timing and option (b) kept for comparison | Decided 2026-12-20 (first strike) |
| After a breach: a tile next to an otter is one more "place" (base) or everyone goes in | **Each monster outside rolls once per hole, chance falling with walking distance to the hole**; those that go in head for the nearest otter, the others carry on outside | Decided 2026-12-20 (breach entry) |
| Turret kinds as data, basic turret only | A mortar kind: arc fire, minimum range, square blast, shell flight time, shared sight | Decided 2026-12-20 (MVP turrets, mortar aim and blast) |
| Otters cannot be hurt | Monsters inside strike otters (0.3-s wind-up on fresh contact, then every 1 s); an otter at 0 HP is down | Q4 indoor defense |
| No doors, no inside walls | Doors (wall health, block sight when closed, open while an otter or monster is in the doorway, close 0.6 s after), inside walls; monsters heading for otters break what is in the way | Decided 2026-12-20 (doors, monsters inside) |

**Round 2 still reproduces in round 3's code.** With `strikeRule: 'r2'` and round 2's after-breach rule, all 16 `r2-1s` rows of Q1 (N = 6–48, D1 and D2, wall 150 and 300) are identical, field for field, to the P1 rows of `results/r2_a.json`, and all 8 `r2-now` rows at wall 300 are identical to the "first hit at once" rows of `results/r2_sens.json` (`experiments3.ts repro` re-checks a subset). [measured]

## Decided rules the model holds

Taken from `docs/DECISIONS.md` on main (339cde0). Everything round 2 held (grid; one standing monster per tile, walkers pass through each other but not through otters; strikes only from the four facing tiles; crowd push from the two rows behind, 3 then 5 tiles, min(3, √crowd), the cap per striker; nearest place with room, no lines; 8 directions, no corner cutting, 10 / 14, 3 tiles/s, 30 ticks/s, one shared flow field; outside monsters strike the nearest wall, doors count as walls with wall health; start line 30 s of walking away; combat = lever down = anchored, turrets on, no repair; turrets on walls only, power only, sight from anywhere in their tile, walls block sight and wrecks do not, a falling wall wrecks its turret, wrecks passable; otters shoot from 1×1 firing steps over the outer walls the step touches, and at monsters inside; no ammo), plus:
- **first strike:** a basic trash monster first strikes 0.3 s after reaching its spot; a pusher that steps up takes over the striker's remaining cooldown, the clock running while it walks in, and strikes on arrival if that time has run out (option (a));
- **breach entry:** when a wall falls, who goes in is a distance-based chance, one seeded roll per monster;
- **mortar:** fires in an arc over walls, hits several tiles around where its shell lands, cannot fire at close range, fires slowly; walls only; shared sight (it fires at monsters inside its range and beyond its minimum range that any turret or otter can see; basic turrets fire only at what they see themselves); its blast hurts monsters only; Claude's starting handling: it aims at the tile where its blast catches the most monsters;
- **indoors:** a closed door blocks monsters until broken and blocks sight; a lock does not stop monsters; an open door is a passage; doors close 0.6 s after an otter passes and a monster in the doorway keeps it open; monsters inside go for the nearest otter, breaking closed doors and walls in the way, and stop to strike with a pause after each hit; retreat is a player order (scripted here).
- Claude's readings in the decision log that the model also follows: only a pusher of that spot takes over the clock (a monster walking up to an empty spot waits the full wind-up); monsters inside get no push when striking otters and every monster that reaches an otter waits the wind-up; distance is walking distance at the moment the wall falls; one roll per monster per hole, monsters already going in do not roll again; monsters that stay carry on; a fallen corner alone opens no way in.

## Round-3 assumptions (all lab-only; `REF3` in `lab3.ts` unless named)

Round 2's lab choices stay unless a line below changes them (deck, wall 300 HP, base monster 100 HP / 10 per hit / a hit every 1 s, swarm split with the same total 600 HP, D1 and D2, push P1, 4 corner basic turrets at 10 damage/s, 3 otters at 5 damage/s on the step facing the alarm and the two nearest, targeting, sight test, start line, fan shape, step-up order, alarm direction at random, anchored).

| Value | Lab choice | Note |
|---|---|---|
| Wind-up on a fresh spot | 0.3 s = 9 ticks for every monster (all are the basic trash monster); per-kind 0.4 / 0.5 / 0.7 s as a sensitivity | decided value; per-kind values are leaning only |
| Spot clock | each strike spot keeps the tick its next hit is due; a fresh striker sets it to now + wind-up, every hit to now + 1 s; a stepping-up pusher inherits it | the decided rule, in ticks |
| Striker whose wall falls | it walks to a new place and is **fresh** there (full wind-up) | lab-only; the log is silent |
| `r2-1s` / `r2-now` | round 2's timer: first hit 30 ticks / 1 tick after taking a spot or arriving after a step-up | reproduces round 2 |
| `new-b` | a step-up hits at the later of the spot's due tick and arrival + 0.3 s | the rejected option (b) |
| After-breach rule in Q1 | round 2's base (`nearestPlace`) for all four variants | so `r2-*` reproduce round 2; Q1's main numbers come before the first breach |
| Hole | a wrecked **outer** wall tile from which a legal step leads to an outside tile and one to an inside tile (a fallen corner alone is not a hole) | follows the decided rules |
| Entry chance | primary `p(d) = pNear × max(0, 1 − d/D)`; sensitivity `pNear × 0.5^(d/(D/2))` (halves every D/2 tiles, never 0); swept pNear 0.5 / 0.7 / 0.9 × D 4 / 7 / 10; all-in = p ≡ 1, none-in = p ≡ 0 | the curve is lab-only |
| Distance d | walking cost from the monster's tile to the hole tile over outside ground, ÷ 10, at the tick the wall falls. A monster standing next to the hole has d = 1 (diagonal 1.4), so its chance is pNear × (1 − 1/D), not pNear | as asked; note the offset |
| Who rolls | every live monster outside, also those still waiting to start on the start line (they are far away: p = 0 under the linear curve); one roll each from the new `breach` stream, in monster order | |
| A striker that goes in | leaves its spot; a pusher steps up and takes over the spot's clock, as after a death | lab-only |
| Monsters that stay | carry on outside; their field covers **outside tiles only** (they never cut through the machine to reach a far wall) and tiles next to otters are not places for them | round 2's base allowed walking through the inside |
| Monsters that go in | one shared field to the free tiles facing a standing otter (4 sides), walking through holes and open doors; a closed door or an intact wall costs one monster's time to break it from full health, so they break it only when that is quicker than walking round (from Q4 on). When every tile next to every otter is taken, they wait where they are | lab-only routing |
| Measures after the hole | "reaches an otter" = first monster standing next to an otter; pressure on the walls measured 5 s and 10 s after the first hole (many raids end within 10 s, so the 5-s figure is the main one) | |
| **Q3 mortar** | | |
| Mortar settings swept | range 8 / 10 / 12 / 14 tiles, minimum range 2 / 3 / 4, blast r = 1 (3×3 tiles) or 2 (5×5), damage per shell 15 / 30 / 45, interval 2 / 3 / 4 s; shell flight 1 s | all values lab-only |
| Coarse sweep | all 432 settings × pillar / face × N = 12 / 48, D1, wall 300, **30 seeds**; the shortlist (10 settings) at 100 seeds, N = 6–48, D1 and D2 | |
| Weakest setting | 12 / 3 / r1 / 10 dmg / 5 s, weaker than anything in the grid, added to find where a mortar is worth no more than a fifth basic turret | lab-only |
| Placements | **pillar**: a lone wall tile at the deck centre (4,4) (not an outer wall, so no monster can strike it); **face**: the middle of the north face (4,0), an outer wall; **fifth**: a basic turret at (4,0) instead of a mortar; the 4 corner basic turrets stay in every loadout | lab-only |
| Range | straight-line distance from the centre of the mortar's wall tile to the centre of the target tile; a tile counts if minimum range ≤ distance ≤ range; the blast centre must also be inside that ring | lab-only |
| Shared sight | a monster counts as seen if any live turret sees it from its own tile (round 2's sight test, walls block, wrecks do not) or any standing otter does; no distance limit on that sight; the mortar's own tile counts as a viewpoint | the decided rule; the distance limit is lab-only |
| Aim | when ready, among tiles inside the ring, the blast centre that covers the most **seen** monsters (counted where they stand when it fires); ties: nearer the machine centre, then the lower tile number. No hit roll: the shell lands on that tile after the flight time and hurts **every** monster in the square then, seen or not | decided starting handling; tie-break, no-scatter and square blast are lab-only |
| Flight time | 1 s; 0 s and 2 s as a sensitivity on the reference setting | lab-only |
| Idle | after first contact, ready but no valid target, as a share of the time the mortar is alive after contact; split into "unseen" (monsters in the ring, none seen), "too close" (seen monsters only inside the minimum range) and "out of range" | measure definition. The coarse sweep was run a second time, once, after this measure's base was corrected (it had divided by ready time, not alive time); no rule changed |
| Own wall | ticks when monsters strike, push or step up at the mortar's own outer wall, and the share of those monsters inside its minimum range (face only; the pillar cannot be struck) | measure |
| Power | not modelled; the mortar fires whenever it is ready | as asked |
| Other settings in Q3 | decided first strike (`new-a`), breach entry pNear 0.7 / D 7 linear, otters on steps and unhurt, as in Q1/Q2 | |
| **Q4 indoor defense** | | |
| Layout | the 24×20 map as given; `T` corner basic turrets at (0,1), (23,1), (0,19), (23,19); the seven firing steps and eight doors as listed | given |
| Inside walls | same health as outer walls (150 or 300 HP); doors too (decided) | inside-wall health is lab-only |
| Furniture | `G` (generator) and `R` (rack) block movement and sight; every other piece of furniture is plain floor (full speed, no sight block) | lab-only, as suggested |
| Otters | 4 otters, 100 HP; on the steps whose outer wall faces the alarm most directly, ties by distance to the best one (alarm from the east = the four east steps (22,3), (22,7), (22,11), (22,16)); a monster next to an otter hits it for 10 (no push), first hit 0.3 s after it arrives, then every 1 s; an otter at 0 HP is down, out of the fight and no longer an obstacle | lab-only, as suggested |
| Hold | otters stay on their steps and shoot the nearest monster they can see, outside (over the outer wall their step touches) or inside | as asked |
| Retreat | 2 s after the **first hole** (a way in; a fallen corner alone does not count), each otter in turn takes the nearest free hall tile of (11,10), (15,10), (13,8), (13,12) and walks there by the shortest free route; it does not shoot while walking; it waits if a standing monster or a standing otter blocks every route; an otter walking ahead does not block the route of one behind it, which queues; doors open as an otter steps in and close 0.6 s after the doorway is clear | the hall tiles, order and walking rules are lab-only. A first full Q4 run, in which a walking otter blocked the whole route of the otters behind it (they waited in the corridor without shooting), was discarded; Q4 was run once more after this fix |
| Monsters inside | one shared field to the free tiles facing a standing otter; a closed door or an intact wall costs the time one monster needs to break it from full health (10 + hits × 30 ticks + wind-up), entered only straight (no diagonal); a monster that reaches a closed door or wall on its route strikes it from the facing tile until it falls or the door opens; push applies at doors and walls inside (fans on floor tiles only) | routing cost and push inside are lab-only |
| Inside turrets | basic turrets at (8,11) (planter-room wall, sees the hall to the east through its tile) and (17,11) (supply-room wall); variant "inside" = the 4 corners + these 2, **without** the mortar | positions lab-only |
| Mortar | (11,13) with the reference setting 12 / 3 / r1 / 30 / 3 s, flight 1 s; it fires at monsters inside as well, by shared sight | from Q3 |
| Empty interior | same hull: every wall, door and turret tile that touches the outside (diagonals included) stays; every inside wall and door becomes floor; the generator stays; the mortar's tile (11,13) stays as a lone pillar; same steps and hall tiles. Measures that use "the hall" use the rooms layout's hall area in both | lab-only construction |
| Alarm | "east" = the swarm comes from the right of the map (angle 0); "random" = round 2's random direction per seed | |
| End of a raid | all monsters dead, all 4 otters down, or 600 s | lab-only |
| Measures | "first otter hit / down" = seconds after the first hole; "door held" = from its first hit to its fall; "reaches the hall" = a monster standing anywhere in the central hall's floor area (flood fill from (13,8)); kills inside = monsters killed while inside the hull | |

## Results (`[measured]`, under the assumptions above)

### Q1. The decided first strike (`r3_q1_breach_share.png`, `r3_q1_wreck_time.png`, `r3_q1_stepup_delay.png`; `results/r3_q1.json`)
- **Share of raids with a wrecked wall, wall 300 HP, D1, N = 6 / 12 / 24 / 48:** `r2-1s` 66 / 69 / 49 / 23%; `r2-now` 89 / 97 / 99 / 97%; **`new-a` 89 / 96 / 99 / 97%**; `new-b` 87 / 93 / 99 / 92%. The decided rule behaves almost exactly like round 2's "first hit at once"; the 0.3-s wind-up on a fresh spot costs almost nothing, because most hits are either repeats or step-ups. [measured]
- **Seconds from first contact to the first wreck** (runs with a wreck, median and 10th–90th percentile), wall 300, D1: `new-a` 17.0 (11.7–21.3) / 12.5 (9.3–17.7) / 10.7 (7.3–14.2) / 8.8 (6.8–14.6); `new-b` 17.7 / 13.1 / 11.7 / 9.8; `r2-now` 16.5 / 12.1 / 10.4 / 8.2; `r2-1s` 20.4 / 15.9 / 14.2 / 14.1. Wall 150: `new-a` 8.3 / 6.4 / 5.6 / 5.0, `new-b` 8.3 / 6.8 / 6.0 / 5.3, `r2-1s` 9.7 / 8.1 / 7.8 / 7.9. With the decided rule, **more monsters with the same total HP break the first wall sooner** (the director's principle), as round 2's "at once" sensitivity showed. [measured]
- **D2** (weak monsters hit weakly) is unchanged in kind: at wall 300 only N = 6 breaks walls (89% under `new-a`), 0% from N = 12; at wall 150, 100 / 96 / 2 / 0%. [measured]
- **Walls lost per raid**, wall 300, D1: `new-a` 1.06 / 1.25 / 1.88 / 1.62 (`r2-1s` 0.67 / 0.72 / 0.50 / 0.23); wall 150: 3.5 / 3.7 / 4.7 / 6.4 (`r2-1s` 3.0 / 2.8 / 2.9 / 2.9). Turrets lost (the first wreck is usually a corner): 0.87 / 0.89 / 0.97 / 0.78 at wall 300. [measured]
- **Raid length after contact** (median), wall 300, D1: `new-a` 29.5 / 25.6 / 20.3 / 17.4 s (`r2-1s` 25.1 / 23.0 / 19.1 / 16.2). Kills by turrets / otters, `new-a`: 5.7 / 0.3, 10.9 / 1.1, 19.8 / 4.2, 38.1 / 9.9 (otters' share grows with N, as in round 2). [measured]
- **Step-ups per raid** (a pusher walking into the spot of a striker that died), wall 300, D1: 3.5 / 6.9 / 12.3 / 22.4. **Under `new-a`, 75 / 68 / 65 / 65% of step-ups hit on their arrival tick** (wall 150: 67 / 63 / 63 / 60%); the rest wait a median of well under 0.3 s: pooled delays are 0–0.1 s for 6–8%, 0.1–0.3 s for 10–14%, 0.3–0.5 s for 4–14% and 0.5–1 s for at most 3% (longer than the wind-up when the striker died just after a hit and the walk in was short). Mean delay 0.05 / 0.09 / 0.10 / 0.11 s. The decision log expected "about one or two in three"; it is about two in three or more. [measured]
- Under `new-b`, 87–95% of step-ups wait exactly 0.3 s and the rest longer (mean delay 0.31–0.32 s). [measured]
- **`new-a` against `new-b`, seed by seed** (same spawn; both wrecked): `new-b`'s first wreck comes a median 0.3 s later at every N and both wall strengths (0.55 s at N = 48, wall 300); mean 0.7–0.9 s at wall 300 and 0.2–0.4 s at wall 150; 10th–90th percentile 0–2.3 s. `new-b` also wrecks no wall in 2–5 more seeds per 100 at wall 300. [measured]
- **Per-kind wind-ups** with `new-a` (N = 6 and 12): 0.3 / 0.4 / 0.5 / 0.7 s give breach shares within 1 point and first-wreck medians within 0.5 s of each other (wall 300, D1: N = 6 17.0–17.2 s, N = 12 12.3–12.8 s). A longer wind-up only touches fresh spots, and step-ups still hit on arrival 62–79% of the time. [measured]

### Q2. Who goes in through a breach (`r3_q2_entry_share.png`, `r3_q2_after_hole.png`, `r3_q2_scene_n24.png`, `r3_q2_scene_n48.png`; `results/r3_q2.json`, `results/r3_q2scenes.json`)
Anchored, decided first strike, 9×9 deck with the otters on their steps; otters cannot be hurt (Q4 has the real indoor fight). Numbers are over raids with a hole.
- **Raids with a hole:** wall 150 HP, D1: 100% at every N; wall 300 HP, D1: only 16 / 36 / 67 / 67% (N = 6 / 12 / 24 / 48), although 89–99% wreck a wall: the first wall to fall is usually a corner, and a fallen corner opens no way in. [measured]
- **How many go in, middle setting (pNear 0.7, D 7), wall 150, D1, N = 6 / 12 / 24 / 48:** at the first hole 1.4 / 2.6 / 4.1 / 6.4 monsters go in, **43 / 39 / 33 / 27% of the live monsters outside**; over all holes 51 / 42 / 35 / 29%. Holes per raid 1.7 / 2.0 / 2.6 / 3.7. The share falls with N because a bigger swarm is spread over more of the hull. [measured]
- **Across the sweep** (wall 150, D1, first hole): from 7% (pNear 0.5, D 4, N = 48) to 67% (pNear 0.9, D 10, N = 6). D matters more than pNear: at pNear 0.7, D 4 / 7 / 10 gives 28 / 43 / 52% at N = 6 and 11 / 27 / 38% at N = 48. The smooth halving curve (pNear 0.7, halving every 3.5 tiles) is within 1–4 points of the linear one. [measured]
- **A monster reaches an otter** (wall 150, D1): middle setting 73 / 82 / 87 / 96% of raids with a hole, a median 1.9–2.0 s after the first hole; pNear 0.5, D 4: 45–47%; pNear 0.9, D 10: 86–100%; all-in 96–100%; none-in 0%. On this deck the firing steps stand right behind the middle of each face, so a monster through a mid-face hole is next to an otter at once; that is why the time is about 2 s whatever the setting. [measured]
- **Walls that fall after the first hole** (wall 150, D1): none-in 1.45 / 1.76 / 2.77 / 4.43; middle 0.77 / 1.19 / 1.77 / 2.93; pNear 0.9, D 10: 0.44 / 0.81 / 1.29 / 1.94; all-in 0 / 0 / 0 / 0.02 (round 2's goInside picture: once everyone leaves the walls, no more walls fall). [measured]
- **The walls stay busy:** 5 s after the first hole, 99 / 93 / 91 / 86% of the live monsters still outside are striking, pushing or stepping up at a wall (middle setting, wall 150; 90–91 of 100 raids still running); 10 s after, 85–100% (but only 11–58 raids still running). In the scene pictures, purple monsters walk to the hole and strike the otter on the step behind it while red and orange crowds keep at the neighbouring walls. [measured]
- **Wall 300:** few raids open a hole; at the middle setting a monster reaches an otter in 0 / 6 / 15 / 3% of them, and 0.1–0.5 walls fall afterwards. **D2** gives the same pattern where it breaks walls at all (wall 150, N = 12 under D2 is the same fight as wall 300, N = 12 under D1: 30 hits per wall either way). [measured]
- A chase with monsters entering a moving machine is out of scope here; it belongs to the later chase-while-moving topic. [not modelled]

### Q3. Mortar numbers (`r3_q3_breach_share.png`, `r3_q3_mortar_stats.png`, `r3_q3_coarse.png`; `results/r3_q3.json`, `results/r3_q3coarse.json`)
Settings are written range / minimum range / blast r / damage per shell / interval. D1, wall 300 HP unless said; N = 6 / 12 / 24 / 48.
- **Sight line (the decided rule):** a basic turret on a corner sees 227 outside tiles within its range; a basic turret on the centre pillar sees **0** (the hull walls block it). A mortar there works only through shared sight. [measured]
- **Baselines:** 4 corner basic turrets wreck a wall in 89 / 96 / 99 / 97% of raids; **with a fifth basic turret on the north face 49 / 67 / 73 / 76%.** [measured]
- **Reference mortar 12 / 3 / r1 / 30 / 3 s:** breach 0 / 0 / 0 / 1% on the pillar and 0 / 1 / 0 / 2% on the face. The mortar makes 34 / 44 / 58 / 46% of the kills (pillar) and 45 / 48 / 51 / 43% of all damage; **monsters hit per shell 1.9 / 2.6 / 3.5 / 5.3**, growing with N because a bigger swarm crowds more monsters into each 3×3 square. It was never lost. [measured]
- **Coarse sweep** (30 seeds per cell, `r3_q3_coarse.png`): on the pillar, 86% (N = 12) and 79% (N = 48) of the 216 cells give no breach at all, the worst cell 37%. Mean breach share by value: range 8 / 10 / 12 / 14 → 20 / 3.3 / 2.0 / 1.1%; r 1 / 2 → 8.6 / 4.5%; damage 15 / 30 / 45 → 8.9 / 5.5 / 5.2%; interval 2 / 3 / 4 s → 4.7 / 6.3 / 8.7%; **minimum range 2 / 3 / 4 → 6.6 / 6.5 / 6.5% (no effect on the 9×9 deck)**. Every cell but one is at or below the fifth turret (57% at N = 12, 70% at N = 48); the exception is face, range 8, 15 / 4 s at N = 12: 60% (within the noise of 30 seeds). [measured]
- **Range is the one setting that can fail outright, and only on the face wall.** Range 8 on the face: breach 42 / 44 / 43 / 45%, the mortar idle 66 / 63 / 58 / 45% of the time, all of it "out of range" (the far corners are more than 8 tiles from (4,0)). On the pillar, range 8 already reaches every wall (breach 0 / 3 / 0 / 0%). Range 10 on the face: 3 / 11 / 4 / 11%. [measured]
- **Damage and interval:** 15 / 4 s gives 19 / 28 / 19 / 7% (pillar) and 21 / 35 / 20 / 11% (face); 45 / 4 s 0 / 0 / 0 / 7% and 0 / 0 / 1 / 11%. **The weakest setting 10 / 5 s gives 62 / 70 / 71 / 51% (pillar) and 66 / 69 / 65 / 55% (face): about a fifth basic turret** (49 / 67 / 73 / 76%), worse with 6 tough monsters and better with 48 weak ones. Its kill share is 8–14%. [measured]
- **Blast r = 2 (5×5):** 0% breach everywhere, 2.5 / 3.6 / 4.9 / 8.8 hits per shell, kill share up to 69%. Minimum range 4 instead of 3 changes nothing measurable (identical breach shares). [measured]
- **Idle "unseen"** is at most 3% of the time for any shortlist setting; shared sight covers nearly the whole ring on this deck. [measured]
- **The face mortar's own wall:** monsters strike the middle of a face rarely (they go for the nearest wall, mostly corners): on average 0–14.5 ticks (under 0.5 s) per raid. When they do, 52–100% of the monsters at that wall stand inside the minimum range, so the mortar cannot help its own wall; on this deck it hardly matters. [measured]
- **Shell flight time** (reference setting): 0 s → 2.2 / 3.0 / 4.0 / 6.6 hits per shell, no breaches; 2 s → 1.8 / 2.3 / 3.1 / 4.5 hits per shell, breach up to 11% (pillar, N = 48) and 5% (face, N = 48). Monsters walk out of the square while the shell flies, more so in a big fast-moving swarm. [measured]
- **D2:** as before, only N = 6 breaks walls (base 89%, fifth 49%); the mortar rows follow the D1 rows at N = 6 and are 0% from N = 12. [measured]
- Power use is not modelled; a mortar that draws power would compete with the basic turrets in a way this lab does not show. [not modelled]

### Q4. Indoor defense with rooms (`r3_q4_otters_down.png`, `r3_q4_hall.png`, `r3_q4_kills_inside.png`, `r3_q4_scenes.png`; `results/r3_q4.json`)
240 points × 100 seeds: wall 150 / 300 × alarm east / random × entry middle (pNear 0.7, D 7) / all-in × hold / retreat × turret set × N = 12 / 24 / 48, on the rooms layout (corners, + mortar, + 2 inside turrets) and the empty interior (corners, + mortar). D1, decided first strike, 4 otters. Unless said: wall 150, middle entry, numbers for N = 12 / 24 / 48.
- **Holes:** wall 150: 99–100% of raids open a hole. Wall 300: alarm east only 41 / 28 / 26% (the east face has four firing steps behind it), alarm random 95–97%. [measured]
- **Time from the first hole to the first otter hit:** a median 1.4–2.7 s in almost every setup (3.5 s and 7.3 s in two retreat points with the corner turrets only). The first otter **down** comes later: hold 7–14 s after the hole on the rooms layout, retreat 9–27 s at wall 150 (up to 43 s at wall 300); on the empty interior 5–8 s (hold) and 9–12 s (retreat). [measured]
- **Otters down per raid (of 4), alarm east:** hold — corners 0.55 / 0.46 / 0.56, + mortar 0.20 / 0.12 / 0.15, + inside turrets **the same as corners** (no monster gets past the east corridor, so the inside turrets never fire). Retreat — corners 0.93 / 0.66 / 0.76 (all four down in 4–6% of raids), + mortar 0.04 / 0.09 / 0.03, + inside turrets 0.21 / 0.11 / 0.07. [measured]
- **Otters down, alarm random:** hold — corners 2.53 / 2.49 / 2.47 (all four down in 10–15%), + mortar 0.96 / 0.79 / 0.91, + inside turrets 1.97 / 1.88 / 1.91. Retreat — corners **3.47 / 3.72 / 3.64 (all four down in 78–90%)**, + mortar 0.65 / 0.54 / 0.77, + inside turrets 1.14 / 1.25 / 1.36. [measured]
- **So the mortar lowers otter losses in every setup** (by about 60–96%), and the inside turrets do so only where monsters reach their sight: 20–25% fewer losses with hold and a random alarm, about 63–91% fewer with retreat, none with hold and an east alarm. Retreating with only the corner turrets is worse than holding (east 0.66–0.93 against 0.46–0.56; random 3.5–3.7 against 2.5); retreating with the mortar or the inside turrets is better than holding with the same set. [measured]
- **Doors** (rooms, retreat): 0.7–1.3 doors broken per raid at wall 150, almost every door that is struck falls; a door held a median **14 s** with the east alarm (one monster at it, 15 hits less the wind-up offset) and 8–14 s with a random alarm (pushed crowds); at wall 300, 15–29 s. With hold, doors are rarely struck: none with the east alarm, 0.5–0.7 per raid with a random alarm (corners), 0–0.2 with the mortar or the inside turrets. Inside walls broken per raid (rooms, wall 150): hold 0.02–0.29 (east) and 0.75–3.9 (random); retreat 1.0–2.2 (east) and 2.1–3.6 (random). [measured]
- **Monsters reaching the central hall:** hold, east: 0; hold, random: corners 2.9 / 5.1 / 8.1, + mortar 0.4–0.5, + inside turrets 2.1 / 3.4 / 5.1. Retreat, east: corners 3.3 / 5.7 / 10.3, + mortar 2.8 / 3.6 / 6.0; retreat, random: corners 7.3 / 14.0 / 26.4, + mortar 5.8 / 8.2 / 14.1. [measured]
- **Kills inside** (N = 24, wall 150; `r3_q4_kills_inside.png`): east, hold: otters 4.0, turrets 0.2 (+ mortar: mortar 1.8, otters 2.3); east, retreat: otters 6.3 (+ mortar: mortar 4.8; + inside turrets: turrets 3.3, otters 3.4); random, retreat: otters 7.0, turrets 0.0 (+ mortar: mortar 10.2, otters 3.1; + inside turrets: turrets 9.9, otters 6.4). [measured]
- **Rooms against an empty interior (same hull, steps and hall):** with hold the rooms help a little where monsters spread inside (random alarm: 2.5 otters down against 3.0–3.2; all-in from the east: 0.47–0.54 against 0.81–0.99), and the first otter goes down later (7–14 s against 5–8 s after the hole). With retreat and the corner turrets the rooms cost otters from the east (0.66–0.93 against 0.18–0.50: the otters leave the one-tile east corridor through one door in single file, and in the hall they see monsters only once they come through a door) and make no difference with a random alarm (3.5–3.7 both). With the mortar the empty interior is slightly better (retreat: 0–0.02 east, 0.31–0.78 random, against 0.03–0.09 and 0.54–0.77). [measured]
- **All-in** (worst case) on the rooms layout changes little against the middle setting with hold (east: 0.47–0.54 otters down; random: 2.4–2.7); with retreat and the corners it adds about 0.3–0.5 otters down from the east (1.11–1.26). [measured]
- **Wall 300** with the east alarm: few holes, at most 0.19 otters down per raid in any setup. With a random alarm: hold — corners 1.71–1.79, + mortar 0.50–0.56, + inside 1.12–1.25; retreat — corners 2.62–2.78, + mortar 0.19–0.46, + inside 0.47–0.71. [measured]
- The scene picture (`r3_q4_scenes.png`, seed 1000, N = 24, east, mortar): 8 s after the hole the holding otters still stand on the east steps, one under attack next to the breach in the storeroom; the retreating otters stand in the hall while the monsters that came in walk through the storeroom towards its closed door. [measured]

## Claude's reading (not approved; the director decides)
- **Q1 — the decided first strike is, in numbers, round 2's "first hit at once".** Breach shares and first-wreck times are within 1–3 points and 0.5 s of it, and the director's principle (more monsters, same total HP, break walls sooner) shows clearly under D1. Option (b) would cost about 0.3 s per first wreck (0.7–0.9 s on average at wall 300) and a few breaches per 100 raids: small, so the choice between (a) and (b) can be made on how it looks. Under (a) about two step-ups in three hit on the tick they arrive, more than the one or two in three expected; if that looks abrupt on screen, a short animation-only wind-up would not change the numbers much (option (b) measures the cost of a real one). Per-kind wind-ups of 0.4–0.7 s barely matter for walls.
- **Q2 — the distance-based chance gives the mixed picture the director asked for.** With the middle values (pNear 0.7, D 7 tiles) about a third to two fifths of the monsters outside go in at a hole, and nearly all of those that stay keep at their walls. The outcome sits between the two extremes of round 2: fewer walls fall than with nobody going in, and far fewer monsters come in than with everybody. Since D moves the share more than pNear, D is the main dial ("how far the news of a hole spreads"), pNear the fine one. On this small deck almost any entry reaches an otter within 2 s, because the steps sit right behind the walls; Q4's rooms show what the inside layout changes.
- **Q3 — at almost any value in the swept ranges a mortar is far stronger than a fifth basic turret on this deck.** The reference 12 / 3 / r1 / 30 / 3 s all but ends breaches (0–2% against 49–76% for a fifth turret) and takes about half the kills, and it gets better as the swarm gets bigger (5 hits per shell at N = 48), which suits its role against crowds. To make a mortar "worth one more basic turret" it has to come down to about 10 damage every 5 s (a fifth of the reference's damage rate), so the grid values are on the strong side if the mortar is meant to be a sidegrade. Range is the dial that matters for placement: on the face wall a short range (8) leaves the far corners uncovered and the mortar idle 45–66% of the time, while from the centre pillar any range of 8 or more covers the deck. The minimum range does not matter on a 9×9 deck (it will on bigger machines and for the mortar's own wall, which here is rarely attacked). A longer shell flight (2 s) costs about a fifth of the hits per shell. Power cost, not modelled, is the obvious balancing lever left.
- **Q4 — on this layout the mortar is what keeps otters alive indoors; retreat pays off only with support in the hall.** Holding the steps against an alarm from the east is already safe (about half an otter lost at wall 150, almost nothing at 300): the east corridor puts four steps right behind the threatened face, and the monsters that come in meet an otter at once and never reach the rooms, so inside turrets add nothing there. Against an alarm from another side, holding costs about 2.5 of 4 otters and a scripted "everyone to the hall" retreat with only the corner turrets is a wipe in most raids (3.5–3.7 down): the otters stop shooting while they walk, the hall has few lines of sight, and up to 26 monsters reach it. With the mortar at (11,13) or two turrets that see the hall, the same retreat is the better order (0.5–1.4 down). The rooms themselves are a mixed blessing: closed doors buy 8–14 s each (15–29 s at wall 300) and delay the first loss, but the one-door east corridor and the walled hall cost otters during a retreat. A better retreat (part of the team, earlier or later, or rooms with a second exit from the east corridor) would be worth a look, since retreat is a player order and players will try it.

## Files (round 3)
- `lab3.ts` — the round-3 raid model (`runRaid3(params, seed)`), reference assumptions `REF3`, layouts (`squareDeck`), turret kinds (`BASIC3`, `mortarKind`).
- `experiments3.ts` — groups q1, q2, q2scenes, q3coarse, q3, q4, and `repro` / `check`; writes `results/r3_*.json`.
- `plot3.py` — charts `charts/r3_*.png`.
- `results/r3_q1.json`, `r3_q2.json`, `r3_q2scenes.json`, `r3_q3coarse.json`, `r3_q3.json`, `r3_q4.json` — every reported number (100 seeds; the coarse mortar sweep 30).
- `charts/r3_q1_*.png`, `r3_q2_*.png`, `r3_q3_*.png`, `r3_q4_*.png` — the charts named in the results above.

# Round 4 — breach entry shape, mortar power and the power cap, retreat orders

Rounds 1–3 above stay as they were (their files are unchanged and still reproduce). Round 4 builds on round 3's model: `lab4.ts` is a copy of `lab3.ts` with three additions (a "core" entry curve with distance-band counts, a power cap on turret fire, and more scripted retreat orders). As before, **nothing here is a rule, a spec or config**, and nothing touches `src/` (the lab only imports `src/core/rng.ts`, and round 2's otter gun and push curve from `lab2.ts`).

## Run (round 4)

```bash
node experiments/monster-lab/experiments4.ts repro          # round 4 code with round 3's settings against round 3's saved rows
node experiments/monster-lab/experiments4.ts q1a q1b        # one or more groups: q1a q1b q1scenes q2a q2b q2c q3 → results/r4_*.json
node experiments/monster-lab/experiments4.ts check          # determinism: re-run sample points in a fresh process, compare with the saved JSON
python3 experiments/monster-lab/plot4.py                    # charts/r4_*.png (needs matplotlib)
npx tsc --noEmit -p experiments/monster-lab/tsconfig.json   # typecheck (rounds 1–4)
```

Every group spreads its points over 4 worker threads (`LAB_THREADS`); every point is seeded on its own, so the thread count does not change any number. Every reported point uses **100 seeds** (1000–1099). All numbers are D1 (every monster hits for 10); D2 behaved the same way in rounds 2–3 and is not re-run.

## What changed from round 3, and why

| Round 3 | Round 4 | Why |
|---|---|---|
| Entry chance `pNear × max(0, 1 − d/D)`, so even a monster right next to the hole (d = 1) went in at most pNear × (1 − 1/D) | Adds the **core curve** `coreR-DX`: p = 1 when d ≤ R, (X − d)/(X − R) when R < d < X, 0 when d ≥ X; round 4's reference is **core2-D10** | Decided 2026-12-20: monsters near a hole almost all go in |
| Went-in counts per hole | Also by walking-distance band (0–2, 2–4, 4–6, 6–8, 8–10, 10+ tiles) | To see the curve as it plays out |
| Mortar reference 30 per shell every 3 s | **Decided mortar: 15 per shell every 4 s**, range 12, minimum range 3, 3×3 blast, flight 1 s | Decided 2026-12-20 |
| Power not modelled | **Power cap:** every tick, ratio = min(1, supply ÷ draw of the live turrets); every turret reloads at that ratio | Decided 2026-12-20 (power caps turret fire) |
| One scripted retreat (all four to the hall 2 s after the first hole) | Also at the first hole, at the first otter hit, and a partial retreat (two otters); a layout with a second exit from the east corridor | Q3 (retreat is a player order) |
| Wall 150 / 300, D1 / D2 | D1 only; wall 150 on the rooms map | Compute budget; D2 behaved the same in rounds 2–3 |

**Round 3 still reproduces in round 4's code.** With round 3's settings (power not capped, round-3 entry curves, orders hold / retreat), `experiments4.ts repro` gives field-for-field the saved round-3 rows: Q2 `p0.9-D10` and `p0.7-D7` at N = 12 and 48 (D1, wall 150; 62 fields each), the Q3 shortlist row 12 / 3 / r1 / 30 / 3 s on the pillar at N = 24 (54 fields), and two Q4 rows (rooms, N = 24, wall 150, middle entry, mortar: retreat with the east alarm and hold with a random alarm; 70 fields each). In Q1(a) all 32 reference rows (`p0.9-D10`, `p0.7-D7`, `all-in`, `none-in` × N × wall 150 / 300) equal round 3's saved rows (`round3Match` in `results/r4_q1a.json`). [measured]

## Decided rules the model holds

Taken from `docs/DECISIONS.md` on main (90f797a). Everything round 3 held (grid; one standing monster per tile, walkers pass through each other but not through otters; strikes only from the four facing tiles, also at doors and on otters; crowd push from the two rows behind, 3 then 5 tiles, min(3, √crowd) per striker, nearest place with room, no push for monsters inside striking otters; 8 directions, no corner cutting, 10 / 14, 3 tiles/s, 30 ticks/s, one shared flow field; outside monsters strike the nearest wall, doors count as walls with wall health; monsters inside go for the nearest otter and break closed doors and walls in the way; start line 30 s of walking away; combat = lever down = anchored, turrets on, no repair; turrets on walls only, power only, sight from anywhere in their tile, walls block sight and wrecks do not, a falling wall wrecks its turret, wrecks passable; otters shoot from 1×1 firing steps over the outer walls they touch and at monsters inside, no ammo, no power; first strike option (a): 0.3-s wind-up on a fresh spot, a stepping-up pusher takes over the spot's clock and strikes on arrival if it has run out; breach entry a distance-based chance, one seeded roll per live outside monster per hole, walking distance when the wall falls, a fallen corner alone is not a hole), plus:
- **breach entry values:** monsters near a hole almost all go in; only those farther away keep striking their own walls (candidate values: 0.9 next to the hole falling to zero at 10 tiles, or certain entry within 1–2 tiles falling to zero at 8–10 tiles; Q1 measures both);
- **mortar starting values:** 15 damage per shell, a shell every 4 s, range 12, minimum range 3, a 3 × 3 blast, shell flight 1 s; walls only; shared sight; the blast hurts monsters only; it aims at the tile where its blast catches the most seen monsters (Claude's handling, as in round 3);
- **power caps turret fire:** with less power than the turrets draw, every turret fires more slowly by the same ratio, power available ÷ power drawn;
- **the heart generator is built in at the machine's centre:** on the 24 × 20 map it is the 3 × 3 `G` in the central hall; it is never struck (monsters inside go for otters). Nothing changes in the model for this.

## Round-4 assumptions (all lab-only; `REF4` in `lab4.ts` unless named)

Round 3's lab choices stay unless a line below changes them (9×9 deck with 4 corner basic turrets at 10 damage/s and 3 otters at 5 damage/s on the steps; base monster 100 HP, 10 per hit, a hit every 1 s; swarm split N = 6 / 12 / 24 / 48 with the same total 600 HP; push P1; alarm direction at random; anchored; the 24×20 rooms map with 4 otters of 100 HP, the facing-alarm step pick, the hall tiles, doors and routing of round 3 Q4).

| Value | Lab choice | Note |
|---|---|---|
| **Q1 entry** | | |
| Curves | `p0.9-D10` (round 3's linear curve), `core1-D8`, `core1-D10`, `core2-D8`, `core2-D10`; references `p0.7-D7`, `all-in`, `none-in` re-run in round 4's code | candidate values from the decision log |
| Reference for the rest of round 4 | **`core2-D10`** | Claude's handling (the decision log's "Claude's handling"); not decided |
| Distance d | as round 3: walking cost to the hole tile over outside ground ÷ 10, at the tick the wall falls; a monster next to the hole has d = 1 (diagonal 1.4), so under `core1-*` a diagonal neighbour is not certain | as round 3 |
| Distance bands | 0–2 (d ≤ 2), (2, 4], (4, 6], (6, 8], (8, 10], more than 10 (monsters out of reach of the hole count as 10+); counted over every roll | measure definition |
| Q1(b) power | not capped (the supply is always enough) | as asked |
| Q1(c) scenes | 9×9 deck: the seed whose first-hole went-in share is closest to the median of the 100 seeds (ties to the lower seed); rooms map: the first seed (from 1000) with a hole that is still running 8 s later | lab-only picks |
| **Q2 power** | | |
| Units | power counted in basic-turret units: a live basic turret draws 1, the mortar m; the supply S reaching the defense is given (generator, home loads and the lever's transfer not modelled) | lab-only |
| Cap | every tick, ratio = min(1, S ÷ draw of the **live** turrets), in integer thousandths (floor); a wrecked turret draws nothing, so the others speed up; otters' guns draw nothing | the decided rule; units and rounding lab-only |
| Reload | each turret's reload counts down in thousandths of a tick by `1000 × ratio` per tick; a shot sets it to `interval × 1000` plus the (≤ 0) overshoot of the last tick; a turret that is ready but has no target holds at 0 (no banking) | at ratio 1 this is round 3's integer timing exactly (checked by `repro`) |
| Q2(a) loadouts | A: 5 basic turrets (the 4 corners + (4,0)), draw 5; B: 4 corners + the decided mortar on the centre pillar (4,4) drawing m ∈ {1, 1.5, 2, 3, 4}; C: 3 corners (**south-east corner (8,8) left empty**) + the same mortar; S = 5 | as asked; the empty corner is a lab pick |
| Fair draw | per N, the m at which B's breach share equals A's, by straight-line interpolation between the swept m | measure definition |
| Q2(b) | B with the mortar's draw from Q2(a) when it gives a fair value at every N (mean over N rounded to 0.5), else 2 (provisional); supply 100 / 80 / 60 / 40% of the full draw 4 + m | as asked |
| Q2(c) coverage | straight-line distance from the centre of (11,13) to tile centres; "outside tiles that touch an outer wall" = outside tiles with a wall, door or turret tile as a 4-neighbour (8-neighbour also listed) | measure definition |
| Q2(c) best range | the setting with the fewest otters down at N = 24, then the most mortar kills, then the shorter range | lab-only pick rule |
| **Q3 orders** | | |
| `retreat-2s` | round 3's retreat: every standing otter to the nearest free hall tile 2 s after the first hole | round 3 |
| `retreat-0s` | the same, ordered at the first hole: it takes effect on the next tick (1/30 s later), because the hole opens during the monsters' part of a tick | lab-only timing |
| `retreat-hit` | the same, ordered when the first otter is hit (takes effect on the next tick); if no otter is ever hit, no retreat | lab-only |
| `retreat-part` | 2 s after the first hole, only the 2 standing otters whose steps are nearest the first hole by walking distance (8 directions over the machine's floor, doors counted as passable, monsters and otters ignored; ties by otter order) go to the hall; the other two hold | lab-only |
| `rooms+exit` | the rooms map plus a door at **(21,4)**, from the east corridor (x = 22) into the research room, which already has a door (16,8) to the hall. (21,4) touches no outside tile, so the hull is unchanged. The corridor then has two exits: (21,9) and (21,4) | lab-only pick |
| End of a raid | as round 3: all monsters dead, all 4 otters down, or 600 s | |

## Results (`[measured]`, under the assumptions above)

### Q1. Breach entry: the new shape (`r4_q1_entry_curve.png`, `r4_q1_deck.png`, `r4_q1_rooms_otters_down.png`, `r4_q1_scene_deck_n24.png`, `r4_q1_scene_deck_n48.png`, `r4_q1_scene_rooms.png`; `results/r4_q1a.json`, `r4_q1b.json`, `r4_q1scenes.json`)
**(a) 9×9 deck**, anchored, otters on their steps and unhurt, 4 corner basic turrets, no mortar. Wall 150 HP (every raid opens a hole) unless said; N = 6 / 12 / 24 / 48.
- **Share of the live monsters outside that go in at the first hole:** `core2-D10` **89 / 86 / 76 / 68%** (3.0 / 5.7 / 9.7 / 16.4 monsters); `core2-D8` 84 / 80 / 71 / 59%; `core1-D10` 81 / 78 / 69 / 61%; `core1-D8` 76 / 71 / 61 / 50%; `p0.9-D10` 67 / 63 / 57 / 49%; round 3's `p0.7-D7` 43 / 39 / 33 / 27%. Over all holes: `core2-D10` 91 / 88 / 80 / 75%, `p0.9-D10` 72 / 69 / 59 / 53%. [measured]
- **Monsters within 2 tiles of a hole that go in** (all holes): `core2-*` **100%** at every N (by construction); `core1-*` 92–98% (a diagonal neighbour at 1.4 tiles is not certain); `p0.9-D10` 76–83%; `p0.7-D7` 53–60%. [measured]
- **Went in by distance band**, pooled over N, all holes (`r4_q1_entry_curve.png`): `core2-D10` 100 / 85 / 59 / 35 / 10 / 0% for 0–2 / 2–4 / 4–6 / 6–8 / 8–10 / 10+ tiles; `core2-D8` 100 / 82 / 47 / 16 / 0 / 0%; `core1-D10` 95 / 77 / 52 / 30 / 10 / 0%; `core1-D8` 94 / 70 / 38 / 14 / 0 / 0%; `p0.9-D10` 78 / 62 / 41 / 24 / 10 / 0%; `p0.7-D7` 56 / 37 / 17 / 1 / 0 / 0%. **On the 9×9 deck almost every monster is within 10 tiles of a hole**: of about 5,560 rolls under `core2-D10`, 22% were within 2 tiles, 41% at 2–4, 23% at 4–6, 11% at 6–8, 3% at 8–10 and 0.4% beyond 10. So the deck shows the near part of the curve; the 24×20 map has the far walls. [measured]
- **A monster reaches an otter** (raids with a hole): `core2-D10` 96 / 97 / 99 / 100%, a median 1.7–1.9 s after the first hole; `p0.9-D10` 86 / 95 / 97 / 100%; `p0.7-D7` 73 / 82 / 87 / 96%; all-in 96–100%. [measured]
- **Walls that fall after the first hole:** `core2-D10` **0.21 / 0.41 / 0.82 / 1.26**; `core2-D8` 0.26 / 0.52 / 0.93 / 1.53; `core1-D10` 0.28 / 0.56 / 1.00 / 1.49; `core1-D8` 0.36 / 0.69 / 1.26 / 1.87; `p0.9-D10` 0.44 / 0.81 / 1.29 / 1.94; `p0.7-D7` 0.77 / 1.19 / 1.77 / 2.93; none-in 1.45 / 1.76 / 2.77 / 4.43; all-in 0 / 0 / 0 / 0.02. [measured]
- **Those that stay keep at their walls:** 5 s after the first hole, under `core2-D10`, 100 / 100 / 97 / 97% of the live monsters still outside are striking, pushing or stepping up (66 / 68 / 77 / 83 raids still running); under `p0.9-D10` 100 / 96 / 95 / 92%. [measured]
- **Wall 300 HP:** only 16 / 36 / 67 / 67% of raids open a hole (the first wall to fall is usually a corner); where they do, `core2-D10` sends in 91 / 91 / 87 / 84% at the first hole (`p0.9-D10` 78 / 72 / 66 / 64%), and 0.03–0.12 more walls fall. [measured]

**(b) 24×20 rooms map**, wall 150, D1, decided mortar at (11,13) where named, power not capped; otters down per raid (of 4), N = 12 / 24 / 48, `core2-D10` against `p0.9-D10` and `p0.7-D7` (`r4_q1_rooms_otters_down.png`):

| Orders · turrets · alarm | `core2-D10` | `p0.9-D10` | `p0.7-D7` |
|---|---|---|---|
| hold · corners · east | 0.57 / 0.57 / 0.57 | 0.62 / 0.53 / 0.67 | 0.55 / 0.46 / 0.56 |
| hold · corners · random | 2.66 / 2.58 / 2.54 | 2.64 / 2.58 / 2.56 | 2.53 / 2.49 / 2.47 |
| hold · + mortar · east | 0.44 / 0.26 / 0.05 | 0.41 / 0.28 / 0.15 | 0.32 / 0.27 / 0.16 |
| hold · + mortar · random | 1.60 / 1.37 / 1.09 | 1.54 / 1.42 / 1.05 | 1.53 / 1.42 / 1.07 |
| retreat 2 s · corners · east | 1.17 / 1.12 / 1.35 | 1.16 / 0.90 / 1.07 | 0.93 / 0.66 / 0.76 |
| retreat 2 s · corners · random | 3.75 / 3.77 / 3.84 | 3.73 / 3.77 / 3.78 | 3.47 / 3.72 / 3.64 |
| retreat 2 s · + mortar · east | 0.29 / 0.18 / 0.13 | 0.31 / 0.16 / 0.08 | 0.25 / 0.11 / 0.04 |
| retreat 2 s · + mortar · random | 2.13 / 1.72 / 1.03 | 2.08 / 1.88 / 1.02 | 2.01 / 1.85 / 1.25 |

- **The entry shape changes otter losses little on this map.** With hold, the three shapes are within 0.1–0.4 otters of each other in every setup. The largest gap is the retreat from the east with the corner turrets only: `core2-D10` 1.12–1.35 against `p0.7-D7` 0.66–0.93 (more monsters come in, 2.5 / 3.1 / 4.6 per hole against 1.1 / 1.3 / 1.6, and catch the otters in the corridor). All four otters go down in 10–21% of raids with hold and the corners and a random alarm, 91–94% with the 2-s retreat. [measured]
- **More monsters come in:** monsters per hole, hold, random alarm, corners: `core2-D10` 2.8 / 3.9 / 5.7, `p0.9-D10` 2.1 / 2.9 / 4.1, `p0.7-D7` 1.3 / 1.8 / 2.5. Yet monsters reaching the central hall are about the same (hold, random, corners: 3.2 / 5.0 / 8.2 against 2.9 / 5.1 / 8.1), because the extra monsters meet an otter on its step first. [measured]
- **First otter hit / down:** a median 1.4–1.8 s after the first hole for every shape; the first otter is down 7–10.5 s after the hole with hold (`core2-D10`), 11–23 s with the 2-s retreat. [measured]
- **The decided mortar is weaker than round 3's reference** (15 every 4 s against 30 every 3 s, a third of the damage rate): hold, random alarm, `p0.7-D7`: 1.53 / 1.42 / 1.07 otters down against round 3's 0.96 / 0.79 / 0.91; it still makes 2.7–18.5 kills per raid and lowers losses against the corners alone by 1.0–1.5 otters with hold and a random alarm. [measured]

**(c) Scene pictures.** 9×9 deck, `core2-D10`, wall 150, 5 s after the first hole: N = 24, seed 1011 (first-hole share 77% = the median); N = 48, seed 1024 (68% = the median; 17 of 25 went in, and the three monsters that stayed are still striking the south wall next to the hole). Rooms map, N = 24, alarm random, hold, corners + mortar, seed 1000, 8 s after the first hole: 13 of the 15 live monsters outside went in at the first hole (at the north end of the east corridor); they strike the otters on the corridor's steps; 3 of the 4 otters are down by the end of that raid. [measured]

### Q2. Mortar power and the power cap (`r4_q2_fair_draw.png`, `r4_q2_shortage.png`, `r4_q2_range.png`; `results/r4_q2a.json`, `r4_q2b.json`, `r4_q2c.json`)
**(a) The mortar's fair draw**, 9×9 deck, supply S = 5 units, wall 300 HP, D1, `core2-D10`; N = 6 / 12 / 24 / 48.
- **A (5 basic turrets, ratio 1):** a wrecked wall in **49 / 67 / 73 / 76%** of raids, the first wreck a median 17.1 / 12.4 / 10.5 / 8.6 s after contact (the same breach shares as round 3's "fifth turret": the entry rule only acts after a hole). [measured]
- **B (4 corner basic + decided mortar on the pillar, ratio min(1, 5 ÷ (4 + m)) at the start):** m = 1 (ratio 1): 19 / 28 / 19 / 7%; m = 1.5 (0.91): 50 / 54 / 46 / 26%; m = 2 (0.83): 70 / 72 / 56 / 39%; m = 3 (0.71): 92 / 90 / 83 / 68%; m = 4 (0.63): 99 / 100 / 96 / 87%. The mean ratio over a raid is a little above the starting ratio (m = 2: 0.85–0.87), because wrecked turrets stop drawing. [measured]
- **"The mortar is worth m basic turrets of power"** (B matches A on the breach share; straight-line interpolation between the swept m): **1.5 at N = 6, 1.9 at N = 12, 2.6 at N = 24, 3.4 at N = 48.** The bigger and weaker the swarm, the more the mortar is worth, as round 3 found for its strength. [measured]
- **The cap is a steep dial:** a 9% slowdown of every turret (m = 1.5 against m = 1) raises the breach share from 19–28% to 46–54% (N = 6–24). On this deck the 4 corner turrets are just barely enough at full speed, so a small loss of fire rate lets crowds form. [measured]
- **Mortar at m = 1 (full speed):** 0.8 / 2.2 / 5.6 / 19.8 kills per raid, 2.0 / 2.9 / 4.0 / 5.5 monsters hit per shell. [measured]
- **C (3 corner basic, the south-east corner empty, + the mortar; "trading a turret for the mortar"):** ratio 1 up to m = 2, so 64 / 65 / 62 / 48% at m = 1–2 (worse than A against 6 tough monsters, about equal at N = 12–24, better against 48); m = 3: 84 / 88 / 86 / 75%; m = 4: 97 / 93 / 97 / 90%. With m of 3 or more, C is close to B: once power is short, the fourth basic turret adds little. [measured]

**(b) Power shortage**, B with the mortar drawing **m = 2** (provisional: Q2(a)'s fair values spread from 1.5 to 3.4 over N, so there is no one clear value; 2 sits near N = 12's 1.9 and below the mean 2.35); full draw 6 units; supply 100 / 80 / 60 / 40%.
- **Wall 300, share of raids with a wrecked wall:** 100%: 19 / 28 / 19 / 7%; **80%: 78 / 80 / 67 / 45%**; 60%: 98 / 100 / 99 / 96%; 40%: 100% at every N. Already at 80% supply (every turret at about 84% speed) walls fall in most raids. [measured]
- **Wall 150:** a wall falls in 83–100% of raids even at full supply, so the breach share cannot show the shortage; walls lost per raid show it: 100%: 1.97 / 1.79 / 1.81 / 1.23; 80%: 2.19 / 2.25 / 2.20 / 2.04; 60%: 2.49 / 2.71 / 3.02 / 3.03; 40%: 2.88 / 3.21 / 3.81 / 4.07. [measured]
- **Otters take over the killing when power is short** (otters' share of all kills): wall 300: 4 / 5 / 8 / 7% at full supply, 5–11% at 80%, 12–19% at 60%, 29–37% at 40%; wall 150: 10–16%, 15–21%, 23–33%, 34–47%. The otters' guns draw no power. [measured]

**(c) Range and minimum range on the 24×20 rooms map**, mortar at (11,13) with the decided strength; hold, corners + mortar, alarm random, wall 150, D1, `core2-D10`, power not capped.
- **Distances from (11,13)** to the corner turret tiles: (0,1) 16.3, (23,1) 17.0, (0,19) 12.5, (23,19) 13.4 tiles. The mortar sits low and left of the centre, so the two front corners are farthest. [measured]
- **Outside tiles that touch an outer wall** (86 tiles, 4-neighbour) within the ring from 3 to the range: range 12: **23%**; 14: 65%; 16: 88%; 18: 100% (the farthest is 17.7 tiles away). With 8-neighbour contact: 22 / 62 / 87 / 99%. [measured]
- **N = 24, by range (minimum range 3):** mortar idle 70 / 62 / 15 / 9% of its time after contact for range 12 / 14 / 16 / 18, of which "out of range" 56 / 50 / 3.5 / 0%, "unseen" 14 / 12 / 11 / 9%, "too close" 0–0.2%; mortar kills 7.0 / 9.6 / 10.3 / 11.2 per raid; **otters down 1.37 / 0.89 / 0.58 / 0.46**; monsters reaching the hall 1.8 / 0.7 / 0.5 / 0.5; a hole in 100 / 99 / 97 / 98% of raids. [measured]
- **Minimum range 2, 3 or 4 makes no difference** here either: at every range the three rows are within 0.01 otters down and 0.05 kills of each other, and "too close" idling is at most 0.2% of the time. Monsters at a wall within 4 tiles of (11,13) are rare, since (11,13) is an inside wall far from the hull. [measured]
- **Range 12 against the best setting** (18 / 4 by the pick rule; 18 / 2 and 18 / 3 are the same within noise), N = 12 / 24 / 48: otters down 1.60 / 1.37 / 1.09 against **0.59 / 0.45 / 0.39**; mortar idle 68 / 70 / 82% against 11 / 9 / 12%; mortar kills 3.1 / 7.0 / 18.7 against 4.9 / 11.3 / 27.6. [measured]

### Q3. Retreat orders (`r4_q3_otters_down.png`, `r4_q3_hall.png`, `r4_q3_exit.png`; `results/r4_q3.json`)
Rooms map, wall 150, D1, `core2-D10`, the decided mortar where named, power not capped; 120 points × 100 seeds. Otters down per raid (of 4), N = 12 / 24 / 48:

| Orders | corners · east | corners · random | + mortar · east | + mortar · random |
|---|---|---|---|---|
| `hold` | **0.57 / 0.57 / 0.57** | **2.66 / 2.58 / 2.54** | 0.44 / 0.26 / 0.05 | 1.60 / 1.37 / 1.09 |
| `retreat-2s` (round 3) | 1.17 / 1.12 / 1.35 | 3.75 / 3.77 / 3.84 | 0.29 / 0.18 / 0.13 | 2.13 / 1.72 / 1.03 |
| `retreat-0s` | 1.47 / 1.28 / 1.22 | 3.82 / 3.80 / 3.84 | 0.40 / 0.16 / 0.15 | 2.47 / 2.00 / 1.32 |
| `retreat-hit` | 1.28 / 1.31 / 1.50 | 3.75 / 3.78 / 3.84 | 0.40 / 0.25 / 0.13 | 2.20 / 1.38 / 0.78 |
| `retreat-part` | 0.94 / 0.90 / 0.96 | 2.99 / 3.07 / 3.00 | 0.32 / **0.13 / 0.11** | **1.58 / 1.18 / 0.78** |

- **With the corner turrets only, no retreat order beats holding the steps.** The partial retreat is the least bad (0.9–1.0 otters down against hold's 0.57 from the east; 3.0–3.1 against 2.5–2.7 at random), and it never loses all four otters from the east (0%) and does so at random in 34–41% of raids, against hold's 10–21% and 88–94% for every full retreat. [measured]
- **With the mortar, the partial retreat is the best order measured:** at random 1.58 / 1.18 / 0.78 otters down against hold's 1.60 / 1.37 / 1.09, and no raid loses all four (hold 0–1%, full retreats 3–30% at random); from the east 0.32 / 0.13 / 0.11 against hold's 0.44 / 0.26 / 0.05. A full retreat with the mortar beats holding only against the biggest swarm (N = 48: `retreat-2s` 1.03, `retreat-hit` 0.78 against 1.09). [measured]
- **Retreating at once (`retreat-0s`) is the worst order in 7 of the 12 setups** (turrets × alarm × N), and second worst in 3 more: the otters leave the steps before any monster is inside, so the first otter is hit much later (a median 6–14 s after the hole, against 1.4–1.8 s for the other orders) but nobody shoots from the steps, more monsters reach the hall (corners, random: 8.0 / 15.1 / 28.6) and the first otter is down 10–23 s after the hole. [measured]
- **Retreating at the first hit (`retreat-hit`)** comes a median 1.4–1.9 s after the hole, almost the same moment as `retreat-2s`, and gives about the same losses; it breaks fewer doors in most setups (corners, random: 0.3–0.5 per raid against 0.9–1.1). [measured]
- **Monsters reaching the central hall** (`r4_q3_hall.png`): the partial retreat lets in the fewest of the retreat orders (corners, east: 1.7 / 2.5 / 4.7 against `retreat-2s`'s 3.4 / 5.8 / 10.6; mortar, random: 5.7 / 9.3 / 9.6 against 7.3 / 12.9 / 16.3); holding lets in fewer still (0 from the east; 3.2 / 5.0 / 8.2 with the corners and 1.7 / 1.8 / 1.3 with the mortar at random). [measured]
- **A second exit from the east corridor (`rooms+exit`, door at (21,4)) changes almost nothing:** every order's otters-down figure stays within 0.15 of the rooms map (`r4_q3_exit.png`), and holding is unchanged (the new door is not touched). The largest shifts are small and go both ways (mortar, random, N = 24: `retreat-2s` 1.72 → 1.83, `retreat-part` 1.18 → 1.30; N = 48: `retreat-2s` 1.03 → 1.18; corners, east, `retreat-0s` 1.28 → 1.23). The model does not record which door each otter walks through. [measured]
- **Cross-check:** the 24 `hold` / `retreat-2s` rows on the rooms map are the same setups as Q1(b)'s `core2-D10` rows, run in a separate process: all 24 are identical field for field. [measured]

### Determinism and compute
- `experiments4.ts check` re-ran 8 sample points (two of Q1(a), one each of Q1(b), Q2(a), Q2(b), Q2(c), two of Q3) in a fresh process: all identical to the saved JSON. `experiments3.ts check` (8 points) and `experiments2.ts check` (5 points) still give round 3's and round 2's saved rows. [measured]
- Each sweep was run once. Compute: about 15 minutes of wall time on 4 threads for every group, `repro` and the checks (Q3 7.8 min, Q1(b) 3.5 min, the rest under a minute each).

## Claude's reading (not approved; the director decides)
- **Q1 — the core curve gives the picture the director described, and `core2-D10` gives it most clearly.** Every monster within 2 tiles of the hole goes in, about 85% at 2–4 tiles, 59% at 4–6, 35% at 6–8 and 10% at 8–10, and the monsters that stay keep at their walls (97–100% of them 5 s later). Compared with `p0.9-D10`, 19–23 percentage points more of the outside monsters go in at the first hole, and 35–52% fewer walls fall afterwards. The `core1-*` curves leave a monster diagonally next to the hole (1.4 tiles) uncertain, which is the "scratching beside an open hole" picture the director disliked, in a mild form (92–98% go in). X = 8 against X = 10 decides how many middle-distance monsters (4–8 tiles) come in; on the 9×9 deck that is most of the difference between them, since almost no monster is farther than 10 tiles from a hole there. On the rooms map the entry shape matters little for otters with hold (within 0.1–0.4 otters) and costs about 0.3–0.6 otters more with a retreat from the east, where the extra monsters catch the otters in the corridor.
- **Q2 — the mortar's fair power draw depends on the swarm: about 1.5 basic turrets against a few tough monsters, about 2 against 12, 2.5–3.5 against 24–48.** A draw of 2 makes it about one more basic turret against 12 monsters, weaker than that against 6 and still clearly better against 24–48, which fits "strong against crowds, balanced by power"; 3 would make it about even at 24–48 and weaker against small groups. The cap is steep on the test deck: losing a fifth of the supply turns a fifth of raids with a breach into most raids, so the "power 83%" display the decision log asks for will matter, and the otters' guns, which draw no power, become a real part of the defense when power is short (29–47% of the kills at 40% supply). **Range 12 does not fit the mortar at (11,13) on the 24×20 map:** it reaches only 23% of the outside tiles along the hull and sits idle 70% of the time; 16 reaches 88% and 18 all of it, and otters down fall from 1.37 to 0.58 and 0.46 (N = 24). The range has to be read with the placement: from the machine's centre 12–14 might be enough. The minimum range made no difference on either map, so it can be set for looks.
- **Q3 — the order that helps is a partial retreat: pull back only the otters next to the breach.** With the mortar it is the best order measured (no wipe, 0.8–1.6 otters down at random); without support in the hall no retreat beats holding, and retreating before anyone is inside is usually the worst choice, because the steps are empty while the walls are still being broken. A second exit from the east corridor does not change the picture, so the corridor's single door was not what made round 3's retreat costly; the hall's few lines of sight and the otters not shooting while they walk are the more likely reasons (Claude's reading of the numbers, not measured directly).

## Files (round 4)
- `lab4.ts` — the round-4 raid model (`runRaid4(params, seed)`), reference assumptions `REF4`, the core entry curve, distance bands (`BAND_NAMES`), power cap, retreat orders.
- `experiments4.ts` — groups q1a, q1b, q1scenes, q2a, q2b, q2c, q3, and `repro` / `check`; writes `results/r4_*.json`.
- `plot4.py` — charts `charts/r4_*.png` (reuses plot3's scene drawing).
- `results/r4_q1a.json`, `r4_q1b.json`, `r4_q1scenes.json`, `r4_q2a.json`, `r4_q2b.json`, `r4_q2c.json`, `r4_q3.json` — every reported number (100 seeds).
- `charts/r4_q1_*.png`, `r4_q2_*.png`, `r4_q3_*.png` — the charts named in the results above.
