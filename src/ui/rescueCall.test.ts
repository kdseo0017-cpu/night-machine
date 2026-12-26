/** The call for help on the screen: the notice, the window about the place, where the way ends, and the recorder in the log. */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig, crewNumbers, type Skill } from '../config';
import { bunkerBox, guardBox, hullGap2 } from '../sim/battle/bunker';
import type { GameCommand } from '../sim/types';
import { Controls } from './controls';
import { diaryHtml, write, type Entry } from './diary';
import { setLang, t, TEXTS } from './i18n';
import { Notes } from './notes';
import { bunkerAt, callFacts, callHtml, callSpot, RECORDED, tapeHtml } from './rescueCall';
import { Session } from './session';
import { signsOf } from './signs';
import { tileHtml } from './tileNote';
import { spanText } from './timeWords';
import './testHouse';

const R = battleConfig.battle.rescue;
beforeAll(() => setLang('en'));

const setup = (called = true) => {
  const session = new Session({ seed: 1, start: 'beginning' });
  session.paused = false;
  const refused: string[] = [];
  const controls = new Controls((reason) => refused.push(reason), () => undefined);
  const notes = new Notes();
  const board = () => session.board();
  const step = (...commands: GameCommand[]): void => {
    for (const c of commands) session.send(c);
    for (const e of session.frame(1 / 30)) {
      if (e.type === 'command.rejected') refused.push(e.reason);
      notes.hear(e, board());
    }
    controls.follow(board());
  };
  if (called) step({ type: 'debug.rescue' });
  /** The tile of the map under the middle of the bunker. */
  const middle = (): number => {
    const at = callSpot(board())!;
    return Math.floor(at.y) * board().d.width + Math.floor(at.x);
  };
  const click = (tile: number): void => {
    controls.hover = tile;
    controls.use(session, (tile % board().d.width) + 0.5, Math.floor(tile / board().d.width) + 0.5);
    controls.follow(board());
  };
  const chip = () => notes.chips(session, board()).find((c) => c.id === 'call');
  return { session, controls, notes, board, step, middle, click, chip, refused };
};

