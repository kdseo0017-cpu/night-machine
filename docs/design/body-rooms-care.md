# Body, care and rooms

This document carries over the old game's rules for health, wounds, going down and getting up, carrying, feeding, treating, beds and function rooms, by the director's order of 2026-12-22: old rules are used almost as they are; trouble they would cause in this game is graded fatal, medium or weak; medium and weak trouble is cured here without asking; fatal trouble goes to the director.

**Fatal points: none.** Nothing below waits for an answer. Every number marked *[for testing]* may be moved by play.

## 0. How to read this

- **[as old]** at the end of a rule: carried over unchanged (only seconds instead of ticks).
- *Changed from the old game: …* after a rule: tuned, with the reason.
- **[decided]**: a decision of the director for this game that stands above the old rule; the section it comes from is given by its date.
- **Two units.** *Seconds* are seconds of the running game (30 ticks each); they stand still only while the game is paused, and pass faster at higher speeds. *Game hours* are hours of the same clock (30 s each at 1×) *(changed 2026-12-26, addendum 46: until then they stood still while the lever was down in a raid)*.
- **Raid active** = from the alarm until the last monster is dead.
- **Down** = lying helpless. **Standing** = every otter that is not down, asleep ones included.
- **Care mark** = the mark (★ ○ ▽ ✕) in the care column of the work table.
- **Post** = the firing step an otter holds or walks to while a raid is active, or a tile the player has ordered it to in that raid. An otter that has fallen back inside has no post once it has arrived.
- **Load** = goods an otter is carrying.

| Build | What this document adds |
|---|---|
| 2 | Going down and getting up; carrying; feeding; who helps; rest cure; ordinary beds; bedroom and kitchen |
| 3 | Research room; luxury meals only in a kitchen; experience for carrying and feeding |
| 4 | Health that heals slowly; bleeding and how it is stopped; major injuries; pain; medical beds; sick room |

---

# Part 1 — Build 2

## 1. Going down

1. An otter goes down at once when **any** of these is true. **[as old]**
   - health ≤ 0;
   - malnutrition ≥ 100%;
   - exhaustion ≥ 100%.
2. An otter never dies, whatever the cause. When every otter is down, the game is lost. **[as old]**
   - The words "keeps a crew member alive" (2026-12-18) are read as "keeps it from getting worse", not as a decision that otters can die.
3. In the moment it goes down: its job ends, everything it had reserved is free again, its load drops on its tile (goods that do not fit spread by the normal overflow rule), and it lies on the tile it stands on. **[as old]**
4. While it is down it takes no job, no order and no move. The player may still change its switches; they count once it is up. **[as old]**
5. While it is down, on the floor or in a bed: hunger falls at the sleeping rate (factor 0.45: 2.81 per game hour, 3.52 while malnutrition is fading), and rest rises by 8.75 per game hour, the floor rate, in a bed too. **[as old]**
   - Without this an otter that went down from exhaustion would never get up: exhaustion fades only while rest is above 0.
6. Monsters never strike an otter that is down. It can be walked through. **[as old]** (and as built in build 1)
7. A door does not stay open for an otter lying in it; whoever comes to help opens the door as usual.
   *Changed from the old game: this case was not written down there, because this game's decision of 2026-12-19 says that only living, moving units keep a door open.*
8. The notice "an otter is down" is sent once, at the moment it goes down, and says "starved" if malnutrition is one of the causes, otherwise "hurt" if health is, otherwise "collapsed". No notice is sent when it gets up.
   *Changed from the old game: there an exhausted otter was reported as hurt, because it had only two notices.*

## 2. Getting up

1. A down otter gets up at the first moment when **all** conditions of the present build hold. While even one fails it stays down, even if the cause that felled it is gone. **[as old]**

   | Condition | Build 2 and 3 | From build 4 |
   |---|---|---|
   | malnutrition below 70% | yes | yes |
   | exhaustion below 50% | yes | yes |
   | health 30 or more | see rule 3 | yes |
   | not bleeding | – | yes |

   *Changed from the old game: the four conditions come in two steps because wounds arrive only in build 4; the values are the old ones.*
2. How long that takes: exhaustion from 100% to 50% needs 6 game hours; malnutrition from 100% to 70% needs 36 game hours with food. **[as old]**
3. **Otters beaten down in a raid, builds 2 and 3 only** (interim rule, replaced completely in build 4). Otters still standing when the raid ends are back at full health, as in build 1. An otter beaten down is no longer put to bed by magic: it stays down until it is carried to a bed (section 5). It has 60% health again 8 s after it was laid in the bed, or 32 s after the end of the raid if it is still on the floor then *[for testing]*, whichever comes first, and gets up if the other conditions hold.
   *Changed from the old game: there is no slow healing before build 4, so a short time in bed stands in for it; the floor takes four times as long as a bed, the old ratio.*
