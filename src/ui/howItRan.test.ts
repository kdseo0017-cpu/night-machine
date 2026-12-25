import { describe, expect, it } from 'vitest';
import { hashWorld, replay } from '../core';
import { Gatherer, MOST, readStretches, STRETCH, type Around, type Picture, type Stretch } from './howItRan';
import { parseRecord, parseSlot, Session } from './session';
import { blame, CARD, report } from '../../tools/ran/read';

const AROUND: Around = { hour: 31.5, tickRate: 20, painter: 'look high', counts: { drawCalls: 400, triangles: 500_000, cardSum: { ms: 0, pictures: 0 } }, window: [1920, 1080, 1.25] };

/** Feeds pictures of one kind for so many seconds. */
function feed(g: Gatherer, list: Stretch[], seconds: number, p: Partial<Picture> = {}, from = 0, around = AROUND): number {
  const gap = p.gap ?? 16;
  const speed = p.speed ?? 1;
  let owed = 0;
  let tick = from;
  for (let at = 0; at < seconds * 1000 - 1e-6; at += gap) {
    owed += p.paused ? 0 : (gap / 1000) * speed * around.tickRate;
    const ticks = p.ticks ?? Math.floor(owed);
    owed -= ticks;
    tick += ticks;
    g.picture(list, { rules: 1, draw: 3, own: 5, paused: false, ...p, gap, speed, ticks, tick }, () => around);
  }
  return tick;
}
const one = (seconds: number, p: Partial<Picture>): Stretch => {
  const list: Stretch[] = [];
  const g = new Gatherer();
  feed(g, list, seconds, p);
  g.close();
  return list[0] as Stretch;
};

describe('how the game ran, beside its record', () => {
  it('keeps a line for each half minute, with the mean and the worst of what it saw', () => {
    const list: Stretch[] = [];
    const g = new Gatherer();
    const tick = feed(g, list, STRETCH - 1, { speed: 3 });
    expect(list).toHaveLength(0);
    g.picture(list, { gap: 1000, rules: 700, draw: 20, own: 740, paused: false, speed: 3, ticks: 6, tick: tick + 6 }, () => AROUND);
    expect(list).toHaveLength(1);
    const s = list[0] as Stretch;
    expect(s).toMatchObject({ from: 0, to: tick + 6, hour: 31.5, paused: 0, asked: 3, painter: 'look high', calls: 400, triangles: 500_000, window: [1920, 1080, 1.25], lowered: [] });
    expect([s.gap[1], s.rules[1], s.draw[1], s.own[1], s.at]).toEqual([1000, 700, 20, 740, [700, 20, 740]]);
    expect(s.gap[0]).toBeGreaterThan(16);
    expect(s.gap[0]).toBeLessThan(17);
    expect(s.ran).toBeLessThan(3);
    // A pause is no lag, and a computer that slept shows no late picture.
    expect(one(5, { paused: true })).toMatchObject({ paused: 1, asked: 0, ran: 0 });
    feed(g, list, 2);
    g.picture(list, { gap: 60_000, rules: 0, draw: 3, own: 4, paused: false, speed: 1, ticks: 2, tick: 9 }, () => AROUND);
    expect(list).toHaveLength(2);
    expect(list[1]?.gap[1]).toBe(16);
  });

  it('knows the speed that was asked for after the guard has taken it down', () => {
    const list: Stretch[] = [];
    const g = new Gatherer();
    g.lowered(12, 6, 0.614);
    feed(g, list, 4, { speed: 6 });
    g.lowered(6, 3, 0.7);
    feed(g, list, 4, { speed: 3 });
    g.close();
    expect(list[0]).toMatchObject({ asked: 12, lowered: [[6, 0.61], [3, 0.7]] });
    // The player takes that speed: now it is the one asked for.
    g.picked();
    feed(g, list, 4, { speed: 3 });
    g.close();
    expect(list[1]).toMatchObject({ asked: 3, ran: 3, lowered: [] });
  });

  it('has what the card took, where the browser tells it', () => {
    const list: Stretch[] = [];
    const g = new Gatherer();
    const told = (ms: number, pictures: number): Around => ({ ...AROUND, counts: { ...AROUND.counts, cardSum: { ms, pictures } } });
    feed(g, list, 2, {}, 0, told(100, 10));
    g.close();
    feed(g, list, 2, {}, 0, told(340, 20));
    g.close();
    // The sum was begun anew.
    feed(g, list, 2, {}, 0, told(15, 5));
    g.close();
    feed(g, list, 2, {}, 0, told(15, 5));
    g.close();
    expect(list.map((s) => s.card)).toEqual([10, 24, 3, null]);
  });

  it('another painter begins another line', () => {
    const list: Stretch[] = [];
    const g = new Gatherer();
    feed(g, list, 5);
    feed(g, list, 5, {}, 0, { ...AROUND, painter: 'plain' });
    g.close();
    expect(list.map((s) => s.painter)).toEqual(['look high', 'plain']);
  });

  it('stays under 100 KB after four hours and keeps the bad half minute of the first one', () => {
    const list: Stretch[] = [];
    const g = new Gatherer();
    let tick = 0;
    const lines = (4 * 3600) / STRETCH;
    for (let i = 0; i < lines; i++) {
      const bad = i === 40;
      for (let k = 0; k < 6; k++) g.lowered(12, 6, 0.55);
      tick = feed(g, list, STRETCH, { gap: bad ? 160.4 : 48 + (i % 5) / 3, rules: 11.1, draw: 12.2, own: 41.3, speed: 12 }, tick, { ...AROUND, hour: 1000.5, counts: { drawCalls: 1999, triangles: 1_999_999, cardSum: { ms: 33.3 * (i + 1), pictures: i + 1 } } });
    }
    g.close();
    expect(list.length).toBeLessThanOrEqual(MOST);
    expect(JSON.stringify(list).length).toBeLessThan(100_000);
    expect(list.filter((s) => s.gap[0] > 100)).toHaveLength(1);
    // Nothing is lost between the lines: only finer steps are.
    expect(list.at(-1)?.to).toBe(tick);
    expect(list.reduce((sum, s) => sum + s.seconds, 0)).toBeGreaterThan(4 * 3600 - 1);
    for (const [i, s] of list.entries()) if (i > 0) expect(s.from).toBeGreaterThanOrEqual(list[i - 1]!.to);
  });

  it('goes into the record alone, and changes neither the world nor the replay', () => {
    const play = (kept: boolean): Session => {
      const s = new Session({ seed: 8, start: 'lastDay' });
      const g = new Gatherer();
      for (let i = 0; i < 100; i++) {
        s.frame(0.1);
        if (kept) g.picture(s.ran, { gap: 100, rules: 1, draw: 2, own: 4, tick: s.world.clock.tick, ticks: 2, paused: false, speed: 1 }, () => AROUND);
      }
      g.close();
      return s;
    };
    const [with_, without] = [play(true), play(false)];
    expect(hashWorld(with_.world)).toBe(hashWorld(without.world));
    const record = parseRecord(JSON.stringify(with_.record('Some card')))!;
    expect(record.ran).toEqual({ card: 'Some card', stretches: with_.ran });
    const { ran: _, ...rest } = record;
    expect(rest).toEqual(without.record());
    expect(hashWorld(replay(with_.sim, record))).toBe(record.endHash);
    expect(parseSlot(JSON.stringify(with_.slot()))).toEqual(parseSlot(JSON.stringify(without.slot())));
    // Watched, it is not added to, and a record from before opens as ever.
    expect(new Session(record).record()).toEqual(record);
    expect(parseRecord(JSON.stringify(without.record()))).toEqual(without.record());
    expect(readStretches([null, 3, {}, { ...with_.ran[0], gap: ['a', 1] }, with_.ran[0]])).toEqual(with_.ran);
  });
});

