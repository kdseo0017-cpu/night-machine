// Firing step, variant (c) "joined platform": the best of the two others. Like (b) it is plainly a thing of its own on
// the floor: a dark plate with ribs in a bright steel frame, with yellow corners. Like (a) the tiles join by themselves:
// frame, ribs and the low ledge toward the room run through from tile to tile and turn with the wall; only the ends and
// the turns get yellow corners, and a small yellow tick marks where two tiles meet.
//   build({ cells: [[x, y], ...], isWall: (x, y) => bool }) -> one mesh for all of it; build again when a tile changes
//   state: { x, z } moves the whole thing (tile coordinates are inside the mesh)
// Same rule as the others: one tile, height STEP_H, an otter stands on it and shoots over the wall.
import { Mesher, tone, paint } from './geo.js';
import { Rig } from './rig.js';
import { P } from './common.js';
import { STEP_H } from '../view/dims.js';

const H = STEP_H, TOP = H - 0.04; // the frame; the plate lies a little lower
const LIM = { open: 0.36, wall: 0.485, join: 0.5 }, EDGE = 0.485; // how far the plate reaches; the ledge fills the rest of the tile
const FRAME = { open: 0.1, wall: 0.06 }, LEDGE_H = 0.2;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // e, s, w, n
// a dark, cool plate in a bright frame: it stands off from the warm floors and from the pale wall alike
const MAT = paint('#333d4b', 0.7), RIM = tone(P.steelL, 0.96), RIB = paint('#5d6b7e', 0.55, 0.2);

