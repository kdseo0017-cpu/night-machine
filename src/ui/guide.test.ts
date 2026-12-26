import { describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { HOUSE, bench, setHour, stageRaid } from '../sim/battle/testHelpers';
import { readBattle } from '../sim/battle/battle';
import { calendarTick, skyAt } from '../sim/battle/calendar';
import { DONE_MS, GuideList, guideLines, type GuideLine } from './guide';
import { TEXTS } from './i18n';

describe('the first steps', () => {
  it('a line that is done stays struck through for a moment, then leaves; what was done before is not shown', () => {
    const list = new GuideList();
    const lines: GuideLine[] = ['a', 'b', 'c'].map((text) => ({ text, done: text === 'a' }));
    const at = (now: number): string => list.standing(lines, now).map((x) => x.text + (x.done ? '-' : '')).join(' ');
    expect(at(0)).toBe('b c');
    lines[1]!.done = true;
    expect([at(1000), at(1000 + DONE_MS - 1), at(1000 + DONE_MS)]).toEqual(['b- c', 'b- c', 'c']);
    // What is undone again is asked for again.
    lines[0]!.done = false;
    expect(at(9000)).toBe('a c');
    list.clear();
    expect(at(9001)).toBe('a c');
  });

  it('food is seen to once the stove is told how many meals to keep', () => {
    const t = bench(1, { start: HOUSE });
    const done = (): boolean | undefined => guideLines(readBattle(t.sim, t.world)!, false, skyAt(t.config, calendarTick(t.b, t.world.clock))).lines.find((x) => x.text === 'guide.food')?.done;
    t.b.targets.simpleMeal!.amount = 0;
    expect(done()).toBe(false);
    t.step({ type: 'target.set', item: 'simpleMeal', way: 'stock', amount: 1 });
    expect(done()).toBe(true);
  });

  it('the line about food names only what is still missing, and the whole of it once it is done', () => {
    const t = bench(1, { start: { ...HOUSE, targets: {} } });
    const food = (): GuideLine => guideLines(readBattle(t.sim, t.world)!, false, skyAt(t.config, calendarTick(t.b, t.world.clock))).lines.find((x) => x.text === 'guide.food')!;
    // The stove and the mushrooms stand.
    expect(food().left).toEqual(['guide.food.meals']);
    const { crops } = t.b;
    t.b.crops = {};
    expect(food().left).toEqual(['guide.food.meals', 'guide.food.crops']);
    for (const text of food().left!) expect([text in TEXTS.en, text in TEXTS.ko]).toEqual([true, true]);
    const { objects } = t.b;
    t.b.objects = objects.filter((o) => o.def !== 'stove');
    expect(food()).toEqual({ text: 'guide.food', done: false });
    Object.assign(t.b, { crops, objects });
    t.step({ type: 'target.set', item: 'simpleMeal', way: 'stock', amount: 1 });
    expect(food()).toEqual({ text: 'guide.food', done: true });
  });

  it('turrets are seen to once what they fire is on order; after the first raid that is no matter of the first steps', () => {
    const t = bench(1, { start: battleConfig.battle.start });
    const done = (): boolean | undefined => guideLines(readBattle(t.sim, t.world)!, false, skyAt(t.config, calendarTick(t.b, t.world.clock))).lines.find((x) => x.text === 'guide.turret')?.done;
    const { map } = t.world.state;
    const [gun] = Object.keys(map.mount) as [string];
    const wall = Object.keys(map.base).find((x) => !map.mount[x] && !map.base[x]!.door)!;
    map.mount[wall] = structuredClone(map.mount[gun]!);
    t.b.magazines[wall] = { holds: {}, begun: 0 };
    const { item } = battleConfig.battle.weapons.turret!.ammo!;
    expect(done()).toBe(false);
    t.step({ type: 'target.set', item, way: 'stock', amount: 1 });
    expect(done()).toBe(true);
    t.step({ type: 'target.set', item, way: 'stock', amount: 0 });
    expect(done()).toBe(false);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.b.monsters.length = 0;
    t.until(() => t.b.raid === null, t.seconds(30));
    expect(done()).toBe(true);
  });

  it('begin with walls, beds and what the first raid needs; shale comes only after it', () => {
    const t = bench(1, { start: battleConfig.battle.start });
    const read = (): ReturnType<typeof guideLines> => guideLines(readBattle(t.sim, t.world)!, false, skyAt(t.config, calendarTick(t.b, t.world.clock)));
    expect(read().lines.map((x) => x.text)).toEqual(['guide.walls', 'guide.beds', 'guide.gear', 'guide.turret', 'guide.food', 'guide.rack', 'guide.ore', 'guide.smelter']);
    // The gear rack stands from the start.
    expect([read().lines.filter((x) => x.done).map((x) => x.text), read().more]).toEqual([['guide.gear'], true]);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    expect(read().more).toBe(true);
    t.b.monsters.length = 0;
    t.until(() => t.b.raid === null, t.seconds(30));
    expect([read().lines.at(-1)?.text, read().more]).toEqual(['guide.tank', true]);
    // Leaving is asked for from the notice on.
    const { era, time } = battleConfig.battle;
    setHour(t, era.lightDays * time.hoursPerDay - era.noticeHours);
    expect([read().lines.slice(-2).map((x) => x.text), read().more]).toEqual([['guide.tank', 'guide.leave'], false]);
    for (const { text } of read().lines) expect([text in TEXTS.en, text in TEXTS.ko]).toEqual([true, true]);
  });
});
