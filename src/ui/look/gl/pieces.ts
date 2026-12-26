/**
 * In a fast game the last picture is laid under the new one (post.ts), and while the machine drives not all of it goes the
 * same way. Here the screen is cut into a few rectangles, each with one way: so no pixel has to ask where it lies, and a
 * base of any shape costs the graphics card no more than an empty plain.
 */
import type { Vector4 } from 'three';

/** With the ground, with the machine, or none of the last picture. */
export const WAY = { ground: 0, machine: 1, none: 2 } as const;
export type Way = (typeof WAY)[keyof typeof WAY];
/** From the lower left (x, y) to the upper right corner (z, w), 0-1 of the picture. */
type Box = Pick<Vector4, 'x' | 'y' | 'z' | 'w'>;

/** So many rectangles at most for so many parts of the machine: each part cuts the screen six times along and across. */
export const most = (parts: number): number => (1 + 6 * parts) ** 2;

const holds = (box: Box, x: number, y: number): boolean => x > box.x && y > box.y && x < box.z && y < box.w;

/**
 * `on` = the parts of the machine in the picture, `around` = the same with what goes along with them over the ground;
 * the ground that is now at a place lay `back` from there beside the machine in the last picture. Ground that was under
 * the machine then, or in its shadow, has no last picture.
 */
export function pieces(on: readonly Box[], around: readonly Box[], back: { x: number; y: number }, put: (x0: number, y0: number, x1: number, y1: number, way: Way) => void): void {
  const cuts = (from: 'x' | 'y', to: 'z' | 'w'): number[] => {
    const all = [0, 1];
    for (const box of on) all.push(box[from], box[to]);
    for (const box of around) all.push(box[from], box[to], box[from] - back[from], box[to] - back[from]);
    return [...new Set(all.map((c) => Math.max(0, Math.min(1, c))))].sort((p, q) => p - q);
  };
  const xs = cuts('x', 'z');
  const ys = cuts('y', 'w');
  const wayAt = (x: number, y: number): Way => {
    if (on.some((box) => holds(box, x, y))) return WAY.machine;
    return around.some((box) => holds(box, x, y) || holds(box, x + back.x, y + back.y)) ? WAY.none : WAY.ground;
  };
  for (let j = 1; j < ys.length; j++) {
    const [y0, y1] = [ys[j - 1] as number, ys[j] as number];
    let from = 0;
    let way: Way | null = null;
    for (let i = 1; i < xs.length; i++) {
      const x = xs[i - 1] as number;
      const here = wayAt((x + (xs[i] as number)) / 2, (y0 + y1) / 2);
      if (way !== null && here !== way) {
        put(from, y0, x, y1, way);
        from = x;
      }
      way = here;
    }
    put(from, y0, 1, y1, way ?? WAY.ground);
  }
}
