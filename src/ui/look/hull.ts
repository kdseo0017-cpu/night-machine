/**
 * The shape of the deck, for the picture: one or more modules, squares of one size, joined anywhere along their sides.
 * Everything that is built for the whole deck (deck.ts, pods.ts, lightmap.ts) and every light that must know where the
 * hull ends reads it from here.
 */
import type { Board } from '../../sim/battle/battle';
import { modulesOf } from '../../sim/battle/derive';

export interface Part {
  x: number;
  y: number;
  /** Walls and doors have closed it all around once; until then it is a bare deck. */
  closed: boolean;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Hull {
  size: number;
  parts: readonly Part[];
  /** The smallest rectangle around all of them. */
  box: Rect;
  has(x: number, y: number): boolean;
  /** Is the tile on a part that was closed? */
  inside(x: number, y: number): boolean;
}

/** The sides of a tile or a part: which way is out. */
export const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
export type Side = (typeof SIDES)[number];

export function makeHull(size: number, parts: readonly Part[]): Hull {
  const on = (x: number, y: number) => (p: Part): boolean => x >= p.x && y >= p.y && x < p.x + size && y < p.y + size;
  const x = Math.min(...parts.map((p) => p.x));
  const y = Math.min(...parts.map((p) => p.y));
  return {
    size,
    parts,
    box: { x, y, w: Math.max(...parts.map((p) => p.x)) + size - x, h: Math.max(...parts.map((p) => p.y)) + size - y },
    has: (tx, ty) => parts.some(on(tx, ty)),
    inside: (tx, ty) => parts.some((p) => p.closed && on(tx, ty)(p)),
  };
}
export const hullOf = ({ b }: Board): Hull => makeHull(b.deck.size, modulesOf(b));

/** Where a side of a part lies open to the world: stretches along it, in tiles from the part's corner. */
export function bare({ size, has }: Hull, p: Part, [dx, dy]: Side): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (let i = 0; i < size; i++) {
    const x = dx === 0 ? p.x + i : dx > 0 ? p.x + size : p.x - 1;
    const y = dy === 0 ? p.y + i : dy > 0 ? p.y + size : p.y - 1;
    if (has(x, y)) continue;
    const last = out[out.length - 1];
    if (last && last.to === i) last.to = i + 1;
    else out.push({ from: i, to: i + 1 });
  }
  return out;
}

/** The deck as a few rectangles that overlap at the joints, so that nothing shows between two parts; at most `most`. */
export function rectsOf({ parts, size }: Hull, most: number): Rect[] {
  const all: Rect[] = parts.map((p) => ({ x: p.x, y: p.y, w: size, h: size }));
  parts.forEach((p, i) => {
    for (const q of parts.slice(i + 1)) {
      const x = Math.max(p.x, q.x);
      const y = Math.max(p.y, q.y);
      const w = Math.min(p.x, q.x) + size - x;
      const h = Math.min(p.y, q.y) + size - y;
      if (w === 0 && h > 0) all.push({ x: x - size, y, w: 2 * size, h });
      if (h === 0 && w > 0) all.push({ x, y: y - size, w, h: 2 * size });
    }
  });
  // Rows and columns of a large base grow together, until nothing new comes of it.
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
    const a = all[i] as Rect, c = all[j] as Rect, x = Math.min(a.x, c.x), y = Math.min(a.y, c.y), w = Math.max(a.x + a.w, c.x + c.w) - x, h = Math.max(a.y + a.h, c.y + c.h) - y;
    if (((a.x === c.x && a.w === c.w && h <= a.h + c.h) || (a.y === c.y && a.h === c.h && w <= a.w + c.w)) && !all.some((r) => r.x === x && r.y === y && r.w === w && r.h === h)) all.push({ x, y, w, h });
  }
  const holds = (a: Rect, c: Rect): boolean => a.x <= c.x && a.y <= c.y && a.x + a.w >= c.x + c.w && a.y + a.h >= c.y + c.h;
  return all.filter((c, i) => !all.some((a, j) => i !== j && holds(a, c) && (j > i || !holds(c, a)))).slice(0, most);
}

/** How far it is from a place on the parts that `count` to where they end, that way. */
export function leaves({ parts, size }: Hull, count: (p: Part) => boolean, x: number, y: number, dx: number, dy: number): number {
  const along = (at: number, from: number, d: number): number => (Math.abs(d) < 1e-6 ? Infinity : ((d > 0 ? from + size : from) - at) / d);
  const rest = parts.filter(count);
  let far = 0;
  for (;;) {
    const px = x + dx * (far + 1e-3);
    const py = y + dy * (far + 1e-3);
    const i = rest.findIndex((p) => px >= p.x && py >= p.y && px <= p.x + size && py <= p.y + size);
    const p = rest[i];
    if (!p) return far;
    far = Math.max(far, Math.min(along(x, p.x, dx), along(y, p.y, dy)));
    rest.splice(i, 1);
  }
}
