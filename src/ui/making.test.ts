/** The order of a product in a window: its number, the steps to it, and its ways [director 2026-12-25]. */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { cropGoal } from '../sim/battle/crops';
import type { GameCommand } from '../sim/types';
import { setLang } from './i18n';
import { cropBy, cropWayButtons, orderBy, orderNumber, wayButtons } from './making';
import { targetHtml } from './panels';
import { Session } from './session';
import './testHouse';

const { day } = battleConfig.battle;
const [ITEM, CROP] = ['turret', 'mushroom'] as const;

beforeAll(() => setLang('en'));

/** The ways that stand side by side: which is lit, and what a click on each sends. */
function ways(html: string): { lit: number[]; sends: GameCommand[] } {
  const buttons = [...html.matchAll(/<button class="([^"]*)"[^>]* data-send="([^"]*)"/g)];
  const read = (text: string): GameCommand => JSON.parse(text.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))) as GameCommand;
  return { lit: buttons.flatMap(([, name], i) => (name === 'on' ? [i] : [])), sends: buttons.map(([, , send]) => read(send!)) };
}

function setup() {
  const session = new Session({ seed: 1, start: 'beginning' });
  const board = session.board();
  const press = (command: GameCommand): void => {
    session.send(command);
    session.frame(1 / 30);
  };
  return { board, press, order: () => board.b.targets[ITEM]! };
}

describe('the order of a product', () => {
  it('its three ways stand side by side, the one that is on lit, and the number comes along', () => {
    const { board, press, order } = setup();
    press(orderBy(board, ITEM, order(), 3).send);
    expect(order()).toMatchObject({ way: 'count', count: 3 });
    const all = ['count', 'stock', 'endless'] as const;
    const shown = { count: '3', stock: '3', endless: '∞' };
    for (const way of ['stock', 'endless', 'count', 'endless', 'stock', 'count'] as const) {
      press(ways(wayButtons(ITEM, order())).sends[all.indexOf(way)]!);
      expect([order().way, orderNumber(order())]).toEqual([way, shown[way]]);
      const { lit, sends } = ways(wayButtons(ITEM, order()));
      // A click on the lit one asks for nothing.
      expect([lit, sends[all.indexOf(way)]]).toEqual([[all.indexOf(way)], []]);
    }
  });

  it('nothing ordered stays nothing whatever the way, but for the one without end', () => {
    const { press, order } = setup();
    press(ways(wayButtons(ITEM, order())).sends[1]!);
    expect(order()).toMatchObject({ way: 'stock', amount: 0 });
    press(ways(wayButtons(ITEM, order())).sends[0]!);
    expect(order()).toMatchObject({ way: 'count', count: 0 });
  });

  it('a step stops at none and at the most, and there are none without end', () => {
    const { board, press, order } = setup();
    const { most } = day.targets[ITEM]!;
    expect(orderBy(board, ITEM, order(), -1).off).toBe(true);
    expect(orderBy(board, ITEM, order(), 10 * most)).toEqual({ send: { type: 'target.set', item: ITEM, way: 'count', amount: most }, off: false });
    press({ type: 'target.set', item: ITEM, way: 'endless', amount: 0 });
    expect([-1, 1].map((by) => orderBy(board, ITEM, order(), by).off)).toEqual([true, true]);
    expect(targetHtml(board, ITEM)).toContain('<b>∞</b>');
  });

  it('a crop goes by the otters, up to a number, or without end', () => {
    const { board, press } = setup();
    const own = cropGoal(board, CROP);
    for (const [i, goal] of [[1, own], [2, Infinity], [1, own], [0, own]] as const) {
      press(ways(cropWayButtons(board, CROP)).sends[i]!);
      expect([cropGoal(board, CROP), ways(cropWayButtons(board, CROP)).lit]).toEqual([goal, [i]]);
    }
    expect(board.b.cropLimits[CROP]).toBeUndefined();
    press(cropBy(board, CROP, 1).send);
    expect([cropGoal(board, CROP), cropBy(board, CROP, 1).off]).toEqual([own + 1, false]);
    press(ways(cropWayButtons(board, CROP)).sends[2]!);
    expect(cropBy(board, CROP, 1).off).toBe(true);
  });
});
