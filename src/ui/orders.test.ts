/** Orders with the mouse on what is broken, and by hand (docs/DECISIONS.md, 2026-12-23, addendum 14). */
import { beforeAll, describe, expect, it } from 'vitest';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { cropProblem } from '../sim/battle/placement';
import { Session } from './session';
import { signsOf } from './signs';
import { panelHtml } from './thingCard';
import './testHouse';

beforeAll(() => setLang('en'));

const setup = () => {
  const session = new Session({ seed: 1, start: 'beginning' });
  session.paused = false;
  const refused: string[] = [];
  const controls = new Controls((reason) => refused.push(reason), () => undefined);
  const board = () => session.board();
  const { map } = session.world.state;
  const at = (x: number, y: number): number => (board().b.deck.y + y) * map.width + board().b.deck.x + x;
  const step = (n = 1): void => {
    for (let i = 0; i < n; i++) session.frame(1 / 30);
  };
  return { session, controls, board, at, step, refused };
};

describe('the demolish tool', () => {
  it('clears a wreck although it is to be raised again', () => {
    const { session, controls, board, step } = setup();
    const corner = Object.keys(board().map.mount).map(Number)[0]!;
    session.send({ type: 'debug.wreck', tile: corner });
    step(2);
    expect(board().b.jobs.some((j) => j.kind === 'repair' && j.layer === 'mount' && j.tile === corner)).toBe(true);
    controls.take({ kind: 'demolish' });
    controls.hover = corner;
    controls.use(session, corner % board().d.width, Math.floor(corner / board().d.width));
    step(2);
    expect(board().b.jobs.some((j) => j.kind === 'demolish' && j.layer === 'mount' && j.tile === corner)).toBe(true);
    // The wall under it is still raised.
    expect(board().b.jobs.some((j) => j.kind === 'repair' && j.layer === 'base' && j.tile === corner)).toBe(true);
  });

  it('is offered in the window of the wreck too', () => {
    const { session, board, step } = setup();
    const corner = Object.keys(board().map.mount).map(Number)[0]!;
    session.send({ type: 'debug.wreck', tile: corner });
    step(2);
    const html = panelHtml(session, board(), corner, false);
    expect(html).toContain('demolish.order');
    expect(html).toContain('job.cancel');
    expect(html).toContain(t('thing.wrecked'));
    expect(t('thing.wrecked')).toBe('Wrecked.');
  });
});

describe('a tool held over a plan', () => {
  it('may go there; drawn over plans it takes their place, and what is there already stays out of the stroke', () => {
    const { session, controls, board, at, step, refused } = setup();
    // Nothing moves while the game is paused, and the orders come through all the same.
    session.paused = true;
    const { width } = board().d;
    const crops = [...board().d.deck.keys()].filter((x) => cropProblem(board(), 'mushroom', x) === null && (board().d.objectOn[x] ?? -1) < 0 && !board().b.crops[String(x)] && !board().map.base[String(x)]);
    const [a, b] = [crops.find((x) => crops.includes(x + 1))!, crops.find((x) => crops.includes(x + 1))! + 1];
    session.send({ type: 'build.place', def: 'wall', tile: at(5, 6), turned: false });
    step(2);
    session.send({ type: 'build.place', def: 'materialRack', tile: a, turned: false });
    step(2);
    session.send({ type: 'crop.mark', tiles: [b], def: 'mushroom', more: true });
    step(2);
    const plans = (): string[] => board().b.jobs.map((j) => `${j.def} ${j.tile}`).sort();
    const before = plans();
    controls.take({ kind: 'build', def: 'materialRack', turned: false });
    const [y, x] = [Math.floor(a / width), a % width];
    controls.hover = a;
    expect(controls.preview(board())).toMatchObject({ problem: null, same: true });
    controls.hover = b;
    expect(controls.preview(board())).toMatchObject({ problem: null, same: false });
    controls.hover = a;
    controls.startStroke(x + 0.5, y + 0.5);
    controls.use(session, x + 0.5, y + 0.5);
    controls.hover = b;
    controls.paint(session, x + 1.5, y + 0.5);
    controls.endStroke();
    step(2);
    expect([plans(), refused]).toEqual([before.map((p) => (p === `mushroom ${b}` ? `materialRack ${b}` : p)).sort(), []]);
    // The stroke was the one tile: what had been placed before it stays.
    session.send({ type: 'order.undo' });
    step(2);
    expect(plans()).toEqual(before);
  });
});

