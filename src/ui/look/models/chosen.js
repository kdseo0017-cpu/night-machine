// WHICH DRAWING IS USED of the things whose looks are still being chosen: one line per thing. The page holds only what a
// line names here; another drawing is a file beside these (kit/<thing>-2.js with the same exports), and it is switched in
// by its name in the line. What else a new one may need is in README.md, "Installing a chosen shape".
export * as wall from './kit/wall.js'; // chosen [director 2026-12-24]: granite whose front one sees
export * as ladder from './kit/ladder.js'; // chosen [director 2026-12-24]: the steps of the wall
export * as concrete from './kit/concrete.js'; // chosen [director 2026-12-24]: poured concrete with black iron laid over its edges
export { steps as stepDoors } from './kit/door.js';
export * as door from './kit/door.js'; // chosen [director 2026-12-24]: a stone leaf on an iron pin, with an iron plate across its middle
export * as mushroom from './kit/mushroom.js'; // chosen [director 2026-12-24]: three steps
export * as fuelTank from './kit/tank.js'; // chosen [director 2026-12-24]: a lying cylinder with a window along its back
export * as pebbleBoard from './kit/board.js'; // chosen [director 2026-12-24]: the round steel dish
export * as heart2 from './kit/heart-2c.js'; // the generator from its second tier on, chosen [director 2026-12-25]: a second stage on the same shaft
export * as rack from './kit/rack.js'; // chosen [director 2026-12-25]: the same case as the freezer rack, of granite
export * as bunker from './kit/bunker.js'; // not chosen yet: poured concrete; bunker-2.js = a module of an older machine, bunker-3.js = a ribbed steel vault
