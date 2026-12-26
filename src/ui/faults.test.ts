/** Faults of our own: they are kept once, they never stop the page or touch a good save, and the record tells of them. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashWorld, replay } from '../core';
import { faults, Faults, MOST } from './faults';
import { Saves } from './saves';
import { parseRecord, readSlot, Session, SIMS } from './session';

const start = { seed: 8, start: 'beginning' } as const;
const OWN = 'night-machine-save';
let said: string[] = [];

beforeEach(() => {
  said = [];
  vi.spyOn(console, 'error').mockImplementation((text: string) => void said.push(text));
  faults.list.length = 0;
  (faults as unknown as { known: Map<string, unknown> }).known.clear();
});
afterEach(() => vi.restoreAllMocks());

function storage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

function played(seconds: number): Session {
  const session = new Session(start);
  session.send({ type: 'rebuild.set', on: false });
  for (let i = 0; i < seconds * 10; i++) session.frame(0.1);
  return session;
}

/**
 * A system stumbles over the last otter in the middle of a tick, as soon as it asks what that one may do. Gives the same
 * run without the fault, at the last whole tick, and puts the otter right again: what still differs is what the broken tick did.
 */
function breakIn(session: Session): Session {
  const otter = session.world.state.battle!.otters.at(-1)! as { marks: unknown };
  const { marks } = otter;
  otter.marks = null;
  for (let i = 0; i < 100 && !session.broken; i++) session.frame(0.1);
  otter.marks = marks;
  const twin = played(3);
  while (twin.world.clock.tick < session.world.clock.tick) twin.frame(1 / 30);
  return twin;
}

describe('the list of faults', () => {
  const thrown = (message: string, stack: string): Error => Object.assign(new TypeError(message), { stack: `TypeError: ${message}\n${stack}` });

  it('keeps the same fault once, with a count and the tick it came first, whatever its words say', () => {
    const list = new Faults();
    let tick = 5;
    list.now = () => ({ seed: 8, tick: tick++ });
    for (let i = 0; i < 1000; i++) list.during('picture', () => { throw thrown(`no tile ${i}`, '    at draw (file:///x/night.html:1:22)'); });
    expect(list.list).toEqual([{ place: 'picture', text: 'TypeError: no tile 0\nat draw (page:1:22)', seed: 8, tick: 5, count: 1000 }]);
    expect(said).toHaveLength(1);
    // Another place in the code is another fault; there is an end to how many are kept.
    for (let i = 0; i < 100; i++) list.note('panels', thrown('x', `    at a (file:///x/night.html:${i}:1)`));
    expect(list.list).toHaveLength(MOST);
  });

  it('gives back what was made, and nothing when it failed', () => {
    const list = new Faults();
    expect([list.during('page', () => 7), list.during('page', () => { throw new Error('x'); })]).toEqual([7, undefined]);
  });

  it('tells nobody where the page lies on the disk', () => {
    const list = new Faults();
    const ways = [
      "    at f (file:///C:/Users/Kim%20O'Neil%20(work)/night.html:3:44)", 'f@file:///home/kim/night.html:3:44', '    at http://localhost:8080/kim/night.html:3:44',
    ];
    for (const way of ways) list.note('page', thrown('cannot read file:///home/kim/night.html', way));
    list.note('page', "at C:\\Users\\Kim O'Neil\\night.html it broke");
    for (const { text } of list.list) expect(text).not.toMatch(/kim|neil|night\.html|8080/i);
    expect(list.list.map((f) => f.text.split('\n')[1])).toEqual(['at f (page:3:44)', 'f@page:3:44', 'at page:3:44', undefined]);
  });

  it('hears what nobody catches', () => {
    const list = new Faults();
    const page = new EventTarget();
    list.listen(page as unknown as Window);
    page.dispatchEvent(Object.assign(new Event('error'), { error: new Error('one'), message: 'one' }));
    page.dispatchEvent(Object.assign(new Event('error'), { error: null, message: 'two' }));
    page.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: 'three' }));
    expect(list.list.map((f) => f.text.split('\n')[0])).toEqual(['Error: one', 'Error: two', 'Error: three']);
  });
});

