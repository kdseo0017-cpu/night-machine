/**
 * Deterministic, splittable random numbers.
 *
 * Every domain draws from its own named stream ("story", "combat", "crew", ...). The state of every
 * stream lives inside the world (`world.rng`), so a save file restores randomness exactly, and adding
 * a new random draw in one domain never shifts the numbers another domain sees. That keeps balance
 * runs comparable while the game changes.
 *
 * Never call Math.random in src/core or src/sim. Ask the step context for a stream instead.
 */

/** FNV-1a 32-bit hash of a string. Stable across platforms. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Initial state of a named stream for a given world seed. */
export function streamSeed(worldSeed: number, name: string): number {
  // Mix the seed and the name hash so that nearby seeds and similar names still diverge.
  let h = (worldSeed >>> 0) ^ hashString(name);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0 || 0x9e3779b9;
}

/** One mulberry32 step. Returns [value in [0,1), next state]. */
export function mulberry32(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, next];
}

export interface Rng {
  /** Uniform in [0, 1). */
  next(): number;
  /** Uniform in [min, max). */
  range(min: number, max: number): number;
  /** Integer in [min, max], both inclusive. */
  int(min: number, max: number): number;
  /** True with probability p. */
  chance(p: number): boolean;
  /** One element of a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** One element, chosen with the given non-negative weights. Throws if all weights are 0. */
  weighted<T>(items: readonly T[], weight: (item: T) => number): T;
  /** A shuffled copy (Fisher-Yates). The input is not changed. */
  shuffled<T>(items: readonly T[]): T[];
}

/**
 * A stream bound to a state table. Reads and writes `states[name]`, creating it from the world seed
 * on first use. Cheap to create: make one per use.
 */
export function bindRng(states: Record<string, number>, worldSeed: number, name: string): Rng {
  const draw = (): number => {
    const cur = states[name] ?? streamSeed(worldSeed, name);
    const [value, nextState] = mulberry32(cur);
    states[name] = nextState;
    return value;
  };
  const rng: Rng = {
    next: draw,
    range: (min, max) => min + draw() * (max - min),
    int: (min, max) => min + Math.floor(draw() * (max - min + 1)),
    chance: (p) => draw() < p,
    pick: (items) => {
      if (items.length === 0) throw new Error(`rng(${name}).pick on an empty array`);
      return items[Math.floor(draw() * items.length)] as (typeof items)[number];
    },
    weighted: (items, weight) => {
      let total = 0;
      for (const it of items) total += Math.max(0, weight(it));
      if (total <= 0) throw new Error(`rng(${name}).weighted: all weights are 0`);
      let r = draw() * total;
      for (const it of items) {
        r -= Math.max(0, weight(it));
        if (r < 0) return it;
      }
      return items[items.length - 1] as (typeof items)[number];
    },
    shuffled: (items) => {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(draw() * (i + 1));
        const tmp = out[i] as (typeof out)[number];
        out[i] = out[j] as (typeof out)[number];
        out[j] = tmp;
      }
      return out;
    },
  };
  return rng;
}
