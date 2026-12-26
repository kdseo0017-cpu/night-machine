/** Fighting on the move (docs/DECISIONS.md, addenda 46 and 47): who fires in which phase, how well, where shells land, and what runs dry or grows dark meanwhile. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import type { GameEvent } from '../types';
import { readBattle, type Battle, type Board } from './battle';
import { hourTicks } from './calendar';
import { fallsBehind, otterHit } from './guns';
import { checkBattle, checkHeat, checkPower, markBattle } from './invariants';
import { readPower } from './power';
import { BARE, bench, CORNERS, eventsOf, HOUSE, objectOf, rolling, setAll, setHour, stageRaid, type Bench } from './testHelpers';
import { goalOf } from './travel';
import type { Monster, Travel } from './types';

const B = battleConfig.battle;
const { accuracy, foldSeconds, lowerSeconds, speed } = B.travel;
const GUN = B.weapons.turret!;
const MORTAR = B.weapons.mortar!;
const FLAME = B.weapons.flame!;
const FAR_OFF = 1e9;
const DARK = B.era.lightDays * B.time.hoursPerDay;
/** No dark era, nothing on the ground, fuel for a day, and blows that break nothing. */
const ROAD: Partial<BattleConfig> = { ...BARE, era: { ...B.era, on: false }, monsters: { ...B.monsters, shard: { ...B.monsters.shard!, wallDamage: 1e-3 } } };
const FULL: Partial<StartDef> = { fuel: 300 };
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;

/** Only these turrets, no otter who shoots, monsters that stand where they are put, and the lever where it is wanted. */
function range(turrets: StartDef['turrets'], spots: [number, number][], down = true, over: Partial<BattleConfig> = {}): { t: Bench; ms: Monster[] } {
  const t = bench(1, { ...ROAD, ...over, start: { ...HOUSE, ...FULL, doors: [], turrets, objects: HOUSE.objects.filter((o) => !B.objects[o.def]?.onHull) } });
  const ms = stageRaid(t, spots, 1e6, 'shard');
  for (const m of ms) m.wake = FAR_OFF;
  setAll(t, { armed: false });
  if (down) t.step({ type: 'lever.set', down: true });
  return { t, ms };
}
const basic = [{ def: 'turret', x: 4, y: 0 }];
const depart = { type: 'travel.steer', dx: 1, dy: 0 } as const;
const stop = { type: 'travel.set', moving: false } as const;
/** Keeps monsters on their feet at these places of the deck's own ground, as if they kept up with the machine. */
function keep(t: Bench, ms: readonly Monster[], spots: readonly [number, number][]): void {
  for (const [i, m] of ms.entries()) {
    const [x, y] = spots[i]!;
    Object.assign(m, { x: t.b.deck.x + x, toX: t.b.deck.x + x, y: t.b.deck.y + y, toY: t.b.deck.y + y, role: 'walk', progress: 0 });
  }
}
/** Shots, bursts and shells of turrets. */
const fired = (events: readonly GameEvent[]): GameEvent[] => events.filter((e) => (e.type === 'shot' && e.weapon !== B.otter.weapon) || e.type === 'flame' || e.type === 'shell.fired');
const phases = (events: GameEvent[]): Travel['phase'][] => eventsOf(events, 'travel.changed').map((e) => e.phase);

describe('decided numbers (docs/DECISIONS.md, addendum 46)', () => {
  it('are pinned here and nowhere else', () => {
    expect(accuracy).toEqual({ anchored: 1, held: 0.9, ground: 0.5 });
  });
});

describe('the lever and the road', () => {
  it('the machine starts, drives and anchors in a raid with the lever down, and pulling it changes nothing about the way', () => {
    const { t } = range(basic, [[4, -3]]);
    const out = [...t.step(depart), ...t.until(() => t.b.travel.phase === 'moving', t.seconds(foldSeconds + 1))];
    expect([t.b.leverDown, phases(out)]).toEqual([true, ['folding', 'moving']]);
    t.step({ type: 'lever.set', down: false });
    t.step({ type: 'lever.set', down: true });
    expect([t.b.leverDown, t.b.travel.phase, t.b.travel.way?.on]).toEqual([true, 'moving', true]);
    const back = [...t.step(stop), ...t.until(() => t.b.travel.phase === 'anchored', t.seconds(lowerSeconds + 1))];
    expect([t.b.leverDown, phases(back)]).toEqual([true, ['lowering', 'anchored']]);
  });
});

