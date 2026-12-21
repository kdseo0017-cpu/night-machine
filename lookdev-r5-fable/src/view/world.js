// The static part of the world, built from the tile map in the draw list: deck, floors, walls, doors, steps,
// furniture, room light strips, hull, power lines. It becomes THREE meshes (floor, solids, emitters) and is rebuilt only
// when the map changes (map.key / map.rev), never per frame. No textures: colour and finish sit on the vertices.
import * as THREE from 'three';
import { Mesher, paint, tone, shardFaces, addFaces } from './geo.js';
import { WALL_H, GROUND_Y, STEP_H, DOOR_H, POD } from './dims.js';
import { PROPS, GROUPED, P, CH, glowBox } from './props.js';
import { tileAt, isWall, isDoor, isDeck, isWallChar } from '../core/tiles.js';
import { hash2, rng } from '../core/rng.js';

/** Room name -> floor. Each room keeps its own clean colour so the rooms read apart at a glance. */
const FLOOR = {
  bedroom: { kind: 'plank', a: paint('#a97c53', 0.7), b: paint('#9c7049', 0.7) },
  lever: { kind: 'plate', a: paint('#5e6c7b', 0.5, 0.2), b: paint('#566473', 0.5, 0.2) },
  med: { kind: 'plate', a: paint('#a3c9ca', 0.45), b: paint('#93bcbe', 0.45) },
  corridor: { kind: 'plate', a: paint('#5a6068', 0.55, 0.2), b: paint('#52585f', 0.55, 0.2) },
  field: { kind: 'plate', a: paint('#80704f', 0.8), b: paint('#77684b', 0.8) },
  hall: { kind: 'plate', a: paint('#827d77', 0.5, 0.15), b: paint('#79746e', 0.5, 0.15) },
  supply: { kind: 'plate', a: paint('#67778b', 0.5, 0.2), b: paint('#5f6f83', 0.5, 0.2) },
  kitchen: { kind: 'checker', a: paint('#dac9a6', 0.5), b: paint('#bb6b4c', 0.5) },
  storage: { kind: 'plate', a: paint('#737869', 0.6), b: paint('#6a6f62', 0.6) },
  deck: { kind: 'plate', a: paint('#7b7c80', 0.5, 0.15), b: paint('#727377', 0.5, 0.15) },
};
const FLOOR_DEFAULT = FLOOR.deck;
const WALL_IN = paint('#aaa7a0', 0.76), WALL_IN_SIDE = paint('#8a8781', 0.8), RUBBLE_FRESH = paint('#c2beb4', 0.85);
const DOOR_LEAF = paint('#3f7f8c', 0.45, 0.2), COPPER_DARK = paint('#4a2c18', 0.5, 0.4);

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
  const { rows } = map;
  const B = { F: new Mesher(), S: new Mesher(), E: new Mesher() };
  const info = {
    gen: null, rooms: [], roomIndex: rows.map((r) => [...r].map(() => 0)), lamps: [], pylons: [], exhausts: [], headlamps: [],
    racks: [], lever: null, bounds: null, cable: { min: 0, max: 1 },
    rubble: [], // breached wall tiles: where, which way is out, which room's light leaks through
  };

  // ------------------------------------------------------------------ rooms
  const roomByName = new Map();
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const name = map.rooms[y][x];
    if (!name) continue;
    let r = roomByName.get(name);
    if (!r) { r = { name, index: roomByName.size + 1, sx: 0, sz: 0, n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }; roomByName.set(name, r); }
    r.sx += x + 0.5; r.sz += y + 0.5; r.n++;
    r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x + 1); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y + 1);
    info.roomIndex[y][x] = r.index;
  }
  info.rooms = [...roomByName.values()].map((r) => ({ name: r.name, index: r.index, cx: r.sx / r.n, cz: r.sz / r.n, n: r.n, x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 }));

  // ------------------------------------------------------------------ floors and walls
  const taken = new Set();
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
  const outer = (x, y) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (tileAt(rows, x + a, y + b) === ' ') return true; return false; };
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const c = rows[y][x];
    if (c === ' ') continue;
    bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x + 1); bz0 = Math.min(bz0, y); bz1 = Math.max(bz1, y + 1);
    const h1 = hash2(x, y, 1), h2 = hash2(x, y, 2), h3 = hash2(x, y, 3), h4 = hash2(x, y, 4);
    if (isWallChar(c)) {
      // dark core that shows in the joints between the blocks
      B.S.box(x + 0.5, (WALL_H - 0.22) / 2, y + 0.5, 1, WALL_H - 0.22, 1, P.wallCore, { bevel: 0 });
      if (taken.has(`${x},${y}`)) continue;
      // chunky blocks, some cut two tiles long (the wall is still one tile thick)
      const plain = (ch) => ch === '#';
      let w = 1, d = 1;
      if (c === '#' && h4 < 0.4) {
        if (hash2(x, y, 9) < 0.5 && plain(tileAt(rows, x + 1, y)) && !taken.has(`${x + 1},${y}`)) w = 2;
        else if (plain(tileAt(rows, x, y + 1)) && !taken.has(`${x},${y + 1}`)) d = 2;
        else if (plain(tileAt(rows, x + 1, y)) && !taken.has(`${x + 1},${y}`)) w = 2;
      }
      if (w === 2) taken.add(`${x + 1},${y}`);
      if (d === 2) taken.add(`${x},${y + 1}`);
      const out = outer(x, y), k = 0.93 + h3 * 0.14, dh = (h1 - 0.5) * 0.05;
      wallBlock(B.S, x + JOINT / 2, y + JOINT / 2, x + w - JOINT / 2, y + d - JOINT / 2, WALL_H + dh, tone(out ? P.wall : WALL_IN, k), tone(out ? P.wallSide : WALL_IN_SIDE, k));
      continue;
    }
    const room = map.rooms[y][x], st = FLOOR[room] || FLOOR_DEFAULT;
    if (c === 'D') {
      B.F.box(x + 0.5, -0.03, y + 0.5, 0.97, 0.06, 0.97, P.steelD);
      door(B, rows, x, y);
    } else if (c === '%') {
      B.F.box(x + 0.5, -0.03, y + 0.5, 0.97, 0.06, 0.97, tone(P.steelD, 0.8));
      rubble(B, x, y);
      let ox = 0, oz = 0, lit = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (tileAt(rows, x + dx, y + dy) === ' ') { ox = dx; oz = dy; }
        else if (info.roomIndex[y + dy] && info.roomIndex[y + dy][x + dx]) lit = info.roomIndex[y + dy][x + dx];
      }
      info.rubble.push({ x: x + 0.5, z: y + 0.5, ox, oz, room: lit });
    } else if (st.kind === 'plank') {
      for (const s of [0.25, 0.75]) B.F.box(x + s, -0.03, y + 0.5, 0.475, 0.06, 0.975, tone(hash2(x * 2 + (s > 0.5 ? 1 : 0), y, 5) < 0.5 ? st.a : st.b, 0.95 + h3 * 0.1));
    } else {
      const alt = st.kind === 'checker' ? (x + y) % 2 === 0 : h1 < 0.5;
      B.F.box(x + 0.5, -0.03, y + 0.5, 0.97, 0.06, 0.97, tone(alt ? st.a : st.b, 0.97 + h3 * 0.06));
    }
    if (c === 's') {
      // firing step: lifts an otter's gun over the wall
      B.S.box(x + 0.5, STEP_H / 2, y + 0.5, 0.9, STEP_H, 0.9, P.steel);
      for (const s of [-1, 1]) {
        B.S.box(x + 0.5 + s * 0.36, STEP_H + 0.006, y + 0.5, 0.07, 0.012, 0.66, P.yellow, { bevel: 0 });
        B.S.box(x + 0.5, STEP_H + 0.006, y + 0.5 + s * 0.36, 0.66, 0.012, 0.07, P.yellow, { bevel: 0 });
      }
    }
  }
  info.bounds = { x0: bx0, x1: bx1, z0: bz0, z1: bz1 };

  // ------------------------------------------------------------------ furniture and facilities
  for (const b of blocks(rows)) {
    const room = info.roomIndex[b.y0][b.x0];
    PROPS[b.c](B, b.x0, b.y0, b.w, b.h, { dev: CH.dev(room), pylons: info.pylons });
    if (b.c === 'G') info.gen = { x: b.x0 + b.w / 2, z: b.y0 + b.h / 2 };
    if (b.c === 'R') info.racks.push({ x: b.x0, y: b.y0, w: b.w });
    if (b.c === 'L') info.lever = { x: b.x0 + 0.5, z: b.y0 + 0.5 };
  }
  if (info.gen) for (const r of info.rooms) r.dist = Math.hypot(r.cx - info.gen.x, r.cz - info.gen.z);
  strips(B, map, info);
  hull(B, map, info);
  cables(B, map, info);

  // ------------------------------------------------------------------ meshes
  const group = new THREE.Group();
  const add = (mesher, material, name, cast, opts) => {
    const o = new THREE.Mesh(mesher.geometry(opts), material);
    o.name = name;
    o.receiveShadow = !!opts.normals;
    o.castShadow = cast;
    o.matrixAutoUpdate = false;
    o.frustumCulled = false;
    group.add(o);
    return o;
  };
  add(B.F, mats.solid, 'floor', false, { normals: true });
  add(B.S, mats.solid, 'solids', true, { normals: true });
  const e = add(B.E, mats.emit, 'emitters', false, { normals: false, mat: false, extra: true });
  e.renderOrder = 2;
  info.triangles = B.F.triangles + B.S.triangles + B.E.triangles;
  return { group, info, dispose: () => group.traverse((o) => o.geometry && o.geometry.dispose()) };
}

