/** Otters that are told whom to shoot at [director 2026-12-26]: whom they shoot at, from where, how long it holds, and what ends it. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import type { GameCommand } from '../types';
import { NOBODY } from './byHand';
import { checkBattle } from './invariants';
import { bench, eventsOf, HOUSE, stageRaid, type Bench } from './testHelpers';
import type { Monster, Otter } from './types';

const B = battleConfig.battle;
const GUN = B.weapons[B.otter.weapon]!;
/** Time for some shots of an otter in any mood. */
const SHOTS = Math.ceil(4 * GUN.shotSeconds * battleConfig.tickRate);
/** The step at the north wall and the one at the south wall of the house, and a place from which nobody sees out. */
const NORTH: [number, number] = [4, 1];
const SOUTH: [number, number] = [5, 7];
const INSIDE: [number, number] = [2, 3];
/** Two before the north wall, the first nearer to the step; and the edge of the gun's range. */
const TWO: [number, number][] = [[4, -2], [2, -4]];
const BEYOND = NORTH[1] - Math.floor(GUN.range) - 1;

const aim = (o: Otter | Otter[], m: Monster | null): GameCommand => ({ type: 'otter.aim', otters: [o].flat().map((x) => x.id), monster: m?.id ?? NOBODY });
const put = (t: Bench, who: { x: number; y: number; toX: number; toY: number }, x: number, y: number): void => void Object.assign(who, { x: t.b.deck.x + x, y: t.b.deck.y + y, toX: t.b.deck.x + x, toY: t.b.deck.y + y });

/** A raid without turrets, the otters in combat gear where they were sent, and monsters that stand where they are put. */
function fight(spots: [number, number][], places: [number, number][] = [NORTH, INSIDE, [3, 7]], hp = 1e6): { t: Bench; ms: Monster[]; os: Otter[] } {
  const t = bench(1, { start: { ...HOUSE, doors: [], turrets: [], objects: HOUSE.objects.filter((o) => !B.objects[o.def]?.onHull) } });
  const ms = stageRaid(t, spots, hp, 'shard');
  for (const m of ms) m.wake = 1e9;
  t.step({ type: 'lever.set', down: true });
  t.b.otters.forEach((o, i) => {
    const [x, y] = places[i]!;
    put(t, o, x, y);
    Object.assign(o, { outfit: 'gear', swapping: 0, cost: 0, progress: 0, post: -1, order: t.at(x, y), hunger: 100, rest: 100 });
  });
  t.sim.dropDerived(t.world);
  t.step();
  return { t, ms, os: t.b.otters };
}
/** Whom this otter shoots at in the next ticks. */
const hits = (t: Bench, o: Otter, ms: Monster[], ticks = SHOTS): number[] => [...new Set(eventsOf(t.run(ticks), 'shot').filter((e) => e.shooter === o.id).map((e) => ms.findIndex((m) => m.id === e.target)))];

