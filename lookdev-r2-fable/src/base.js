// Builds the machine from a tile map: deck, floors, walls, doors, tracks, furniture and facilities.
import { FLOOR, atlasRect } from './tex.js';
import { lin, rng } from './prim.js';

export const WALL_H = 1.0;
const FLOOR_Y = 0.02;

const ROOM_FLOOR = { bedroom: FLOOR.woodA, lever: FLOOR.lever, med: FLOOR.med, corridor: FLOOR.corridor, field: FLOOR.field, hall: FLOOR.hall, supply: FLOOR.supply, kitchen: FLOOR.kitchen, storage: FLOOR.storage, deck: FLOOR.deck };

function floorTile(ctx, idx, x, z, tint) {
  const bt = ctx.batch('floor');
  const [u0, v0, u1, v1] = atlasRect(idx);
  const P = [[x, z + 1, u0, v0], [x + 1, z + 1, u1, v0], [x + 1, z, u1, v1], [x, z, u0, v1]];
  for (const i of [0, 1, 2, 0, 2, 3]) {
    bt.pos.push(P[i][0], FLOOR_Y, P[i][1]);
    bt.uv.push(P[i][2], P[i][3]);
    bt.col.push(tint, tint, tint);
  }
}

/** A flat ribbon along a list of [x,z] points (power lines, pipes). */
export function strip(ctx, batch, col, pts, y, width, h = 0.04) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    ctx.box(batch, col, width, h, len + width, (ax + bx) / 2, y, (az + bz) / 2, 0, Math.atan2(bx - ax, bz - az), 0);
  }
}

/** A thin box between two 3D points (limbs, barrels, lever arms). */
export function limb(ctx, batch, col, a, b, thick) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  const ry = Math.atan2(dx, dz);
  const rx = -Math.atan2(dy, Math.hypot(dx, dz));
  ctx.box(batch, col, thick, thick, len, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, rx, ry, 0);
}

/** Shortest routes along wall tops from a root wall tile to every turret tile; returns the set of tile-to-tile edges. */
function powerEdges(map, root) {
  const key = (x, y) => `${x},${y}`;
  const ok = (x, y) => map.isWall(x, y) || map.isDoor(x, y);
  const prev = new Map([[key(...root), null]]);
  const queue = [root];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), [x, y]);
      queue.push([nx, ny]);
    }
  }
  const edges = new Map();
  for (const t of [...map.find('T'), ...map.find('M')]) {
    let cur = [t.x, t.y];
    while (cur && prev.get(key(...cur))) {
      const p = prev.get(key(...cur));
      edges.set(`${key(...cur)}|${key(...p)}`, [cur, p]);
      cur = p;
    }
  }
  return [...edges.values()];
}

