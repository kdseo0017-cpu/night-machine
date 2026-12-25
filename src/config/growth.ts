/** What lets a base grow: the tiers of the generator (docs/DECISIONS.md, 2026-12-22). */

/** One tier of the generator, and what it takes to get there from the one before. */
export interface TierDef {
  /** Generator output in the unit of `WeaponDef.draw`. */
  output: number;
  /** Modules it can carry. */
  modules: number;
  /** Goods carried to it before the work starts, and seconds one otter works at it. */
  cost: Record<string, number>;
  seconds: number;
  /** The research project that opens it; '' = none. */
  needs: string;
}

export interface GrowthConfig {
  /** Tier 1 first: what every machine has from the start. */
  tiers: TierDef[];
}

export const growthNumbers: GrowthConfig = {
  tiers: [{ output: 500 /* [test] */, modules: 3, cost: {}, seconds: 0, needs: '' }],
};
