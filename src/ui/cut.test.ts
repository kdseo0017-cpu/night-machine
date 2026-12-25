/** The start as it is, on the screen: walls drawn over the cut, and what would be out of reach on the road (review of the new start, 2026-12-23). */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS } from '../config';
import { placeBuilding } from '../sim/map/edit';
import { Controls } from './controls';
import { runsUp } from './doorway';
import { setLang, t } from './i18n';
import { Notes } from './notes';
import { Session } from './session';

const B = battleConfig.battle;
const N = B.deck.size;
beforeAll(() => setLang('en'));

const setup = () => {
  const session = new Session({ seed: 1, start: 'beginning' });
  session.paused = false;
  const { map } = session.world.state;
  const board = () => session.board();
  const at = (x: number, y: number): number => (board().b.deck.y + y) * map.width + board().b.deck.x + x;
  /** The cut closed at once. */
  const shut = (middle: string): void => {
    for (let y = 0; y < N; y++) {
      delete map.base[String(at(0, y))];
      expect(placeBuilding(map, session.sim.config, null, at(0, y), y === 4 ? middle : 'wall').ok).toBe(true);
    }
    session.sim.dropDerived(session.world);
  };
  const setHour = (hour: number): void => {
    board().b.startTick = Math.round(hour * session.hourTicks) - session.world.clock.colonyTick;
  };
  return { session, board, at, shut, setHour };
};

describe('which way a door stands', () => {
  it('goes with the walls beside it, and alone in the cut with the edge of its module', () => {
    const { board, at, shut } = setup();
    // At the start nothing stands beside the fallen door; the other door is in the wall across from it.
    expect(board().map.base[String(at(0, 4))]).toMatchObject({ def: 'door', wrecked: true });
    expect(board().map.base[String(at(N - 1, 4))]).toMatchObject({ def: 'door', wrecked: false });
    expect([runsUp(board(), at(0, 4)), runsUp(board(), at(N - 1, 4)), runsUp(board(), at(4, N - 1))]).toEqual([true, true, false]);
    shut('door');
    expect(runsUp(board(), at(0, 4))).toBe(true);
  });
});

describe('walls drawn over the cut', () => {
  it('leave a door where the door has fallen', () => {
    const { session, board, at } = setup();
    const controls = new Controls(() => undefined, () => undefined);
    controls.take({ kind: 'build', def: 'wall', turned: false });
    const [x, y] = [at(0, 0) % board().d.width + 0.5, Math.floor(at(0, 0) / board().d.width) + 0.5];
    controls.hover = at(0, 0);
    controls.startStroke(x, y);
    controls.paint(session, x, y + N - 1);
    controls.endStroke();
    for (let i = 0; i < 3; i++) session.frame(1 / 30);
    const jobs = board().b.jobs.filter((j) => j.layer === 'base');
    expect(jobs.find((j) => j.tile === at(0, 4))).toMatchObject({ kind: 'repair', def: 'door' });
    expect(jobs.filter((j) => j.kind === 'build').map((j) => j.tile)).toEqual([1, 2, 3, 5, 6, 7].map((i) => at(0, i)));
  });
});

describe('what would be out of reach on the road', () => {
  it('is told of from the day before the dark on, and while it drives; a click shows the place', () => {
    const { session, board, at, shut, setHour } = setup();
    const note = () => new Notes().chips(session, board()).find((c) => c.id === 'beyond');
    board().b.stock[String(at(-3, 7))] = { shale: 20 };
    board().b.stock[String(at(-2, 7))] = { shale: 100 };
    const dark = B.era.lightDays * B.time.hoursPerDay;
    setHour(dark - B.era.noticeHours + 1);
    // Through the open cut everything is within reach.
    expect(note()).toBeUndefined();
    shut('wall');
    const meals = B.start.piles.find((p) => p.item === 'preservedMeal')!.amount;
    expect(note()).toMatchObject({ colour: 'yellow', closable: false, tile: at(-2, 7), text: t('chip.beyond', { goods: `${t('item.shale')} 120, ${t('item.preservedMeal')} ${meals}` }) });
    setHour(dark - B.era.noticeHours - 1);
    expect(note()).toBeUndefined();
    board().b.travel.phase = 'moving';
    expect(note()).toBeDefined();
    shut('door');
    expect(note()).toBeUndefined();
  });
});

describe('a locked door', () => {
  it('is told of when only the way over the ground is left to the food', () => {
    const { session, board, shut } = setup();
    shut('wall');
    const o = board().b.otters[0]!;
    for (const c of COLUMNS) o.marks[c] = 'never';
    const chip = (): boolean => new Notes().chips(session, board()).some((c) => c.id === `locked.${o.id}`);
    expect(chip()).toBe(false);
    for (const x of Object.values(board().map.base)) if (x.door) x.door.locked = true;
    expect(chip()).toBe(true);
  });
});
