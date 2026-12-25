import type { Rig, RigSet } from '../index.js';

export type LauncherForm = 'box' | 'rack' | 'ring';
export interface Seat {
  part: string;
  at: readonly [number, number, number];
  way: readonly [number, number, number];
  size: number;
  /** How much longer than wide it is than the others. */
  long?: number;
}
export const SEATS: Readonly<Record<LauncherForm, readonly Seat[]>>;
export const LONG: number;
export const BOX: { lean: number };
export const RACK: { lean: number };
export const RING: { r: number; mouth: readonly [number, number] };
export interface Stand {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export function build(options?: { cap?: number }): RigSet;
export function pose(o: RigSet, form: LauncherForm, s: Stand & { aim: number; up: number; kick: number }): Rig;
export function poseRocket(o: RigSet, s: Stand & { roll: number; scale: number; long: number }): Rig;
