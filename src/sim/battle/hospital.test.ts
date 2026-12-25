/** Hospital beds and sick rooms before there are wounds (docs/DECISIONS.md, 2026-12-25; docs/design/body-rooms-care.md, 8 and 16). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type StartDef } from '../../config';
import { readBattle, type Battle } from './battle';
import { carePace, findBed, mendTicks } from './care';
import { objectDef, roomAt } from './derive';
import { moodReasons } from './needs';
import { bench, fell, HOUSE, putBuilding, putObject, setAll, type Bench } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const BED = B.objects.hospital!;
const SICK = D.rooms.sickRoom!.patients!;
const board = (t: Bench): Battle => readBattle(t.sim, t.world) as Battle;

/** The house with these beds in it; `ward` = the corner at the lower right is a room of its own. */
function house(beds: readonly (readonly [def: string, x: number, y: number])[], ward = false, start: Partial<StartDef> = {}): Bench {
  const t = bench(1, { era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], targets: {}, goods: {}, objects: HOUSE.objects.filter((o) => ['heart', 'gearRack'].includes(o.def)), ...start } });
  if (ward) {
    for (const [x, y] of [[6, 5], [7, 5], [5, 6]] as const) putBuilding(t, 'wall', x, y);
    putBuilding(t, 'door', 5, 7);
  }
  for (const [def, x, y] of beds) putObject(t, def, x, y);
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = 'never';
  return t;
}
const bedAt = (t: Bench, x: number, y: number): number => t.b.objects.find((o) => o.tile === t.at(x, y))!.id;
/** Hours of rest cure from spent to well. */
const cure = (t: Bench): number => {
  const o = t.b.otters[0]!;
  Object.assign(o, { exhaustion: 0.999, rest: 1 });
  t.step({ type: 'otter.activity', otter: o.id, activity: 'cure' });
  t.until(() => o.asleep, HOUR);
  const from = t.world.clock.tick;
  t.until(() => {
    o.hunger = 100;
    return o.activity === 'normal';
  }, 20 * HOUR);
  return (t.world.clock.tick - from) / HOUR;
};

describe('decided numbers of the hospital bed', () => {
  it('are pinned here and nowhere else', () => {
    expect([BED.patientPace, SICK]).toEqual([1.25, { pace: 2, mood: 6, upPerHour: 20 }]);
    expect([BED.w, BED.h, BED.blocksMove, BED.device, BED.coolDraw, BED.needs, BED.cost, BED.buildSeconds]).toEqual([1, 2, false, null, 0, 'hospitalBed', { steel: 20, component: 2 }, 20]);
  });
});

describe('who lies where', () => {
  it('a patient: hospital bed in a sick room, another one, an ordinary bed, a bedroom', () => {
    // The nearer a bed, the worse it is: the rank decides, not the way.
    const t = house([['hospital', 7, 6], ['hospital', 1, 3], ['bed', 1, 5]], true);
    const o = t.b.otters[0]!;
    const order: string[] = [];
    for (let i = 0; i < 3; i++) {
      const { bed } = findBed(board(t), o, true)!;
      order.push(`${bed.def} ${roomAt(board(t).d, bed.tile)?.use === 'sickRoom'}`);
      t.b.objects.splice(t.b.objects.indexOf(bed), 1);
      t.b.objectsRev++;
      t.sim.dropDerived(t.world);
    }
    expect(order).toEqual(['hospital true', 'hospital false', 'bed false']);
    const room = house([['bed', 7, 6], ['bed', 1, 5], ['hospital', 1, 3]], true);
    const g = board(room);
    expect(roomAt(g.d, room.at(7, 6))?.use).toBe('bedroom');
    expect([findBed(g, room.b.otters[0]!, false)!.bed.id, findBed(g, room.b.otters[0]!, true)!.bed.id]).toEqual([bedAt(room, 7, 6), bedAt(room, 1, 3)]);
  });

  it('a fit otter rather sleeps on the floor', () => {
    const t = house([['hospital', 1, 3], ['hospital', 1, 5], ['hospital', 7, 6]], false, { hour: B.time.bed });
    expect(findBed(board(t), t.b.otters[0]!, false)).toBeNull();
    setAll(t, { rest: 30 });
    t.until(() => t.b.otters.every((o) => o.asleep), 2 * HOUR);
    expect(t.b.otters.map((o) => o.bed)).toEqual([-1, -1, -1]);
  });

  it('whoever is cured at night leaves the bed for an ordinary one', () => {
    const t = house([['hospital', 1, 3], ['bed', 7, 6]], false, { hour: B.time.bed });
    const o = t.b.otters[0]!;
    for (const x of t.b.otters.slice(1)) x.rest = 100;
    Object.assign(o, { exhaustion: 0.05, rest: 90 });
    t.step({ type: 'otter.activity', otter: o.id, activity: 'cure' });
    t.until(() => o.asleep && o.bed === bedAt(t, 1, 3), HOUR);
    t.until(() => o.activity === 'normal', 3 * HOUR);
    t.until(() => o.asleep, HOUR);
    expect(o.bed).toBe(bedAt(t, 7, 6));
  });
});

