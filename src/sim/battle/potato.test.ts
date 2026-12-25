/** The better crop and its lamps (docs/design/otters-day.md, 17; docs/design/power-research-craft-skills.md, 2). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type BattleConfig, type StartDef } from '../../config';
import type { GameCommand } from '../types';
import { readBattle, type Board } from './battle';
import { cropGoal, newCrop } from './crops';
import { homeLine, homePower } from './devices';
import { chooseFood } from './food';
import { giving, bench, eventsOf, give, have, HOUSE, putObject, setAll, stageRaid, type Bench } from './testHelpers';

const B = battleConfig.battle;
const OUTPUT = B.growth.tiers[0]!.output;
const D = B.day;
const POTATO = D.crops.potato!;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const RACK = B.objects.freezerRack!.coolDraw;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;

/** A house with a lot of free floor, whose crew does only this, and potatoes on these tiles. */
function field(spots: readonly (readonly [number, number])[], output = OUTPUT, over: Partial<StartDef> = {}, column = ''): Bench {
  const start: StartDef = { ...HOUSE, hour: B.time.workFrom, crops: spots.map(([x, y]) => ({ def: 'potato', x, y })), goods: {}, targets: {}, objects: HOUSE.objects.filter((o) => !['freezerRack', 'materialRack', 'stove', 'firingStep'].includes(o.def)), ...over };
  const config: Partial<BattleConfig> = { era: { ...B.era, on: false }, growth: giving(output), start };
  const t = bench(1, config);
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = c === column ? 'first' : 'never';
  return t;
}
const crop = (t: Bench, x: number, y: number) => t.b.crops[String(t.at(x, y))]!;
const grow = (t: Bench, x: number, y: number, hours: number): void => void Object.assign(crop(t, x, y), { sown: true, grown: hours, peak: hours });
const lit = (t: Bench): number[] => [...homePower(board(t)).lit].sort((a, b) => a - b);

describe('decided numbers of the potato', () => {
  it('are pinned here and nowhere else', () => {
    expect([POTATO.hours, POTATO.yield, POTATO.draw, POTATO.wither, POTATO.perOtter, D.crops.mushroom!.perOtter, D.cropMost, D.oldRaw]).toEqual([96, 5, 10, 0.5, 4, 8, 200, 0.2]);
    expect([D.items.potato!.keeps, B.items.potato!.volume, D.mood.memories[D.items.potato!.memory!]!.mood]).toEqual([480, 4, -4]);
  });
});

describe('power for the lamps', () => {
  const spots = [[2, 4], [1, 4], [1, 6]] as const;

  it('comes after the freezer racks and before the machines, and the farthest from the generator goes without first', () => {
    const near = [...spots].map(([x, y]) => [x, y] as const);
    const all = field(near, RACK + 3 * POTATO.draw);
    putObject(all, 'freezerRack', 7, 1);
    // Exactly enough: nobody goes without.
    expect(homePower(board(all))).toMatchObject({ cooling: RACK, growing: 3 * POTATO.draw, share: 0 });
    expect(lit(all)).toHaveLength(3);
    const less = field(near, RACK + 3 * POTATO.draw - 1);
    putObject(less, 'freezerRack', 7, 1);
    expect(homePower(board(less)).cooled.size).toBe(1);
    expect(lit(less)).toEqual([less.at(1, 4), less.at(2, 4)].sort((a, b) => a - b));
    // The two are the same way off: the higher tile number goes without.
    const tie = field([[4, 2], [2, 4]], POTATO.draw);
    expect(lit(tie)).toEqual([tie.at(4, 2)]);
    // What is left for the machines is what the lamps leave: here one watt less than this machine draws.
    const { draw } = B.objects.smelter!.device!;
    const tight = field(near, RACK + 3 * POTATO.draw + draw - 1);
    putObject(tight, 'freezerRack', 7, 1);
    putObject(tight, 'smelter', 2, 1);
    const line = homeLine(board(tight));
    expect(line.draw).toBeGreaterThanOrEqual(draw);
    expect(line.share).toBeCloseTo((draw - 1) / line.draw, 9);
    expect(homeLine(board(all)).driving).toBe(Math.max(0, all.config.battle.growth.tiers[0]!.output - B.travel.engineDraw - RACK - 3 * POTATO.draw));
  });

  it('is gone with the lever down and shared with the engine first', () => {
    const t = field(spots, B.travel.engineDraw + POTATO.draw);
    expect(lit(t)).toHaveLength(3);
    t.b.travel.phase = 'moving';
    expect(lit(t)).toHaveLength(1);
    t.b.travel.phase = 'anchored';
    t.b.leverDown = true;
    expect([lit(t), homePower(board(t)).growing]).toEqual([[], 0]);
  });

  it('goes tile by tile, all of an order or none of it', () => {
    const t = field([[2, 4], [1, 4]]);
    t.b.crops[String(t.at(1, 6))] = newCrop('mushroom');
    const tiles = [t.at(2, 4), t.at(1, 4)];
    expect(t.reason({ type: 'crop.power', tiles, on: true })).toBe('unchanged');
    expect(t.reason({ type: 'crop.power', tiles: [...tiles, t.at(1, 6)], on: false })).toBe('noCrop');
    expect(t.reason({ type: 'crop.power', tiles: [...tiles, t.at(6, 6)], on: false })).toBe('noCrop');
    expect(lit(t)).toHaveLength(2);
    t.step({ type: 'crop.power', tiles: [tiles[0]!], on: false });
    expect(lit(t)).toEqual([tiles[1]]);
    t.step({ type: 'crop.power', tiles, on: false });
    expect([lit(t), homePower(board(t)).growing]).toEqual([[], 0]);
  });
});