/** The paint of an open deck tile (the module kit lays the same plates while a module is being assembled). */
/** The colour of the open deck plate at (x, y), written into a THREE.Color (nothing is allocated: the plates of a module that is being attached are drawn every frame). */
export function deckColor(out, x, y) {
  const st = FLOOR.deck, c = (hash2(x, y, 1) < 0.5 ? st.a : st.b).c, k = 0.97 + hash2(x, y, 3) * 0.06;
  return out.setRGB(c[0] * k, c[1] * k, c[2] * k);
}

// ---------------------------------------------------------------------------------------------------- pieces

// Walls read as thick blocks even from straight above (round 5): wide dark joints between the blocks, and around
// every block's top a broad flat chamfer. The chamfer's four facets face four ways, so the sun, a room's strip or a
// blast lights one side of the rim and leaves the other dark: that rim is what says "thick" without a side view.
const JOINT = 0.07, CHAMFER = 0.11, CHAMFER_DROP = 0.085;

function wallBlock(S, x0, z0, x1, z1, h, top, side) {
  const c = CHAMFER, yb = h - CHAMFER_DROP, l = Math.hypot(c, CHAMFER_DROP), ny = c / l, nh = CHAMFER_DROP / l;
  const rim = tone(top, 1.1), foot = tone(side, 0.5);
  S.quad([x0 + c, h, z1 - c], [x1 - c, h, z1 - c], [x1 - c, h, z0 + c], [x0 + c, h, z0 + c], [0, 1, 0], top);
  S.quad([x0, yb, z1], [x1, yb, z1], [x1 - c, h, z1 - c], [x0 + c, h, z1 - c], [0, ny, nh], rim);
  S.quad([x1, yb, z0], [x0, yb, z0], [x0 + c, h, z0 + c], [x1 - c, h, z0 + c], [0, ny, -nh], rim);
  S.quad([x1, yb, z1], [x1, yb, z0], [x1 - c, h, z0 + c], [x1 - c, h, z1 - c], [nh, ny, 0], rim);
  S.quad([x0, yb, z0], [x0, yb, z1], [x0 + c, h, z1 - c], [x0 + c, h, z0 + c], [-nh, ny, 0], rim);
  // the sides darken toward the foot (seen when the camera tilts)
  const face = (ax, az, bx, bz, nx, nz) => S.q(S.v(ax, 0, az, nx, 0, nz, foot), S.v(bx, 0, bz, nx, 0, nz, foot), S.v(bx, yb, bz, nx, 0, nz, side), S.v(ax, yb, az, nx, 0, nz, side));
  face(x0, z1, x1, z1, 0, 1); face(x1, z0, x0, z0, 0, -1); face(x1, z1, x1, z0, 1, 0); face(x0, z0, x0, z1, -1, 0);
}

