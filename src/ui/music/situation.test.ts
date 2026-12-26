import { describe, expect, it } from 'vitest';
import { BAR, PIECES, SOURCES, type Source } from './pieces';
import { asked, Follower, SITUATIONS, TIMES, type Facts, type Situation } from './situation';

const quiet: Facts = { run: 1, started: true, ended: false, dark: false, warned: false, raid: false, fought: false };
/** The situation after each stretch of facts, a tenth of a second at a time. */
function through(...parts: [seconds: number, change: Partial<Facts>][]): { f: Follower; seen: Situation[] } {
  const f = new Follower();
  const seen: Situation[] = [];
  let facts = quiet;
  f.follow(facts, 0);
  for (const [seconds, change] of parts) {
    facts = { ...facts, ...change };
    for (let t = 0; t < Math.max(1, Math.round(seconds * 10)); t++) f.follow(facts, 0.1);
    seen.push(f.situation);
  }
  return { f, seen };
}

describe('the situation the music follows', () => {
  it('is read from the facts', () => {
    const cases: [Partial<Facts>, Situation][] = [
      [{ started: false, raid: true }, 'title'], [{}, 'quiet'], [{ warned: true }, 'before'], [{ raid: true }, 'before'],
      [{ raid: true, fought: true }, 'raid'], [{ dark: true }, 'dark'], [{ dark: true, raid: true }, 'chase'], [{ ended: true, raid: true }, 'after'],
    ];
    for (const [change, to] of cases) expect([change, asked({ ...quiet, ...change })]).toEqual([change, to]);
  });

  it('turns at once for the alarm, the fight and the dark, however short the time since the last change', () => {
    expect(through([1, {}], [0.1, { raid: true }], [0.1, { fought: true }], [0.1, { dark: true }], [0.1, { raid: false }]).seen).toEqual(['quiet', 'before', 'raid', 'chase', 'dark']);
  });

  it('holds back after the last monster and comes back with the time after the battle, then with quiet', () => {
    const { f } = through([5, { raid: true, fought: true }], [0.1, { raid: false, fought: false }]);
    expect([f.situation, f.hold]).toEqual(['after', TIMES.hold]);
    expect(through([5, { raid: true, fought: true }], [TIMES.hold + 0.2, { raid: false, fought: false }]).f.hold).toBe(0);
    expect(through([5, { raid: true, fought: true }], [TIMES.after - 1, { raid: false }], [2, {}]).seen).toEqual(['raid', 'after', 'quiet']);
  });

  it('does not hold back when the next thing already happens, nor for another run or the title', () => {
    for (const change of [{ raid: true }, { dark: true }, { run: 2 }, { started: false }]) expect(through([5, { raid: true }], [0.5, { raid: false }], [0.1, change]).f.hold).toBe(0);
    // The dark took the monsters: that is no victory.
    expect(through([5, { raid: true }], [0.1, { raid: false, dark: true }]).f).toMatchObject({ situation: 'dark', hold: 0 });
    // A save from a quiet hour, opened in a raid.
    expect(through([5, { raid: true }], [0.1, { raid: false, run: 2 }]).f).toMatchObject({ situation: 'quiet', hold: 0 });
  });

  it('feels the return of the light, and otherwise changes no sooner than its shortest time', () => {
    expect(through([30, { dark: true }], [1, { dark: false }], [TIMES.light, {}]).seen).toEqual(['dark', 'light', 'quiet']);
    const { seen } = through([1, {}], [1, { warned: true }], [5, { warned: false }], [TIMES.least, {}]);
    expect(seen).toEqual(['quiet', 'before', 'before', 'quiet']);
  });

  it('the alarm before the dark is followed at once, also right after a battle', () => {
    expect(through([5, { raid: true, fought: true }], [TIMES.hold + 1, { raid: false }], [0.1, { warned: true }], [3, { dark: true, warned: false }]).seen).toEqual(['raid', 'after', 'before', 'dark']);
  });

  it('never changes more often than that, but for what cannot wait', () => {
    const f = new Follower();
    let [last, changed, t] = ['title' as Situation, -99, 0];
    for (let i = 0; i < 40_000; i++, t += 0.1) {
      const h = Math.floor(i / 37) * 7919;
      const facts = { ...quiet, warned: h % 3 === 0, dark: h % 11 === 0 };
      f.follow(facts, 0.1);
      if (f.situation === last) continue;
      if (f.situation === 'quiet') expect(t - changed).toBeGreaterThan(TIMES.least - 0.2);
      [last, changed] = [f.situation, t];
    }
  });
});

describe('the pieces', () => {
  it('there is one for every situation, of sources that exist, none twice in it', () => {
    expect(Object.keys(PIECES).sort()).toEqual([...SITUATIONS].sort());
    for (const { layers } of Object.values(PIECES)) {
      expect(layers.length).toBeGreaterThan(0);
      expect(new Set(layers.map((l) => l.source)).size).toBe(layers.length);
      for (const l of layers) expect([l.source, l.source in SOURCES, l.level > 0 && l.level <= 1]).toEqual([l.source, true, true]);
    }
  });

  it('a raid keeps the floor of the time before it, and is there within two seconds', () => {
    const of = (s: Situation): string[] => PIECES[s].layers.map((l) => l.source);
    for (const s of ['quiet', 'before', 'raid'] as const) expect(of(s)).toContain('floor');
    for (const s of ['before', 'raid', 'chase'] as const) expect(PIECES[s].in).toBeLessThanOrEqual(2);
    // Nothing from outside in the dark.
    for (const s of ['dark', 'chase'] as const) for (const out of ['wind', 'metal', 'glass', 'breath', 'warm']) expect(of(s)).not.toContain(out);
  });

  it('loops are whole numbers of samples, and those with a beat whole bars', () => {
    for (const [id, s] of Object.entries(SOURCES) as [string, Source][]) {
      if ('file' in s) continue;
      const whole = (n: number): boolean => Math.abs(n - Math.round(n)) < 1e-6;
      expect([id, whole(s.seconds * s.rate)]).toEqual([id, true]);
      if (['heart', 'drive', 'anvil', 'strain'].includes(id)) expect([id, whole(s.seconds / BAR)]).toEqual([id, true]);
    }
  });
});
