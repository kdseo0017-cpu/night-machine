/** What the screen says while the machine fights on the move (docs/design/raids-screen.md, 1.5.8). */
import { describe, expect, it } from 'vitest';
import { callsOff } from './drive';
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

describe('fuel that is back in a raid', () => {
  it('is said once, and the button at the generator offers to depart instead of calling the way off', () => {
    const { session, board, run } = fight();
    session.send({ type: 'travel.go', x: 10, y: 0 });
    run(() => board().b.travel.x > 1);
    const { b } = board();
    const heart = b.objects.find((o) => o.def === 'heart')!;
    for (const [item, n] of Object.entries(heart.holds)) b.used[item] = (b.used[item] ?? 0) + n!;
    heart.holds = {};
    b.fuel.fire = 1;
    run(() => board().b.travel.phase === 'anchored');
    expect(board().b.travel.way).not.toBe(null);
    expect([callsOff(session), heartCard(session, board()).includes(t('drive.thirsty'))]).toEqual([true, true]);
    heart.holds = { shale: 60 };
    b.made.shale = (b.made.shale ?? 0) + 60;
    run(() => board().b.travel.fueled === true, 5);
    expect([callsOff(session), heartCard(session, board()).includes(t('drive.thirsty'))]).toEqual([false, false]);
    expect(heartCard(session, board())).toContain(t('drive.go'));
  });
});

describe('a shell in the picture', () => {
  it('that belongs to the ground is aimed at, flies to and lands at the monster on whose tile it was fired, between whole tiles too', () => {
    const { session, board, run } = fight();
    session.send({ type: 'travel.steer', dx: 1, dy: 0 });
    const show = new Show(() => undefined, () => undefined);
    show.settle(session);
    run(() => board().b.travel.phase === 'moving' && board().b.travel.step.done > 400 && board().b.travel.step.done < 600);
    show.update(session, 0);
    const { b } = board();
    const { tick } = session.world.clock;
    const tile = Number(Object.keys(board().map.mount)[0]);
    const landed: { x: number; y: number }[] = [];
    show.cues = { shellFired: () => undefined, shellLanded: (at: { x: number; y: number }) => void landed.push(at) } as unknown as typeof show.cues;
    show.handle([{ type: 'shell.fired', tick, tile, x: 20, y: 9, land: tick + 1, ground: true }], session);
    const part = session.ground.x - b.travel.x;
    expect(part).toBeGreaterThan(0.2);
    expect(show.shells.at(-1)!.x).toBeCloseTo(20.5 - part, 6);
    show.handle([{ type: 'shell.landed', tick: tick + 1, x: 20, y: 9, hits: 1 }], session);
    expect(landed[0]!.x).toBeCloseTo(20.5 - part, 6);
  });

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
