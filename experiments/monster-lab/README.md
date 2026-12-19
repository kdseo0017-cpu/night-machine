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
