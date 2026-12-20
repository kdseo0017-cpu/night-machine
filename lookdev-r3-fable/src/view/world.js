// The static part of the world, built from the tile map in the draw list: deck, floors, walls, doors, steps,
// furniture, tracks, power lines. Everything is merged into one mesh per material ("chunks"), and it is
// rebuilt only when the map changes (map.key / map.rev), never per frame.
import * as THREE from 'three';
import { Mesher, cellRect, lin, mul, mixc, shadowGeometry } from './geo.js';
import { WALL_H, GROUND_Y, TRACK_TOP, STEP_H, DOOR_H } from './dims.js';
import { WALL_ATLAS_N, WALL_CELLS } from './tex/wall.js';
import { FLOOR_ATLAS_N, FLOOR_CELLS } from './tex/floor.js';
import { PROPS, GROUPED, C } from './props.js';
import { tileAt, isWall, isDoor, isDeck, isWallChar } from '../core/tiles.js';
import { hash2 } from '../core/rng.js';

/** Room name -> floor look. Each room keeps its own colour so the rooms read apart at a glance. */
const FLOOR_STYLE = {
  bedroom: { cells: 'wood', tint: [0.95, 0.9, 0.85], turn: false },
  lever: { cells: 'plateDark', tint: [0.95, 0.98, 1.05], turn: true },
  med: { cells: 'tileBlue', tint: [0.44, 0.49, 0.53], turn: false },
  corridor: { cells: 'tread', tint: [0.52, 0.52, 0.54], turn: false },
  field: { cells: 'mat', tint: [1.0, 1.08, 0.95], turn: false },
  hall: { cells: 'plate', tint: [1.0, 0.94, 0.88], turn: true },
  supply: { cells: 'plateBlue', tint: [0.95, 1.0, 1.05], turn: true },
  kitchen: { cells: 'checker', tint: [0.85, 0.82, 0.78], turn: false },
  storage: { cells: 'deck', tint: [0.95, 0.95, 0.95], turn: true },
  deck: { cells: 'plate', tint: [0.95, 0.92, 0.9], turn: true },
};
const FLOOR_DEFAULT = { cells: 'deck', tint: [0.9, 0.9, 0.9], turn: true };

const wRect = (i) => cellRect(i, WALL_ATLAS_N, 0.012);
const fRect = (i) => cellRect(i, FLOOR_ATLAS_N, 0.03);
const pick = (arr, h) => arr[Math.min(arr.length - 1, Math.floor(h * arr.length))];

function wallCell(x, y, long = false) {
  const h = hash2(x, y, 71), v = hash2(x, y, 72);
  if (long) return h < 0.5 ? pick(WALL_CELLS.plain, v) : pick(WALL_CELLS.cracked, v);
  if (h < 0.5) return pick(WALL_CELLS.plain, v);
  if (h < 0.9) return pick(WALL_CELLS.cracked, v);
  if (h < 0.94) return pick(WALL_CELLS.patch, v);
  if (h < 0.97) return pick(WALL_CELLS.vent, v);
  return pick(WALL_CELLS.bolts, v);
}

/** Blocks of equal letters: [{ c, x0, y0, w, h }]. Grouped letters grow into rectangles; others stay single tiles. */
function blocks(rows) {
  const out = [], seen = rows.map((r) => [...r].map(() => false));
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    const c = rows[y][x];
    if (seen[y][x] || !PROPS[c]) continue;
    let w = 1, h = 1;
    if (GROUPED.has(c)) {
      while (tileAt(rows, x + w, y) === c && !seen[y][x + w]) w++;
      const rowOk = (yy) => { for (let i = 0; i < w; i++) if (tileAt(rows, x + i, yy) !== c || seen[yy][x + i]) return false; return true; };
      while (y + h < rows.length && rowOk(y + h)) h++;
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) seen[y + j][x + i] = true;
    out.push({ c, x0: x, y0: y, w, h });
  }
  return out;
}

