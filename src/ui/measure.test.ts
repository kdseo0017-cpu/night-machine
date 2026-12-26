import { describe, expect, it } from 'vitest';
import { busyNight } from './measure';
import { Session } from './session';

describe('"Measure speed"', () => {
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
});
