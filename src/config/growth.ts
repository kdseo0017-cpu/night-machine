/** What lets a base grow: the tiers of the generator and what a field of shale holds (docs/DECISIONS.md, 2026-12-22 and 2026-12-24, addenda 20 and 21). */

/** One tier of the generator, and what it takes to get there from the one before. */
export interface TierDef {
  /** What it gives while it runs, in kW. It always runs at full output; what nobody uses is lost [director 2026-12-26]. */
  output: number;
  /** Fuel it burns an hour for that, in pieces of raw fuel, whatever is used. The engine burns its own besides (`BattleConfig.fuel`). */
  burns: number;
  /** The fuels it takes, by item. */
  fuels: string[];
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
  /** Pieces of shale that rigs get out of one field before it is plain ground. */
  fieldHolds: number;
}

export const growthNumbers: GrowthConfig = {
  tiers: [
    { output: 50 /* [director] */, burns: 2 /* [director] */, fuels: ['shale'] /* [director] */, modules: 2 /* [director] */, cost: {}, seconds: 0, needs: '' },
    // Output and modules [director]; the price [director, for testing]; the time [ops, for testing]: six hours of work.
    { output: 90, burns: 3 /* [director] */, fuels: ['shale', 'chemfuel'] /* [director] */, modules: 4, cost: { steel: 60, component: 12 }, seconds: 180, needs: 'generator2' },
  ],
  fieldHolds: 480, // [ops' proposal, approved, for testing]
};
