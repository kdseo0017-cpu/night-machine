/** Turrets aimed by hand [director 2026-12-25]: whom they fire at, how long an order holds, and what ends it. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import type { GameCommand } from '../types';
import { checkBattle } from './invariants';
import { bench, eventsOf, HOUSE, setAll, stageRaid, type Bench } from './testHelpers';
import type { Monster } from './types';

const B = battleConfig.battle;
const TICKS = battleConfig.tickRate;
const FLAME = B.weapons.flame!;
const TURRET = B.weapons.turret!;
const MORTAR = B.weapons.mortar!;
/** The numbers with a basic turret that takes no orders. */
const DEAF: Partial<BattleConfig> = { weapons: { ...B.weapons, turret: { ...TURRET, byHand: false } } };
const FAR_OFF = 1e9;
/** A whole go of the fire and the rest after it, and a little more. */
const ROUND = Math.ceil((FLAME.burnSeconds + FLAME.restSeconds + 1) * TICKS);

/** Only these turrets, nobody else who shoots, and monsters that stand where they are put. */
function range(turrets: StartDef['turrets'], spots: [number, number][], hp = 1e6, over: Partial<BattleConfig> = {}): { t: Bench; ms: Monster[] } {
  const t = bench(1, { ...over, start: { ...HOUSE, doors: [], turrets, objects: HOUSE.objects.filter((o) => !B.objects[o.def]?.onHull) } });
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
  it('can be of any kind that stands on a wall, but no gun of an otter', () => {
    expect(Object.keys(B.weapons).filter((id) => !B.weapons[id]!.byHand)).toEqual([B.otter.weapon]);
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

  it('is free again when the machine leaves its anchor, when it is wrecked and when the raid is over; the lever changes nothing', () => {
    const ends: ((t: Bench, ms: Monster[]) => void)[] = [
      (t) => {
        t.step({ type: 'lever.set', down: false });
        expect(t.b.byHand ?? t.b.byPlace).toBeDefined();
        t.step({ type: 'travel.set', moving: true });
        t.step();
      },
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
    const { t, ms } = range(all.map(([x, y]) => ({ def: 'turret', x, y })), [[4, -2], [3, -4]]);
    expect(t.reason(aim(t, ms[1]!, ...all))).toBe(null);
    expect(t.b.byHand).toEqual({ [t.at(2, 0)]: ms[1]!.id, [t.at(6, 0)]: ms[1]!.id });
    t.step(aim(t, null, ...all));
    expect(t.b.byHand).toBeUndefined();
  });

  it('refuses what cannot be, and only when none of the turrets can', () => {
    const { t, ms } = range([...mine, { def: 'turret', x: 6, y: 0 }, { def: 'mortar', x: 2, y: 0 }], [[4, -2], [4, -MORTAR.range - 1]], 1e6, DEAF);
    const why = (c: GameCommand): string | null => t.reason(c);
    expect(why(aim(t, ms[0]!, [6, 0]))).toBe('notByHand');
    expect(why(aim(t, ms[0]!, [5, 0]))).toBe('noMount');
    expect(why(aim(t, ms[1]!, [2, 0]))).toBe('outOfRange');
    expect(why({ type: 'turret.aim', tiles: [t.at(4, 0)], monster: 99999 })).toBe('noMonster');
    expect(why(aim(t, null))).toBe('unchanged');
    for (const tiles of [[], ['4'], 'x', [0.5]]) expect(why({ type: 'turret.aim', tiles, monster: 1 } as unknown as GameCommand)).toBe('badPayload');
    expect(why(aim(t, ms[0]!, [6, 0], [4, 0]))).toBe(null);
    expect(why(aim(t, ms[0]!))).toBe('unchanged');
    t.step({ type: 'debug.wreck', tile: t.at(4, 0) });
    expect(why(aim(t, ms[0]!))).toBe('wrecked');
    t.step({ type: 'lever.set', down: false });
    t.step({ type: 'travel.set', moving: true });
    expect(why(aim(t, ms[0]!, [6, 0]))).toBe('notAnchored');
  });

  it('the invariants find an order for the dead, for a gun that takes none and with the lever up', () => {
    const { t, ms } = range([...mine, { def: 'turret', x: 6, y: 0 }], [[4, -2], [1, -4]], 1e6, DEAF);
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

describe('a flame turret that is pointed at a place', () => {
  const hold = (t: Bench, x: number, y: number, ...at: [number, number][]): GameCommand => ({ type: 'turret.hold', tiles: (at.length > 0 ? at : ([[4, 0]] as const)).map(([a, b]) => t.at(a, b)), place: t.at(x, y) });
  /** Where the flames of a whole round were aimed at, on the machine's own grid. */
  const jets = (t: Bench, ticks = ROUND): string[] => [...new Set(eventsOf(t.run(ticks), 'flame').map((e) => `${e.x - t.b.deck.x},${e.y - t.b.deck.y}`))];
  /** Further off than it looks for anybody, and still in its heat. */
  const FAR = -FLAME.heatRange;

  it('heats those that it would not look for, as far as its heat goes, and by itself it never does', () => {
    expect(-FAR).toBeGreaterThan(FLAME.range);
    const { t, ms } = range(mine, [[4, FAR], [4, FAR - 1]]);
    expect(jets(t)).toEqual([]);
    t.step(hold(t, 4, -5));
    expect(jets(t)).toEqual(['4,-5']);
    expect(ms.map((m) => m.heat > 0)).toEqual([true, false]);
    expect(checkBattle(t.world, t.config)).toEqual([]);
  });

  it('a place beyond its heat gives the direction', () => {
    const { t, ms } = range(mine, [[4, -8]]);
    t.step(hold(t, 4, 3 * FAR));
    expect(jets(t)).toEqual([`4,${3 * FAR}`]);
    expect(ms[0]!.heat).toBeGreaterThan(0);
  });

  it('goes before the nearest, and aims by itself while nobody stands there; then it comes back', () => {
    const { t, ms } = range(mine, [[4, -8], [9, -1]]);
    expect(jets(t)).toEqual(['9,-1']);
    t.step(hold(t, 4, -5));
    expect(jets(t)).toEqual(['4,-5']);
    place(t, ms[0]!, 4, -FLAME.heatRange - 3);
    expect(jets(t)).toEqual(['9,-1']);
    expect(t.b.byPlace).toEqual({ [t.at(4, 0)]: t.at(4, -5) });
    place(t, ms[0]!, 4, -8);
    expect(jets(t)).toEqual(['4,-5']);
  });

  it('burns and rests as ever', () => {
    const { t } = range(mine, [[4, -8]]);
    t.step(hold(t, 4, -5));
    const ticks = Array.from({ length: 4 * ROUND }, () => eventsOf(t.step(), 'flame').length);
    // In each round it burns its seconds, a few bursts more or less at the ends.
    const per = (FLAME.burnSeconds / FLAME.shotSeconds) * ((4 * ROUND) / ((FLAME.burnSeconds + FLAME.restSeconds) * TICKS));
    expect(Math.abs(ticks.reduce((a, b) => a + b) - per)).toBeLessThanOrEqual(FLAME.burnSeconds / FLAME.shotSeconds);
  });

  it('one order takes the place of the other, and -1 takes back both', () => {
    const { t, ms } = range(mine, [[4, -2]]);
    const key = t.at(4, 0);
    t.step(hold(t, 1, -4));
    expect([t.b.byHand, t.b.byPlace]).toEqual([undefined, { [key]: t.at(1, -4) }]);
    t.step(aim(t, ms[0]!));
    expect([t.b.byHand, t.b.byPlace]).toEqual([{ [key]: ms[0]!.id }, undefined]);
    t.step(hold(t, 1, -4));
    expect([t.b.byHand, t.b.byPlace]).toEqual([undefined, { [key]: t.at(1, -4) }]);
    t.step(aim(t, null));
    expect([t.b.byHand, t.b.byPlace]).toEqual([undefined, undefined]);
  });

  it('sent to a monster that is out of its range it holds the place where that one stands, and does not follow it', () => {
    const { t, ms } = range(mine, [[4, -FLAME.range - 1]]);
    t.step(aim(t, ms[0]!));
    expect([t.b.byHand, t.b.byPlace]).toEqual([undefined, { [t.at(4, 0)]: t.at(4, -FLAME.range - 1) }]);
    place(t, ms[0]!, 5, -FLAME.range - 1);
    expect(jets(t)).toEqual([`4,${-FLAME.range - 1}`]);
  });

  it('out of its range and inside the machine is no such place', () => {
    const { t, ms } = range([{ def: 'flame', x: 0, y: 0 }], [[4, -2]]);
    place(t, ms[0]!, 7, 7);
    expect(Math.hypot(7, 7)).toBeGreaterThan(FLAME.range);
    expect(t.reason(aim(t, ms[0]!, [0, 0]))).toBe('outOfRange');
    expect(t.b.byPlace).toBeUndefined();
  });

  it('outlasts its dead and the lever, and ends with the anchor, with the turret and with the raid', () => {
    const ends: ((t: Bench, ms: Monster[]) => void)[] = [
      (t) => {
        t.step({ type: 'lever.set', down: false });
        expect(t.b.byHand ?? t.b.byPlace).toBeDefined();
        t.step({ type: 'travel.set', moving: true });
        t.step();
      },
      (t) => t.step({ type: 'debug.wreck', tile: t.at(4, 0) }),
      (t, ms) => {
        for (const m of ms) Object.assign(m, { hp: 0.001, heat: B.heat.most });
        t.run(2);
        expect(t.b.raid).toBe(null);
      },
    ];
    for (const end of ends) {
      const { t, ms } = range(mine, [[4, -8], [1, -4]]);
      t.step(hold(t, 4, -5));
      Object.assign(ms[0]!, { hp: 0.001, heat: B.heat.most });
      t.run(2);
      expect([t.b.monsters.length, t.b.byPlace]).toEqual([1, { [t.at(4, 0)]: t.at(4, -5) }]);
      end(t, ms);
      expect(t.b.byPlace).toBeUndefined();
      expect(checkBattle(t.world, t.config)).toEqual([]);
    }
  });

  it('refuses what cannot be, and only when none of the turrets can', () => {
    const { t } = range([...mine, { def: 'turret', x: 6, y: 0 }], [[4, -2]]);
    const why = (c: GameCommand): string | null => t.reason(c);
    expect(why(hold(t, 4, -5, [6, 0]))).toBe('monstersOnly');
    expect(why(hold(t, 4, -5, [5, 0]))).toBe('noMount');
    expect(why(hold(t, 4, 4))).toBe('notGround');
    expect(why({ type: 'turret.hold', tiles: [t.at(4, 0)], place: -1 })).toBe('notGround');
    for (const over of [{ tiles: [] }, { place: 0.5 }, { place: undefined }]) expect(why({ ...hold(t, 4, -5), ...over } as unknown as GameCommand)).toBe('badPayload');
    expect(why(hold(t, 4, -5, [6, 0], [4, 0]))).toBe(null);
    expect(why(hold(t, 4, -5))).toBe('unchanged');
    t.step({ type: 'debug.wreck', tile: t.at(4, 0) });
    expect(why(hold(t, 4, -5))).toBe('wrecked');
    t.step({ type: 'lever.set', down: false });
    t.step({ type: 'travel.set', moving: true });
    expect(why(hold(t, 4, -5))).toBe('notAnchored');
  });

  it('is refused toward ground that its fire never reaches, and keeps the order it has', () => {
    const { t, ms } = range([...mine, { def: 'flame', x: 4, y: 8 }], [[4, -2]]);
    // Behind the machine, whether the click is on the ground or on a monster there.
    const behind = t.b.deck.size + 3;
    t.step(hold(t, 1, -4));
    expect(t.reason(hold(t, 4, behind))).toBe('noFire');
    place(t, ms[0]!, 4, behind);
    expect(t.reason(aim(t, ms[0]!, [4, 0]))).toBe('noFire');
    expect(t.b.byPlace).toEqual({ [t.at(4, 0)]: t.at(1, -4) });
    // The one on that side takes the same order, and the other keeps its own.
    t.step(hold(t, 4, behind, [4, 0], [4, 8]));
    expect(t.b.byPlace).toEqual({ [t.at(4, 0)]: t.at(1, -4), [t.at(4, 8)]: t.at(4, behind) });
  });

  it('is as urgent as the monsters in its cone, wherever the place is', () => {
    const claim = (t: Bench): { away: number; worth: number } => {
      t.b.aiming = {};
      const [on] = eventsOf(t.step(), 'turrets.power').flatMap((e) => e.turrets);
      return { away: on!.away, worth: on!.worth };
    };
    const { t, ms } = range(mine, [[4, -3], [4, -6]]);
    const before = claim(t);
    t.step(hold(t, 4, -30));
    expect(claim(t)).toEqual(before);
    place(t, ms[0]!, 4, -8);
    // The nearer of the two counts now, and both are burned.
    expect(claim(t)).toEqual({ away: 36, worth: before.worth });
  });

  it('a save in the middle of it goes on as it was', () => {
    const { t } = range([...mine, { def: 'flame', x: 8, y: 0 }], [[4, -8], [6, -4]], 400);
    t.step(hold(t, 4, -5, [4, 0], [8, 0]));
    t.run(TICKS);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    expect(copy.state.battle!.byPlace).toEqual(t.b.byPlace);
    for (let i = 0; i < 2 * ROUND; i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });

  it('the invariants find one for the wrong turret, on the machine, beside another order, and none at all', () => {
    const { t, ms } = range([...mine, { def: 'turret', x: 6, y: 0 }], [[4, -2]]);
    const said = (): string => checkBattle(t.world, t.config).join();
    t.b.byPlace = { [t.at(6, 0)]: t.at(4, -5), [t.at(4, 0)]: t.at(4, 4) };
    t.b.byHand = { [t.at(4, 0)]: ms[0]!.id };
    expect(said()).toMatch(/cannot be/);
    expect(said()).toMatch(/no ground outside/);
    expect(said()).toMatch(/sent to a monster and pointed at a place/);
    t.b.byPlace = {};
    expect(said()).toContain('none at all');
  });
});

describe('a basic turret that is sent to a monster', () => {
  it('shoots at that one behind the others, and by itself at the nearest', () => {
    const { t, ms } = range([{ def: 'turret', x: 4, y: 0 }], [[4, -2], [4, -3], [4, -7]]);
    const shot = (): number[] => [...new Set(eventsOf(t.run(4 * TICKS), 'shot').map((e) => ms.findIndex((m) => m.id === e.target)))];
    expect(shot()).toEqual([0]);
    t.step(aim(t, ms[2]!));
    expect(shot()).toEqual([2]);
    t.step(aim(t, null));
    expect(shot()).toEqual([0]);
  });
});

describe('a mortar that is sent to a monster', () => {
  const alone: StartDef['turrets'] = [{ def: 'mortar', x: 4, y: 0 }];
  /** Time for a new target, a shot and its flight. */
  const SHOTS = Math.ceil((2 * MORTAR.shotSeconds + MORTAR.flightSeconds) * TICKS) + 2;
  const spots = (t: Bench): string[] => [...new Set(eventsOf(t.run(SHOTS), 'shell.fired').map((e) => `${e.x - t.b.deck.x},${e.y - t.b.deck.y}`))];
  /** Three abreast and one behind them. A shell gets all three from several tiles, of which it takes the one nearest the machine: BEST. */
  const BEST = '4,-4';
  const CROWD: [number, number][] = [[3, -5], [4, -5], [5, -5], [4, -10]];

  it('fires at the tile where that one stands, and not where a shell hits the most', () => {
    const { t, ms } = range(alone, CROWD);
    expect(spots(t)).toEqual([BEST]);
    t.step(aim(t, ms[3]!));
    expect(spots(t)).toEqual(['4,-10']);
  });

  it('does not aim ahead: who has left the tile when the shell lands is not hit right on', () => {
    const { t, ms } = range(alone, CROWD);
    t.step(aim(t, ms[3]!));
    const { hp } = ms[3]!;
    for (let i = 0; i < 2 * SHOTS && t.b.shells.length === 0; i++) t.step();
    expect(t.b.shells.map((s) => [s.x - t.b.deck.x, s.y - t.b.deck.y])).toEqual([[4, -10]]);
    place(t, ms[3]!, 4, -10 - MORTAR.blast - 1);
    t.run(Math.ceil(MORTAR.flightSeconds * TICKS) + 1);
    expect([ms[3]!.hp, t.b.byHand]).toEqual([hp, { [t.at(4, 0)]: ms[3]!.id }]);
  });

  it('needs only somebody who sees it, and chooses by itself while nobody does', () => {
    const behind: [number, number] = [4, 11];
    const helped = range([...alone, { def: 'turret', x: 0, y: 8 }], [...CROWD, behind]);
    helped.t.step(aim(helped.t, helped.ms[4]!));
    expect(spots(helped.t)).toEqual([behind.join()]);
    // The turret there is gone, and no otter looks over the wall any more.
    helped.t.step({ type: 'debug.wreck', tile: helped.t.at(0, 8) }, { type: 'crew.stance', stance: 'inside' });
    helped.t.run(SHOTS);
    expect(helped.t.b.byHand).toEqual({ [helped.t.at(4, 0)]: helped.ms[4]!.id });
    expect(spots(helped.t)).toEqual([BEST]);
  });

  it('nearer than its least range is out of its range', () => {
    const { t, ms } = range(alone, CROWD);
    t.step(aim(t, ms[3]!));
    place(t, ms[3]!, 4, -MORTAR.minRange + 1);
    t.step();
    expect([t.b.byHand, t.reason(aim(t, ms[3]!))]).toEqual([undefined, 'outOfRange']);
    t.b.byHand = { [t.at(4, 0)]: ms[3]!.id };
    expect(checkBattle(t.world, t.config).join()).toContain('out of its range');
  });
});
