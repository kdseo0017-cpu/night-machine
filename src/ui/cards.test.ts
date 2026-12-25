/** What the cards say of a price, in the game as it begins (docs/DECISIONS.md, 2026-12-25: enough stone aboard, and the cards looked as if there were none). */
import { beforeAll, describe, expect, it } from 'vitest';
import { isOuterTile } from '../sim/battle/derive';
import { total } from '../sim/battle/goods';
import { priceOf } from '../sim/battle/placement';
import { setLang, t } from './i18n';
import { cardOf, lacksText } from './panels';
import { Session } from './session';
import { panelHtml } from './words';

beforeAll(() => setLang('en'));

const setup = () => {
  const session = new Session({ seed: 1, start: 'beginning' });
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

  it('the window of a plan tells apart the same two', () => {
    const { session, board, step } = setup();
    const free = (n: number): number[] => [...board().d.deck.keys()].filter((x) => board().d.inside[x] === 1 && board().d.outer[x] !== 1 && board().d.objectOn[x]! < 0).slice(0, n);
    const [tile] = free(1) as [number];
    session.send({ type: 'build.place', def: 'materialRack', tile, turned: false });
    step();
    const html = (): string => panelHtml(session, board(), tile, false);
    // All of it lies in another plan already, and nobody is on the way with any.
    const b = session.world.state.battle!;
    for (const o of b.otters) Object.assign(o, { haul: null, carry: null });
    const all = Object.values(b.stock).reduce((sum, s) => sum + (s.stone ?? 0), 0);
    for (const s of Object.values(b.stock)) delete s.stone;
    const other = { ...structuredClone(b.jobs[0]!), id: b.nextId++, cost: { stone: all }, got: { stone: all } };
    b.jobs.push(other);
    expect(html()).toContain(t('wait.claimed', { goods: t('item.stone') }));
    expect(html()).not.toContain(t('wait.noGoods', { goods: t('item.stone') }));
    b.jobs.pop();
    // With how much is missing.
    expect(html()).toContain(t('wait.noGoods', { goods: `${t('item.stone')} ${b.jobs[0]!.cost.stone! - total(b, 'stone')}` }));
    expect(html()).not.toContain(t('wait.claimed', { goods: t('item.stone') }));
  });
});