export function buildWorld(map, mats) {
  const { m } = mats;
  const { rows } = map;
  const B = {};
  for (const k of ['floor', 'wall', 'matteIn', 'metalIn', 'decalIn', 'genCore', 'matteOut', 'metalOut', 'decalOut', 'glowRoom', 'glowGen', 'glowHead', 'glowTail', 'leverUp', 'leverDown', 'cable']) B[k] = new Mesher();
  const info = { gen: null, rooms: [], exhausts: [], headlamps: [], racks: [], lever: null, bounds: null, treads: [], floorY: new Map() };

  // ------------------------------------------------------------------ floors and walls
  const roomAcc = new Map();
  const taken = new Set();
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const c = rows[y][x];
    if (c === ' ') continue;
    bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x + 1); bz0 = Math.min(bz0, y); bz1 = Math.max(bz1, y + 1);
    const h1 = hash2(x, y, 1), h2 = hash2(x, y, 2), h3 = hash2(x, y, 3), h4 = hash2(x, y, 4);
    if (isWallChar(c)) {
      // dark core that shows in the joints between blocks
      B.wall.box(x + 0.5, (WALL_H - 0.2) / 2, y + 0.5, 1, WALL_H - 0.2, 1, [0.13, 0.13, 0.14], { top: wRect(WALL_CELLS.side[0]), side: wRect(WALL_CELLS.side[0]) });
      if (taken.has(`${x},${y}`)) continue;
      // Masonry, not a grid of equal tiles: some blocks are cut two tiles long (the wall is still one tile thick).
      const plain = (ch) => ch === '#';
      let w = 1, d = 1;
      if (c === '#' && h4 < 0.42) {
        if (hash2(x, y, 9) < 0.5 && plain(tileAt(rows, x + 1, y)) && !taken.has(`${x + 1},${y}`)) w = 2;
        else if (plain(tileAt(rows, x, y + 1)) && !taken.has(`${x},${y + 1}`)) d = 2;
        else if (plain(tileAt(rows, x + 1, y)) && !taken.has(`${x + 1},${y}`)) w = 2;
      }
      if (w === 2) taken.add(`${x + 1},${y}`);
      if (d === 2) taken.add(`${x},${y + 1}`);
      const dh = (h1 - 0.5) * 0.1, gap = 0.05 + h2 * 0.04, k = 0.8 + h3 * 0.3;
      const tint = [k * (0.97 + (h4 - 0.5) * 0.05), k, k * (1.03 - (h4 - 0.5) * 0.05)];
      const rot = w === 2 ? (h2 < 0.5 ? 0 : 2) : d === 2 ? (h2 < 0.5 ? 1 : 3) : Math.floor(h4 * 4);
      B.wall.box(x + w / 2 + (h2 - 0.5) * 0.016, (WALL_H + dh) / 2, y + d / 2 + (h3 - 0.5) * 0.016, w - gap, WALL_H + dh, d - gap, tint, {
        top: wRect(wallCell(x, y, w + d > 2)), side: wRect(WALL_CELLS.side[0]), bevel: 0.09 + h1 * 0.04, rot,
      });
      continue;
    }
    // floor under every inside tile
    const room = map.rooms[y][x];
    const st = FLOOR_STYLE[room] || FLOOR_DEFAULT;
    if (room) {
      const a = roomAcc.get(room) || { name: room, sx: 0, sz: 0, n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
      a.sx += x + 0.5; a.sz += y + 0.5; a.n++;
      a.x0 = Math.min(a.x0, x); a.x1 = Math.max(a.x1, x + 1); a.y0 = Math.min(a.y0, y); a.y1 = Math.max(a.y1, y + 1);
      roomAcc.set(room, a);
    }
    const k = 0.9 + h3 * 0.2;
    if (c === 'D') {
      B.floor.plane(x + 0.5, 0, y + 0.5, 1, 1, [0.9, 0.9, 0.9], fRect(FLOOR_CELLS.hazard[0]), isWall(rows, x - 1, y) ? 0 : 1);
      door(B, rows, x, y);
    } else if (c === '%') {
      B.floor.plane(x + 0.5, 0, y + 0.5, 1, 1, [0.45, 0.43, 0.42], fRect(pick(FLOOR_CELLS.deck, h1)), Math.floor(h4 * 4));
      rubble(B, x, y);
    } else {
      const cell = pick(FLOOR_CELLS[st.cells], h1);
      B.floor.plane(x + 0.5, 0, y + 0.5, 1, 1, mul(st.tint, k), fRect(cell), st.turn ? Math.floor(h4 * 4) : (h2 < 0.5 ? 0 : 2));
    }
    if (c === 's') {
      B.floor.box(x + 0.5, STEP_H / 2, y + 0.5, 0.9, STEP_H, 0.9, [0.95, 0.95, 0.95], { top: fRect(pick(FLOOR_CELLS.tread, h1)), side: fRect(FLOOR_CELLS.plateDark[0]), bevel: 0.03 });
      for (const s of [-1, 1]) {
        B.decalIn.box(x + 0.5 + s * 0.41, STEP_H + 0.004, y + 0.5, 0.05, 0.008, 0.8, C.yellow);
        B.decalIn.box(x + 0.5, STEP_H + 0.004, y + 0.5 + s * 0.41, 0.8, 0.008, 0.05, C.yellow);
      }
      info.floorY.set(`${x},${y}`, STEP_H);
    }
  }
  info.bounds = { x0: bx0, x1: bx1, z0: bz0, z1: bz1 };
  info.rooms = [...roomAcc.values()].map((a) => ({ name: a.name, cx: a.sx / a.n, cz: a.sz / a.n, n: a.n, x0: a.x0, x1: a.x1, y0: a.y0, y1: a.y1 }));

  // ------------------------------------------------------------------ furniture and facilities
  for (const b of blocks(rows)) {
    PROPS[b.c](B, b.x0, b.y0, b.w, b.h);
    if (b.c === 'G') info.gen = { x: b.x0 + b.w / 2, z: b.y0 + b.h / 2 };
    if (b.c === 'R') info.racks.push({ x: b.x0, y: b.y0, w: b.w });
    if (b.c === 'L') info.lever = { x: b.x0 + 0.5, z: b.y0 + 0.5 };
  }
  roomLamps(B, map, info);
  hull(B, map, info);
  for (const t of map.tracks) track(B, t, info);
  cables(B, map);

  // ------------------------------------------------------------------ meshes
  const group = new THREE.Group();
  const mesh = (mesher, material, { receive = true, name } = {}) => {
    if (mesher.empty) return null;
    const o = new THREE.Mesh(mesher.geometry(), material);
    o.receiveShadow = receive;
    o.name = name;
    o.matrixAutoUpdate = false;
    group.add(o);
    return o;
  };
  // interior decals and the generator core share materials with their neighbours: merge before meshing
  const caster = [B.wall, B.matteIn, B.metalIn, B.matteOut, B.metalOut].map((x) => x);
  const shadowGeo = shadowGeometry(caster);
  B.matteIn.merge(B.decalIn);
  B.metalIn.merge(B.genCore);
  B.matteOut.merge(B.decalOut);
  mesh(B.floor, m.floor, { name: 'floor' });
  mesh(B.wall, m.wall, { name: 'wall' });
  mesh(B.matteIn, m.matteIn, { name: 'matteIn' });
  mesh(B.metalIn, m.metalIn, { name: 'metalIn' });
  mesh(B.matteOut, m.matteOut, { name: 'matteOut' });
  mesh(B.metalOut, m.metalOut, { name: 'metalOut' });
  mesh(B.cable, m.cable, { name: 'cable' });
  for (const [k, mat] of [['glowRoom', m.glowRoom], ['glowGen', m.glowGen], ['glowHead', m.glowHead], ['glowTail', m.glowTail], ['leverUp', m.glowLeverUp], ['leverDown', m.glowLeverDown]]) mesh(B[k], mat, { receive: false, name: k });
  // The rooms have a roof, cut away so we can look in. It is never drawn, but while the rooms are unlit it still
  // stands in the shadow maps, so sun and moon stay out of the rooms. Firing steps are open to the sky.
  const R = new Mesher();
  const open = (x, y) => tileAt(rows, x, y) === 's';
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const c = rows[y][x];
    if (c === ' ' || isWallChar(c) || c === 'D' || c === '%' || !map.rooms[y][x] || map.rooms[y][x] === 'corridor') continue;
    if (open(x, y)) continue;
    R.box(x + 0.5, WALL_H - 0.06, y + 0.5, 1.12, 0.04, 1.12, [0, 0, 0], { bottom: true });
  }
  const roof = R.empty ? null : new THREE.Mesh(shadowGeometry([R]), m.shadowOnly);
  if (roof) {
    roof.castShadow = true;
    roof.name = 'roofShadow';
    roof.matrixAutoUpdate = false;
    group.add(roof);
  }
  const proxy = new THREE.Mesh(shadowGeo, m.shadowOnly);
  proxy.castShadow = true;
  proxy.name = 'shadowProxy';
  proxy.matrixAutoUpdate = false;
  group.add(proxy);
  return { group, info, roof, dispose: () => group.traverse((o) => o.geometry && o.geometry.dispose()) };
}

