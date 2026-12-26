/** A bench that waits for an otter: no fault at first, told apart after a while of the working day. */
import { describe, expect, it } from 'vitest';
import { deviceStatus } from '../sim/battle/devices';
import { setLang, t } from './i18n';
import { Notes } from './notes';
import { Session } from './session';
import { deviceLine } from './stateLines';
import { LONG_WAIT } from './waits';

describe('a bench that waits for an otter', () => {
  it('says so in grey, and in yellow once two hours of the working day have gone by', () => {
    setLang('en');
    const session = new Session({ seed: 8, start: 'beginning' });
    const { b, cfg, d } = session.board();
    const { clock } = session.world;
    const bench = { ...structuredClone(b.objects[0]!), id: 9999, def: 'workbench', holds: { steel: 40 }, makes: 'steelRound', progress: 0, on: true };
    bench.tile = (b.deck.y + 2) * d.width + b.deck.x + 6;
    b.objects.push(bench);
    b.targets.steelRound = { ...b.targets.steelRound!, way: 'stock', amount: 1000 };
    // Nobody comes, for nothing is stepped here: only the clock goes on.
    const line = (hours: number): string => {
      clock.tick += Math.round(hours * session.hourTicks);
      session.sim.dropDerived(session.world);
      const board = session.board();
      expect(deviceStatus(board, bench)).toBe('noOtter');
      new Notes().chips(session, board);
      return deviceLine(session, board, bench);
    };
    const { workFrom, workTo } = cfg.time;
    line((workFrom - session.sky.hour + 24) % 24);
    session.waits.clear();
    expect(line(0)).toContain(`class="dim">${t('device.noOtter')}`);
    expect(line(LONG_WAIT - 0.5)).toContain(t('device.noOtter'));
    const late = t('device.noOtterLong', { h: LONG_WAIT });
    expect(line(1)).toContain(`class="warn">${late}`);
    // Whoever came and left: it begins anew. The night does not count.
    line(workTo - 1 - session.sky.hour);
    session.waits.clear();
    line(0);
    expect(line(1.1)).toContain(t('device.noOtter'));
    expect(line(3)).toContain(t('device.noOtter'));
  });
});
