import type { Rig, RigSet } from '../index.js';

/** Tiles, before it aims: `ahead` = toward where it aims, `side` = to its right, `up` = above the wall top. */
export const BODY: {
  /** Heights are above the wall top, with the neck on which it stands. How far ahead of its middle the mouth is, and how high the axis of the bundle. */
  mouth: number;
  up: number;
  barrels: number;
  /** Ahead, up, to the right. */
  lamp: readonly [number, number, number];
  /** The middle of the pierced clamp, and how thick it is. */
  clamp: number;
  wide: number;
  /** From the axis of the bundle to each barrel. */
  ring: number;
  /** Where the empty cases fall out. */
  port: { ahead: number; side: number; up: number };
};
export function build(options?: { cap?: number }): RigSet;
export function pose(o: RigSet, s: { x: number; y: number; z: number; out: number; aim: number; wake: number; beam?: number; lit: number; spin: number; kick: number; fed: number; back?: number; aside?: number; nod?: number; heat: number; dark?: number }, time: number): Rig;