describe('the other mouse button on a plan', () => {
  for (const how of ['asleep', 'cure', 'down'] as const) {
    it(`with an otter selected that is ${how}, refuses and leaves the plan`, () => {
      const { session, controls, board, at, step, refused } = setup();
      const tile = at(5, 6);
      session.send({ type: 'build.place', def: 'wall', tile, turned: false });
      step(2);
      const plans = board().b.jobs.length;
      expect(plans).toBeGreaterThan(0);
      const o = session.world.state.battle!.otters[0]!;
      if (how === 'asleep') o.asleep = true;
      else if (how === 'cure') o.activity = 'cure';
      else o.down = true;
      controls.selected = o.id;
      controls.hover = board().b.jobs[0]!.tile;
      expect(controls.order(session) || controls.callOff(session)).toBe(true);
      expect(refused).toEqual([how === 'down' ? 'otterDown' : 'otterRests']);
      expect(board().b.jobs).toHaveLength(plans);
    });
  }
});

describe('firing steps along two walls', () => {
  it('fill the inside corner between them', () => {
    const { session, controls, board, at, step } = setup();
    const b = session.world.state.battle!;
    // Bare floor along both walls.
    b.objects = b.objects.filter((o) => board().cfg.objects[o.def]?.needed);
    b.objectsRev++;
    b.crops = {};
    b.stock = {};
    controls.take({ kind: 'build', def: 'firingStep', turned: false });
    const { width } = board().d;
    const middle = (tile: number): [number, number] => [(tile % width) + 0.5, Math.floor(tile / width) + 0.5];
    controls.hover = at(6, 8);
    controls.use(session, ...middle(at(6, 8)));
    controls.paint(session, ...middle(at(8, 8)));
    controls.paint(session, ...middle(at(8, 4)));
    step(2);
    const planned = board().b.jobs.filter((j) => j.def === 'firingStep').map((j) => j.tile);
    expect(planned).toContain(at(7, 7));
    expect(planned).toContain(at(6, 7));
    for (const y of [4, 5, 6]) expect(planned).toContain(at(7, y));
  });
});

describe('something new held over what stands', () => {
  it('shows what would go, takes its place with one click, and a line takes only more of the same', () => {
    const { session, controls, board, step, refused } = setup();
    session.paused = true;
    const b = session.world.state.battle!;
    const { width } = board().d;
    const stands = (tile: number): string => { const o = b.objects.find((x) => x.id === board().d.objectOn[tile]); return o ? o.def : ''; };
    const row = [...board().d.deck.keys()].find((x) => stands(x) === 'materialRack' && stands(x + 1) === 'materialRack')!;
    const other = b.objects.find((o) => board().cfg.objects[o.def]!.buildable && o.def !== 'materialRack' && !board().cfg.objects[o.def]!.needed && !board().cfg.objects[o.def]!.onHull)!;
    const middle = (tile: number): [number, number] => [(tile % width) + 0.5, Math.floor(tile / width) + 0.5];
    controls.take({ kind: 'build', def: 'freezerRack', turned: false });
    controls.hover = row;
    expect(controls.preview(board())).toMatchObject({ problem: null, same: false, down: [{ def: 'materialRack', tile: row }] });
    expect(signsOf(board(), controls).leaving).toEqual([[row]]);
    controls.startStroke(...middle(row));
    controls.use(session, ...middle(row));
    controls.paint(session, ...middle(row + 1));
    step(2);
    const plans = (): string[] => board().b.jobs.map((j) => `${j.kind} ${j.def} ${j.tile}`).sort();
    const both = [row, row + 1].flatMap((t) => [`build freezerRack ${t}`, `demolish materialRack ${t}`]).sort();
    expect(plans()).toEqual(both);
    // It goes on over something of another kind, and leaves that alone.
    controls.paint(session, ...middle(other.tile));
    step(2);
    expect(plans().filter((x) => x.startsWith('demolish') && !x.includes('materialRack'))).toEqual([]);
    controls.endStroke();
    session.send({ type: 'order.undo' });
    step(2);
    expect([plans(), refused]).toEqual([[], []]);
  });
});
