/** What can be checked of the otters' day without a browser: panels, alarms, crop and module tools, save slots. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, MARKS, SKILLS } from '../config';
import { materials } from '../sim/battle/goods';
import { inputsOf } from '../sim/battle/devices';
import { priceOf } from '../sim/battle/placement';
import { offered } from '../sim/battle/research';
import type { GameEvent } from '../sim/types';
import { amounts, escape } from './bits';
import { Controls, crossed } from './controls';
import { setLang, t, TEXTS } from './i18n';
import { mostLevel } from '../sim/battle/skills';
import { BLEEDS, DOWN, DRAWERS } from './looks';
import { Notes } from './notes';
import { gizmoHtml } from './gizmos';
import { cardOf, faceOf, healthBar, MARK_SIGNS, needMark, pageHtml, productHtml, tableHtml, targetHtml } from './panels';
import { Saves } from './saves';
import { Session } from './session';
import { shade, skillFacts, skillList } from './skills';
import { otterGizmos, otterHtml } from './otterCard';
import './testHouse';

const B = battleConfig.battle;

/** A browser's storage, or one that refuses. */
function storage(refuses = false) {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (refuses) throw new Error('full');
      data.set(key, value);
    },
    removeItem: (key: string) => void data.delete(key),
  };
}

const game = (): Session => {
  setLang('en');
  return new Session({ seed: 8, start: 'beginning' });
};

