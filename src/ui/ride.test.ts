/** What the screen says while the machine fights on the move (docs/design/raids-screen.md, 1.5.8). */
import { describe, expect, it } from 'vitest';
import { t } from './i18n';
import { heartCard } from './heart';
import { otterHtml } from './otterCard';
import { Session } from './session';
import { Show } from './show';
import { thingCard } from './thingCard';

/** A raid with the lever down, before a base with a basic turret, a mortar and a flame turret. */
function fight() {
  const session = new Session({ seed: 3, start: 'bigRaid' });
  const board = () => session.board();
  session.send({ type: 'debug.raid', count: 12 });
  session.send({ type: 'lever.set', down: true });
  const run = (done: () => boolean, seconds = 60): void => {
    for (let i = 0; i < 30 * seconds && !done(); i++) {
      session.paused = false;
      session.frame(1 / 30);
    }
    expect(done()).toBe(true);
  };
  const gun = (def: string): number => Number(Object.entries(board().map.mount).find(([, m]) => m.def === def)![0]);
  const card = (def: string): string => thingCard(session, board(), gun(def));
  return { session, board, run, card };
}

describe('the cards on the road', () => {
  it('a turret that fires straight and an otter in combat gear have the line on the steps while the machine drives, and nobody else', () => {
    const { session, board, run, card } = fight();
    const { held, ground } = board().cfg.travel.accuracy;
    const line = t('aim.drives', { wall: Math.round(100 * held), ground: Math.round(100 * ground) });
    const o = () => board().b.otters[0]!;
    run(() => o().outfit === 'gear' && o().swapping === 0);
    const cards = (): boolean[] => [card('turret'), otterHtml(session, board(), o()), card('mortar'), card('flame')].map((x) => x.includes(line));
    expect(cards()).toEqual([false, false, false, false]);
    session.send({ type: 'travel.steer', dx: 1, dy: 0 });
    run(() => board().b.travel.phase === 'folding');
    expect(cards()).toEqual([false, false, false, false]);
    for (const x of [card('turret'), card('flame'), heartCard(session, board())]) expect(x).toContain(t('turret.silent'));
    run(() => board().b.travel.phase === 'moving');
    expect(cards()).toEqual([true, true, false, false]);
    for (const x of [card('turret'), card('flame'), heartCard(session, board())]) expect(x).not.toContain(t('turret.silent'));
  });
});

describe('a shell in the picture', () => {
  it('falls behind with the ground when it belongs to it, and stays beside the hull when it does not', () => {
    const { session, board, run } = fight();
    session.send({ type: 'travel.steer', dx: 1, dy: 0 });
    const show = new Show(() => undefined, () => undefined);
    show.settle(session);
    run(() => board().b.travel.phase === 'moving');
    show.update(session, 0);
    const { tick } = session.world.clock;
    const shell = { x0: 0, y0: 0, x: 10, y: 10, start: tick, land: tick + 1000, falls: true };
    show.shells = [{ ...shell, ground: true }, { ...shell, ground: false }];
    const from = session.ground.x;
    for (let i = 0; i < 45; i++) {
      session.frame(1 / 30);
      show.update(session, 1 / 30);
    }
    const driven = session.ground.x - from;
    expect(driven).toBeGreaterThan(1);
    expect(show.shells[0]!.x).toBeCloseTo(10 - driven, 6);
    expect(show.shells[1]!.x).toBe(10);
  });
});
