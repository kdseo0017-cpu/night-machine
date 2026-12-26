/**
 * The room light, baked on the CPU when a wall changes: which share of each zone's light reaches a place, and from where.
 * That takes too long for one picture, so it is done row by row over several, and the old light stays until the new one
 * is ready. A zone is a group of light strips that the lever switches together (deck.ts).
 *
 *   zoneA, zoneB  4 texels per tile, one channel per zone: the square root of its light there
 *   dir           8 texels per tile: rg = the way to the lamps, b = how far inside the hull, a = light of the heart
 *
 * Per frame only the colours of the zones change, so switching a room or dimming it costs nothing.
 */
import * as THREE from 'three';
import { castRay, type Grid } from '../rays';
import { shared, ZONES } from './gl/lit';
import { SIDES, type Hull } from './hull';
import { smoothstep } from './noise';
import { HEART } from './tiers';

export const MARGIN = 5;
const LAMP_PX = 4;
const DIR_PX = 8;
/** The spill lights the ground, the ruts and the rocks beside the lit home; it is gone before the margin ends. */
const SPILL = 1.2;
const SPILL_REACH = 4.7;
/** So far from a hole in the wall lies its pool of light, and so far from a strip its light. */
const LEAK_REACH = 4.2;
const STRIP_REACH = 7;
const LAMP_REACH = 1.25;
const LAMP_H = 0.85;
/** Mean light on a floor, whatever the size of the rooms. */
const ROOM_MEAN = 0.42;
const WALL_TOP = 0.55;
const HEART_REACH = 2.5;
const HEART_HALF = 10;

export interface Strip {
  x: number;
  z: number;
  zone: number;
}

export interface LightPlan {
  hull: Hull;
  /** Stops light: walls that stand, shut or open doors. */
  grid: Grid;
  /** A wall or a door stands here, or its wreck lies here. */
  structure: (x: number, y: number) => 'stands' | 'wreck' | null;
  /** Of every tile of the box how much of a room it is, by `rooms`. */
  rooms: Float32Array;
  strips: readonly Strip[];
  /** The small lamps at the edge of a deck without walls. */
  edge: readonly Strip[];
  heart: { x: number; y: number };
  /** Square pillars around the heart: middle and half width. */
  pillars: readonly { x: number; z: number; half: number }[];
}

/**
 * How much of a room a tile of the deck is, by the share of the ways out of it that end at a wall: none below the first
 * number, a whole room from the second one on. A bare deck lies under the sky and has no room light of its own; the
 * little it keeps of its neighbours' (`bare`) shows by night where the deck ends and what lies on it.
 * [Claude, for testing]
 */
const ROOM = { rays: 24, from: 0.5, to: 0.78, bare: 0.2, faint: 0.035 };
/** Such a lamp close by, and how fast its light falls off, in tiles: one can tell the goods apart, and it is still night there. [Claude, for testing] */
const EDGE = { k: 0.16, reach: 1.5, far: 6 };

/** 0-1 for every tile of the box around the deck, row by row; what stands there takes the most of its neighbours. */
export function rooms({ hull, grid, structure }: Pick<LightPlan, 'hull' | 'grid' | 'structure'>): Float32Array {
  const { box, has } = hull;
  const out = new Float32Array(box.w * box.h);
  const far = box.w + box.h;
  const stands = (x: number, y: number): boolean => structure(x, y) === 'stands';
  const each = (visit: (x: number, y: number, i: number) => void): void => {
    for (let i = 0; i < out.length; i++) {
      const x = box.x + (i % box.w);
      const y = box.y + Math.floor(i / box.w);
      if (has(x, y)) visit(x, y, i);
    }
  };
  each((x, y, i) => {
    if (stands(x, y)) return;
    let shut = 0;
    for (let r = 0; r < ROOM.rays; r++) {
      const a = ((r + 0.5) * 2 * Math.PI) / ROOM.rays;
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      // The ray ends in the tile that stops it, or where the map does.
      const r1 = castRay(grid, x + 0.5, y + 0.5, dx, dy, far) - 1e-3;
      if (grid.blocks[Math.floor(y + 0.5 + dy * r1) * grid.width + Math.floor(x + 0.5 + dx * r1)] === 1) shut++;
    }
    out[i] = smoothstep(ROOM.from, ROOM.to, shut / ROOM.rays);
  });
  each((x, y, i) => {
    if (!stands(x, y)) return;
    let most = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (has(x + dx, y + dy) && !stands(x + dx, y + dy)) most = Math.max(most, out[i + dy * box.w + dx] as number);
    out[i] = most;
  });
  return out;
}