describe('panels of the day', () => {
  it('words every column, mood, memory and switch', () => {
    const { mood } = B.day;
    const keys = [
      ...COLUMNS.map((c) => `column.${c}`),
      ...Object.keys(mood.memories).map((m) => `mood.${m}`),
      ...['tired', 'exhausted', 'hungry', 'starving', 'down'].map((m) => `mood.${m}`),
    ];
    expect(keys.filter((k) => !(k in TEXTS.en))).toEqual([]);
    // Everything that can be bought is in a drawer, once.
    const things = DRAWERS.flatMap((d) => d.things);
    expect(new Set(things).size).toBe(things.length);
    const bought = [...Object.keys(B.structures), ...Object.keys(B.objects)].filter((id) => Object.keys(B.structures[id]?.cost ?? B.objects[id]?.cost ?? {}).length > 0);
    expect(bought.filter((id) => !things.includes(id))).toEqual([]);
  });

  it('shows a need over the head only when it matters, and the worse one', () => {
    const o = game().board().b.otters[0]!;
    expect(needMark(o)).toBe(null);
    Object.assign(o, { hunger: 10, rest: 50 });
    expect(needMark(o)?.need).toBe('hunger');
    Object.assign(o, { hunger: 10, rest: 0 });
    expect(needMark(o)?.need).toBe('rest');
    // A sleeper is seen to be asleep.
    o.asleep = true;
    expect(needMark(o)?.need).toBe('hunger');
    o.down = true;
    expect(needMark(o)).toBe(null);
  });

  it('the table has a button for every otter and column; the switches of an otter send its own number', () => {
    const session = game();
    const board = session.board();
    const table = tableHtml(board);
    for (const o of board.b.otters) for (const c of COLUMNS) expect(table.includes(escape(`"otter":${o.id},"column":"${c}"`))).toBe(true);
    const o = board.b.otters[1]!;
    const html = otterGizmos(session, board, o).map(gizmoHtml).join('');
    for (const what of ['otter.activity', 'otter.diet', 'otter.shift']) expect(html.includes(escape(`${what}","otter":${o.id}`))).toBe(true);
  });

  it('a cell of the table shows its number, and by its border how good the otter is at it', () => {
    const board = game().board();
    const [o] = board.b.otters;
    const { columns } = B.skills;
    const cells = (): string[] => [...tableHtml(board).split('<tr>')[2]!.matchAll(/<td class="mark ([^"]*)"[^>]*><button[^>]*>([^<]*)<\/button>/g)].map((m) => `${m[1]} ${m[2]}`);
    MARKS.forEach((mark, k) => {
      for (const c of COLUMNS) o!.marks[c] = mark;
      for (const s of SKILLS) o!.skills[s].level = [0, 3, 6, 12][k]!;
      expect(cells()).toEqual(COLUMNS.map((c) => `${mark} ${columns[c] ? `lv${k}` : 'plain'} ${MARK_SIGNS[mark]}`));
    });
    expect(Object.values(MARK_SIGNS)).toEqual(['1', '2', '3', '']);
    // Brighter with every step, never darker.
    const steps = B.skills.speed.map((_, level) => Number(shade(level).slice(2)));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect([steps[0], steps[steps.length - 1]]).toEqual([0, 3]);
  });

  it('the window of an otter has a page of its state and one of its skills', () => {
    const session = game();
    const board = session.board();
    const o = board.b.otters[0]!;
    const [state, skills] = [pageHtml(session, board, o, 'state'), pageHtml(session, board, o, 'skills')];
    const mood = 'class="needs"';
    expect([state.includes(mood), state.includes('data-skill')]).toEqual([true, false]);
    expect([skills.includes(mood), skills.match(/data-skill="\w+"/g)]).toEqual([false, SKILLS.map((s) => `data-skill="${s}"`)]);
    for (const s of SKILLS) expect(skills).toContain(`${t(`skill.${s}`)}</span><b>${o.skills[s].level}</b>`);
    // Until a tab is pressed the card is only its head.
    expect(pageHtml(session, board, o, '')).not.toContain('class="page"');
    // The table leaves out what is no work.
    expect(tableHtml(board)).not.toContain('shooting');
  });

  it('tells the wounds of an otter in its card, on its page of health, on its portrait and in a chip', () => {
    const session = game();
    const board = session.board();
    const o = board.b.otters[0]!;
    const { wounds } = B;
    const [card, page] = [() => otterHtml(session, board, o), () => pageHtml(session, board, o, 'health')];
    const stop = (): boolean => otterGizmos(session, board, o).some((x) => JSON.stringify(x.send) === JSON.stringify({ type: 'otter.stop', otter: o.id }));
    const chips = (): string[] => new Notes().chips(session, board).map((c) => c.id);
    expect([page().includes(t('health.fine')), card().includes(`<span>${t('otter.health')}</span>`), stop(), chips().includes(`bleeds.${o.id}`)]).toEqual([true, false, false, false]);

    Object.assign(o, { hp: 40.2, bleeding: 0.5, injury: 'leg' });
    for (const html of [card(), page()]) expect([html.includes('41 / 100'), html.includes(t('injury.leg'))]).toEqual([true, true]);
    expect(card()).toContain(t('health.bleeds'));
    expect(page()).toContain(t('health.fallsIn', { n: Math.ceil(40.2 / 0.5) }));
    expect(page()).toContain(t('injury.leg.about', { walk: Math.round(100 * (1 - wounds.injuries.leg!.walk)) }));
    expect([stop(), chips().includes(`bleeds.${o.id}`), healthBar(board, o)]).toEqual([true, true, { share: 0.402, color: BLEEDS }]);
    expect(faceOf(board, o)).toBe('warning');

    // Down: no number below nothing, and how far it is on its way.
    Object.assign(o, { hp: -35, down: true });
    expect(card()).toContain(t('otter.worsens'));
    o.bleeding = 0;
    const n = Math.floor((100 * (o.hp - wounds.least)) / (wounds.upFrom - wounds.least));
    expect(card()).toContain(t('otter.recovers', { n }));
    expect(page()).toContain(`<em>${n}%</em>`);
    expect([page().includes('-35'), card().includes('-35'), stop(), healthBar(board, o).color]).toEqual([false, false, false, DOWN]);
    expect(page()).toContain(t('health.perHour', { n: wounds.floorPerHour }));
  });

  it('a skill says its speed in one line, shooting its hits, and the list marks how far an otter can come', () => {
    const board = game().board();
    const o = board.b.otters[0]!;
    o.skills.mining = { level: 5, xp: 0 };
    o.skills.shooting = { level: 1, xp: 0 };
    expect(skillFacts(board, o, 'mining', 'first')).toContain(`Mining 5 · speed ${Math.round(100 * B.skills.speed[5]!)}%</b>`);
    expect(skillFacts(board, o, 'mining', 'first')).toContain(t('skill.limit', { n: mostLevel(board) }));
    expect(skillFacts(board, o, 'shooting')).toContain(`Shooting 1 · hits −${Math.round(100 * (B.skills.shooting.zero - 1) * B.skills.shooting.perLevel)}%`);
    const { fastFrom, faster, zero, perLevel } = B.skills.shooting;
    const fast = (level: number): string => {
      o.skills.shooting = { level, xp: 0 };
      return skillFacts(board, o, 'shooting');
    };
    expect(fast(fastFrom)).toContain(`Shooting ${fastFrom} · hits +${Math.round(100 * (fastFrom - zero) * perLevel)}%</b>`);
    expect(fast(fastFrom + 2)).toContain(`% · shoots ${Math.round(200 * faster)}% faster</b>`);
    const html = skillList([{ skill: 'mining', level: 3, way: 0.5, limit: 6 }, { skill: 'cooking', level: 12, way: 0, limit: 12 }], 12);
    expect(html).toContain('<u style="width:25%"></u><u class="way" style="left:25%;width:4.2%"></u><s style="left:50%"></s>');
    expect(html).toContain('<b>12</b><div class="bar"><u style="width:100%"></u></div>');
  });

  it('a target panel shows the target and changes it by the steps of the product, without a word about the rule', () => {
    const session = game();
    for (const [item, { most, steps }] of Object.entries(B.day.targets)) {
      const { amount } = session.board().b.targets[item]!;
      const html = targetHtml(session.board(), item);
      expect(html).toContain(`<b>${amount}</b>`);
      expect(html).not.toContain('<p>');
      const ways = steps.flatMap((by) => [-by, by]).filter((by) => amount + by >= 0 && amount + by <= most);
      for (const by of ways) expect(html).toContain(escape(`"amount":${amount + by}`));
    }
    // The sign of a material opens the same block under its short description.
    expect(productHtml(session.board(), 'steel', 'About steel.')).toContain(`<p>About steel.</p>${targetHtml(session.board(), 'steel')}`);
    expect(productHtml(session.board(), 'mushroom', 'About mushrooms.')).toContain('<p>About mushrooms.</p>');
    expect(amounts({ stone: 5 })).toContain('data-product="stone"');
    // Few and dear: they are counted one by one.
    expect(B.day.targets.component!.steps).toEqual([1, 5]);
  });
});

