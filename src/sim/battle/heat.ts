/**
 * Shells, and the heat that softens them (docs/DECISIONS.md, 2026-12-22, late night). Only plain arithmetic: its results
 * are the same in every browser.
 */
import type { BattleConfig, WeaponDef } from '../../config';
import { monsterDef, type Battle } from './battle';
import { hurtMonster } from './guns';
import type { Monster } from './types';

/** How hard a monster's shell is at its temperature: it softens evenly on the way from the one bound to the other. */
export function shellNow(cfg: BattleConfig, m: Monster): number {
  const { from, to, by } = cfg.heat.softens;
  const soft = Math.min(1, Math.max(0, (m.heat - from) / (to - from)));
  return monsterDef(cfg, m).shell * (1 - by * soft);
}

/** Share of a weapon's damage that gets through a shell. */
export function getsThrough(cfg: BattleConfig, shell: number, penetration: number): number {
  const { least } = cfg.shell;
  if (shell <= 0) return 1;
  if (penetration <= 0) return least;
  const ratio = shell / penetration;
  return least + (1 - least) / (1 + ratio * ratio * ratio);
}

/** Fire on a monster for so many seconds. */
export function warm(cfg: BattleConfig, m: Monster, weapon: WeaponDef, seconds: number): void {
  m.heat = Math.min(cfg.heat.most, m.heat + (weapon.heat * seconds) / monsterDef(cfg, m).heatCapacity);
}

/** Everything that is hot burns, if it is hot enough, and cools. */
export function runHeat(g: Battle): void {
  const { burns, cooling } = g.cfg.heat;
  const { tickRate } = g.config;
  for (const m of g.b.monsters.filter((x) => x.heat > 0)) {
    const burning = m.heat >= burns.from;
    m.heat -= (cooling * m.heat) / (monsterDef(g.cfg, m).heatCapacity * tickRate);
    // What is hardly warm any more is cold, or it would cool for ever.
    if (m.heat < 1) m.heat = 0;
    if (burning) hurtMonster(g, m, burns.damage / tickRate, burns.weapon);
  }
}