function door(B, rows, x, y) {
  // A door in a wall that runs left-right blocks north-south movement, and the other way round.
  const alongX = isWall(rows, x - 1, y) || isWall(rows, x + 1, y), S = B.S;
  S.at(x + 0.5, 0, y + 0.5, alongX ? 0 : Math.PI / 2, () => {
    S.box(-0.235, DOOR_H / 2, 0, 0.45, DOOR_H, 0.3, DOOR_LEAF);
    S.box(0.235, DOOR_H / 2, 0, 0.45, DOOR_H, 0.3, tone(DOOR_LEAF, 0.9));
    for (const s of [-1, 1]) {
      S.box(s * 0.235, DOOR_H + 0.006, 0, 0.26, 0.012, 0.12, P.yellow, { bevel: 0 });
      S.box(s * 0.465, WALL_H / 2, 0, 0.07, WALL_H, 0.44, P.steelD);
      for (const k of [-1, 1]) S.box(s * 0.25, 0.006, k * 0.36, 0.4, 0.012, 0.09, P.yellow, { bevel: 0 });
    }
  });
}

function rubble(B, x, y) {
  // A breached wall tile: the chunky blocks are gone; what is left is sharp, broken pieces, low enough to climb.
  const r = rng(x * 131 + y * 17 + 5), S = B.S;
  for (let i = 0; i < 22; i++) {
    const near = i < 12, spread = near ? 0.4 : 1.0;
    const px = x + 0.5 + (r() - 0.5) * 2 * spread, pz = y + 0.5 + (r() - 0.5) * 2 * (near ? 0.42 : 0.62);
    const s = near ? 0.12 + r() * 0.16 : 0.05 + r() * 0.08;
    const yb = px > x + 1 ? GROUND_Y : 0;
    const faces = shardFaces(r, s, s * (0.45 + r() * 0.4), s * (0.7 + r() * 0.5), 6, { depth: [0.45, 0.9] });
    // fresh breaks are paler than the weathered faces
    const pick = r(), k = 0.8 + r() * 0.4, pa = tone(pick < 0.2 ? P.wallCore : pick < 0.6 ? RUBBLE_FRESH : P.wallSide, k), ry = r() * 6.28, tilt = (r() - 0.5) * 0.7;
    S.at(px, yb + s * 0.35, pz, ry, () => addFaces(S, faces, pa), tilt, (r() - 0.5) * 0.7);
  }
  // stumps of the block at both ends, and bent bars
  S.box(x + 0.5, 0.1, y + 0.07, 0.92, 0.2, 0.12, tone(P.wallSide, 0.8), { bevel: 0.03 });
  S.box(x + 0.5, 0.08, y + 0.93, 0.92, 0.16, 0.12, tone(P.wallSide, 0.75), { bevel: 0.03 });
  for (let i = 0; i < 3; i++) S.at(x + 0.3 + i * 0.2, 0.12, y + 0.15 + r() * 0.7, r() * 3, () => S.box(0, 0, 0, 0.4, 0.035, 0.035, P.orange, { bevel: 0.01, bottom: true }), 0, 0.5);
}

