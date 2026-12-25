import type { Rig } from '../../../src/ui/look/models';
interface At { x: number; y: number; z: number; aim: number; kick: number }
export const LONG: { mouth: number; up: number; back: number; clamps: number[] };
export function buildLong(): Rig;
export function poseLong(o: Rig, s: At & { back: number; heat: number }): void;
export const WHEEL: { mouth: number; up: number; coils: number[]; wheel: number };
export function buildWheel(): Rig;
export function poseWheel(o: Rig, s: At & { turn: number; twist: number; coils: readonly number[] }): void;
export const JAWS: { mouth: number; up: number; open: number };
export function buildJaws(): Rig;
export function poseJaws(o: Rig, s: At & { open: number; heat: number }): void;
interface Lamp { x: number; y: number; z: number; aim: number; live: number; out: number }
export const DRUM: { front: number; up: number; r: number; slots: number };
export function buildDrum(): Rig;
export function poseDrum(o: Rig, s: Lamp & { tip: number; fill: number }): void;
export const IRIS: { r: number; up: number; blades: number; front: number };
export function buildIris(): Rig;
export function poseIris(o: Rig, s: Lamp & { shut: number; two: boolean }): void;
export const POT: { front: number; up: number; ports: number };
export function buildPot(): Rig;
export function posePot(o: Rig, s: Lamp & { fill: number }): void;
export const DISH: { front: number; up: number; gap: number };
export function buildDish(): Rig;
export function poseDish(o: Rig, s: Lamp & { fill: number }): void;
export function buildFeed(): Rig;
export function buildLines(runs: readonly (readonly (readonly [number, number])[])[]): Rig;
export function poseFeed(o: Rig, s: { x: number; z: number; glow?: number }): void;
