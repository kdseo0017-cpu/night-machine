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

/** Whether fire still has something to do here: a shell that is not yet as soft as it gets. */
export function hardYet(cfg: BattleConfig, m: Monster): boolean {
  return monsterDef(cfg, m).shell > 0 && m.heat < cfg.heat.softens.to;
}

/** What fire opens in a monster: the damage a second that the gun it is judged by would do more to it, were its shell as soft as it gets. */
export function opens(cfg: BattleConfig, m: Monster): number {
  const gun = cfg.weapons[cfg.heat.opensFor];
  if (!gun || !hardYet(cfg, m)) return 0;
  const softest = monsterDef(cfg, m).shell * (1 - cfg.heat.softens.by);
  return damageRate(gun) * (getsThrough(cfg, softest, gun.penetration) - getsThrough(cfg, shellNow(cfg, m), gun.penetration));
}

/** Damage a second of a gun that keeps firing at one bare monster. */
export function damageRate(weapon: WeaponDef): number {
  return (weapon.damage * weapon.hitChance) / weapon.shotSeconds;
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