// ---------------------------------------------------------------------------------------------------- pieces

function door(B, rows, x, y) {
  // A door in a wall that runs left-right blocks north-south movement, and the other way round.
  const alongX = isWall(rows, x - 1, y) || isWall(rows, x + 1, y);
  B.metalIn.at(x + 0.5, 0, y + 0.5, alongX ? 0 : Math.PI / 2, () => {
    const leaf = lin('#4b535c');
    B.metalIn.box(-0.245, DOOR_H / 2, 0, 0.47, DOOR_H, 0.26, leaf, { bevel: 0.03 });
    B.metalIn.box(0.245, DOOR_H / 2, 0, 0.47, DOOR_H, 0.26, mul(leaf, 0.92), { bevel: 0.03 });
    B.metalIn.box(-0.24, DOOR_H + 0.005, 0, 0.3, 0.012, 0.1, mul(leaf, 0.55));
    B.metalIn.box(0.24, DOOR_H + 0.005, 0, 0.3, 0.012, 0.1, mul(leaf, 0.55));
    B.metalIn.box(-0.47, WALL_H / 2, 0, 0.07, WALL_H, 0.4, C.steelD);
    B.metalIn.box(0.47, WALL_H / 2, 0, 0.07, WALL_H, 0.4, C.steelD);
  });
  B.glowRoom.at(x + 0.5, 0, y + 0.5, alongX ? 0 : Math.PI / 2, () => B.glowRoom.box(0, DOOR_H + 0.012, 0, 0.05, 0.012, 0.05, mul(C.green, 0.6)));
}

