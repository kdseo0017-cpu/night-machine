import type { Rig } from '../../../src/ui/look/models';
export const LINES: readonly [number, number];
export const HIGH: number;
export function buildHulk(cap?: number): Rig;
export function poseHulk(o: Rig, s: { x: number; y: number; z: number; yaw: number; walk: number; hits: readonly [number, number]; dead: number }): Rig;
