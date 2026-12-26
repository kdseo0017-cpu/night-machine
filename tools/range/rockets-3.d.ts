/** Body 3 of the rocket launcher, the armoured pod, from its own branch: tools/build.mjs takes it out of the history. */
import type { Rig, RigSet } from '../../src/ui/look/models/index.js';

export function build(options?: { cap?: number }): RigSet;
export function pose(o: RigSet, s: { x: number; y: number; z: number; yaw: number; aim: number; up: number; dark?: number; kick: number }): Rig;
