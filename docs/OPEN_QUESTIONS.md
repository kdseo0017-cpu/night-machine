# Open questions

Things the code had to assume, or could not build, because no director decision covers them yet. Each
item says what the code does today. Once the director answers, the answer goes into `docs/DECISIONS.md`
and the item is removed here.

## Base grid, paths and rooms (heritage port steps 2-3, 2026-12-19)

### Claude's readings (built this way, not approved yet)
- **MAP-R1 Tiles off the machine.** A tile that is not buildable is outside the machine: nothing can walk
  on it, and for room checks it counts as outside. Basis: the MVP has no outdoor activity.
- **MAP-R2 Frame border.** Tiles on the edge of the map count as outside, as in the old game, so a room
  must be closed by walls or doors on its own.
- **MAP-R3 Doors close rooms, open or not.** A door is part of a room's wall whether it is open or
  closed, as in the old game. An open door therefore does not merge two rooms.
- **MAP-R4 Locked doors and orders.** Only automatic movement (jobs, first aid, rescue, turret recovery)
  avoids locked doors. A move the player orders directly may pass a locked door.
- **MAP-R5 Wrecked doors.** A wrecked door has no function, so its lock does nothing until it is
  repaired; it cannot be locked, unlocked, opened or closed while wrecked. Its open/lock state is kept and
  comes back with the repair.
- **MAP-R6 Rubble over rubble.** Nothing can be built on a tile that holds a wreck; the rubble must be
  cleared (demolished) first. A wrecked turret on a wrecked wall is cleared first, then the wall rubble
  (the "detach the turret before demolishing the wall" rule applied to rubble too).
- **MAP-R7 One move cost.** Every passable tile costs the same to enter. No speed rules exist yet (rubble,
  doors and floors all cost the same). The unit cost (`MOVE_COST = 1`) sits next to the map types; once a
  speed rule exists, per-tile costs move into the config.
- **MAP-R8 Indoors = enclosed.** "Indoors" means "closed in by intact walls and doors". The old game also
  needed 75% roof cover over a room; roofs are not built (see MAP-Q1).
- **MAP-R9 Shrinking the machine.** A tile cannot be taken off the machine while a building or its
  rubble stands on it (the debug command rejects it as occupied). How the machine shrinks, if ever, is not
  decided.
- **MAP-R10 New doors.** A newly built door starts closed and unlocked.

### Questions for the director
- **MAP-Q1 Roofs.** Does the machine have roofs (and roof supports) at all, and does "indoors" need one?
  The old game required a roof over at least 75% of a room. Related to heritage question 8 (are roof
  supports a colony part or a combat part?).
- **MAP-Q2 Door closing delay.** The decision says a door closes about 0.5-0.8 s after an otter passes.
  The timer and the "living, moving units keep it open" check are not built yet because no unit moves
  yet; they come with otter movement. Which exact value (one number) should the config hold then?
- **MAP-Q3 Movement speeds.** Should rubble, doors or other tiles slow movers down? (Today: no.)
- **MAP-Q4 Starting layout and map size.** A new run starts with an empty 0 x 0 map: the starting machine
  layout and the frame size are not decided. The grid takes the list of buildable tiles as a general
  input, so any expansion method can feed it later.
- **MAP-Q5 Monster movement.** The old game's flow field and region graph were not ported; they belong
  with monster pathing, which is out of scope until monster behavior is decided.
