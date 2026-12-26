import type { RigSet } from '../index';
export const KINDS: number;
export function build(options?: { cap?: number }): RigSet;
/** A stone with its middle there; at scale 1 it is about one tile across. */
export function pose(o: RigSet, s: { kind: number; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; scale: number; shade?: number }): void;
