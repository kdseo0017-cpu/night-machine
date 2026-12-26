/**
 * Skills (docs/design/power-research-craft-skills.md, 10 and 11.13; docs/design/raids-screen.md, 3; DECISIONS 2026-12-22,
 * final entry and addendum 4). Numbers of those documents [for testing] unless a tag says otherwise.
 */
import type { Column, Mark } from './day';

/** In the order in which they are listed; on a tie the earlier one counts as the better [design]. */
export const SKILLS = ['shooting', 'construction', 'crafting', 'farming', 'cooking', 'medicine', 'research', 'mining'] as const;
export type Skill = (typeof SKILLS)[number];

/** How gifted an otter is for a skill: how fast it learns, and how far it can come. */
export interface TalentDef {
  pace: number;
  most: number;
}

export interface SkillsConfig {
  /** Speed of work by level, 0 to the highest there is. */
  speed: number[];
  /** Hunger and wounds never bring the speed below this; mood and the share of power are counted after it. */
  leastSpeed: number;
  /** Experience from each level to the next. */
  steps: number[];
  /** By id; whoever has none of its own in a skill has `talent`. */
  talents: Record<string, TalentDef>;
  talent: string;
  /** Experience for an hour in which the work moves on. */
  perHour: number;
  /** Experience for a shot: this times the seconds between two shots of the gun. */
  perShotSecond: number;
  /** Experience for care, once it is done; `own` and `other` = a bleeding stopped; `perLevel` = how much faster each level of whoever stopped a patient's bleeding makes it heal in a hospital bed. */
  care: { carry: number; feed: number; own: number; other: number; perLevel: number };
  /** Hit chance: at this level the gun hits as its record says, and each level above or below changes it by so much. */
  shooting: {
    zero: number;
    perLevel: number;
    /** Each level above this one makes the gun in its hand fire faster, by this share of its rate. */
    fastFrom: number;
    faster: number;
  };
  /** What the work of a column trains, and what makes it faster; '' = nothing. */
  columns: Record<Column, Skill | ''>;
  /** Levels of the fixed first otters, by place in the list, and all their other skills: the starts for testing, and old records. */
  crew: Partial<Record<Skill, number>>[];
  rest: number;
  /** Marks a new otter starts with: the column of its best skill, of its second, always these, and all others. */
  marks: {
    main: Mark;
    second: Mark;
    fixed: Partial<Record<Column, Mark>>;
    rest: Mark;
    /** A skill without a column of its own that counts among the two best sets this instead. */
    instead: { column: Column; mark: Mark };
  };
}

export const skillNumbers: SkillsConfig = {
  speed: [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.16, 1.32, 1.48, 1.64, 1.8, 1.96, 2.12], // [director, for testing]
  leastSpeed: 0.1,
  steps: [680, 1768, 3536, 5984, 8840, 10880, 12920, 14960, 18360, 22440, 31280, 46240], // the old game's [director]
  talents: { none: { pace: 1, most: 6 }, passion: { pace: 2, most: 9 }, genius: { pace: 4, most: 12 } },
  talent: 'none',
  perHour: 100,
  perShotSecond: 16,
  care: { carry: 150, feed: 100, own: 300, other: 400, perLevel: 0.03 },
  shooting: { zero: 2 /* [ops, for testing] */, perLevel: 0.05 /* [director 2026-12-26, for testing] */, fastFrom: 6, faster: 0.05 /* both [director 2026-12-26, for testing] */ },
  columns: { care: 'medicine', cooking: 'cooking', construction: 'construction', growing: 'farming', mining: 'mining', crafting: 'crafting', hauling: '', research: 'research' },
  // Nobody starts below 2 in construction, or the first day takes far longer [ops 2026-12-25, for testing].
  crew: [
    { mining: 5, construction: 3 },
    { crafting: 5, research: 3, construction: 2 },
    { cooking: 5, farming: 3, construction: 2 },
  ],
  rest: 1,
  marks: { main: 'first', second: 'normal', fixed: { hauling: 'normal' }, rest: 'helping', instead: { column: 'construction', mark: 'normal' } },
};