export function buildBase(ctx, map, st) {
  const r = rng(map.name === 'big' ? 11 : 23);
  const glowIf = (on, hexOn, mul, hexOff) => (on ? ['glow', lin(hexOn, mul)] : ['matte', lin(hexOff)]);

  // Hull under everything, a little wider than the walls.
  for (const c of map.cells) ctx.box('metal', lin('#2c2e31'), 1.34, 0.44, 1.34, c.x + 0.5, -0.22, c.y + 0.5);

  // Tracks on both sides.
  for (const t of map.tracks) {
    const w = t.x1 - t.x0, len = t.y1 - t.y0, cx = (t.x0 + t.x1) / 2, cz = (t.y0 + t.y1) / 2;
    ctx.box('matte', lin('#0e0e10'), w - 0.1, 0.66, len - 0.04, cx, -0.14, cz);
    const off = st.moving ? 0.19 : 0;
    for (let z = t.y0 + 0.22 + off; z < t.y1 - 0.15; z += 0.5) {
      const shade = r() < 0.5 ? '#4a4744' : '#423f3c';
      ctx.block('matte', lin(shade), w - 0.16, 0.14, 0.36, 0.07, cx, 0.24, z, 0);
    }
    for (const sx of [t.x0 + 0.05, t.x1 - 0.05]) ctx.box('matte', lin('#2c2d31'), 0.1, 0.2, len, sx, 0.2, cz);
  }

  // Floors.
  const brk = st.breach && map.breach ? map.breach : null;
  for (const c of map.cells) {
    const isBrk = brk && c.x === brk[0] && c.y === brk[1];
    if (map.isWall(c.x, c.y) && !isBrk) continue;
    let idx = ROOM_FLOOR[c.room] ?? FLOOR.deck;
    if (c.room === 'bedroom' && (c.x + c.y) % 2) idx = FLOOR.woodB;
    if (c.c === 'D') idx = FLOOR.door;
    if (c.c === 'L') idx = FLOOR.hazard;
    if (c.room === 'hall' && (c.x === 13 || c.x === 14) && (c.y === 15 || c.y === 16)) idx = FLOOR.corridor;
    floorTile(ctx, idx, c.x, c.y, 0.9 + r() * 0.2);
  }

  // Walls: one chamfered block per tile, so every tile reads as its own block.
  for (const c of map.cells) {
    if (!map.isWall(c.x, c.y)) continue;
    const cx = c.x + 0.5, cz = c.y + 0.5;
    if (brk && c.x === brk[0] && c.y === brk[1]) {
      // Wreck: passable rubble, lower than a step, spilling a little to both sides.
      for (let i = 0; i < 16; i++) {
        const s = 0.12 + r() * 0.2;
        const v = 0.2 + r() * 0.12;
        ctx.box('matte', [v, v * 0.97, v * 0.92], s, s * 0.7, s * (0.7 + r() * 0.6), cx + r.range(-0.75, 0.95), 0.04 + s * 0.3 + (r() < 0.3 ? 0.2 : 0), cz + r.range(-0.55, 0.55), r() * 0.6, r() * 3, r() * 0.6);
      }
      ctx.block('matte', lin('#3a3936'), 0.9, 0.18, 0.5, 0.12, cx - 0.02, 0.1, cz + 0.2, 0.3);
      ctx.block('matte', lin('#454340'), 0.5, 0.3, 0.4, 0.1, cx + 0.15, 0.15, cz - 0.25, -0.5);
      // broken stumps left at both ends of the gap
      ctx.block('wall', [0.3, 0.29, 0.275], 0.95, 0.55, 0.22, 0.06, cx, 0.27, cz - 0.42, 0.06);
      ctx.block('wall', [0.27, 0.26, 0.25], 0.6, 0.4, 0.2, 0.06, cx - 0.15, 0.2, cz + 0.43, -0.08);
      ctx.block('wall', [0.33, 0.32, 0.3], 0.3, 0.62, 0.18, 0.05, cx + 0.33, 0.31, cz + 0.44, 0.1);
      continue;
    }
    const v = 0.36 + r() * 0.09 + (r() < 0.15 ? -0.06 : 0);
    const col = [v, v * 0.975, v * 0.93];
    ctx.box('wall', col, 1.0, WALL_H - 0.08, 1.0, cx, (WALL_H - 0.08) / 2, cz);
    ctx.block('wall', col, 1.0, 0.08, 1.0, 0.09, cx, WALL_H - 0.04, cz, 0);
    ctx.block('wall', [v * 1.16, v * 1.13, v * 1.08], 0.7, 0.03, 0.7, 0.03, cx, WALL_H + 0.012, cz, 0);
  }

  // Doors: an amber steel panel set into the wall line.
  for (const c of map.find('D')) {
    const cx = c.x + 0.5, cz = c.y + 0.5;
    const alongX = map.isWall(c.x - 1, c.y) || map.isWall(c.x + 1, c.y);
    const ry = alongX ? 0 : Math.PI / 2;
    ctx.place(cx, 0, cz, ry, () => {
      ctx.block('metal', lin('#c98a2a'), 0.98, 0.82, 0.3, 0.04, 0, 0.41, 0, 0);
      ctx.box('metal', lin('#3b3125'), 0.1, 0.84, 0.34, -0.2, 0.42, 0);
      ctx.box('metal', lin('#3b3125'), 0.1, 0.84, 0.34, 0.2, 0.42, 0);
    });
  }

  // Firing steps: a 1x1 raised step with a yellow rim.
  for (const c of map.find('s')) {
    const cx = c.x + 0.5, cz = c.y + 0.5;
    ctx.block('metal', lin('#5d6266'), 0.92, 0.3, 0.92, 0.04, cx, 0.15, cz, 0);
    for (const [dx, dz, w, d] of [[0, -0.4, 0.84, 0.07], [0, 0.4, 0.84, 0.07], [-0.4, 0, 0.07, 0.84], [0.4, 0, 0.07, 0.84]]) ctx.box('matte', lin('#c9a227'), w, 0.02, d, cx + dx, 0.31, cz + dz);
  }

  furniture(ctx, map, st, r, glowIf);

  // Wall lamps: a post on the wall top, an arm, and a bulb hanging under the arm (so nothing shades the floor below it).
  for (const l of st.lamps || []) {
    const top = l.h + 0.12;
    limb(ctx, 'metal', lin('#2a2b2d'), [l.wx, WALL_H - 0.02, l.wz], [l.wx, top, l.wz], 0.06);
    limb(ctx, 'metal', lin('#2a2b2d'), [l.wx, top, l.wz], [l.x, top, l.z], 0.06);
    if (st.lightsOn) ctx.sph('glow', lin(l.bulb || '#ffd9a0', 2.6), 0.085, l.x, l.h, l.z);
    else ctx.sph('matte', lin('#4a4a4c'), 0.085, l.x, l.h, l.z);
  }

  // Power lines: generator -> wall tops -> turrets. Orange and glowing only while the lever is down.
  const lineCol = st.leverDown ? ['glow', lin('#ff5a0a', 1.7)] : ['metal', lin('#5a3a22')];
  for (const root of map.power || []) {
    strip(ctx, lineCol[0], lineCol[1], root.stub, st.leverDown ? 0.05 : 0.045, 0.1);
    if (root.wall) {
      const last = root.stub[root.stub.length - 1];
      strip(ctx, lineCol[0], lineCol[1], [[last[0], last[1]], [root.wall[0] + 0.5, root.wall[1] + 0.5]], WALL_H + 0.02, 0.1);
      for (const [a, b] of powerEdges(map, root.wall)) strip(ctx, lineCol[0], lineCol[1], [[a[0] + 0.5, a[1] + 0.5], [b[0] + 0.5, b[1] + 0.5]], WALL_H + 0.02, 0.1);
    }
  }
}