describe('growing and withering', () => {
  it('grows under the lamps and withers at half that speed without, ripe or not, and never below nothing', () => {
    const t = field([[2, 4], [1, 4], [1, 6]]);
    grow(t, 2, 4, 10);
    grow(t, 1, 4, POTATO.hours);
    grow(t, 1, 6, 0.5);
    t.step({ type: 'crop.power', tiles: [t.at(1, 4), t.at(1, 6)], on: false });
    t.run(2 * HOUR - 1);
    expect(crop(t, 2, 4).grown).toBeCloseTo(12, 6);
    expect(crop(t, 1, 4).grown).toBeCloseTo(POTATO.hours - 2 * POTATO.wither, 6);
    expect(crop(t, 1, 6)).toMatchObject({ grown: 0, peak: 0.5, sown: true });
    // It grows on from there.
    t.step({ type: 'crop.power', tiles: [t.at(1, 4), t.at(1, 6)], on: true });
    t.run(HOUR);
    expect(crop(t, 1, 6).grown).toBeCloseTo(1, 2);
    expect(crop(t, 1, 4).grown).toBe(POTATO.hours);
  });

  it('is ripe after its hours to the tick, and stands still in a raid', () => {
    const t = field([[2, 4]]);
    grow(t, 2, 4, POTATO.hours - 1);
    t.run(HOUR - 1);
    expect(crop(t, 2, 4).grown).toBeLessThan(POTATO.hours);
    t.step();
    expect(crop(t, 2, 4).grown).toBe(POTATO.hours);
    grow(t, 2, 4, 20);
    stageRaid(t, [[60, 60]], 1e6);
    t.step({ type: 'lever.set', down: true });
    const { grown } = crop(t, 2, 4);
    t.run(20 * battleConfig.tickRate);
    if (t.b.leverDown) expect(crop(t, 2, 4).grown).toBe(grown);
  });

  it('is sown without power too, and a harvest stops when the crop is no longer ripe', () => {
    const t = field([[2, 4]], OUTPUT, {}, 'growing');
    t.step({ type: 'crop.power', tiles: [t.at(2, 4)], on: false });
    t.until(() => crop(t, 2, 4).sown, HOUR);
    grow(t, 2, 4, POTATO.hours);
    t.step({ type: 'crop.power', tiles: [t.at(2, 4)], on: true });
    t.until(() => crop(t, 2, 4).work > 0, HOUR);
    t.step({ type: 'crop.power', tiles: [t.at(2, 4)], on: false });
    t.run(2);
    expect(crop(t, 2, 4)).toMatchObject({ work: 0, sown: true });
    expect([t.b.otters.every((o) => o.plot < 0), have(t, 'potato')]).toEqual([true, 0]);
    t.step({ type: 'crop.power', tiles: [t.at(2, 4)], on: true });
    const done = eventsOf(t.until(() => have(t, 'potato') > 0, HOUR), 'crop.done');
    expect([done.map((e) => [e.def, e.harvested]), have(t, 'potato')]).toEqual([[['potato', true]], POTATO.yield]);
  });

  it('its rack is built like the other, once grow lights are found out, and keeps what grows when ordered again', () => {
    const t = field([[2, 4]], OUTPUT, { research: [] }, 'construction');
    give(t, { tile: t.at(6, 6) }, 'stone', 20);
    give(t, { tile: t.at(6, 7) }, 'steel', 20);
    const order: GameCommand = { type: 'crop.mark', tiles: [t.at(1, 4)], def: 'potato' };
    expect(t.reason(order)).toBe('needsResearch');
    t.b.research.done.push('growLights');
    grow(t, 2, 4, 30);
    expect(t.reason({ ...order, tiles: [t.at(2, 4)] })).toBe('unchanged');
    expect(crop(t, 2, 4).grown).toBeGreaterThanOrEqual(30);
    t.step(order);
    t.until(() => t.b.crops[String(t.at(1, 4))] !== undefined, 2 * HOUR);
    expect(crop(t, 1, 4)).toMatchObject({ def: 'potato', on: true, sown: false });
    expect([have(t, 'stone'), have(t, 'steel')]).toEqual([20 - POTATO.cost.stone!, 20 - POTATO.cost.steel!]);
    // Taken down it forgets that it was switched off.
    t.step({ type: 'crop.power', tiles: [t.at(1, 4)], on: false });
    t.step({ type: 'demolish.order', tile: t.at(1, 4) });
    t.until(() => t.b.crops[String(t.at(1, 4))] === undefined, 2 * HOUR);
    t.step(order);
    t.until(() => t.b.crops[String(t.at(1, 4))] !== undefined, 2 * HOUR);
    expect(crop(t, 1, 4).on).toBe(true);
  });
});

