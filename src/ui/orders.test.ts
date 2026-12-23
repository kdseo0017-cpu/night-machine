/** Orders with the mouse on what is broken, and by hand (docs/DECISIONS.md, 2026-12-23, addendum 14). */
import { beforeAll, describe, expect, it } from 'vitest';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { Session } from './session';
import { panelHtml } from './words';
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
