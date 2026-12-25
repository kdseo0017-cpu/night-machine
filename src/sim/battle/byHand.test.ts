/** Turrets aimed by hand [director 2026-12-25]: whom they burn, how long an order holds, and what ends it. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type StartDef } from '../../config';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import type { GameCommand } from '../types';
import { checkBattle } from './invariants';
import { bench, eventsOf, HOUSE, setAll, stageRaid, type Bench } from './testHelpers';
import type { Monster } from './types';

const B = battleConfig.battle;
const TICKS = battleConfig.tickRate;
const FLAME = B.weapons.flame!;
const FAR_OFF = 1e9;
/** A whole go of the fire and the rest after it, and a little more. */
const ROUND = Math.ceil((FLAME.burnSeconds + FLAME.restSeconds + 1) * TICKS);

/** Only these turrets, nobody else who shoots, and monsters that stand where they are put. */
function range(turrets: StartDef['turrets'], spots: [number, number][], hp = 1e6): { t: Bench; ms: Monster[] } {
  const t = bench(1, { start: { ...HOUSE, doors: [], turrets, objects: HOUSE.objects.filter((o) => !B.objects[o.def]?.onHull) } });
  const ms = stageRaid(t, spots, hp, 'shard');
  for (const m of ms) m.wake = FAR_OFF;
  setAll(t, { armed: false });
  t.step({ type: 'lever.set', down: true });
  return { t, ms };
}
const mine = [{ def: 'flame', x: 4, y: 0 }];
const aim = (t: Bench, m: Monster | null, ...at: [number, number][]): GameCommand => ({ type: 'turret.aim', tiles: (at.length > 0 ? at : ([[4, 0]] as const)).map(([x, y]) => t.at(x, y)), monster: m?.id ?? -1 });
/** Whom the flames of the next ticks were aimed at. */
const burned = (t: Bench, ticks: number, ms: Monster[]): number[] => [...new Set(eventsOf(t.run(ticks), 'flame').map((e) => ms.findIndex((m) => m.x === e.x && m.y === e.y)))];
const place = (t: Bench, m: Monster, x: number, y: number): void => void Object.assign(m, { x: t.b.deck.x + x, y: t.b.deck.y + y, toX: t.b.deck.x + x, toY: t.b.deck.y + y });