function strips(B, map, info) {
  // Room light (round 5): a slim strip built into the top inner edge of the walls of every room. No bulbs and no
  // fixtures: a room is a space closed by walls and doors, and its light is part of its walls. Open deck has none.
  // Every tile-long piece is also one sample of the light map (info.lamps).
  const { rows } = map;
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const room = info.roomIndex[y][x];
    if (!room) continue;
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      if (!isWall(rows, x + dx, y + dy)) continue;
      const ex = x + 0.5 + dx * 0.5, ez = y + 0.5 + dy * 0.5, along = dy !== 0; // the wall's foot line; along = the strip runs left-right
      // the housing: a dark lip under the strip, then the strip itself lying in it
      B.S.box(ex - dx * 0.05, WALL_H - 0.2, ez - dy * 0.05, along ? 1 : 0.14, 0.05, along ? 0.14 : 1, P.steelD, { bevel: 0.015 });
      glowBox(B, CH.lamp(room), ex - dx * 0.05, WALL_H - 0.15, ez - dy * 0.05, along ? 1 : 0.08, 0.05, along ? 0.08 : 1, P.gOne, P.lampOff, { bevel: 0.015 });
      info.lamps.push({ x: ex - dx * 0.2, z: ez - dy * 0.2, room });
    }
  }
}

