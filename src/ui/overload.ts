/**
 * Is the game's own work too much for this computer? Only the ticks count, and only their share of the time that really
 * passes: slow pictures bring more ticks into each frame, which says nothing about how heavy the ticks are.
 */

/** Ticks that take more than this share of a stretch this long cost one step of speed [for testing]. */
export const OVERLOAD = { share: 0.5, ms: 1000 };

/** The stretch being looked at: how long it is by now, and how much of it the ticks took. Milliseconds. */
export interface Load {
  passed: number;
  ticks: number;
}
export const NO_LOAD: Load = { passed: 0, ticks: 0 };

/** One frame more: `passed` from its beginning to the next one's, `ticks` of that for the ticks. A full stretch is judged, and the next one begins. */
export function weigh(load: Load, passed: number, ticks: number): { load: Load; over: boolean } {
  const sum = { passed: load.passed + passed, ticks: load.ticks + ticks };
  if (sum.passed < OVERLOAD.ms) return { load: sum, over: false };
  return { load: NO_LOAD, over: sum.ticks > OVERLOAD.share * sum.passed };
}
