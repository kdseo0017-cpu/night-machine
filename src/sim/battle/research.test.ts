/** Research (docs/DECISIONS.md, 2026-12-22, addendum 3; 2026-12-24, addendum 20): benches, the line of projects, what they open. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, START_CONFIGS, type ProjectDef } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import { readBattle, type Board } from './battle';
import { deviceStatus } from './devices';
import { hoursDone, offered, opens, projectNow } from './research';
import { BARE, bench, eventsOf, HOUSE, objectOf, give, putObject, setHour, setAll, stageRaid, type Bench } from './testHelpers';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const DESK = 'researchBench';
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;

/** A house in the morning with nothing found out, whose otters only do research, and the projects of the game or others. */
function house(benches = 1, research: Record<string, ProjectDef> = B.research, hour = B.time.workFrom): Bench {
  const t = bench(1, { ...BARE, research, objects: research === B.research ? B.objects : { ...B.objects, ...THINGS }, era: { ...B.era, on: false }, start: { ...HOUSE, hour, crops: [], goods: {}, research: [], objects: HOUSE.objects.filter((o) => o.def !== 'freezerRack' && o.def !== 'materialRack') } });
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = c === 'research' ? 'first' : 'never';
  const spots = [[6, 1], [5, 6], [1, 6]] as const;
  for (const [x, y] of spots.slice(0, benches)) putObject(t, DESK, x, y);
  t.sim.dropDerived(t.world);
  return t;
}

const project = (hours: number, after: string[] = []): ProjectDef => ({ hours, after });
const SHORT = { one: project(1), two: project(0.5), later: project(1, ['one']), hidden: project(1) };
/** Something for each of them to open; `hidden` opens nothing. */
const THINGS = Object.fromEntries(['one', 'two', 'later'].map((id) => [`thing.${id}`, { ...B.objects.pebbleBoard!, needs: id }]));

describe('the projects', () => {
  it('are what was decided, pinned here and nowhere else', () => {
    expect(Object.entries(B.research).map(([id, p]) => [id, p.hours, p.after])).toEqual([
      ['refinery', 16, []],
      ['mortar', 16, []],
      ['concrete', 16, []],
      ['growLights', 16, []],
      ['hospitalBed', 12, []],
      ['shockwave', 24, ['refinery']],
      ['generator2', 48, []],
      ['autocannon', 24, ['generator2']],
    ]);
    expect(B.objects[DESK]!.device!.draw).toBe(5);
    expect([B.objects[DESK]!.needs, B.objects.workbench!.needs]).toEqual(['', '']);
  });

  it('are offered exactly when something in the game needs them', () => {
    const g = board(house());
    const recipes = Object.values(B.objects).flatMap((o) => Object.values(o.device?.recipes ?? {}));
    const needed = [...Object.values(B.structures), ...Object.values(B.objects), ...recipes, ...B.growth.tiers, ...Object.values(B.day.crops), ...Object.values(B.day.items)].map((x) => x.needs);
    expect(offered(g)).toEqual(Object.keys(B.research).filter((id) => needed.includes(id)));
    expect(offered(g)).toEqual(expect.arrayContaining(['concrete', 'shockwave']));
  });

  it('name only things that exist, and every start has found out what stands in it', () => {
    for (const { needs } of [...Object.values(B.structures), ...Object.values(B.objects), ...B.growth.tiers]) if (needs !== '') expect(B.research[needs]).toBeDefined();
    for (const p of Object.values(B.research)) for (const id of p.after) expect(B.research[id]).toBeDefined();
    for (const { battle } of Object.values(START_CONFIGS)) {
      for (const x of [...battle.start.turrets, ...battle.start.objects]) {
        const need = battle.structures[x.def]?.needs ?? battle.objects[x.def]?.needs ?? '';
        if (need !== '') expect(battle.start.research).toContain(need);
      }
    }
  });
});

