/**
 * Research projects (docs/DECISIONS.md, 2026-12-22, addendum 3, and 2026-12-24, addendum 20). What a project opens is
 * not written here: a thing names the project it needs (`needs` of a structure, a deck object, a recipe or a tier of the
 * generator). One that opens nothing yet is no choice for anybody.
 */

export interface ProjectDef {
  /** Hours of work for one otter at normal speed. */
  hours: number;
  /** Projects that have to be done first. */
  after: string[];
}

/** In the order in which they are listed. Hours [director, for testing]. */
export const projects: Record<string, ProjectDef> = {
  refinery: { hours: 16, after: [] },
  mortar: { hours: 16, after: [] },
  concrete: { hours: 16, after: [] },
  growLights: { hours: 16, after: [] },
  hospitalBed: { hours: 12, after: [] },
  shockwave: { hours: 24, after: ['refinery'] },
  generator2: { hours: 48, after: [] },
  // It fires with 40 kW, and a first generator gives 50 [director 2026-12-26, for testing].
  autocannon: { hours: 24, after: ['generator2'] },
};
