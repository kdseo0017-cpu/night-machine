import type { Rig } from '../../../src/ui/look/models';
type Point = [number, number, number];
/** The kinds of body on trial; `rails`: those with a long slot. */
export const GATES: readonly { id: string; up: number; rails?: object }[];
/** The body and its prism tower. */
export function buildGate(kind: number): [Rig, Rig];
export function aimed(kind: number, far: number, high: number, off: number): { slope: number; at: [number, number]; tilt: number; yaw: number };
export const HOME: number;
export function burning(load: number, i: number): number;
export function poseGate(kind: number, o: Rig, s: { x: number; y: number; z: number; aim: number; dir?: number; far?: number; high?: number; open: number; up?: number; load: number; out: number; chips?: readonly number[]; time?: number }): void;
export function slotOf(kind: number, s: { x: number; z: number; dir?: number; up?: number }): [Point, Point] | null;
/** The glass of the prism: half its height, width and depth, and where the steel begins; and its loops about (0, y) from foot to top. */
export const BLOCK: { h: number; z: number; x: number; gap: number };
export function block(y: number, k?: number): Point[][];
export function prismTurn(s: { aim: number; open?: number }): number;
export function posePrismGate(kind: number, o: Rig, s: { x: number; y: number; z: number; aim: number; go?: readonly number[]; root?: boolean; clear?: boolean; open?: number; load: number; out: number }): void;