4. It gets up on the tile where it lies and does what its day tells it: at night it goes on sleeping, by day it works. **[as old]**

## 3. Care: what comes first

1. Care is done by itself. In this order **[as old] [decided 2026-12-22]**:
   1. **Urgent bleeding:** an otter that is down and bleeding (build 4).
   2. **Carry:** an otter that is down, not bleeding, not lying in a bed, while a free bed can be reached.
   3. **Feed:** an otter that is down, not bleeding, with hunger below 50, and that lies in a bed or cannot be carried to one for lack of a free, reachable bed.
   4. **Treat:** an otter that is standing and bleeding (build 4).
2. Within one step the patients are served in crew order. **[as old]**
3. One helper per patient, one patient per helper. The patient is reserved from the moment a helper is chosen until the care ends or is broken off. **[as old]**
4. Where care stands among everything else stands in the one list of the work document (13.8): urgent bleeding above urgent fuel, carrying, feeding and treating below it, all of them above needs and work.
   - An otter on urgent fuel is not taken for care, and a helper is not taken for fuel.
   - One exception: in the dark era with an empty fuel store, while the 15-s grace runs, urgent fuel comes before urgent bleeding, and if nobody else can go it takes a helper too. *(Added from DECISIONS addendum 10 of 2026-12-22: one dark era has a standing credit of 30 s in all, and 15 s of standing at a stretch is the end.)*
   - An otter that is itself at hunger 0 or rest 0 is chosen for carrying, feeding and treating only if nobody else can go. For urgent bleeding it makes no difference.
   *Changed from the old game: it had no urgent fuel. Bleeding is over in at most 4.5 s plus the walk, so it may go first; carrying and feeding can wait a minute, a stopped machine cannot. In the grace a lost machine is worse than a longer time in bed.*
5. Care is not a line of the work table that can be put lower. The care column only decides **who** goes. **[as old]**
6. A helper does not leave its patient for its own hunger or tiredness. **[as old]**
   - The worst case was counted: feeding two starved patients by hand with raw food takes one otter about 50 s, 1.7 game hours, or 2.3% more malnutrition for itself.
7. If a carried or fed patient begins to bleed, the care is broken off and step 1 starts, by the choice of helper for urgent bleeding. **[as old]**

## 4. Who helps

1. Never chosen: the patient itself, an otter that is down, one that is already caring, one on a player's move order. **[as old]** Also not: one on urgent fuel, one changing gear (until it has changed), one that holds a post (section 13), one that is bleeding itself (it stops its own bleeding first, section 12).
2. **For carrying, feeding and treating**, the first group that has anybody in it gives the helper:
   1. awake otters with care mark ★ or ○, ★ before ○;
   2. awake otters with care mark ▽;
   3. for carrying and feeding only: otters on rest cure whose care mark is not ✕, even asleep;
   4. awake otters with care mark ✕.

   If nobody is left, nobody is woken: the patient waits until somebody is awake.
   *Changed from the old game, twice. (a) There, an awake ▽ stayed away as long as a ★ or ○ otter was asleep, because the helper's skill decided how well the patient healed. Here carrying and feeding do not depend on skill, and a night shift is normal: with the old rule an otter that collapsed at 22 would lie on the floor until 6 beside a crewmate who is awake. (b) There, an otter on rest cure was called to feed but not to carry. After a bad raid, with one of three otters down and the other two on rest cure, the patient would lie on the floor beside a free bed and not be fed there either.*
3. **For urgent bleeding** (build 4), the first group that has anybody in it:
   1. awake ★ or ○; 2. asleep ★ or ○ (woken); 3. awake ▽; 4. on rest cure, not ✕, even asleep; 5. awake ✕; 6. anybody else still on its feet (asleep ▽ or ✕).
   *Changed from the old game: steps 1 to 5 are the old ones; step 6 is new. The old rule never woke a ▽ or ✕ otter, so with no ★ or ○ left a patient could bleed all night beside sleeping crewmates.*
4. Within a group: ★ before ○, then the higher Medicine, then the shorter way, then crew order. **[as old]** Before skills exist (build 2), Medicine is the same for all, so the shorter way decides.
5. What a chosen otter does with what it has in hand:
   - A load of goods is delivered first; only for urgent bleeding is it dropped on the spot.
   - A meal: the piece being eaten is finished (at most 7.5 s); only for urgent bleeding is the meal broken off.
   - Any other job is left at once and keeps its progress. **[as old]**
   *Changed from the old game: there everything was dropped at once. Here a trip carries a volume of 75 and dropped food spoils on the floor, while carrying and feeding can wait a few seconds.*