function hull(B, map, info) {
  const { rows } = map, S = B.S;
  for (let y = 0; y < map.h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < map.w; x++) if (isDeck(rows, x, y)) { if (a < 0) a = x; b = x + 1; }
    if (a < 0) continue;
    S.box((a + b) / 2, (GROUND_Y - 0.05) / 2, y + 0.5, b - a + 0.02, -GROUND_Y - 0.05, 1.0, P.hull, { bevel: 0 });
  }
  // Bumper beams along the front and rear edges: one per stretch of columns that ends on the same row. A beam
  // stops short of a corner that has a track pod under it, so the pod's nose shows.
  const first = [], last = [];
  for (let x = 0; x < map.w; x++) {
    let a = -1, b = -1;
    for (let y = 0; y < map.h; y++) if (isDeck(rows, x, y)) { if (a < 0) a = y; b = y + 1; }
    first.push(a); last.push(b);
  }
  const runs = (arr) => {
    const out = [];
    for (let x = 0; x < arr.length; x++) {
      if (arr[x] < 0) continue;
      const o = out[out.length - 1];
      if (o && o.v === arr[x] && o.x1 === x) o.x1 = x + 1; else out.push({ v: arr[x], x0: x, x1: x + 1 });
    }
    return out;
  };
  const pod = (x, z) => map.pods.some((p) => p.x === x && p.y === z);
  const beam = (r, z, zv, row) => {
    // An end without a pod overhangs a little (where the hull goes on, a wall hides it), but it ends flush where
    // the next tile is open deck (the edge of a module that has no walls yet), so it does not poke over the plates.
    const gap = POD.wid - POD.side + 0.06;
    const open = (x) => isDeck(rows, x, row) && !isWall(rows, x, row);
    const a = r.x0 + (pod(r.x0, zv) ? gap : open(r.x0 - 1) ? 0 : -0.15), b = r.x1 - (pod(r.x1, zv) ? gap : open(r.x1) ? 0 : -0.15);
    if (b - a > 0.3) S.box((a + b) / 2, -0.05, z, b - a, 0.24, 0.3, P.steelD);
  };
  for (const r of runs(first)) beam(r, r.v - 0.15, r.v, r.v - 1);
  for (const r of runs(last)) beam(r, r.v + 0.15, r.v, r.v);
  // The core module (the first one) carries the engine: two headlamps at its front, two exhaust stacks with
  // tail lamps at its rear.
  const m = map.modules[0], z1 = m.y + m.h;
  for (const fx of [m.x + m.w * 0.17, m.x + m.w * 0.83]) {
    const fz = first[Math.floor(fx)];
    S.box(fx, 0.62, fz - 0.2, 0.56, 0.42, 0.4, P.yellow);
    S.box(fx, 0.86, fz - 0.2, 0.64, 0.07, 0.46, P.steelD);
    glowBox(B, CH.HEAD, fx, 0.62, fz - 0.41, 0.38, 0.24, 0.04, P.gHead, P.glass, { bevel: 0.01 });
    glowBox(B, CH.HEAD, fx, 0.9, fz - 0.34, 0.3, 0.016, 0.07, tone(P.gHead, 0.5), P.glass, { bevel: 0 });
    info.headlamps.push({ x: fx, z: fz - 0.43 });
  }
  for (const ex of [m.x + m.w * 0.3, m.x + m.w * 0.7]) {
    S.cyl(ex, 0.55, z1 + 0.24, 0.17, 1.4, 12, P.iron, { top: P.black });
    S.cyl(ex, 1.2, z1 + 0.24, 0.2, 0.1, 12, P.orange, { cap: false });
    S.box(ex, 0.32, z1 + 0.12, 0.48, 0.54, 0.24, P.steelD);
    glowBox(B, CH.TAIL, ex + 0.42, 0.56, z1 + 0.04, 0.2, 0.05, 0.08, P.gTail, P.glass, { bevel: 0.015 });
    info.exhausts.push({ x: ex, z: z1 + 0.24 });
  }
}

