import type { Rig, RigSet } from '../index.js';

export interface Seat {
  part: string;
  at: readonly [number, number, number];
  way: readonly [number, number, number];
  size: number;
  /** How much longer than wide it is than a short one. */
  long: number;
  /** Tiles from the back of its pod to its tail. */
  deep: number;
  /** The middle of its tube's mouth. */
  mouth: readonly [number, number, number];
}
export const SEATS: readonly Seat[];
/** The family's steel: colour, roughness, metalness. */
export const STEEL: Readonly<Record<'hull' | 'roof' | 'low' | 'olive' | 'oliveTop' | 'worn' | 'rod' | 'soot' | 'frame' | 'side' | 'drab' | 'drabSide' | 'seam' | 'primer', readonly [string, number, number]>>;
export const LONG: number;
export const HATCH: number;
export const TUBES: { r: number; aside: number; raise: number; flown: number };
export interface Stand {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export function build(options?: { cap?: number }): RigSet;
export function pose(o: RigSet, s: Stand & { aim: number; up: number; out?: number; ready?: number; dark?: number; kick: readonly [number, number]; plate?: boolean }): Rig;
/** `fins`: 0 folded, in its tube .. 1 spread, in flight. */
export function poseRocket(o: RigSet, s: Stand & { roll: number; scale: number; long: number; fins?: number }): Rig;
export function poseRim(o: RigSet, s: Stand & { roll: number; scale: number; heat: number }): Rig;
