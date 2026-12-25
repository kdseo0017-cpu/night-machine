/** The steps of the wall as they were decided (docs/DECISIONS.md, 2026-12-24, addenda 22 to 29): numbers pinned here and nowhere else. */
import { describe, expect, it } from 'vitest';
import { battleConfig, START_CONFIGS } from '../../config';
import { mendOf, raisedTo, raisePrice, raiseSeconds, stepOf, wallGives } from './raise';

const B = battleConfig.battle;
const { steps } = B.walls;

describe('the steps of the wall', () => {
  it('are what was decided', () => {
    const of = (def: string): unknown[] => [B.structures[def]!.cost, B.structures[def]!.hp, B.structures[def]!.needs];
    expect(steps.map((s) => [s.wall, ...of(s.wall)])).toEqual([
      ['wall', { stone: 15 }, 500, ''],
      ['boundWall', { stone: 15, steel: 5 }, 800, ''],
      ['concreteWall', { stone: 35, steel: 40 }, 2000, 'concrete'],
    ]);
    expect(steps.map((s) => [s.door, ...of(s.door)])).toEqual([
      ['door', { stone: 15, steel: 5 }, 500, ''],
      ['boundDoor', { stone: 15, steel: 10 }, 800, ''],
      ['concreteDoor', { stone: 35, steel: 45 }, 2000, 'concrete'],
    ]);
    // On trial.
    expect([B.walls.buildSeconds, ...steps.map((s) => s.raiseSeconds)]).toEqual([10, 0, 6, 30]);
    expect(steps.map((s) => B.structures[s.wall]!.buildSeconds)).toEqual([10, 16, 40]);
    // All the steel and none of the stone; a breached wall of concrete is raised for little steel.
    expect([wallGives(B, 'wall'), wallGives(B, 'door'), wallGives(B, 'concreteWall'), wallGives(B, 'turret')]).toEqual([{}, { steel: 5 }, { steel: 40 }, null]);
    expect([mendOf(B, 'wall'), mendOf(B, 'boundDoor'), mendOf(B, 'concreteWall'), mendOf(B, 'concreteDoor')?.cost]).toEqual([null, null, { cost: { stone: 20, steel: 8 }, seconds: 150 }, { stone: 20, steel: 8 }]);
  });

  it('no wall is new sooner by tearing it down and raising it from a lower step than by repairing it', () => {
    const { work } = B;
    const shard = B.monsters.shard!;
    const perSecond = (shard.wallDamage / shard.strikeSeconds) * work.repairRatio * work.calmRepairFactor;
    for (const s of steps) {
      const down = Math.max(work.demolishLeast, B.structures[s.wall]!.buildSeconds * work.demolishShare);
      for (const from of steps.slice(0, steps.indexOf(s))) expect(down + B.structures[from.wall]!.buildSeconds + raiseSeconds(B, from.wall, s.wall)).toBeGreaterThanOrEqual(s.hp / perSecond);
    }
  });

  it('are walls and doors that differ only in health, price and time, each found in the list once', () => {
    const { buildings } = battleConfig;
    for (const s of steps) {
      expect(buildings[s.wall]).toEqual(buildings[steps[0]!.wall]);
      expect(buildings[s.door]).toEqual(buildings[steps[0]!.door]);
    }
    const all = steps.flatMap((s) => [s.wall, s.door]);
    expect(new Set(all).size).toBe(all.length);
    for (const id of Object.keys(buildings)) expect([id, stepOf(B, id) >= 0]).toEqual([id, buildings[id]!.layer === 'base']);
  });

  it('every step is harder and dearer than the one before, and so are its doors', () => {
    for (let i = 1; i < steps.length; i++) {
      for (const kind of ['wall', 'door'] as const) {
        const [low, high] = [B.structures[steps[i - 1]![kind]]!, B.structures[steps[i]![kind]]!];
        expect(high.hp).toBeGreaterThan(low.hp);
        for (const item of Object.keys(low.cost)) expect(high.cost[item]!).toBeGreaterThanOrEqual(low.cost[item]!);
      }
    }
  });

  it('new modules and every start begin with the first step', () => {
    expect([B.day.module.wall, B.day.module.door].map((def) => stepOf(B, def))).toEqual([0, 0]);
    for (const { battle } of Object.values(START_CONFIGS)) expect([battle.start.outerWall, ...battle.start.doors.map((d) => d.def)].map((def) => stepOf(battle, def)).every((i) => i === 0)).toBe(true);
  });
});

describe('what is drawn over what', () => {
  it('a wall raises walls and doors to its step; a door makes doors, never of a lower step than the wall', () => {
    const table: Record<string, Record<string, string>> = {
      wall: { wall: '', door: 'door', boundWall: 'boundWall', boundDoor: 'boundDoor', concreteWall: 'concreteWall', concreteDoor: 'concreteDoor' },
      door: { wall: '', door: '', boundWall: 'boundDoor', boundDoor: 'boundDoor', concreteWall: 'concreteDoor', concreteDoor: 'concreteDoor' },
      boundWall: { wall: '', door: 'boundDoor', boundWall: '', boundDoor: 'boundDoor', concreteWall: 'concreteWall', concreteDoor: 'concreteDoor' },
      concreteWall: { wall: '', door: 'concreteDoor', boundWall: '', boundDoor: 'concreteDoor', concreteWall: '', concreteDoor: 'concreteDoor' },
      concreteDoor: { wall: '', door: '', boundWall: '', boundDoor: '', concreteWall: '', concreteDoor: '' },
      turret: { wall: '', concreteWall: '' },
    };
    for (const standing of Object.keys(table)) for (const drawn of Object.keys(table[standing]!)) expect([standing, drawn, raisedTo(B, standing, drawn)]).toEqual([standing, drawn, table[standing]![drawn]]);
    expect(raisedTo(B, 'wall', 'turret')).toBe('');
  });

  it('costs what lies between, whether a step is left out or not, and takes the time of the step it rises to', () => {
    expect([raisePrice(B, 'wall', 'boundWall'), raisePrice(B, 'boundWall', 'concreteWall'), raisePrice(B, 'wall', 'concreteWall')]).toEqual([{ steel: 5 }, { stone: 20, steel: 35 }, { stone: 20, steel: 40 }]);
    expect([raisePrice(B, 'door', 'boundDoor'), raisePrice(B, 'wall', 'door'), raisePrice(B, 'concreteWall', 'concreteDoor')]).toEqual([{ steel: 5 }, { steel: 5 }, { steel: 5 }]);
    const [, bound, concrete] = steps;
    expect([raiseSeconds(B, 'wall', 'boundWall'), raiseSeconds(B, 'wall', 'concreteWall'), raiseSeconds(B, 'door', 'concreteDoor')]).toEqual([bound!.raiseSeconds, concrete!.raiseSeconds, concrete!.raiseSeconds]);
    expect([raiseSeconds(B, 'wall', 'door'), raiseSeconds(B, 'wall', 'concreteDoor')]).toEqual([B.walls.buildSeconds, B.walls.buildSeconds + concrete!.raiseSeconds]);
  });
});