function cables(B, map, info) {
  // Power lines. On the floor they run in a groove under cover plates; on the walls in a tray on the wall top.
  // The line is dark copper when the power is off; when it is on, an orange glow runs along it from the generator.
  const S = B.S, E = B.E;
  let min = 0, max = 1;
  const strip = (x0, z0, x1, z1, y, width, d0, d1) => {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = ((-dz / l) * width) / 2, nz = ((dx / l) * width) / 2;
    const ex = ((dx / l) * width) / 2, ez = ((dz / l) * width) / 2;
    const a = [x0 - ex + nx, y, z0 - ez + nz], b = [x1 + ex + nx, y, z1 + ez + nz], c = [x1 + ex - nx, y, z1 + ez - nz], d = [x0 - ex - nx, y, z0 - ez - nz];
    S.quad(a, b, c, d, [0, 1, 0], COPPER_DARK);
    E.extra = CH.CABLE;
    E.extra2 = d0;
    const i0 = E.v(a[0], y + 0.002, a[2], 0, 1, 0, P.gCable);
    E.extra2 = d1;
    E.v(b[0], y + 0.002, b[2], 0, 1, 0, P.gCable);
    E.v(c[0], y + 0.002, c[2], 0, 1, 0, P.gCable);
    E.extra2 = d0;
    E.v(d[0], y + 0.002, d[2], 0, 1, 0, P.gCable);
    E.q(i0, i0 + 1, i0 + 2, i0 + 3);
    E.extra2 = 0;
    min = Math.min(min, d0); max = Math.max(max, d1);
  };
  for (const line of map.power.floor) {
    let total = 0;
    for (let i = 0; i + 1 < line.length; i++) total += Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
    let d = -total;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1];
      const l = Math.hypot(bx - ax, bz - az), horiz = Math.abs(bx - ax) > Math.abs(bz - az);
      const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      S.box(cx, 0.004, cz, horiz ? l + 0.26 : 0.26, 0.008, horiz ? 0.26 : l + 0.26, P.black, { bevel: 0 });
      strip(ax, az, bx, bz, 0.012, 0.1, d, d + l);
      // cover plates with gaps between them, so the line shows
      const n = Math.max(1, Math.round(l / 0.5));
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n, px = ax + (bx - ax) * f, pz = az + (bz - az) * f;
        S.box(px, 0.02, pz, horiz ? 0.2 : 0.36, 0.04, horiz ? 0.36 : 0.2, tone(P.steel, 0.9 + hash2(k, i, 91) * 0.2));
      }
      d += l;
    }
  }
  const yT = WALL_H + 0.045;
  for (const [ax, ay, bx, by, d] of map.power.tray) {
    const x0 = ax + 0.5, z0 = ay + 0.5, x1 = bx + 0.5, z1 = by + 0.5, horiz = ay === by;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    S.box(cx, yT, cz, horiz ? 1.3 : 0.3, 0.06, horiz ? 0.3 : 1.3, P.steelD, { bevel: 0.015 });
    for (const s of [-1, 1]) S.box(cx + (horiz ? 0 : s * 0.13), yT + 0.045, cz + (horiz ? s * 0.13 : 0), horiz ? 1.3 : 0.045, 0.045, horiz ? 0.045 : 1.3, P.steel, { bevel: 0.012 });
    S.box(cx, yT + 0.05, cz, horiz ? 0.09 : 0.34, 0.04, horiz ? 0.34 : 0.09, P.steelL, { bevel: 0.012 });
    strip(x0, z0, x1, z1, yT + 0.034, 0.11, d, d + 1);
    // a lintel carries the tray across doors
    for (const [tx, ty] of [[ax, ay], [bx, by]]) if (isDoor(map.rows, tx, ty)) S.box(tx + 0.5, WALL_H - 0.05, ty + 0.5, horiz ? 1 : 0.36, 0.12, horiz ? 0.36 : 1, P.steelD);
  }
  info.cable = { min, max };
}
