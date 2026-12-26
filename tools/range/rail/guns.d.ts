import type { Rig } from '../../../src/ui/look/models';
export type FormId = 'ship' | 'jaws' | 'blade' | 'disc';
/** Tiles from the middle to the mouth, height of the slug over the wall, how far the gun is thrown back. */
export const FORMS: Readonly<Record<FormId, { mouth: number; up: number; back: number }>>;
export function buildGun(form: FormId, cap?: number): Rig;
export function jarred(since: number): number;
export function poseGun(o: Rig, form: FormId, s: { x: number; y: number; z: number; yaw: number; charge: number; since: number; turn: number }): Rig;
