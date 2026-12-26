/**
 * Outlines of a battleship out of modules: how many stand side by side, from the stern to the bow. Two side by side lie half a
 * tile off the middle line of one or three; a hull says to which side. The generator and the cargo deck (0, 0 and -9, 0) are part of each.
 */
import { SIZE } from './build';

export type Spot = readonly [number, number];
export interface Hull { id: string; name: string; modules: readonly Spot[] }
/** `first`: which one of the hindmost column, from above, is the cargo deck. */
export function hull(id: string, name: string, columns: readonly number[], first: number): Hull {
  const top = (n: number, middle: number): number => Math.round(middle - (n * SIZE) / 2 - 0.25);
  const middle = columns[0]! % 2 === 0 ? (columns[0]! / 2 - first) * SIZE + 0.5 : ((columns[0]! / 2) - first) * SIZE;
  const all = columns.flatMap((n, i) => Array.from({ length: n }, (_, j) => [(i - 1) * SIZE, top(n, middle) + j * SIZE] as const));
  const pair = (m: Spot): number => (m.join() === '0,0' ? 0 : m.join() === '-9,0' ? 1 : 2);
  // From the generator outward, as a player would build it.
  const far = ([x, y]: Spot): number => Math.hypot(x, y);
  return { id, name, modules: all.sort((a, b) => pair(a) - pair(b) || far(a) - far(b)) };
}
export const HULLS: readonly Hull[] = [
  hull('a', '긴 전함', [2, 2, 2, 3, 3, 3, 2, 2, 1, 1], 1),
  hull('b', '아주 긴 전함', [2, 2, 3, 3, 3, 3, 2, 2, 2, 1, 1], 1),
  hull('c', '거대 전함', [2, 2, 3, 4, 4, 4, 3, 3, 2, 2, 1, 1], 1),
  hull('d', '양 끝이 좁은 전함', [1, 1, 2, 3, 3, 3, 2, 2, 1, 1], 0),
  hull('e', '순양함', [2, 2, 2, 2, 2, 2, 2, 1, 1], 1),
  hull('f', '긴 전함, 짧은 뱃머리', [2, 2, 3, 3, 3, 3, 3, 2, 2, 1], 1),
];