describe('turrets', () => {
  for (const down of [true, false]) {
    it(`fire while the machine drives, with the lever ${down ? 'down' : 'up and the power that the home leaves'}`, () => {
      const spots: [number, number][] = [[4, -3]];
      const { t, ms } = range([...basic, { def: 'mortar', x: 0, y: 8 }], spots, down);
      rolling(t);
      const events: GameEvent[] = [];
      for (let i = 0; i < t.seconds(6); i++) {
        keep(t, ms, spots);
        events.push(...t.step());
      }
      expect(t.b.travel.phase).toBe('moving');
      expect(readPower(board(t)).spare).toBeGreaterThanOrEqual(GUN.draw);
      expect(fired(events).some((e) => e.type === 'shot')).toBe(true);
    });
  }

  it('fire on a flame that reaches as far as at the anchor', () => {
    const spots: [number, number][] = [[4, -FLAME.range]];
    const { t, ms } = range([{ def: 'flame', x: 4, y: 0 }], spots);
    rolling(t);
    for (let i = 0; i < t.seconds(2); i++) {
      keep(t, ms, spots);
      t.step();
    }
    expect(ms[0]!.heat).toBeGreaterThan(0);
  });

  it('are silent for the whole time in which the anchor folds and in which it is lowered; the otters go on', () => {
    const t = bench(1, { ...ROAD, start: { ...CORNERS, ...FULL, turrets: [...CORNERS.turrets.slice(0, 2), { def: 'mortar', x: 0, y: 8 }, { def: 'flame', x: 8, y: 8 }] } });
    const ms = stageRaid(t, [[4, -4], [9, 11], [12, 4], [-4, 4]], 1e6);
    for (const m of ms) m.wake = FAR_OFF;
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.some((o) => o.outfit === 'gear' && o.swapping === 0), t.seconds(20));
    t.run(t.seconds(8));
    const said = { folding: { turrets: 0, otters: 0 }, lowering: { turrets: 0, otters: 0 }, moving: { turrets: 0, otters: 0 }, anchored: { turrets: 0, otters: 0 } };
    const watch = (done: () => boolean): void => {
      for (let i = 0; i < t.seconds(20) && !done(); i++) {
        const events = t.step();
        const { phase } = t.b.travel;
        said[phase].turrets += fired(events).length;
        said[phase].otters += eventsOf(events, 'shot').filter((e) => e.weapon === B.otter.weapon).length;
        if (phase === 'folding' || phase === 'lowering') expect(t.b.aiming).toEqual({});
        else expect(t.b.loading).toBe(undefined);
      }
    };
    t.step(depart);
    const from = t.world.clock.tick;
    watch(() => t.b.travel.phase === 'moving');
    expect(t.world.clock.tick - from).toBe(t.seconds(foldSeconds) - 1);
    // Not so long that they are left behind.
    let ticks = 0;
    watch(() => ++ticks > t.seconds(3));
    t.step(stop);
    watch(() => t.b.travel.phase === 'anchored');
    ticks = 0;
    watch(() => ++ticks > t.seconds(3));
    expect([said.folding.turrets, said.lowering.turrets]).toEqual([0, 0]);
    expect(Math.min(said.folding.otters, said.lowering.otters, said.moving.turrets, said.anchored.turrets)).toBeGreaterThan(0);
  });

  it('reload meanwhile and fire at once when it is over: a mortar is not silent for longer than the anchor takes', () => {
    const t = bench(1, { ...ROAD, start: { ...CORNERS, ...FULL, turrets: [{ def: 'mortar', x: 0, y: 8 }, { def: 'turret', x: 8, y: 8 }] } });
    for (const m of stageRaid(t, [[4, 14], [5, 14]], 1e6)) m.wake = FAR_OFF;
    t.step({ type: 'lever.set', down: true });
    t.run(t.seconds(6));
    t.step(depart);
    t.until(() => t.b.travel.phase === 'moving', t.seconds(foldSeconds));
    const out = [...t.step(), ...t.step()];
    expect([eventsOf(out, 'shell.fired').length, eventsOf(out, 'shot').filter((e) => e.weapon === 'turret').length]).toEqual([1, 1]);
  });

  it('that are silent for a moment only have reloaded by that moment, and nothing without the generator', () => {
    for (const runs of [true, false]) {
      const t = bench(1, { ...ROAD, start: { ...CORNERS, ...FULL, turrets: [{ def: 'mortar', x: 0, y: 8 }] } });
      for (const m of stageRaid(t, [[4, 14], [5, 14]], 1e6)) m.wake = FAR_OFF;
      const key = String(t.at(0, 8));
      t.step({ type: 'lever.set', down: true });
      t.until(() => t.b.aiming[key]?.reload === 100, t.seconds(12));
      t.b.fuel.running = runs;
      t.step(depart);
      t.run(9);
      t.step(stop);
      t.until(() => t.b.travel.phase === 'anchored', t.seconds(2));
      // Ten ticks one way and as many back, the last of which is over when it stands.
      expect(runs ? Math.abs(t.b.aiming[key]!.reload - 80) <= 1 : t.b.loading?.[key] ?? t.b.aiming[key]?.reload).toBe(runs ? true : 100);
    }
  });

  it('go on with what they were told: an order at a monster and a direction outlast the folding, the road and the anchor', () => {
    const { t, ms } = range([...basic, { def: 'flame', x: 0, y: 4 }], [[4, -5], [4, -2]]);
    // Pointed to the west, where nobody stands.
    t.step({ type: 'turret.aim', tiles: [t.at(4, 0)], monster: ms[0]!.id }, { type: 'turret.hold', tiles: [t.at(0, 4)], place: t.at(-4, 4) });
    const orders = structuredClone([t.b.byHand, t.b.byPlace]);
    t.step(depart);
    const spots: [number, number][] = [[4, -5], [4, -2]];
    const targets = new Set<number>();
    for (let i = 0; i < t.seconds(foldSeconds + 4); i++) {
      keep(t, ms, spots);
      for (const e of eventsOf(t.step(), 'shot')) if (e.weapon === 'turret') targets.add(e.target);
    }
    expect([t.b.travel.phase, [...targets]]).toEqual(['moving', [ms[0]!.id]]);
    t.step(stop);
    for (let i = 0; i < t.seconds(lowerSeconds + 1); i++) {
      keep(t, ms, spots);
      t.step();
    }
    expect([t.b.travel.phase, t.b.byHand, t.b.byPlace]).toEqual(['anchored', ...orders]);
    // And they take new ones on the road.
    t.step(depart);
    t.step({ type: 'turret.aim', tiles: [t.at(4, 0)], monster: ms[1]!.id });
    expect(t.b.byHand).toEqual({ [t.at(4, 0)]: ms[1]!.id });
  });
});

