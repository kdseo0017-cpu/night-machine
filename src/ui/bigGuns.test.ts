/** A gun that takes several tiles is one thing on the screen (docs/DECISIONS.md, 2026-12-26, addendum 49); each wall under it is one by itself. */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { createGameSim } from '../sim';
import { configWith, HOUSE } from '../sim/battle/testHelpers';
import type { GameCommand, GameEvent } from '../sim/types';
import { Controls, toolFor } from './controls';
import { setLang, t, TEXTS, why } from './i18n';
import { lockText, researchHtml } from './research';
import { boxesOn } from './look/pick';
import { Notes } from './notes';
import { turretHome, turretSpot, turretTiles } from './parts';
import { Session, SIMS } from './session';
import { signsOf } from './signs';
import { thingCard, thingGizmos } from './thingCard';
import { tileHtml } from './tileNote';

const GUN = 'autocannon';
const { w: WIDE, h: HIGH } = battleConfig.buildings[GUN]!;

beforeAll(() => {
  setLang('en');
  SIMS.beginning = createGameSim(configWith(HOUSE));
});

/** The outer wall is the row y = 0 of the deck; the block stands in the two rows below it at its west end, or further east. */
function setup(block: [number, number][] = [[1, 1]]) {
  const session = new Session({ seed: 1, start: 'beginning' });
  const refused: string[] = [];
  const controls = new Controls((reason) => refused.push(reason), () => {});
  const board = () => session.board();
  const { map, battle } = session.world.state;
  session.paused = true;
  const { d, b } = board();
  battle!.objects = battle!.objects.filter((o) => ['heart', 'gearRack'].includes(o.def));
  battle!.crops = {};
  battle!.research.done = Object.keys(board().cfg.research);
  d.objectsRev++;
  const at = (x: number, y: number): number => (b.deck.y + y) * d.width + b.deck.x + x;
  const all = (x: number, y: number): number[] => Array.from({ length: WIDE * HIGH }, (_, i) => at(x + (i % WIDE), y + Math.floor(i / WIDE)));
  for (const [x, y] of block) for (const tile of all(x, y)) map.base[String(tile)] = { def: 'wall', wrecked: false, door: null };
  map.rev++;
  const step = (): void => {
    for (const e of session.frame(1 / 30)) if (e.type === 'command.rejected') refused.push(e.reason);
    controls.follow(board());
  };
  const send = (...commands: GameCommand[]): void => {
    for (const c of commands) session.send(c);
    step();
  };
  let now = 0;
  const click = (tile: number, after = 400): void => {
    now += after;
    controls.hover = tile;
    controls.use(session, (tile % d.width) + 0.5, Math.floor(tile / d.width) + 0.5, [], now);
    step();
  };
  const put = (x: number, y: number, wrecked = false): number => {
    map.mount[String(at(x, y))] = { def: GUN, wrecked, door: null };
    map.rev++;
    return at(x, y);
  };
  const card = (): string => thingCard(session, board(), controls.inspected, false, [], controls.under(board()));
  const buttons = (): string[] => thingGizmos(board(), controls.inspected, controls.liftable(board(), controls.inspected) !== null, controls.under(board())).map((g) => g.name).sort();
  return { session, controls, board, map, at, all, send, click, put, card, buttons, refused };
}

