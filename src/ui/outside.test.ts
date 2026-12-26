/** Marking what is to be dug, the rig, and racks that are opened as one, on the screen (docs/DECISIONS.md, 2026-12-23, addendum 15). */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS } from '../config';
import { digAt, patchOf, inDigReach, markedTiles } from '../sim/battle/outside';
import { hangsAt } from '../sim/battle/rig';
import { rackGroup } from '../sim/battle/goods';
import { crush, leftInLode, nearestLode } from '../sim/battle/terrain';
import { paceHere } from '../sim/battle/devices';
import type { GameCommand } from '../sim/types';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { Notes } from './notes';
import { panelHtml } from './thingCard';
import { tileHtml } from './tileNote';
import { Session } from './session';
import { Show } from './show';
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
  /** With the tool in hand: presses on one tile and lets go on another; the same one is a click. */
  const drag = (from: number, to: number): string[] => {
    if (controls.tool.kind !== 'dig') controls.take({ kind: 'dig' });
    controls.hover = from;
    if (!controls.startMarking(board())) return ['not started'];
    controls.hover = to;
    if (controls.marking && from !== to) controls.marking.box = true;
    controls.endMarking(session);
    return step();
  };
  /** A click with nothing in hand. */
  const click = (tile: number): void => {
    const { width } = board().d;
    controls.hover = tile;
    controls.use(session, (tile % width) + 0.5, Math.floor(tile / width) + 0.5);
    controls.follow(board());
  };
  const rocks = (): number[] => [...board().d.land.keys()].filter((x) => board().d.land[x] !== 0);
  /** A group of several tiles, all of them near enough. */
  const group = (): number[] => rocks().map((x) => patchOf(board(), x)).find((p) => p.length > 1 && p.every((x) => inDigReach(board(), x)))!;
  return { session, controls, board, step, drag, click, rocks, group, refused };
};

describe('an otter that digs', () => {
  it('looks at the rock at once when a save is opened while paused', () => {
    const { session, board, rocks } = setup();
    const [otter] = board().b.otters;
    const { width } = board().d;
    const rock = rocks()[0]!;
    // Never the way everybody looks at first.
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1]] as const) {
      Object.assign(otter!, { x: (rock % width) + x, y: Math.floor(rock / width) + y, cost: 0, dig: { tile: rock, progress: 0 } });
      session.paused = true;
      const show = new Show(() => {}, () => {});
      show.update(session, 1 / 60);
      const { angle } = show.otterView(otter!.id);
      expect([Math.round(Math.cos(angle)), Math.round(Math.sin(angle))].map((n) => n + 0)).toEqual([-x + 0, -y + 0]);
    }
  });
});