export function build({ cells = [[0, 0]], isWall = (x, y) => y < 0 } = {}) {
  const m = new Mesher(), at = new Map(), key = (x, y) => `${x},${y}`;
  for (const [x, y] of cells) at.set(key(x, y), { x, y });
  for (const c of at.values()) c.side = DIRS.map(([a, b]) => (at.has(key(c.x + a, c.y + b)) ? 'join' : isWall(c.x + a, c.y + b) ? 'wall' : 'open'));
  const turnsIn = (c, i, j) => c.side[i] === 'join' && c.side[j] === 'join' && !at.has(key(c.x + DIRS[i][0] + DIRS[j][0], c.y + DIRS[i][1] + DIRS[j][1]));
  /** A box in one tile, given by its edges. */
  const slab = (c, x0, x1, z0, z1, y0, y1, paint, o) => m.box(c.x + 0.5 + (x0 + x1) / 2, (y0 + y1) / 2, c.y + 0.5 + (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, paint, o);

  // ---- the plate: seamless from tile to tile, with a notch where the run turns round a corner of the room
  for (const c of at.values()) {
    const [e, s, w, n] = c.side.map((k) => LIM[k]), q = LIM.open, xs = [-w, -q, q, e], zs = [-n, -q, q, s];
    const notch = [0, 1, 2, 3].map((i) => turnsIn(c, i, (i + 1) % 4)); // se, sw, nw, ne
    if (!notch.some(Boolean)) slab(c, -w, e, -n, s, 0, TOP, MAT, { bevel: 0 });
    else for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      if (xs[i + 1] - xs[i] < 1e-3 || zs[j + 1] - zs[j] < 1e-3) continue;
      const corner = i === 2 && j === 2 ? 0 : i === 0 && j === 2 ? 1 : i === 0 && j === 0 ? 2 : i === 2 && j === 0 ? 3 : -1;
      if (corner >= 0 && notch[corner]) continue;
      slab(c, xs[i], xs[i + 1], zs[j], zs[j + 1], 0, TOP, MAT, { bevel: 0 });
    }
  }
  // ---- three ribs along the run; in a corner they turn with it
  const G = 0.03, mid = (c, i) => { const a = c.side[i], b = c.side[(i + 2) % 4]; const reach = (k) => LIM[k] - (FRAME[k] || 0); // across the run, toward i
    return a === 'join' ? (b === 'wall' ? -1 : b === 'open' ? 1 : 0) * (reach('wall') - reach('open')) / 2 : b === 'join' ? -mid2(a, reach) : (reach(a) - reach(b)) / 2; };
  const mid2 = (k, reach) => (k === 'wall' ? -1 : k === 'open' ? 1 : 0) * (reach('wall') - reach('open')) / 2;
  for (const c of at.values()) {
    const S = c.side, joins = [0, 1, 2, 3].filter((i) => S[i] === 'join'), y0 = TOP, y1 = TOP + 0.012, end = (i) => (S[i] === 'join' ? 0.5 : LIM[S[i]] - FRAME[S[i]] - 0.07);
    const zMid = mid(c, 1), xMid = mid(c, 0);
    const bend = joins.length === 2 && (joins[1] - joins[0]) % 2 === 1 && turnsIn(c, joins[0], joins[1]);
    if (bend) {
      const i = joins.find((k) => k % 2 === 0), j = joins.find((k) => k % 2 === 1), dx = DIRS[i][0], dz = DIRS[j][1];
      for (const k of [-1, 0, 1]) {
        // rib k counts from the outside of the bend to the inside
        const x = xMid + dx * k * 0.16, z = zMid + dz * k * 0.16;
        slab(c, Math.min(x - dx * G, dx * 0.5), Math.max(x - dx * G, dx * 0.5), z - G, z + G, y0, y1, RIB, { bevel: 0 });
        slab(c, x - G, x + G, Math.min(z - dz * G, dz * 0.5), Math.max(z - dz * G, dz * 0.5), y0, y1, RIB, { bevel: 0 });
      }
    } else {
      const alongX = S[0] === 'join' || S[2] === 'join' ? !((S[1] === 'join' || S[3] === 'join') && (S[0] === 'wall' || S[2] === 'wall')) : !(S[1] === 'join' || S[3] === 'join') && !(S[0] === 'wall' || S[2] === 'wall');
      for (const k of [-1, 0, 1]) if (alongX) slab(c, -end(2), end(0), zMid + k * 0.16 - G, zMid + k * 0.16 + G, y0, y1, RIB, { bevel: 0 }); else slab(c, xMid + k * 0.16 - G, xMid + k * 0.16 + G, -end(3), end(1), y0, y1, RIB, { bevel: 0 });
    }
  }
  // ---- frame and ledge: one long piece for every straight stretch of the outline, whatever the number of tiles
  for (let i = 0; i < 4; i++) for (const kind of ['open', 'wall']) {
    const [dx, dz] = DIRS[i], next = dx ? 1 : 0, prev = next + 2, step = DIRS[next]; // the stretch runs toward `next`
    for (const c of at.values()) {
      if (c.side[i] !== kind) continue;
      const before = at.get(key(c.x - step[0], c.y - step[1]));
      if (before && before.side[i] === kind) continue; // not the first tile of its stretch
      let n = 1, last = c;
      for (;;) { const f = at.get(key(last.x + step[0], last.y + step[1])); if (!f || f.side[i] !== kind) break; last = f; n++; }
      // where a stretch ends at a turn it runs on into the corner tile until it meets the other one
      const reach = (cell, dir, piece) => { const k = cell.side[dir]; if (k !== 'join') return piece === 'ledge' && k === 'open' ? EDGE : LIM[k]; const f = at.get(key(cell.x + DIRS[dir][0], cell.y + DIRS[dir][1])); return f.side[i] === 'join' ? 1 - LIM[kind] + (piece === 'ledge' ? 0 : FRAME[kind]) : 0.5; };
      const bar = (piece, u0, u1, y0, y1, paint, o) => {
        const a = -reach(c, prev, piece), b = n - 1 + reach(last, next, piece), lo = Math.min(u0, u1), hi = Math.max(u0, u1);
        if (dx) slab(c, lo, hi, a, b, y0, y1, paint, o); else slab(c, a, b, lo, hi, y0, y1, paint, o);
      };
      const d = dx + dz, L = LIM[kind];
      bar('frame', d * (L - FRAME[kind]), d * L, 0, H, P.steelD, { top: RIM, bevel: 0.03 });
      // a small yellow tick where two tiles meet: one otter a tile, so the number of places can be counted
      if (kind === 'open') for (let q = 0; q < n - 1; q++) { const u = d * (L - FRAME.open / 2), v = q + 0.5; if (dx) slab(c, u - 0.03, u + 0.03, v - 0.06, v + 0.06, H - 0.004, H + 0.008, P.yellow, { bevel: 0 }); else slab(c, v - 0.06, v + 0.06, u - 0.03, u + 0.03, H - 0.004, H + 0.008, P.yellow, { bevel: 0 }); }
      if (kind === 'open') bar('ledge', d * (L - 0.02), d * EDGE, 0, LEDGE_H, P.steelD, { top: tone(P.steel, 0.86), bevel: 0.03 });
    }
  }
  // ---- yellow corners where a run ends, and on the inside of every turn
  const bracket = (c, sx, sz, px, pz, inner) => {
    const y0 = H - 0.004, y1 = H + 0.008, A = 0.2, W = 0.062; // arms run away from the corner (px, pz)
    const x1 = px - sx * A, z1 = pz - sz * A, x2 = px - sx * W, z2 = pz - sz * W;
    slab(c, Math.min(px, x1), Math.max(px, x1), Math.min(pz, z2), Math.max(pz, z2), y0, y1, P.yellow, { bevel: 0 });
    slab(c, Math.min(px, x2), Math.max(px, x2), Math.min(z2, z1), Math.max(z2, z1), y0, y1, P.yellow, { bevel: 0 });
  };
  for (const c of at.values()) for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, a = c.side[i], b = c.side[j], sx = DIRS[i][0] + DIRS[j][0], sz = DIRS[i][1] + DIRS[j][1];
    const kx = DIRS[i][0] ? a : b, kz = DIRS[i][0] ? b : a;
    if (a !== 'join' && b !== 'join' && (a === 'open' || b === 'open')) bracket(c, sx, sz, sx * (LIM[kx] - 0.02), sz * (LIM[kz] - 0.02));
    else if (turnsIn(c, i, j)) bracket(c, -sx, -sz, sx * (LIM.open - 0.08), sz * (LIM.open - 0.08));
  }
  return new Rig('platform', m, { cap: 1, cast: true });
}
export function pose(o, s = {}) { o.put(s).done(); }
export const height = STEP_H;
