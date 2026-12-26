/**
 * How an otter is drawn: its job, age, levels and talents (docs/DECISIONS.md, 2026-12-22, addendum 4;
 * docs/design/power-research-craft-skills.md, 11). Numbers [for testing] unless a tag says otherwise. What a talent does
 * to learning stands with the skills (./skills.ts).
 *
 * The first three are drawn on the screen before a run and go into it in full (`crew.choose`), but the fourth otter is drawn
 * in the run itself (src/sim/battle/rescue.ts). So whatever a draw goes by belongs to the config, order and all, and a
 * record of an earlier draw is refused (`crewTables`).
 */
import { SKILLS, type Skill } from './skills';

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

/**
 * Names that are drawn; the texts are `otter.name.<id>` (src/ui/startTexts.ts). Things of nature, water, stone and food.
 * [director 2026-12-25, for testing; to be replaced later]. Mori, Duna and Pebble belong to the fixed three.
 */
export const OTTER_NAMES = [
  'acorn', 'apricot', 'barley', 'brook', 'chestnut', 'cockle', 'dewdrop', 'dumpling', 'ember', 'fig',
  'ginger', 'icicle', 'jujube', 'kelp', 'lilypad', 'maple', 'millet', 'noodle', 'oats', 'pinecone',
  'plum', 'puddle', 'quartz', 'snowflake', 'spud', 'toast', 'turnip', 'urchin', 'walnut', 'willow',
] as const;
export type OtterName = (typeof OTTER_NAMES)[number];

/** Furs by how they look from afar. The three of one draw always have three different shades. Colours: src/ui/coats.ts. */
export const FURS = {
  sand: 'light', honey: 'light',
  chestnut: 'brown', russet: 'brown',
  umber: 'dark', soot: 'dark',
  silver: 'grey', slate: 'grey',
} as const;
export type FurId = keyof typeof FURS;
/** How far the light patch of muzzle and chest reaches. */
export const PATCHES = ['snout', 'cheeks', 'throat', 'mask'] as const;
export type PatchId = (typeof PATCHES)[number];
/** The one small mark of an otter; each can be seen from above. */
export const MARKINGS = ['ear', 'brows', 'stripe', 'crown', 'tail'] as const;
export type MarkingId = (typeof MARKINGS)[number];

/**
 * All that a draw goes by, for the hash of the config. The lots fall on places in a list, so the order counts as well; the
 * hash sorts the keys of a record, so records stand here as lists.
 */
export const crewTables = {
  numbers: crewNumbers,
  skills: SKILLS,
  jobs: Object.entries(JOBS),
  names: OTTER_NAMES,
  furs: Object.entries(FURS),
  patches: PATCHES,
  markings: MARKINGS,
};
