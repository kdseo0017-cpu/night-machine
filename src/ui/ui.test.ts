/** What can be checked of the screen without a browser: texts, records and light rays. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { battleConfig } from '../config';
import { hashWorld, replay } from '../core';
import { battleBot } from '../../tools/bots/battlebots';
import { Gatherer } from './howItRan';
import { QUALITIES } from './painter';
import { setLang, t, TEXTS, why } from './i18n';
import { itemLook, itemSign, lookOf } from './looks';
import { castRay, lightRound } from './rays';
import type { Board } from '../sim/battle/battle';
import { footprint, objectDef, roomAt } from '../sim/battle/derive';
import { moduleProblem } from '../sim/battle/modules';
import { buildProblem } from '../sim/battle/placement';
import type { GameCommand } from '../sim/types';
import type { DeckObject, Otter } from '../sim/battle/types';
import type { FuelPlan } from '../sim/battle/era';
import { Controls } from './controls';
import { signsOf } from './signs';
import { otterHtml } from './otterCard';
import { panelHtml } from './thingCard';
import { adviceText, against, graceText } from './timeWords';
import { EARLIER, parseRecord, parseSlot, Session, type SlotFile } from './session';
import './testHouse';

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
    for (const found of ['placement', 'errands'].map((x) => readFileSync(`src/sim/battle/${x}.ts`, 'utf8')).join().matchAll(/(?:return|\?|:|[^=]=) '([a-z][a-zA-Z]+)'/g)) {
      if (!['mount', 'base', 'object', 'crop', 'auto', 'ordered', 'job', 'dig', 'repair', 'raid', 'build', 'move', 'demolish'].includes(found[1] as string)) reasons.add(found[1] as string);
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
    // The short names in the examples of what fires together.
    for (const id of Object.keys(battle.weapons).filter((x) => x in buildings)) expect([id, `gun.${id}` in TEXTS.en]).toEqual([id, true]);
    const plain = lookOf('nothing');
    for (const id of [...Object.keys(buildings), ...Object.keys(battle.objects), ...Object.keys(battle.terrain), ...Object.keys(battle.monsters)]) expect([id, lookOf(id) === plain]).toEqual([id, false]);
    for (const id of Object.keys(battle.items)) expect([id, itemLook(id) === itemLook('nothing'), itemSign(id) === '', `item.${id}` in TEXTS.en, `item.${id}.about` in TEXTS.en]).toEqual([id, false, false, true, true]);
    for (const id of [...Object.keys(battle.structures), ...Object.keys(battle.objects)]) expect([id, `about.${id}` in TEXTS.en]).toEqual([id, true]);
  });

  it('says why anything stands still', () => {
    /** The words of a union type in the simulation. */
    const words = (file: string, after: string): string[] => {
      const text = readFileSync(file, 'utf8');
      const from = text.indexOf(after);
      return [...text.slice(from + after.length, text.indexOf('\n', from + after.length)).matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1] as string);
    };
    const statuses = words('src/sim/battle/devices.ts', 'export type DeviceStatus =');
    const waits = words('src/sim/battle/jobs.ts', 'export function jobWaits');
    const phases = words('src/sim/battle/types.ts', 'export interface Travel {\n  phase:');
    const lacks = words('src/sim/battle/care.ts', 'export type CareLack =');
    const causes = words('src/sim/types.ts', "type: 'otter.down'; otter: number; cause:");
    expect([lacks.length, causes.length]).toEqual([11, 3]);
    const wounds = Object.entries(battleConfig.battle.wounds.injuries).flatMap(([id, x]) => [`injury.${id}`, `injury.${id}.about`, ...(x.mood !== 0 ? [`mood.${id}`] : [])]);
    for (const key of [...wounds, ...['stop', 'carry', 'feed'].flatMap((x) => [`patient.${x}`, `otter.care.${x}`]), ...lacks.map((x) => `patient.${x}`), ...causes.map((x) => `say.down.${x}`)]) expect([key, key in TEXTS.en]).toEqual([key, true]);
    expect([statuses.length, waits.length, phases.length]).toEqual([16, 17, 4]);
    for (const key of [...statuses.map((x) => `device.${x}`), ...waits.map((x) => `wait.${x}`), ...phases.flatMap((x) => [`drive.${x}`, `say.${x}`])]) expect([key, key in TEXTS.en]).toEqual([key, true]);
  });

  it('fills blanks and leaves unknown keys readable', () => {
    setLang('en');
    expect(t('bar.day', { n: 3 })).toBe('Day 3');
    setLang('ko');
    expect(t('bar.day', { n: 3 })).toBe('3일째');
    // The particle follows the word before it.
    expect([t('device.noRoom.full', { filler: '돌' }), t('device.noRoom.full', { filler: '셰일' }), t('device.noRoom.full', { filler: '원광' }), t('device.noRoom.full', { filler: '간편식' }), t('device.noRoom.full', { filler: '나사' })].map((x) => x.match(/(으로|로) 가득/)?.[1])).toEqual(['로', '로', '으로', '으로', '로']);
    expect(['stands:materialRack', 'stands:freezerRack', 'stands:stove', 'fixed:heart', 'occupied'].map(why)).toEqual(['자재 랙이 있습니다. 먼저 철거하세요', '냉동 랙이 있습니다. 먼저 철거하세요', `${t('thing.stove')}가 있습니다. 먼저 철거하세요`, '심장 발전기가 있습니다', '이미 다른 것이 있습니다']);
    expect(t('no.such.key')).toBe('no.such.key');
    expect(t('about.demolish', { share: 50, rubble: 25 })).not.toMatch(/%[가-힣]/);
  });
});

