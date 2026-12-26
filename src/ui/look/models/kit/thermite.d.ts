import type { Rig, RigSet } from '../index.js';
import type { Stand } from './rockets.js';

export const TUBE: { at: readonly [number, number, number]; lean: number; mouth: number; bore: number; recoil: number };
export function build(options?: { cap?: number }): RigSet;
/** `next` = the canister that is loaded now, `gone` = those already thrown. */
export function pose(o: RigSet, s: Stand & { load: number; since: number; aim: number; next: number; gone?: readonly number[] }): Rig;
type Tumbling = Stand & { roll: number; pitch?: number; scale: number };
export function poseFlying(o: RigSet, s: Tumbling): Rig;
export function poseShard(o: RigSet, s: Tumbling): Rig;
