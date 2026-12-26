/**
 * The tier of the generator (docs/DECISIONS.md, 2026-12-22; docs/design/power-research-craft-skills.md, 9): what it gives,
 * how many modules it carries, and the work that raises it. Everything that asks for either asks here.
 */
import type { TierDef } from '../../config';
import type { CommandResult } from '../../core/types';
import { ticks, type Battle, type Board } from './battle';
import { heartOf } from './devices';
import { addJob } from './jobs';

/** What these readings need of a board. */
type Tiered = Pick<Board, 'b' | 'cfg'>;

export function tierOf(g: Tiered): TierDef {
  return g.cfg.growth.tiers[g.b.tier - 1] as TierDef;
}

/** The one after it, or undefined at the highest. */
export function nextTier(g: Tiered): TierDef | undefined {
  return g.cfg.growth.tiers[g.b.tier];
}

/** What the generator gives now, in kW: all it has at its tier, or nothing while it is stopped. */
export function outputOf(g: Tiered): number {
  return g.b.fuel.running ? tierOf(g).output : 0;
}

/** Modules the generator can carry, the first one included. */
export function moduleCap(g: Tiered): number {
  return tierOf(g).modules;
}

/** Why no further module can be joined at the cap: the generator has to be upgraded, or it is at its highest. */
export function capReason(g: Tiered): string {
  return nextTier(g) ? 'tier' : 'mostModules';
}

/** Why the next tier cannot be ordered, or null. Goods may still be missing. */
export function upgradeProblem(g: Tiered): string | null {
  const next = nextTier(g);
  if (!next) return 'topTier';
  if (g.b.jobs.some((j) => j.kind === 'upgrade')) return 'upgradeOrdered';
  return next.needs === '' || g.b.research.done.includes(next.needs) ? null : 'needsResearch';
}

/** A plan like any other, worked on beside the generator, which runs on as it is until the work is done. */
export function orderUpgrade(g: Battle): CommandResult {
  const problem = upgradeProblem(g);
  const next = nextTier(g);
  const heart = heartOf(g);
  if (problem || !next || !heart) return { ok: false, reason: problem ?? 'noObject' };
  addJob(g, { kind: 'upgrade', layer: 'object', tile: heart.tile, def: heart.def, turned: heart.turned, cost: { ...next.cost }, needed: ticks(g.config, next.seconds) });
  return { ok: true };
}

/** Called in the tick in which the work is done: what it gives and carries holds from now on. */
export function raiseTier(g: Battle): void {
  g.b.tier++;
  g.ctx.emit({ type: 'generator.upgraded', tier: g.b.tier });
}
