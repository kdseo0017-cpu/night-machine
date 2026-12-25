/**
 * Research projects (docs/DECISIONS.md, 2026-12-22, addendum 3, and 2026-12-24, addendum 20). What a project opens is
 * not written here: a thing names the project it needs (`needs` of a structure, a deck object or a recipe).
 */

export interface ProjectDef {
  /** Hours of work for one otter at normal speed. */
  hours: number;
  /** Projects that have to be done first. */
  after: string[];
  /** Is there something in the game yet that it opens? One without is no choice for anybody. */
  offered: boolean;
}

/** In the order in which they are listed. Hours [director, for testing]. */
export const projects: Record<string, ProjectDef> = {
  refinery: { hours: 16, after: [], offered: true },
  mortar: { hours: 16, after: [], offered: true },
  concrete: { hours: 16, after: [], offered: true },
  growLights: { hours: 16, after: [], offered: false },
  hospitalBed: { hours: 12, after: [], offered: false },
  shockwave: { hours: 24, after: ['refinery'], offered: true },
  generator2: { hours: 48, after: [], offered: false },
};
