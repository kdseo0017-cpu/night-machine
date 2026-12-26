import type { Clock } from './types';

/**
 * Engine invariants: rules that must hold after every single tick, whatever the game does.
 * They are checked on every step of the CI determinism run (tools/determinism.ts) and in tests.
 * Game-level invariants (for example "a damaged tile is always passable") belong in src/sim, next to
 * the rule they protect, and are added when that rule exists.
 *
 * Returns one message per broken invariant; an empty list means the step was valid.
 */
export function checkClockStep(before: Clock, after: Clock, tickRate: number): string[] {
  const broken: string[] = [];
  if (after.tick !== before.tick + 1) broken.push(`tick moved from ${before.tick} to ${after.tick} (expected +1)`);
  // Seconds are derived from ticks, never accumulated (a float tolerance covers the division).
  if (Math.abs(after.time - after.tick / tickRate) > 1e-9) broken.push(`time ${after.time} is not tick / tickRate`);
  return broken;
}

/** Orders without a tick (`Sim.order`) leave the clock as it was. */
export function checkClockOrder(before: Clock, after: Clock): string[] {
  return (Object.keys(before) as (keyof Clock)[]).flatMap((key) => (after[key] === before[key] ? [] : [`an order moved clock.${key} from ${before[key]} to ${after[key]}`]));
}
