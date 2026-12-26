/**
 * How the bots that drive about answer a call for help (docs/design/raids-screen.md, 6): as soon as the base is whole,
 * everybody is on their feet and there is fuel for the way and for the next field, they drive toward the bunker; the
 * machine stops by itself where the fight begins. Afterwards the fourth otter gets a bed.
 */
import type { World } from '../../src/core';
import type { GameConfig } from '../../src/config';
import { calendarTick, hourTicks } from '../../src/sim/battle/calendar';
import { lengthOf } from '../../src/sim/battle/travel';
import type { BattleState } from '../../src/sim/battle/types';
import type { GameCommand } from '../../src/sim/types';

/** Share of its health that every otter must have: as much as one has that was down and got up. Hours it wants to have left when it gets there. */
const HEALTHY = 0.5;
const IN_HAND = 2;
/** With more hours in hand than this it finishes a module first. */
const PATIENT = 36;

/** Is somebody calling, so that the machine is not to drive off to another place? */
export function isCalled(b: BattleState): boolean {
  return b.rescue.signal?.phase === 'calls';
}

/** The order to drive to the bunker, or null while there is none or the base is not ready for a fight. `spare` = fuel it keeps back. */
export function toRescue(world: World, { battle, tickRate, ...config }: GameConfig, fuel: number, spare: number): GameCommand | null {
  const b = world.state.battle;
  const signal = b?.rescue.signal;
  if (!b || signal?.phase !== 'calls' || b.travel.phase !== 'anchored' || b.travel.leaving) return null;
  const { bunker } = battle.rescue;
  const x = signal.x + Math.floor((bunker.w - b.deck.size) / 2) - b.deck.x;
  const y = signal.y + Math.floor((bunker.h - b.deck.size) / 2) - b.deck.y;
  const hours = lengthOf(x - b.travel.x, y - b.travel.y) / 1000 / battle.travel.speed / battle.time.hourSeconds;
  const burns = (battle.growth.tiers[b.tier - 1]?.burns ?? 0) + battle.fuel.perHour + battle.fuel.perModule * Math.max(0, b.joined.length - battle.start.modules.length);
  const { base, mount } = world.state.map;
  // Only what somebody is to raise again: rubble that nobody wants lies there for good, as the door in the cut once walls stand around it.
  const whole = Object.keys(b.damage).length === 0 && !b.jobs.some((j) => base[String(j.tile)]?.wrecked || mount[String(j.tile)]?.wrecked);
  const fit = b.otters.every((o) => !o.down && o.hp >= HEALTHY * battle.otter.hp);
  const left = (signal.until - calendarTick(b, world.clock)) / hourTicks({ battle, tickRate, ...config });
  // A module under way is finished first, but nobody misses the call for one that waits for its goods.
  const adds = b.jobs.some((j) => j.layer === 'deck') && left > hours + PATIENT;
  return whole && fit && !adds && left > hours + IN_HAND && fuel >= hours * burns + spare ? { type: 'travel.go', x, y } : null;
}

/** Is there an otter without a bed, none planned for it? */
export function lacksBed(b: BattleState, { battle }: GameConfig): boolean {
  const beds = (list: readonly { def: string }[]): number => list.filter((o) => battle.objects[o.def]?.bed).length;
  return b.rescue.joined !== null && beds(b.objects) + beds(b.jobs) < b.otters.length;
}
