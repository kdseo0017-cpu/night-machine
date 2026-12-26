/** The final body of the railgun, from its own branch: tools/build.mjs takes it out of the history. */
import type { Rig } from '../../src/ui/look/models/index.js';

export function buildGun(cap?: number): Rig;
export function poseGun(o: Rig, s: { x: number; y: number; z: number; yaw: number; turn: number; charge: number; since: number; dark?: number }): Rig;
