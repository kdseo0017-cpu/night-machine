// Firing step, variant (a) "layer": one continuous walkway along the inside of the outer wall, like a wall-walk.
// The tiles join by themselves: give it the tiles that have a step and a function that says where the outer wall is.
//   build({ cells: [[x, y], ...], isWall: (x, y) => bool }) -> one mesh for all of it; build again when a tile changes
//   state: { x, z } moves the whole thing (tile coordinates are inside the mesh)
// Same rule as the single step: one tile, height STEP_H, an otter stands on it and shoots over the wall.
import { Mesher, tone, lin } from './geo.js';
import { Rig } from './rig.js';
import { P } from './common.js';
import { STEP_H } from '../view/dims.js';

const KERB = 0.13, H = STEP_H;
// the stone of the wall, a little darker and warmer, so that it clearly belongs to the wall and clearly lies lower
const s = (k, r = 0.78) => { const c = lin('#9c9c9a'); return { c: [c[0] * k, c[1] * k, c[2] * k], r, m: 0, g: 0, t: 0 }; };
const SLAB = s(1), SLAB_B = s(0.93), SIDE = s(0.7), FOOT = s(0.4), CAP = tone(P.steel, 1.05), CAP_SIDE = P.steelD;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // e, s, w, n

export function build({ cells = [[0, 0]], isWall = (x, y) => y < 0 } = {}) {
  const m = new Mesher(), has = new Set(cells.map(([x, y]) => `${x},${y}`)), step = (x, y) => has.has(`${x},${y}`);
  for (const [cx, cy] of cells) {
    const side = DIRS.map(([dx, dy]) => (step(cx + dx, cy + dy) ? 'join' : isWall(cx + dx, cy + dy) ? 'wall' : 'open'));
    const wall = side.findIndex((k) => k === 'wall'), x0 = cx + 0.5, z0 = cy + 0.5;
    // an open end across the run becomes a stair; the open side facing the room gets the kerb
    const along = wall < 0 ? -1 : wall % 2; // the run goes along the other axis
    const stair = side.map((k, i) => k === 'open' && along >= 0 && i % 2 !== along);
    const lim = [0.5, 0.5, 0.5, 0.5].map((v, i) => (stair[i] ? 0.5 - 0.3 : side[i] === 'open' ? 0.5 - 0.02 : 0.5));
    const x1 = -lim[2], x2 = lim[0], z1 = -lim[3], z2 = lim[1];
    m.at(x0, 0, z0, 0, () => {
      m.box((x1 + x2) / 2, (H - 0.05) / 2, (z1 + z2) / 2, x2 - x1, H - 0.05, z2 - z1, SIDE, { bevel: 0, side: SIDE });
      // two paving slabs a tile, across the run, joints in step with the joints of the wall
      const horiz = along === 1 || along < 0, a0 = horiz ? x1 : z1, a1 = horiz ? x2 : z2, n = a1 - a0 > 0.8 ? 2 : 1;
      const b0 = (horiz ? z1 : x1) + (side[horiz ? 3 : 2] === 'open' && !stair[horiz ? 3 : 2] ? KERB : 0), b1 = (horiz ? z2 : x2) - (side[horiz ? 1 : 0] === 'open' && !stair[horiz ? 1 : 0] ? KERB : 0);
      for (let i = 0; i < n; i++) {
        const p0 = a0 + ((a1 - a0) * i) / n + 0.018, p1 = a0 + ((a1 - a0) * (i + 1)) / n - 0.018, c = (p0 + p1) / 2, w = p1 - p0, d = (b0 + b1) / 2, e = b1 - b0 - 0.03;
        m.box(horiz ? c : d, H - 0.05, horiz ? d : c, horiz ? w : e, 0.1, horiz ? e : w, (cx + cy + i) % 2 ? SLAB : SLAB_B, { bevel: 0.03 });
      }
      for (let i = 0; i < 4; i++) {
        const [dx, dz] = DIRS[i], along2 = dx !== 0;
        if (side[i] === 'open' && !stair[i]) {
          // the kerb: a steel edge toward the room, a little higher than the slabs, with a buttress under every joint
          const l0 = along2 ? z1 : x1, l1 = along2 ? z2 : x2, c = (l0 + l1) / 2, w = l1 - l0, k = lim[i] - KERB / 2 + 0.01;
          m.box(along2 ? dx * k : c, H - 0.03, along2 ? c : dz * k, along2 ? KERB : w - 0.012, 0.16, along2 ? w - 0.012 : KERB, CAP_SIDE, { top: CAP, bevel: 0.035 });
          for (const e of [l0 + 0.06, l1 - 0.06]) m.box(along2 ? dx * (lim[i] - 0.02) : e, (H - 0.1) / 2, along2 ? e : dz * (lim[i] - 0.02), along2 ? 0.1 : 0.12, H - 0.1, along2 ? 0.12 : 0.1, s(0.8), { bevel: 0.02 });
          for (const e of [l0 + 0.14, l1 - 0.14]) m.box(along2 ? dx * k : e, H + 0.054, along2 ? e : dz * k, along2 ? 0.07 : 0.12, 0.012, along2 ? 0.12 : 0.07, P.yellow, { bevel: 0 });
        }
        if (stair[i]) {
          // two treads down to the deck, inside the tile
          for (let q = 0; q < 2; q++) {
            const h = H * (q === 0 ? 0.64 : 0.31), k = 0.5 - 0.3 + 0.075 + q * 0.15, l0 = along2 ? z1 : x1, l1 = along2 ? z2 : x2, c = (l0 + l1) / 2, w = l1 - l0 - 0.04;
            m.box(along2 ? dx * k : c, h / 2, along2 ? c : dz * k, along2 ? 0.17 : w, h, along2 ? w : 0.17, CAP_SIDE, { top: q ? P.steel : CAP, bevel: 0.03 });
            m.box(along2 ? dx * (k + 0.05) : c, h + 0.004, along2 ? c : dz * (k + 0.05), along2 ? 0.03 : w - 0.12, 0.01, along2 ? w - 0.12 : 0.03, P.yellow, { bevel: 0 });
          }
        }
      }
      // inner corners: where two joined sides meet a tile without a step, the kerb goes round the corner
      for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
        if (side[i] !== 'join' || side[j] !== 'join') continue;
        const dx = DIRS[i][0] + DIRS[j][0], dz = DIRS[i][1] + DIRS[j][1];
        if (step(cx + dx, cy + dz) || isWall(cx + dx, cy + dz)) continue;
        m.box(dx * (0.5 - KERB / 2 + 0.02), H - 0.02, dz * (0.5 - KERB / 2 + 0.02), KERB + 0.05, 0.18, KERB + 0.05, CAP_SIDE, { top: CAP, bevel: 0.035 });
        m.box(dx * (0.5 - KERB / 2 + 0.02), H + 0.074, dz * (0.5 - KERB / 2 + 0.02), 0.09, 0.012, 0.09, P.yellow, { bevel: 0 });
      }
    });
  }
  return new Rig('walkway', m, { cap: 1, cast: true });
}
export function pose(o, s2 = {}) { o.put(s2).done(); }
/** Can an otter step up here from the deck? The ends of a run and its kerb both can be crossed; nothing blocks. */
export const height = STEP_H;