describe('the reader names the likely side', () => {
  it('by what filled the time between the pictures', () => {
    expect(blame(one(5, {}))).toEqual({ always: 'fine', once: 'fine' });
    expect(blame(one(5, { gap: 60, rules: 40, draw: 5, own: 50 })).always).toBe('our rules');
    expect(blame(one(5, { gap: 60, rules: 5, draw: 40, own: 50 })).always).toBe('our drawing code');
    expect(blame(one(5, { gap: 60, rules: 5, draw: 5, own: 50 })).always).toBe('our panels and the rest');
    expect(blame(one(5, { gap: 60 })).always).toBe('the graphics card?');
    // Where the card's time is known, nothing is guessed.
    expect(blame({ ...one(5, { gap: 60 }), card: 50 }).always).toBe('the graphics card');
    expect(blame({ ...one(5, { gap: 60 }), card: 5 }).always).toBe('neither we nor the card');
    expect(blame(one(5, { gap: 200 }))).toEqual({ always: 'the graphics card?', once: 'the graphics card?' });
  });

  it('with the worst stretch on top, and says what our clock cannot see', () => {
    const lines = report({ ran: { card: 'A card\u001b[2J', stretches: [one(5, {}), one(5, { gap: 60 }), one(5, { gap: 30, rules: 25, own: 28 })] } });
    const rows = lines.slice(4, 7);
    expect(rows[0]).toContain('the graphics card');
    expect(rows[1]).toContain('our rules');
    expect(rows[0]).toContain('2 07:30');
    expect(lines).toContain(CARD);
    expect(lines.join('')).not.toContain('\u001b');
    expect(report({})).toHaveLength(1);
  });
});
