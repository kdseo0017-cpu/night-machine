import type { Rig } from '../../../src/ui/look/models';

type Point = [number, number];
export interface Siege { id: string; x: number; y: number; muzzle: number; slot: Point; kick: number; lift: [Point, Point] }
export const SIEGE: readonly Siege[];
export const HOME: number;
export function buildSiege(kind: number): Rig;
export function steep(kind: number, far: number, high: number): number;
export function poseSiege(kind: number, rig: Rig, s: { x: number; y: number; z: number; aim?: number; up: number; slope: number; open: number; load: number; out: number; hot?: number; kick?: number; chips?: readonly number[] }): void;
