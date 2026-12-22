/** What can be checked of the screen without a browser: texts, records and light rays. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { hashWorld } from '../core';
import { createGameSim } from '../sim';
import { battleBot } from '../../tools/bots/battlebots';
import { setLang, t, TEXTS } from './i18n';
import { lookOf } from './looks';
import { castRay, lightRound } from './rays';
import { parseRecord, Session } from './session';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.ts') && !e.name.endsWith('.test.ts') ? [join(dir, e.name)] : []));
}

describe('texts', () => {
  it('has every text in every language, with the same blanks to fill', () => {
    const blanks = (s: string): string[] => (s.match(/\{\w+\}/g) ?? []).sort();
    expect(Object.keys(TEXTS.ko).sort()).toEqual(Object.keys(TEXTS.en).sort());
    for (const [key, text] of Object.entries(TEXTS.en)) expect([key, blanks(TEXTS.ko[key as keyof typeof TEXTS.en])]).toEqual([key, blanks(text)]);
  });

  it('words every reason a command can be refused for', () => {
    const reasons = new Set<string>();
    for (const file of sources('src/sim')) {
      for (const found of readFileSync(file, 'utf8').matchAll(/(?:no|reject)\('([a-zA-Z]+)'\)|reason: '([a-zA-Z]+)'/g)) reasons.add((found[1] ?? found[2]) as string);
    }
    for (const found of readFileSync('src/sim/battle/placement.ts', 'utf8').matchAll(/(?:return|\?|:|[^=]=) '([a-z][a-zA-Z]+)'/g)) {
      if (!['mount', 'base', 'object', 'auto', 'ordered'].includes(found[1] as string)) reasons.add(found[1] as string);
    }
    expect(reasons.size).toBeGreaterThan(20);
    const foundation = ['badSize', 'mountAttached', 'alreadyWrecked', 'notWrecked'];
    const missing = [...reasons].filter((r) => !(`reason.${r}` in TEXTS.en) && !foundation.includes(r));
    expect(missing).toEqual([]);
  });

  it('names every otter and every thing on the base, and has a look for each', () => {
    const { battle, buildings } = battleConfig;
    for (const o of battle.start.otters) expect(o.name in TEXTS.en).toBe(true);
    for (const id of [...Object.keys(buildings), ...Object.keys(battle.objects)]) expect([id, `thing.${id}` in TEXTS.en]).toEqual([id, true]);
    const plain = lookOf('nothing');
    for (const id of [...Object.keys(buildings), ...Object.keys(battle.objects), ...Object.keys(battle.terrain), ...Object.keys(battle.monsters)]) expect([id, lookOf(id) === plain]).toEqual([id, false]);
    for (const id of Object.keys(battle.weapons)) expect(`result.${id}` in TEXTS.en).toBe(true);
  });

  it('fills blanks and leaves unknown keys readable', () => {
    setLang('en');
    expect(t('raid.call', { n: 3 })).toBe('Call raid 3');
    setLang('ko');
    expect(t('raid.call', { n: 3 })).toBe('3번째 습격 부르기');
    expect(t('no.such.key')).toBe('no.such.key');
    expect(t('about.demolish', { share: 50, rubble: 25 })).not.toMatch(/%[가-힣]/);
  });
});

describe('a session', () => {
  /** Plays a while the way the screen does: frames of uneven length at changing speed. */
  function played(seconds: number): Session {
    const session = new Session(5);
    const act = battleBot('normal', battleConfig);
    let seen = -1;
    for (let time = 0, i = 0; time < seconds; i++) {
      session.speed = 1 + (i % 3);
      if (session.world.clock.tick !== seen) {
        seen = session.world.clock.tick;
        for (const c of act(session.world)) session.send(c);
      }
      const frame = 0.005 + (i % 7) * 0.004;
      session.frame(frame);
      time += frame * session.speed;
    }
    return session;
  }

  it('records what the player did; watching the record ends in the same world', () => {
    const session = played(150);
    const text = JSON.stringify(session.record());
    const record = parseRecord(text, session.sim);
    expect(record).not.toBeNull();
    if (!record) return;
    expect(record.entries.length).toBeGreaterThan(2);
    const watch = new Session(record);
    watch.send({ type: 'raid.call' });
    for (let i = 0; i < 20_000 && !watch.ended; i++) watch.frame(0.1);
    expect(watch.world.clock.tick).toBe(record.endTick);
    expect(hashWorld(watch.world)).toBe(record.endHash);
    const skipped = new Session(record);
    for (let i = 0; i < 10; i++) skipped.skipToNextRaid();
    expect(hashWorld(skipped.world)).toBe(record.endHash);
  });

  it('stands still while paused, but an order still counts at once', () => {
    const session = new Session(5);
    session.paused = true;
    for (let i = 0; i < 50; i++) session.frame(0.05);
    expect(session.world.clock.tick).toBe(0);
    session.send({ type: 'raid.call' });
    session.frame(0.016);
    expect(session.world.clock.tick).toBe(1);
    expect(session.world.state.battle?.raid).not.toBeNull();
    for (let i = 0; i < 50; i++) session.frame(0.05);
    expect(session.world.clock.tick).toBe(1);
  });

  it('refuses files that are not records of this version', () => {
    const sim = createGameSim(battleConfig);
    const good = new Session(5).record();
    expect(parseRecord(JSON.stringify(good), sim)).not.toBeNull();
    for (const bad of ['', 'null', '3', '[]', '{}', '{"format":"night-machine-log"}', JSON.stringify({ ...good, configHash: 'x' }), JSON.stringify({ ...good, entries: [{ tick: 3, commands: [] }, { tick: 3, commands: [] }] }), JSON.stringify({ ...good, entries: [{ tick: 1, commands: [null] }] }), JSON.stringify({ ...good, entries: [null] })]) {
      expect([bad.slice(0, 40), parseRecord(bad, sim)]).toEqual([bad.slice(0, 40), null]);
    }
  });

  it('keeps nothing personal in a record', () => {
    expect(Object.keys(new Session(5).record()).sort()).toEqual(['configHash', 'endHash', 'endTick', 'entries', 'format', 'seed', 'version']);
  });
});

describe('light rays', () => {
  const grid = { width: 9, height: 5, blocks: new Uint8Array(45) };
  grid.blocks[2 * 9 + 5] = 1;

  it('light the tile that stops them and end behind it', () => {
    expect(castRay(grid, 1.5, 2.5, 1, 0, 20)).toBeCloseTo(4.5);
    expect(castRay(grid, 7.5, 2.5, -1, 0, 20)).toBeCloseTo(2.5);
    expect(castRay(grid, 1.5, 1.5, 1, 0, 6)).toBeCloseTo(6);
    expect(castRay(grid, 1.5, 2.5, 1, 0, 2)).toBeCloseTo(2);
  });

  it('do not stop at the lamp’s own tile', () => {
    expect(castRay(grid, 5.5, 2.5, 1, 0, 3, 2 * 9 + 5)).toBeCloseTo(3);
  });

  it('go all the way around', () => {
    const fan = lightRound(grid, 1.5, 2.5, 1, 16);
    expect(fan.length).toBe(2 * 18);
    for (let i = 1; i < 18; i++) expect(Math.hypot((fan[2 * i] as number) - 1.5, (fan[2 * i + 1] as number) - 2.5)).toBeCloseTo(1);
  });
});
