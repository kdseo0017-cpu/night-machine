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
  it('is red and says what stands there; a click takes nothing down, and a line passes it over', () => {
    const { session, controls, board, step, refused } = setup();
    session.paused = true;
    const b = session.world.state.battle!;
    const { width } = board().d;
    const middle = (tile: number): [number, number] => [(tile % width) + 0.5, Math.floor(tile / width) + 0.5];
    controls.take({ kind: 'build', def: 'freezerRack', turned: false });
    const verdict = (tile: number): string | null => ((controls.hover = tile), controls.preview(board())!.problem);
    const racks = b.objects.filter((o) => o.def === 'materialRack').map((o) => o.tile);
    const stands = [...board().d.deck.keys()].filter((x) => racks.includes(x));
    // A free tile, a rack in the middle of the line, and a free tile again.
    const row = racks.flatMap((x) => [[x - 1, 1], [x - width, width], [x + 1, -1], [x + width, -width]] as const).map(([from, by]) => ({ from, by })).find(({ from, by }) => verdict(from) === null && (racks.includes(from + 2 * by) || verdict(from + 2 * by) === null))!;
    const [first, rack] = [row.from, row.from + row.by];
    expect(stands).toContain(rack);
    expect(verdict(rack)).toBe('stands:materialRack');
    controls.use(session, ...middle(rack));
    step(2);
    expect([refused, board().b.jobs]).toEqual([['stands:materialRack'], []]);
    verdict(first);
    controls.startStroke(...middle(first));
    controls.use(session, ...middle(first));
    controls.paint(session, ...middle(rack + row.by));
    controls.endStroke();
    step(2);
    const { jobs } = board().b;
    expect(jobs.every((j) => j.kind === 'build' && j.def === 'freezerRack')).toBe(true);
    expect(jobs.map((j) => j.tile)).toContain(first);
    expect(jobs.map((j) => j.tile)).not.toContain(rack);
    expect(refused).toHaveLength(1);
  });
});
