/** What must always hold for skills and food (docs/design/power-research-craft-skills.md, 10; docs/design/otters-day.md). */
import { SKILLS, type GameConfig, type Skill } from '../../config';
import type { World } from '../../core/types';
import type { GameEvent } from '../types';
import type { BattleState } from './types';

/** What the next tick is compared with. */
export interface SkillMark {
  /** Levels of each otter in the order of the skills, and its misses in a row, by id. */
  levels: Record<string, number[]>;
  misses: Record<string, number>;
}

export function markSkills(b: BattleState): SkillMark {
  return {
    levels: Object.fromEntries(b.otters.map((o) => [String(o.id), SKILLS.map((s) => o.skills[s].level)])),
    misses: Object.fromEntries(b.otters.map((o) => [String(o.id), o.misses])),
  };
}

/** Levels are whole and within the table, experience is whole and below the next step, misses are counted. */
export function checkSkills(world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const { speed, steps, talents, talent } = config.battle.skills;
  const unit = config.battle.time.hourSeconds * config.tickRate;
  const most = talents[talent]?.most ?? 0;
  const out: string[] = [];
  const whole = (n: number): boolean => Number.isInteger(n) && n >= 0;
  for (const o of b.otters) {
    for (const s of SKILLS) {
      const { level, xp } = o.skills[s];
      if (!whole(level) || level >= speed.length) out.push(`otter ${o.id} has level ${level} in ${s}`);
      const step = (steps[Math.min(level, most - 1)] ?? 0) * unit;
      if (!whole(xp) || (level >= most ? xp > step : xp >= step)) out.push(`otter ${o.id} has ${xp} of ${step} to its next level in ${s}`);
    }
    if (!whole(o.misses)) out.push(`otter ${o.id} has missed ${o.misses} times`);
  }
  return out;
}

/** No level is lost, and a shot sets the count of misses: 0 after a hit, one more after a miss. */
export function checkSkillStep(before: SkillMark, events: readonly GameEvent[], world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const out: string[] = [];
  for (const o of b.otters) {
    const id = String(o.id);
    const levels = before.levels[id];
    if (!levels) continue;
    SKILLS.forEach((s: Skill, i) => {
      if (o.skills[s].level < (levels[i] as number)) out.push(`otter ${id} fell from ${levels[i]} to ${o.skills[s].level} in ${s}`);
    });
    let misses = before.misses[id] ?? 0;
    for (const e of events) if (e.type === 'shot' && e.shooter === o.id && e.weapon === config.battle.otter.weapon) misses = e.hit ? 0 : misses + 1;
    if (o.misses !== misses) out.push(`otter ${id} counts ${o.misses} misses instead of ${misses}`);
  }
  return out;
}
