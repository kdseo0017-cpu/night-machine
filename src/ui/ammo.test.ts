/** What the screen says of ammunition: the store on the card, which turret is silent for want of it, and the one notice. */
import { beforeEach, describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { emptyChip, empties, storeOf } from './ammo';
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
  const chips = () => new Notes().chips(session, look()).filter((c) => c.id === 'ammo');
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

  it('is one for all turrets, and only when there is nothing to load', () => {
    const { guns, look, fill, lay, chips, b } = setup();
    expect(chips()).toEqual([]);
    for (const gun of guns) fill(gun, 0);
    lay(80);
    expect([chips(), empties(look()).length]).toEqual([[], guns.length]);
    lay(0);
    expect(emptyChip(look())!.text).toContain(String(guns.length));
    expect(chips()).toMatchObject([{ colour: 'yellow', tile: Math.min(...guns) }]);
    // A click on it leads to where they are made, once there is such a place.
    const bench = structuredClone(b.objects[0]!);
    b.objects.push({ ...bench, id: 99999, def: 'workbench', tile: 4321, holds: {} });
    expect(chips()).toMatchObject([{ tile: 4321 }]);
    b.objects.pop();
    // With the lever down it stands as well.
    b.leverDown = true;
    expect(chips()).toHaveLength(1);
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
