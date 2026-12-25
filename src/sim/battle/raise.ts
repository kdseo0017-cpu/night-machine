/**
 * The steps of the wall (docs/DECISIONS.md, 2026-12-24, addenda 22 to 29; the list is in src/config/walls.ts): what
 * becomes of a standing wall or door when another is drawn over it, what that costs and how long it takes.
 */
import type { BattleConfig } from '../../config';
import type { MapState } from '../map/types';
import type { Goods, Job } from './types';

/** The place of a wall or door in the list of steps, 0 = the first; -1 = it is none of them. */
export function stepOf(cfg: BattleConfig, def: string): number {
  return cfg.walls.steps.findIndex((s) => s.wall === def || s.door === def);
}

const isDoor = (cfg: BattleConfig, def: string): boolean => cfg.walls.steps.some((s) => s.door === def);

/**
 * What a standing wall or door becomes when `drawn` is drawn over it, '' = nothing better. Doors in a stroke of walls stay
 * doors and are raised with them; a door cut into a wall is never of a lower step than the wall.
 */
export function raisedTo(cfg: BattleConfig, standing: string, drawn: string): string {
  const [has, gets] = [stepOf(cfg, standing), stepOf(cfg, drawn)];
  if (has < 0 || gets < 0) return '';
  const step = cfg.walls.steps[Math.max(has, gets)];
  if (!step) return '';
  if (isDoor(cfg, drawn) && !isDoor(cfg, standing)) return step.door;
  return gets > has ? (isDoor(cfg, standing) ? step.door : step.wall) : '';
}

/** What it costs to make the one out of the other: the difference of their prices. */
export function raisePrice(cfg: BattleConfig, from: string, to: string): Goods {
  const [had, whole] = [cfg.structures[from]?.cost ?? {}, cfg.structures[to]?.cost ?? {}];
  const out: Goods = {};
  for (const item of Object.keys(whole)) {
    const more = (whole[item] ?? 0) - (had[item] ?? 0);
    if (more > 0) out[item] = more;
  }
  return out;
}

/** Seconds of one otter's work on it: the step it rises to, and the cutting of a door. */
export function raiseSeconds(cfg: BattleConfig, from: string, to: string): number {
  const up = stepOf(cfg, to) > stepOf(cfg, from) ? (cfg.walls.steps[stepOf(cfg, to)]?.raiseSeconds ?? 0) : 0;
  return up + (isDoor(cfg, from) === isDoor(cfg, to) ? 0 : cfg.walls.buildSeconds);
}

/** Does this job raise what stands on its tile? The old wall holds until it is done. */
export function isRaise(map: MapState, j: Pick<Job, 'kind' | 'layer' | 'tile'>): boolean {
  return j.kind === 'build' && j.layer === 'base' && map.base[String(j.tile)]?.wrecked === false;
}

/** Is it a raise that leaves the tile what it is, a wall or a door? */
export function sameKind(cfg: BattleConfig, from: string, to: string): boolean {
  return isDoor(cfg, from) === isDoor(cfg, to);
}

/** What an intact wall or door gives back when it is taken down, or null for everything else. */
export function wallGives(cfg: BattleConfig, def: string): Goods | null {
  if (stepOf(cfg, def) < 0) return null;
  const price = cfg.structures[def]?.cost ?? {};
  const out: Goods = {};
  for (const item of Object.keys(price)) {
    const back = Math.floor((price[item] ?? 0) * (cfg.walls.back[item] ?? 0) + 1e-9);
    if (back > 0) out[item] = back;
  }
  return out;
}

/** Goods and work of its own that a step's wreck takes, or null: as every other wreck. */
export function mendOf(cfg: BattleConfig, def: string): { cost: Goods; seconds: number } | null {
  return cfg.walls.steps[stepOf(cfg, def)]?.mend ?? null;
}
