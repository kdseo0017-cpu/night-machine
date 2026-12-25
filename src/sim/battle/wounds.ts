/**
 * Health: hits, bleeding, injuries, healing, going down of it and getting up again (docs/design/body-rooms-care.md, 1, 2,
 * 11, 12.4, 14 and 15). Who helps whom stands in ./care.ts. A bleeding runs on the real clock, healing on the colony's.
 */
import type { InjuryDef } from '../../config';
import { ticks, type Battle, type Board } from './battle';
import { hourTicks } from './calendar';
import { careLevel, forPatients, helperOf, sickRoom } from './care';
import { objectDef } from './derive';
import { getUp, goDown, wake } from './needs';
import { giveBackCharge } from './otters';
import { learn } from './skills';
import type { Otter } from './types';

const EDGE = 1e-9;

/** Puts health on its ends and on 0 when it is as good as there: going down and getting up never wait for a rounding error. */
function settle(g: Board, hp: number): number {
  const { least } = g.cfg.wounds;
  const most = g.cfg.otter.hp;
  for (const mark of [least, 0, most]) if (Math.abs(hp - mark) <= EDGE) return mark;
  return Math.min(most, Math.max(least, hp));
}

/** What its major injury does to it, or null. */
export function injuryOf(g: Board, o: Otter): InjuryDef | null {
  return g.cfg.wounds.injuries[o.injury] ?? null;
}

/** What pain does to its mood. */
export function painOf(g: Board, o: Otter): number {
  return g.cfg.wounds.pain.find((p) => (p.below ? o.hp < p.health : o.hp <= p.health))?.mood ?? 0;
}

/** Is it hurt in a way that lets it give its gear back on the spot (docs/design/body-rooms-care.md, 10.3)? */
export function isHurt(o: Otter): boolean {
  return o.down || o.activity === 'cure' || o.bleeding > 0 || o.injury !== '';
}

/** Ticks this otter takes to stop a bleeding. */
export function stopTicks(g: Board, o: Otter): number {
  const { stopSeconds } = g.cfg.wounds;
  return ticks(g.config, stopSeconds[Math.min(careLevel(g, o), stopSeconds.length - 1)] ?? 0);
}

/** Health an hour where it lies now, without regard to bleeding or the clock; 0 on its feet and in the arms of another. */
export function healPerHour(g: Board, o: Otter): number {
  if (!(o.down || o.asleep) || helperOf(g, o)?.care?.holding) return 0;
  const bed = o.bed >= 0 ? g.d.objects.get(o.bed) : undefined;
  if (!bed) return g.cfg.wounds.floorPerHour;
  if (!forPatients(g, bed)) return objectDef(g.cfg, bed).healPerHour;
  return (sickRoom(g, o)?.healPerHour ?? objectDef(g.cfg, bed).healPerHour) * (1 + g.cfg.skills.care.perLevel * o.nursed);
}

/** Hurts an otter. True when it goes down with this hit; the last one down ends the run. */
export function hurtOtter(g: Battle, o: Otter, hit: number): boolean {
  const { wounds } = g.cfg;
  const damage = hit * (injuryOf(g, o)?.taken ?? 1);
  const was = o.hp;
  o.hp = settle(g, o.hp - damage);
  o.bleeding = Math.min(wounds.bleed.most, o.bleeding + damage * wounds.bleed.perDamage);
  o.nursed = 0;
  g.ctx.emit({ type: 'otter.struck', otter: o.id, damage });
  if (o.injury === '' && !o.down && wounds.injuredAt.some((mark) => was > mark && o.hp <= mark)) {
    const kinds = Object.entries(wounds.injuries);
    let at = g.ctx.rng('combat').range(0, kinds.reduce((sum, [, x]) => sum + x.weight, 0));
    o.injury = (kinds.find(([, x]) => (at -= x.weight) < 0) ?? kinds[kinds.length - 1])?.[0] ?? '';
    g.ctx.emit({ type: 'otter.injured', otter: o.id, injury: o.injury });
  }
  if (o.hp > 0) {
    if (o.asleep) wake(g, o, true);
    return false;
  }
  // One that goes down in its bed goes on lying in it (docs/design/body-rooms-care.md, 5.6).
  goDown(g, o);
  return true;
}

/** The bleeding of `o` is over, stopped by `by`. */
export function stopBleeding(g: Battle, o: Otter, by: Otter): void {
  const { columns, care } = g.cfg.skills;
  o.bleeding = 0;
  o.stopping = 0;
  o.nursed = careLevel(g, by);
  learn(g, by, columns.care, by === o ? care.own : care.other);
  g.ctx.emit({ type: 'otter.stopped', otter: o.id, by: by.id });
}

/** It begins to stop its own bleeding. */
export function beginStop(g: Battle, o: Otter): void {
  if (o.stopping === 0) o.stopping = stopTicks(g, o);
}

/** The player's button for it. Returns why not, or null. */
export function orderStop(g: Battle, id: number): string | null {
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return 'noOtter';
  if (o.down) return 'otterDown';
  if (o.bleeding === 0) return 'notBleeding';
  if (o.stopping > 0) return 'unchanged';
  beginStop(g, o);
  return null;
}

/** One tick of stopping its own bleeding. Neither walking nor a hit breaks it off. */
export function stopOwn(g: Battle, o: Otter): void {
  if (o.stopping === 0) return;
  // Somebody else was quicker.
  if (o.bleeding === 0) o.stopping = 0;
  else if (--o.stopping === 0) stopBleeding(g, o, o);
}

/** May one that is down get up? Everything that can fell it must be well past its limit. */
export function mayGetUp(g: Board, o: Otter): boolean {
  const { malnutrition, exhaustion } = g.cfg.day;
  return o.hp >= g.cfg.wounds.upFrom && o.bleeding === 0 && o.malnutrition < malnutrition.upBelow && o.exhaustion < exhaustion.restedBelow;
}

/** After the hits and the care of a tick: the wounded bleed, the others heal where they lie, and whoever is fit again gets up. */
export function runWounds(g: Battle): void {
  const { wounds } = g.cfg;
  for (const o of g.b.otters) {
    if (o.bleeding > 0) {
      o.hp = settle(g, o.hp - o.bleeding / g.config.tickRate);
      if (o.hp <= 0 && !o.down) {
        goDown(g, o);
        if (g.ctx.world.over) return;
      }
    } else if (!g.clock.frozen && o.hp < g.cfg.otter.hp) o.hp = settle(g, o.hp + healPerHour(g, o) / hourTicks(g.config));
    if (o.hp >= wounds.injuryOver) o.injury = '';
    if (!o.down) continue;
    // Its gear is back in the rack at once, wherever it lies (docs/design/body-rooms-care.md, 10.3).
    if (o.outfit === 'gear' && !g.b.leverDown) {
      o.outfit = 'work';
      giveBackCharge(g, o);
      g.ctx.emit({ type: 'otter.geared', otter: o.id, outfit: o.outfit });
    }
    if (mayGetUp(g, o)) getUp(g, o);
  }
}
