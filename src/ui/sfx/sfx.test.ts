/** The table of the effects: whom it must not hide, what thins out in fast time, and that every weapon has its voice. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import type { GameEvent } from '../../sim/types';
import { Session } from '../session';
import { Show } from '../show';
import { loudness } from './store';
import { EFFECTS, gunSound, RANKS, RUNNING, STEP_BACK, workSound, type Effect, type EffectId } from './table';

const { weapons, objects } = battleConfig.battle!;
const all = Object.entries(EFFECTS) as [EffectId, Effect][];
const loudest = (rank: string): number => Math.max(...all.filter(([, e]) => e.rank === rank).map(([, e]) => e.loud));

describe('the table of the effects', () => {
  it('nothing is louder than an otter that goes down, then a wall that breaks; no shot is as loud as either, no work as loud as a shot', () => {
    expect(EFFECTS.otterDown.loud).toBe(Math.max(...all.map(([, e]) => e.loud)));
    expect(EFFECTS.collapse.loud).toBeGreaterThan(loudest('signal'));
    expect(EFFECTS.collapse.loud).toBeGreaterThan(loudest('weapon'));
    expect(loudest('work')).toBeLessThan(loudest('weapon'));
  });

  it('whatever matters more makes the rest step back further', () => {
    const steps = RANKS.flatMap((r) => STEP_BACK[r]?.to ?? []);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });

  it('in fast time all shots and all work thin out or fall silent, but never an alarm, a breach or an otter down', () => {
    for (const [id, e] of all) if (e.rank !== 'work' && e.rank !== 'weapon') expect(e.fast, id).toBeUndefined();
    const stay = all.filter(([, e]) => (e.rank === 'work' || e.rank === 'weapon') && !e.fast).map(([id]) => id);
    // The wave comes once in a battle, the anchor once in a stop.
    expect(stay.sort()).toEqual(['anchorDown', 'anchorUp', 'wave']);
  });

  it('every weapon has a voice, and one that fires faster than its shots may follow each other sounds as one', () => {
    for (const [id, w] of Object.entries(weapons)) {
      const s = gunSound(id);
      const runs = w.fire === 'flame' || w.shotSeconds < 0.2;
      expect('runs' in s, id).toBe(runs);
      if ('shot' in s) expect(EFFECTS[s.shot].gap, id).toBeLessThan(w.shotSeconds);
    }
  });

  it('every device has a sound of its own or that of a workbench', () => {
    for (const [id, o] of Object.entries(objects)) if (o.device) expect(EFFECTS[workSound(id)].rank).toBe('work');
  });

  it('more of one running weapon make it thicker, each less than the one before', () => {
    for (const { layers } of Object.values(RUNNING)) expect(layers.map((l) => l.k)).toEqual([...layers].map((l) => l.k).sort((a, b) => b - a));
  });
});

describe('loudness', () => {
  const tone = (f: number, k: number): Float32Array => Float32Array.from({ length: 8000 }, (_, i) => k * Math.sin((2 * Math.PI * f * i) / 32000));
  it('grows with the sound, counts the deep less, and tells the peak', () => {
    expect(loudness(tone(1000, 0.5), 32000).loud).toBeCloseTo(2 * loudness(tone(1000, 0.25), 32000).loud, 3);
    expect(loudness(tone(50, 0.5), 32000).loud).toBeLessThan(loudness(tone(1000, 0.5), 32000).loud / 2);
    expect(loudness(tone(1000, 0.5), 32000).peak).toBeCloseTo(0.5, 2);
  });
});

describe('a gun that fires like a saw', () => {
  it('is heard once as it begins and once as it ends, however many shots there are, and waits out a pause', () => {
    const heard: string[] = [];
    const show = new Show((name) => heard.push(name), () => {});
    const session = new Session({ seed: 1, start: 'beginning' });
    show.camera.width = 800;
    show.camera.height = 600;
    show.settle(session);
    const shot: GameEvent = { tick: 0, type: 'shot', weapon: 'autocannon', shooter: 5, fromX: 10, fromY: 10, target: -1, x: 12, y: 3, hit: false };
    const guns = (): string[] => heard.filter((x) => x.startsWith('guns'));
    for (let i = 0; i < 24; i++) {
      show.handle([shot], session);
      show.update(session, 1 / 12);
    }
    expect(guns()).toEqual(['gunsUp']);
    expect(show.running.guns).toHaveLength(1);
    session.paused = true;
    for (let i = 0; i < 60; i++) show.update(session, 1 / 30);
    expect(guns()).toEqual(['gunsUp']);
    session.paused = false;
    for (let i = 0; i < 30; i++) show.update(session, 1 / 30);
    expect(guns()).toEqual(['gunsUp', 'gunsDown']);
    expect(show.running.guns).toHaveLength(0);
  });
});