describe('ordering to dig', () => {
  const sent = (html: string): GameCommand[] => [...html.matchAll(/data-send="([^"]*)"/g)].map((m) => JSON.parse(m[1]!.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))) as GameCommand);

  it('a click on a rock or vein only chooses the group; the button in its window orders it, and takes the order off', () => {
    const { session, controls, board, step, click, group } = setup();
    const patch = group();
    click(patch[0]!);
    expect([step(), markedTiles(board()), controls.inspected]).toEqual([[], [], patch[0]]);
    const orders = (): GameCommand[] => sent(panelHtml(session, board(), controls.inspected, false));
    expect(orders()).toEqual([{ type: 'dig.mark', tiles: patch, on: true }]);
    session.send(orders()[0]!);
    step();
    expect(markedTiles(board()).sort()).toEqual([...patch].sort());
    expect(orders()).toEqual([{ type: 'dig.mark', tiles: patch, on: false }]);
    // Another click anywhere on the same group closes it, and one more opens it again.
    click(patch[1]!);
    expect([controls.inspected, markedTiles(board()).length]).toEqual([-1, patch.length]);
  });

  it('a whole great lode is one click and Dig, or one frame; its window says what is left in all of it', () => {
    const { session, controls, board, step, drag, click } = setup();
    const { b, d, cfg } = board();
    const lode = nearestLode(cfg, d.seed, b, d.box)!;
    b.travel.x = lode.x - b.deck.x;
    b.travel.y = lode.y - b.deck.y - b.deck.size - 5;
    crush(cfg, d.seed, b, d.width);
    // Something is dug out of it already, from one side to the other.
    for (const q of lode.tiles) if (q.x === lode.x + (lode.w >> 1)) b.land.left[`${q.x},${q.y}`] = 0;
    session.sim.dropDerived(session.world);
    step();
    const tileOf = (x: number, y: number): number => (y - b.travel.y) * d.width + x - b.travel.x;
    const all = lode.tiles.map((q) => tileOf(q.x, q.y)).filter((x) => board().d.land[x] !== 0).sort((p, q) => p - q);
    const marked = (): number[] => markedTiles(board());
    click(all[0]!);
    const html = panelHtml(session, board(), controls.inspected, false);
    expect(html).toContain(t('thing.richVein'));
    expect(html).toContain(` ${leftInLode(cfg, b, lode)}<`);
    controls.dig(session);
    step();
    expect(marked()).toEqual(all);
    controls.dig(session);
    step();
    expect(marked()).toEqual([]);
    // The frame begins on a tile of it and goes over the rest; what else lies in it may be marked as well.
    const [first, last] = [all[0]!, tileOf(lode.x + lode.w - 1, lode.y + lode.h - 1)];
    expect(drag(first - (first % d.width) + (lode.x - b.travel.x), last)).toEqual([]);
    expect(all.every((x) => marked().includes(x))).toBe(true);
  });

  it('bare ground is marked by a click or by a frame without a rock in it; its window says who digs how fast', () => {
    const { session, controls, board, step, drag, click, rocks } = setup();
    const { d, cfg, b } = board();
    const { width } = d;
    const at = (x: number, y: number): number => (b.deck.y + y) * width + b.deck.x + x;
    // Two by two tiles of nothing, not before the rig.
    const corner = [...Array(20).keys()].map((x) => at(x - 5, -4)).find((x) => [0, 1, width, width + 1].every((by) => d.land[x + by] === 0))!;
    const marked = (): number[] => markedTiles(board());
    // With nothing in hand a click there is a click on nothing.
    click(corner);
    expect(controls.inspected).toBe(-1);
    expect(drag(corner, corner)).toEqual([]);
    expect(marked()).toEqual([corner]);
    expect(tileHtml(session, board(), controls)).toContain(t('item.shale'));
    expect(drag(corner, corner)).toEqual([]);
    expect(marked()).toEqual([]);
    expect(drag(corner, corner + width + 1)).toEqual([]);
    expect(marked()).toEqual([corner, corner + 1, corner + width, corner + width + 1]);
    controls.take({ kind: 'dig' });
    click(corner + 1);
    expect(controls.inspected).toBe(corner + 1);
    const html = (): string => panelHtml(session, board(), controls.inspected, false);
    const miner = b.otters.find((o) => o.marks.mining === 'first')!;
    miner.skills.mining.level = 12;
    const { perHour } = cfg.land.bare;
    expect(html()).toContain(t('dig.bare', { name: t(miner.name), n: Math.round(perHour * cfg.skills.speed[12]! * 10) / 10 }));
    expect(sent(html())).toEqual([{ type: 'dig.mark', tiles: expect.arrayContaining(marked()), on: false }]);
    // Whoever is at it is named, one or several.
    const other = b.otters.find((o) => o !== miner)!;
    miner.dig = null;
    other.dig = { tile: corner, progress: 0 };
    expect(html()).toContain(t(other.name));
    expect(html()).not.toContain(t(miner.name));
    other.dig = null;
    for (const o of b.otters) o.marks.mining = 'never';
    expect(html()).toContain(t('device.nobodyAlso'));
    // The key takes the order off, and the window goes with it.
    controls.dig(session);
    step();
    controls.follow(board());
    expect([marked(), controls.inspected]).toEqual([[], -1]);
    // One frame may go over all the ground there is.
    const inside = (b.deck.y + 4) * width + b.deck.x + 4;
    b.land.left = Object.fromEntries(rocks().map((x) => [`${(x % width) + b.travel.x},${Math.floor(x / width) + b.travel.y}`, 0]));
    session.sim.dropDerived(session.world);
    step();
    expect(drag(0, d.deck.length - 1)).toEqual([]);
    expect(marked()).toEqual([...d.deck.keys()].filter((x) => digAt(board(), x) !== null && inDigReach(board(), x)));
    session.send({ type: 'dig.mark', tiles: marked(), on: false });
    b.land.left = {};
    session.sim.dropDerived(session.world);
    step();
    // A frame with a rock in it means the rock.
    const rock = rocks().find((x) => inDigReach(board(), x) && d.land[x - 1] === 0 && d.deck[x - 1] !== 1)!;
    expect(drag(rock - 1, rock)).toEqual([]);
    expect(marked()).toEqual([rock]);
  });

  it('the key does the same for the open window, and else takes the tool in hand', () => {
    const { session, controls, board, step, click, group } = setup();
    controls.dig(session);
    expect(controls.tool.kind).toBe('dig');
    controls.dig(session);
    expect(controls.tool.kind).toBe('hand');
    const patch = group();
    click(patch[0]!);
    controls.dig(session);
    step();
    expect(markedTiles(board()).length).toBe(patch.length);
    controls.dig(session);
    step();
    expect(markedTiles(board())).toEqual([]);
  });

  it('out of reach the window says so, and has no button', () => {
    const { session, board, rocks } = setup();
    const far = rocks().find((x) => patchOf(board(), x).every((y) => !inDigReach(board(), y)))!;
    const html = panelHtml(session, board(), far, false);
    expect([sent(html), html.includes(t('reason.tooFar'))]).toEqual([[], true]);
  });

  it('the window closes when the machine drives off', () => {
    const { session, controls, step, click, group, board } = setup();
    click(group()[0]!);
    session.send({ type: 'travel.set', moving: true });
    for (let i = 0; i < (B.travel.foldSeconds + 1) * 30; i++) step();
    controls.follow(board());
    expect(controls.inspected).toBe(-1);
  });
});

