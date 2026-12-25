/** What a player orders in a raid beside the lever: where the otters stand, and that hurt ones come in. */
import type { GameConfig } from '../../src/config';
import type { World } from '../../src/core/types';
import type { GameCommand } from '../../src/sim/types';
import { away } from '../bots/people';
import { SIDES, raidSide, type Setup } from './layout';

export const POSTS = ['lever', 'oneInside', 'oneAway', 'inside'] as const;

/** Orders for `playRaid`. The otter that is kept back is the one furthest from the side the raid comes from. */
export function ordersOf(setup: Setup, config: GameConfig): (world: World) => GameCommand[] {
  const { retreat, posts } = setup.otters;
  if (!POSTS.includes(posts)) throw new Error(`otters.posts: ${POSTS.join(', ')}`);
  const sent = new Set<number>();
  let waiting: number[] | null = null;
  return (world) => {
    const b = world.state.battle;
    if (!b) return [];
    const { width } = world.state.map;
    if (!b.leverDown) return world.clock.tick - (b.records.at(-1)?.alarmTick ?? 0) >= setup.lever * config.tickRate ? [{ type: 'lever.set', down: true }] : [];
    const side = SIDES.indexOf(raidSide(world));
    /** How far toward the raid a place lies. */
    const toward = (x: number, y: number): number => [x, y, -x, -y][side] ?? 0;
    waiting ??= posts === 'lever' ? [] : [...b.otters].sort((p, q) => toward(p.x, p.y) - toward(q.x, q.y)).slice(0, posts === 'inside' ? b.otters.length : 1).map((o) => o.id);
    const next = waiting.shift();
    const kept = b.otters.find((o) => o.id === next && !o.down);
    if (kept) {
      const steps = b.objects.filter((o) => config.battle.objects[o.def]?.firingStep).map((o) => o.tile);
      const far = steps.sort((p, q) => toward(p % width, Math.floor(p / width)) - toward(q % width, Math.floor(q / width)))[0] ?? null;
      const tile = posts === 'oneAway' ? far : away(world, config, kept);
      return tile === null ? [] : [{ type: 'otter.move', otter: kept.id, tile }];
    }
    const hurt = b.otters.find((o) => !o.down && !sent.has(o.id) && o.hp < retreat * config.battle.otter.hp);
    if (!hurt) return [];
    sent.add(hurt.id);
    const tile = away(world, config, hurt);
    return tile === null ? [] : [{ type: 'otter.move', otter: hurt.id, tile }];
  };
}
