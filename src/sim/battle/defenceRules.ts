/**
 * Invariants of build 3, stage 3: the steps of the wall and the shockwave launcher. Called from ./invariants.ts, and
 * written like them: from the rules and the state, without the derived data.
 */
import type { GameConfig } from '../../config';
import type { World } from '../../core/types';
import type { GameEvent } from '../types';
import { NOBODY } from './byHand';
import { isInside } from './derive';
import type { BattleState } from './types';

export interface DefenceMark {
  tick: number;
  /** What stands in each base tile. */
  base: readonly (readonly [tile: string, def: string])[];
  /** Where each monster is that a shockwave holds, and how far on its step. */
  held: Record<string, { x: number; y: number; progress: number }>;
  /** What each otter had in its launcher. */
  charges: Record<string, string>;
}

export function markDefence(b: BattleState, world: World): DefenceMark {
  const { base } = world.state.map;
  const { tick } = world.clock;
  return {
    tick,
    base: Object.entries(base).flatMap(([key, x]): [string, string][] => (x.wrecked ? [] : [[key, x.def]])),
    held: Object.fromEntries(b.monsters.filter((m) => m.stunnedUntil > tick).map((m) => [String(m.id), { x: m.x, y: m.y, progress: m.progress }])),
    charges: Object.fromEntries(b.otters.map((o) => [String(o.id), o.charge])),
  };
}

/** `ticked` = right after a step: by then every launcher for which there was an order has been let off. */
export function checkDefence(world: World, config: GameConfig, ticked = true): string[] {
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
  // Launchers belong to the combat gear, and the racks keep so many charges for each set of it, those in the launchers included.
  const { charge, perGear } = cfg.shock;
  const racks = b.objects.filter((o) => cfg.objects[o.def]?.gearRack);
  const coming = b.otters.reduce((n, o) => n + (o.haul?.item === charge && racks.some((r) => o.haul?.to.at === 'object' && o.haul.to.id === r.id) ? o.haul.amount : 0), 0);
  const kept = racks.reduce((n, r) => n + (r.holds[charge] ?? 0), 0) + b.otters.filter((o) => o.charge !== '').length;
  if (kept + coming > perGear * b.otters.length) out.push(`${kept} charges are kept with the gear and ${coming} on the way to it`);
  for (const o of b.otters) {
    if (o.charge !== '' && o.charge !== charge) out.push(`otter ${o.id} has loaded ${o.charge}`);
    if (o.fires >= 0 && (ticked || o.charge === '')) out.push(`otter ${o.id} is to let off its launcher and does not`);
    if (o.sentAt !== NOBODY && !b.monsters.some((m) => m.id === o.sentAt)) out.push(`otter ${o.id} is to shoot at ${o.sentAt}, which does not live`);
    if (o.sentAt !== NOBODY && (o.down || o.outfit !== 'gear' || !(b.leverDown || o.armed))) out.push(`otter ${o.id} is to shoot at a monster and cannot`);
    if (o.charge !== '' && o.outfit !== 'gear') out.push(`otter ${o.id} has a charge and no combat gear`);
    if (o.refill >= 0 && (o.down || o.outfit !== 'gear' || o.charge !== '' || !(b.leverDown || o.armed))) out.push(`otter ${o.id} goes for a charge and cannot`);
  }
  for (const m of b.monsters) if (m.slowUntil < m.stunnedUntil) out.push(`monster ${m.id} is held longer than it is slowed`);
  return out;
}

/** What one tick did to walls and to those a shockwave has caught. */
export function checkDefenceStep(before: DefenceMark, events: readonly GameEvent[], world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const cfg = config.battle;
  const { base, width } = world.state.map;
  const out: string[] = [];
  const step = (def: string): number => cfg.walls.steps.findIndex((s) => s.wall === def || s.door === def);
  // A standing wall becomes another one only by a finished job, never a lesser one, and falls as what it was.
  for (const [key, was] of before.base) {
    const is = base[key];
    if (!is || is.def === was) continue;
    const raised = events.some((e) => e.type === 'wall.raised' && String(e.tile) === key && e.from === was && e.def === is.def);
    if (!raised || is.wrecked || step(is.def) < step(was)) out.push(`${was} at ${key} became ${is.wrecked ? 'a wreck of ' : ''}${is.def}`);
  }
  const shocks = events.flatMap((e) => (e.type === 'shock' ? [e] : []));
  for (const e of shocks) {
    if (before.charges[String(e.otter)] === '') out.push(`otter ${e.otter} fired without a charge`);
    for (const c of e.caught) {
      const far = Math.abs(c.x - c.fromX) + Math.abs(c.y - c.fromY);
      const straight = (c.x - c.fromX) * e.dy === (c.y - c.fromY) * e.dx && (c.x - c.fromX) * e.dx + (c.y - c.fromY) * e.dy >= 0;
      if (!straight || far > cfg.shock.push) out.push(`monster ${c.id} was pushed from ${c.fromX}, ${c.fromY} to ${c.x}, ${c.y}`);
      if (isInside(b, width, c.y * width + c.x)) out.push(`monster ${c.id} was caught or pushed inside`);
    }
  }
  // Whoever is held neither walks nor strikes; another shockwave may still push it, and the ground may pass under the machine with it.
  const drives = b.travel.phase === 'moving' || b.travel.step.done > 0;
  for (const m of drives ? [] : b.monsters) {
    const was = before.held[String(m.id)];
    if (was !== undefined && (was.x !== m.x || was.y !== m.y || m.progress > was.progress) && !shocks.some((e) => e.caught.some((c) => c.id === m.id))) out.push(`monster ${m.id} is held and moves`);
  }
  for (const e of events) {
    if (e.type !== 'wall.struck') continue;
    const striker = b.monsters.find((m) => m.role === 'strike' && m.y * width + m.x === e.from && m.place === `${e.from}:${e.tile}`);
    if (striker && before.held[String(striker.id)] !== undefined) out.push(`monster ${striker.id} is held and strikes`);
  }
  return out;
}
