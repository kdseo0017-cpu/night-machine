/**
 * What is under a pixel of the leaning picture. Every thing is a box as high as its shape; the line of sight comes down
 * over the ground from the lower edge of the screen, and what it meets first is what is seen there.
 */
import { mountAt } from '../../sim/battle/mounts';
import { turretSpot } from '../parts';
import { objectDef } from '../../sim/battle/derive';
import type { Board } from '../../sim/battle/battle';
import { hangsAt, hungOn } from '../../sim/battle/rig';
import type { Camera } from '../camera';
import type { Seen } from '../painter';
import type { Spot } from '../session';
import { GROUND_Y, RUBBLE_H } from './dims';
import { CREW, kitOf } from './kit';

/** How far round things on a wall, rocks and otters reach from their middle. */
const MOUNT_HALF = 0.42;
const ROCK_HALF = 0.46;
const OTTER_HALF = 0.36;

export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  bottom: number;
  top: number;
}

/**
 * How high the line of sight is where it meets the box, or -Infinity. The line passes over (x, ground + slope * height)
 * at each height, from above.
 */
export function meets(b: Box, x: number, ground: number, slope: number): number {
  if (x < b.x0 || x >= b.x1) return -Infinity;
  const enters = slope > 0 ? (b.z1 - ground) / slope : ground < b.z1 ? Infinity : -Infinity;
  const leaves = slope > 0 ? (b.z0 - ground) / slope : ground >= b.z0 ? -Infinity : Infinity;
  const at = Math.min(b.top, enters);
  return at >= Math.max(b.bottom, leaves) ? at : -Infinity;
}

/** The highest thing there is, for how far the line of sight has to be followed. */
const TOP = 2;

/** How high things stand on a tile of the map, from its floor up. */
export function boxesOn(board: Board, x: number, y: number): Box[] {
  const { d, map, b, cfg } = board;
  if (x < 0 || y < 0 || x >= d.width || y >= d.height) return [];
  const tile = y * d.width + x;
  const key = String(tile);
  const out: Box[] = [];
  const add = (half: number, bottom: number, top: number): void => {
    out.push({ x0: x + 0.5 - half, x1: x + 0.5 + half, z0: y + 0.5 - half, z1: y + 0.5 + half, bottom, top });
  };
  const base = map.base[key];
  let floor = d.deck[tile] === 1 ? 0 : GROUND_Y;
  if (base) {
    const high = base.wrecked ? RUBBLE_H : kitOf(base.def).height;
    add(0.5, 0, high);
    floor = high;
  }
  const mount = mountAt(board, tile);
  if (mount) {
    const { x: mx, y: my, size } = turretSpot(board, mount.tile);
    const half = size / 2 - (0.5 - MOUNT_HALF);
    // Only its share of this tile: the others are looked at by themselves.
    out.push({ x0: Math.max(x, mx - half), x1: Math.min(x + 1, mx + half), z0: Math.max(y, my - half), z1: Math.min(y + 1, my + half), bottom: floor, top: floor + (mount.wrecked ? 0.25 : kitOf(mount.def).height) });
  }
  const object = d.objectOn[tile] ?? -1;
  if (object >= 0) {
    const o = b.objects.find((q) => q.id === object);
    if (o && objectDef(cfg, o)) add(0.5, 0, kitOf(o.def).height);
  }
  const land = d.land[tile] ?? 0;
  if (land > 0) add(ROCK_HALF, GROUND_Y, GROUND_Y + kitOf(Object.keys(cfg.terrain)[land - 1] as string).height);
  return out;
}

export interface OtterBox {
  id: number;
  at: Spot;
  /** Height of what it stands on. */
  floor: number;
  lying: boolean;
}

export function pick(board: Board, camera: Camera, px: number, py: number, otters: readonly OtterBox[]): Omit<Seen, 'monster' | 'body'> {
  const x = camera.tileX(px);
  const ground = camera.tileY(py);
  const slope = camera.lift / camera.flat;
  const tx = Math.floor(x);
  let best = -Infinity;
  let seen: Omit<Seen, 'monster' | 'body'> = { x, y: ground, otters: [] };
  for (let ty = Math.floor(ground + slope * TOP); ty >= Math.floor(ground + slope * GROUND_Y); ty--) {
    for (const box of boxesOn(board, tx, ty)) {
      const at = meets(box, x, ground, slope);
      if (at <= best) continue;
      best = at;
      // Its own tile, wherever on its side the pixel is.
      seen = { x, y: Math.max(ty + 0.001, Math.min(ty + 0.999, ground + slope * at)), otters: [] };
    }
  }
  const { d } = board;
  // What hangs on the hull stands before its tile, as wide as it is deep; the tile is what a click on it means.
  for (const { o, side: [dx, dy] } of hungOn(board)) {
    const tile = hangsAt(board, o);
    const mx = (tile % d.width) + 0.5 + dx * 0.5;
    const my = Math.floor(tile / d.width) + 0.5 + dy * 0.5;
    const at = meets({ x0: mx - 1, x1: mx + 1, z0: my - 1, z1: my + 1, bottom: GROUND_Y, top: kitOf(o.def).height }, x, ground, slope);
    if (at <= best) continue;
    best = at;
    seen = { x: (tile % d.width) + 0.5, y: Math.floor(tile / d.width) + 0.5, otters: [] };
  }
  if (best === -Infinity) {
    // Bare floor, or the ground, which lies lower.
    const ty = Math.floor(ground);
    const deck = tx >= 0 && ty >= 0 && tx < d.width && ty < d.height && d.deck[ty * d.width + tx] === 1;
    seen.y = deck ? ground : ground + slope * GROUND_Y;
    best = deck ? 0 : GROUND_Y;
  }
  // Every otter under the pixel that nothing hides, the nearest to it first.
  const under: { id: number; at: Spot; far: number }[] = [];
  for (const o of otters) {
    const box: Box = { x0: o.at.x - OTTER_HALF, x1: o.at.x + OTTER_HALF, z0: o.at.y - OTTER_HALF, z1: o.at.y + OTTER_HALF, bottom: o.floor, top: o.floor + (o.lying ? 0.4 : CREW.height) };
    const at = meets(box, x, ground, slope);
    if (at < best) continue;
    under.push({ id: o.id, at: o.at, far: Math.hypot(o.at.x - x, o.at.y - (ground + slope * at)) });
  }
  under.sort((p, q) => p.far - q.far);
  const [first] = under;
  return first ? { x: first.at.x, y: first.at.y, otters: under.map((o) => o.id) } : seen;
}
