import type { Rig } from '../../../src/ui/look/models';
/** A lighthouse, a lattice mast, a needle with a ball of glass, two posts with a prism between them. */
export type Design = 0 | 1 | 2 | 3;
export const DESIGNS: number;
/** `up` = from the top of the wall to the middle of its glass. */
export function buildTower(design: Design, up: number): Rig;
/** `come` and `go`: the ways of the light into its glass and out of it; `wake` = 0-1 how far it has turned to its work, `load` = how much light already trembles in it, `out` = it goes through. */
export function poseTower(o: Rig, s: { design: Design; x: number; y: number; z: number; come: readonly number[]; go: readonly number[]; wake: number; load: number; out: number; jerk?: number }): void;