describe('a turret that is sent to a monster', () => {
  it('is only of a kind that the config allows: the flame turret, as the director decided', () => {
    expect(Object.keys(B.weapons).filter((id) => B.weapons[id]!.byHand)).toEqual(['flame']);
  });

  it('burns that one and not the nearest, through its rest too, and the nearest again when the order is taken back', () => {
    const { t, ms } = range(mine, [[4, -2], [1, -4]]);
    expect(burned(t, ROUND, ms)).toEqual([0]);
    t.step(aim(t, ms[1]!));
    expect(burned(t, 2 * ROUND, ms)).toEqual([1]);
    t.step(aim(t, null));
    expect([burned(t, ROUND, ms), t.b.byHand]).toEqual([[0], undefined]);
  });

  it('aims by itself while it does not see it, and comes back to it', () => {
    const { t, ms } = range(mine, [[4, -2], [1, -4]]);
    t.step(aim(t, ms[1]!));
    // Behind the machine, still in range.
    const y = FLAME.range - 1;
    expect(y).toBeLessThan(9);
    place(t, ms[1]!, 4, y);
    t.step();
    const board = t.b.byHand;
    expect(board).toEqual({ [t.at(4, 0)]: ms[1]!.id });
    place(t, ms[1]!, 9, 2);
    expect(burned(t, ROUND, ms)).toEqual([0]);
    place(t, ms[1]!, 1, -4);
    expect(burned(t, ROUND, ms)).toEqual([1]);
  });

  it('aims by itself again once it is dead or out of range, and does not go back to it', () => {
    const { t, ms } = range(mine, [[4, -2], [1, -4]]);
    t.step(aim(t, ms[1]!));
    place(t, ms[1]!, 4, -FLAME.range - 1);
    t.step();
    expect(t.b.byHand).toBeUndefined();
    place(t, ms[1]!, 1, -4);
    expect(burned(t, ROUND, ms)).toEqual([0]);
    t.step(aim(t, ms[1]!));
    Object.assign(ms[1]!, { hp: 0.001, heat: B.heat.most });
    t.run(2);
    expect([t.b.monsters.length, t.b.byHand]).toEqual([1, undefined]);
    expect(burned(t, ROUND, ms)).toEqual([0]);
  });

  it('is free again with the lever up, when it is wrecked and when the raid is over', () => {
    const ends: ((t: Bench, ms: Monster[]) => void)[] = [
      (t) => t.step({ type: 'lever.set', down: false }),
      (t) => t.step({ type: 'debug.wreck', tile: t.at(4, 0) }),
      (t, ms) => {
        for (const m of ms) Object.assign(m, { hp: 0.001, heat: B.heat.most });
        t.run(2);
        expect(t.b.raid).toBe(null);
      },
    ];
    for (const end of ends) {
      const { t, ms } = range(mine, [[4, -2], [1, -4]]);
      t.step(aim(t, ms[1]!));
      expect(t.b.byHand).toBeDefined();
      end(t, ms);
      expect(t.b.byHand).toBeUndefined();
      expect(checkBattle(t.world, t.config)).toEqual([]);
    }
  });

  it('several at once: whoever can takes the order, the others go on by themselves without a word', () => {
    const all: [number, number][] = [[2, 0], [6, 0], [4, 8]];
    const { t, ms } = range(all.map(([x, y]) => ({ def: 'flame', x, y })), [[4, -2], [3, -4]]);
    expect(t.reason(aim(t, ms[1]!, ...all))).toBe(null);
    expect(t.b.byHand).toEqual({ [t.at(2, 0)]: ms[1]!.id, [t.at(6, 0)]: ms[1]!.id });
    t.step(aim(t, null, ...all));
    expect(t.b.byHand).toBeUndefined();
  });

  it('refuses what cannot be, and only when none of the turrets can', () => {
    const { t, ms } = range([...mine, { def: 'turret', x: 6, y: 0 }], [[4, -2], [4, -FLAME.range - 1]]);
    const why = (c: GameCommand): string | null => t.reason(c);
    expect(why(aim(t, ms[0]!, [6, 0]))).toBe('notByHand');
    expect(why(aim(t, ms[0]!, [5, 0]))).toBe('noMount');
    expect(why(aim(t, ms[1]!))).toBe('outOfRange');
    expect(why({ type: 'turret.aim', tiles: [t.at(4, 0)], monster: 99999 })).toBe('noMonster');
    expect(why(aim(t, null))).toBe('unchanged');
    for (const tiles of [[], ['4'], 'x', [0.5]]) expect(why({ type: 'turret.aim', tiles, monster: 1 } as unknown as GameCommand)).toBe('badPayload');
    expect(why(aim(t, ms[0]!, [6, 0], [4, 0]))).toBe(null);
    expect(why(aim(t, ms[0]!))).toBe('unchanged');
    t.step({ type: 'debug.wreck', tile: t.at(4, 0) });
    expect(why(aim(t, ms[0]!))).toBe('wrecked');
    t.step({ type: 'lever.set', down: false });
    expect(why(aim(t, ms[0]!, [6, 0]))).toBe('leverUp');
  });

  it('the invariants find an order for the dead, for a gun that takes none and with the lever up', () => {
    const { t, ms } = range([...mine, { def: 'turret', x: 6, y: 0 }], [[4, -2], [1, -4]]);
    t.step(aim(t, ms[1]!));
    expect(checkBattle(t.world, t.config)).toEqual([]);
    t.b.byHand = { [t.at(4, 0)]: 99999, [t.at(6, 0)]: ms[0]!.id };
    expect(checkBattle(t.world, t.config).join()).toMatch(/does not live.*cannot be/);
    t.b.byHand = {};
    expect(checkBattle(t.world, t.config).join()).toContain('none at all');
  });

  it('a save in the middle of it goes on as it was', () => {
    const { t, ms } = range([...mine, { def: 'flame', x: 8, y: 0 }], [[4, -2], [6, -4]], 400);
    t.step(aim(t, ms[1]!, [4, 0], [8, 0]));
    t.run(TICKS);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < 2 * ROUND; i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});
