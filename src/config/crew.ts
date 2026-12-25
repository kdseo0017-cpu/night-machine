/**
 * How an otter is drawn: its job, age, levels and talents (docs/DECISIONS.md, 2026-12-22, addendum 4;
 * docs/design/power-research-craft-skills.md, 11). Numbers [for testing] unless a tag says otherwise. What a talent does
 * to learning stands with the skills (./skills.ts).
 *
 * These tables are not part of the GameConfig: the otters go into a run in full (`crew.choose`), so tuning how they are
 * drawn changes no run, and no record or save of an earlier one. The two skills of a job set the marks an otter starts with:
 * whoever changes those raises the `version` of the config.
 */
import type { Skill } from './skills';

/** The main and the second skill of each job; the raw talent has none [director]. */
export const JOBS = {
  builder: ['construction', 'crafting'],
  technician: ['crafting', 'research'],
  researcher: ['research', 'medicine'],
  doctor: ['medicine', 'shooting'],
  guard: ['shooting', 'cooking'],
  cook: ['cooking', 'farming'],
  farmer: ['farming', 'mining'],
  miner: ['mining', 'construction'],
  raw: null,
} as const satisfies Record<string, readonly [main: Skill, second: Skill] | null>;

export type JobId = keyof typeof JOBS;

/** Whole numbers from `from` to `to`, all equally likely. */
export interface Span {
  from: number;
  to: number;
}

export interface CrewNumbers {
  age: Span;
  /** Levels in an ordinary job; `rest` = how likely each level from 0 up is in every other skill. */
  job: { main: Span; second: Span; rest: number[] };
  /** Levels of a raw talent: one skill, and how likely each level from 0 up is in the others. */
  raw: { one: Span; rest: number[] };
  talents: {
    /** The talent an otter is certain to have, and the better one. */
    usual: string;
    best: string;
    /** From this level on a skill may have a talent in an ordinary job, and a further one in any. */
    from: number;
    /** Ordinary jobs: how often the certain one is the better one. */
    genius: number;
    /** A further talent: the level squared times this, at most `most`. */
    further: { perSquare: number; most: number };
    /** Raw talent: how often both of its two are the better one, and how often the first alone is. */
    raw: { both: number; first: number };
  };
}

export const crewNumbers: CrewNumbers = {
  age: { from: 21, to: 48 },
  job: { main: { from: 4, to: 6 }, second: { from: 2, to: 4 }, rest: [0.45, 0.3, 0.15, 0.1] },
  raw: { one: { from: 1, to: 2 }, rest: [0.5, 0.35, 0.15] },
  talents: { usual: 'passion', best: 'genius', from: 2, genius: 0.08, further: { perSquare: 0.035, most: 0.85 }, raw: { both: 0.06, first: 0.3 } },
};
