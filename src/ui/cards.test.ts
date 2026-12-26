/** What the cards say of a price, in the game as it begins (docs/DECISIONS.md, 2026-12-25: enough stone aboard, and the cards looked as if there were none). */
import { beforeAll, describe, expect, it } from 'vitest';
import { isOuterTile } from '../sim/battle/derive';
import { strengthOf } from '../sim/battle/gate';
import { total } from '../sim/battle/goods';
import { priceOf } from '../sim/battle/placement';
import { setLang, t } from './i18n';
import { cardOf, lacksText } from './panels';
import { Session } from './session';
import { panelHtml, thingCard } from './thingCard';

beforeAll(() => setLang('en'));

const setup = (start: 'beginning' | 'lastDay' = 'beginning') => {
  const session = new Session({ seed: 1, start });
  const board = () => session.board();
  const step = (): void => void session.frame(1 / 30);
  /** The numbers of a price, each with its colour. */
  const card = (id: string) => {
    const { price, poor, shut } = cardOf(board(), id, priceOf(board(), id));
    const colours = [...price.matchAll(/data-product="(\w+)">.*?<\/span>(?:<span class="(\w+)">)?\d+/g)].map((m) => [m[1], m[2] ?? '']);
    return { colours: Object.fromEntries(colours) as Record<string, string>, poor, shut, text: lacksText(board(), priceOf(board(), id)) };
  };
  return { session, board, step, card };
};

describe('a price', () => {
  it('is red for what is not aboard, yellow for what other plans take first, plain when there is enough; only red dims the card', () => {
    const { session, board, step, card } = setup();
    expect(card('smelter')).toEqual({ colours: { stone: '', ore: 'short' }, poor: true, shut: false, text: t('about.poor') });
    expect(card('materialRack')).toEqual({ colours: { stone: '' }, poor: false, shut: false, text: '' });
    // Walls all around both modules, as many as there is stone for and some more.
    const { b, d, map } = board();
    const whole = { ...b, joined: b.joined.map((m) => ({ ...m, closed: true })) };
    const rim = [...d.deck.keys()].filter((x) => isOuterTile(whole, d.width, x) && !map.base[String(x)]);
    for (const tile of rim) session.send({ type: 'build.place', def: 'wall', tile, turned: false });
    step();
    const stone = total(board().b, 'stone');
    const claimed = board().b.jobs.reduce((sum, j) => sum + (j.cost.stone ?? 0), 0);
    expect(stone - claimed).toBeLessThan(priceOf(board(), 'smelter').stone!);
    expect(stone).toBeGreaterThan(priceOf(board(), 'smelter').stone!);
    // Each number by itself: there is no ore at all.
    expect(card('smelter')).toEqual({ colours: { stone: 'claimed', ore: 'short' }, poor: true, shut: false, text: t('about.poor') });
    session.send({ type: 'debug.goods', item: 'ore', amount: priceOf(board(), 'smelter').ore! });
    step();
    expect(card('smelter')).toEqual({ colours: { stone: 'claimed', ore: '' }, poor: false, shut: false, text: t('about.claimed') });
    // What the workbench makes, and what has to be found out first, are reckoned the same way.
    expect(card('turret').colours).toEqual({ steel: '' });
    const steel = total(board().b, 'steel');
    const corners = [...d.deck.keys()].filter((x) => board().map.base[String(x)]?.def === 'wall' && !board().map.base[String(x)]!.wrecked && !board().map.mount[String(x)]);
    for (const tile of corners.slice(0, Math.floor(steel / 40))) session.send({ type: 'build.place', def: 'turret', tile, turned: false });
    step();
    expect(card('turret')).toEqual({ colours: { steel: 'claimed' }, poor: false, shut: false, text: t('about.claimed') });
    expect(card('mortar')).toMatchObject({ poor: false, shut: true });
    expect(card('mortar').colours.steel).toBe('claimed');
  });

  it('the window of a plan says how much is missing, or which plan before it gets the goods', () => {
    const { session, board, step } = setup();
    const free = (n: number): number[] => [...board().d.deck.keys()].filter((x) => board().d.inside[x] === 1 && board().d.outer[x] !== 1 && board().d.objectOn[x]! < 0).slice(0, n);
    const [tile] = free(1) as [number];
    session.send({ type: 'build.place', def: 'materialRack', tile, turned: false });
    step();
    const html = (): string => {
      session.sim.dropDerived(session.world);
      return panelHtml(session, board(), tile, false);
    };
    // All of it lies in another plan already, and nobody is on the way with any.
    const b = session.world.state.battle!;
    for (const o of b.otters) Object.assign(o, { haul: null, carry: null });
    const all = Object.values(b.stock).reduce((sum, s) => sum + (s.stone ?? 0), 0);
    for (const s of Object.values(b.stock)) delete s.stone;
    const own = b.jobs[0]!;
    // A bed that was planned before it has got all there is and lacks some more.
    const other = { ...structuredClone(own), id: own.id - 1, tile: free(2)[1]!, def: 'bed', cost: { stone: all + 1 }, got: { stone: all } };
    b.jobs = [other, own];
    const behind = t('wait.behind', { name: t('thing.bed'), goods: t('item.stone') });
    expect(html()).toContain(behind);
    expect(html()).not.toContain(t('item.stone') + ' ' + own.cost.stone!);
    b.jobs = [own];
    b.used.stone = (b.used.stone ?? 0) + all;
    // With how much is missing.
    expect(html()).toContain(t('wait.noGoods', { goods: `${t('item.stone')} ${own.cost.stone! - total(b, 'stone')}` }));
    expect(html()).not.toContain(behind);
  });
});

describe('the card of a door', () => {
  it('says what the door of the hull really has', () => {
    const { session, board } = setup('lastDay');
    const { config, d, map } = board();
    const tile = Object.keys(map.base).map(Number).find((x) => d.outer[x] === 1 && config.buildings[map.base[String(x)]!.def]?.door) as number;
    const { whole } = strengthOf(board(), tile);
    expect(whole).toBe(Math.round(config.battle.structures[map.base[String(tile)]!.def]!.hp * config.battle.gate.doorHealth));
    expect(thingCard(session, board(), tile)).toMatch(new RegExp(`\\b${whole}\\b`));
  });
});
