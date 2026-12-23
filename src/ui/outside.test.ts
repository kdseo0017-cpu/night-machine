/** Marking what is to be dug, the rig, and racks that are opened as one, on the screen (docs/DECISIONS.md, 2026-12-23, addendum 15). */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS } from '../config';
import { patchOf, inDigReach, markedTiles } from '../sim/battle/outside';
import { hangsAt } from '../sim/battle/rig';
import { rackGroup } from '../sim/battle/goods';
import { paceHere } from '../sim/battle/devices';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { Notes } from './notes';
import { panelHtml, tileHtml } from './words';
import { Session } from './session';
import './testHouse';

const B = battleConfig.battle;
beforeAll(() => setLang('en'));

const setup = () => {
  const session = new Session({ seed: 1, start: 'beginning' });
  session.paused = false;
  const refused: string[] = [];
  const controls = new Controls((reason) => refused.push(reason), () => undefined);
  const board = () => session.board();
  const step = (): string[] => session.frame(1 / 30).flatMap((e) => (e.type === 'command.rejected' ? [e.reason] : []));
  /** Presses on one tile and lets go on another; the same one is a click. */
  const drag = (from: number, to: number): string[] => {
    controls.hover = from;
    if (!controls.startMarking(board())) return ['not started'];
    controls.hover = to;
    if (controls.marking && from !== to) controls.marking.box = true;
    controls.endMarking(session);
    return step();
  };
  const rocks = (): number[] => [...board().d.land.keys()].filter((x) => board().d.land[x] !== 0);
  return { session, controls, board, step, drag, rocks, refused };
};

describe('marking', () => {
  it('a click marks all that hangs together, and takes the marks off again', () => {
    const { board, drag, rocks } = setup();
    const patch = rocks().map((x) => patchOf(board(), x)).find((p) => p.length > 1 && p.every((x) => inDigReach(board(), x)))!;
    const [first] = patch as [number];
    expect(drag(first, first)).toEqual([]);
    expect(markedTiles(board()).sort()).toEqual([...patch].sort());
    drag(first, first);
    expect(markedTiles(board())).toEqual([]);
  });

  it('Escape in the middle of a drag sets no marks', () => {
    const { session, controls, board, step, rocks } = setup();
    const [from] = rocks().filter((x) => inDigReach(board(), x)) as [number];
    controls.hover = from;
    expect(controls.startMarking(board())).toBe(true);
    expect(controls.putAway()).toBe(true);
    controls.endMarking(session);
    expect(step()).toEqual([]);
    expect(markedTiles(board())).toEqual([]);
    expect(controls.putAway()).toBe(false);
  });

  it('dragging marks everything in the area that is near enough, whatever its kind; from a marked one it takes marks off', () => {
    const { board, drag, rocks } = setup();
    const { width } = board().d;
    const near = rocks().filter((x) => inDigReach(board(), x));
    const [from] = near as [number];
    const to = from + 20 * width + 12;
    const inside = (x: number): boolean => x % width >= from % width && x % width <= to % width && x >= from - (from % width) && x <= to;
    drag(from, to);
    const want = near.filter(inside);
    expect(want.length).toBeGreaterThan(1);
    expect(markedTiles(board()).sort()).toEqual(want.sort());
    drag(from, to);
    expect(markedTiles(board())).toEqual([]);
  });

  it('leaves what is selected or open alone, and says why nothing is marked', () => {
    const { session, controls, board, drag, rocks } = setup();
    const id = board().b.otters[0]!.id;
    controls.choose(session, id);
    const near = rocks().find((x) => inDigReach(board(), x))!;
    drag(near, near);
    expect(controls.selected).toBe(id);
    const far = rocks().find((x) => patchOf(board(), x).every((y) => !inDigReach(board(), y)))!;
    expect(drag(far, far)).toEqual(['tooFar']);
  });

  it('begins on rocks and veins only, with nothing in hand, while the machine stands', () => {
    const { session, controls, board, drag, rocks, step } = setup();
    const { deck } = board().b;
    expect(drag((deck.y - 2) * board().d.width + deck.x, 0)).toEqual(['not started']);
    controls.take({ kind: 'demolish' });
    expect(drag(rocks()[0]!, 0)).toEqual(['not started']);
    controls.reset();
    session.send({ type: 'travel.set', moving: true });
    for (let i = 0; i < (B.travel.foldSeconds + 1) * 30; i++) step();
    expect(board().b.travel.phase).toBe('moving');
    expect(drag(rocks()[0]!, 0)).toEqual(['not started']);
  });
});

describe('a locked door', () => {
  it('is told of when it alone keeps an otter from everything it could dig', () => {
    const { session, board, drag, rocks } = setup();
    const o = board().b.otters[0]!;
    for (const c of COLUMNS) o.marks[c] = c === 'mining' ? 'normal' : 'never';
    const chip = (): boolean => new Notes().chips(session, board()).some((c) => c.id === `locked.${o.id}`);
    const near = rocks().find((x) => inDigReach(board(), x))!;
    drag(near, near);
    expect(chip()).toBe(false);
    for (const x of Object.values(board().map.base)) if (x.door) x.door.locked = true;
    expect(chip()).toBe(true);
    drag(near, near);
    expect(chip()).toBe(false);
  });

  it('nobody is told to have no way to the gear for being outside', () => {
    const { session, board } = setup();
    const o = board().b.otters[0]!;
    const { deck } = board().b;
    Object.assign(o, { x: deck.x - 2, y: deck.y + 4, toX: deck.x - 2, toY: deck.y + 4 });
    expect(new Notes().chips(session, board()).filter((c) => c.id.endsWith(`.${o.id}`))).toEqual([]);
  });
});

describe('the rig and the racks', () => {
  it('the rig is clicked before the hull, and its panel tells the pace of this place', () => {
    const { session, controls, board } = setup();
    const rig = board().b.objects.find((o) => B.objects[o.def]!.hullFoot > 0)!;
    const tile = hangsAt(board(), rig);
    expect(board().d.deck[tile]).toBe(0);
    controls.hover = tile;
    expect(tileHtml(session, board(), controls)).toContain(t('thing.rig'));
    controls.use(session, (tile % board().d.width) + 0.5, Math.floor(tile / board().d.width) + 0.5);
    controls.follow(board());
    expect(controls.inspected).toBe(tile);
    const html = panelHtml(session, board(), tile, false);
    expect(html).toContain(t('thing.rig'));
    expect(html).toContain('device.power');
    expect(html).not.toContain('demolish.order');
    expect(paceHere(board(), B.objects.rig!.device!, 'shale')).toBe(B.objects.rig!.device!.perHour);
  });

  it('a click on one rack lists what lies in all that touch, added up', () => {
    const { session, board } = setup();
    const { b, cfg } = board();
    const racks = b.objects.filter((o) => cfg.objects[o.def]!.rackVolume > 0);
    for (const o of racks) b.stock[String(o.tile)] = { stone: 7 };
    const block = rackGroup(board(), racks[0]!.tile);
    const html = panelHtml(session, board(), racks[0]!.tile, false);
    expect(block.length).toBeGreaterThan(1);
    expect(html).toMatch(new RegExp(`${t('item.stone')}<b>${7 * block.length}</b>`));
  });
});