describe('raw potatoes', () => {
  it('have a limit of their own', () => {
    const t = field([[2, 4]]);
    const crew = t.b.otters.length;
    expect([cropGoal(board(t), 'potato'), cropGoal(board(t), 'mushroom')]).toEqual([POTATO.perOtter * crew, D.crops.mushroom!.perOtter * crew]);
    t.step({ type: 'crop.limit', def: 'potato', amount: 3 });
    expect([cropGoal(board(t), 'potato'), cropGoal(board(t), 'mushroom')]).toEqual([3, D.crops.mushroom!.perOtter * crew]);
    expect(t.reason({ type: 'crop.limit', def: 'potato', amount: 3 })).toBe('unchanged');
    expect(t.reason({ type: 'crop.limit', def: 'stone', amount: 3 })).toBe('unknownDef');
    expect(t.reason({ type: 'crop.limit', def: 'potato', amount: D.cropMost + 1 })).toBe('badAmount');
    t.step({ type: 'crop.limit', def: 'potato', amount: -1 });
    expect(cropGoal(board(t), 'potato')).toBe(POTATO.perOtter * crew);
  });

  it('are eaten in need, what is about to spoil before what is fresher', () => {
    const t = field([], OUTPUT);
    const o = t.b.otters[0]!;
    give(t, { tile: t.at(6, 6) }, 'mushroom', 2);
    give(t, { tile: t.at(7, 6) }, 'potato', 2);
    expect(chooseFood(board(t), o, o)?.item).toBe('mushroom');
    t.b.fresh[String(t.at(7, 6))] = { potato: D.oldRaw };
    expect(chooseFood(board(t), o, o)?.item).toBe('potato');
    t.b.fresh[String(t.at(7, 6))] = { potato: D.oldRaw + 0.01 };
    expect(chooseFood(board(t), o, o)?.item).toBe('mushroom');
    give(t, { tile: t.at(6, 7) }, 'preservedMeal', 1);
    expect(chooseFood(board(t), o, o)?.item).toBe('preservedMeal');
  });
});
