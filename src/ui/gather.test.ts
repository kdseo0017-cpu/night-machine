/** The window about the dark: how long the fuel for it takes to gather, less what the generator burns. */
import { beforeAll, describe, expect, it } from 'vitest';
import { hourTicks } from '../sim/battle/calendar';
import { readFuel, fuelRate, heartOf, standingRate } from '../sim/battle/devices';
import { fuelPlan } from '../sim/battle/era';
import { groundBefore, hungOn, onField } from '../sim/battle/rig';
import { nearestField } from '../sim/battle/terrain';
import { gathering, gatherText, pumpedADay } from './gather';
import { setLang, t } from './i18n';
import { Session } from './session';
import { against } from './timeWords';
import { tilesOf } from './wayOut';
import './testHouse';

beforeAll(() => setLang('en'));

/** A base that stands on a fuel field, or beside it, with room for all that is pumped. */
const base = (field: boolean) => {
  const session = new Session({ seed: 8, start: 'beginning' });
  const board = () => {
    session.sim.dropDerived(session.world);
    return session.board();
  };
  const { b } = board();
  if (field) {
    // The machine stands so that the rig hangs over the middle of the nearest one.
    const g = board();
    const { x, y } = groundBefore(g, hungOn(g)[0]!.o);
    const near = tilesOf(nearestField(g.cfg, g.d.seed, b, g.d.box)!);
    const to = near[near.length >> 1]!;
    b.travel.x += to.x - x;
    b.travel.y += to.y - y;
  }
  heartOf(board())!.holds = { shale: 150 };
  b.fuel.running = true;
  return { session, board, pieces: () => (readFuel(board()).store + readFuel(board()).elsewhere) * fuelRate(board()) };
};

describe('until the fuel for the dark is gathered', () => {
  for (const field of [true, false]) {
    it(`two days of the real game ${field ? 'on a fuel field' : 'beside it'} bring what the window counts with`, () => {
      const { session, board, pieces } = base(field);
      expect(onField(board())).toBe(field);
      const { cfg, config } = board();
      const said = gathering(board(), 'goal', 100);
      const before = pieces();
      const ticks = 2 * cfg.time.hoursPerDay * hourTicks(config);
      for (let i = 0; i < ticks; i++) session.sim.step(session.world, []);
      const got = (pieces() - before) / 2;
      expect(session.board().b.fuel.running).toBe(true);
      // The rig pumps whole pieces, and one is on the fire.
      expect(Math.abs(got - said.gain)).toBeLessThanOrEqual(1 + pumpedADay(board()) * 0.02);
      expect(said.days).toEqual(field ? 100 / said.gain : null);
      expect(said.elsewhere).toBe(!field);
    }, 120_000);
  }

  it('on the last day the way to the light has what burns until the dark in it already', () => {
    const { board } = base(true);
    const aDay = standingRate(board()) * board().cfg.time.hoursPerDay;
    expect(gathering(board(), 'last', 100).gain - gathering(board(), 'goal', 100).gain).toBe(aDay);
    board().b.fuel.running = false;
    expect(gathering(board(), 'goal', 100).gain).toBe(pumpedADay(board()));
  });

  it('the window says when, or that it never comes together here, and where to go', () => {
    for (const field of [true, false]) {
      const { session, board } = base(field);
      heartOf(board())!.holds = { shale: 20 };
      const { need, have, needFor } = fuelPlan(board(), session.sky);
      const { have: aboard, need: needed } = against(have * fuelRate(board()), need * fuelRate(board()));
      const { days } = gathering(board(), needFor, needed - aboard);
      expect(gatherText(board(), needFor, needed - aboard, false)).toBe(field ? t('eraBox.inDays', { n: days!.toFixed(1) }) : t('eraBox.neverHere'));
      expect(gatherText(board(), needFor, needed - aboard, true)).toBe(t('eraBox.notPumping'));
      expect(gatherText(board(), needFor, 0, false)).toBe('–');
    }
  });
});
