import type { Rig, RigSet } from '../index.js';

export type CannonForm = 'naval' | 'twin' | 'casemate' | 'revolver' | 'flanked';
/** Tiles, before it aims: `ahead` = toward where it aims, `side` = to its right, `up` = above the wall top. */
export interface CannonBody {
  /** One for each barrel; they fire by turns. */
  mouths: readonly { ahead: number; side: number }[];
  up: number;
  /** Ahead, up, to the right. */
  lamp: readonly [number, number, number];
  /** Where the empty cases fall out. */
  port: { ahead: number; side: number; up: number };
  /** 1 = its muzzle throws part of the gas out to both sides. */
  brake: number;
}
export const BODIES: Readonly<Record<CannonForm, CannonBody>>;
export function build(options?: { cap?: number; form?: CannonForm }): RigSet;
export function pose(o: RigSet, form: CannonForm, s: { x: number; y: number; z: number; aim: number; wake: number; beam?: number; lit: number; since: readonly number[]; fed: number }, time: number): Rig;