describe('three steps of accuracy', () => {
  /** The share of a turret's shots that hit: `held` = the monsters hang on the wall. */
  const rate = (drives: boolean, held: boolean): number => {
    const spots: [number, number][] = held ? [[3, -1], [4, -1], [5, -1]] : [[4, -3]];
    const { t, ms } = range(basic, spots);
    if (held) {
      for (const m of ms) m.wake = 0;
      t.run(t.seconds(4));
    }
    if (drives) rolling(t);
    const events: GameEvent[] = [];
    for (let i = 0; i < t.seconds(500); i++) {
      if (!held) keep(t, ms, spots);
      events.push(...t.step());
    }
    const shots = eventsOf(events, 'shot');
    expect(shots.length).toBeGreaterThan(900);
    return shots.filter((e) => e.hit).length / shots.length;
  };

  it('a turret hits as its gun says at the anchor, a little less at the wall and much less on the ground while the machine drives', () => {
    expect(Math.abs(rate(false, false) - GUN.hitChance * accuracy.anchored)).toBeLessThan(0.05);
    expect(Math.abs(rate(true, true) - GUN.hitChance * accuracy.held)).toBeLessThan(0.05);
    expect(Math.abs(rate(true, false) - GUN.hitChance * accuracy.ground)).toBeLessThan(0.05);
  });

  it('an otter the same, and with its full accuracy while the anchor folds and is lowered', () => {
    const { t, ms: [m] } = range([], [[4, -3]]);
    const g = board(t) as Battle;
    const o = t.b.otters[0]!;
    const gun = B.weapons[B.otter.weapon]!;
    const chance = (phase: Travel['phase'], role: Monster['role']): number => {
      t.b.travel.phase = phase;
      m!.role = role;
      return otterHit(g, o, gun, m!);
    };
    const full = chance('anchored', 'walk');
    for (const phase of ['folding', 'lowering', 'anchored'] as const) for (const role of ['walk', 'strike'] as const) expect(chance(phase, role)).toBe(full);
    expect(chance('moving', 'walk')).toBeCloseTo(full * accuracy.ground);
    for (const role of ['strike', 'push', 'toCrowd', 'stepUp'] as const) expect(chance('moving', role)).toBeCloseTo(full * accuracy.held);
    // One that is inside comes along on its feet.
    Object.assign(m!, { x: t.b.deck.x + 4, toX: t.b.deck.x + 4, y: t.b.deck.y + 4, toY: t.b.deck.y + 4 });
    expect(chance('moving', 'walk')).toBeCloseTo(full * accuracy.held);
  });
});

