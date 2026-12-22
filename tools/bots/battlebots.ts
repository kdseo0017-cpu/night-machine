/**
 * Bots that play the first playable through the player's commands. A bot is a plain function of the world plus a
 * little memory of its own; it draws no random numbers.
 *
 * - weak: pulls the lever, repairs, calls the next raid. Never builds.
 * - normal: repairs, then spends on a turret and a generator level in turn.
 * - saver: repairs, builds nothing until it can pay for one mortar, then a turret and a generator level in turn.
 * - stepper: the same, after firing steps in the free corners and sides, so that every otter sees the raid.
 * - turrets, generator, mortars: put everything into one thing, to see whether mixing pays.
 * - mixed, mortarFirst: other mixes with mortars.
 */
import type { World } from '../../src/core';
import type { GameConfig } from '../../src/config';
import type { GameCommand } from '../../src/sim/types';

export type BotName = 'weak' | 'normal' | 'saver' | 'stepper' | 'turrets' | 'generator' | 'mortars' | 'mixed' | 'mortarFirst';

type Buy = 'turret' | 'mortar' | 'generator' | 'firingStep';
interface Plan {
  /** Bought once, before anything else. */
  first: readonly Buy[];
  /** Then this, over and over. */
  then: readonly Buy[];
}
/** What a bot saves up for, in order. */
const PLANS: Record<BotName, Plan> = {
  weak: { first: [], then: [] },
  normal: { first: [], then: ['turret', 'generator'] },
  saver: { first: ['mortar'], then: ['turret', 'generator'] },
  stepper: { first: ['firingStep', 'firingStep', 'firingStep', 'firingStep', 'firingStep', 'mortar'], then: ['turret', 'generator'] },
  turrets: { first: [], then: ['turret'] },
  generator: { first: [], then: ['generator'] },
  mortars: { first: [], then: ['mortar'] },
  mixed: { first: [], then: ['turret', 'mortar', 'generator'] },
  mortarFirst: { first: [], then: ['mortar', 'generator', 'turret', 'generator'] },
};
export const BOTS = Object.keys(PLANS) as readonly BotName[];

/** Wall tiles for new turrets, in the order they are filled (deck coordinates): middles first, then around. */
const SPOTS: readonly (readonly [number, number])[] = [
  [4, 0],
  [8, 4],
  [4, 8],
  [0, 4],
  [2, 0],
  [8, 2],
  [6, 8],
  [0, 6],
  [6, 0],
  [8, 6],
  [2, 8],
  [0, 2],
];

/** Floor for new firing steps: corners see over two walls; with the two sides, each face gets three steps. */
const STEP_SPOTS: readonly (readonly [number, number])[] = [
  [1, 1],
  [7, 1],
  [7, 7],
  [6, 7],
  [1, 3],
];

/** Seconds a person takes to react to the alarm and to the end of a raid, and to look around before the next one. */
const REACT = 2;
const LOOK_AROUND = 20;

export function battleBot(name: BotName, config: GameConfig): (world: World) => GameCommand[] {
  const { first, then } = PLANS[name];
  let bought = 0;
  let since = 0;
  let phase = '';
  let repaired = false;
  return (world) => {
    const b = world.state.battle;
    if (!b) return [];
    const now = `${b.raid ? 'raid' : 'calm'} ${b.leverDown ? 'down' : 'up'}`;
    if (now !== phase) {
      phase = now;
      since = world.clock.tick;
      repaired = false;
    }
    const waited = (world.clock.tick - since) / config.tickRate;
    if (b.raid) return !b.leverDown && waited >= REACT ? [{ type: 'lever.set', down: true }] : [];
    if (b.leverDown) return waited >= REACT ? [{ type: 'lever.set', down: false }] : [];
    if (!repaired) {
      repaired = true;
      const { base, mount } = world.state.map;
      const broken = Object.keys(b.damage).length > 0 || [...Object.values(base), ...Object.values(mount)].some((x) => x.wrecked);
      if (broken) return [{ type: 'repair.all' }];
    }
    const buy = bought < first.length ? first[bought] : then[(bought - first.length) % Math.max(1, then.length)];
    const command = buy && purchase(world, config, buy);
    if (command) {
      bought++;
      return [command];
    }
    const busy = b.jobs.length > 0 || b.otters.some((o) => o.resting > 0);
    return !busy && waited >= LOOK_AROUND ? [{ type: 'raid.call' }] : [];
  };
}

/** The command that buys it now, or null while the materials do not reach. */
function purchase(world: World, config: GameConfig, buy: Buy): GameCommand | null {
  const b = world.state.battle;
  if (!b) return null;
  const { power, structures, objects } = config.battle;
  if (buy === 'generator') {
    if (b.powerLevel >= power.maxLevel) return null;
    const cost = power.upgradeCosts[Math.min(b.powerLevel, power.upgradeCosts.length - 1)] ?? 0;
    return b.materials >= cost ? { type: 'generator.upgrade' } : null;
  }
  if (b.materials < (structures[buy]?.cost ?? objects[buy]?.cost ?? Infinity)) return null;
  const { map } = world.state;
  if (buy === 'firingStep') {
    for (const [x, y] of STEP_SPOTS) {
      const tile = (b.deck.y + y) * map.width + b.deck.x + x;
      if (!b.objects.some((o) => o.tile === tile) && !b.jobs.some((j) => j.tile === tile)) return { type: 'build.place', def: buy, tile };
    }
    return null;
  }
  for (const [x, y] of SPOTS) {
    const tile = (b.deck.y + y) * map.width + b.deck.x + x;
    if (map.mount[String(tile)] || map.base[String(tile)]?.wrecked !== false || b.jobs.some((j) => j.tile === tile)) continue;
    return { type: 'build.place', def: buy, tile };
  }
  return null;
}