describe('alarms', () => {
  it('states cannot be closed and go by themselves; letters stay until they are closed, the worst first', () => {
    const session = game();
    const board = session.board();
    const notes = new Notes();
    const hear = (e: Record<string, unknown>): void => notes.hear({ tick: 0, ...e } as unknown as GameEvent, board);
    expect(notes.chips(session, board)).toEqual([]);
    const [o, p] = board.b.otters;
    o!.down = true;
    p!.told = ['mood', 'overwork'];
    board.b.joined.push({ x: board.b.deck.x, y: board.b.deck.y - board.b.deck.size, closed: false });
    hear({ type: 'food.spoiled', item: 'mushroom', amount: 2 });
    hear({ type: 'food.spoiled', item: 'mushroom', amount: 3 });
    hear({ type: 'module.joined', before: 10, after: 6 });
    hear({ type: 'otter.notice', otter: p!.id, about: 'mood' });
    const chips = notes.chips(session, board);
    expect(chips.map((c) => [c.id, c.closable])).toEqual([[`down.${o!.id}`, false], [`mood.${p!.id}`, true], ['module', true], ['spoiled', true]]);
    expect(chips[3]!.text).toBe(t('note.spoiled', { n: 5 }));
    hear({ type: 'otter.notice', otter: p!.id, about: 'overwork' });
    const letters = (): string[] => notes.chips(session, board).filter((c) => c.closable).map((c) => c.id);
    expect(letters()).toEqual([`overwork.${p!.id}`, `mood.${p!.id}`, 'module', 'spoiled']);
    notes.close('module');
    o!.down = false;
    // Neither with their cause nor after days do they go.
    p!.told = [];
    session.world.clock.colonyTick += 72 * session.hourTicks;
    expect(letters()).toEqual([`overwork.${p!.id}`, `mood.${p!.id}`, 'spoiled']);
    notes.close('all');
    expect(notes.chips(session, board)).toEqual([]);
  });

  it('the word that research is done stays until something is chosen or nothing is left', () => {
    const session = game();
    const board = session.board();
    const { b } = board;
    const notes = new Notes();
    const chips = () => notes.chips(session, board).map((c) => [c.id, c.text, c.closable]);
    const done = (project: string): void => {
      b.research.done.push(project);
      notes.hear({ type: 'research.done', tick: 0, project, next: '' } as unknown as GameEvent, board);
    };
    const [first, ...rest] = offered(board) as [string, ...string[]];
    b.research.done = [];
    b.objects.push({ ...b.objects[0]!, id: 999, def: 'researchBench', tile: b.objects[0]!.tile });
    b.research.line = [];
    expect(chips()).toEqual([]);
    done(first);
    const next = ['next', t('chip.next', { project: t(`project.${first}`) }), false];
    expect(chips()).toEqual([next]);
    // Not gone after a day, nor with a new page.
    session.world.clock.colonyTick += 48 * session.hourTicks;
    expect(new Notes().chips(session, board).map((c) => c.id)).toEqual(['next']);
    b.research.line = [rest[0]!];
    expect(chips()).toEqual([]);
    b.research.line = [];
    for (const id of rest) done(id);
    expect(chips().some(([id]) => id === 'next')).toBe(false);
    expect(chips().map(([id]) => id)).toContain(`found.${rest.at(-1)}`);
  });

  /** A stove, raw food for one plain dish, no dish aboard and none ordered. */
  const kitchen = () => {
    const session = game();
    const { b } = session.board();
    const { plain } = B.day.food;
    const [def, { device }] = Object.entries(B.objects).find(([, x]) => x.device?.dishes) as [string, (typeof B.objects)[string] & { device: NonNullable<(typeof B.objects)[string]['device']> }];
    const dishes = device.makes;
    b.objects = b.objects.filter((o) => o.def !== def);
    const base = b.objects[0]!;
    const stove = { ...base, id: 999, def, holds: {}, makes: '', progress: 0, on: true, tile: (b.deck.y + 4) * session.world.state.map.width + b.deck.x + 1 };
    b.objects.push(stove);
    for (const goods of [...Object.values(b.stock), ...b.objects.map((o) => o.holds)]) for (const item of Object.keys(goods)) if (B.day.items[item]) delete goods[item];
    for (const dish of dishes) Object.assign(b.targets[dish]!, { way: 'stock', amount: 0, count: 0 });
    const floor = String(stove.tile + 3);
    const put = (goods: Record<string, number>): void => {
      b.stock[floor] = { ...goods };
      session.sim.dropDerived(session.world);
    };
    const raw = Object.fromEntries(inputsOf(device, plain).map(({ item, per }) => [item, per]));
    put(raw);
    const notes = new Notes();
    const stands = (): boolean => {
      session.sim.dropDerived(session.world);
      return notes.chips(session, session.board()).some((c) => c.id === 'cook');
    };
    return { session, b, notes, stove, dishes, plain, raw, put, stands };
  };

  it('a stove that nobody told to cook says so, and a click goes to it', () => {
    const { session, notes, stove, stands } = kitchen();
    expect(stands()).toBe(true);
    expect(notes.chips(session, session.board()).find((c) => c.id === 'cook')).toEqual({ id: 'cook', colour: 'yellow', text: t('chip.cook'), closable: false, tile: stove.tile });
  });

  it('it says so only while all of it holds: a stove that is on, raw food, no dish aboard, no raid, the lever up', () => {
    const { session, b, stove, dishes, raw, put, stands } = kitchen();
    const off = (change: () => void, back: () => void): void => {
      change();
      expect(stands()).toBe(false);
      back();
      expect(stands()).toBe(true);
    };
    off(() => b.objects.splice(b.objects.indexOf(stove), 1), () => b.objects.push(stove));
    off(() => (stove.on = false), () => (stove.on = true));
    off(() => put({}), () => put(raw));
    for (const [item, per] of Object.entries(raw)) off(() => put({ ...raw, [item]: per - 1 }), () => put(raw));
    for (const dish of dishes) off(() => put({ ...raw, [dish]: 1 }), () => put(raw));
    off(() => (b.leverDown = true), () => (b.leverDown = false));
    off(() => (b.raid = { dirX: 1, dirY: 0, index: 0 } as unknown as typeof b.raid), () => (b.raid = null));
    // Preserved meals are none that a stove makes.
    const kept = Object.keys(B.day.items).find((item) => !dishes.includes(item) && !(item in raw) && item.endsWith('Meal'))!;
    put({ ...raw, [kept]: 5 });
    expect(stands()).toBe(true);
    expect(session.world.over).toBeNull();
  });

  it('it goes the moment a dish is ordered in any way, or laid aside, and does not come back while the order stands', () => {
    for (const item of kitchen().dishes) {
      for (const [way, amount] of [['count', 2], ['stock', 5], ['endless', 0]] as const) {
        const { session, raw, put, stands } = kitchen();
        expect(stands()).toBe(true);
        session.send({ type: 'target.set', item, way, amount });
        session.frame(1 / 30);
        // Dishes come and go.
        for (const there of [0, 1, 0]) {
          put(there > 0 ? { ...raw, [item]: there } : raw);
          expect([item, way, there, stands()]).toEqual([item, way, there, false]);
        }
      }
      const { b, stands } = kitchen();
      b.targets[item]!.paused = true;
      expect(stands()).toBe(false);
    }
  });

  it('the word that a module is walled in takes the place of the one that it was joined', () => {
    const session = game();
    const board = session.board();
    const notes = new Notes();
    const module = { x: board.b.deck.x, y: board.b.deck.y - board.b.deck.size, closed: false };
    board.b.joined.push(module);
    notes.hear({ type: 'module.joined', tick: 0, before: 10, after: 6 } as unknown as GameEvent, board);
    expect(notes.chips(session, board).map((c) => c.id)).toEqual(['module']);
    module.closed = true;
    notes.hear({ type: 'module.closed', tick: 0, index: 0 } as unknown as GameEvent, board);
    expect(notes.chips(session, board).map((c) => c.id)).toEqual(['module']);
  });
});

