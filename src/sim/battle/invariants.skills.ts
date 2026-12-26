/** What must always hold for skills and food (docs/design/power-research-craft-skills.md, 10; docs/design/otters-day.md). */
import { JOBS, SKILLS, type GameConfig, type Skill } from '../../config';
import type { World } from '../../core/types';
import type { GameEvent } from '../types';
import { counting, type Board } from './battle';
import { cropGives } from './crops';
import { objectDef, roomAt } from './derive';
import { homePower, inputsNow, litCrops, stockFor } from './devices';
import { inside, rooted } from './goods';
import type { BattleMark } from './invariants';
import { powerUse, readPower } from './power';
import { outputOf } from './tier';
import { leastShare, shareFor } from './turns';
import type { BattleState } from './types';

/** What the next tick is compared with. */
export interface SkillMark {
  /** Levels of each otter in the order of the skills, and its misses in a row, by id. */
  levels: Record<string, number[]>;
  misses: Record<string, number>;
  /** Its trade, '' = none: another one means that another otter was chosen for its place. */
  trades: Record<string, string>;
}

export function markSkills(b: BattleState): SkillMark {
  return {
    levels: Object.fromEntries(b.otters.map((o) => [String(o.id), SKILLS.map((s) => o.skills[s].level)])),
    misses: Object.fromEntries(b.otters.map((o) => [String(o.id), o.misses])),
    trades: Object.fromEntries(b.otters.map((o) => [String(o.id), o.trade ?? ''])),
  };
}

/** No two drawn otters have one name, levels are whole and no higher than the talent allows, experience is whole and below the next step, misses are counted. */
export function checkSkills(world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const { speed, steps, talents, talent } = config.battle.skills;
  const unit = config.battle.time.hourSeconds * config.tickRate;
  const out: string[] = [];
  const whole = (n: number): boolean => Number.isInteger(n) && n >= 0;
  for (const o of b.otters) {
    for (const s of SKILLS) {
      const { level, xp } = o.skills[s];
      const has = o.talents?.[s] ?? talent;
      const most = talents[has]?.most ?? 0;
      if (!talents[has]) out.push(`otter ${o.id} has the unknown talent ${has} in ${s}`);
      if (o.talents && level > most) out.push(`otter ${o.id} has level ${level} of ${most} in ${s}`);
      if (!whole(level) || level >= speed.length) out.push(`otter ${o.id} has level ${level} in ${s}`);
      const step = (steps[Math.min(level, most - 1)] ?? 0) * unit;
      if (!whole(xp) || (level >= most ? xp > step : xp >= step)) out.push(`otter ${o.id} has ${xp} of ${step} to its next level in ${s}`);
    }
    if (o.trade !== undefined && !(Object.hasOwn(JOBS, o.trade) && whole(o.age ?? -1) && o.talents)) out.push(`otter ${o.id} is a ${o.trade} of ${o.age}`);
    if (o.coat && b.otters.some((x) => x.id < o.id && x.name === o.name)) out.push(`otter ${o.id} is another ${o.name}`);
    if (!whole(o.misses)) out.push(`otter ${o.id} has missed ${o.misses} times`);
    // It fires within the tick in which the gun is ready, or it is ready and waits.
    if (!(o.reload > -1)) out.push(`otter ${o.id} has ${o.reload} ticks to its next shot`);
  }
  return out;
}

/** Nobody but a patient lies in a hospital bed or goes to one for itself. */
export function checkHospital(world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const hospital = new Set(b.objects.filter((x) => objectDef(config.battle, x).forPatients).map((x) => x.id));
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
    if (crop.now && cropGives(config.battle, crop) === 0) out.push(`the crop on ${tile} is to be harvested, and gives nothing`);
    if (!crop.sown && (crop.grown !== 0 || crop.peak !== 0)) out.push(`what is not sown on ${tile} has grown`);
  }
  return out;
}

/** What the home takes while the turrets live on what it leaves over; null = they do not. */
export function homeInRaid(g: Board | null): number | null {
  return g && g.b.raid && !g.b.leverDown && g.b.fuel.running ? readPower(g).home : null;
}

/** Home first: with the lever up the turrets that are on have at most what it left over. `before` = what it took a tick ago; it may have begun or ended something since. */
export function checkShares(before: number | null, g: Board | null): string[] {
  const now = homeInRaid(g);
  if (!g || before === null || now === null) return [];
  const { output, on } = powerUse(g);
  const firing = on.reduce((sum, x) => sum + x.draw, 0);
  return firing > output - Math.min(before, now) + 1e-6 ? [`turrets have ${firing} of ${output} beside a home that takes ${before}, then ${now}`] : [];
}

/**
 * All that takes home power together takes no more than there is, and no lamp burns while a freezer rack goes without that
 * would have had enough without the lamps. A dish that needs a room of its own is begun nowhere else (`before` = the
 * devices with a piece begun a tick ago).
 */
export function checkHome(before: BattleMark, g: Board): string[] {
  const { b, cfg } = g;
  const out: string[] = [];
  const { cooling, cooled, growing, lit, demand, share } = homePower(g);
  const most = outputOf(g);
  if (cooling + growing + demand * share > most + 1e-9) out.push(`home takes ${cooling} + ${growing} + ${demand * share} of ${most}`);
  if (b.leverDown && cooling + growing + demand > 0) out.push('home has power with the lever down');
  for (const o of b.objects) {
    const { coolDraw } = objectDef(cfg, o);
    if (coolDraw > 0 && !b.leverDown && !cooled.has(o.id) && lit.size > 0 && cooling + coolDraw <= most) out.push(`lamps burn while freezer rack ${o.id} is without power`);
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
      const inputs = device ? inputsNow(g, o, makes) : [];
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
    if ((o.trade ?? '') !== before.trades[id] && world.clock.tick > 1) out.push(`otter ${id} was a ${before.trades[id] || 'nobody'} and is a ${o.trade ?? 'nobody'}`);
    SKILLS.forEach((s: Skill, i) => {
      if ((o.trade ?? '') === before.trades[id] && o.skills[s].level < (levels[i] as number)) out.push(`otter ${id} fell from ${levels[i]} to ${o.skills[s].level} in ${s}`);
    });
    let misses = before.misses[id] ?? 0;
    for (const e of events) if (e.type === 'shot' && e.shooter === o.id && e.weapon === config.battle.otter.weapon) misses = e.hit ? 0 : misses + 1;
    if (o.misses !== misses) out.push(`otter ${id} counts ${o.misses} misses instead of ${misses}`);
  }
  return out;
}
