import type { Rig, RigSet } from '../index.js';

export interface Seat {
  part: string;
  at: readonly [number, number, number];
  way: readonly [number, number, number];
  size: number;
  /** How much longer than wide it is than a short one. */
  long: number;
  /** The middle of its tube's mouth. */
  mouth: readonly [number, number, number];
}
export const SEATS: readonly Seat[];
export const LONG: number;
export const HATCH: number;
export const TUBES: { r: number; raise: number };
export interface Stand {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export function build(options?: { cap?: number }): RigSet;
export function pose(o: RigSet, s: Stand & { aim: number; up: number; kick: number; plate?: boolean }): Rig;
export function poseRocket(o: RigSet, s: Stand & { roll: number; scale: number; long: number }): Rig;
export function poseRim(o: RigSet, s: Stand & { roll: number; scale: number; heat: number }): Rig;
