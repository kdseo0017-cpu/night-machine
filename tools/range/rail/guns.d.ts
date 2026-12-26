import type { Rig } from '../../../src/ui/look/models';
export const GUN: { mouth: number; up: number; back: number; gap: number; from: number; ribs: number };
export function buildGun(cap?: number): Rig;
export function jarred(since: number): number;
export function cooling(t: number): [number, number, number];
export function front(charge: number): number;
export function poseGun(o: Rig, s: { x: number; y: number; z: number; yaw: number; turn: number; charge: number; since: number; store?: number }): Rig;