function furniture(ctx, map, st, r, glowIf) {
  const at = map.at;
  for (const c of map.cells) {
    const { x, y } = c;
    const cx = x + 0.5, cz = y + 0.5;
    switch (c.c) {
      case 'b': {
        if (at(x, y - 1) === 'b') break;
        const blanket = ['#9b3f33', '#4f7a4a', '#3f5f8a', '#b08a3a'][Math.floor(x / 2) % 4];
        ctx.box('matte', lin('#5a3b22'), 0.84, 0.3, 1.86, cx, 0.15, y + 1);
        ctx.box('matte', lin('#d8ccb0'), 0.72, 0.12, 1.66, cx, 0.36, y + 1);
        ctx.box('matte', lin(blanket), 0.76, 0.08, 1.02, cx, 0.44, y + 1.32);
        ctx.box('matte', lin('#f0eadc'), 0.5, 0.1, 0.34, cx, 0.46, y + 0.36);
        ctx.box('matte', lin('#4a2f1a'), 0.84, 0.5, 0.1, cx, 0.25, y + 0.08);
        break;
      }
      case 't': {
        if (at(x - 1, y) === 't') break;
        ctx.box('matte', lin('#96683a'), 1.76, 0.08, 0.82, x + 1, 0.5, cz);
        ctx.box('matte', lin('#5f3f22'), 1.5, 0.46, 0.5, x + 1, 0.23, cz);
        for (const dx of [0.45, 1.0, 1.55]) {
          ctx.cyl('matte', lin('#e8e2d2'), 0.13, 0.1, 0.03, 8, x + dx, 0.56, cz + (dx === 1.0 ? -0.15 : 0.12));
          if (!st.leverDown && dx !== 1.0) ctx.sph('matte', lin('#c97a3a'), 0.07, x + dx, 0.59, cz + 0.12, 1, 0.6, 1);
        }
        for (const [dx, dz] of [[0.5, -0.72], [1.5, -0.72], [0.5, 0.72], [1.5, 0.72]]) ctx.cyl('matte', lin('#6b4a2c'), 0.17, 0.17, 0.3, 8, x + dx, 0.15, cz + dz);
        break;
      }
      case 'k': {
        ctx.box('metal', lin('#6a7075'), 0.88, 0.6, 0.86, cx, 0.3, cz);
        ctx.box('metal', lin('#3a3e42'), 0.88, 0.75, 0.12, cx, 0.375, cz - 0.38);
        const hot = st.lightsOn;
        for (const dx of [-0.2, 0.2]) ctx.cyl(...glowIf(hot && dx < 0, '#ff6a1a', 2.2, '#1d1f21'), 0.14, 0.14, 0.03, 10, cx + dx, 0.615, cz + 0.08);
        ctx.cyl('metal', lin('#8a9096'), 0.15, 0.13, 0.16, 10, cx + 0.2, 0.7, cz + 0.08);
        ctx.cyl('matte', lin('#b5642c'), 0.12, 0.12, 0.02, 10, cx + 0.2, 0.775, cz + 0.08);
        break;
      }
      case 'w': {
        if (at(x - 1, y) === 'w') break;
        ctx.box('matte', lin('#7a5732'), 1.9, 0.1, 0.84, x + 1, 0.6, cz);
        ctx.box('matte', lin('#4d3a26'), 1.8, 0.55, 0.7, x + 1, 0.28, cz);
        ctx.box('metal', lin('#9a2f25'), 0.4, 0.16, 0.24, x + 0.45, 0.73, cz - 0.15);
        ctx.box('metal', lin('#70767c'), 0.2, 0.18, 0.2, x + 1.55, 0.74, cz + 0.15);
        ctx.box('metal', lin('#b9bec4'), 0.5, 0.03, 0.06, x + 1.0, 0.67, cz + 0.2, 0, 0.5, 0);
        ctx.box('matte', lin('#c9a227'), 0.3, 0.03, 0.2, x + 1.1, 0.67, cz - 0.2, 0, -0.3, 0);
        break;
      }
      case 'f': {
        ctx.box('metal', lin('#3c423f'), 1.0, 0.36, 0.82, cx, 0.18, cz);
        ctx.box('matte', lin('#2e2217'), 0.94, 0.04, 0.7, cx, 0.37, cz);
        for (let i = 0; i < 5; i++) {
          const g = r.pick(['#4f8f3a', '#6aaa48', '#3e7a33', '#7fbf55']);
          const px = cx + r.range(-0.36, 0.36), pz = cz + r.range(-0.24, 0.24);
          ctx.sph('matte', lin(g), 0.13 + r() * 0.06, px, 0.47 + r() * 0.06, pz, 1, 0.55, 1, r() * 3, 0);
        }
        if (at(x - 1, y) !== 'f') {
          let n = 0;
          while (at(x + n, y) === 'f') n++;
          const zz = y < 10 ? cz - 0.47 : cz + 0.47;
          ctx.box('metal', lin('#2d3130'), n, 0.5, 0.08, x + n / 2, 0.45, zz);
          ctx.box(...glowIf(st.lightsOn, '#e6ffd0', 2.4, '#555b55'), n - 0.3, 0.04, 0.07, x + n / 2, 0.72, zz + (y < 10 ? 0.06 : -0.06));
        }
        break;
      }
      case 'm': {
        if (at(x, y - 1) === 'm') break;
        ctx.box('metal', lin('#aab6be'), 0.84, 0.34, 1.86, cx, 0.17, y + 1);
        ctx.box('matte', lin('#e4ecf0'), 0.72, 0.1, 1.68, cx, 0.39, y + 1);
        ctx.box('matte', lin('#4f9fae'), 0.76, 0.07, 0.95, cx, 0.46, y + 1.36);
        ctx.box('matte', lin('#ffffff'), 0.48, 0.09, 0.32, cx, 0.47, y + 0.34);
        ctx.box('matte', lin('#c8362c'), 0.3, 0.02, 0.1, cx, 0.5, y + 1.4);
        ctx.box('matte', lin('#c8362c'), 0.1, 0.02, 0.3, cx, 0.5, y + 1.4);
        break;
      }
      case 'r': {
        if (at(x - 1, y) === 'r') break;
        ctx.box('metal', lin('#5a6772'), 1.92, 0.55, 0.8, x + 1, 0.275, cz - 0.05);
        ctx.box('metal', lin('#252c32'), 0.86, 0.5, 0.08, x + 0.55, 0.8, cz - 0.38);
        ctx.box(...glowIf(st.lightsOn, '#63d4ff', 2.0, '#17252d'), 0.74, 0.4, 0.03, x + 0.55, 0.8, cz - 0.33);
        ctx.box('matte', lin('#2b3238'), 0.6, 0.03, 0.2, x + 0.55, 0.57, cz + 0.12);
        ctx.cyl('metal', lin('#c8d0d6'), 0.07, 0.1, 0.3, 8, x + 1.45, 0.7, cz - 0.1);
        ctx.cyl(...glowIf(st.lightsOn, '#7dffb0', 1.6, '#3d5a48'), 0.05, 0.05, 0.14, 6, x + 1.7, 0.62, cz + 0.1);
        ctx.cyl('matte', lin('#394149'), 0.16, 0.16, 0.3, 8, x + 0.6, 0.15, cz + 0.75);
        break;
      }
      case 'x':
        crate(ctx, c, r, st, glowIf);
        break;
      case 'L':
        lever(ctx, cx, cz, st);
        break;
      case 'R': {
        if (at(x - 1, y) === 'R') break;
        rack(ctx, x, y, st);
        break;
      }
      case 'G': {
        if (at(x - 1, y) === 'G' || at(x, y - 1) === 'G') break;
        generator(ctx, x + 1.5, y + 1.5, st);
        break;
      }
      default:
    }
  }
}

