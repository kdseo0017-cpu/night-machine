/** What must always hold for skills and food (docs/design/power-research-craft-skills.md, 10; docs/design/otters-day.md). */
import { SKILLS, type GameConfig, type Skill } from '../../config';
import type { World } from '../../core/types';
import type { GameEvent } from '../types';
import { counting, type Board } from './battle';
import { objectDef, roomAt } from './derive';
import { homePower, inputsOf, litCrops, stockFor } from './devices';
import { inside, rooted } from './goods';
import type { BattleMark } from './invariants';
import { outputOf } from './tier';
import { leastShare, shareFor } from './turns';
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

/** Nobody but a patient lies in a hospital bed or goes to one for itself. */
export function checkHospital(world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const hospital = new Set(b.objects.filter((x) => objectDef(config.battle, x).patientPace > 0).map((x) => x.id));
  return b.otters.flatMap((o) => [
    ...(hospital.has(o.bed) && !o.care && !o.down && o.activity !== 'cure' ? [`otter ${o.id} is fit and in hospital bed ${o.bed}`] : []),
    ...(Number.isInteger(o.nursed) && o.nursed >= 0 && o.nursed < config.battle.skills.speed.length ? [] : [`otter ${o.id} was nursed at level ${o.nursed}`]),
  ]);
}

/** A crop has grown between nothing and its hours. */
export function checkCrops(world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  const out: string[] = [];
  for (const [tile, crop] of Object.entries(b?.crops ?? {})) {
    const def = config.battle.day.crops[crop.def];
    if (!def) out.push(`nobody knows the crop ${crop.def} on ${tile}`);
    else if (!(crop.grown >= 0 && crop.grown <= def.hours && crop.peak >= 0 && crop.peak <= def.hours)) out.push(`the crop on ${tile} has grown ${crop.grown} of ${def.hours} hours, at most ${crop.peak}`);
    if (!crop.sown && (crop.grown !== 0 || crop.peak !== 0)) out.push(`what is not sown on ${tile} has grown`);
  }
  return out;
}

/**
 * All that takes home power together takes no more than there is, and no lamp burns while a freezer rack goes without that
 * would have had enough without the lamps. A dish that needs a room of its own is begun nowhere else (`before` = the
 * devices with a piece begun a tick ago).
 */
export function checkHome(before: BattleMark, g: Board): string[] {
  const { b, cfg } = g;
  const out: string[] = [];
  const { engine, cooling, cooled, growing, lit, demand, share } = homePower(g);
  const most = outputOf(g);
  if (engine <= most && engine + cooling + growing + demand * share > most + 1e-9) out.push(`home takes ${engine} + ${cooling} + ${growing} + ${demand * share} of ${most}`);
  if (b.leverDown && cooling + growing + demand > 0) out.push('home has power with the lever down');
  for (const o of b.objects) {
    const { coolDraw } = objectDef(cfg, o);
    if (coolDraw > 0 && !b.leverDown && !cooled.has(o.id) && lit.size > 0 && engine + cooling + coolDraw <= most) out.push(`lamps burn while freezer rack ${o.id} is without power`);
    const room = objectDef(cfg, o).device?.recipes?.[o.makes]?.room;
    if (room && o.progress > 0 && !before.begun.includes(o.id) && roomAt(g.d, o.tile)?.use !== room) out.push(`${o.makes} is begun at ${o.id}, which is in no ${room}`);
  }
  return [...out, ...counting(g, () => checkShortCuts(g, lit))];
}

/** What is told without the line of plans or without the machines is what they would have said. */
function checkShortCuts(g: Board, lit: ReadonlySet<number>): string[] {
  const out: string[] = [];
  const now = litCrops(g);
  if (now.size !== lit.size || [...now].some((t) => !lit.has(t))) out.push(`${now.size} crops have light, and ${lit.size} by the whole reckoning`);
  for (const o of g.b.objects) {
    const { device } = objectDef(g.cfg, o);
    for (const makes of device?.makes ?? []) {
      const inputs = device ? inputsOf(device, makes) : [];
      const own = makes === o.makes && rooted(g, o) && inputs.every(({ item, per }) => inside(g, o, item) >= per);
      for (const { item, per } of inputs) {
        const all = stockFor(g, o, item);
        const share = shareFor(g, o, item, makes, all);
        const least = Math.min(per, leastShare(g, item, makes, all));
        if (share < least) out.push(`${o.id} has ${share} ${item} for ${makes}, and ${least} without the line`);
        if (own && share < per) out.push(`${o.id} has ${share} of ${per} ${item} left for the ${makes} it is at`);
      }
    }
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
