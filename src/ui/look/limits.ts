/**
 * The limits of the whole picture, whatever fires together. No weapon knows of another. A limit never takes a hit away: it
 * dims what is seen of it.
 *
 *   flashes     gl/guard.ts looks at the finished picture. (That the weapons share their great flashes well before that: sharing.ts.)
 *   shaking     jolt.ts
 *   particles   gl/crowding.ts
 */
export const LIMITS = {
  flash: {
    /** Half a flash: the light of a place changes by so much (of 1 = white), and the darker of the two is under `dark` (WCAG 2.3.1). */
    step: 0.1, dark: 0.8,
    /** An area may have so many flashes in so many seconds: up to the first number all is shown, from the second on none; with "reduce flashing" fewer. */
    window: 1.1, free: [1.8, 3], calm: [0.5, 1.2],
    /** Seconds in which an area is shut and opened again. [Claude, for testing] */
    shuts: 0.04, opens: 0.5,
    /** How fast an area that is shut may grow brighter or darker, in a second, and how much brighter than drawn it may be. [Claude, for testing] */
    follows: 0.3, lifts: 1.6,
  },
  /** The strongest shaking counts whole, the others for this share. */
  shake: { rest: 0.25 },
} as const;

/** How far several shakings push together. */
export function shaken(strengths: readonly number[]): number {
  const strongest = Math.max(0, ...strengths);
  const all = strengths.reduce((n, k) => n + Math.max(0, k), 0);
  return strongest + LIMITS.shake.rest * (all - strongest);
}