function crate(ctx, c, r, st, glowIf) {
  const cx = c.x + 0.5, cz = c.y + 0.5;
  switch (c.room) {
    case 'lever': {
      ctx.box('metal', lin('#474d55'), 0.86, 0.7, 0.8, cx, 0.35, cz);
      ctx.box('metal', lin('#2c3138'), 0.7, 0.04, 0.5, cx, 0.72, cz);
      for (let i = 0; i < 3; i++) ctx.box(...glowIf(st.leverDown, ['#ff5a2a', '#ffb02a', '#ff5a2a'][i], 2.2, ['#3f6a48', '#6a6a3a', '#3f6a48'][i]), 0.1, 0.03, 0.1, cx - 0.2 + i * 0.2, 0.75, cz);
      break;
    }
    case 'med': {
      ctx.box('metal', lin('#d5dde2'), 0.84, 0.75, 0.8, cx, 0.375, cz);
      ctx.box('matte', lin('#c8362c'), 0.34, 0.02, 0.12, cx, 0.76, cz);
      ctx.box('matte', lin('#c8362c'), 0.12, 0.02, 0.34, cx, 0.76, cz);
      break;
    }
    case 'supply': {
      ctx.box('metal', lin('#3f474a'), 0.9, 0.8, 0.84, cx, 0.4, cz);
      const cols = ['#b5462f', '#c9a227', '#4f7f9a', '#7c8a4a'];
      for (let i = 0; i < 4; i++) ctx.box('matte', lin(cols[(i + c.x) % 4]), 0.32, 0.12, 0.3, cx - 0.2 + (i % 2) * 0.4, 0.86, cz - 0.19 + Math.floor(i / 2) * 0.38);
      break;
    }
    case 'kitchen': {
      if (c.y === 14) {
        ctx.box('matte', lin('#7b6a4d'), 0.98, 0.62, 0.84, cx, 0.31, cz);
        ctx.box('matte', lin('#b9aa8a'), 1.0, 0.05, 0.88, cx, 0.64, cz);
        ctx.cyl('matte', lin(['#b5462f', '#6f8f4a', '#d8ccb0'][c.x % 3]), 0.11, 0.11, 0.16, 8, cx - 0.15, 0.75, cz - 0.1);
        ctx.cyl('matte', lin('#8a6a3a'), 0.08, 0.08, 0.1, 8, cx + 0.2, 0.72, cz + 0.15);
      } else {
        ctx.sph('matte', lin(r.pick(['#a8925e', '#96824f'])), 0.36, cx, 0.2, cz, 1.05, 0.62, 1.0, r() * 3, 0);
        ctx.sph('matte', lin('#b39d68'), 0.24, cx + r.range(-0.1, 0.1), 0.45, cz + r.range(-0.1, 0.1), 1, 0.6, 1, r() * 3, 0);
      }
      break;
    }
    default: {
      // Storage: stacked crates.
      const col = r.pick(['#6a6f45', '#7d5a36', '#5a6048', '#8a6a3e']);
      const s = 0.8;
      ctx.box('matte', lin(col), s, 0.56, s, cx, 0.28, cz, 0, r.range(-0.06, 0.06), 0);
      ctx.box('matte', [0.02, 0.02, 0.018], s + 0.02, 0.03, 0.08, cx, 0.57, cz);
      ctx.box('matte', [0.02, 0.02, 0.018], 0.08, 0.03, s + 0.02, cx, 0.57, cz);
      if (r() < 0.6) ctx.box('matte', lin(r.pick(['#8a3a2c', '#7d5a36', '#59603c'])), 0.45, 0.36, 0.45, cx + r.range(-0.12, 0.12), 0.76, cz + r.range(-0.12, 0.12), 0, r() * 1.5, 0);
    }
  }
}

