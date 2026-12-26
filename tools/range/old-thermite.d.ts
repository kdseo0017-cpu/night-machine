/** The thermite gun as it was before its new body: tools/build.mjs takes it out of the history. */
import type { RigSet } from '../../src/ui/look/models/index.js';

export function build(options?: { cap?: number }): RigSet;
export function pose(o: RigSet, s: { x: number; y: number; z: number; yaw: number; load: number; since: number; aim: number; next: number; gone?: readonly number[] }): unknown;
