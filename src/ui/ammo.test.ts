/** What the screen says of ammunition: the store on the card, which turret is silent for want of it, and the one notice. */
import { beforeEach, describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { empties, needsText, storeOf } from './ammo';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { Notes } from './notes';
import { ordersHtml } from './panels';
import { Session } from './session';
import { whyOff } from './stateLines';
import { thingCard } from './thingCard';
import { tileHtml } from './tileNote';

const B = battleConfig.battle;
const { item: ROUND, holds: FULL } = B.weapons.turret!.ammo!;

/** Everything here is only read, so the books need not agree with what is set by hand. */
const setup = () => {
  const session = new Session({ seed: 8, start: 'beginning' });
  const board = session.board();
  const { b, map } = board;
  // A second one, on another wall.
  const wall = Object.keys(map.base).find((x) => !map.mount[x] && !map.base[x]!.door && !map.base[x]!.wrecked)!;
  const [first] = Object.keys(map.mount).filter((x) => map.mount[x]!.def === 'turret') as [string];
  map.mount[wall] = structuredClone(map.mount[first]!);
  b.magazines[wall] = { holds: { [ROUND]: FULL }, begun: 0 };
  const guns = [Number(first), Number(wall)];
  const look = (): ReturnType<Session['board']> => (session.sim.dropDerived(session.world), session.board());
  const fill = (tile: number, pieces: number): void => void (b.magazines[String(tile)] = { holds: pieces > 0 ? { [ROUND]: pieces } : {}, begun: 0 });
  /** So many rounds lie on the deck, and nowhere else. */
  const lay = (n: number): void => {
    for (const goods of [...Object.values(b.stock), ...b.objects.map((o) => o.holds)]) delete goods[ROUND];
    if (n > 0) b.stock[String(b.objects[0]!.tile)] = { [ROUND]: n };
  };
  const chips = () => new Notes().chips(session, look()).filter((c) => c.id.startsWith('ammo'));
  return { session, board, b, map, guns, look, fill, lay, chips };
};

describe('the store of a turret', () => {
  beforeEach(() => setLang('en'));

  it('stands on its card with its number, and what lies aboard for it', () => {
    const { session, guns, look, fill, lay } = setup();
    fill(guns[0]!, 112);
    lay(37);
    const card = thingCard(session, look(), guns[0]!);
    expect(card).toContain(`112 / ${FULL}`);
    expect(card).toContain(t('ammo.stock', { n: 37 }));
    expect(card).not.toContain('class="bad"');
  });

  it('is added up for turrets that are picked together', () => {
    const { session, guns, look, fill } = setup();
    fill(guns[0]!, 100);
    fill(guns[1]!, 20);
    expect(storeOf(look(), guns.slice(0, 2))).toMatchObject({ held: 120, most: 2 * FULL });
    expect(thingCard(session, look(), guns[0]!, false, guns.slice(0, 2))).toContain(`120 / ${2 * FULL}`);
  });

  it('empty, it says which of the two is so: none is aboard, or nobody has brought it', () => {
    const { session, board, guns, look, fill, lay } = setup();
    const [gun] = guns as [number, number];
    const controls = new Controls(() => {}, () => {});
    controls.hover = gun;
    fill(gun, 0);
    for (const [n, says, not] of [[0, 'ammo.none', 'ammo.unloaded'], [50, 'ammo.unloaded', 'ammo.none']] as const) {
      lay(n);
      const item = t(`item.${ROUND}`);
      for (const html of [thingCard(session, look(), gun), tileHtml(session, look(), controls)]) {
        expect(html).toContain(t(says, { item }));
        expect(html).not.toContain(t(not, { item }));
        // Want of power is another matter.
        expect(html).not.toContain(whyOff(board, 'turret'));
      }
    }
  });

  it('empty, with an otter on its way to load it, says that and no fault', () => {
    const { session, b, guns, look, fill, lay } = setup();
    fill(guns[0]!, 0);
    lay(FULL);
    const coming = { item: ROUND, amount: 50, from: { at: 'stock', id: 0 }, to: { at: 'mount', id: guns[0]! }, held: true, picks: [] };
    b.otters[0]!.haul = coming as unknown as (typeof b.otters)[number]['haul'];
    const store = storeOf(look(), [guns[0]!])!;
    expect(store).toMatchObject({ silent: 'unloaded', coming: 50 });
    const card = thingCard(session, look(), guns[0]!);
    expect(card).toContain(t('ammo.loading'));
    expect(card).not.toContain(t('ammo.unloaded'));
    expect(card).not.toContain('class="bad"');
  });

  it('that no otter can get to says so, on the card, under the mouse and in a notice', () => {
    const { session, board, b, map, guns, look, fill, lay, chips } = setup();
    const { width } = board.d;
    // A block of three by three walls at the corner of the base, and the turret on its outer corner.
    const walls = Object.keys(map.base).map(Number);
    const [x, y] = [Math.min(...walls.map((w) => w % width)), Math.min(...walls.map((w) => Math.floor(w / width)))];
    const wall = structuredClone(map.base[walls.find((w) => !map.base[w]!.door && !map.base[w]!.wrecked)!]!);
    for (let i = 0; i < 9; i++) map.base[(y + Math.floor(i / 3)) * width + x + (i % 3)] = structuredClone(wall);
    const gun = y * width + x;
    map.mount[gun] = structuredClone(map.mount[guns[0]!]!);
    for (const tile of guns) fill(tile, FULL);
    fill(gun, 0);
    const controls = new Controls(() => {}, () => {});
    controls.hover = gun;
    for (const n of [0, 50]) {
      lay(n);
      for (const html of [thingCard(session, look(), gun), tileHtml(session, look(), controls)]) expect(html).toContain(t('ammo.cutOff'));
      expect(chips()).toMatchObject([{ id: 'ammo.cutOff', colour: 'yellow', tile: gun, text: t('chip.ammoCutOff', { who: t('thing.turret') }) }]);
    }
    // With some in it, it is a line of its own; full, there is nothing to say.
    fill(gun, 10);
    expect(thingCard(session, look(), gun)).toContain(t('ammo.noWay'));
    expect(chips()).toEqual([]);
    fill(gun, FULL);
    expect(thingCard(session, look(), gun)).not.toContain(t('ammo.noWay'));
    // The others are within reach, and with everybody down it is not the way that lacks.
    fill(guns[0]!, 0);
    expect(empties(look())).toMatchObject([{ tile: guns[0], silent: 'unloaded' }]);
    fill(gun, 0);
    for (const o of b.otters) o.down = true;
    expect(empties(look()).every((e) => e.silent === 'unloaded')).toBe(true);
  });

  it('says when what lies aboard is kept for a turret that is still to be built', () => {
    const { session, b, map, guns, look, fill, lay } = setup();
    const part = Math.ceil(FULL * B.ammo.scarceShare);
    const card = (): string => thingCard(session, look(), guns[0]!);
    for (const tile of guns) fill(tile, part);
    lay(part);
    expect(card()).not.toContain(t('ammo.kept'));
    const wall = Number(Object.keys(map.base).find((x) => !map.mount[x] && !map.base[x]!.door && !map.base[x]!.wrecked)!);
    const plan = { id: 99998, kind: 'build', layer: 'mount', def: 'turret', tile: wall, otter: -1, done: 0, cost: { turret: 1 }, got: {} } as unknown as (typeof b.jobs)[number];
    b.jobs.push(plan);
    // A mere plan keeps nothing.
    expect(card()).not.toContain(t('ammo.kept'));
    plan.got = { turret: 1 };
    expect(card()).toContain(t('ammo.kept'));
    // More than that one is to have, or a store that has less than its part: somebody comes.
    lay(part + 1);
    expect(card()).not.toContain(t('ammo.kept'));
    lay(part);
    fill(guns[0]!, part - 1);
    expect(card()).not.toContain(t('ammo.kept'));
  });

  it('is not told of a wreck', () => {
    const { guns, map, look, fill } = setup();
    fill(guns[0]!, 0);
    map.mount[String(guns[0])]!.wrecked = true;
    expect(storeOf(look(), [guns[0]!])).toBeNull();
    expect(empties(look())).toEqual([]);
  });
});

describe('the notice', () => {
  beforeEach(() => setLang('en'));

  /** A bench that stands, at a tile of its own. */
  const build = (b: ReturnType<typeof setup>['b']): number => {
    b.objects.push({ ...structuredClone(b.objects[0]!), id: 99999, def: 'workbench', tile: 4321, holds: {} });
    return 4321;
  };

  it('is one for all turrets, and only when there is nothing to load', () => {
    const { guns, look, fill, lay, chips, b } = setup();
    expect(chips()).toEqual([]);
    for (const gun of guns) fill(gun, 0);
    lay(guns.length * FULL);
    expect([chips(), empties(look()).length]).toEqual([[], guns.length]);
    lay(0);
    const item = t(`item.${ROUND}`);
    const who = t('ammo.several', { name: t('thing.turret'), n: guns.length });
    // Without a bench nothing can be ordered.
    expect(chips()).toMatchObject([{ colour: 'yellow', tile: Math.min(...guns), text: t('chip.ammoBuild', { who, items: item, place: t('thing.workbench') }) }]);
    // With one it leads there, to the very product.
    const bench = build(b);
    expect(chips()).toMatchObject([{ tile: bench, item: ROUND, text: t('chip.ammoOrder', { who, items: item, place: t('thing.workbench') }) }]);
    // On order it only says how things are; laid aside it is as good as not ordered.
    b.targets[ROUND]!.amount = 100;
    expect(chips()).toMatchObject([{ id: 'ammo', tile: bench, text: t('chip.ammo', { who, items: item }) }]);
    b.targets[ROUND]!.paused = true;
    expect(chips()).toMatchObject([{ text: t('chip.ammoOrder', { who, items: item, place: t('thing.workbench') }) }]);
  });

  it('is a notice of its own for each kind that nobody has ordered, and a single one in a raid', () => {
    const { guns, map, fill, lay, chips, b, session } = setup();
    map.mount[String(guns[0])]!.def = 'mortar';
    const shell = B.weapons.mortar!.ammo!.item;
    b.magazines[String(guns[0])] = { holds: {}, begun: 0 };
    fill(guns[1]!, 0);
    lay(0);
    // As long as there is no bench, that is all there is to say.
    expect(chips().map((c) => c.id)).toEqual(['ammo.workbench']);
    build(b);
    expect(chips().map((c) => c.id).sort()).toEqual([`ammo.${shell}`, `ammo.${ROUND}`].sort());
    b.targets[ROUND]!.amount = 100;
    expect(chips().map((c) => c.id).sort()).toEqual(['ammo', `ammo.${shell}`]);
    session.send({ type: 'debug.raid', count: 5 });
    session.frame(1 / 30);
    expect(b.raid).not.toBeNull();
    // With the lever down no bench works.
    b.leverDown = true;
    expect(chips()).toMatchObject([{ id: 'ammo', colour: 'red' }]);
  });

  it('comes in peace before a turret is empty: under two thirds, with none aboard and none ordered', () => {
    const { guns, fill, lay, chips, b, session } = setup();
    const bench = build(b);
    for (const tile of guns) fill(tile, FULL);
    lay(0);
    expect(chips()).toEqual([]);
    fill(guns[1]!, Math.ceil((FULL * 2) / 3));
    expect(chips()).toEqual([]);
    fill(guns[1]!, Math.floor((FULL * 2) / 3) - 1);
    const values = { items: t(`item.${ROUND}`), place: t('thing.workbench') };
    expect(chips()).toMatchObject([{ id: `ammo.${ROUND}`, colour: 'yellow', tile: bench, item: ROUND, text: t('chip.ammoLow', values) }]);
    // Fewer aboard than the turrets lack: other words. Enough, or on order: nothing to say. Laid aside is not on order.
    const lack = FULL - Math.floor((FULL * 2) / 3) + 1;
    lay(lack - 1);
    expect(chips()).toMatchObject([{ id: `ammo.${ROUND}`, text: t('chip.ammoFew', values) }]);
    lay(lack);
    expect(chips()).toEqual([]);
    lay(0);
    b.targets[ROUND]!.amount = 100;
    expect(chips()).toEqual([]);
    b.targets[ROUND]!.paused = true;
    expect(chips()).toHaveLength(1);
    // Without a bench that comes first.
    b.objects.pop();
    expect(chips()).toMatchObject([{ tile: guns[1], text: t('chip.ammoLowBuild', values) }]);
    // The alarm still leaves time for an order. Once they are here it is too late, and the turret still fires.
    session.send({ type: 'debug.raid', count: 5 });
    session.frame(1 / 30);
    expect(b.raid).not.toBeNull();
    expect(chips()).toMatchObject([{ colour: 'red', text: t('chip.ammoLowBuild', values) }]);
    b.records[b.raid!.index]!.contactTick = session.world.clock.tick;
    expect(chips()).toEqual([]);
  });

  it('says after six working hours that nobody makes what was ordered, and leads to the table of work', () => {
    const { guns, fill, lay, b, session, look, board } = setup();
    for (const tile of guns) fill(tile, 0);
    lay(0);
    // On free deck beside the generator, where an otter gets to.
    const bench = b.objects[0]!.tile - 2;
    build(b);
    b.objects.at(-1)!.tile = bench;
    b.targets[ROUND]!.amount = 100;
    b.stock[String(b.objects[0]!.tile)] = { steel: 100 };
    const notes = new Notes();
    const chips = () => notes.chips(session, look()).filter((c) => c.id.startsWith('ammo'));
    const { clock } = session.world;
    const { workFrom, workTo } = board.cfg.time;
    const passes = (hours: number): void => void (clock.tick += hours * session.hourTicks);
    // Two hours before the end of the working day: the night does not count.
    passes((workTo - 2 - session.sky.hour + 24) % 24);
    const general = [{ id: 'ammo', tile: bench }];
    expect(chips()).toMatchObject(general);
    passes(1.9);
    expect(chips()).toMatchObject(general);
    for (let h = 0; h < 24 - workTo + workFrom; h++) (passes(1), chips());
    passes(3);
    expect(chips()).toMatchObject(general);
    passes(2);
    expect(chips()).toMatchObject([{ id: 'ammo.unmade', window: 'table', colour: 'yellow', text: t('chip.ammoUnmade', { items: t(`item.${ROUND}`) }) }]);
    // Somebody goes there: it begins anew.
    b.otters[0]!.device = b.objects.at(-1)!.id;
    expect(chips()).toMatchObject(general);
    b.otters[0]!.device = -1;
    expect(chips()).toMatchObject(general);
  });

  it('comes before the turret does: its card says what has to be made for it, and where', () => {
    const { b, look } = setup();
    const line = (def: string, place: string): string => t('ammo.needs', { item: t(`item.${B.weapons[def]!.ammo!.item}`), place: t(`thing.${place}`) });
    expect(needsText(look(), 'mortar')).toBe(line('mortar', 'workbench'));
    expect(needsText(look(), 'flame')).toBe(line('flame', 'refinery'));
    expect(needsText(look(), 'wall')).toBe('');
    // Ordered at a bench that stands: it comes.
    build(b);
    b.targets[B.weapons.mortar!.ammo!.item]!.amount = 5;
    expect(needsText(look(), 'mortar')).toBe('');
    b.stock[String(b.objects[0]!.tile)] = { [B.weapons.flame!.ammo!.item]: 1 };
    expect(needsText(look(), 'flame')).toBe('');
  });
});

describe('the bench', () => {
  it('says what comes out of one batch, and has nothing on order by itself', () => {
    setLang('en');
    const { look, lay } = setup();
    lay(120);
    const bench = Object.values(B.objects).find((x) => x.device?.makes.includes(ROUND))!.device!;
    const html = ordersHtml(look(), bench);
    expect(html).toContain(`→ ${bench.recipes![ROUND]!.gives}`);
    expect(html).not.toContain(`data-target="${ROUND}"`);
    // Up to a stock: the first click asks for more than there is.
    const [step] = battleConfig.battle.day.targets[ROUND]!.steps;
    expect(html.replaceAll('&#34;', '"')).toContain(`"amount":${(Math.floor(120 / step) + 1) * step}`);
  });
});