function rubble(B, x, y) {
  // A breached wall tile: broken blocks, low enough to climb over, spilling to both sides.
  const side = wRect(WALL_CELLS.side[0]);
  for (let i = 0; i < 16; i++) {
    const a = hash2(x * 31 + i, y, 81), b = hash2(x * 31 + i, y, 82), c = hash2(x * 31 + i, y, 83), d = hash2(x * 31 + i, y, 84);
    const spread = i < 9 ? 0.42 : 0.95;
    const px = x + 0.5 + (a - 0.5) * 2 * spread, pz = y + 0.5 + (b - 0.5) * 2 * (i < 9 ? 0.42 : 0.6);
    const s = i < 9 ? 0.2 + c * 0.24 : 0.08 + c * 0.12;
    const yb = Math.abs(px - (x + 0.5)) > 0.5 ? (px > x + 1 ? TRACK_TOP : 0) : 0;
    const k = 0.7 + d * 0.35;
    B.wall.at(px, yb, pz, a * 6.28, () => B.wall.box(0, s * 0.3, 0, s, s * 0.6, s * (0.7 + b * 0.5), [k, k, k], { top: wRect(pick(WALL_CELLS.cracked, c)), side, bevel: s * 0.18 }), (c - 0.5) * 0.5, (d - 0.5) * 0.5);
  }
  // stumps of the block left at the edges, and bent bars
  B.wall.box(x + 0.5, 0.09, y + 0.06, 0.9, 0.18, 0.1, [0.6, 0.6, 0.6], { top: side, side, bevel: 0.03 });
  B.wall.box(x + 0.5, 0.07, y + 0.94, 0.9, 0.14, 0.1, [0.55, 0.55, 0.55], { top: side, side, bevel: 0.03 });
  for (let i = 0; i < 3; i++) B.metalOut.at(x + 0.3 + i * 0.2, 0.1, y + 0.1 + hash2(x, i, 85) * 0.8, hash2(x, i, 86) * 3, () => B.metalOut.box(0, 0, 0, 0.36, 0.025, 0.025, C.rust), 0, 0.5);
}

