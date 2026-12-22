// Writes the big base as a height per tile, for the dust simulation (front.cpp): dust has to pile up against the
// real walls and pour into the real rooms. usage: node tools/bake/base.mjs > base.txt
import { BIG } from '../../src/stage/maps.js';
import { isWallChar } from '../../src/core/tiles.js';
const deck = 0.32, wall = 1.32; // above the waste
console.log(BIG.w, BIG.h);
for (let y = 0; y < BIG.h; y++) console.log(Array.from({ length: BIG.w }, (_, x) => { const c = BIG.rows[y][x] ?? ' '; return c === ' ' ? 0 : isWallChar(c) ? wall : deck; }).join(' '));