describe('a shell', () => {
  const mortar = [{ def: 'mortar', x: 0, y: 8 }];
  /** One step of the machine is this many ticks. */
  const flight = Math.round(MORTAR.flightSeconds * battleConfig.tickRate);

  it('belongs to the ground only when more than half of those in its blast are on the ground', () => {
    const { t, ms } = range(mortar, [[4, -2], [4, -1], [5, -1], [20, 4]]);
    const g = board(t);
    const spot = { x: t.b.deck.x + 4, y: t.b.deck.y - 1 };
    const with_ = (...roles: Monster['role'][]): boolean => {
      roles.forEach((role, i) => (ms[i]!.role = role));
      return fallsBehind(g, MORTAR, spot);
    };
    expect(with_('walk', 'walk', 'walk')).toBe(true);
    expect(with_('walk', 'walk', 'strike')).toBe(true);
    expect(with_('walk', 'strike', 'strike')).toBe(false);
    expect(with_('push', 'strike', 'strike')).toBe(false);
    // Half and half is not most.
    t.b.monsters = t.b.monsters.filter((m) => m !== ms[2]);
    expect(with_('walk', 'strike')).toBe(false);
  });

  it('at those on the ground falls behind the machine by what it drives meanwhile', () => {
    const spots: [number, number][] = [[4, -5], [5, -5]];
    const { t, ms } = range(mortar, spots);
    rolling(t);
    let aimed: { x: number; y: number; from: number; land: number } | null = null;
    let landed: { x: number; y: number } | null = null;
    for (let i = 0; i < t.seconds(20) && !landed; i++) {
      keep(t, ms, spots);
      const events = t.step();
      const [f] = eventsOf(events, 'shell.fired');
      const [l] = eventsOf(events, 'shell.landed');
      if (f && !aimed) {
        expect(f.ground).toBe(true);
        aimed = { x: f.x, y: f.y, from: t.b.travel.x, land: f.land };
      }
      if (l) landed = { x: l.x, y: l.y };
    }
    const driven = t.b.travel.x - aimed!.from;
    expect(Math.abs(driven - speed * MORTAR.flightSeconds)).toBeLessThanOrEqual(1);
    expect(driven).toBeGreaterThan(0);
    expect(landed).toEqual({ x: aimed!.x - driven, y: aimed!.y });
  });

  it('at those that hang on the wall lands where it was aimed', () => {
    const { t, ms } = range(mortar, [[3, -1], [4, -1], [5, -1]]);
    for (const m of ms) m.wake = 0;
    t.run(t.seconds(4));
    rolling(t);
    const events = t.run(t.seconds(20));
    const all = eventsOf(events, 'shell.fired').filter((e) => e.land < t.world.clock.tick);
    expect(all.length).toBeGreaterThan(2);
    expect(all.every((e) => !e.ground)).toBe(true);
    expect(eventsOf(events, 'shell.landed').slice(-all.length).map((e) => [e.x, e.y, e.hits > 0])).toEqual(all.map((e) => [e.x, e.y, true]));
  });

  it('is saved with what it belongs to', () => {
    const spots: [number, number][] = [[4, -5], [5, -5]];
    const { t, ms } = range(mortar, spots);
    rolling(t);
    for (let i = 0; i < t.seconds(20) && t.b.shells.length === 0; i++) {
      keep(t, ms, spots);
      t.step();
    }
    expect(t.b.shells).toMatchObject([{ ground: true }]);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i <= flight; i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect([t.b.shells, hashWorld(copy)]).toEqual([[], hashWorld(t.world)]);
  });
});

