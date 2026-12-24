// WHICH DRAWING IS USED of the things whose looks are still being chosen: one line per thing. The page holds only what a
// line names here; another drawing is a file beside these (kit/<thing>-2.js with the same exports), and it is switched in
// by its name in the line. What else a new one may need is in README.md, "Installing a chosen shape".
export * as wall from './kit/wall.js'; // the one of build 2; a new one is being drawn
export * as door from './kit/door.js'; // the one of build 2; a new one is being drawn
export * as mushroom from './kit/mushroom.js'; // the one of build 2; new soil is being drawn
export * as fuelTank from './kit/tank.js'; // a plain stand-in; the real one is being drawn
export * as pebbleBoard from './kit/board.js'; // chosen [director 2026-12-24]: the round steel dish
export * as rack from './kit/rack.js'; // chosen [director 2026-12-24]: slate blue with a bright edge
