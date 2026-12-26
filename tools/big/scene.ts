/**
 * The great battle that has to run smoothly: a base with basic turrets, mortars, flame turrets and two autocannons, by night,
 * against hundreds of monsters. The base is no save of anybody and nothing of it is a rule [Claude, for testing]; what
 * happens in it are the game's own rules and numbers. The measurements in tools/big and the scenes of tools/look-scenes.ts share it.
 */
import type { Sim, World } from '../../src/core/types';
import type { GameCommand } from '../../src/sim/types';
import { battleConfig } from '../../src/config';
import { hourTicks } from '../../src/sim/battle/calendar';
import { layoutFrom, PLAIN, stage, type Spot } from '../bench/layout';

const { era, raids } = battleConfig.battle;

/** Where the modules lie, counted from the first: four in a square, and nine as in the long base of claude/great-base ("ship"). */
export const BASES = {
  four: { modules: [[-9, 0], [0, 9], [-9, 9]] as readonly Spot[], turret: 14, mortar: 3, flame: 4, autocannon: 2 },
  nine: { modules: [[-9, 0], [9, -1], [0, -9], [9, -10], [18, -8], [18, 1], [27, -4], [36, -1]] as readonly Spot[], turret: 30, mortar: 5, flame: 8, autocannon: 2 },
};

export interface Great {
  base: keyof typeof BASES;
  monsters: number;
  /** The machine sets out with the alarm and does not stop, in the first dark; else it stands, by night some days before. */
  drives: boolean;
  seed?: number;
}

/** The world right after the alarm, and what is ordered then. */
export function great({ base, monsters, drives, seed = 8 }: Great): { sim: Sim; world: World; orders: GameCommand[] } {
  const { modules, ...turrets } = BASES[base];
  const big = Math.round(monsters * raids.mix.share);
  const layout = layoutFrom({ ...PLAIN, modules, tier: battleConfig.battle.growth.tiers.length, walls: 3, doors: 2, turrets, steps: 'corners', otters: { count: 4, arms: 'steps', shooting: 5, mood: 50 }, monsters: {} });
  const { sim, world } = stage(layout, { [raids.mix.monster]: big, [raids.monster]: monsters - big }, 'east', seed);
  const b = world.state.battle;
  if (!b) throw new Error('no battle');
  const hour = (at: number): number => Math.round(at * hourTicks(battleConfig));
  const night = hour(24 * (era.lightDays - 3) + 20);
  if (drives) {
    // The second evening of the first dark: it begins with an empty land, and by today's rules no raid starts in it.
    b.startTick = hour(24 * (era.lightDays + 1) + 20);
    sim.step(world, []);
  }
  const { startTick } = b;
  b.startTick = night;
  sim.order(world, [{ type: 'debug.raid', count: monsters }]);
  if (drives) b.startTick = startTick;
  return { sim, world, orders: [{ type: 'lever.set', down: true }, ...(drives ? [{ type: 'travel.steer', dx: 1, dy: 0 } as const] : [])] };
}