describe('an otter that is told to shoot at a monster', () => {
  it('shoots at that one and not at the nearest, does not leave its place, and takes the nearest again when it is let go', () => {
    const { t, ms, os: [o] } = fight(TWO);
    expect(hits(t, o!, ms)).toEqual([0]);
    t.step(aim(o!, ms[1]!));
    expect([hits(t, o!, ms), t.at(...NORTH)]).toEqual([[1], o!.y * t.world.state.map.width + o!.x]);
    t.step(aim(o!, null));
    expect([hits(t, o!, ms), o!.sentAt]).toEqual([[0], NOBODY]);
  });

  it('shoots at one aboard just as well', () => {
    const { t, ms, os } = fight([[4, -2], [2, 4]]);
    const o = os[1]!;
    t.step(aim(o, ms[1]!));
    expect(hits(t, o, ms)).toEqual([1]);
  });

  it('aims by itself again once it is dead or out of range, and does not go back to it', () => {
    const { t, ms, os: [o] } = fight(TWO);
    t.step(aim(o!, ms[1]!));
    put(t, ms[1]!, NORTH[0], BEYOND);
    t.step();
    expect(o!.sentAt).toBe(NOBODY);
    put(t, ms[1]!, ...TWO[1]!);
    expect(hits(t, o!, ms)).toEqual([0]);
    t.step(aim(o!, ms[1]!));
    ms[1]!.hp = 0.001;
    t.until(() => t.b.monsters.length === 1, 20 * SHOTS);
    expect(o!.sentAt).toBe(NOBODY);
    expect(hits(t, o!, ms)).toEqual([0]);
  });

  it('takes another while it does not see its own, and comes back to it', () => {
    const { t, ms, os: [o] } = fight(TWO);
    t.step(aim(o!, ms[1]!));
    // Before the west wall, which hides it from this step, and still in range.
    put(t, ms[1]!, -2, 5);
    expect([hits(t, o!, ms), o!.sentAt]).toEqual([[0], ms[1]!.id]);
    put(t, ms[1]!, ...TWO[1]!);
    expect(hits(t, o!, ms)).toEqual([1]);
  });

  it('that is sent elsewhere takes its target along if it can hit it from there, else it aims by itself', () => {
    // Aboard, in the middle of the floor: both see it.
    const stays = fight([[2, 5]], [INSIDE, [7, 5], [7, 6]]);
    const [a] = stays.os;
    stays.t.step(aim(a!, stays.ms[0]!));
    stays.t.step({ type: 'otter.move', otter: a!.id, tile: stays.t.at(3, 6) });
    stays.t.until(() => a!.y * stays.t.world.state.map.width + a!.x === stays.t.at(3, 6) && a!.cost === 0, 300);
    expect(a!.sentAt).toBe(stays.ms[0]!.id);

    const { t, ms, os: [o] } = fight(TWO);
    t.step(aim(o!, ms[1]!));
    t.step({ type: 'otter.move', otter: o!.id, tile: t.at(...SOUTH) });
    expect(o!.sentAt).toBe(ms[1]!.id);
    t.until(() => o!.y * t.world.state.map.width + o!.x === t.at(...SOUTH) && o!.cost === 0, 600);
    expect(o!.sentAt).toBe(NOBODY);
  });

  it('while it walks it is asked about the place it goes to', () => {
    const { t, ms, os } = fight(TWO, [INSIDE, SOUTH, [3, 7]]);
    const o = os[0]!;
    expect(t.reason(aim(o, ms[1]!))).toBe('noSight');
    t.step({ type: 'otter.move', otter: o.id, tile: t.at(...NORTH) }, aim(o, ms[1]!));
    t.until(() => o.cost === 0 && o.y * t.world.state.map.width + o.x === o.order, 600);
    expect([o.sentAt, hits(t, o, ms)]).toEqual([ms[1]!.id, [1]]);
  });

  it('forgets it when it goes down, when it is called off, and at the end of the raid', () => {
    const ends: ((t: Bench, o: Otter, ms: Monster[]) => void)[] = [
      (t, o) => {
        // The next bit of blood it loses is its last.
        Object.assign(o, { hp: 0.001, bleeding: 1 });
        t.until(() => o.down, SHOTS);
        expect(o.down).toBe(true);
      },
      (t) => t.step({ type: 'lever.set', down: false }),
      (t, _, ms) => {
        for (const m of ms) m.hp = 0.001;
        t.until(() => t.b.raid === null, 40 * SHOTS);
      },
    ];
    for (const end of ends) {
      const { t, ms, os: [o] } = fight(TWO);
      t.step(aim(o!, ms[1]!));
      end(t, o!, ms);
      expect(o!.sentAt).toBe(NOBODY);
      expect(checkBattle(t.world, t.config)).toEqual([]);
    }
  });

  it('holds with the lever up for one that keeps its combat gear', () => {
    const { t, ms, os: [o] } = fight(TWO);
    o!.armed = true;
    t.step(aim(o!, ms[1]!));
    t.step({ type: 'lever.set', down: false });
    expect(o!.sentAt).toBe(ms[1]!.id);
    t.step({ type: 'otter.arm', otter: o!.id, on: false });
    expect(o!.sentAt).toBe(NOBODY);
  });

  it('several at once: whoever can takes the order, the others go on by themselves without a word', () => {
    const { t, ms, os } = fight(TWO);
    expect(t.reason(aim(os, ms[1]!))).toBe(null);
    expect(os.map((o) => o.sentAt)).toEqual([ms[1]!.id, NOBODY, NOBODY]);
  });

  it('refuses what cannot be hit, and says why', () => {
    const { t, ms, os } = fight([...TWO, [NORTH[0], BEYOND]]);
    const [o, inside] = os;
    expect(t.reason(aim(o!, ms[2]!))).toBe('outOfRange');
    expect(t.reason(aim(inside!, ms[1]!))).toBe('noSight');
    expect(t.reason({ type: 'otter.aim', otters: [o!.id], monster: 99999 })).toBe('noMonster');
    expect(t.reason({ type: 'otter.aim', otters: [99999], monster: ms[1]!.id })).toBe('noOtter');
    expect(t.reason(aim(o!, null))).toBe('unchanged');
    for (const otters of [[], ['4'], 'x', [0.5]]) expect(t.reason({ type: 'otter.aim', otters, monster: 1 } as unknown as GameCommand)).toBe('badPayload');
    o!.outfit = 'work';
    expect(t.reason(aim(o!, ms[1]!))).toBe('notGeared');
  });

  it('the invariants find an order for the dead and for one without its gear', () => {
    const { t, ms, os } = fight(TWO);
    os[0]!.sentAt = 99999;
    expect(checkBattle(t.world, t.config).join()).toContain('does not live');
    Object.assign(os[0]!, { sentAt: ms[0]!.id, outfit: 'work' });
    expect(checkBattle(t.world, t.config).join()).toContain('is to shoot at a monster and cannot');
  });

  it('a save in the middle of it goes on as it was', () => {
    const { t, ms, os: [o] } = fight(TWO, undefined, 60);
    t.step(aim(o!, ms[1]!));
    t.run(SHOTS);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < 6 * SHOTS; i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});