describe('tools of the day', () => {
  const setup = () => {
    const session = game();
    const refused: string[] = [];
    const controls = new Controls((reason) => refused.push(reason), () => {});
    const board = session.board();
    return { session, controls, refused, board };
  };

  it('draws on every tile the mouse crossed, however quick it was, and takes the stroke back as one', () => {
    for (const [from, to] of [[[2.5, 6.5], [4.5, 6.5]], [[4.5, 6.5], [1.2, 2.9]], [[3.1, 3.9], [3.9, 3.1]], [[5, 5], [2, 5]], [[0.5, 0.5], [7.5, 7.5]]] as const) {
      const tiles = [[Math.floor(from[0]), Math.floor(from[1])], ...crossed(from[0], from[1], to[0], to[1])] as [number, number][];
      expect(tiles[tiles.length - 1]).toEqual([Math.floor(to[0]), Math.floor(to[1])]);
      for (let i = 1; i < tiles.length; i++) expect(Math.abs(tiles[i]![0] - tiles[i - 1]![0]) + Math.abs(tiles[i]![1] - tiles[i - 1]![1])).toBe(1);
    }
    const { session, controls, board } = setup();
    const { x, y } = board.b.deck;
    const { width } = board.d;
    const jobs = (): number[] => session.board().b.jobs.map((j) => j.tile).sort((a, b) => a - b);
    controls.take({ kind: 'build', def: 'wall', turned: false });
    controls.hover = (y + 6) * width + x + 3;
    controls.startStroke(x + 3.5, y + 6.5);
    controls.use(session, x + 3.5, y + 6.5);
    controls.paint(session, x + 6.5, y + 6.5);
    session.frame(1 / 30);
    expect(jobs()).toEqual([3, 4, 5, 6].map((i) => (y + 6) * width + x + i));
    session.send({ type: 'order.undo' });
    session.frame(1 / 30);
    expect(jobs()).toEqual([]);
  });

  it('lays firing steps in one go: along the inside of the wall, or along the wall itself, each place once', () => {
    const { session, controls, refused, board } = setup();
    const { x, y } = board.b.deck;
    const { width } = board.d;
    // Nothing else stands along the wall.
    board.b.objects = board.b.objects.filter((o) => Math.floor(o.tile / width) !== y + 1);
    board.b.objectsRev++;
    for (const key of Object.keys(board.b.crops)) delete board.b.crops[key];
    const row = [1, 2, 3, 4, 5, 6, 7].map((i) => (y + 1) * width + x + i).filter((tile) => {
      controls.take({ kind: 'build', def: 'firingStep', turned: false });
      controls.hover = tile;
      const free = controls.preview(session.board())!.problem === null;
      controls.reset();
      return free;
    });
    expect(row.length).toBeGreaterThan(3);
    for (const line of [1.5, 0.5]) {
      controls.take({ kind: 'build', def: 'firingStep', turned: false });
      controls.hover = row[0]! - (line < 1 ? width : 0);
      const from = (row[0]! % width) + 0.5;
      controls.startStroke(from, y + line);
      controls.use(session, from, y + line);
      // Not in a straight line: over the wall, the floor behind it and one tile too far.
      controls.paint(session, x + 3.5, y + 1.5);
      controls.paint(session, x + 4.5, y + 2.4);
      controls.paint(session, x + 4.5, y + line);
      controls.paint(session, x + 7.5, y + line);
      session.frame(1 / 30);
      expect(session.board().b.jobs.map((j) => j.tile).sort((a, b) => a - b)).toEqual(row);
      expect(refused).toEqual([]);
      session.send({ type: 'order.undo' });
      session.frame(1 / 30);
      expect(session.board().b.jobs).toEqual([]);
      controls.reset();
    }
  });

  describe('wiping', () => {
    /** The button goes down on a tile and the mouse is dragged through these places, `x, y` on the deck. */
    const drag = (session: Session, controls: Controls, other: boolean, ...way: (readonly [number, number])[]): boolean => {
      const board = session.board();
      const { x, y } = board.b.deck;
      const [[fx, fy], ...rest] = way as [readonly [number, number]];
      controls.hover = Math.floor(y + fy) * board.d.width + Math.floor(x + fx);
      controls.startStroke(x + fx, y + fy);
      const wipe = controls.wipes(board, other);
      if (wipe) controls.startWiping(wipe);
      for (const [tx, ty] of rest as (readonly [number, number])[]) controls.wipe(session, x + tx, y + ty);
      return wipe !== null;
    };
    const plans = (session: Session): string[] => session.board().b.jobs.map((j) => `${j.kind} ${j.def} ${j.tile}`).sort();

    it('calls off every plan like the first that the mouse crosses, however quick it is, and one undo plans them all again', () => {
      const { session, controls, refused, board } = setup();
      const at = (x: number, y: number): number => (board.b.deck.y + y) * board.d.width + board.b.deck.x + x;
      board.b.otters.forEach((o) => (o.marks.construction = 'never'));
      for (const x of [2, 3, 5]) session.send({ type: 'build.place', def: 'materialRack', tile: at(x, 6), turned: false });
      session.send({ type: 'build.place', def: 'freezerRack', tile: at(4, 6), turned: false });
      session.send({ type: 'build.place', def: 'smelter', tile: at(7, 6), turned: false, flipped: true });
      expect(session.frame(1 / 30).filter((e) => e.type === 'command.rejected')).toEqual([]);
      const all = plans(session);
      expect(all.length).toBe(4 + 1);
      session.paused = true;
      for (const paused of [true, false]) {
        session.paused = paused;
        // Down on a rack: the freezer rack between them stays, and so does what lies beside the way.
        expect(drag(session, controls, true, [2.5, 6.5], [6.9, 6.5], [2.1, 6.4])).toBe(true);
        expect(controls.going(session.board()).length).toBe(3);
        expect(session.frame(1 / 30).filter((e) => e.type === 'command.rejected')).toEqual([]);
        controls.endStroke();
        expect([plans(session), controls.going(session.board())]).toEqual([all.filter((x) => !x.includes('materialRack')), []]);
        session.send({ type: 'order.undo' });
        session.frame(1 / 30);
        expect(plans(session)).toEqual(all);
      }
      // A thing of two tiles goes once, from either of them.
      drag(session, controls, true, [7.5, 6.5], [7.5, 7.5]);
      expect(session.frame(1 / 30).filter((e) => e.type === 'command.rejected')).toEqual([]);
      controls.endStroke();
      expect(plans(session)).toEqual(all.filter((x) => !x.includes('smelter')));
      expect(refused).toEqual([]);
    });

    it('leaves the other button to the view beside plans, with an otter selected and with a tool in hand', () => {
      const { session, controls, board } = setup();
      const at = (x: number, y: number): number => (board.b.deck.y + y) * board.d.width + board.b.deck.x + x;
      session.send({ type: 'build.place', def: 'materialRack', tile: at(3, 6), turned: false });
      session.frame(1 / 30);
      expect([drag(session, controls, true, [3.5, 6.5]), drag(session, controls, true, [2.5, 6.5])]).toEqual([true, false]);
      controls.selected = board.b.otters[0]!.id;
      expect(drag(session, controls, true, [3.5, 6.5])).toBe(false);
      controls.reset();
      for (const tool of [{ kind: 'build', def: 'wall', turned: false }, { kind: 'demolish' }] as const) {
        controls.take(tool);
        expect(drag(session, controls, true, [3.5, 6.5])).toBe(false);
      }
    });

    it('with the tool for taking down it orders everything like the first, or calls off plans like the first', () => {
      const session = new Session({ seed: 8, start: 'lastDay' });
      const controls = new Controls(() => {}, () => {});
      const board = session.board();
      const { size } = board.b.deck;
      board.b.otters.forEach((o) => (o.marks.construction = 'never'));
      const on = (tile: number): readonly [number, number] => [(tile % board.d.width) - board.b.deck.x + 0.5, Math.floor(tile / board.d.width) - board.b.deck.y + 0.5];
      const inside = (tile: number): boolean => on(tile).every((k) => k > 0 && k < size);
      const racks = board.b.objects.filter((o) => o.def === 'materialRack' && inside(o.tile)).map((o) => o.tile);
      expect(racks.length).toBeGreaterThan(1);
      const before = plans(session);
      const rows = Array.from({ length: size }, (_, i) => [[0.5, i + 0.5], [size - 0.5, i + 0.5]] as const).flat();
      const orders = racks.map((tile) => `demolish materialRack ${tile}`);
      controls.take({ kind: 'demolish' });
      expect(drag(session, controls, false, on(racks[0]!), ...rows)).toBe(true);
      session.frame(1 / 30);
      controls.endStroke();
      expect(plans(session)).toEqual([...before, ...orders].sort());
      // Down on a plan now.
      expect(drag(session, controls, false, on(racks[0]!), ...rows)).toBe(true);
      session.frame(1 / 30);
      controls.endStroke();
      expect(plans(session)).toEqual(before);
      session.send({ type: 'order.undo' });
      session.frame(1 / 30);
      expect(plans(session)).toEqual([...before, ...orders].sort());
      // Nothing to take down there.
      const empty = [...board.d.deck.keys()].find((tile) => board.d.deck[tile] === 1 && board.d.objectOn[tile]! < 0 && !board.map.base[String(tile)] && !board.b.crops[String(tile)] && inside(tile))!;
      expect(drag(session, controls, false, on(empty))).toBe(false);
    });
  });

  it('a card shows in red what is missing, also of a thing that has to be found out first', () => {
    const { session, board } = setup();
    board.b.research.done = [];
    const locked = DRAWERS.flatMap((d) => d.things).filter((id) => Object.keys(priceOf(board, id)).length > 0 && cardOf(board, id, priceOf(board, id)).shut);
    expect(locked.length).toBeGreaterThan(1);
    const red = (id: string): number => cardOf(session.board(), id, priceOf(board, id)).price.split('class="short"').length - 1;
    const cards = [...locked, 'turret', 'freezerRack'];
    for (const o of board.b.objects) o.holds = {};
    for (const s of Object.values(board.b.stock)) for (const item of Object.keys(s)) delete s[item];
    for (const id of cards) expect([id, red(id)]).toEqual([id, Object.keys(materials(board.cfg, priceOf(board, id))).length]);
    for (const item of Object.keys(board.cfg.items)) session.send({ type: 'debug.goods', item, amount: 900 });
    session.frame(1 / 30);
    for (const id of cards) expect([id, red(id)]).toEqual([id, 0]);
  });

  it('puts the module down where the preview is, for its steel', () => {
    const { session, controls, refused, board } = setup();
    session.send({ type: 'debug.goods', item: 'steel', amount: B.day.module.cost.steel! });
    session.frame(1 / 30);
    controls.take({ kind: 'module' });
    const { x, y, size } = board.b.deck;
    // One of the four sides is free of rocks.
    const middle = (size - 1) / 2;
    const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => {
      controls.hover = (y + middle + dy! * size) * board.d.width + x + middle + dx! * size;
      return controls.preview(session.board())!.problem === null;
    })!;
    const place = (y + free[1]! * size) * board.d.width + x + free[0]! * size;
    expect(controls.preview(session.board())!.tile).toBe(place);
    controls.use(session, 0, 0);
    session.frame(1 / 30);
    expect([refused, session.board().b.jobs.map((j) => [j.layer, j.tile])]).toEqual([[], [['deck', place]]]);
  });

  it('plans racks for mushrooms as the mouse goes over it, and passes over what cannot take them', () => {
    const { session, controls, board } = setup();
    controls.take({ kind: 'crop', def: 'mushroom' });
    const { x, y } = board.b.deck;
    controls.startStroke(x - 0.5, y + 6.5);
    let more = 0;
    for (let i = 0; i < board.b.deck.size; i++) {
      controls.hover = (y + 6) * board.d.width + x + i;
      const p = controls.preview(session.board());
      // One that stands there stays, and a line that began on free floor passes over whatever else stands.
      if (p?.problem === null && !p.same && p.down.length === 0) more++;
      controls.paint(session, x + i + 0.5, y + 6.5);
      session.frame(1 / 30);
    }
    expect(more).toBeGreaterThan(0);
    expect(session.board().b.jobs.filter((j) => j.layer === 'crop').length).toBe(more);
  });
});