describe('a fault in the rules', () => {
  it('ends the run: nothing goes on from it, and nothing of it is saved', () => {
    const store = storage();
    const saves = new Saves(() => store);
    const session = played(3);
    expect(saves.write(session, 'own')).toBe(true);
    const good = [...store.data];
    const twin = breakIn(session);
    const { tick } = twin.world.clock;
    // Half changed: no later tick may be made of this.
    expect(hashWorld(session.world)).not.toBe(hashWorld(twin.world));
    for (let i = 0; i < 100; i++) {
      // Whatever the player presses.
      session.paused = false;
      session.send({ type: 'rebuild.set', on: true });
      expect(session.frame(0.1)).toEqual([]);
      for (const kind of ['own', 'dawn', 'warning', 'left'] as const) expect(saves.write(session, kind)).toBe(false);
    }
    expect([session.broken?.place, session.broken?.tick, session.broken?.count]).toEqual(['rules', tick, 1]);
    expect(session.world.clock.tick).toBe(tick);
    expect([...store.data]).toEqual(good);
    // The good save opens, and the run goes on from it.
    const loaded = new Session(new Saves(() => store).newest()!.file!);
    loaded.frame(0.1);
    expect([loaded.broken, loaded.world.clock.tick > 0]).toEqual([null, true]);
  });

  it('in the pause too, where an order is carried out at once', () => {
    const session = played(1);
    session.paused = true;
    vi.spyOn(SIMS.beginning, 'order').mockImplementationOnce(() => { throw new Error('once'); });
    session.send({ type: 'rebuild.set', on: true });
    session.frame(0.1);
    expect(session.broken?.text).toMatch(/^Error: once/);
    session.send({ type: 'rebuild.set', on: true });
    expect(session.frame(0.1)).toEqual([]);
  });

  it('the record is had all the same: it holds the fault, opens, and leads to the last whole tick', () => {
    const session = played(3);
    const whole = hashWorld(breakIn(session).world);
    const record = parseRecord(JSON.stringify(session.record()));
    expect(record).toMatchObject({ endTick: session.world.clock.tick, endHash: '', faults: [{ place: 'rules', tick: session.broken!.tick, seed: 8, count: 1 }] });
    expect(record!.faults![0]!.text).toMatch(/^TypeError: .*\n.*:\d+:\d+/);
    expect(hashWorld(replay(session.sim, record!))).toBe(whole);
    const watch = new Session(record!);
    for (let i = 0; i < 1000 && !watch.ended; i++) watch.frame(0.1);
    expect([watch.broken, hashWorld(watch.world)]).toEqual([null, whole]);
    // Taken out again while it is watched, it still tells of the fault.
    expect(watch.record().faults!.some((f) => f.place === 'rules')).toBe(true);
  });

  it('a run without a fault has a record without a word of them', () => {
    expect('faults' in played(1).record()).toBe(false);
  });
});

describe('a fault beside the rules', () => {
  it('costs a line of the diary or the glide of a picture, not the run', () => {
    const session = new Session(start);
    const inside = session as unknown as { track: () => void };
    vi.spyOn(inside, 'track').mockImplementation(() => { throw new Error('glide'); });
    vi.spyOn(session, 'board').mockImplementation(() => { throw new Error('board'); });
    session.send({ type: 'rebuild.set', on: 'no' } as never);
    for (let i = 0; i < 100; i++) session.frame(0.1);
    expect([session.broken, session.world.clock.tick]).toEqual([null, 300]);
    expect(faults.list.map((f) => [f.place, f.text.split('\n')[0]]).sort()).toEqual([['panels', 'Error: board'], ['picture', 'Error: glide']]);
  });

  it('a world that cannot be written down leaves the save as it is, and its record is had', () => {
    const store = storage();
    const saves = new Saves(() => store);
    const session = played(1);
    saves.write(session, 'own');
    const good = store.data.get(OWN);
    session.world.state.battle!.fuel.fire = NaN;
    expect(saves.write(session, 'own')).toBe(false);
    expect(store.data.get(OWN)).toBe(good);
    expect(session.record()).toMatchObject({ endHash: '', faults: [{ place: 'saving' }, { place: 'saving' }] });
  });
});

describe('a save that cannot be read, and one we fail to open', () => {
  it('are told apart, and the one we fail to open is kept', () => {
    const store = storage();
    const session = played(1);
    const saves = new Saves(() => store);
    for (let i = 0; i < 3; i++) {
      session.frame(0.1);
      saves.write(session, 'dawn');
    }
    const [first, second] = [1, 2].map((n) => store.data.get(`night-machine-dawn-${n}`)!);
    expect(readSlot(first!).state).toBe('good');
    expect(readSlot(first!.slice(0, 500)).state).toBe('damaged');
    expect(faults.list).toEqual([]);

    vi.spyOn(SIMS.beginning, 'derived').mockImplementation(() => { throw new Error('ours'); });
    expect(readSlot(first!)).toMatchObject({ state: 'fault', file: null, number: 1 });
    // What is broken in itself stays the save's own fault.
    expect(readSlot(first!.slice(0, 500)).state).toBe('damaged');
    expect(readSlot(JSON.stringify({ ...JSON.parse(first!), world: '{"format":"night-machine-save"}' })).state).toBe('damaged');
    expect(faults.list.map((f) => [f.place, f.text.split('\n')[0]])).toEqual([['opening', 'Error: ours']]);
    const later = new Saves(() => store);
    expect(later.list().map((k) => k.state)).toEqual(['fault', 'fault', 'fault', 'empty', 'empty', 'empty']);
    expect(later.newest()).toBeNull();
    vi.restoreAllMocks();

    // The next dawn takes the oldest of them, not the first it cannot open.
    store.data.delete('night-machine-dawn-3');
    expect(later.write(session, 'dawn')).toBe(true);
    expect([store.data.get('night-machine-dawn-1') === first, store.data.get('night-machine-dawn-2') === second]).toEqual([false, true]);
  });
});
