/** Racks for crops on the screen: one in the place of another, and the button to harvest at once (docs/design/otters-day.md, 12 and 17). */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { cropGives, harvestFits, newCrop } from '../sim/battle/crops';
import { cropProblem } from '../sim/battle/placement';
import type { GameCommand } from '../sim/types';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { Session } from './session';
import { givesText, panelHtml } from './thingCard';
import './testHouse';

beforeAll(() => setLang('en'));

const CROPS = battleConfig.battle.day.crops;
const MUSHROOM = CROPS.mushroom!;

/** A paused game with three bare tiles in a row and nothing growing yet. */
const setup = () => {
  const session = new Session({ seed: 1, start: 'beginning' });
  session.paused = true;
  const controls = new Controls(() => undefined, () => undefined);
  const board = () => session.board();
  const { b } = board();
  b.crops = {};
  b.objectsRev++;
  b.research.done.push('growLights');
  const { width } = board().d;
  const free = [...board().d.deck.keys()].filter((x) => cropProblem(board(), 'mushroom', x) === null);
  const first = free.find((x) => free.includes(x + 1) && free.includes(x + 2))!;
  const tiles = [first, first + 1, first + 2] as const;
  const grow = (tile: number, def: string, grown: number): void => {
    b.crops[String(tile)] = { ...newCrop(def), sown: true, grown, peak: grown };
    b.objectsRev++;
  };
  /** The commands of the buttons on the card of a tile that harvest, and whether they can be pressed. */
  const buttons = (tile: number): { text: string; send: GameCommand; off: boolean }[] =>
    [...panelHtml(session, board(), tile, false).matchAll(/<button([^>]*) data-send="([^"]*)">([^<]*)<\/button>/g)]
      .map(([, rest = '', send = '', text = '']) => ({ text, off: rest.includes('disabled'), send: JSON.parse(send.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))) as GameCommand }))
      .filter((x) => x.send.type === 'crop.harvest');
  const draw = (def: string, from: number, to: number): void => {
    const at = (tile: number): [number, number] => [(tile % width) + 0.5, Math.floor(tile / width) + 0.5];
    controls.take({ kind: 'crop', def });
    controls.hover = from;
    controls.startStroke(...at(from));
    controls.use(session, ...at(from), []);
    controls.paint(session, ...at(to));
    controls.endStroke();
    session.frame(1 / 30);
    controls.take({ kind: 'hand' });
  };
  return { session, controls, board, tiles, grow, buttons, draw };
};

describe('harvesting at once from the card of a rack', () => {
  it('says what it gives and what waiting would give, and is taken back in the same place', () => {
    const { session, board, tiles, grow, buttons } = setup();
    const [a, b] = tiles;
    const early = MUSHROOM.hours - 20;
    grow(a, 'mushroom', early);
    const gives = cropGives(board().cfg, board().b.crops[String(a)]!);
    expect(gives).toBeGreaterThan(0);
    expect(buttons(a)).toEqual([{ text: t('crop.nowOr', { n: gives, h: 20, all: MUSHROOM.yield }), off: false, send: { type: 'crop.harvest', tiles: [a], on: true } }]);
    grow(b, 'mushroom', MUSHROOM.hours);
    expect(buttons(b).map((x) => [x.text, x.off])).toEqual([[t('crop.now', { n: MUSHROOM.yield }), false], [t('crop.allNow', { n: gives + MUSHROOM.yield }), false]]);
    session.send(buttons(b)[1]!.send);
    session.frame(1 / 30);
    expect([a, b].map((x) => board().b.crops[String(x)]!.now)).toEqual([true, true]);
    expect(buttons(a).map((x) => [x.text, x.send])).toEqual([[t('crop.nowOff'), { type: 'crop.harvest', tiles: [a], on: false }], [t('crop.all'), { type: 'crop.harvest', tiles: [a, b], on: false }]]);
  });

  it('is off and says why while there is nothing to take', () => {
    const { session, board, tiles, grow, buttons } = setup();
    grow(tiles[0], 'mushroom', 1);
    const from = Array.from({ length: MUSHROOM.hours }, (_, h) => h).find((h) => cropGives(board().cfg, { ...newCrop('mushroom'), sown: true, grown: h }) > 0)!;
    expect(buttons(tiles[0]).map((x) => x.off)).toEqual([true]);
    expect(panelHtml(session, board(), tiles[0], false)).toContain(t('crop.tooSoon', { n: from - 1 }));
  });

  it('says that there is no room to lay it down instead of promising a harvest', () => {
    const { session, board, tiles, grow, buttons } = setup();
    const [a, b] = tiles;
    grow(a, 'mushroom', MUSHROOM.hours - 20);
    grow(b, 'mushroom', MUSHROOM.hours);
    const says = (tile: number): string[] => (['crop.ordered', 'crop.noRoom'] as const).filter((key) => panelHtml(session, board(), tile, false).includes(t(key, { n: cropGives(board().cfg, board().b.crops[String(tile)]!) })));
    expect([says(a), says(b)]).toEqual([[], []]);
    session.send(buttons(a)[0]!.send);
    session.frame(1 / 30);
    expect(says(a)).toEqual(['crop.ordered']);
    // Every tile on which something could lie is full.
    const { cfg, d } = board();
    const stone = Math.ceil((10 * cfg.goods.floorVolume) / cfg.items.stone!.volume);
    d.deck.forEach((on, tile) => on === 1 && !board().b.crops[String(tile)] && (board().b.stock[String(tile)] = { stone }));
    board().b.objectsRev++;
    // The ripe one waits for the same reason, though nobody has ordered it.
    expect([harvestFits(board(), a), says(a), says(b)]).toEqual([false, ['crop.noRoom'], ['crop.noRoom']]);
  });

  it('taking the rack down names the pieces that come out', () => {
    const { board, tiles, grow } = setup();
    grow(tiles[0], 'mushroom', MUSHROOM.hours);
    expect(givesText(board(), tiles[0])).toContain(`${t('item.mushroom')} ${MUSHROOM.yield}`);
  });
});

describe('a rack for one crop over that of another', () => {
  it('says what is taken down for it before and after the click', () => {
    const { session, controls, board, tiles, grow } = setup();
    const [a] = tiles;
    grow(a, 'mushroom', 30);
    controls.take({ kind: 'crop', def: 'potato' });
    controls.hover = a;
    expect(controls.preview(board())).toMatchObject({ problem: null, same: false, down: 'mushroom' });
    controls.take({ kind: 'crop', def: 'mushroom' });
    controls.hover = a;
    expect(controls.preview(board())).toMatchObject({ problem: null, same: true });
    session.send({ type: 'crop.mark', tiles: [a], def: 'potato' });
    session.frame(1 / 30);
    const html = panelHtml(session, board(), a, false);
    // The old one grows on, and can still be harvested.
    for (const text of [t('plan.instead', { name: t('thing.mushroom') }), 'job.cancel', 'crop.harvest']) expect(html).toContain(text);
  });

  it('a stroke takes down only what its first tile did', () => {
    const { board, tiles, grow, draw } = setup();
    const [a, b, c] = tiles;
    grow(b, 'mushroom', 30);
    draw('potato', a, c);
    const plans = (): number[] => board().b.jobs.filter((j) => j.layer === 'crop').map((j) => j.tile);
    expect(plans()).toEqual([a, c]);
    draw('potato', b, c);
    expect(plans()).toEqual([a, c, b]);
  });
});
