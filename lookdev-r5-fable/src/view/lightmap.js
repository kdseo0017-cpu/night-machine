// The room light map. Baked on the CPU once per tile map (never per frame): three small textures that tell
// every surface how much lamp light reaches it and from where.
//
//   room  RGBA8, 8 texels per tile   r = light of the room's own strips, gb = direction to them, a = how far inside
//   id    RGBA8, 8 texels per tile   r, g = the two rooms a texel takes its light colour from, b = share of the
//                                    second (floors have one room; walls and doors blend the rooms they part;
//                                    a few tiles around the hull get a little spill over the wall tops)
//   gen   RGBA8, 12 texels per tile  light of the generator with the shadows of walls and pylons, gb = direction
//
// Per frame only a handful of uniforms change (colour and level per room, the generator colour), so switching
// a room from home light to emergency light, or dimming it, costs nothing.
import * as THREE from 'three';
import { tileAt, isWall, isDoor, isWallChar } from '../core/tiles.js';
import { shared, MAX_ROOM } from './lit.js';

const PX = 8, MARGIN = 5, GEN_PX = 12, GEN_HALF = 10;
// Round 5: the spill reaches farther, so that at night the ground, the ruts and the rocks sliding past the lit home
// show the machine moving. It has to be gone before the margin ends.
const SPILL = 1.2, SPILL_REACH = 4.7;
const LEAK = 1.0, LEAK_REACH = 4.2; // light through a breached wall tile
// Room light comes from the strips along the walls (world.js): every tile-long piece is one small source.
// The strips of a room are trimmed so that the floor of every room gets the same mean light, whatever its size.
const LAMP_REACH = 1.25, LAMP_H = 0.85, ROOM_MEAN = 0.42, WALL_TOP = 0.55;
const GEN_REACH = 2.5, GEN_H = 2.1;