function lever(ctx, cx, cz, st) {
  const down = st.leverDown;
  ctx.block('metal', lin('#4b5158'), 0.78, 0.24, 0.78, 0.06, cx, 0.12, cz, 0);
  ctx.box('matte', lin('#0c0d0e'), 0.16, 0.02, 0.56, cx, 0.245, cz);
  const dir = down ? 1 : -1;
  const a = [cx, 0.24, cz + dir * 0.02];
  const b = [cx, 0.7, cz + dir * 0.62];
  limb(ctx, 'metal', lin('#d5d8dc'), a, b, 0.1);
  ctx.sph('glow', down ? lin('#ff2a1a', 2.2) : lin('#e8321e', 1.2), 0.17, b[0], b[1], b[2]);
  ctx.box('glow', down ? lin('#ff3a20', 2.5) : lin('#4dff7a', 1.8), 0.12, 0.03, 0.12, cx + 0.28, 0.25, cz - 0.28);
}

function rack(ctx, x0, y, st) {
  const cz = y + 0.5, cx = x0 + 2;
  ctx.box('metal', lin('#4a5863'), 3.94, 0.5, 0.86, cx, 0.25, cz);
  ctx.box('metal', lin('#39444d'), 3.94, 0.66, 0.1, cx, 0.33, cz - 0.4);
  for (let i = 0; i <= 4; i++) ctx.box('metal', lin('#2f383f'), 0.07, 0.78, 0.84, Math.min(Math.max(x0 + i, x0 + 0.035), x0 + 3.965), 0.39, cz);
  for (let i = 0; i < 4; i++) {
    const bx = x0 + i + 0.5;
    ctx.box('matte', lin('#1d2327'), 0.8, 0.02, 0.66, bx, 0.51, cz + 0.05);
    ctx.box('matte', lin('#c9a227'), 0.3, 0.02, 0.07, bx, 0.52, cz + 0.37);
    if (!st.gearOut || i >= st.gearOut) {
      // Combat gear waiting in its bay: helmet, folded uniform, rifle.
      ctx.sph('matte', lin('#5f6e3a'), 0.19, bx - 0.12, 0.62, cz - 0.08, 1.05, 0.7, 1.05);
      ctx.box('matte', lin('#55663a'), 0.3, 0.08, 0.3, bx + 0.2, 0.56, cz - 0.1);
      ctx.box('metal', lin('#1c1e20'), 0.62, 0.05, 0.07, bx, 0.56, cz + 0.22);
      ctx.box('matte', lin('#6b4a2c'), 0.18, 0.05, 0.09, bx - 0.24, 0.56, cz + 0.22);
    }
  }
}

