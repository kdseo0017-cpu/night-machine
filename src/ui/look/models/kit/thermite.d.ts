import type { Rig, RigSet } from '../index.js';
import type { Stand } from './rockets.js';

export const TUBE: { at: readonly [number, number, number]; lean: number; mouth: number };
type Spot = readonly [number, number, number];
/** Ahead, up and aside of the gun's middle, before it aims; `drive` = the last share of the loading, in which the ram pushes. */
export const LAUNCH: { slit: Spot; vent: Spot; rail: readonly [Spot, Spot]; drive: number };
export function build(options?: { cap?: number }): RigSet;
/** `load` 0..1; `since` = seconds since the canister left the rail, or -1. */
export function pose(o: RigSet, s: Stand & { load: number; since: number; aim: number }): Rig;
type Tumbling = Stand & { roll: number; pitch?: number; scale: number };
export function poseFlying(o: RigSet, s: Tumbling): Rig;
export function poseShard(o: RigSet, s: Tumbling): Rig;