function dataTexture(data, w, h, format, filter) {
  const t = new THREE.DataTexture(data, w, h, format, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = filter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export class LightMaps {
  constructor() {
    this.room = null;
    this.id = null;
    this.gen = null;
  }

  dispose() {
    for (const k of ['room', 'id', 'gen']) if (this[k]) { this[k].dispose(); this[k] = null; }
  }

  /** info: { roomIndex[y][x], lamps: [{ x, z, room }], gen: { x, z } | null, pylons: [{ x, z, r }] } */
  bake(map, info) {
    this.dispose();
    const { rows } = map;
    const W = (map.w + 2 * MARGIN) * PX, H = (map.h + 2 * MARGIN) * PX;
    const room = new Uint8Array(W * H * 4), id = new Uint8Array(W * H * 4), inside = new Float32Array(W * H);
    const blocks = (x, y) => isWall(rows, x, y) || isDoor(rows, x, y);
    const roomAt = (x, y) => (y >= 0 && y < map.h && x >= 0 && x < map.w ? info.roomIndex[y][x] : 0);
    /** Is the straight line from (ax, az) to (bx, bz) free of walls and doors? The end tile itself never blocks. */
    const clear = (ax, az, bx, bz) => {
      const ex = Math.floor(bx), ez = Math.floor(bz);
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2);
      for (let i = 1; i < n; i++) {
        const x = Math.floor(ax + ((bx - ax) * i) / n), z = Math.floor(az + ((bz - az) * i) / n);
        if ((x !== ex || z !== ez) && blocks(x, z)) return false;
      }
      return true;
    };
    const fall = (d) => 1 / (1 + (d / LAMP_REACH) * (d / LAMP_REACH));
    // how strong the strips of each room have to be: measured on four points of every floor tile
    const gain = new Float32Array(MAX_ROOM).fill(1), sum = new Float32Array(MAX_ROOM), cnt = new Float32Array(MAX_ROOM);
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      const own = info.roomIndex[y][x];
      if (!own) continue;
      for (const b of [0.25, 0.75]) for (const a of [0.25, 0.75]) {
        let e = 0;
        for (const L of info.lamps) {
          if (L.room !== own) continue;
          const d = Math.hypot(L.x - x - a, L.z - y - b);
          if (d <= 7) e += fall(d) * (clear(L.x, L.z, x + a, y + b) ? 1 : 0.28);
        }
        sum[own] += e; cnt[own]++;
      }
    }
    for (let q = 1; q < MAX_ROOM; q++) if (sum[q] > 0) gain[q] = (ROOM_MEAN * cnt[q]) / sum[q];
    const share = new Float32Array(MAX_ROOM);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const px = -MARGIN + (i + 0.5) / PX, pz = -MARGIN + (j + 0.5) / PX, tx = Math.floor(px), tz = Math.floor(pz);
      const c = tileAt(rows, tx, tz), k = j * W + i;
      // open deck that belongs to no room (a module without walls) is lit like the ground: full sky, and the
      // spill of the rooms next to it
      const out = c === ' ' || (c === '.' && !roomAt(tx, tz)), wall = !out && isWallChar(c), own = out ? 0 : roomAt(tx, tz);
      share.fill(0);
      if (own) share[own] = 1;
      else if (!out) {
        // walls, doors, rubble: they stand between rooms and take their light from both sides
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const rr = roomAt(tx + dx, tz + dz);
          if (!rr) continue;
          const qx = Math.max(tx + dx, Math.min(px, tx + dx + 1)), qz = Math.max(tz + dz, Math.min(pz, tz + dz + 1));
          const d = Math.hypot(qx - px, qz - pz) + 0.08;
          share[rr] = Math.max(share[rr], 1 / (d * d));
        }
      }
      inside[k] = 0;
      if (wall) { let open = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (tileAt(rows, tx + dx, tz + dz) !== ' ') open++; inside[k] = open / 9; } else if (!out) inside[k] = 1;
      // lamps
      let e = 0, dx = 0, dy = 0, dz = 0;
      if (out) {
        // outside the hull: a little of the rooms' light spills over the wall tops onto the tracks and the ground
        // close by, in the colour of the rooms behind that stretch of wall
        let near = 1e9, nx = 0, nz = 0, leak = 0;
        for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) {
          const ux = tx + a, uz = tz + b;
          const cc = tileAt(rows, ux, uz);
          if (cc === ' ' || (cc === '.' && !roomAt(ux, uz))) continue;
          // a breach lets the room's light out at floor level: a pool of it lies on the ground before the hole
          if (cc === '%') { const dc = Math.hypot(ux + 0.5 - px, uz + 0.5 - pz); leak = Math.max(leak, 1 - dc / LEAK_REACH); }
          const qx = Math.max(ux, Math.min(px, ux + 1)), qz = Math.max(uz, Math.min(pz, uz + 1)), d = Math.hypot(qx - px, qz - pz);
          if (d < near) { near = d; nx = qx - px; nz = qz - pz; }
          const rr = roomAt(ux, uz);
          if (rr) share[rr] = Math.max(share[rr], 1 / ((d + 0.3) * (d + 0.3)));
        }
        if (near < SPILL_REACH) {
          const win = 1 - near / SPILL_REACH, l = Math.hypot(nx, nz) || 1;
          e = SPILL * win * win * win; dx = (nx / l) * 0.75; dy = 0.66; dz = (nz / l) * 0.75;
        }
        if (leak > 0) e = Math.max(e, LEAK * leak * leak);
      }
      // a breached tile has no room of its own: like a wall top it takes the light of the strips next to it
      const gap = c === '%';
      if (!out) for (const L of info.lamps) {
        if (!wall && !gap && L.room !== own) continue;
        const ddx = L.x - px, ddz = L.z - pz, d = Math.hypot(ddx, ddz);
        if (d > (wall ? 1.6 : gap ? 2.2 : 7)) continue;
        let w = fall(d) * gain[L.room];
        if (wall) w *= WALL_TOP; // wall tops catch a little of the rooms on both sides
        else if (!clear(L.x, L.z, px, pz)) w *= 0.28; // round a corner: only bounced light
        const l = Math.hypot(ddx, LAMP_H, ddz);
        e += w; dx += (w * ddx) / l; dy += (w * LAMP_H) / l; dz += (w * ddz) / l;
      }
      // the two rooms that matter most here, and how much the second one counts
      let ra = 0, rb = 0;
      for (let q = 1; q < MAX_ROOM; q++) { if (share[q] > share[ra] || !ra && share[q] > 0) { rb = ra; ra = q; } else if (share[q] > 0 && (!rb || share[q] > share[rb])) rb = q; }
      id[k * 4] = ra;
      id[k * 4 + 1] = rb || ra;
      id[k * 4 + 2] = rb ? Math.round((255 * share[rb]) / (share[ra] + share[rb])) : 0;
      id[k * 4 + 3] = 255;
      const l = Math.hypot(dx, dy, dz) || 1;
      room[k * 4] = Math.round(255 * Math.sqrt(Math.min(1, e))); // square root: keeps the faint end smooth in 8 bits
      room[k * 4 + 1] = Math.round(255 * ((dx / l) * 0.5 + 0.5));
      room[k * 4 + 2] = Math.round(255 * ((dz / l) * 0.5 + 0.5));
    }
    // soften the inside mask so the hull edge is not a staircase of texels
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let s = 0, n = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const x = i + a, y = j + b;
        if (x < 0 || y < 0 || x >= W || y >= H) { n++; continue; }
        s += inside[y * W + x]; n++;
      }
      room[(j * W + i) * 4 + 3] = Math.round((255 * s) / n);
    }
    this.room = dataTexture(room, W, H, THREE.RGBAFormat, THREE.LinearFilter);
    this.id = dataTexture(id, W, H, THREE.RGBAFormat, THREE.NearestFilter);
    shared.uRoomMap.value = this.room;
    shared.uRoomId.value = this.id;
    shared.uMapRect.value.set(-MARGIN, -MARGIN, 1 / (map.w + 2 * MARGIN), 1 / (map.h + 2 * MARGIN));

    // ---- the generator: one strong light low in the hall; walls and its own pylons throw long shadows
    const g = info.gen;
    if (!g) {
      this.gen = dataTexture(new Uint8Array([0, 128, 128, 255]), 1, 1, THREE.RGBAFormat, THREE.LinearFilter);
      shared.uGenMap.value = this.gen;
      shared.uGenRect.value.set(0, 0, 1, 1);
      return;
    }
    const N = GEN_HALF * 2 * GEN_PX, gen = new Uint8Array(N * N * 4);
    const x0 = g.x - GEN_HALF, z0 = g.z - GEN_HALF;
    const src = [];
    for (let i = 0; i < 6; i++) src.push([g.x + Math.cos(i * 1.047 + 0.3) * 0.5, g.z + Math.sin(i * 1.047 + 0.3) * 0.5]);
    const hitsPylon = (ax, az, bx, bz) => {
      for (const p of info.pylons) {
        // segment against a square (slab test)
        let t0 = 0, t1 = 1, ok = true;
        for (const [a, d, lo, hi] of [[ax, bx - ax, p.x - p.r, p.x + p.r], [az, bz - az, p.z - p.r, p.z + p.r]]) {
          if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) { ok = false; break; } continue; }
          let u0 = (lo - a) / d, u1 = (hi - a) / d;
          if (u0 > u1) { const s = u0; u0 = u1; u1 = s; }
          t0 = Math.max(t0, u0); t1 = Math.min(t1, u1);
          if (t0 > t1) { ok = false; break; }
        }
        if (ok) return true;
      }
      return false;
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const px = x0 + (i + 0.5) / GEN_PX, pz = z0 + (j + 0.5) / GEN_PX, k = (j * N + i) * 4;
      const ddx = g.x - px, ddz = g.z - pz, d = Math.hypot(ddx, ddz);
      gen[k + 1] = gen[k + 2] = 128;
      const c = tileAt(rows, Math.floor(px), Math.floor(pz));
      if (c === ' ' || d > GEN_HALF) continue;
      let vis = 0;
      const own = Math.abs(ddx) < 1.5 && Math.abs(ddz) < 1.5;
      if (own) vis = 1;
      else for (const s of src) if (clear(s[0], s[1], px, pz) && !hitsPylon(s[0], s[1], px, pz)) vis += 1 / src.length;
      if (isWallChar(c)) vis *= 0.4;
      const dd = Math.max(0, d - 0.9), win = 1 - (d / GEN_HALF) * (d / GEN_HALF);
      const e = (vis * win * win) / (1 + (dd / GEN_REACH) * (dd / GEN_REACH));
      const l = Math.hypot(ddx, GEN_H, ddz);
      gen[k] = Math.round(255 * Math.sqrt(Math.min(1, e)));
      gen[k + 1] = Math.round(255 * ((ddx / l) * 0.5 + 0.5));
      gen[k + 2] = Math.round(255 * ((ddz / l) * 0.5 + 0.5));
    }
    this.gen = dataTexture(gen, N, N, THREE.RGBAFormat, THREE.LinearFilter);
    shared.uGenMap.value = this.gen;
    shared.uGenRect.value.set(x0, z0, 1 / (GEN_HALF * 2), 1 / (GEN_HALF * 2));
  }
}