describe('save slots', () => {
  it('three dawns in turn, the warning and the own save in places of their own, the newest first', () => {
    const store = storage();
    const saves = new Saves(() => store);
    const session = game();
    expect(saves.newest()).toBe(null);
    const days: string[] = [];
    for (let i = 0; i < 4; i++) {
      session.frame(1 / 30);
      expect(saves.write(session, 'dawn')).toBe(true);
      days.push(saves.newest()!.key);
    }
    expect(new Set(days.slice(0, 3)).size).toBe(3);
    expect(days[3]).toBe(days[0]);
    saves.write(session, 'warning');
    saves.write(session, 'own');
    // The way to the title has a slot of its own: the player's save is the player's.
    const own = store.data.get('night-machine-save');
    session.frame(1 / 30);
    saves.write(session, 'left');
    expect(store.data.get('night-machine-save')).toBe(own);
    expect(saves.list().map((k) => k.kind)).toEqual(['left', 'own', 'warning', 'dawn', 'dawn', 'dawn']);
    expect(store.data.size).toBe(6);
    // Another look at the same storage finds the same.
    const again = new Saves(() => store);
    expect(again.list().map((k) => [k.key, k.state])).toEqual(saves.list().map((k) => [k.key, 'good']));
    again.remove(again.newest()!.key);
    expect(again.newest()!.kind).toBe('own');
  });

  it('a damaged save, one of another version, and a browser that refuses leave the rest alone', () => {
    const store = storage();
    const session = game();
    new Saves(() => store).write(session, 'own');
    store.data.set('night-machine-dawn-1', '{"half a sa');
    const other = JSON.parse(store.data.get('night-machine-save')!) as { log: object };
    // Whole on the outside, broken within: damaged, not old.
    store.data.set('night-machine-dawn-3', JSON.stringify({ ...other, world: '{"meta":1}' }));
    store.data.set('night-machine-dawn-2', JSON.stringify({ ...other, log: { ...other.log, version: 'other' } }));
    const saves = new Saves(() => store);
    const state = Object.fromEntries(saves.list().map((k) => [k.key, k.state]));
    expect(state).toEqual({ 'night-machine-save': 'good', 'night-machine-save-warning': 'empty', 'night-machine-dawn-1': 'damaged', 'night-machine-dawn-2': 'old', 'night-machine-dawn-3': 'damaged', 'night-machine-save-left': 'empty' });
    // The next dawn takes a slot that holds nothing of use, never a good one.
    saves.write(session, 'dawn');
    expect(saves.list().find((k) => k.key === 'night-machine-dawn-1')!.state).toBe('good');
    const full = new Saves(() => storage(true));
    expect(full.write(session, 'dawn')).toBe(false);
    const closed = new Saves(() => {
      throw new Error('no access');
    });
    expect([closed.write(session, 'own'), closed.newest(), closed.list().every((k) => k.state === 'closed')]).toEqual([false, null, true]);
  });
});
