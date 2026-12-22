/**
 * The room light, baked on the CPU when a wall changes (never per frame): which share of each zone's light reaches a
 * place, and from where. A zone is a group of light strips that the lever switches together (deck.ts).
 *
 *   zoneA, zoneB  4 texels per tile, one channel per zone: the square root of its light there
 *   dir           8 texels per tile: rg = the way to the lamps, b = how far inside the hull, a = light of the heart
 *
 * Per frame only the colours of the zones change, so switching a room or dimming it costs nothing.
 */
import * as THREE from 'three';
import { castRay, type Grid } from '../rays';
import { shared, ZONES } from './gl/lit';
import { HEART } from './tiers';

export const MARGIN = 5;
const LAMP_PX = 4;
const DIR_PX = 8;
/** The spill lights the ground, the ruts and the rocks beside the lit home; it is gone before the margin ends. */
const SPILL = 1.2;
const SPILL_REACH = 4.7;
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
  deck: { x: number; y: number; size: number };
  /** Stops light: walls that stand, shut or open doors. */
  grid: Grid;
  /** A wall or a door stands here, or its wreck lies here. */
  structure: (x: number, y: number) => 'stands' | 'wreck' | null;
  strips: readonly Strip[];
  heart: { x: number; y: number };
  /** Square pillars around the heart: middle and half width. */
  pillars: readonly { x: number; z: number; half: number }[];
}