describe('a session', () => {
  /** Plays a while the way the screen does: frames of uneven length at changing speed. */
  function play(session: Session, seconds: number): Session {
    const act = battleBot('sensible', session.sim.config);
    let seen = -1;
    for (let time = 0, i = 0; time < seconds; i++) {
      session.speed = [1, 3, 6, 12][i % 4] as number;
      if (session.world.clock.tick !== seen) {
        seen = session.world.clock.tick;
        for (const c of act(session.world)) session.send(c);
      }
      const frame = (0.3 + (i % 7) * 0.1) / 30 / session.speed;
      session.frame(frame);
      time += frame * session.speed;
    }
    return session;
  }
  const start = { seed: 8, start: 'lastDay' } as const;

  it('records what the player did; watching the record ends in the same world', () => {
    const session = play(new Session(start), 700);
    const record = parseRecord(JSON.stringify(session.record()));
    expect(record).not.toBeNull();
    if (!record) return;
    expect(record.entries.length).toBeGreaterThan(2);
    const watch = new Session(record);
    expect(watch.start).toBe('lastDay');
    watch.send({ type: 'rebuild.set', on: false });
    for (let i = 0; i < 20_000 && !watch.ended; i++) watch.frame(0.1);
    expect(watch.world.clock.tick).toBe(record.endTick);
    expect(hashWorld(watch.world)).toBe(record.endHash);
    const skipped = new Session(record);
    for (let i = 0; i < 10; i++) skipped.skipToNextRaid();
    expect(hashWorld(skipped.world)).toBe(record.endHash);
  });

  it('comes back from the save slot with the same hash, and goes on the same way', () => {
    const session = play(new Session(start), 90);
    const slot = parseSlot(JSON.stringify(session.slot()));
    expect(slot).not.toBeNull();
    if (!slot) return;
    const loaded = new Session(slot);
    expect(loaded.start).toBe('lastDay');
    expect(hashWorld(loaded.world)).toBe(hashWorld(session.world));
    for (const s of [session, loaded]) {
      s.speed = 12;
      s.send({ type: 'lever.set', down: true });
      for (let i = 0; i < 100; i++) s.frame(0.05);
    }
    expect(hashWorld(loaded.world)).toBe(hashWorld(session.world));
    // Its record still tells the whole run.
    const record = loaded.record();
    expect(hashWorld(replay(loaded.sim, record))).toBe(record.endHash);
    for (const bad of [null, '', '{}', JSON.stringify({ ...slot, world: '{}' }), JSON.stringify({ ...slot, log: { ...slot.log, endTick: 1 } })]) expect(parseSlot(bad)).toBeNull();
  });

  it('goes on with a save from an earlier page that differs in numbers alone; what comes of it is no record of this version', () => {
    // The list is empty as long as no page before had the same save version: here it knows one.
    const earlier = 'earlier1';
    (EARLIER as Map<string, string>).set(earlier, 'lastDay');
    onTestFinished(() => void (EARLIER as Map<string, string>).delete(earlier));
    const session = play(new Session(start), 30);
    const own = session.sim.configHash;
    const from = (configHash: string, log = configHash): SlotFile => {
      const slot = session.slot();
      return { ...slot, world: slot.world.replace(`"configHash":"${own}"`, `"configHash":"${configHash}"`), log: { ...slot.log, configHash: log } };
    };
    const old = parseSlot(JSON.stringify(from(earlier)));
    expect(old).not.toBeNull();
    let loaded = new Session(old!);
    expect([loaded.start, loaded.world.meta.configHash, hashWorld(loaded.world) === hashWorld(session.world), loaded.cameFrom(old!)]).toEqual(['lastDay', own, true, true]);
    // Saved here and opened once more, it is still the same run from both.
    play(loaded, 10);
    const slot = loaded.slot();
    loaded = new Session(parseSlot(JSON.stringify(slot))!);
    play(loaded, 10);
    expect([slot, old!, session.slot()].map((x) => loaded.cameFrom(x))).toEqual([true, true, false]);
    expect(loaded.record().configHash).toBe(`${earlier}+${own}`);
    expect([parseRecord(JSON.stringify(loaded.record())), parseRecord(JSON.stringify({ ...session.record(), configHash: earlier }))]).toEqual([null, null]);
    // Neither one that nobody knows, nor one whose two halves do not belong together.
    for (const bad of [from('1234abcd'), from(earlier, own), from(own, earlier), from(earlier, `1234abcd`)]) expect(parseSlot(JSON.stringify(bad))).toBeNull();
  });

  it('knows whether a save is an earlier moment of the same run', () => {
    const session = play(new Session(start), 20);
    const slot = session.slot();
    expect(session.cameFrom(slot)).toBe(true);
    play(session, 20);
    expect(session.cameFrom(slot)).toBe(true);
    const loaded = new Session(slot);
    expect(loaded.cameFrom(slot)).toBe(true);
    // Not the future of a run, not another seed or start, and not the same start played differently.
    expect(loaded.cameFrom(session.slot())).toBe(false);
    for (const other of [{ ...start, seed: 9 }, { ...start, start: 'beginning' } as const, start]) {
      const run = new Session(other);
      run.send({ type: 'rebuild.set', on: false });
      for (let i = 0; i < 1000; i++) run.frame(0.1);
      expect(run.cameFrom(slot)).toBe(false);
    }
  });

  it('counts down to the last moment to depart, then says why it is over', () => {
    setLang('en');
    const session = new Session({ seed: 8, start: 'lastDay' });
    const { b, cfg } = session.board();
    const rate = session.sim.config.tickRate;
    const line = (grace: number, travel: Partial<typeof b.travel> = {}, credit = cfg.era.creditSeconds): string => {
      b.era.grace = grace * rate;
      b.era.credit = credit * rate;
      Object.assign(b.travel, { phase: 'anchored', left: 0 }, travel);
      return graceText(session.board(), false);
    };
    const { graceSeconds } = cfg.era;
    const { foldSeconds } = cfg.travel;
    expect(line(graceSeconds)).toBe(t('banner.grace', { n: graceSeconds - foldSeconds }));
    expect(line(foldSeconds)).toBe(t('banner.tooLate', { n: foldSeconds }));
    // The smaller of the two limits counts.
    expect(line(graceSeconds, {}, foldSeconds + 3)).toBe(t('banner.grace', { n: 3 }));
    expect(line(graceSeconds, { phase: 'folding', left: 2 * rate })).toBe(t('banner.leaving', { n: 2 }));
    expect(line(1, { phase: 'folding', left: 2 * rate })).toBe(t('banner.tooLate', { n: 1 }));
    b.objects.find((o) => cfg.objects[o.def]?.fuelStore)!.holds = {};
    expect(line(graceSeconds)).toBe(t('banner.noFuel', { n: graceSeconds }));
  });

  it('what suffices never looks short for the rounding, and what does not always does', () => {
    expect(against(96.4, 96.2)).toEqual({ have: 96, need: 96 });
    expect(against(96.9, 90.2)).toEqual({ have: 96, need: 91 });
    expect(against(96, 96)).toEqual({ have: 96, need: 96 });
    expect(against(96.2, 96.4)).toEqual({ have: 96, need: 97 });
    expect(against(95.9999999, 96.4)).toEqual({ have: 96, need: 97 });
    for (let have = 0; have < 6; have += 0.07) for (let need = 0; need < 6; need += 0.07) {
      const said = against(have, need);
      expect(said.have < said.need).toBe(have < need);
      expect(said.have).toBeLessThanOrEqual(have + 1e-6);
      expect(Math.abs(said.need - need)).toBeLessThan(1 + 1e-6);
    }
  });

  it('says when to leave for the dark, and never to leave while that wastes fuel', () => {
    setLang('en');
    const board = new Session(start).board();
    const rate = board.config.tickRate;
    const line = (advice: FuelPlan['advice'], ticks: number, raid = false, leverDown = false, from = 0): string => {
      board.b.raid = raid ? ({} as typeof board.b.raid) : null;
      board.b.leverDown = leverDown;
      return adviceText(board, { have: 45, need: 48.2, needFor: 'last', advice, ticks, from }, 60);
    };
    expect(line('leave', 55 * rate)).toBe(t('banner.warning', { n: 55 }));
    expect(line('leave', 0)).toBe(t('banner.warningLast'));
    expect(line('leave', 55 * rate, true)).toBe(t('banner.warningRaid', { n: 60 }));
    expect(line('leave', 55 * rate, true)).not.toMatch(/lever/i);
    // The clock goes on in a fight: the lever changes nothing about the hurry.
    for (const advice of ['leave', 'wait', 'tight', 'short'] as const) {
      expect(line(advice, 55 * rate, true, true)).toBe(line(advice, 55 * rate, true));
      expect(line(advice, 55 * rate, true, true)).not.toBe('');
    }
    expect(line('wait', 27 * rate)).toBe(t('banner.wait', { n: 27 }));
    // It only just suffices: both ends of the time are said, one when they are the same, and only the end once it has begun.
    expect(line('tight', 55 * rate, false, false, 20 * rate)).toBe(t('banner.tight', { from: 20, n: 55 }));
    expect(line('tight', 55 * rate, false, false, 54.5 * rate)).toBe(t('banner.tightAt', { n: 55 }));
    expect(line('tight', 55 * rate)).toBe(t('banner.tightNow', { n: 55 }));
    expect(line('tight', 55 * rate, true)).toBe(t('banner.warningRaid', { n: 60 }));
    expect(line('short', 50 * rate)).toBe(t('banner.digOn', { h: 4, n: 50 }));
    expect(line('anchor', 0)).toBe(t('banner.anchor'));
    expect(line('anchorDig', 0)).toBe(t('banner.anchorDig'));
    expect(line(null, 0)).toBe('');
  });

  it('stands still while paused, but an order still counts at once', () => {
    const session = new Session(start);
    session.paused = true;
    for (let i = 0; i < 50; i++) session.frame(0.05);
    expect(session.world.clock.tick).toBe(0);
    session.send({ type: 'debug.raid', count: 1 });
    session.frame(0.016);
    expect(session.world.state.battle?.raid).not.toBeNull();
    for (let i = 0; i < 50; i++) session.frame(0.05);
    expect(session.world.clock.tick).toBe(0);
  });

  it('drops to normal speed at the alarm, once, and leaves a pause alone', () => {
    const session = new Session(start);
    session.speed = 12;
    session.send({ type: 'debug.raid', count: 1 });
    session.frame(0.1);
    expect(session.speed).toBe(1);
    session.speed = 6;
    for (let i = 0; i < 20; i++) session.frame(0.05);
    expect(session.speed).toBe(6);
    expect(session.paused).toBe(false);
  });

  it('drops once more at the first strike, and every time the machine stops in the dark', () => {
    const session = new Session(start);
    const slowed = (test: () => boolean): boolean => {
      for (let i = 0; i < 4000 && !session.ended; i++) {
        session.speed = 12;
        session.frame(0.1);
        if (test()) return session.speed === 1;
      }
      throw new Error('it never came');
    };
    const b = session.world.state.battle!;
    session.send({ type: 'debug.raid', count: 1 });
    expect(slowed(() => (b.records[0]?.contactTick ?? -1) >= 0)).toBe(true);
    b.monsters.length = 0;
    session.send({ type: 'travel.set', moving: true });
    b.nextRaid = 1e9;
    slowed(() => b.era.dark);
    for (let i = 0; i < 2; i++) {
      session.send({ type: 'travel.set', moving: false });
      expect(slowed(() => b.era.grace >= 0)).toBe(true);
      session.send({ type: 'travel.set', moving: true });
      slowed(() => b.travel.phase === 'moving' && b.era.grace < 0);
    }
  });

  it('pauses once when the dark finds the machine standing, and not again', () => {
    // The sensible bot's base would do; this one only answers its raids, which is enough on this seed.
    const session = new Session(start);
    for (let i = 0; i < 6000 && !session.paused && !session.ended; i++) {
      session.speed = 12;
      session.frame(0.1);
      tidy(session);
    }
    expect(session.paused).toBe(true);
    expect(session.world.state.battle?.era.dark).toBe(true);
    const { tick } = session.world.clock;
    session.paused = false;
    session.send({ type: 'travel.set', moving: true });
    for (let i = 0; i < 100; i++) session.frame(0.1);
    expect(session.paused).toBe(false);
    expect(session.world.clock.tick).toBeGreaterThan(tick);
    expect(session.world.state.battle?.travel.phase).toBe('moving');
  });
  /** Answers the raids of the last day. */
  function tidy(session: Session): void {
    const b = session.world.state.battle;
    if (b && b.leverDown !== (b.raid !== null)) session.send({ type: 'lever.set', down: b.raid !== null });
  }

  it('refuses files that are not records of this version', () => {
    const good = new Session(start).record();
    expect(parseRecord(JSON.stringify(good))).not.toBeNull();
    for (const bad of ['', 'null', '3', '[]', '{}', '{"format":"night-machine-log"}', JSON.stringify({ ...good, configHash: 'x' }), JSON.stringify({ ...good, entries: [{ tick: 3, commands: [] }, { tick: 3, commands: [] }] }), JSON.stringify({ ...good, entries: [{ tick: 1, commands: [null] }] }), JSON.stringify({ ...good, entries: [null] })]) {
      expect([bad.slice(0, 40), parseRecord(bad)]).toEqual([bad.slice(0, 40), null]);
    }
  });

  it('keeps nothing personal in a record', () => {
    const session = new Session(start);
    const own = ['configHash', 'endHash', 'endTick', 'entries', 'format', 'seed', 'version'];
    expect(Object.keys(session.record()).sort()).toEqual(own);
    // How it ran (./howItRan.ts): the name of the card, and besides it numbers and the names of our painters only.
    const g = new Gatherer();
    g.lowered(3, 1, 0.6);
    g.picture(session.ran, { gap: 20, rules: 1, draw: 2, own: 4, tick: 1, ticks: 1, paused: false, speed: 1 }, () => ({ hour: 7, tickRate: 20, painter: 'look high', counts: { drawCalls: 1, triangles: 1, cardSum: { ms: 3, pictures: 1 } }, window: [800, 600, 1] }));
    g.close();
    const record = session.record('A card');
    expect(Object.keys(record).sort()).toEqual([...own, 'ran'].sort());
    expect(Object.keys(record.ran!).sort()).toEqual(['card', 'stretches']);
    const words = (x: unknown): string[] => (typeof x === 'string' ? [x] : typeof x === 'object' && x !== null ? Object.values(x).flatMap(words) : []);
    expect(record.ran!.stretches).toHaveLength(1);
    for (const word of words(record.ran!.stretches)) expect(['plain', ...QUALITIES.map((q) => `look ${q}`)]).toContain(word);
    expect(Object.keys(session.slot()).sort()).toEqual(['diary', 'format', 'log', 'number', 'world']);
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

describe('the mouse', () => {
  const setup = () => {
    setLang('en');
    const session = new Session({ seed: 8, start: 'beginning' });
    const refused: string[] = [];
    const controls = new Controls((reason) => refused.push(reason), () => {});
    const board = session.board();
    const tile = (x: number, y: number): number => (board.b.deck.y + y) * board.d.width + board.b.deck.x + x;
    /** A click in the middle of a deck tile; the order takes effect at once. */
    const click = (x: number, y: number): void => {
      controls.hover = tile(x, y);
      const at = { x: board.b.deck.x + x + 0.5, y: board.b.deck.y + y + 0.5 };
      controls.use(session, at.x, at.y);
      session.frame(1 / 30);
      controls.follow(session.board());
    };
    const free = (): [number, number] => {
      for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) if (board.d.objectOn[tile(x, y)] === -1 && buildProblem(board, 'wall', tile(x, y), false) === null && !board.b.crops[String(tile(x, y))] && !board.b.otters.some((o) => Math.hypot(o.x - board.b.deck.x - x, o.y - board.b.deck.y - y) < 2)) return [x, y];
      throw new Error('no free tile');
    };
    return { session, controls, refused, board, tile, click, free };
  };

  it('a click on an otter opens its panel; only an armed one is sent on, by the right button', () => {
    const { session, controls, refused, board, click, free, tile } = setup();
    const [o] = board.b.otters;
    controls.choose(session, o!.id);
    expect(otterHtml(session, board, o!)).not.toContain(t('otter.clickTile'));
    click(...free());
    expect([controls.selected, o!.order, refused]).toEqual([-1, -1, []]);
    controls.choose(session, o!.id);
    session.send({ type: 'otter.arm', otter: o!.id, on: true });
    session.frame(1 / 30);
    expect(otterHtml(session, board, o!)).toContain(t('otter.clickTile'));
    const to = free();
    controls.hover = tile(...to);
    expect(controls.send(session)).toBe(true);
    session.frame(1 / 30);
    expect([controls.selected, o!.order, refused]).toEqual([o!.id, tile(...to), []]);
  });

  it('the other button sends the selected otter to do one thing first, before it calls off a plan or closes anything', () => {
    const { session, controls, board, click, free, tile, refused } = setup();
    session.world.state.battle!.otters.forEach((o) => (o.marks.construction = 'never'));
    const [o] = board.b.otters as [Otter];
    const to = free();
    session.send({ type: 'build.place', def: 'materialRack', tile: tile(...to), turned: false });
    session.frame(1 / 30);
    const [plan] = board.b.jobs;
    controls.choose(session, o.id);
    controls.hover = tile(...to);
    expect(controls.orders(session.board())).toBe(true);
    // With nothing to build it from it says so, and the plan stays.
    for (const key of Object.keys(board.b.stock)) board.b.stock[key] = {};
    expect(controls.order(session)).toBe(true);
    session.frame(1 / 30);
    expect([refused, board.b.jobs.length, o.errand]).toEqual([['noGoods'], 1, null]);
    session.send({ type: 'debug.goods', item: 'steel', amount: 75 });
    session.send({ type: 'debug.goods', item: 'stone', amount: 75 });
    session.frame(1 / 30);
    expect(controls.order(session)).toBe(true);
    session.frame(1 / 30);
    expect([o.errand, controls.selected]).toEqual([{ at: 'job', id: plan!.id }, o.id]);
    // On a wall that is whole there is nothing to do: it says so, and the otter stays chosen.
    controls.hover = tile(0, 2);
    expect([controls.order(session), controls.selected, refused]).toEqual([true, o.id, ['noGoods', 'notFloor']]);
    // The window of the plan is the same whoever was selected before, and lets go of them.
    controls.closePanel();
    controls.reset();
    click(...to);
    const alone = panelHtml(session, session.board(), controls.inspected, false);
    controls.choose(session, board.b.otters[1]!.id);
    click(...to);
    expect([controls.selected, panelHtml(session, session.board(), controls.inspected, false)]).toEqual([-1, alone]);
    expect(alone).not.toContain('otter.do');
  });

  it('a turret is planned on a planned wall with the mouse; its panel says what it waits for, as no fault', () => {
    const { session, controls, board, click, free } = setup();
    const to = free();
    for (const def of ['wall', 'turret']) {
      controls.tool = { kind: 'build', def, turned: false };
      click(...to);
    }
    controls.tool = { kind: 'hand' };
    expect(session.board().b.jobs.map((j) => [j.def, j.kind])).toEqual([['wall', 'build'], ['turret', 'build']]);
    click(...to);
    const html = panelHtml(session, board, controls.inspected, false);
    for (const part of [t('thing.turret'), `<span class="dim">${t('wait.baseWrecked')}</span>`]) expect(html).toContain(part);
    // Calling it off leaves the wall, whose panel is there then.
    const [wall, turret] = session.board().b.jobs;
    expect(html).toContain(`&#34;job&#34;:${turret!.id}`);
    session.send({ type: 'job.cancel', job: turret!.id });
    session.frame(1 / 30);
    expect(session.board().b.jobs).toEqual([wall]);
    expect(panelHtml(session, session.board(), controls.inspected, false)).toContain(t('thing.wall'));
  });

  it('the panel of a thing offers to move it and take it down; the next click is its new place', () => {
    const { session, controls, board, click, free, tile } = setup();
    const rack = board.b.objects.find((x) => x.def === 'materialRack')!;
    const heart = board.b.objects.find((x) => x.def === 'heart')!;
    const html = (at: number): string => panelHtml(session, board, at, controls.liftable(board, at) !== null);
    for (const what of ['data-move', 'demolish.order']) expect(html(rack.tile)).toContain(what);
    for (const what of ['data-move', 'demolish.order']) expect(html(heart.tile)).not.toContain(what);
    controls.lift(board, rack.tile);
    expect(controls.tool).toMatchObject({ kind: 'carry', from: rack.id });
    const to = free();
    click(...to);
    expect(controls.tool.kind).toBe('hand');
    expect(session.world.state.battle!.jobs).toMatchObject([{ kind: 'move', from: rack.id, tile: tile(...to) }]);
    // What is on order can only be called off.
    expect(html(rack.tile)).toContain('job.cancel');
    expect(html(rack.tile)).not.toContain('data-move');
    expect(html(rack.tile)).toContain(t('plan.away'));
    // The new place opens a panel of its own that calls it off.
    click(...to);
    expect(controls.inspected).toBe(tile(...to));
    for (const text of [t('thing.materialRack'), t('plan.move'), t('cancel.move'), 'job.cancel']) expect(html(tile(...to))).toContain(text);
    session.send({ type: 'job.cancel', job: session.world.state.battle!.jobs[0]!.id });
    session.frame(1 / 30);
    controls.follow(session.board());
    expect(controls.inspected).toBe(-1);
  });

  it('a click on a plan frames its own tiles and nothing of the room around it; bare floor still shows the room', () => {
    const { session, controls, board, tile } = setup();
    const { width } = board.d;
    const { size } = board.b.deck;
    board.b.otters.forEach((o) => (o.marks.construction = 'never'));
    const pick = (at: number): ReturnType<typeof signsOf> => {
      controls.reset();
      controls.hover = at;
      const spot = [(at % width) + 0.5, Math.floor(at / width) + 0.5] as const;
      for (let i = 0; i < 4 && controls.inspected < 0; i++) controls.use(session, ...spot);
      return signsOf(session.board(), controls);
    };
    const thing = (def: string): DeckObject => board.b.objects.find((o) => o.def === def)!;
    const tilesOf = (o: DeckObject): number[] => footprint(objectDef(board.cfg, o), o.tile, o.turned, width);
    // The dent has a plan of its own, without an order.
    board.b.damage[String(tile(4, 0))] = 20;
    const open = [...board.d.deck.keys()].find((x) => moduleProblem(board, x) === null)!;
    const step = [...board.d.deck.keys()].find((x) => buildProblem(board, 'firingStep', x, false) === null)!;
    const plans: [string, GameCommand | null, number[]][] = [
      ['a step', { type: 'build.place', def: 'firingStep', tile: step, turned: false }, [step]],
      ['two tiles', { type: 'build.place', def: 'smelter', tile: tile(3, 6), turned: true }, [tile(3, 6), tile(4, 6)]],
      ['a wall', { type: 'build.place', def: 'wall', tile: tile(6, 6), turned: false }, [tile(6, 6)]],
      ['a door in the hull', { type: 'build.place', def: 'door', tile: tile(3, 0), turned: false }, [tile(3, 0)]],
      ['a turret', { type: 'build.place', def: 'turret', tile: tile(0, 0), turned: false }, [tile(0, 0)]],
      ['the new place', { type: 'object.move', object: thing('freezerRack').id, tile: tile(7, 6), turned: false }, [tile(7, 6)]],
      ['what is taken down, turned', { type: 'demolish.order', tile: thing('stove').tile }, tilesOf(thing('stove'))],
      ['one rack of several', { type: 'demolish.order', tile: thing('materialRack').tile }, [thing('materialRack').tile]],
      ['a module', { type: 'module.place', tile: open }, Array.from({ length: size * size }, (_, i) => open + Math.floor(i / size) * width + (i % size))],
      ['a repair', null, [tile(4, 0)]],
    ];
    expect(thing('stove').turned).toBe(true);
    for (const [what, command, tiles] of plans) {
      if (command) session.send(command);
      expect([what, session.frame(1 / 30).filter((e) => e.type === 'command.rejected')]).toEqual([what, []]);
      for (const x of tiles) {
        const { frame, room, patch } = pick(x);
        // Its panel calls it by a name that the page has.
        expect(panelHtml(session, session.board(), x, false), what).not.toMatch(/thing\./);
        expect([what, controls.inspected, [...frame].sort((p, q) => p - q), room, patch]).toEqual([what, x, tiles, [], []]);
      }
    }
    // The next click on the plan goes down to the floor, and that shows its room, as any bare floor does.
    pick(step);
    controls.use(session, (controls.hover % width) + 0.5, Math.floor(controls.hover / width) + 0.5);
    const { tiles } = roomAt(board.d, step)!;
    const planned = plans.flatMap(([, , of]) => of);
    const bare = tiles.find((x) => board.d.objectOn[x] === -1 && !board.map.base[String(x)] && !board.b.crops[String(x)] && !planned.includes(x))!;
    for (const { frame, room } of [signsOf(session.board(), controls), pick(bare)]) expect([controls.floor, frame, room]).toEqual([true, [], tiles]);
  });

  /** The first otter asleep in a bed, having climbed in at its foot. */
  const sleeper = (board: Board): { o: Otter; bed: DeckObject; tiles: number[] } => {
    const [o] = board.b.otters as [Otter];
    const bed = board.b.objects.find((x) => objectDef(board.cfg, x).bed)!;
    const tiles = footprint(objectDef(board.cfg, bed), bed.tile, bed.turned, board.d.width);
    const foot = tiles.at(-1)!;
    const [x, y] = [foot % board.d.width, Math.floor(foot / board.d.width)];
    Object.assign(o, { asleep: true, bed: bed.id, x, y, toX: x, toY: y, cost: 0 });
    for (const other of board.b.otters.slice(1)) Object.assign(other, { x: x + 4, toX: x + 4, y: y + 3, toY: y + 3, cost: 0 });
    return { o, bed, tiles };
  };

  it('a lying otter is picked anywhere on its body; further clicks go down to the bed, the floor, and back up', () => {
    const { session, controls, board } = setup();
    const { o, tiles } = sleeper(board);
    expect(tiles).toHaveLength(2);
    const { width } = board.d;
    const at = (tile: number): [number, number] => [(tile % width) + 0.5, Math.floor(tile / width) + 0.5];
    const shown = () => (controls.selected >= 0 ? `otter ${controls.selected}` : controls.inspected < 0 ? '' : controls.floor ? 'floor' : `thing ${board.d.objectOn[controls.inspected]}`);
    for (const tile of tiles) {
      controls.reset();
      controls.hover = tile;
      const seen = [1, 2, 3, 4].map(() => (controls.use(session, ...at(tile)), shown()));
      expect(seen).toEqual([`otter ${o.id}`, `thing ${board.d.objectOn[tile]}`, 'floor', `otter ${o.id}`]);
    }
    // Somewhere else the count begins at the top again.
    const rack = board.b.objects.find((x) => x.def === 'materialRack')!;
    controls.hover = rack.tile;
    controls.use(session, ...at(rack.tile));
    expect(shown()).toBe(`thing ${rack.id}`);
  });

  it('one called to fight is sent anywhere, also onto furniture', () => {
    const { session, controls, board } = setup();
    const o = board.b.otters.at(-1)!;
    session.send({ type: 'otter.arm', otter: o.id, on: true });
    session.frame(1 / 30);
    controls.choose(session, o.id);
    const step = board.b.objects.find((x) => x.def === 'materialRack')!;
    controls.hover = step.tile;
    controls.send(session);
    session.frame(1 / 30);
    expect([controls.selected, controls.inspected, o.order]).toEqual([o.id, -1, step.tile]);
  });
});