describe('the tool for digging', () => {
  it('a click marks all that hangs together, and takes the marks off again', () => {
    const { board, drag, group } = setup();
    const patch = group();
    const [first] = patch as [number];
    expect(drag(first, first)).toEqual([]);
    expect(markedTiles(board()).sort()).toEqual([...patch].sort());
    drag(first, first);
    expect(markedTiles(board())).toEqual([]);
  });

  it('Escape in the middle of a drag sets no marks, and leaves the tool in hand', () => {
    const { session, controls, board, step, rocks } = setup();
    const [from] = rocks().filter((x) => inDigReach(board(), x)) as [number];
    controls.take({ kind: 'dig' });
    controls.hover = from;
    expect(controls.startMarking(board())).toBe(true);
    expect(controls.putAway()).toBe(true);
    controls.endMarking(session);
    expect(step()).toEqual([]);
    expect(markedTiles(board())).toEqual([]);
    expect(controls.tool.kind).toBe('dig');
  });

  it('dragging marks everything in the area that is near enough, from bare ground too; once more, it takes the marks off', () => {
    const { board, drag, rocks } = setup();
    const { width } = board().d;
    const near = rocks().filter((x) => inDigReach(board(), x));
    const from = near[0]! - 1 - width;
    const to = from + 21 * width + 13;
    const inside = (x: number): boolean => x % width >= from % width && x % width <= to % width && x >= from - (from % width) && x <= to;
    drag(from, to);
    const want = near.filter(inside);
    expect(want.length).toBeGreaterThan(1);
    expect(markedTiles(board()).sort()).toEqual(want.sort());
    drag(from, to);
    expect(markedTiles(board())).toEqual([]);
  });

  it('says why nothing is marked, and takes no orders while the machine drives', () => {
    const { session, board, drag, rocks, step } = setup();
    const far = rocks().find((x) => patchOf(board(), x).every((y) => !inDigReach(board(), y)))!;
    expect(drag(far, far)).toEqual(['tooFar']);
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
    const rig = board().b.objects.find((o) => B.objects[o.def]!.onHull)!;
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
