# What the next file for the director holds

Kept with every merge into `claude/build-3-play-notes`, the trunk of build 3. Every file for the director is built from it: `npm run build` → `dist/night-machine.html`. When a file has gone out, its part moves down under "Handed out".

## Not in it yet, though the director asked for it

| What | Where it stands |
|---|---|
| The three ways of ordering | being written, `claude/build-3-light` |
| One rack alone gets its own switches for goods | `claude/build-3-screen` |
| The new screen with the generator's card | `claude/build-3-screen` |
| Monsters go for weak spots | written, not in this file: the director chooses the form after a new table of measurements |
| The front tile of machines, where an otter stands to work | `claude/build-3-front-look`, comes through defence |
| The start screen | build 4 |

## Next file

Compared with the last one, `25f0e32`. Its saves open and go on (save version 24, no number changed).

- The bed is "stone 4": its head stands upright, and the frame closes round the mattress.
- The high picture takes less time to draw: by day about half, in a raid of 200 a quarter less, measured without a graphics card. Nothing is drawn anew in a pause while nothing changes.

## Handed out

### `25f0e32`, 2026-12-25

Compared with the one before, `e66e47e`. Its saves do not open (save version 24 instead of 23: a save holds how long each flame turret has burned).

- The flame turret burns for 3 seconds and rests for 3. While it rests it keeps its aim and its power. How fast a monster gets hot follows from its size, not from its shell.

| Flame turret | before | now |
|---|---|---|
| Health that burning takes in a second | 3 | 1 |
| Heat it gives a second | 900 | 1,800 |
| Its cone, to each side | 30 degrees | 35 degrees |
| Share of its heat that a monster of size 1 loses in a second | 0.9 | 0.45 |
| What a shelled monster counts for in heat | 4 | 2 |

- A mortar shell breaks a hard shell only where it lands: whoever stands on that tile is hit with a penetration of 40 as before, the eight tiles around get splinters with 20. Among tiles where it hits equally many it aims at a shelled monster.
- A monster that has just stepped up to a wall in a corner counts as standing there at once, so others no longer walk into it, and a saved raid goes on exactly as it would have.
- The game takes less time per tick: driving in the dark, and a base with much work and many plans.
- A mortar ordered for stock gets made when the same workbench makes its components. Before, otters carried them in and out for ever.
- A module or a rig that nobody can work on while the machine drives lends its goods to the plans behind it, and has its old place in the line again at anchor. The same for a module that waits for a rock to be cleared.
- The bed is "stone 4": its head stands upright, and the frame closes round the mattress.
- In a window 1280 wide, in English, the line of the dark era no longer lies under an otter's window.
- A record file also says how smoothly the game ran on the player's computer: `npm run howitran -- <record.json>`. It is kept in memory from the moment the page was opened or a save was loaded, so the record has to be saved before the page is closed.

### `e66e47e`, 2026-12-25

Compared with the one before, light 8 (`882eac5`). Old saves do not open.

#### New

- **Building**
  - What is built where something stands takes its place; a plan can be made on a plan: a turret on a wall that is only planned waits for it, and both get built without another click.
  - Walls are raised in place: from stone (500) to bound stone (800) and reinforced concrete (2,000, after its research). A wall's window has a button for it.
  - Whoever is planned first is built first: a plan keeps the goods it still lacks, and those after it get only what it does not need. What it waits for comes before it: a wall under a turret, a planned machine that has to make its parts. The window of a plan says which other plan gets the goods first.
- **The base grows**
  - Second tier of the generator, after its research: 900 power instead of 500, four modules instead of two.
  - Rigs can be built, one for each module; a field of shale runs dry, and a sign at the edge of the screen shows the way to the next one.
  - Shale fields have irregular outlines.
  - A great iron lode in every 110 tiles of ground, never within 35 tiles of the start.
- **Otters**
  - Skills: seen in the table of work and in an otter's window; they rise with the work.
  - Grow lights, potatoes and luxury meals; research room, hospital bed and sick room.
- **Raids**
  - Each of the four sides once within four raids, in an order drawn anew for every four.
  - The combat rack holds charges, and shockwave launchers throw monsters back (after the research).
  - A turret in hand shows who would fire there and who would lack the power.
- **Looks**: material rack and bed of the walls' granite; the second generator; a lamp that hangs higher over diggers at night.

#### Numbers that changed

| | before | now |
|---|---|---|
| Signal of the base at the start | 30 | 48 |
| Signal that fades | 0.1 | 0.04 |
| Flame turret | from the first day | after the refinery's research; 30 steel, 1 component, 20 refined fuel, 90 s |
| Rig | came with the start only | 80 stone, 60 steel, 6 components |
| Rig, shale an hour: bare ground / over a field | 2 / 6 | 1 / 6 |
| A wall or door taken down gives back | half | steel only, all of it |
| Speed of an otter's work | the same for all | by skill, from 0.5 to 2.12 |

#### Rough edges known

- A module is 13 game hours of work for one otter, and idle ones do not join in: one otter at a time works on a plan (`work-goods-building.md`), several may bring goods.
- A door over a standing wall whose turret was ordered away is refused until the turret is gone.
