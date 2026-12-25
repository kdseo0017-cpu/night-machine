/** The bars over walls that are about to give way. */
import { describe, expect, it } from 'vitest';
import { BREACH, Breach, edgeSigns, pick, timeLeft, type Hurt } from './breach';

const RATE = 30;
const wall = (x: number, left: number, whole = 500, y = 0): Hurt => ({ tile: y * 100 + x, x, y, left, whole });
const timed = (x: number, time: number) => ({ ...wall(x, 200), time });
const none = new Set<number>();

/** Walls along a line that lose so much a second; plays seconds of the game at a speed. */
function siege(rates: Record<number, number>, whole = 500) {
  const breach = new Breach();
  const world = {};
  const left: Record<number, number> = {};
  for (const x of Object.keys(rates)) left[Number(x)] = whole;
  let tick = 0;
  let now = 0;
  const seen: number[][] = [];
  const walls = (): Hurt[] => Object.keys(left).map(Number).filter((x) => left[x]! > 0 && left[x]! < whole).map((x) => wall(x, left[x]!, whole));
  const look = (raid = true) => breach.update(world, walls(), raid, tick, RATE, now);
  const run = (seconds: number, { speed = 1, raid = true, stop = false } = {}) => {
    let bars = look(raid);
    for (let i = 0; i < (seconds / speed) * RATE; i++) {
      now += 1 / RATE;
      tick += speed;
      if (!stop) for (const x of Object.keys(rates).map(Number)) left[x] = Math.max(0, left[x]! - (rates[x]! * speed) / RATE);
      bars = look(raid);
      seen.push(bars.map((b) => b.x));
    }
    return bars;
  };
  return { run, look, left, seen, wait: (seconds: number) => ((now += seconds), look()) };
}

describe('how long a wall has', () => {
  it('is its health by what it lost in the last seconds, whatever it can hold', () => {
    expect(timeLeft(wall(0, 200), 40, 4)).toBe(20);
    expect(timeLeft(wall(0, 200, 2000), 40, 4)).toBe(20);
  });
  it('is endless for one that was not struck, that is hardly worn, or that has long', () => {
    expect(timeLeft(wall(0, 200), 0, 4)).toBe(Infinity);
    expect(timeLeft(wall(0, 500 * (1 - BREACH.worn) + 1), 100, 4)).toBe(Infinity);
    expect(timeLeft(wall(0, 300), (300 / (BREACH.soon + 1)) * 4, 4)).toBe(Infinity);
  });
});

describe('which walls are told of', () => {
  const xs = (walls: Hurt[]): number[] => walls.map((w) => w.x);
  it('at most three, those first that go first', () => {
    expect(xs(pick([timed(0, 9), timed(10, 3), timed(20, 5), timed(30, 1), timed(40, Infinity)], none, none))).toEqual([30, 10, 20]);
  });
  it('of neighbours only the most urgent', () => {
    expect(xs(pick([timed(0, 4), timed(1, 3), timed(BREACH.apart + 1, 6), timed(BREACH.apart + 2, 7)], none, none))).toEqual([1, BREACH.apart + 2]);
  });
  it('one that has its bar gives way only to one that is clearly ahead', () => {
    expect(xs(pick([timed(0, 10), timed(1, 9)], new Set([0]), none))).toEqual([0]);
    expect(xs(pick([timed(0, 10), timed(1, 10 * BREACH.ahead - 1)], new Set([0]), none))).toEqual([1]);
    expect(xs(pick([timed(0, 10), timed(1, 1)], new Set([0]), new Set([0])))).toEqual([0]);
  });
});

describe('the bars', () => {
  it('come when walls are worn, stay in their places and fade when the blows end', () => {
    const { run, seen } = siege({ 0: 30, 1: 28, 10: 20, 20: 15, 30: 10 });
    expect(run(2)).toEqual([]);
    expect(run(8).map((b) => b.x).sort((p, q) => p - q)).toEqual([0, 10, 20]);
    // Never more than three, and none that comes and goes.
    expect(Math.max(...seen.map((s) => s.length))).toBeLessThanOrEqual(BREACH.most);
    for (const x of [0, 10, 20]) {
      const from = seen.findIndex((s) => s.includes(x));
      expect(seen.slice(from).every((s) => s.includes(x))).toBe(true);
    }
    run(BREACH.measure + BREACH.fade / 2, { stop: true });
    expect(run(0.1, { stop: true }).every((b) => b.strength < 1)).toBe(true);
    expect(run(BREACH.fade, { stop: true })).toEqual([]);
  });
  it('do not flicker at the highest speed', () => {
    const { run, seen } = siege({ 0: 6, 10: 5.5, 20: 5, 30: 4.8, 40: 4.6 });
    run(70, { speed: 12 });
    const changes = seen.filter((s, i) => i > 0 && s.join() !== seen[i - 1]!.join()).length;
    expect(changes).toBeLessThanOrEqual(6);
  });
  it('stay as they are in a pause, and are gone with the raid', () => {
    const { run, wait } = siege({ 0: 30 });
    run(8);
    expect(wait(60).map((b) => [b.x, b.strength])).toEqual([[0, 1]]);
    run(0.1, { raid: false });
    expect(run(2 * BREACH.fade, { raid: false })).toEqual([]);
  });
  it('know nothing of a game before: after loading they measure anew', () => {
    const breach = new Breach();
    breach.update({}, [wall(0, 400)], true, 1000, RATE, 0);
    expect(breach.update({}, [wall(0, 100)], true, 1200, RATE, 1)).toEqual([]);
  });
});

describe('walls out of view', () => {
  it('have one sign for each edge, inside the free part of the screen', () => {
    const free = { left: 200, top: 100, right: 800, bottom: 700 };
    const at = (sx: number, sy: number) => ({ sx, sy });
    expect(edgeSigns([at(500, 400)], free)).toEqual([]);
    const signs = edgeSigns([at(1500, 420), at(1500, 300), at(500, -900), at(50, 400)], free);
    expect(signs.map((s) => s.side)).toEqual([1, 0, 3]);
    for (const { x, y } of signs) {
      expect(x >= free.left && x <= free.right && y >= free.top && y <= free.bottom).toBe(true);
    }
  });
});