function roomLamps(B, map, info) {
  // Small warm lamps on the wall tops along each room's north wall. They are the visible "bulbs" of the room light.
  const { rows } = map;
  for (let y = 1; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const room = map.rooms[y][x];
    if (!room || !isWall(rows, x, y - 1) || room === 'corridor') continue;
    if ((x * 7 + y * 3) % 4 !== 1) continue;
    B.metalIn.box(x + 0.5, WALL_H + 0.03, y - 0.14, 0.34, 0.06, 0.12, C.steelD, { bevel: 0.015 });
    B.glowRoom.box(x + 0.5, WALL_H + 0.065, y - 0.12, 0.26, 0.012, 0.06, C.warm);
  }
}

function hull(B, map, info) {
  const { rows } = map;
  // deck slab under every row of the map
  for (let y = 0; y < map.h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < map.w; x++) if (isDeck(rows, x, y)) { if (a < 0) a = x; b = x + 1; }
    if (a < 0) continue;
    B.metalOut.box((a + b) / 2, GROUND_Y / 2 - 0.015, y + 0.5, b - a + 0.02, -GROUND_Y - 0.03, 1.0, C.hull);
  }
  const { x0, x1, z0, z1 } = info.bounds;
  // Front: bumper beam and two headlamps. Rear: bumper and two exhaust stacks.
  let fa = -1, fb = -1, firstRow = 0;
  for (let y = 0; y < map.h && fa < 0; y++) for (let x = 0; x < map.w; x++) if (isDeck(rows, x, y)) { if (fa < 0) { fa = x; firstRow = y; } fb = x + 1; }
  const frontZ = (x) => { for (let y = 0; y < map.h; y++) if (isDeck(rows, Math.floor(x), y)) return y; return 0; };
  const w = x1 - x0;
  for (const fx of [x0 + w * 0.17, x1 - w * 0.17]) {
    const fz = frontZ(fx);
    B.metalOut.box(fx, 0.62, fz - 0.16, 0.5, 0.36, 0.34, C.steelD, { bevel: 0.05 });
    B.metalOut.box(fx, 0.82, fz - 0.14, 0.58, 0.05, 0.4, C.steel, { bevel: 0.02 });
    B.glowHead.box(fx, 0.62, fz - 0.345, 0.36, 0.2, 0.03, lin('#fff0c8', 5));
    B.glowHead.box(fx, 0.845, fz - 0.31, 0.3, 0.012, 0.05, lin('#fff0c8', 3));
    info.headlamps.push({ x: fx, z: fz - 0.36 });
  }
  B.metalOut.box((fa + fb) / 2, -0.06, firstRow - 0.13, fb - fa + 0.3, 0.2, 0.26, C.steelD, { bevel: 0.05 });
  B.metalOut.box((x0 + x1) / 2, -0.06, z1 + 0.13, w + 0.3, 0.2, 0.26, C.steelD, { bevel: 0.05 });
  for (const ex of [x0 + w * 0.3, x1 - w * 0.3]) {
    B.metalOut.cyl(ex, 0.5, z1 + 0.2, 0.15, 1.3, 10, C.iron, { colTop: C.black });
    B.metalOut.cyl(ex, 1.13, z1 + 0.2, 0.18, 0.08, 10, C.rust, { cap: false });
    B.metalOut.box(ex, 0.3, z1 + 0.1, 0.44, 0.5, 0.2, C.steelD, { bevel: 0.03 });
    B.glowTail.box(ex + 0.42, 0.52, z1 + 0.02, 0.16, 0.012, 0.05, lin('#ff3a20', 3));
    info.exhausts.push({ x: ex, z: z1 + 0.2 });
  }
}

