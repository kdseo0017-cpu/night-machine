import type { Rig, RigSet } from '../index.js';
import type { Stand } from './rockets.js';

export type GunForm = 'pot' | 'long' | 'ramp';
export const POT: { lean: number; foot: readonly [number, number, number]; high: number; bore: number };
export const GUN: { lean: number; axis: number; mouth: number; recoil: number };
export const RAMP: { hinge: readonly [number, number, number]; up: number; tail: number; high: number };
export const GREAT: number;
export function build(options?: { cap?: number }): RigSet;
export function pose(o: RigSet, form: GunForm, s: Stand & { load: number; since: number; aim: number }): Rig;
export function poseFlying(o: RigSet, kind: 'shell' | 'rocket', s: Stand & { roll: number; scale: number }): Rig;
