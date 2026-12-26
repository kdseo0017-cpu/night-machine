import { describe, expect, it } from 'vitest';
import { Session } from './session';
import './testHouse';

describe('the board that a picture asks for dozens of times', () => {
  it('is read once between two changes of the world, and anew after a tick and after an order in a pause', () => {
    const session = new Session({ seed: 8, start: 'beginning' });
    const first = session.board();
    expect(session.board()).toBe(first);
    session.frame(1 / 30);
    const next = session.board();
    expect(next).not.toBe(first);
    expect(next.clock.tick).toBe(1);
    session.paused = true;
    session.send({ type: 'crew.stance', stance: 'inside' });
    session.frame(1 / 30);
    expect(session.board()).not.toBe(next);
    expect([session.board().b.stance, session.board().clock.tick]).toEqual(['inside', 1]);
  });
});
