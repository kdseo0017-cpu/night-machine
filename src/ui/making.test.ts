/** The order of a product in a window: its number, the steps to it, and the button for the way [director 2026-12-25]. */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { cropGoal } from '../sim/battle/crops';
import type { GameCommand } from '../sim/types';
import { setLang } from './i18n';
import { cropBy, cropWayButton, orderBy, orderNumber, wayButton } from './making';
import { targetHtml } from './panels';
import { Session } from './session';
import './testHouse';

const { day } = battleConfig.battle;
const [ITEM, CROP] = ['turret', 'mushroom'] as const;

beforeAll(() => setLang('en'));

/** What the two mouse buttons send on a button of the window. */
function clicks(html: string): { left: GameCommand; right: GameCommand } {
  const read = (name: string): GameCommand => JSON.parse(new RegExp(`${name}="([^"]*)"`).exec(html)![1]!.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))) as GameCommand;
  return { left: read('data-send'), right: read('data-back') };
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
  it('one button goes through the three ways and back, and the number comes along', () => {
    const { board, press, order } = setup();
    press(orderBy(board, ITEM, order(), 3).send);
    expect(order()).toMatchObject({ way: 'count', count: 3 });
    const ways = ['count', 'stock', 'endless', 'count'] as const;
    const shown = { count: '3', stock: '3', endless: '∞' };
    for (const [side, line] of [['left', ways], ['right', [...ways].reverse()]] as const) {
      for (const [i, way] of line.entries()) {
        expect([order().way, orderNumber(order())]).toEqual([way, shown[way]]);
        if (i < line.length - 1) press(clicks(wayButton(ITEM, order()))[side]);
      }
    }
  });

  it('nothing ordered stays nothing whatever the way, but for the one without end', () => {
    const { press, order } = setup();
    press(clicks(wayButton(ITEM, order())).left);
    expect(order()).toMatchObject({ way: 'stock', amount: 0 });
    press(clicks(wayButton(ITEM, order())).right);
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
    const goals = [own, own, Infinity, own];
    for (const [i, goal] of goals.entries()) {
      expect(cropGoal(board, CROP)).toBe(goal);
      if (i < goals.length - 1) press(clicks(cropWayButton(board, CROP)).left);
    }
    expect(board.b.cropLimits[CROP]).toBeUndefined();
    press(cropBy(board, CROP, 1).send);
    expect([cropGoal(board, CROP), cropBy(board, CROP, 1).off]).toEqual([own + 1, false]);
    press(clicks(cropWayButton(board, CROP)).left);
    expect(cropBy(board, CROP, 1).off).toBe(true);
  });
});
