/** The screen with the first otters, and a run that begins with those chosen there (docs/design/power-research-craft-skills.md, 12). */
import { afterAll, describe, expect, it } from 'vitest';
import { battleConfig, JOBS, SKILLS, type JobId } from '../config';
import { hashWorld } from '../core';
import { firstDraw } from '../sim/battle/crew';
import { setLang, t, TEXTS } from './i18n';
import { parseRecord, parseSlot, Session } from './session';
import { FLAMES, skillsHtml } from './skills';
import { lineAbout, otterCard } from './startScreen';

const B = battleConfig.battle;
const COUNT = B.start.otters.length;
const { crew } = firstDraw(8, COUNT);
const times = (text: string, what: string): number => text.split(what).length - 1;

afterAll(() => setLang('ko'));

describe('a card on the start screen', () => {
  it('shows name, job, age, the eight levels, each limit below the top, and a flame or two for each talent', () => {
    for (const lang of ['ko', 'en'] as const) {
      setLang(lang);
      for (let seed = 1; seed <= 60; seed++) {
        firstDraw(seed, COUNT).crew.forEach((o, i) => {
          const html = otterCard(B, o, i, false);
          for (const text of [t(B.start.otters[i]!.name), t(`job.${o.job}`), t('start.age', { n: o.age }), ...SKILLS.map((s) => t(`skill.${s}`))]) expect(html).toContain(text);
          expect([...html.matchAll(/<\/span><b>(\d+)<\/b><div class="bar">/g)].map((m) => Number(m[1]))).toEqual(SKILLS.map((s) => o.levels[s]));
          const gifts = Object.values(o.talents);
          expect(times(html, 'class="flames"')).toBe(gifts.length);
          expect(times(html, '<svg viewBox="0 0 20 20">')).toBe(SKILLS.length + 1 + gifts.reduce((n, x) => n + FLAMES[x]!, 0));
          const top = B.skills.speed.length - 1;
          expect(times(html, '<s style')).toBe(SKILLS.filter((s) => B.skills.talents[o.talents[s] ?? B.skills.talent]!.most < top).length);
        });
      }
    }
  });

  it('has a line in both languages for every job, every talent and the lock, and says nothing of a drawback', () => {
    for (const lang of ['ko', 'en'] as const) {
      setLang(lang);
      for (const what of [...(Object.keys(JOBS) as JobId[]).map((id) => `job.${id}`), ...Object.keys(FLAMES).map((id) => `talent.${id}`), 'lock']) {
        const line = lineAbout(B, what);
        expect([what, line === '', /[{}]|\.about|job\.|talent\.|skill\./.test(line)]).toEqual([what, false, false]);
      }
    }
    expect(Object.keys(FLAMES).sort()).toEqual(Object.keys(B.skills.talents).filter((id) => id !== B.skills.talent).sort());
    for (const id of Object.keys(FLAMES)) expect(`talent.${id}` in TEXTS.en).toBe(true);
  });
});

describe('a run with chosen otters', () => {
  const run = (): Session => {
    const session = new Session({ seed: 8, start: 'beginning', crew });
    session.speed = 12;
    for (let i = 0; i < 60; i++) session.frame(0.05);
    return session;
  };

  it('has them from the first picture on, with their flames in the window of an otter', () => {
    const session = new Session({ seed: 8, start: 'beginning', crew });
    expect(session.world.clock.tick).toBe(0);
    const board = session.board();
    board.b.otters.forEach((o, i) => {
      expect(o.trade).toBe(crew[i]!.job);
      expect(times(skillsHtml(board, o), 'class="flames"')).toBe(Object.keys(crew[i]!.talents).length);
    });
    expect(session.crew).toEqual(crew);
  });

  it('keeps them in its save and its record', () => {
    const session = run();
    const slot = parseSlot(JSON.stringify(session.slot()));
    const loaded = new Session(slot!);
    expect(hashWorld(loaded.world)).toBe(hashWorld(session.world));
    expect(loaded.crew).toEqual(crew);
    const record = parseRecord(JSON.stringify(session.record()));
    const watched = new Session(record!);
    while (!watched.ended) watched.frame(0.1);
    expect(hashWorld(watched.world)).toBe(record!.endHash);
    expect(watched.crew).toEqual(crew);
  });

  it('is another run than one with other otters on the same ground', () => {
    const slot = run().slot();
    expect(run().cameFrom(slot)).toBe(true);
    const other = new Session({ seed: 8, start: 'beginning' });
    other.speed = 12;
    for (let i = 0; i < 60; i++) other.frame(0.05);
    expect(other.cameFrom(slot)).toBe(false);
    expect(other.crew).toBeUndefined();
    expect(other.board().b.otters.every((o) => o.trade === undefined && o.talents === undefined)).toBe(true);
  });
});
