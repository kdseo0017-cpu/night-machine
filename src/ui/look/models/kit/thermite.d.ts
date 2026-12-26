import type { Rig, RigSet } from '../index.js';
import type { Stand } from './rockets.js';

type Spot = readonly [number, number, number];
/** Ahead, up and aside of the gun's middle, before it aims. `crusts` = the most slag its lip keeps. */
export const PLAN: { mouth: Spot; lid: Spot; lip: Spot; vent: Spot; crusts: number };
/** Shares of the loading: the level sinks, the charge is lit, the shutter opens; and seconds after the throw: it falls shut. */
export const SHOT: { sinks: readonly [number, number]; lit: number; opens: number; shuts: readonly [number, number] };
/** Where a spot of the throat is when the gun looks that far aside, in radians: past its usual field it lifts the throat over its neighbours. */
export function raised(spot: Spot, aim: number): Spot;
/** 0..1, how far the charge has burnt up at this share of the loading. */
export function burning(load: number): number;
/** The colour of iron so hot, 0..1, as light. */
export function iron(heat: number): [number, number, number];
/** `windows` = whether the tanks show the fuel in them. */
export function build(options?: { cap?: number; windows?: boolean }): RigSet;
/** `load` 0..1; `since` = seconds since it threw, or -1; `cools` = seconds since it last threw; `fuel` 0..1; `slag` = crusts on its lip; `now` = seconds, for the boiling; `dark` 0 day .. 1 night; `power` 1, or 0: nothing glows in it. */
export function pose(o: RigSet, s: Stand & { load: number; since: number; aim: number; now?: number; cools?: number; fuel?: number; slag?: number; dark?: number; power?: number }): Rig;
/** `long` = how far it is drawn out along its way. */
export function poseLump(o: RigSet, s: Stand & { roll: number; pitch?: number; scale: number; heat: number; long: number; spin: number }): Rig;
