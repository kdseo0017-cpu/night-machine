/** What must hold for ammunition: rounds come only into a turret in an otter's paws, and leave it only as shots, with its fall, or when it is taken down. */
import type { BattleConfig, GameConfig } from '../../config';
import type { World } from '../../core/types';
import type { GameEvent } from '../types';
import { ammoOf } from './rounds';
import type { BattleState, Goods } from './types';

/** Every turret that stands and needs ammunition has a store, nothing else has one, and none is ever below nothing or above its size. */
export function checkAmmo(world: World, { battle: cfg }: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const { mount } = world.state.map;
  const out: string[] = [];
  for (const [key, m] of Object.entries(mount)) if (!m.wrecked && ammoOf(cfg, m.def) && !b.magazines[key]) out.push(`the turret at ${key} has no store`);
  for (const [key, magazine] of Object.entries(b.magazines)) {
    const m = mount[key];
    const ammo = m && !m.wrecked ? ammoOf(cfg, m.def) : null;
    if (!ammo) {
      out.push(`a store without a turret at ${key}`);
      continue;
    }
    const bringers = b.otters.filter((o) => o.haul?.to.at === 'mount' && o.haul.to.id === Number(key));
    if (bringers.length > 1) out.push(`${bringers.length} otters load the turret at ${key}`);
    const pieces = magazine.holds[ammo.item] ?? 0;
    const coming = bringers.reduce((sum, o) => sum + (o.haul?.amount ?? 0), 0);
    if (Object.keys(magazine.holds).some((item) => item !== ammo.item)) out.push(`the turret at ${key} holds ${Object.keys(magazine.holds).join(', ')}`);
    if (!Number.isInteger(pieces) || pieces < 0 || pieces + coming > ammo.holds) out.push(`the turret at ${key} holds ${pieces} and expects ${coming} of ${ammo.holds} ${ammo.item}`);
    if (!Number.isInteger(magazine.begun) || magazine.begun < 0 || magazine.begun >= ammo.shots) out.push(`the turret at ${key} has ${magazine.begun} shots left of a piece of ${ammo.shots}`);
  }
  for (const o of b.otters) if (o.haul?.loading !== undefined && (o.haul.to.at !== 'mount' || o.haul.picks.length > 0 || o.haul.loading < 0)) out.push(`otter ${o.id} loads where there is no turret`);
  return out;
}

/**
 * Pieces that turrets have used up in this step: `sure` = begun to be fired, `maybe` = what was in stores that are gone, which is
 * lost with a wreck, and out in the books when the turret was taken down.
 */
export function ammoUsed(before: BattleState['magazines'], events: readonly GameEvent[], cfg: BattleConfig, b: BattleState): { sure: Goods; maybe: Goods } {
  const sure: Goods = {};
  const maybe: Goods = {};
  for (const e of events) {
    if (e.type !== 'shot' && e.type !== 'flame') continue;
    const ammo = ammoOf(cfg, e.weapon);
    // Of a piece that gives several shots the first one uses it up.
    if (ammo && (before[String(e.shooter)]?.begun ?? 0) === 0) sure[ammo.item] = (sure[ammo.item] ?? 0) + 1;
  }
  for (const [key, m] of Object.entries(before)) if (!b.magazines[key]) for (const item of Object.keys(m.holds)) maybe[item] = (maybe[item] ?? 0) + (m.holds[item] ?? 0);
  return { sure, maybe };
}

export interface AmmoMark {
  stores: BattleState['magazines'];
  /** Shots left in each of them. */
  shots: Record<string, number>;
}

export function markAmmo(b: BattleState, world: World, { battle: cfg }: GameConfig): AmmoMark {
  const stores: AmmoMark['stores'] = {};
  const shots: AmmoMark['shots'] = {};
  for (const [key, m] of Object.entries(b.magazines)) {
    const ammo = ammoOf(cfg, world.state.map.mount[key]?.def ?? '');
    stores[key] = { holds: { ...m.holds }, begun: m.begun };
    shots[key] = ammo ? (m.holds[ammo.item] ?? 0) * ammo.shots + m.begun : 0;
  }
  return { stores, shots };
}

/** Each store changes by what was fired out of it and what an otter put in, and by nothing else. */
export function checkAmmoStep({ shots: before }: AmmoMark, events: readonly GameEvent[], world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const cfg = config.battle;
  const now = markAmmo(b, world, config).shots;
  const out: string[] = [];
  const gone = Object.keys(before).filter((key) => !(key in now));
  for (const [key, left] of Object.entries(now)) {
    const ammo = ammoOf(cfg, world.state.map.mount[key]?.def ?? '');
    if (!ammo) continue;
    const tile = Number(key);
    let due = 0;
    for (const e of events) {
      if ((e.type === 'shot' || e.type === 'flame') && e.shooter === tile && e.weapon !== cfg.otter.weapon) due--;
      else if (e.type === 'shell.fired' && e.tile === tile) due--;
      else if (e.type === 'turret.loaded' && e.tile === tile) due += e.amount * ammo.shots;
    }
    const was = before[key];
    // A new one is empty, or full if the config says so or no otter built it, or brings along what it had where it stood before.
    const starts = was !== undefined ? [was] : [cfg.ammo.newIsFull || !events.some((e) => e.type === 'job.done') ? ammo.holds * ammo.shots : 0, ...gone.map((x) => before[x] ?? 0)];
    const fell = events.some((e) => e.type === 'structure.wrecked' || e.type === 'job.done');
    if (!starts.some((x) => x + due === left) && !(was !== undefined && fell && left === 0)) out.push(`the turret at ${key} has ${left} shots left after ${was ?? 'none'} and ${due}`);
  }
  return out;
}