function track(B, t, info) {
  const w = t.x1 - t.x0, len = t.y1 - t.y0, cx = (t.x0 + t.x1) / 2, cz = (t.y0 + t.y1) / 2;
  // body under the treads
  B.metalOut.box(cx, (GROUND_Y + TRACK_TOP - 0.06) / 2, cz, w - 0.16, TRACK_TOP - 0.06 - GROUND_Y, len - 0.2, C.black);
  // rounded ends (sprocket housings)
  for (const s of [-1, 1]) B.metalOut.cyl(cx, GROUND_Y + 0.13, cz + s * (len / 2 - 0.02), 0.2, w - 0.16, 10, C.iron, { axis: 'x' });
  // guard rails on both edges, with bolt heads
  for (const s of [-1, 1]) {
    B.metalOut.box(cx + s * (w / 2 - 0.05), TRACK_TOP - 0.02, cz, 0.1, 0.1, len + 0.1, C.steelD, { bevel: 0.02 });
    for (let k = 0; k < len; k++) B.metalOut.cyl(cx + s * (w / 2 - 0.05), TRACK_TOP + 0.035, t.y0 + 0.5 + k, 0.03, 0.02, 6, C.steelL);
  }
  info.treads.push({ cx, w: w - 0.24, z0: t.y0, z1: t.y1 });
}

function cables(B, map) {
  // Power lines. On the floor they run in a groove under cover plates; on the walls in a tray on the wall top.
  // The cable itself is its own mesh: dark copper when the power is off, a soft orange glow when it is on.
  const strip = (x0, z0, x1, z1, y, width, d0, lenScale = 1) => {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * width / 2, nz = (dx / l) * width / 2;
    const ex = (dx / l) * width / 2, ez = (dz / l) * width / 2;
    const u0 = d0 * 0.16, u1 = (d0 + l * lenScale) * 0.16;
    B.cable.quad([x0 - ex + nx, y, z0 - ez + nz], [x1 + ex + nx, y, z1 + ez + nz], [x1 + ex - nx, y, z1 + ez - nz], [x0 - ex - nx, y, z0 - ez - nz], [0, 1, 0], [1, 1, 1], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
  };
  // floor grooves
  for (const line of map.power.floor) {
    let total = 0;
    for (let i = 0; i + 1 < line.length; i++) total += Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
    let d = -total;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1];
      const l = Math.hypot(bx - ax, bz - az), horiz = Math.abs(bx - ax) > Math.abs(bz - az);
      const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      B.decalIn.box(cx, 0.003, cz, horiz ? l + 0.24 : 0.24, 0.006, horiz ? 0.24 : l + 0.24, C.black);
      strip(ax, az, bx, bz, 0.009, 0.05, d);
      // cover plates with a gap between them, so the cable shows
      const n = Math.max(1, Math.round(l / 0.5));
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n, px = ax + (bx - ax) * f, pz = az + (bz - az) * f;
        B.metalIn.box(px, 0.012, pz, horiz ? 0.26 : 0.34, 0.024, horiz ? 0.34 : 0.26, mul(C.steel, 0.9 + hash2(k, i, 91) * 0.25), { bevel: 0.01 });
      }
      d += l;
    }
  }
  // wall-top trays
  const yT = WALL_H + 0.04;
  for (const [ax, ay, bx, by, d] of map.power.tray) {
    const x0 = ax + 0.5, z0 = ay + 0.5, x1 = bx + 0.5, z1 = by + 0.5, horiz = ay === by;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    B.metalOut.box(cx, yT, cz, horiz ? 1.26 : 0.26, 0.05, horiz ? 0.26 : 1.26, C.steelD);
    for (const s of [-1, 1]) B.metalOut.box(cx + (horiz ? 0 : s * 0.115), yT + 0.035, cz + (horiz ? s * 0.115 : 0), horiz ? 1.26 : 0.035, 0.03, horiz ? 0.035 : 1.26, C.steel);
    B.metalOut.box(cx, yT + 0.04, cz, horiz ? 0.07 : 0.3, 0.03, horiz ? 0.3 : 0.07, C.steelL, { bevel: 0.008 });
    strip(x0, z0, x1, z1, yT + 0.032, 0.05, d);
    // a lintel carries the tray across doors
    for (const [tx, ty] of [[ax, ay], [bx, by]]) if (isDoor(map.rows, tx, ty)) B.metalOut.box(tx + 0.5, WALL_H - 0.04, ty + 0.5, horiz ? 1 : 0.34, 0.1, horiz ? 0.34 : 1, C.steelD);
  }
}
