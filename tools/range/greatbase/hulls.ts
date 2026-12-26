/**
 * Outlines of a battleship out of modules: how many stand side by side, from the stern to the bow. Two side by side lie half a
 * tile off the middle line of one or three; a hull says to which side. The generator and the cargo deck (0, 0 and -9, 0) are part of each.
 */
import { SIZE } from './build';

export type Spot = readonly [number, number];
export interface Hull { id: string; name: string; modules: readonly Spot[] }
/** Column by column from the stern: how many side by side, and where the topmost begins. No flank has to be like the other. */
export function drawn(id: string, name: string, counts: readonly number[], tops: readonly number[]): Hull {
  return ordered(id, name, counts.flatMap((n, i) => Array.from({ length: n }, (_, j) => [(i - 1) * SIZE, tops[i]! + j * SIZE] as const)));
}
/** From the generator outward, as a player would build it. */
function ordered(id: string, name: string, all: readonly Spot[]): Hull {
  const pair = (m: Spot): number => (m.join() === '0,0' ? 0 : m.join() === '-9,0' ? 1 : 2), far = ([x, y]: Spot): number => Math.hypot(x, y);
  return { id, name, modules: [...all].sort((a, b) => pair(a) - pair(b) || far(a) - far(b)) };
}
/** `first`: which one of the hindmost column, from above, is the cargo deck. */
export function hull(id: string, name: string, columns: readonly number[], first: number): Hull {
  const top = (n: number, middle: number): number => Math.round(middle - (n * SIZE) / 2 - 0.25);
  const middle = columns[0]! % 2 === 0 ? (columns[0]! / 2 - first) * SIZE + 0.5 : ((columns[0]! / 2) - first) * SIZE;
  const all = columns.flatMap((n, i) => Array.from({ length: n }, (_, j) => [(i - 1) * SIZE, top(n, middle) + j * SIZE] as const));
  return ordered(id, name, all);
}
export const HULLS: readonly Hull[] = [
  hull('a', '긴 전함', [2, 2, 2, 3, 3, 3, 2, 2, 1, 1], 1),
  hull('b', '아주 긴 전함', [2, 2, 3, 3, 3, 3, 2, 2, 2, 1, 1], 1),
  hull('c', '거대 전함', [2, 2, 3, 4, 4, 4, 3, 3, 2, 2, 1, 1], 1),
  hull('d', '양 끝이 좁은 전함', [1, 1, 2, 3, 3, 3, 2, 2, 1, 1], 0),
  hull('e', '순양함', [2, 2, 2, 2, 2, 2, 2, 1, 1], 1),
  hull('f', '긴 전함, 짧은 뱃머리', [2, 2, 3, 3, 3, 3, 3, 2, 2, 1], 1),
];
/** Thirteen modules at most, and a little unlike on the two flanks: the superstructure stands out to one side, the stern has a step. */
export const DRAWN: readonly Hull[] = [
  drawn('k', '한쪽 함교, 긴 뱃머리', [1, 2, 2, 3, 2, 1, 1, 1], [0, -9, -10, -17, -11, -7, -6, -5]),
  drawn('b', '가늘고 긴 배', [1, 2, 2, 2, 2, 2, 1, 1], [0, -9, -10, -11, -10, -9, -5, -4]),
  drawn('l', '두꺼운 함교, 짧고 무거운 배', [1, 2, 3, 3, 2, 1, 1], [0, -9, -16, -17, -11, -7, -6]),
  drawn('d', '함교가 뒤에 있는 배', [1, 2, 3, 2, 2, 1, 1], [0, -9, -16, -11, -10, -6, -5]),
];