describe('fuel that runs out in a raid on the road', () => {
  it('stops the engine and the generator, lowers the anchor in its usual time, and leaves the turrets without power until the player starts it', () => {
    const spots: [number, number][] = [[4, -3]];
    const { t, ms } = range(basic, spots);
    rolling(t);
    keep(t, ms, spots);
    t.step();
    const heart = objectOf(t, 'heart');
    t.b.used.shale = (t.b.used.shale ?? 0) + (heart.holds.shale ?? 0);
    heart.holds = {};
    t.b.fuel.fire = 1;
    const out: GameEvent[] = [];
    for (let i = 0; i < t.seconds(lowerSeconds + 6); i++) {
      keep(t, ms, spots);
      out.push(...t.step());
    }
    const [lowering, anchored] = eventsOf(out, 'travel.changed');
    expect([lowering!.phase, anchored!.phase, anchored!.tick - lowering!.tick]).toEqual(['lowering', 'anchored', t.seconds(lowerSeconds) - 1]);
    expect([eventsOf(out, 'generator.stopped').length, eventsOf(out, 'fuel.empty').length]).toEqual([1, 1]);
    expect([t.b.raid !== null, t.b.leverDown, t.b.fuel.running, fired(out.filter((e) => e.tick > lowering!.tick)).length]).toEqual([true, true, false, 0]);
    heart.holds = { shale: 20 };
    t.b.made.shale = (t.b.made.shale ?? 0) + 20;
    t.step();
    expect(fired(t.run(t.seconds(3)))).toEqual([]);
    t.step({ type: 'generator.start' });
    expect(fired(t.run(t.seconds(3))).length).toBeGreaterThan(0);
  });

  /** A machine that ran dry on its way to a goal, in a raid that goes on; then there is fuel again. */
  const refuelled = (): { t: Bench; out: GameEvent[] } => {
    const { t } = range(basic, [[4, -3]]);
    t.step({ type: 'travel.go', x: 30, y: 12 });
    t.until(() => t.b.travel.x > 1, t.seconds(20));
    const heart = objectOf(t, 'heart');
    t.b.used.shale = (t.b.used.shale ?? 0) + (heart.holds.shale ?? 0);
    heart.holds = {};
    t.b.fuel.fire = 1;
    t.until(() => t.b.travel.phase === 'anchored', t.seconds(lowerSeconds + 2));
    expect([t.b.raid !== null, goalOf(t.b.travel), t.b.travel.fueled]).toEqual([true, { x: 30, y: 12 }, undefined]);
    heart.holds = { shale: 100 };
    t.b.made.shale = (t.b.made.shale ?? 0) + 100;
    return { t, out: t.run(t.seconds(20)) };
  };

  it('keeps its goal and says once that there is fuel again, but does not set off by itself while the raid goes on', () => {
    const { t, out } = refuelled();
    expect([eventsOf(out, 'travel.fueled').length, phases(out)]).toEqual([1, []]);
    expect([t.b.travel.phase, t.b.travel.fueled, goalOf(t.b.travel)]).toEqual(['anchored', true, { x: 30, y: 12 }]);
    expect(checkBattle(t.world, t.sim.config, true)).toEqual([]);
  });

  it('goes on to its goal at the order to depart or to go to the same place, and by itself once the raid is over', () => {
    const ways: ((t: Bench) => void)[] = [
      (t) => void t.step({ type: 'travel.set', moving: true }),
      (t) => void t.step({ type: 'travel.go', x: 30, y: 12 }),
      (t) => {
        for (const m of t.b.monsters) m.hp = 0;
        t.b.monsters = [];
        t.run(2);
        expect(t.b.raid).toBe(null);
      },
    ];
    for (const go of ways) {
      const { t } = refuelled();
      go(t);
      expect([t.b.travel.phase, goalOf(t.b.travel), t.b.travel.fueled]).toEqual(['folding', { x: 30, y: 12 }, undefined]);
    }
  });

  it('goes on by itself once the dark has begun, for that ends the raid', () => {
    const t = bench(1, { ...BARE, start: { ...CORNERS, fuel: 100 } });
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = FAR_OFF;
    setHour(t, DARK - 1);
    t.step({ type: 'travel.go', x: 30, y: 12 });
    t.until(() => t.b.travel.x > 0, t.seconds(20));
    const heart = objectOf(t, 'heart');
    const { holds } = heart;
    for (const [item, n] of Object.entries(holds)) t.b.used[item] = (t.b.used[item] ?? 0) + n!;
    heart.holds = {};
    t.b.fuel.fire = 1;
    t.until(() => t.b.travel.phase === 'anchored', t.seconds(lowerSeconds + 2));
    heart.holds = { shale: 40 };
    t.b.made.shale = (t.b.made.shale ?? 0) + 40;
    t.step();
    expect([t.b.raid !== null, t.b.era.dark, t.b.travel.fueled]).toEqual([true, false, true]);
    t.until(() => t.b.era.dark, 2 * hourTicks(battleConfig));
    t.run(2);
    expect([t.b.raid, t.b.travel.phase]).toEqual([null, 'folding']);
  });

  it('can be told to stay', () => {
    const { t } = refuelled();
    t.step({ type: 'travel.set', moving: false });
    expect([t.b.travel.way, t.b.travel.fueled]).toEqual([null, undefined]);
  });
});