describe('cured at night', () => {
  it('without another bed it stays up, and has no night on the floor to remember', () => {
    const t = house([['hospital', 1, 3]], false, { hour: B.time.bed });
    const o = t.b.otters[0]!;
    for (const x of t.b.otters.slice(1)) x.rest = 100;
    Object.assign(o, { exhaustion: 0.05, rest: 95 });
    t.step({ type: 'otter.activity', otter: o.id, activity: 'cure' });
    t.until(() => o.activity === 'normal', 4 * HOUR);
    t.run(HOUR);
    expect([o.bed, o.asleep]).toEqual([-1, false]);
    expect(moodReasons(board(t), o).map((r) => r.id)).not.toContain('floorSleep');
  });
});

describe('the sick room', () => {
  it('is a closed room with hospital beds and nothing else that counts', () => {
    const use = (beds: Parameters<typeof house>[0], ward = true): string | undefined => {
      const t = house(beds, ward);
      return roomAt(board(t).d, t.at(7, 6))?.use;
    };
    expect(use([['hospital', 7, 6]])).toBe('sickRoom');
    expect(use([['hospital', 7, 6], ['hospital', 6, 6]])).toBe('sickRoom');
    expect(use([['hospital', 7, 6], ['bed', 6, 6]])).toBe('');
    expect(use([['bed', 7, 6]])).toBe('bedroom');
  });

  it('lifts the mood of a patient that lies in it, and faster', () => {
    const t = house([['hospital', 7, 6]], true);
    const o = t.b.otters[0]!;
    expect(moodReasons(board(t), o).map((r) => r.id)).not.toContain('sickRoom');
    Object.assign(o, { exhaustion: 0.9, rest: 50 });
    t.step({ type: 'otter.activity', otter: o.id, activity: 'cure' });
    t.until(() => o.asleep, HOUR);
    expect(moodReasons(board(t), o)).toContainEqual({ id: 'sickRoom', mood: SICK.mood, until: -1 });
    o.mood = 10;
    t.run(HOUR);
    expect(o.mood).toBeCloseTo(10 + SICK.upPerHour, 0);
  });
});

describe('recovery', () => {
  const by = 1 + B.skills.care.perLevel * B.skills.rest;

  it('rest cure is faster by the bed and by the room, and by the Medicine of the patient that walked there', () => {
    // The bed beside it keeps the house from being one big sick room.
    const { cureHours } = D.exhaustion;
    const [plain, bed, ward] = [cure(house([['bed', 1, 3]])), cure(house([['hospital', 1, 3], ['bed', 7, 3]])), cure(house([['hospital', 7, 6]], true))];
    expect(plain).toBeCloseTo(cureHours, 0);
    expect(bed).toBeCloseTo(cureHours / BED.patientPace / by, 0);
    expect(ward).toBeCloseTo(cureHours / SICK.pace / by, 0);
    expect(plain > bed && bed > ward).toBe(true);
  });

  it('so is getting up after a raid, by the Medicine of the helper', () => {
    const t = house([['hospital', 7, 6]], true);
    const [hurt, helper, other] = t.b.otters as [Otter, Otter, Otter];
    helper.marks.care = 'first';
    helper.skills.medicine = { level: 4, xp: 0 };
    other.skills.medicine = { level: 0, xp: 0 };
    fell(t, hurt);
    hurt.mending = mendTicks(board(t), hurt);
    expect(hurt.mending).toBe(D.care.floorSeconds * battleConfig.tickRate);
    t.until(() => hurt.bed >= 0, HOUR);
    expect(hurt.nursed).toBe(4);
    const g = board(t);
    expect(carePace(g, hurt)).toBeCloseTo(SICK.pace * (1 + 4 * B.skills.care.perLevel), 9);
    expect(mendTicks(g, hurt)).toBe(Math.round((D.care.bedSeconds * battleConfig.tickRate) / carePace(g, hurt)));
    expect(hurt.mending).toBeLessThanOrEqual(mendTicks(g, hurt));
  });

  it('a room that becomes a sick room helps whoever mends in it already', () => {
    const t = house([['hospital', 7, 6]], true);
    const hurt = t.b.otters[0]!;
    fell(t, hurt);
    hurt.bed = bedAt(t, 7, 6);
    hurt.mending = 2 * mendTicks(board(t), hurt);
    t.run(1);
    expect(hurt.mending).toBeLessThan(mendTicks(board(t), hurt));
  });

  it('so is getting up after a collapse', () => {
    const up = (beds: Parameters<typeof house>[0], ward: boolean): number => {
      const t = house(beds, ward);
      const [o, helper] = t.b.otters as [Otter, Otter];
      helper.marks.care = 'first';
      Object.assign(o, { exhaustion: 1, rest: 0 });
      t.until(() => o.bed >= 0 && o.down, HOUR);
      const [from, was] = [t.world.clock.tick, o.exhaustion];
      t.until(() => {
        o.hunger = 100;
        return !o.down;
      }, 20 * HOUR);
      return (t.world.clock.tick - from) / (was - D.exhaustion.restedBelow);
    };
    expect(up([['bed', 7, 6]], false) / up([['hospital', 7, 6]], true)).toBeCloseTo(SICK.pace * by, 1);
  });

  it('the bed needs its project', () => {
    const t = house([], false, { research: [] });
    expect(t.reason({ type: 'build.place', def: 'hospital', tile: t.at(1, 3), turned: false })).toBe('needsResearch');
    t.b.research.done.push('hospitalBed');
    expect(t.reason({ type: 'build.place', def: 'hospital', tile: t.at(1, 3), turned: false })).toBeNull();
    expect(objectDef(B, { def: 'hospital' } as never).bed).toBe(true);
  });
});