6. When the care is done, the helper goes back to what its day and the table give it. A woken helper goes back to bed, an otter on rest cure back to its bed. **[as old]**
7. **Way of the helper.** Without a player's order:
   - never through a locked door **[decided 2026-12-19 and 12-20]**;
   - never over a tile that touches a living monster with one of its four sides, nor over a monster's own tile. The patient's tile and the tile the helper works from count too.

   This is checked when the helper is chosen and at every new tile. If it fails on the way, a carried patient is laid down where the helper stands, the helper is free, and the case is looked at again at the next regular look for work.
   *Changed from the old game: it used a closed-off "safe zone" that does not exist here; the monster's four facing tiles do the same job.*
8. The player may order any standing otter to help a given otter: it stops the bleeding if there is any, otherwise carries the patient to bed. Such an order goes through locked doors and past monsters. *(Way: decided 2026-12-20, "Moves the player orders directly may pass a locked door".)*
   *Changed from the old game: there the player could only wait for the care rules; here "shoot from a step, or carry a wounded crewmate" is meant to be a choice (2026-12-20).*

## 5. Carrying

1. The bed is chosen by the patient order of section 8 and reserved when the helper sets out. **[as old]**
2. The helper goes to the patient's own tile, picks it up without delay, walks to the bed at its normal walking speed, and lays it down there. The patient's position follows the helper. **[as old]**
3. The carry ends without effect if the patient gets up on the way. **[as old]**
4. If the bed is gone, taken or cut off on the way, another free bed is looked for from where the helper stands. If there is none, the patient is laid down on that tile and section 6, rule 2, applies.
   *Changed from the old game: there the whole job was dropped and started again from nothing.*
5. A patient that lies in any bed is not moved to a better one. **[as old]**
6. An otter that goes down while it lies on a bed counts as lying in that bed. **[as old]**
7. If the bed under a patient is removed, it lies on the floor and is carried again.

## 6. Feeding

1. The helper takes one piece of food (one cooked meal or one raw crop) to the patient and feeds it for 7.5 s, standing on the patient's tile or on one of the four beside it. The patient then has eaten that piece. As long as hunger is below 50 this repeats. **[as old]**
2. **No free bed can be reached:** the patient is fed where it lies. When a bed becomes free, the piece in hand is finished first, then the patient is carried. **[decided 2026-12-22]**
3. The food is chosen by the patient's own food switch and its order of dishes, not the helper's. The rule of "one meal in 23 hours" does not count for a patient. **[as old]**
4. While somebody is cooking, a patient waits for the meal like everybody else: the rule and its two limits (a stove without power does not count; for an otter on sparing food raw food is no fallback) are in the otters' day document, 8.7 and 8.8.
   *Changed from the old game: there patients were the exception. The decision of 2026-12-22 says that nobody falls back on raw food while somebody cooks, and a wait of one cooking job harms no patient.*
5. The meal's effect on mood goes to the patient. **[as old]**
6. If feeding is broken off, the food lies on the helper's tile. **[as old]**
7. With no food aboard nobody is fed, and the screen says so. **[as old]**
8. Feeding is not on the list of things done in combat gear (2026-12-20). An otter in combat gear is never chosen for it. If everybody who could feed wears combat gear, the screen says that nobody can feed the patient.

## 7. Rest cure (one of the three settings of the activity switch)

1. The otter leaves its work, lies down in a bed by the patient order of section 8 (without a free bed: on the floor) and stays there at any hour, also when its rest is at 100. **[as old]**
2. It gets up for ordinary meals (by its food switch, normally at hunger 25 or below), even out of its sleep, and lies down again. **[as old]**
3. It is not given work, repairs in a raid included. It is called only for care (section 4) and, when nobody else can go, for urgent fuel (work document 3.6).
   *Changed from the old game: urgent fuel did not exist there.*
4. **It ends by itself** and the switch returns to "normal" as soon as all of this holds:
   - exhaustion 0 **[as old]**;
   - rest 100;
   - from build 4: health 100 and no major injury **[as old]**.

   Malnutrition does not count: it needs 120 game hours to fade, in bed or not.
   *Changed from the old game: rest 100 is new. Before wounds exist, an otter that is only tired would be thrown out of bed in the same moment, and the button would look broken. Health counts only from build 4, because in builds 2 and 3 an otter beaten down keeps 60% health until the next raid and would never leave its bed.*
