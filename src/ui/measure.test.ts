import { afterEach, describe, expect, it, vi } from 'vitest';
import { busyNight, greatBattle } from './measure';
import { Session } from './session';

describe('"Measure speed"', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('plays a night in which the raid has reached the walls and the lever is down', () => {
    const session = new Session(busyNight(60));
    const { b } = session.board();
    expect(session.world.over).toBeNull();
    expect(b.raid).not.toBeNull();
    // Some have fallen on their way.
    expect(b.monsters.length).toBeGreaterThan(30);
    expect(b.monsters.some((m) => m.role === 'strike')).toBe(true);
    expect([b.leverDown, b.fuel.running, session.sky.hour >= 21]).toEqual([true, true, true]);
  });

  it('plays the great battles that travel inside the page, and leaves out those that do not', () => {
    const slot = busyNight(20);
    const page: Record<string, string> = { 'battle:here': JSON.stringify(slot).replaceAll('<', '\\u003c'), 'battle:broken': '{"format":"night-machine-slot"}' };
    vi.stubGlobal('document', { getElementById: (id: string) => (page[id] === undefined ? null : { textContent: page[id] }) });
    expect(greatBattle('here')?.world).toBe(slot.world);
    expect([greatBattle('nowhere'), greatBattle('broken')]).toEqual([null, null]);
  });
});