function generator(ctx, cx, cz, st) {
  ctx.cyl('metal', lin('#3a2c26'), 1.4, 1.46, 0.22, 8, cx, 0.11, cz, 0, Math.PI / 8, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = cx + Math.sin(a) * 0.98, pz = cz + Math.cos(a) * 0.98;
    ctx.cyl('metal', lin(i % 2 ? '#a8602c' : '#96532a'), 0.3, 0.36, 0.6, 8, px, 0.5, pz, 0, a, 0);
    ctx.cyl('metal', lin('#5f3419'), 0.2, 0.24, 0.07, 8, px, 0.83, pz, 0, a, 0);
    ctx.box('metal', lin('#6b3a1d'), 0.14, 0.14, 0.5, cx + Math.sin(a) * 0.62, 0.6, cz + Math.cos(a) * 0.62, 0, a, 0);
  }
  ctx.cyl('metal', lin('#8a4c26'), 0.78, 0.84, 0.86, 12, cx, 0.6, cz);
  ctx.cyl('metal', lin('#4a2713'), 0.7, 0.76, 0.1, 12, cx, 1.06, cz);
  ctx.cyl('glow', lin('#ff7a1c', st.leverDown ? 4.2 : 3.0), 0.58, 0.58, 0.04, 16, cx, 1.1, cz);
  for (let i = -2; i <= 2; i++) {
    const w = Math.sqrt(Math.max(0.58 * 0.58 - (i * 0.2) ** 2, 0.01)) * 2;
    ctx.box('matte', lin('#1f0f07'), 0.075, 0.06, w + 0.08, cx + i * 0.2, 1.14, cz);
  }
  // Copper pipes to the nearest walls, and a small steam stack.
  const pipe = lin('#9a5a2a');
  strip(ctx, 'metal', pipe, [[cx - 1.0, cz - 1.0], [cx - 1.7, cz - 1.0], [cx - 1.7, cz - 2.4]], 0.14, 0.14, 0.14);
  strip(ctx, 'metal', pipe, [[cx + 1.0, cz + 1.0], [cx + 1.75, cz + 1.0], [cx + 1.75, cz + 1.9]], 0.14, 0.14, 0.14);
  ctx.cyl('metal', lin('#5a5046'), 0.13, 0.17, 0.7, 8, cx + 0.72, 0.9, cz - 0.72);
  ctx.cyl('matte', lin('#0d0b0a'), 0.1, 0.1, 0.02, 8, cx + 0.72, 1.26, cz - 0.72);
}

/** Invisible lids over every room, used only so daylight does not fill rooms in the day raid. */
export function buildRoofShade(ctx, map) {
  for (const c of map.cells) if (!map.isWall(c.x, c.y)) ctx.quad('roof', [0, 0, 0], 1.16, 1.16, c.x + 0.5, 0.94, c.y + 0.5, 0);
}