5. The end is not checked while the otter is down, eating, on a player's move order or caring. **[as old]**
6. When it ends at night, the otter stays in bed until its normal hour. **[decided 2026-12-22, "Sleep"]**
7. When there is nothing to cure (rule 4 already holds), the button cannot be pressed and says why.
   *Changed from the old game: there it jumped back silently.*
8. The lever calls an otter on rest cure like everybody else. **[as old] [decided 2026-12-20]** The switch stays on; when the lever goes up, the otter gives its gear back on the spot (section 10) and lies down again. If the player does not want it to fight, it can be ordered inside.
9. Rest cure gives no bedroom or good-sleep mood by itself; those belong to a sleep that ends (section 9). **[as old]**

## 8. Beds and who lies where

1. A bed belongs to nobody. It takes 1 × 2 tiles, can be turned, and is walked over. **[as old]**
2. **A healthy otter going to sleep:** a bedroom's bed → another ordinary bed → the floor. Never a medical bed. **[as old]**
3. **A patient** (down, or on rest cure): a medical bed in a sick room → another medical bed → an ordinary bed outside a bedroom → a bedroom's bed. In build 2 only the last two exist; the medical bed came with build 3, stage 4 *(director, 2026-12-25)*.
   *Changed from the old game: there the bedroom came before other ordinary beds, because bedrooms were always climate-protected. There is no climate here, so the patient gains nothing in a bedroom and would block the crew's +10 mood for a day or more.*
4. Within one class the nearest bed, then the oldest. **[as old]**
5. Left out: beds that are reserved, beds in which somebody lies, and beds without a free way. **[as old]**
6. A bed is reserved from the moment somebody sets out for it. **[as old]**
7. ~~Builds 2 and 3 have only the beds the game starts with; new beds are built from build 4 on, when fiberwood is there~~ *(2026-12-22, addendum 8)*. *(Changed 2026-12-23, addendum 18: the start has no beds and they are built from the first day on; 20 stone since addendum 37.)* Beds can be moved for free between raids. Values in section 16.

## 9. Function rooms: general rules, bedroom, kitchen

### What a room is
1. A room is a set of deck tiles closed in on all sides by intact walls and doors. A door counts whether it is open, closed or locked. Walls that meet only at their corners leave no gap. **[as old] [decided 2026-12-20]**
2. A wrecked wall or door opens the room. An area that reaches the outside is no room. **[as old] [decided 2026-12-19]**
3. **The heart generator counts as a wall:** it closes rooms and belongs to none.
   *Changed from the old game: it had nothing like the heart. The first module is a ring two tiles wide around the 3 × 3 heart. If the heart were furniture, every room beside it would be joined through it: with four dividing walls a count gives one room of 32 tiles, not four rooms of 8, and no bedroom could ever be recognised there. The room check of build 1 treats the heart as furniture, so this has to be added.*
4. Closed in = indoors. There are no conditions about roof, floor tiles or climate.
   *Changed from the old game: it asked for 75% roof, a laid floor on every tile and climate protection. Here there are no roofs (2026-12-20), the deck is the floor, and there is no climate.*

### What a room is used for
5. Only what stands in the room counts. **Not counted, so they never spoil a use:** material and freezer racks **[decided 2026-12-22]**, the combat rack (a reading of the same decision, which spoke of storage racks: the start has one module, and its rack should not decide where a bedroom can be), firing steps **[decided 2026-12-20]**, doors, walls, turrets on walls, lights, power lines, goods on the floor, plans that are not built yet.
   *Changed from the old game: there racks spoiled a room.*
6. Everything else counts: beds, medical beds, stoves, research benches, workbench, smelter, refinery, planted tiles, the free mushroom tiles included (the old growing rack counted; the old open field did not, but it lay outside).
7. The uses:

   | Use | What counts in the room | Build |
   |---|---|---|
   | Bedroom | exactly **one** ordinary bed and nothing else | 2 |
   | Kitchen | at least one stove, and nothing but stoves | 2 |
   | Research room (the "laboratory" of the power document) | at least one research bench, and nothing but research benches | 3 |
   | Sick room | at least one medical bed, and nothing but medical beds | 4 |

   **[as old]**
8. If anything else that counts stands there, the room has no use: the bonus is gone, but there is no penalty. **[as old]**
9. No minimum size, no owner, and any number of rooms with the same use. **[as old]**
   - "Exactly one bed" is what keeps one big dormitory from being everybody's bedroom.