function texture(data: Uint8Array, n: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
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

  bake(plan: LightPlan): void {
    const { deck, grid, strips } = plan;
    const n = deck.size + 2 * MARGIN;
    const x0 = deck.x - MARGIN;
    const z0 = deck.y - MARGIN;
    const N = n * LAMP_PX;
    const a = new Uint8Array(N * N * 4);
    const b = new Uint8Array(N * N * 4);
    const light = new Float32Array(N * N * ZONES);
    const dirs = new Float32Array(N * N * 2);
    const inDeck = (x: number, y: number): boolean => x >= deck.x && y >= deck.y && x < deck.x + deck.size && y < deck.y + deck.size;
    const clear = (l: Strip, px: number, pz: number, d: number): boolean => castRay(grid, l.x, l.z, (px - l.x) / d, (pz - l.z) / d, d) >= d - 1e-6;
    let sum = 0;
    let count = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const px = x0 + (i + 0.5) / LAMP_PX;
        const pz = z0 + (j + 0.5) / LAMP_PX;
        const tx = Math.floor(px);
        const tz = Math.floor(pz);
        const k = (j * N + i) * ZONES;
        const out = !inDeck(tx, tz);
        const stands = out ? null : plan.structure(tx, tz);
        let dx = 0;
        let dy = 0;
        let dz = 0;
        if (out) {
          // A little of the rooms' light spills over the wall tops, in the colour of the strips behind that wall.
          const qx = Math.max(deck.x, Math.min(px, deck.x + deck.size));
          const qz = Math.max(deck.y, Math.min(pz, deck.y + deck.size));
          const near = Math.hypot(qx - px, qz - pz);
          if (near >= SPILL_REACH) continue;
          let all = 0;
          for (const l of strips) all += 1 / ((l.x - px) ** 2 + (l.z - pz) ** 2) ** 2;
          const e = SPILL * (1 - near / SPILL_REACH) ** 3;
          for (const l of strips) light[k + l.zone] = (light[k + l.zone] as number) + e / ((l.x - px) ** 2 + (l.z - pz) ** 2) ** 2 / all;
          // A wreck lets the light out at floor level: a pool of it lies on the ground before the hole.
          let leak = 0;
          for (let y = tz - 4; y <= tz + 4; y++) for (let x = tx - 4; x <= tx + 4; x++) if (inDeck(x, y) && plan.structure(x, y) === 'wreck') leak = Math.max(leak, 1 - Math.hypot(x + 0.5 - px, y + 0.5 - pz) / 4.2);
          if (leak > 0) for (let z = 0; z < ZONES; z++) light[k + z] = (light[k + z] as number) * (1 + 5 * leak * leak);
          const l = near || 1;
          dx = ((qx - px) / l) * 0.75;
          dz = ((qz - pz) / l) * 0.75;
          dy = 0.66;
        } else {
          for (const l of strips) {
            const ax = l.x - px;
            const az = l.z - pz;
            const d = Math.hypot(ax, az);
            if (d > (stands ? 2 : 7)) continue;
            let w = fall(d);
            // Wall tops catch a little from both sides; round a corner comes only bounced light.
            if (stands) w *= WALL_TOP;
            else if (d > 0.01 && !clear(l, px, pz, d)) w *= 0.28;
            light[k + l.zone] = (light[k + l.zone] as number) + w;
            const long = Math.hypot(ax, LAMP_H, az);
            dx += (w * ax) / long;
            dy += (w * LAMP_H) / long;
            dz += (w * az) / long;
          }
          if (!stands) {
            for (let z = 0; z < ZONES; z++) sum += light[k + z] as number;
            count++;
          }
        }
        const l = Math.hypot(dx, dy, dz) || 1;
        dirs[(j * N + i) * 2] = dx / l;
        dirs[(j * N + i) * 2 + 1] = dz / l;
      }
    }
    const gain = sum > 0 ? (ROOM_MEAN * count) / sum : 1;
    for (let t = 0; t < N * N; t++) {
      const px = x0 + ((t % N) + 0.5) / LAMP_PX;
      const pz = z0 + (Math.floor(t / N) + 0.5) / LAMP_PX;
      const g = inDeck(Math.floor(px), Math.floor(pz)) ? gain : 1;
      for (let z = 0; z < 4; z++) {
        a[t * 4 + z] = root((light[t * ZONES + z] as number) * g);
        b[t * 4 + z] = root((light[t * ZONES + 4 + z] as number) * g);
      }
    }

    const D = n * DIR_PX;
    const dir = new Uint8Array(D * D * 4);
    const inside = new Float32Array(D * D);
    const h = plan.heart;
    const from = Array.from({ length: 6 }, (_, i) => [h.x + Math.cos(i * 1.047 + 0.3) * 0.5, h.y + Math.sin(i * 1.047 + 0.3) * 0.5] as const);
    for (let j = 0; j < D; j++) {
      for (let i = 0; i < D; i++) {
        const px = x0 + (i + 0.5) / DIR_PX;
        const pz = z0 + (j + 0.5) / DIR_PX;
        const tx = Math.floor(px);
        const tz = Math.floor(pz);
        const k = j * D + i;
        const t = Math.floor((j * LAMP_PX) / DIR_PX) * N + Math.floor((i * LAMP_PX) / DIR_PX);
        dir[k * 4] = Math.round(255 * ((dirs[t * 2] as number) * 0.5 + 0.5));
        dir[k * 4 + 1] = Math.round(255 * ((dirs[t * 2 + 1] as number) * 0.5 + 0.5));
        if (!inDeck(tx, tz)) continue;
        const stands = plan.structure(tx, tz) === 'stands';
        if (stands) {
          let open = 0;
          for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (inDeck(tx + x, tz + y)) open++;
          inside[k] = open / 9;
        } else inside[k] = 1;
        // The heart: one strong light, low in the hall; the walls and its own pillars throw long shadows.
        const ax = h.x - px;
        const az = h.y - pz;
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
    for (let j = 0; j < D; j++) {
      for (let i = 0; i < D; i++) {
        let s = 0;
        for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s += inside[Math.max(0, Math.min(D - 1, j + y)) * D + Math.max(0, Math.min(D - 1, i + x))] as number;
        dir[(j * D + i) * 4 + 2] = Math.round((255 * s) / 9);
      }
    }
    this.dispose();
    const made = [texture(a, N), texture(b, N), texture(dir, D)] as const;
    this.textures = [...made];
    [shared.uZoneA.value, shared.uZoneB.value, shared.uZoneDir.value] = made;
    shared.uMapRect.value.set(x0, z0, 1 / n, 1 / n);
    shared.uHeart.value.set(h.x, HEART.height, h.y);
  }

  dispose(): void {
    for (const t of this.textures) t.dispose();
    this.textures = [];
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
