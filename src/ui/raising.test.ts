/** The button in the window of a wall or door that raises it to the next step (docs/DECISIONS.md, 2026-12-25). */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { raisePrice } from '../sim/battle/raise';
import type { GameCommand } from '../sim/types';
import { setLang, t } from './i18n';
import { raiseHtml } from './raising';
import { Session } from './session';
import { panelHtml } from './thingCard';
import './testHouse';

const { steps } = battleConfig.battle.walls;
beforeAll(() => setLang('en'));

const setup = () => {
  const session = new Session({ seed: 1, start: 'beginning' });
  const board = () => session.board();
  board().b.research.done = steps.map((s) => s.needs).filter((id) => id !== '');
  const { base, mount } = session.world.state.map;
  const [wall] = Object.keys(base).map(Number).filter((x) => base[String(x)]!.def === steps[0]!.wall && !mount[String(x)]);
  const html = (): string => panelHtml(session, board(), wall!, false);
  /** The commands of the buttons that can be pressed, by their words. */
  const buttons = (): Record<string, GameCommand> =>
    Object.fromEntries(
      [...html().matchAll(/<button([^>]*) data-send="([^"]*)"[^>]*>(.*?)<\/button>/g)]
        .filter((m) => !m[1]!.includes('disabled'))
        .map((m) => [m[3]!.replace(/<[^>]*>/g, ''), JSON.parse(m[2]!.replace(/&#34;/g, '"')) as GameCommand]),
    );
  const send = (command: GameCommand): void => {
    session.send(command);
    session.frame(1 / 30);
  };
  session.paused = true;
  return { send, board, base, mount, wall: wall!, html, buttons };
};

describe('raising a wall in its window', () => {
  it('orders what drawing the next step over it does, and calls it off again, in a pause too', () => {
    const { send, board, wall, html, buttons } = setup();
    const order = buttons()[t('wall.raise')]!;
    expect(order).toEqual({ type: 'build.place', def: steps[1]!.wall, tile: wall, turned: false });
    for (const n of Object.values(raisePrice(battleConfig.battle, steps[0]!.wall, steps[1]!.wall))) expect(raiseHtml(board(), wall)).toContain(String(n));
    send(order);
    expect(board().b.jobs.filter((j) => j.tile === wall).map((j) => j.def)).toEqual([steps[1]!.wall]);
    // It still is the wall that stands there, and the way back takes the place of the button.
    expect(html()).toContain(t(`thing.${steps[0]!.wall}`));
    expect(html()).toContain(t('plan.upgrade'));
    expect(buttons()[t('wall.raise')]).toBeUndefined();
    send(buttons()[t('cancel.upgrade')]!);
    expect(board().b.jobs.filter((j) => j.tile === wall)).toEqual([]);
    expect(buttons()[t('wall.raise')]).toEqual(order);
  });

  it('goes on from step to step, for a door as for a wall, and ends at the last', () => {
    const { board, base, wall } = setup();
    for (const [i, step] of steps.entries()) {
      for (const kind of ['wall', 'door'] as const) {
        base[String(wall)] = { ...base[String(wall)]!, def: step[kind], door: kind === 'door' ? { open: false, locked: false } : null } as (typeof base)[string];
        const next = steps[i + 1]?.[kind];
        if (next) expect(raiseHtml(board(), wall)).toContain(`&#34;def&#34;:&#34;${next}&#34;`);
        else expect(raiseHtml(board(), wall)).toBe('');
      }
    }
  });

  it('is there but grey while the project is not found out, and names it', () => {
    const { board, base, wall, html, buttons } = setup();
    const locked = steps.findIndex((s) => s.needs !== '');
    base[String(wall)]!.def = steps[locked - 1]!.wall;
    expect(buttons()[t('wall.raise')]).toBeDefined();
    board().b.research.done = [];
    expect(raiseHtml(board(), wall)).toMatch(/<button[^>]* disabled/);
    expect(html()).toContain(t('about.needs', { project: t(`project.${steps[locked]!.needs}`) }));
    expect(buttons()[t('wall.raise')]).toBeUndefined();
  });

  it('is there for a damaged wall, also while its repair is planned, and not for a wreck', () => {
    const { send, board, base, wall, buttons } = setup();
    board().b.damage[String(wall)] = battleConfig.battle.structures[steps[0]!.wall]!.hp / 2;
    send({ type: 'repair.order', tile: wall });
    expect(board().b.jobs.some((j) => j.tile === wall && j.kind === 'repair')).toBe(true);
    send(buttons()[t('wall.raise')]!);
    expect(buttons()[t('cancel.upgrade')]).toBeDefined();
    base[String(wall)]!.wrecked = true;
    expect(raiseHtml(board(), wall)).toBe('');
  });
});