describe('a gun that takes several tiles', () => {
  it('is on the build panel and in the window of the research bench, which name what it waits for', () => {
    const s = setup();
    const { needs } = battleConfig.battle.structures[GUN]!;
    const [first] = battleConfig.battle.research[needs]!.after;
    s.board().b.research.done = [];
    expect(lockText(s.board(), GUN)).toBe(t('about.needs', { project: t(`project.${needs}`) }));
    expect(researchHtml(s.board())).toContain(t('about.needs', { project: t(`project.${first}`) }));
    expect(researchHtml(s.board())).toContain(t(`project.${needs}`));
    s.board().b.research.done = [first!, needs];
    expect([lockText(s.board(), GUN), toolFor(s.board(), GUN)]).toEqual(['', { kind: 'build', def: GUN, turned: false }]);
    for (const lang of ['en', 'ko'] as const) for (const key of [`item.${GUN}`, `project.${needs}`, `item.${GUN}.about`]) expect([lang, key, key in TEXTS[lang]]).toEqual([lang, key, true]);
  });

  it('is told on the card of the workbench: so much steel of what it takes, and never more than there is room for', () => {
    const s = setup();
    const { device } = battleConfig.battle.objects.workbench!;
    const takes = device!.recipes![GUN]!.takes.steel!;
    const { b, d } = s.board();
    const holds: Record<string, number> = { steel: 90 };
    const shop = { ...b.objects[0]!, id: 90_000, def: 'workbench', tile: s.at(5, 5), turned: false, flipped: false, accepts: [], makes: 'component', progress: 0, holds, fresh: {}, on: true };
    b.stock = {};
    b.objects.push(shop);
    d.objectsRev++;
    s.map.rev++;
    s.session.paused = false;
    s.send({ type: 'target.set', item: 'component', way: 'count', amount: 0 }); // nobody has ordered any, as in a new game
    s.send({ type: 'target.set', item: GUN, way: 'count', amount: 1 });
    s.click(s.at(5, 5));
    expect(s.card()).toContain(`90/${takes}<`);
    // It names all that it lacks and how much is there, not only the first of it.
    const parts = battleConfig.battle.objects.workbench!.device!.recipes![GUN]!.takes.component!;
    const steel = `${t('item.steel')} 90/${takes}`;
    expect(s.card()).toContain(t('device.fewInput', { list: `${steel}, ${t('item.component')} 0/${parts}` }));
    shop.holds = { steel: 90, component: parts };
    s.send();
    expect(s.card()).toContain(t('device.fewInput', { list: steel }));
    shop.holds = { steel: 90 };
    s.send({ type: 'target.set', item: GUN, way: 'count', amount: 0 });
    expect(s.card()).toContain('90/90<');
    shop.holds = { steel: 10 };
    s.send();
    expect(s.card()).toContain(`10/${device!.takes!.room}<`);
  });

  it('is chosen on any of its tiles, then the wall below that very tile, then the gun again', () => {
    for (const wrecked of [false, true]) {
      const s = setup();
      const home = s.put(1, 1, wrecked);
      const { controls, board } = s;
      for (const tile of s.all(1, 1)) {
        controls.reset();
        for (const under of [false, true, false]) {
          controls.hover = tile;
          expect(tileHtml(s.session, board(), controls)).toContain(t('tip.next', { name: t(`thing.${under ? 'wall' : GUN}`) }));
          s.click(tile, 10_000);
          expect([controls.inspected, controls.under(board())]).toEqual([under ? tile : home, under]);
          const signs = signsOf(board(), controls);
          expect([[...signs.frame], signs.wall, signs.fire?.tile ?? -1]).toEqual([under ? [tile] : s.all(1, 1), under, under || wrecked ? -1 : home]);
          expect(s.card()).toContain(`<b class="title">${t(`thing.${under ? 'wall' : GUN}`)}</b>`);
        }
      }
    }
  });

  it('from one of its tiles to another a click takes the gun, not the next thing down', () => {
    const s = setup();
    const home = s.put(1, 1);
    const [first, , , last] = s.all(1, 1) as [number, number, number, number];
    s.click(first);
    // It is the same gun: the second click goes one further down there.
    s.click(last);
    expect([s.controls.inspected, s.controls.under(s.board())]).toEqual([last, true]);
    // The wall of another tile is another wall.
    s.click(first);
    expect([s.controls.inspected, s.controls.under(s.board())]).toEqual([home, false]);
  });

  it('a double click on any tile picks all of its kind', () => {
    const s = setup([[1, 1], [5, 1]]);
    const guns = [s.put(1, 1), s.put(5, 1)];
    const tile = s.all(5, 1).at(-1)!;
    s.click(tile);
    s.click(tile, 100);
    expect([s.controls.every, [...s.controls.guns(s.board())]]).toEqual([true, guns]);
  });

  it('goes onto a block with the mouse on any tile of it, and shows where', () => {
    const s = setup();
    s.controls.take({ kind: 'build', def: GUN, turned: false });
    for (const tile of s.all(1, 1)) {
      s.controls.hover = tile;
      expect(s.controls.preview(s.board())).toMatchObject({ tile: s.at(1, 1), tiles: s.all(1, 1), problem: null, same: false });
    }
    s.controls.hover = s.at(5, 5);
    expect(s.controls.preview(s.board())!.problem).toBe(`noBlock:${WIDE}x${HIGH}`);
    s.click(s.all(1, 1).at(-1)!);
    expect([s.refused, s.board().b.jobs.map((j) => [j.def, j.tile])]).toEqual([[], [[GUN, s.at(1, 1)]]]);
    // The plan is chosen like the gun, and its frame is as large.
    s.controls.reset();
    const tile = s.all(1, 1)[2]!;
    expect(turretHome(s.board(), tile)).toBe(s.at(1, 1));
    s.click(tile, 10_000);
    expect([s.controls.inspected, [...signsOf(s.board(), s.controls).frame]]).toEqual([s.at(1, 1), s.all(1, 1)]);
    expect(s.buttons()).toContain(t('cancel.build'));
  });

  it('turns inward on every side and corner of the hull, and says how large a block of walls it needs', () => {
    const s = setup([]);
    const { size } = s.board().b.deck;
    s.map.mount = {};
    s.controls.take({ kind: 'build', def: GUN, turned: false });
    const far = size - 1;
    const middle = 2;
    for (const [x, y] of [[0, 0], [middle, 0], [far, 0], [far, middle], [far, far], [middle, far], [0, far], [0, middle]] as const) {
      s.controls.hover = s.at(x, y);
      const { tile, tiles, problem } = s.controls.preview(s.board())!;
      expect([x, y, problem, tiles.includes(s.at(x, y))]).toEqual([x, y, `noBlock:${WIDE}x${HIGH}`, true]);
      expect([x, y, tiles.every((t) => s.board().d.deck[t] === 1)]).toEqual([x, y, true]);
      // With the walls that it lacks planned it may go there, with the mouse where it was.
      for (const t of tiles) if (!s.map.base[String(t)]) s.map.base[String(t)] = { def: 'wall', wrecked: false, door: null };
      s.map.rev++;
      expect([x, y, s.controls.preview(s.board())]).toEqual([x, y, expect.objectContaining({ tile, problem: null })]);
    }
    expect(why(`noBlock:${WIDE}x${HIGH}`)).toBe(t('reason.noBlock', { w: WIDE, h: HIGH }));
  });

  it('shows the place that has the most walls of its block', () => {
    const s = setup([]);
    for (const [x, y] of [[4, 4], [4, 5], [5, 5]] as const) s.map.base[String(s.at(x, y))] = { def: 'wall', wrecked: false, door: null };
    s.map.rev++;
    s.controls.take({ kind: 'build', def: GUN, turned: false });
    for (const [x, y] of [[4, 4], [5, 5], [4, 5]] as const) {
      s.controls.hover = s.at(x, y);
      expect(s.controls.preview(s.board())!.tile).toBe(s.at(4, 4));
    }
  });

  it('is carried by any tile to another block, or puts itself back', () => {
    const s = setup([[1, 1], [5, 1]]);
    const home = s.put(1, 1);
    const { controls } = s;
    s.click(s.all(1, 1)[3]!);
    expect(s.buttons()).toContain(t('tool.move'));
    controls.lift(s.board(), controls.inspected);
    expect(controls.tool).toMatchObject({ kind: 'carry', what: 'mount', from: home });
    controls.hover = s.all(1, 1)[1]!;
    expect(controls.preview(s.board())).toMatchObject({ tile: home, same: true });
    s.click(s.all(5, 1)[3]!);
    expect([s.refused, s.board().b.jobs.map((j) => [j.kind, j.from, j.tile])]).toEqual([[], [['move', home, s.at(5, 1)]]]);
    // At both ends it is told of.
    expect([s.all(1, 1).map((x) => turretHome(s.board(), x)), s.all(5, 1).map((x) => turretHome(s.board(), x))]).toEqual([s.all(1, 1).map(() => home), s.all(5, 1).map(() => s.at(5, 1))]);
  });

  it('is taken down and mended from any tile, and the wall below it is raised one by one', () => {
    const s = setup();
    const home = s.put(1, 1);
    const tile = s.all(1, 1)[3]!;
    s.click(tile);
    s.click(tile);
    expect(s.card()).toContain(t('wall.raise'));
    s.send({ type: 'build.place', def: 'boundWall', tile, turned: false });
    expect([s.refused, s.buttons()]).toEqual([[], expect.arrayContaining([t('cancel.upgrade')])]);
    s.controls.take({ kind: 'demolish' });
    s.click(tile);
    expect([s.refused, s.board().b.jobs.map((j) => `${j.kind} ${j.layer} ${j.tile}`)]).toEqual([[], [`build base ${tile}`, `demolish mount ${home}`]]);
    const w = setup();
    w.send({ type: 'rebuild.set', on: false });
    w.put(1, 1, true);
    w.click(w.all(1, 1)[2]!);
    expect(w.buttons()).toContain(t('tool.repair'));
    w.send({ type: 'repair.order', tile: w.controls.inspected, part: 'mount' });
    expect([w.refused, w.board().b.jobs.map((j) => [j.kind, j.tile])]).toEqual([[], [['repair', w.at(1, 1)]]]);
  });

  it('is counted among the fallen turrets by whichever of its walls fell', () => {
    const s = setup([[1, 1], [5, 1]]);
    s.put(1, 1, true);
    s.put(5, 1, true);
    const notes = new Notes();
    const fell = (tile: number): void => {
      s.map.base[String(tile)]!.wrecked = true;
      notes.hear({ type: 'structure.wrecked', tile, mount: GUN, tick: 1 } as GameEvent, s.board());
    };
    fell(s.all(1, 1)[3]!);
    fell(s.all(5, 1)[2]!);
    const said = notes.chips(s.session, s.board()).find((c) => c.id === 'turret')!;
    expect([said.text, said.tile]).toEqual([t('note.turrets', { n: 2 }), s.at(5, 1)]);
  });

  it('stands in the middle of its tiles, and the mouse meets it over every one', () => {
    const s = setup();
    const home = s.put(1, 1);
    const { width } = s.board().d;
    const [x, y] = [home % width, Math.floor(home / width)];
    expect([turretSpot(s.board(), home), turretTiles(s.board(), home)]).toEqual([{ x: x + WIDE / 2, y: y + HIGH / 2, size: Math.min(WIDE, HIGH) }, s.all(1, 1)]);
    // The wall and the gun on it; the gun has no gap in the middle of the block.
    for (const tile of s.all(1, 1)) {
      const [tx, ty] = [tile % width, Math.floor(tile / width)];
      const top = boxesOn(s.board(), tx, ty).at(-1)!;
      expect(top.x0 >= tx && top.x1 <= tx + 1 && top.z0 >= ty && top.z1 <= ty + 1).toBe(true);
      expect(tx === x ? top.x1 === tx + 1 : top.x0 === tx).toBe(true);
    }
  });
});