10. Power does not matter for the use of a room: a kitchen whose stove has no power is still a kitchen. **[as old]**
11. A piece of furniture belongs to the room of its first tile. **[as old]**
12. Uses are worked out again at once whenever a wall, door or piece of furniture changes. **[as old]** Clicking a room shows its use, or the one thing that spoils it.
13. When a room loses its use: what has been earned stays (the bedroom's mood runs its full 18 game hours), a luxury meal that was begun in a kitchen is finished, and speed bonuses stop at once.
    *Changed from the old game: there the case hardly came up. Here a raid can wreck an outer wall any night, and nobody can repair it before the raid is over.*

### Bonuses in build 2
14. **Bedroom:** a good sleep in it gives mood +10 for 18 game hours instead of +5; the two never add up. When a sleep counts as good, and at which moment the room is judged, stands in the otters' day document (13.9). **[as old]**
15. Two otters may use one bedroom in turn, one by night and one by day. **[as old]** (it follows from "no owner")
16. **Kitchen:** cooking is 1.30 times as fast. **[as old]**

## 10. Combat gear and care

1. When the lever goes down or a stance is switched on, an otter that is stopping bleeding or carrying a patient finishes that first and then goes to the rack. Feeding is broken off.
   *Changed from the old game: there the call to fight cut off everything. A patient dropped halfway would lie in the passage for the whole raid.*
2. When the lever goes up or the stance is switched off, an otter finishes the care it is giving before it gives its gear back. **[as old] [decided 2026-12-22]** (The whole rule: work document 13.7.)
3. **The hurt give their gear back on the spot,** without walking to the rack and without being interrupted. Hurt = down, on rest cure, bleeding, or with a major injury (the last two from build 4). An otter at rest 0 does the same before it sleeps (work document 13.7). The gear is in the rack at once; if the rack is wrecked or out of reach, it lies beside the rack as decided on 2026-12-19. **[as old] [decided 2026-12-22]**
4. An otter that is down while the lever is down keeps its gear on; nobody takes it off and nobody else gets it. **[as old]**
5. In combat gear while no raid is active, whether the lever is still down or a stance is on: stopping bleeding and carrying go on by themselves, feeding does not (section 6, rule 8). When a raid is over and the lever is still down, the screen offers to raise it *(decided 2026-12-22)*.

---

# Part 2 — Build 3

1. **Research room:** research is 1.25 times as fast at a bench in a research room. **[as old]**
2. **Luxury meals** can only be begun at a stove in a kitchen. **[as old]**
3. Care gives experience in Medicine from this build on, at the moment it is completed and nothing if it was broken off. The amounts are in the power document (10.10). **[as old]**
4. The research project "medical bed" is shown only from build 4 on, because there is nothing to build with it before. *(Changed 2026-12-25, director: it is offered from build 3, stage 4, on; power document, section 8.)*
   *Changed from the old game: there medical beds needed no research; here they do (2026-12-22, addendum 3).*

---

# Part 3 — Build 4

The interim rule of section 2, rule 3, and the full health after every raid are removed.

## 11. Health, damage, bleeding

1. Every otter has one health bar from −100 to 100 and starts at 100. **[as old]** The screen never shows a negative number (section 18).
2. Damage taken = the hit × 1.2 if the otter already had broken ribs before this hit. Health falls by it, down to −100 at the lowest. **[as old]**
3. **Bleeding.** Every hit adds 0.016 health per second for each point of damage taken, up to 1.6 per second in all *[for testing]*.

   | Hits of 10 taken from full health | Health | Bleeding per s | Seconds until it goes down | Seconds from 0 to −100 |
   |---|---|---|---|---|
   | 1 | 90 | 0.16 | 563 | 625 |
   | 3 | 70 | 0.48 | 146 | 208 |
   | 5 | 50 | 0.80 | 63 | 125 |
   | 7 | 30 | 1.12 | 27 | 89 |
   | 10 | 0 | 1.60 | – | 63 |

   *Changed from the old game: there bleeding was counted per game hour (0.6 per point of damage, at most 60). This game's colony clock stood still during a raid until 2026-12-26, so nobody would bleed in a fight and everybody would start bleeding when it is over. It runs on seconds instead, as fast as a player of the old game saw it: 60 in 37.5 s = 1.6 per second.*
4. Bleeding never stops by itself. It goes on when the otter is down, to −100, and it runs on seconds in every state of the game: during a raid, with the lever up or down, anchored or moving. **[as old]**
5. While an otter bleeds, nothing heals. **[as old]**
6. Order within one tick: hits, then care that is completed, then bleeding or healing. If a hit and the end of the treatment fall in the same tick, the bleeding is 0 afterwards. **[as old]**
7. Health that comes within one billionth of −100, 0 or 100 is set to that value, so that going down and getting up never wait for a rounding error. **[as old]**
8. Monsters do not bleed; they vanish at 0 health.
   *Changed from the old game: its human enemies bled; these monsters have no body fluids (look rules).*
9. An otter that is hit wakes up.
   *Changed from the old game: nothing was written there. The alarm wakes everybody anyway; this covers an otter that went back to bed with the lever up.*

## 12. Stopping bleeding

1. It sets the bleeding to 0. It gives no health back and uses no material. **[as old]**
2. **Time, for helping another and for treating oneself,** by the Medicine of the otter who does it:

   | Medicine | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
   |---|---|---|---|---|---|---|---|---|---|---|---|---|---|
   | Seconds | 4.5 | 4.3 | 4.1 | 3.9 | 3.7 | 3.5 | 3.3 | 3.0 | 2.8 | 2.6 | 2.4 | 2.2 | 2.0 |

   *[for testing]* Mood, injuries and malnutrition do not change it. **[as old]**
   *Changed from the old game: helping another always took 3 s there and only treating oneself depended on skill. The decision of 2026-12-22 (addendum 4) says that Medicine sets how fast bleeding is stopped.*
3. **Helping another:** from the patient's tile or one of the four beside it. If a standing patient walks on, the helper follows and goes on where it stopped. Broken off = progress lost. **[as old]**
4. **Treating oneself:** a button on every otter that stands and bleeds. **[as old]**
   - It does not shoot meanwhile. It may walk; neither walking nor a hit breaks it off. It also clears bleeding that hits add meanwhile.
   - It is cancelled if the otter goes down or somebody else stops the bleeding first.
   - Afterwards an otter that was shooting goes on shooting.
5. **By itself:** a bleeding otter without a post treats itself at once if no helper could be reserved for it at that moment (nobody free, nobody awake, all busy with others). It does so before sleeping, eating the next piece, working or helping others.
   *Changed from the old game: there an otter alone waited for a helper who might never come, unless the player pressed the button. With a crew of three that is common: one is down, one feeds it, and the third would lose up to 1 health per second meanwhile.*
6. Experience: power document 10.10. **[as old]**

## 13. Care during a raid

1. **Lever down, raid active:** by itself only bleeding is stopped, for otters that are down and for standing ones without a post. Carrying and feeding wait until the raid is over.
   *Changed from the old game: there the colony clock ran on in a fight and those who had not been called did all care. Here everybody is called, monsters leave the fallen alone, and beds did not heal while the clock stood still, so carrying gained nothing. Since 2026-12-26 beds heal in a raid too, but with the lever down there is still nobody free to carry.*
2. An otter that holds a post does not leave it by itself, and nobody else treats it there by itself: it has its own button (section 12, rule 4), and the player can send anybody (section 4, rule 8). An order to carry a patient during the raid is possible too.
   *Changed from the old game: called otters never helped there at all, which works only if somebody stays uncalled.*
   - What waiting costs: every second at full bleeding is 1.6 health, that is 0.2 game hours in an ordinary bed. An otter left alone from 0 to −100 lies 12.5 game hours longer in an ordinary bed. Nobody is lost for good.
3. **Raid active, lever up** (work clothes, clock running): all four steps of care run as in peace, with the rule about the helper's way (section 4, rule 7).
4. In the moment the last monster dies, posts end and all care that is allowed in combat gear starts by itself (section 10, rule 5).
5. If the last otter on its feet bleeds, it treats itself before it helps others, except where it holds a post. The screen marks it in red.

## 14. Healing

1. Health comes back only while the otter is not bleeding, only in game hours, and only lying down **[decided 2026-12-18: "health comes back only in bed"]**:

   | Where it lies | Health per game hour *[for testing]* |
   |---|---|
   | on its feet | 0 |
   | on the floor, down or asleep | 2 |
   | ordinary bed | 8 |
   | medical bed | 10 |
   | medical bed in a sick room | 16 |

   *Changed from the old game, twice.*
   *(a) Awake otters healed 2 there. The decision allows healing only in bed. The floor keeps a small value for one reason only: without it, an otter with no bed left would never get up again.*
   *(b) The other values are twice the old ones (1, 4, 5, 8). Raids came every 1 to 3 days here when this was counted (3 to 5 since 2026-12-24) and came every 3 to 6 days there. With the old values an otter that left a raid at −50 and is not put on rest cure would still have its major injury in 68% of the following raids and enter them with 67 health on average (old game: 0% and 100); one that sank to −100 would still be down in 18% of them. Three otters would never recover between raids. Doubled, the shares are 8% with 95 health, and 0% still down. For an otter that is not badly hurt, a normal day gives back 64 health, exactly as before (8 hours in bed × 8; before: 8 × 4 + 16 × 2).*
2. "In bed" means lying in it, asleep or not. **[as old]**
3. In a medical bed, with or without a sick room, the value is multiplied by 1 + 0.03 × the Medicine of the otter who last stopped this patient's bleeding. It stays until the next hit that wounds, even if that helper sleeps or is down. Without such a treatment it is 1.
   *Changed from the old game: there it counted everywhere, also in ordinary beds; the decision of 2026-12-22 (addendum 4) ties it to medical beds.*
4. How long it takes, in game hours (minutes at 1× in brackets), at Medicine 0:

   | | −100 to 30 (gets up) | 0 to 30 | 30 to 80 (injury gone) | 30 to 100 |
   |---|---|---|---|---|
   | ordinary bed | 16.3 (8.1) | 3.8 (1.9) | 6.3 (3.1) | 8.8 (4.4) |
   | medical bed | 13.0 (6.5) | 3.0 (1.5) | 5.0 (2.5) | 7.0 (3.5) |
   | sick room | 8.1 (4.1) | 1.9 (0.9) | 3.1 (1.6) | 4.4 (2.2) |

   At Medicine 12 the last two rows are 1.36 times as fast.
5. Medical beds need no power. **[as old]**
6. Healing goes on while the machine moves and in the dark era. Two dark days are enough to heal any otter fully in any bed.

## 15. Major injuries and pain

1. A standing otter gets a major injury from a hit that takes its health from above 30 to 30 or less, or from above 0 to 0 or less. Bleeding, hunger or exhaustion never cause one. **[as old]**
2. One at a time. While it has one, a further hit causes none. An otter whose health is 0 or less gets none. **[as old]**
3. Which one, by weight, drawn from the random stream of the fight:

   | Injury | Weight | Effect |
   |---|---|---|
   | leg | 1 | walks 25% slower |
   | arm | 1 | work other than fighting and care 15% slower; time between its shots ÷ 0.88 |
   | ribs | 1 | takes 20% more damage from the next hit on; walks 10% slower |
   | sight | 0.5 | hit chance 15 points lower |
   | concussion | 0.5 | mood −10 |

   **[as old]**
4. Armour: once gear has armour values, the weight of ribs is multiplied by 25 ÷ (25 + body armour), that of sight and concussion by 25 ÷ (25 + helmet). Until then the weights stand as they are. **[as old]**
5. The points for sight are taken off the hit chance first; the factor for shooting from the moving machine comes after that: 0.5 at monsters on the ground (0.8 → 0.65 → 0.325), 0.9 at those that come along with it (`raids-screen.md`, 1.5.8). The injury never changes how far or what an otter sees.
   *Changed from the old game: the moving machine did not exist there; and sight must not depend on injuries, or the shared sight of the turrets would change with them.*
6. The sixth injury, a deep burn, is left out: no attack burns otters.
   *Changed from the old game: it came only from fire.*
7. A major injury is gone as soon as health is 80 or more. **[as old]**
8. Slowdowns from injury, malnutrition and mood are multiplied with each other. **[as old]**
9. **Pain** changes mood only: health below 75: −3; 50 or less: −6; 25 or less: −10 (one of them, never added up). **[as old]**

## 16. Medical bed, sick room, prices

1. The medical bed needs its research (12 hours, decided 2026-12-22, addendum 3) and takes 1 × 2 tiles; it can be turned and is walked over. **[as old]**
2. Values *[for testing]*:

   | | Material | Work |
   |---|---|---|
   | Ordinary bed | 20 stone *(addendum 37; 30 fiberwood before)* | 20 s |
   | Medical bed | 30 fiberwood, 20 steel; until there is fiberwood see rule 3 | 20 s |

   *Changed from the old game: 30 wood for a bed; 20 wood, 10 cloth and 20 steel for a medical bed. Fiberwood is wood and cloth in one.*
3. **Sick room:** the values of section 14; and an otter lying there down or on rest cure has mood +6, and its mood rises by up to 20 per game hour instead of 12. **[as old]**
   *Until wounds come in build 4 (director, 2026-12-25, a trial): the medical bed speeds up rest cure, the recovery from a collapse and getting up after a raid, by a quarter, in a sick room to twice the pace. Its price until there is fiberwood: 20 steel and 2 components [Claude, for testing]. That trial ended on the same day, when the wounds were built; the price stays.*
4. Healthy otters never use a medical bed, not even when every other bed is taken; they sleep on the floor. **[as old]**

---

# Part 4 — For every build

## 17. Mood that belongs here

1. What a crewmate that is down does to the mood of the others: otters' day document, 13.8. From build 2. **[as old]**
2. Pain and concussion: from build 4 (section 15). Sick room: since build 3, stage 4 (section 16).

## 18. What the screen says

Texts are keys; the wording is free.

1. One line per otter. Standing: health rounded up, "bleeding", the name of the injury. Down: "down, getting worse" while it bleeds, otherwise "down, recovering n%" with n = (health + 100) ÷ 130, rounded down. For an otter that is down only from hunger or exhaustion, n is the one that is further from its limit: malnutrition from 100% down to 70%, or exhaustion from 100% down to 50%. The first part is **[as old]**.
2. Colour of the bar: down before bleeding before normal. **[as old]**
3. When a patient is not being helped, its card says why: "no free bed" (it is fed there), "no food", "everybody is asleep", "behind a locked door", "monsters in the way", "everybody wears combat gear".
4. Clicking a room: its use, or what spoils it ("the workbench breaks the kitchen", "the west wall is wrecked", "two beds").

## 19. Always true (checks for headless runs)

1. −100 ≤ health ≤ 100.
2. From build 4: health never rises in a tick in which the otter bleeds, or while it is on its feet.
3. An otter that is down has no job, no load, no reservation and does not move unless it is carried.
4. A patient has at most one helper, a helper at most one patient. Every reservation of a patient belongs to a helper who is caring for it; every reservation of a bed to a helper or a sleeper who is on the way to it or lies in it.
5. No monster ever strikes an otter that is down.
6. If one otter stands, wears work clothes and has food and an open way: every otter that is down gets up within 80 game hours (longest case: from −100 on the floor, 65).
7. No otter goes to and fro between two jobs (the test: work document 17.1). In the old game two rules once took the same otter from each other every tick, so that neither job was ever finished.
8. As long as the game goes on, at least one otter is standing.
9. A room has at most one use, and a bedroom exactly one bed.

## 20. Awkward cases, followed to the end

| Case | What the rules give |
|---|---|
| An otter collapses at 22; the others sleep, nobody has the night shift. | It lies until somebody is awake (at the latest 6), then it is carried and fed. Its hunger falls by about 23 in that time. |
| The same with one otter on the night shift, care mark ▽. | That otter carries and feeds it at once. |
| One down, one on rest cure, one asleep. | The one on rest cure gets up, carries, feeds, lies down again. |
| Fuel below 5 hours while running, one patient hungry, one otter awake. | Fuel first, then the patient. |
| Overwork until exhaustion 100%. | It goes down where it works, the load drops, it is carried, gets up after 6 game hours. |
| Down from hunger and exhausted as well. | It gets up only when both are below their limits, so it does not fall again at once. |
| Beaten down and starving. | Bleeding, bed, food, in this order; all four conditions decide. |
| The raid is won, the lever stays down, a patient is hungry. | It is carried but not fed; the screen offers to raise the lever. |
| The lever goes down while an otter carries a patient. | It lays the patient in the bed, then changes clothes. |
| Three otters, one bed wrecked or removed, two patients. | One in bed, the other is fed on the floor and heals at 2 an hour. |
| The outer wall of a bedroom falls at 4 in the night. | Nobody gets +10 that morning until the wall stands again; whoever got it yesterday keeps it for its 18 hours. |
| The last standing otter bleeds, no post. | It treats itself (at most 4.5 s), then the others. |

## 21. Left out on purpose

- Climate, weather and exposure; roofs; floors as a condition; the notice "new room". They have no counterpart or were dropped.
- Deep burns; bleeding, retreat and health multipliers of enemies; the "tough" and "berserk" traits (nobody had them).
- The safe zone; the otter on lever duty; hiding on ramparts while treating oneself.
- Everything already dropped in the old game: body parts, prosthetics, medicine as goods, sterile floors, room size, cleanliness, pain that knocks out, death.
- A concussion that makes tired faster: written in an old document, never in the game.
- **Hurt survivors** wait until the rules for rescues are decided. The old values for reference: 35% of newcomers arrive down, with health −10 and not bleeding. With the rules above such an otter gets up after 5 game hours in an ordinary bed.

## 22. Not checked

- Only rules and numbers were compared and a few sums were run; nothing here was played or tested in the new game.
- No raid was simulated. How often otters go down, and how many seconds pass until somebody helps, is unknown; the shares in section 14 follow from the gaps between raids alone and assume that the bleeding is stopped and the otter lies in bed at once.
- Whether the crew has enough hands for care beside drill, fuel and food (three otters, two modules) was not played through.
- The prices of beds were not checked against the harvest of fiberwood.
- The numbers for hunger, tiredness and mood are taken as the needs part gives them; only their contact with care was looked at.
- After the five documents were joined, carrying, feeding, rest cure, fuel and needs were followed together in a small model without a map (work document, section 22); wounds and bleeding were not in it.