describe('choosing', () => {
  it('refuses in this order: no such project, done already, another one first, no change', () => {
    const t = house(0, SHORT);
    expect(t.reason({ type: 'research.choose', project: 'nothing' })).toBe('unknownProject');
    expect(t.reason({ type: 'research.choose', project: 'hidden' })).toBe('unknownProject');
    expect(t.reason({ type: 'research.choose', project: 'toString' })).toBe('unknownProject');
    expect(t.reason({ type: 'research.choose', project: 'later' })).toBe('needsProject');
    expect(t.reason({ type: 'research.line', project: 'later', on: true })).toBe('needsProject');
    t.step({ type: 'research.choose', project: 'one' });
    expect(t.reason({ type: 'research.choose', project: 'one' })).toBe('unchanged');
    expect(t.reason({ type: 'research.line', project: 'one', on: true })).toBe('unchanged');
    expect(t.reason({ type: 'research.line', project: 'two', on: false })).toBe('unchanged');
    t.b.research.line = [];
    t.b.research.done = ['one'];
    expect(t.reason({ type: 'research.choose', project: 'one' })).toBe('researched');
    t.step({ type: 'research.choose', project: 'later' });
  });

  it('puts the chosen one at the head and keeps the line behind it', () => {
    const t = house(0, SHORT);
    t.step({ type: 'research.line', project: 'one', on: true });
    t.step({ type: 'research.line', project: 'two', on: true });
    expect(t.b.research.line).toEqual(['one', 'two']);
    t.step({ type: 'research.choose', project: 'two' });
    expect(t.b.research.line).toEqual(['two', 'one']);
    t.step({ type: 'research.line', project: 'two', on: false });
    expect(t.b.research.line).toEqual(['one']);
  });
});

