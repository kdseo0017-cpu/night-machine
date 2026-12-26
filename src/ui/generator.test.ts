/** The generator's window, taking down rows of walls, and research rooms on the screen (docs/DECISIONS.md, 2026-12-22; 2026-12-24, addenda 20, 21, 24 and 30). */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { placeBuilding } from '../sim/map/edit';
import { Controls } from './controls';
import { upgradeHtml } from './generator';
import { setLang, t } from './i18n';
import { offered } from '../sim/battle/research';
import { researchHtml, treeOf } from './research';
import { Session } from './session';
import { Show, STROKES, surge } from './show';
import { panelHtml } from './thingCard';
import './testHouse';

const B = battleConfig.battle;
const next = B.growth.tiers[1]!;
beforeAll(() => setLang('en'));

const setup = () => {
  const session = new Session({ seed: 1, start: 'beginning' });
  session.paused = false;
  const controls = new Controls(() => undefined, () => undefined);
  const board = () => session.board();
  const { map } = session.world.state;
  const at = (x: number, y: number): number => (board().b.deck.y + y) * map.width + board().b.deck.x + x;
  const step = (n = 2): void => {
    for (let i = 0; i < n; i++) session.frame(1 / 30);
  };
  return { session, controls, board, at, step, heart: () => panelHtml(session, board(), at(4, 4), false) };
};

describe('the window of the generator', () => {
  it('names the project while it is not found out, and its button waits', () => {
    const { board, heart } = setup();
    board().b.research.done = [];
    expect(heart()).toContain(t(`project.${next.needs}`));
    expect(upgradeHtml(board())).toMatch(/<button[^>]* disabled/);
    expect(upgradeHtml(board())).not.toContain('class="short"');
  });

  it('has one button with the goods, marks those that are short, and can always be pressed', () => {
    const { board, heart } = setup();
    const html = upgradeHtml(board());
    expect(heart()).toContain(html);
    expect(html).not.toContain('disabled');
    for (const n of Object.values(next.cost)) expect(html).toContain(String(n));
    expect(html).toContain('class="short"');
    const rack = board().b.objects.find((o) => B.objects[o.def]!.rackVolume > 0)!;
    board().b.stock[String(rack.tile)] = { ...next.cost };
    expect(upgradeHtml(board())).not.toContain('class="short"');
  });

  it('once it is ordered it shows the plan and the way to call it off, and at the highest tier nothing', () => {
    const { session, board, heart, step } = setup();
    session.send({ type: 'generator.upgrade' });
    step();
    expect(upgradeHtml(board())).toBe('');
    expect(heart()).toContain(t('plan.upgrade'));
    expect(heart()).toContain(t('cancel.upgrade'));
    const job = board().b.jobs[0]!;
    session.send({ type: 'job.cancel', job: job.id });
    step();
    expect(heart()).toContain('generator.upgrade');
    board().b.tier = B.growth.tiers.length;
    expect(upgradeHtml(board())).toBe('');
  });

  it('its project is in the window of the bench, with the generator as its picture', () => {
    const { board } = setup();
    board().b.research.done = [];
    expect(researchHtml(board())).toContain(t(`project.${next.needs}`));
    expect(researchHtml(board())).toContain(t('thing.heart'));
  });
});

describe('dragging with the tool that takes down', () => {
  it('takes down the walls it crosses and nothing else, and is undone as one', () => {
    const { session, controls, board, at, step } = setup();
    for (const x of [4, 5, 6, 7]) expect(placeBuilding(board().map, session.sim.config, null, at(x, 6), x === 6 ? 'door' : 'wall').ok).toBe(true);
    session.sim.dropDerived(session.world);
    controls.take({ kind: 'demolish' });
    const { width } = board().d;
    const middle = (tile: number): [number, number] => [(tile % width) + 0.5, Math.floor(tile / width) + 0.5];
    controls.hover = at(4, 6);
    const wipe = controls.wipes(board(), false);
    expect(wipe).toMatchObject({ kind: '', layer: 'base', def: 'wall' });
    controls.startStroke(...middle(at(4, 6)));
    controls.startWiping(wipe!);
    controls.wipe(session, ...middle(at(7, 6)));
    controls.endStroke();
    step();
    expect(board().b.jobs.filter((j) => j.kind === 'demolish').map((j) => j.tile).sort()).toEqual([4, 5, 7].map((x) => at(x, 6)));
    session.send({ type: 'order.undo' });
    step();
    expect(board().b.jobs.filter((j) => j.kind === 'demolish')).toEqual([]);
  });
});

describe('the beams of the rigs', () => {
  it('each goes at the pace of its own ground', () => {
    const { board } = setup();
    const show = new Show(() => {}, () => {});
    const rig = board().b.objects.find((o) => B.objects[o.def]!.onHull)!;
    expect(show.strokes(rig.id)).toBe(0);
    expect(show.strokes(rig.id + 1)).toBe(0);
    // Nothing of it is a strobe: even over a field it is no more than one stroke a second.
    expect(STROKES * B.objects.rig!.device!.fieldPace).toBeLessThanOrEqual(1);
  });
});

describe('the moment it starts on a new tier', () => {
  it('its light falls once and rises once, and is itself again', () => {
    const steps = Array.from({ length: 300 }, (_, i) => surge(i / 60));
    const turns = steps.flatMap((v, i) => (i > 0 && v !== steps[i - 1] ? [Math.sign(v - steps[i - 1]!)] : [])).filter((s, i, all) => s !== all[i - 1]);
    expect(turns).toEqual([-1, 1, -1]);
    expect([surge(0), surge(1e9), surge(Infinity)]).toEqual([1, 1, 1]);
    expect(Math.min(...steps)).toBeLessThan(0.5);
    expect(Math.max(...steps)).toBeGreaterThan(1);
  });
});

describe('its light on the map', () => {
  it('dies down when it stops, holds in a pause, and comes back when it runs', () => {
    const { session, board } = setup();
    const show = new Show(() => {}, () => {});
    show.settle(session);
    show.update(session, 0);
    expect(show.surge).toBe(1);
    board().b.fuel.running = false;
    show.update(session, 0.5);
    expect(show.surge).toBeGreaterThan(0);
    expect(show.surge).toBeLessThan(1);
    const before = show.surge;
    session.paused = true;
    show.update(session, 5);
    expect(show.surge).toBe(before);
    session.paused = false;
    show.update(session, 5);
    expect(show.surge).toBe(0);
    expect(show.scene.source).toBe(0);
    // A game that is loaded with it stopped begins dark.
    const loaded = new Show(() => {}, () => {});
    loaded.settle(session);
    expect(loaded.surge).toBe(0);
    expect(loaded.scene.source).toBe(0);
    board().b.fuel.running = true;
    show.update(session, 5);
    expect(show.surge).toBe(1);
  });
});

describe('the tree of projects', () => {
  it('shows every project once, to the right of all that come before it, no two at one place', () => {
    const board = new Session({ seed: 1, start: 'beginning' }).board();
    const tree = treeOf(board);
    expect([...tree.keys()].sort()).toEqual(offered(board).sort());
    for (const [id, { column }] of tree) for (const x of board.cfg.research[id]!.after) expect(tree.get(x)!.column).toBeLessThan(column);
    expect(new Set([...tree.values()].map((x) => `${x.column} ${x.row}`)).size).toBe(tree.size);
  });
});