describe('the dark that comes in a raid', () => {
  for (const drives of [true, false]) {
    it(drives ? 'is left behind as without one, with the lever down too' : 'swallows a machine that stands, as without one', () => {
      const t = bench(1, { ...BARE, start: { ...CORNERS, fuel: B.fuel.capacity } });
      stageRaid(t, [[4, 40]], 1e6)[0]!.wake = FAR_OFF;
      setHour(t, DARK - 0.2);
      t.step({ type: 'lever.set', down: true });
      if (drives) rolling(t);
      const out = t.run(Math.round(0.2 * hourTicks(battleConfig)) + t.seconds(B.era.graceSeconds + 5));
      expect(eventsOf(out, 'era.dark').map((e) => e.standing)).toEqual([!drives]);
      expect([t.b.raid, t.b.monsters.length, t.b.leverDown]).toEqual([null, 0, true]);
      expect(t.world.over?.reason ?? t.b.travel.phase).toBe(drives ? 'moving' : 'battle.lose.swallowed');
    });
  }
});

describe('always', () => {
  it('no turret aims or fires while the anchor folds or is lowered, and none without power', () => {
    const { t } = range([...basic, { def: 'flame', x: 0, y: 4 }], [[4, -3], [-3, 4]]);
    t.run(t.seconds(2));
    expect(Object.keys(t.b.aiming).length).toBe(2);
    const none = (): string[] => checkBattle(t.world, t.config);
    expect(none()).toEqual([]);
    const shot = { type: 'shot', weapon: 'turret', shooter: t.at(4, 0), fromX: 0, fromY: 0, target: 1, x: 0, y: 0, hit: true, tick: 0 } as GameEvent;
    const flame = { type: 'flame', weapon: 'flame', shooter: t.at(0, 4), fromX: 0, fromY: 0, x: 0, y: 0, last: false, tick: 0 } as GameEvent;
    const mine = { ...shot, weapon: B.otter.weapon, shooter: 1 } as GameEvent;
    const mark = markBattle(t.b, t.world, t.config);
    for (const phase of ['folding', 'lowering'] as const) {
      Object.assign(t.b.travel, { phase, left: 5, way: phase === 'folding' ? { x: 0, y: 0, dx: 1, dy: 0, made: 0, on: true } : null });
      expect(none().filter((x) => x.includes('aims while')).length).toBe(2);
      expect(checkPower([shot], t.world, t.config).some((x) => x.includes(phase))).toBe(true);
      expect(checkPower([mine], t.world, t.config)).toEqual([]);
      expect(checkHeat(mark, [flame], t.world, t.config).some((x) => x.includes('cannot burn'))).toBe(true);
    }
    rolling(t);
    expect(none()).toEqual([]);
    t.b.fuel.running = false;
    expect(none().some((x) => x.startsWith('turrets get'))).toBe(true);
    expect(checkPower([shot], t.world, t.config).length).toBeGreaterThan(0);
  });
});
