import type { Rig } from '../index';
/** Tiles from the middle of the tile it stands on, and over the wall: the middle between both faces, each panel's distance from it to the side, the socket behind the pillar, the glass of the lamp (`side` = to the right). */
export const PLAN: { ahead: number; up: number; side: number; socket: { back: number; up: number }; lamp: { ahead: number; side: number; up: number } };
export function build(options?: { cap?: number }): Rig;
export interface State {
  i?: number;
  x: number; y: number; z: number;
  out: number;
  aim: number;
  lit: readonly number[];
  hot: number;
  chip: number;
  charge: number;
  kick: number;
  lamp: number;
}
export function pose(r: Rig, s: State): void;