describe('the call for help on the screen', () => {
  it('stands among the notices for as long as somebody calls, with the hours of driving and those left', () => {
    const none = setup(false);
    none.step();
    expect([none.chip(), callFacts(none.session, none.board()), signsOf(none.board(), none.controls).call]).toEqual([undefined, null, null]);
    const { session, board, chip } = setup();
    const facts = callFacts(session, board())!;
    expect(facts.left).toBeGreaterThan(0);
    expect(facts.left).toBeLessThanOrEqual(R.lastsHours);
    expect(chip()).toMatchObject({ closable: false, text: t('chip.call', { drive: spanText(facts.drive), left: spanText(facts.left!) }), spot: callSpot(board()) });
  });

  it('a click on the bunker opens its window and another closes it; it goes with the call', () => {
    const { session, controls, board, middle, click, step } = setup();
    const at = middle();
    expect([bunkerAt(board(), at), bunkerAt(board(), -1)]).toEqual(['calls', null]);
    click(at);
    expect([controls.call, controls.panel]).toEqual([true, true]);
    const html = callHtml(session, board(), spanText);
    const facts = callFacts(session, board())!;
    for (const text of ['call.distance', 'call.drive', 'call.fuel', 'call.left']) expect(html).toContain(t(text));
    expect(html).toContain(t('call.tiles', { n: Math.round(Math.sqrt(hullGap2(board().b, bunkerBox(board().cfg, board().b.rescue.signal!)))) }));
    expect(html).toContain(t('span.hours', { h: Math.floor(facts.fuel) }));
    expect(html.includes('class="bad"')).toBe(!facts.reaches || facts.left! < facts.drive);
    click(at);
    expect(controls.call).toBe(false);
    click(at);
    board().b.rescue.signal = null;
    step();
    expect([controls.call, callHtml(session, board(), spanText)]).toEqual([false, '']);
  });

  it('its window tells how many monsters stand there, and beside that how many came in the last raid', () => {
    const { session, board, step } = setup();
    const { b } = board();
    const cell = (key: Parameters<typeof t>[0], n: number): string => `<td>${t(key)}</td><td>${n}</td>`;
    const guards = b.rescue.signal!.guards.length;
    expect(callHtml(session, board(), spanText)).toContain(cell('call.guards', guards));
    // Nothing to set it beside before the first raid is over.
    expect(callHtml(session, board(), spanText)).not.toContain(t('call.lastRaid'));
    step({ type: 'debug.raid', count: 7 });
    expect(callHtml(session, board(), spanText)).not.toContain(t('call.lastRaid'));
    b.monsters.length = 0;
    session.sim.dropDerived(session.world);
    step();
    expect(b.raid).toBeNull();
    const { count } = b.records.at(-1)!;
    expect(callHtml(session, board(), spanText)).toContain(cell('call.guards', guards) + '</tr><tr>' + cell('call.lastRaid', count));
  });

  it('is told at the mouse, and so is one that stands empty', () => {
    const { session, controls, board, middle } = setup();
    controls.hover = middle();
    expect(tileHtml(session, board(), controls)).toContain(t('thing.bunker'));
    const { signal } = board().b.rescue;
    signal!.phase = 'open';
    expect(bunkerAt(board(), controls.hover)).toBe('open');
    expect(tileHtml(session, board(), controls)).toContain(t('bunker.open'));
    board().b.rescue.signal = null;
    board().b.rescue.empty.push({ x: signal!.x, y: signal!.y });
    expect(bunkerAt(board(), controls.hover)).toBe('empty');
    expect(tileHtml(session, board(), controls)).toContain(t('bunker.empty'));
  });

  it('is found where it is seen while the machine drives, all over and nowhere beside it', () => {
    const { session, controls, board } = setup();
    const { b, cfg, d } = board();
    const box = bunkerBox(cfg, b.rescue.signal!);
    const pointed = (x: number, y: number): boolean => {
      controls.away();
      // The rules are most of a tile ahead of the picture.
      const shown = { x: b.travel.x - 0.8, y: b.travel.y + 0.6 };
      controls.point({ x: x - shown.x, y: y - shown.y }, { x: b.travel.x - shown.x, y: b.travel.y - shown.y }, d);
      const said = tileHtml(session, board(), controls).includes(t('thing.bunker'));
      controls.call = false;
      controls.use(session, x - shown.x, y - shown.y);
      expect(controls.call).toBe(said);
      return said;
    };
    const [x0, y0, x1, y1] = [box.x, box.y, box.x + box.w, box.y + box.h];
    for (const [x, y] of [[x0 + 0.1, y0 + 0.1], [x1 - 0.1, y0 + 0.1], [x0 + 0.1, y1 - 0.1], [x1 - 0.1, y1 - 0.1]] as const) expect([x, y, pointed(x, y)]).toEqual([x, y, true]);
    for (const [x, y] of [[x0 - 0.1, y0 + 0.5], [x1 + 0.1, y0 + 0.5], [x0 + 0.5, y0 - 0.1], [x0 + 0.5, y1 + 0.1]] as const) expect([x, y, pointed(x, y)]).toEqual([x, y, false]);
  });

  it('with Drive on it the machine is shown where it will stop, before the monsters', () => {
    const { session, controls, board, middle } = setup();
    controls.take({ kind: 'drive' });
    controls.hover = middle();
    const to = controls.course(session)!;
    const { b, cfg } = board();
    const gap = Math.sqrt(hullGap2(b, guardBox(cfg, b.rescue.signal!), { x: b.travel.x + to.dx, y: b.travel.y + to.dy }));
    expect(gap).toBeGreaterThanOrEqual(R.guards.near);
    expect(gap).toBeLessThanOrEqual(R.guards.far);
  });

  it('the notice and the log say in the same words what the otter that has joined is good at', () => {
    const { usual, best } = crewNumbers.talents;
    const said = (lang: 'en' | 'ko', talents: Partial<Record<Skill, string>>, levels: Partial<Record<Skill, number>>): string => {
      const { board, session } = setup(false);
      const o = board().b.otters[0]!;
      o.talents = talents;
      for (const [s, level] of Object.entries(levels)) o.skills[s as Skill].level = level;
      const e = { type: 'rescue.joined', otter: o.id, tick: 0 } as const;
      const notes = new Notes();
      const diary: Entry[] = [];
      setLang(lang);
      try {
        notes.hear(e, board());
        write(diary, e, board(), 0, session.sky);
        const [joined, gifts, tape] = notes.chips(session, board()).find((n) => n.id === 'crew')!.text.split('\n');
        const line = `${joined}\n${gifts}`;
        expect(tape).toBe(t('note.tape'));
        expect(diaryHtml(board(), diary, 0, String)).toContain(`<td class="">${line}</td>`);
        return line.replace(t(o.name), 'X');
      } finally {
        setLang('en');
      }
    };
    const genius = [{ mining: usual, shooting: best }, { shooting: 5, mining: 4 }] as const;
    expect(said('en', ...genius)).toBe('X has joined.\nGenius: Shooting. Talent: Mining');
    expect(said('ko', ...genius)).toBe('X: 합류했습니다.\n사격 천재이고 채굴에도 재능이 있습니다');
    const three = [{ shooting: usual, crafting: usual, mining: usual }, { shooting: 5, mining: 4, crafting: 3 }] as const;
    expect(said('en', ...three)).toBe('X has joined.\nTalents: Shooting, Mining, Crafting');
    expect(said('ko', ...three)).toBe('X: 합류했습니다.\n사격, 채굴, 제작에 재능이 있습니다');
  });

  it('the recorder is read in the log from the day the otter has joined, and for good', () => {
    const { session, board } = setup();
    const { b } = board();
    expect(tapeHtml(board())).toBe('');
    b.rescue.joined = { otter: b.otters[0]!.id, tick: 0 };
    const html = diaryHtml(board(), [], 1e9, String);
    for (const key of RECORDED) expect(html).toContain(t(key));
    expect(RECORDED.length).toBeLessThanOrEqual(5);
    for (const lang of ['en', 'ko'] as const) for (const key of RECORDED) expect((TEXTS[lang] as Record<string, string>)[key]!.length).toBeLessThan(60);
    void session;
  });
});