function texture(data: Uint8Array, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

const fall = (d: number): number => 1 / (1 + (d / LAMP_REACH) * (d / LAMP_REACH));
const root = (v: number): number => Math.round(255 * Math.sqrt(Math.min(1, v)));

export class LightMaps {
  private textures: THREE.DataTexture[] = [];

  private last = '';
  private box = '';
  private work: Generator<void, void> | null = null;
  /** What the deck has become while the light under way was worked out. */
  private next: LightPlan | null = null;

  /** Begins the light of this plan. A deck of another shape has it at once: the old light does not reach its new part. */
  bake(plan: LightPlan): void {
    const { hull, strips, structure, heart: h } = plan;
    const { box } = hull;
    const shape = `${box.x},${box.y},${h.x},${h.y},${hull.parts.map((p) => `${p.x},${p.y}`).join(';')}`;
    // Most of what is built or moved on the deck stops no light.
    let key = shape;
    for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) key += structure(x, y)?.[0] ?? '-';
    for (const l of [...strips, ...plan.edge]) key += l.zone;
    if (key === this.last) return;
    this.last = key;
    if (shape !== this.box) {
      this.work = this.rows(plan);
      this.next = null;
      this.go(Infinity);
    } else if (this.work) this.next = plan;
    else this.work = this.rows(plan);
    this.box = shape;
  }

  /** Goes on with it for so many milliseconds. */
  go(ms: number): void {
    const end = performance.now() + ms;
    while (this.work && performance.now() < end) {
      if (!this.work.next().done) continue;
      this.work = this.next && this.rows(this.next);
      this.next = null;
    }
  }

  private *rows(plan: LightPlan): Generator<void, void> {
    const { hull, grid, strips, structure, heart: h } = plan;
    const { box, has } = hull;
    const nx = box.w + 2 * MARGIN;
    const ny = box.h + 2 * MARGIN;
    const x0 = box.x - MARGIN;
    const z0 = box.y - MARGIN;
    const at = plan.rooms;
    const room = (x: number, y: number): number => (has(x, y) ? (at[(y - box.y) * box.w + x - box.x] as number) : 0);
    const stood = (x: number, y: number): boolean => structure(x, y) === 'stands';
    // Between the middles of two tiles of floor it changes evenly; a wall or the end of the deck cuts it off.
    const roomAt = (px: number, pz: number, tx: number, tz: number): number => {
      const own = room(tx, tz);
      const ox = px - 0.5 - tx;
      const oz = pz - 0.5 - tz;
      const sx = ox < 0 ? -1 : 1;
      const sz = oz < 0 ? -1 : 1;
      const of = (x: number, y: number): number => (has(x, y) && !stood(x, y) ? room(x, y) : own);
      const fx = Math.abs(ox);
      const fz = Math.abs(oz);
      return (own * (1 - fx) + of(tx + sx, tz) * fx) * (1 - fz) + (of(tx, tz + sz) * (1 - fx) + of(tx + sx, tz + sz) * fx) * fz;
    };
    // The tiles whose light shows outside, and those of them that let it out at floor level.
    const lit: { x: number; y: number }[] = [];
    const holes: { x: number; y: number; k: number }[] = [];
    for (let y = box.y; y < box.y + box.h; y++) {
      for (let x = box.x; x < box.x + box.w; x++) {
        if (room(x, y) < 0.5) continue;
        const rim = SIDES.some(([dx, dy]) => room(x + dx, y + dy) < 0.5);
        if (rim) lit.push({ x, y });
        if (rim && !stood(x, y)) holes.push({ x, y, k: room(x, y) });
      }
    }

    const W = nx * LAMP_PX;
    const H = ny * LAMP_PX;
    const a = new Uint8Array(W * H * 4);
    const b = new Uint8Array(W * H * 4);
    /** The light of a room, and what of it shows outside. */
    const light = new Float32Array(W * H * ZONES);
    const out = new Float32Array(W * H * ZONES);
    const dirs = new Float32Array(W * H * 2);
    const clear = (l: Strip, px: number, pz: number, d: number): boolean => castRay(grid, l.x, l.z, (px - l.x) / d, (pz - l.z) / d, d) >= d - 1e-6;
    const [stripX, stripZ, zones] = [Float64Array.from(strips, (l) => l.x), Float64Array.from(strips, (l) => l.z), Uint8Array.from(strips, (l) => l.zone)];
    const away = new Float64Array(strips.length);
    let sum = 0;
    let count = 0;
    for (let j = 0; j < H; j++) {
      yield;
      const pz = z0 + (j + 0.5) / LAMP_PX;
      // Only what can reach this row at all is asked in each of its places.
      const litNear = lit.filter((t) => t.y - pz < SPILL_REACH && pz - t.y - 1 < SPILL_REACH);
      const holesNear = holes.filter((t) => Math.abs(t.y + 0.5 - pz) < LEAK_REACH);
      const stripsNear = strips.filter((l) => Math.abs(l.z - pz) <= STRIP_REACH);
      for (let i = 0; i < W; i++) {
        const px = x0 + (i + 0.5) / LAMP_PX;
        const tx = Math.floor(px);
        const tz = Math.floor(pz);
        const k = (j * W + i) * ZONES;
        const deck = has(tx, tz);
        const stands = deck && stood(tx, tz);
        const within = !deck ? 0 : stands ? 1 : roomAt(px, pz, tx, tz);
        let dx = 0;
        let dy = 0;
        let dz = 0;
        if (within < 1 && strips.length > 0) {
          // Most of the map lies too far from any lit tile, and nobody asks there.
          let all = 0;
          /** Shares light out among the strips: the nearest give the most. */
          const share = (e: number): void => {
            if (all === 0) {
              for (let n = 0; n < strips.length; n++) {
                const [ax, az] = [stripX[n]! - px, stripZ[n]! - pz];
                all += 1 / (away[n] = (ax * ax + az * az) ** 2);
              }
            }
            for (let n = 0; n < strips.length; n++) out[k + zones[n]!] = out[k + zones[n]!]! + e / away[n]! / all;
          };
          if (deck) share(ROOM.faint * (1 - within));
          // A little of the rooms' light spills over the wall tops, in the colour of the strips behind that wall.
          let near = SPILL_REACH;
          let qx = px;
          let qz = pz;
          for (const t of litNear) {
            const cx = Math.max(t.x, Math.min(px, t.x + 1));
            const cz = Math.max(t.y, Math.min(pz, t.y + 1));
            if (Math.abs(cx - px) >= near || Math.abs(cz - pz) >= near) continue;
            const d = Math.hypot(cx - px, cz - pz);
            if (d < near) {
              near = d;
              qx = cx;
              qz = cz;
            }
          }
          if (near < SPILL_REACH) {
            // A hole in the wall lets the light out at floor level: a pool of it lies on the ground before the hole.
            let leak = 0;
            for (const t of holesNear) {
              if (Math.abs(t.x + 0.5 - px) >= LEAK_REACH) continue;
              leak = Math.max(leak, t.k * (1 - Math.hypot(t.x + 0.5 - px, t.y + 0.5 - pz) / LEAK_REACH));
            }
            const e = SPILL * (1 - near / SPILL_REACH) ** 3 * (1 + 5 * leak * leak) * (1 - within);
            share(e);
            const l = near || 1;
            dx = ((qx - px) / l) * 0.75 * (1 - within);
            dz = ((qz - pz) / l) * 0.75 * (1 - within);
            dy = 0.66 * (1 - within);
          }
        }
        if (deck && within < 1) {
          for (const l of plan.edge) {
            const ax = l.x - px;
            const az = l.z - pz;
            const d = Math.hypot(ax, az);
            if (d > EDGE.far || !clear(l, px, pz, d || 1)) continue;
            const w = (EDGE.k * (1 - within) * (1 - (d / EDGE.far) ** 2)) / (1 + (d / EDGE.reach) ** 2);
            out[k + l.zone] = (out[k + l.zone] as number) + w;
            const long = Math.hypot(ax, LAMP_H, az);
            dx += (w * ax) / long;
            dy += (w * LAMP_H) / long;
            dz += (w * az) / long;
          }
        }
        if (deck) {
          const far = stands ? 2 : STRIP_REACH;
          for (const l of stripsNear) {
            const ax = l.x - px;
            const az = l.z - pz;
            if (Math.abs(ax) > far || Math.abs(az) > far) continue;
            const d = Math.hypot(ax, az);
            if (d > far) continue;
            let w = fall(d);
            // Wall tops catch a little from both sides; round a corner comes only bounced light.
            if (stands) w *= WALL_TOP;
            else if (d > 0.01 && !clear(l, px, pz, d)) w *= 0.28 * within;
            light[k + l.zone] = (light[k + l.zone] as number) + w;
            const long = Math.hypot(ax, LAMP_H, az);
            dx += (w * ax) / long;
            dy += (w * LAMP_H) / long;
            dz += (w * az) / long;
          }
          if (!stands) {
            for (let z = 0; z < ZONES; z++) sum += (light[k + z] as number) * within;
            count += within;
          }
        }
        const l = Math.hypot(dx, dy, dz) || 1;
        dirs[(j * W + i) * 2] = dx / l;
        dirs[(j * W + i) * 2 + 1] = dz / l;
      }
    }
    const gain = sum > 0 ? (ROOM_MEAN * count) / sum : 1;
    for (let t = 0; t < W * H; t++) {
      for (let z = 0; z < 4; z++) {
        a[t * 4 + z] = root((light[t * ZONES + z] as number) * gain + (out[t * ZONES + z] as number));
        b[t * 4 + z] = root((light[t * ZONES + 4 + z] as number) * gain + (out[t * ZONES + 4 + z] as number));
      }
    }

    const DW = nx * DIR_PX;
    const DH = ny * DIR_PX;
    const dir = new Uint8Array(DW * DH * 4);
    const inside = new Float32Array(DW * DH);
    const from = Array.from({ length: 6 }, (_, i) => [h.x + Math.cos(i * 1.047 + 0.3) * 0.5, h.y + Math.sin(i * 1.047 + 0.3) * 0.5] as const);
    for (let j = 0; j < DH; j++) {
      yield;
      for (let i = 0; i < DW; i++) {
        const px = x0 + (i + 0.5) / DIR_PX;
        const pz = z0 + (j + 0.5) / DIR_PX;
        const tx = Math.floor(px);
        const tz = Math.floor(pz);
        const k = j * DW + i;
        const t = Math.floor((j * LAMP_PX) / DIR_PX) * W + Math.floor((i * LAMP_PX) / DIR_PX);
        dir[k * 4] = Math.round(255 * ((dirs[t * 2] as number) * 0.5 + 0.5));
        dir[k * 4 + 1] = Math.round(255 * ((dirs[t * 2 + 1] as number) * 0.5 + 0.5));
        if (!has(tx, tz)) continue;
        const stands = stood(tx, tz);
        if (stands) {
          let open = 0;
          for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) open += room(tx + x, tz + y);
          inside[k] = open / 9;
        } else inside[k] = Math.max(ROOM.bare, roomAt(px, pz, tx, tz));
        // The heart: one strong light, low in the hall; the walls and its own pillars throw long shadows.
        const ax = h.x - px;
        const az = h.y - pz;
        if (Math.abs(ax) >= HEART_HALF || Math.abs(az) >= HEART_HALF) continue;
        const d = Math.hypot(ax, az);
        if (d >= HEART_HALF) continue;
        let seen = 0;
        if (Math.max(Math.abs(ax), Math.abs(az)) < 1.5) seen = 1;
        else {
          for (const [sx, sz] of from) {
            const far = Math.hypot(px - sx, pz - sz);
            if (castRay(grid, sx, sz, (px - sx) / far, (pz - sz) / far, far) < far - 1e-6) continue;
            if (!plan.pillars.some((p) => crosses(sx, sz, px, pz, p))) seen += 1 / from.length;
          }
        }
        if (stands) seen *= 0.4;
        const near = Math.max(0, d - 0.9);
        const win = 1 - (d / HEART_HALF) ** 2;
        dir[k * 4 + 3] = root((seen * win * win) / (1 + (near / HEART_REACH) ** 2));
      }
    }
    // Soften the inside mask, so that the hull's edge is no staircase.
    for (let j = 0; j < DH; j++) {
      for (let i = 0; i < DW; i++) {
        let s = 0;
        for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s += inside[Math.max(0, Math.min(DH - 1, j + y)) * DW + Math.max(0, Math.min(DW - 1, i + x))] as number;
        dir[(j * DW + i) * 4 + 2] = Math.round((255 * s) / 9);
      }
    }
    this.drop();
    const made = [texture(a, W, H), texture(b, W, H), texture(dir, DW, DH)] as const;
    this.textures = [...made];
    [shared.uZoneA.value, shared.uZoneB.value, shared.uZoneDir.value] = made;
    shared.uMapRect.value.set(x0, z0, 1 / nx, 1 / ny);
    shared.uHeart.value.set(h.x, HEART.height, h.y);
  }

  private drop(): void {
    for (const t of this.textures) t.dispose();
    this.textures = [];
  }

  dispose(): void {
    this.drop();
    this.work = this.next = null;
    this.last = this.box = '';
  }
}

/** Does the straight line from (ax, az) to (bx, bz) cross a square pillar? */
function crosses(ax: number, az: number, bx: number, bz: number, p: { x: number; z: number; half: number }): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [a, d, lo, hi] of [
    [ax, bx - ax, p.x - p.half, p.x + p.half],
    [az, bz - az, p.z - p.half, p.z + p.half],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (a < lo || a > hi) return false;
      continue;
    }
    const u0 = (lo - a) / d;
    const u1 = (hi - a) / d;
    t0 = Math.max(t0, Math.min(u0, u1));
    t1 = Math.min(t1, Math.max(u0, u1));
    if (t0 > t1) return false;
  }
  return true;
}
