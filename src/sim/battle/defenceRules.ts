/**
 * Invariants of build 3, stage 3: the steps of the wall; and whom otters are told to shoot at. Called from ./invariants.ts, and
 * written like them: from the rules and the state, without the derived data.
 */
import type { GameConfig } from '../../config';
import type { World } from '../../core/types';
import type { GameEvent } from '../types';
import { NOBODY } from './byHand';

export interface DefenceMark {
  /** What stands in each base tile. */
  base: readonly (readonly [tile: string, def: string])[];
}

export function markDefence(world: World): DefenceMark {
  return {
    base: Object.entries(world.state.map.base).flatMap(([key, x]): [string, string][] => (x.wrecked ? [] : [[key, x.def]])),
  };
}

export function checkDefence(world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const cfg = config.battle;
  const { base } = world.state.map;
  const out: string[] = [];
  const step = (def: string): number => cfg.walls.steps.findIndex((s) => s.wall === def || s.door === def);
  const door = (def: string): boolean => cfg.walls.steps.some((s) => s.door === def);
  // A plan on a standing wall or door makes it a better one, or a door of what was a wall.
  for (const j of b.jobs) {
    const stands = base[String(j.tile)];
    if (j.kind !== 'build' || j.layer !== 'base' || !stands || stands.wrecked) continue;
    const better = step(j.def) > step(stands.def) || (step(j.def) === step(stands.def) && door(j.def) && !door(stands.def));
    if (step(stands.def) < 0 || !better || (door(stands.def) && !door(j.def))) out.push(`job ${j.id} is to raise ${stands.def} to ${j.def}`);
  }
  for (const o of b.otters) {
    if (o.sentAt !== NOBODY && !b.monsters.some((m) => m.id === o.sentAt)) out.push(`otter ${o.id} is to shoot at ${o.sentAt}, which does not live`);
    if (o.sentAt !== NOBODY && (o.down || o.outfit !== 'gear' || !(b.leverDown || o.armed))) out.push(`otter ${o.id} is to shoot at a monster and cannot`);
  }
  return out;
}

/** What one tick did to walls. */
export function checkDefenceStep(before: DefenceMark, events: readonly GameEvent[], world: World, config: GameConfig): string[] {
  const cfg = config.battle;
  const { base } = world.state.map;
  const out: string[] = [];
  const step = (def: string): number => cfg.walls.steps.findIndex((s) => s.wall === def || s.door === def);
  // A standing wall becomes another one only by a finished job, never a lesser one, and falls as what it was.
  for (const [key, was] of before.base) {
    const is = base[key];
    if (!is || is.def === was) continue;
    const raised = events.some((e) => e.type === 'wall.raised' && String(e.tile) === key && e.from === was && e.def === is.def);
    if (!raised || is.wrecked || step(is.def) < step(was)) out.push(`${was} at ${key} became ${is.wrecked ? 'a wreck of ' : ''}${is.def}`);
  }
  return out;
}
