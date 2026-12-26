/** A turret and the wall under it are chosen one after the other, and each card has its own buttons and plans [director 2026-12-26]. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { GameCommand } from '../sim/types';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { Session } from './session';
import { signsOf } from './signs';
import { thingCard, thingGizmos } from './thingCard';
import { tileHtml } from './tileNote';
import './testHouse';

beforeAll(() => setLang('en'));

/** Longer than a double click, in milliseconds. */
const CALM = 400;

function setup() {
  const session = new Session({ seed: 1, start: 'beginning' });
  const refused: string[] = [];
  const controls = new Controls((reason) => refused.push(reason), () => {});
  const board = () => session.board();
  const { map } = session.world.state;
  board().b.research.done = Object.keys(board().cfg.research);
  session.paused = true;
  const { d, b } = board();
  const at = (x: number, y: number): number => (b.deck.y + y) * d.width + b.deck.x + x;
  const step = (n = 1): void => {
    for (let i = 0; i < n; i++) for (const e of session.frame(1 / 30)) if (e.type === 'command.rejected') refused.push(e.reason);
    controls.follow(board());
  };
  const send = (...commands: GameCommand[]): void => {
    for (const c of commands) session.send(c);
    step();
  };
  let now = 0;
  const click = (tile: number, after = CALM): void => {
    now += after;
    controls.hover = tile;
    controls.use(session, (tile % d.width) + 0.5, Math.floor(tile / d.width) + 0.5, [], now);
    step();
  };
  /** What the open card is about, and its buttons. */
  const card = (): string => thingCard(session, board(), controls.inspected, false, [], controls.under(board()));
  const buttons = (): string[] => thingGizmos(board(), controls.inspected, controls.liftable(board(), controls.inspected) !== null, controls.under(board())).map((g) => g.name).sort();
  const words = (...keys: string[]): string[] => keys.map((k) => t(k)).sort();
  return { session, controls, board, map, at, step, send, click, card, buttons, words, refused };
}

type Setup = ReturnType<typeof setup>;
const [MOVE, DEMOLISH, MORE, REPAIR] = ['tool.move', 'tool.demolish', 'tool.another', 'tool.repair'] as const;
/** The buttons of the turret on a tile, then of its wall. */
const both = (s: Setup, tile: number): [string[], string[]] => {
  s.controls.reset();
  s.click(tile, 10_000);
  expect([s.controls.inspected, s.controls.under(s.board())]).toEqual([tile, false]);
  const top = s.buttons();
  s.click(tile);
  expect([s.controls.inspected, s.controls.under(s.board())]).toEqual([tile, true]);
  const under = s.buttons();
  return [top, under];
};

describe('clicks on a turret', () => {
  it.each(['turret', 'mortar', 'flame'])('take the %s, its wall and it again, standing or fallen', (def) => {
    for (const wrecked of [false, true]) {
      const s = setup();
      const tile = s.at(8, 0);
      s.map.mount[String(tile)] = { def, wrecked, door: null };
      s.map.rev++;
      const { controls, board } = s;
      for (const under of [false, true, false, true]) {
        controls.hover = tile;
        const next = under ? 'wall' : def;
        expect(tileHtml(s.session, board(), controls)).toContain(t('tip.next', { name: t(`thing.${next}`) }));
        s.click(tile);
        expect([controls.inspected, controls.under(board())]).toEqual([tile, under]);
        expect(s.card()).toContain(`<b class="title">${t(`thing.${next}`)}</b>`);
        // The field of fire belongs to the turret, the outline of the wall to the wall.
        expect([signsOf(board(), controls).fire !== null, signsOf(board(), controls).wall]).toEqual([!under && !wrecked, under]);
      }
    }
  });

  it('a calm second click is never the double one, a quick one is', () => {
    const s = setup();
    const [tile] = Object.keys(s.map.mount).map(Number);
    for (const [after, all] of [[350, false], [CALM, false], [349, true], [120, true]] as const) {
      s.controls.reset();
      s.click(tile!, 10_000);
      s.click(tile!, after);
      expect([after, s.controls.every, s.controls.under(s.board())]).toEqual([after, all && s.board().cfg.weapons[s.map.mount[String(tile)]!.def]!.byHand === true, !all]);
    }
  });

  it('a wall without a turret opens and closes as before, and says nothing of a next one', () => {
    const s = setup();
    const tile = s.at(4, 0);
    s.click(tile);
    expect([s.controls.inspected, s.controls.nextPart(s.session)]).toEqual([tile, null]);
    s.click(tile);
    expect(s.controls.inspected).toBe(-1);
  });

  it('the card of a turret closes when that is gone, that of the wall stays', () => {
    for (const under of [false, true]) {
      const s = setup();
      const tile = s.at(8, 0);
      s.click(tile);
      if (under) s.click(tile);
      delete s.map.mount[String(tile)];
      s.map.rev++;
      s.step();
      expect(s.controls.inspected).toBe(under ? tile : -1);
    }
  });
});