describe('the bench', () => {
  it('rests while there is no project, and nobody sits at it', () => {
    const t = house();
    t.run(HOUR);
    expect(deviceStatus(board(t), objectOf(t, DESK))).toBe('noProject');
    expect(t.b.otters.every((o) => o.device < 0)).toBe(true);
    t.step({ type: 'research.choose', project: 'refinery' });
    t.until(() => deviceStatus(board(t), objectOf(t, DESK)) === 'working', HOUR);
  });

  it('says that all who may research have other work, and not that nobody is there', () => {
    const t = house();
    const status = () => deviceStatus(board(t), objectOf(t, DESK));
    for (const o of t.b.otters.slice(0, 2)) Object.assign(o.marks, { crafting: 'first', research: 'normal' });
    t.b.otters[2]!.marks.research = 'never';
    for (const [x, y] of [[5, 6], [1, 6]] as const) give(t, { object: putObject(t, 'workbench', x, y) }, 'steel', 24);
    t.step({ type: 'target.set', item: 'component', way: 'stock', amount: 99 });
    t.step({ type: 'research.choose', project: 'refinery' });
    t.until(() => t.b.otters.slice(0, 2).every((o) => o.device >= 0), HOUR);
    expect(status()).toBe('busy');
    // One that has nothing to do is not busy.
    t.b.otters[0]!.device = -1;
    expect(status()).toBe('noOtter');
    // Nor is anybody at night, when all of them have their time off.
    setHour(t, 23);
    expect(status()).toBe('noOtter');
    for (const o of t.b.otters) o.marks.research = 'never';
    expect(status()).toBe('nobody');
  });

  it('takes the hours of one otter at normal speed', () => {
    const t = house(1, SHORT);
    t.step({ type: 'research.choose', project: 'one' });
    t.until(() => (t.b.research.progress.one ?? 0) > 0, HOUR);
    const events = t.until(() => t.b.research.done.includes('one'), 2 * HOUR);
    expect(events.length).toBeGreaterThan(0);
    const start = t.world.clock.tick;
    t.step({ type: 'research.choose', project: 'two' });
    t.until(() => t.b.research.done.includes('two'), HOUR);
    const took = t.world.clock.tick - start;
    expect(took).toBeGreaterThanOrEqual(0.5 * HOUR);
    expect(took).toBeLessThan(0.5 * HOUR + t.seconds(8));
  });

  it('adds up with others on the same project', () => {
    const work = (n: number): number => {
      const t = house(n);
      t.step({ type: 'research.choose', project: 'refinery' });
      t.run(2 * HOUR);
      return hoursDone(board(t), 'refinery');
    };
    const [one, three] = [work(1), work(3)];
    expect(one).toBeGreaterThan(1.7);
    expect(one).toBeLessThanOrEqual(2);
    expect(three).toBeGreaterThan(2.7 * one);
    expect(three).toBeLessThanOrEqual(6);
  });

  it('keeps the progress of a project that is put aside', () => {
    const t = house(1, SHORT);
    t.step({ type: 'research.choose', project: 'one' });
    t.until(() => hoursDone(board(t), 'one') > 0.3, HOUR);
    t.step({ type: 'research.choose', project: 'two' });
    const kept = t.b.research.progress.one;
    t.until(() => t.b.research.done.includes('two'), HOUR);
    expect(t.b.research.progress.one).toBe(kept);
    expect(projectNow(board(t))).toBe('one');
    t.run(t.seconds(10));
    expect(t.b.research.progress.one).toBeGreaterThan(kept!);
  });

  it('goes on with the next in line, and rests when there is none', () => {
    const t = house(1, SHORT);
    t.step({ type: 'research.choose', project: 'two' });
    t.step({ type: 'research.line', project: 'one', on: true });
    const done = eventsOf(t.until(() => t.b.research.done.length === 2, 3 * HOUR), 'research.done');
    expect(done.map(({ project, next }) => [project, next])).toEqual([
      ['two', 'one'],
      ['one', ''],
    ]);
    t.run(t.seconds(5));
    expect(deviceStatus(board(t), objectOf(t, DESK))).toBe('noProject');
    expect(t.b.otters.every((o) => o.device < 0)).toBe(true);
    // What needed it can be chosen now.
    t.step({ type: 'research.choose', project: 'later' });
  });

  it('stands still while it is off and in a raid, and loses nothing', () => {
    const t = house();
    t.step({ type: 'research.choose', project: 'refinery' });
    t.run(HOUR);
    t.step({ type: 'device.power', object: objectOf(t, DESK).id, on: false });
    const work = t.b.research.progress.refinery;
    t.run(HOUR);
    expect(t.b.research.progress.refinery).toBe(work);
    t.step({ type: 'device.power', object: objectOf(t, DESK).id, on: true });
    t.until(() => t.b.research.progress.refinery! > work!, HOUR);
    stageRaid(t, [[4, -5]]);
    t.step({ type: 'lever.set', down: true });
    const held = t.b.research.progress.refinery;
    t.run(t.seconds(3));
    expect(t.b.raid).not.toBeNull();
    expect(t.b.research.progress.refinery).toBe(held);
  });

  it('is left when the working day is over', () => {
    const t = house(1, B.research, B.time.workTo - 0.5);
    t.step({ type: 'research.choose', project: 'refinery' });
    t.run(HOUR);
    expect(t.b.otters.every((o) => o.device < 0)).toBe(true);
    expect(hoursDone(board(t), 'refinery')).toBeGreaterThan(0);
    expect(hoursDone(board(t), 'refinery')).toBeLessThanOrEqual(0.5);
  });

  it('is saved and loaded with everything', () => {
    const t = house(1, SHORT);
    t.step({ type: 'research.choose', project: 'one' });
    t.step({ type: 'research.line', project: 'two', on: true });
    t.run(Math.round(HOUR / 2));
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    expect(copy.state.battle!.research).toEqual(t.b.research);
    t.run(HOUR);
    for (let i = 0; i < HOUR; i++) t.sim.step(copy, []);
    expect(copy.state.battle!.research).toEqual(t.b.research);
    expect(t.b.research.done).toContain('one');
  });
});

describe('what needs research', () => {
  it('cannot be planned before, and its place is not even looked at', () => {
    const t = house(0);
    const mortar = { type: 'build.place', def: 'mortar', tile: t.at(0, 0), turned: false } as const;
    const refinery = { type: 'build.place', def: 'refinery', tile: t.at(3, 3), turned: false } as const;
    expect([t.reason(mortar), t.reason(refinery)]).toEqual(['needsResearch', 'needsResearch']);
    t.b.research.done.push('refinery');
    expect([t.reason(mortar), t.reason(refinery)]).toEqual(['needsResearch', 'fixed:heart']);
    t.b.research.done.push('mortar');
    expect(t.reason(mortar)).toBeNull();
  });
});