describe('the buttons on the two cards', () => {
  it('with nothing planned: the turret has its own, the wall the way to the next step', () => {
    const s = setup();
    const tile = s.at(8, 0);
    expect(both(s, tile)).toEqual([s.words(MOVE, DEMOLISH, MORE), s.words(MORE)]);
    expect(s.card()).toContain(t('wall.raise'));
    expect(s.card()).toContain(t('thing.health'));
  });

  it('while the wall is raised the turret has all of its own, and tells nothing of it', () => {
    const s = setup();
    const tile = s.at(8, 0);
    s.send({ type: 'build.place', def: 'boundWall', tile, turned: false });
    expect(both(s, tile)).toEqual([s.words(MOVE, DEMOLISH, MORE), s.words('cancel.upgrade', MORE)]);
    expect(s.card()).toContain(t('plan.upgrade'));
    s.click(tile);
    expect(s.card()).not.toContain(t('plan.upgrade'));
    // The tool for taking down means the turret too.
    s.controls.take({ kind: 'demolish' });
    s.click(tile);
    expect(s.board().b.jobs.map((j) => `${j.kind} ${j.layer}`)).toEqual(['build base', 'demolish mount']);
  });

  it('a plan to move the turret or to take it down leaves the card of the wall alone', () => {
    for (const [order, cancel] of [['move', 'cancel.move'], ['demolish', 'cancel.demolish']] as const) {
      const s = setup();
      const tile = s.at(8, 0);
      s.send(order === 'move' ? { type: 'mount.move', from: tile, to: s.at(4, 0) } : { type: 'demolish.order', tile });
      expect(both(s, tile)).toEqual([s.words(cancel, MORE), s.words(MORE)]);
      expect(s.card()).toContain(t('wall.raise'));
      s.send({ type: 'build.place', def: 'boundWall', tile, turned: false });
      expect([s.refused, both(s, tile)]).toEqual([[], [s.words(cancel, MORE), s.words('cancel.upgrade', MORE)]]);
    }
  });

  it('dents of the wall are told and called off on its own card', () => {
    const s = setup();
    const tile = s.at(8, 0);
    s.board().b.damage[String(tile)] = 20;
    s.session.paused = false;
    s.step(3);
    s.session.paused = true;
    expect(s.board().b.jobs.map((j) => `${j.kind} ${j.layer}`)).toEqual(['repair base']);
    expect(both(s, tile)).toEqual([s.words(MOVE, DEMOLISH, MORE), s.words('cancel.repair', MORE)]);
    s.send({ type: 'job.cancel', job: s.board().b.jobs[0]!.id });
    expect(both(s, tile)).toEqual([s.words(MOVE, DEMOLISH, MORE), s.words(REPAIR, MORE)]);
  });

  it('a fallen turret on a sound wall, and both fallen: each is mended from its own card', () => {
    const s = setup();
    const tile = s.at(8, 0);
    s.send({ type: 'rebuild.set', on: false });
    s.map.mount[String(tile)]!.wrecked = true;
    s.map.rev++;
    expect(both(s, tile)).toEqual([s.words(DEMOLISH, REPAIR, MORE), s.words(MORE)]);
    s.map.base[String(tile)]!.wrecked = true;
    s.map.rev++;
    expect(both(s, tile)).toEqual([s.words(DEMOLISH, REPAIR, MORE), s.words(REPAIR, MORE)]);
    s.send({ type: 'repair.order', tile, part: 'base' });
    expect(both(s, tile)).toEqual([s.words(DEMOLISH, REPAIR, MORE), s.words('cancel.repair', MORE)]);
    s.send({ type: 'repair.order', tile, part: 'mount' });
    expect(both(s, tile)[0]).toEqual(s.words('cancel.repair', DEMOLISH, MORE));
    expect(s.refused).toEqual([]);
  });

  it('a planned turret, over a wreck or on a bare wall, is chosen before the wall it is to stand on', () => {
    for (const wreck of [false, true]) {
      const s = setup();
      const tile = wreck ? s.at(8, 0) : s.at(4, 0);
      s.send({ type: 'rebuild.set', on: false });
      if (wreck) {
        s.map.mount[String(tile)]!.wrecked = true;
        s.map.rev++;
      }
      s.send({ type: 'build.place', def: 'mortar', tile, turned: false });
      expect([s.refused, both(s, tile)]).toEqual([[], [s.words('cancel.build', MORE), s.words(MORE)]]);
      expect(s.card()).toContain(t('thing.wall'));
    }
  });

  it('a door has no turret and keeps its one card', () => {
    const s = setup();
    const tile = Object.keys(s.map.base).map(Number).find((x) => s.map.base[String(x)]!.door)!;
    s.click(tile);
    expect(s.buttons()).toEqual(s.words('door.lock', MORE));
    expect(s.controls.nextPart(s.session)).toBe(null);
    s.send({ type: 'build.place', def: 'boundDoor', tile, turned: false });
    expect(s.buttons()).toEqual(s.words('door.lock', 'cancel.upgrade', MORE));
  });
});
