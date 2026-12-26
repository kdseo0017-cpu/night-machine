/** Turrets aimed by hand, as the mouse does it [director 2026-12-25]: whom a click picks, whom it orders, and who else could be meant. */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sameKind } from '../sim/battle/byHand';
import { eyes, objectDef } from '../sim/battle/derive';
import { allEyes } from '../sim/battle/eyes';
import { nearestTarget } from '../sim/battle/guns';
import { otterFloor } from '../sim/battle/placement';
import { removeBuilding } from '../sim/map/edit';
import type { Monster } from '../sim/battle/types';
import { monsterAt } from './aim';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { Session } from './session';
import { fieldTiles, signsOf } from './signs';
import { thingCard } from './thingCard';
import { tileHtml } from './tileNote';
import './testHouse';

beforeAll(() => setLang('en'));

/** The page's clock: a click a second, unless a test says that two belong together. */
let now = 0;
beforeEach(() => {
  now = 10_000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
});

/** The big raid with two flame turrets, the lever down, and monsters that stand where the test wants them. */
function setup(lever = true) {
  const session = new Session({ seed: 8, start: 'bigRaid' });
  const refused: string[] = [];
  const controls = new Controls((reason) => refused.push(reason), () => {}, (reason) => refused.push(reason));
  const board = session.board();
  const { b, d, map } = board;
  const at = (x: number, y: number): number => (b.deck.y + y) * d.width + b.deck.x + x;
  // However many the start has: here one stands on the corner at the top left and one across from it.
  for (const key of Object.keys(map.mount)) if (map.mount[key]!.def === 'flame' && ![at(0, 0), at(8, 8)].includes(Number(key))) removeBuilding(map, null, Number(key), 'mount');
  for (let i = 0; i < 3000 && !b.raid; i++) session.frame(1 / 30);
  const step = (): void => {
    for (const e of session.frame(1 / 30)) if (e.type === 'command.rejected') refused.push(`sim: ${e.reason}`);
    controls.follow(session.board());
  };
  if (lever) session.send({ type: 'lever.set', down: true });
  step();
  const place = (m: Monster, x: number, y: number): Monster => Object.assign(m, { x: b.deck.x + x, y: b.deck.y + y, toX: b.deck.x + x, toY: b.deck.y + y, wake: 1e9 });
  const kind = sameKind(board, Number(Object.keys(map.mount).find((key) => map.mount[key]!.def === 'flame')));
  // The first stands on the corner at the top left, the other across from it.
  const [flame, across] = kind as [number, number];
  const gun = Number(Object.keys(map.mount).find((key) => map.mount[key]!.def === 'turret'));
  const [near, far, away] = b.monsters as [Monster, Monster, Monster];
  b.monsters.forEach((m, i) => place(m, -30 - (i % 8), i));
  place(near, -2, -2);
  place(far, 1, -5);
  place(away, 12, 10);
  step();
  const middle = (tile: number): [number, number] => [(tile % d.width) + 0.5, Math.floor(tile / d.width) + 0.5];
  const over = (what: Monster | number): number => {
    controls.monster = typeof what === 'number' ? -1 : what.id;
    return (controls.hover = typeof what === 'number' ? what : what.y * d.width + what.x);
  };
  const left = (tile: number, after = 1000): void => {
    now += after;
    over(tile);
    controls.use(session, ...middle(tile), []);
    step();
  };
  /** As the page does it: orders at the press, everything else when the button comes up. */
  const right = (what: Monster | number, after = 1000): 'sent' | 'order' | 'back' => {
    now += after;
    over(what);
    const did = controls.send(session) ? 'sent' : controls.putAway() ? 'back' : controls.order(session) ? 'order' : 'back';
    step();
    return did;
  };
  const orders = (): Record<string, number> => ({ ...b.byHand });
  return { session, controls, board, refused, step, at, flame, across, gun, near, far, away, left, right, over, orders };
}

describe('a flame turret is picked', () => {
  it('shows its field, and a right click on a monster sends it there until the same click or the ground takes it back', () => {
    const { session, controls, board, left, right, flame, near, far, at, orders, refused } = setup();
    left(flame);
    expect([controls.inspected, signsOf(board, controls).fire]).toEqual([flame, { def: 'flame', tile: flame }]);
    expect(right(far)).toBe('sent');
    expect(orders()).toEqual({ [flame]: far.id });
    right(near);
    expect(orders()).toEqual({ [flame]: near.id });
    right(near);
    expect(orders()).toEqual({});
    right(far);
    // Bare ground takes it back, and the window stays; the next click is one step back as ever.
    expect(right(at(-6, 4))).toBe('order');
    expect([orders(), controls.inspected]).toEqual([{}, flame]);
    expect(right(at(-6, 4))).toBe('back');
    expect(session.board().b.byHand).toBeUndefined();
    expect(refused).toEqual([]);
  });

  it('takes the order while the game is paused', () => {
    const { session, left, right, flame, far, orders } = setup();
    left(flame);
    session.paused = true;
    right(far);
    expect(orders()).toEqual({ [flame]: far.id });
  });

  it('clicks that hammer on a monster are one order', () => {
    const { left, right, flame, far, orders } = setup();
    left(flame);
    right(far);
    for (let i = 0; i < 5; i++) expect(right(far, 150)).toBe('sent');
    expect(orders()).toEqual({ [flame]: far.id });
  });

  it('says why not, in the line of the screen: out of range, or the lever is up', () => {
    const a = setup();
    a.left(a.flame);
    expect(a.right(a.away)).toBe('sent');
    expect([a.refused, a.orders()]).toEqual([['outOfRange'], {}]);
    const b = setup(false);
    b.left(b.flame);
    b.right(b.near);
    expect([b.refused, b.controls.inspected]).toEqual([['leverUp'], b.flame]);
  });

  it('a turret that the config does not allow orders nothing', () => {
    const { controls, board, left, right, gun, near, orders } = setup();
    const { weapons } = board.cfg;
    const kind = weapons.turret!;
    try {
      weapons.turret = { ...kind, byHand: false };
      left(gun);
      expect([controls.guns(board), right(near), orders()]).toEqual([[], 'back', {}]);
    } finally {
      weapons.turret = kind;
    }
  });

  it('a basic turret takes the order just as well, and a double click leaves the other kinds alone', () => {
    const { controls, board, left, right, gun, near, orders, refused } = setup();
    left(gun);
    left(gun, 150);
    const { mount } = board.map;
    expect(controls.guns(board)).toEqual(Object.keys(mount).filter((key) => mount[key]!.def === 'turret').map(Number));
    expect(right(near)).toBe('sent');
    expect([new Set(Object.values(orders())), Object.keys(orders()).every((key) => mount[key]!.def === 'turret'), refused]).toEqual([new Set([near.id]), true, []]);
    // Bullets sweep no ground.
    expect(signsOf(board, controls).aim!.tiles).toEqual([]);
  });
});

describe('a double click', () => {
  it('picks all turrets of that kind, and one right click sends those that can', () => {
    const { controls, board, left, right, flame, across, near, away, at, orders, refused } = setup();
    left(flame);
    left(flame, 150);
    expect([controls.inspected, controls.guns(board)]).toEqual([flame, [flame, across]]);
    expect(signsOf(board, controls).fire).toEqual({ def: 'flame', tile: flame, more: [across] });
    right(near);
    expect(orders()).toEqual({ [flame]: near.id });
    right(away);
    expect(orders()).toEqual({ [flame]: near.id, [across]: away.id });
    expect(signsOf(board, controls).aim!.rings.filter((r) => r.sent).map((r) => r.monster)).toEqual([near.id, away.id]);
    right(at(-6, 4));
    expect([orders(), refused]).toEqual([{}, []]);
  });

  it('holds for a third click in the same breath; a single one on any of them later picks that one alone', () => {
    const { controls, board, left, flame, across } = setup();
    for (const after of [1000, 150, 150]) left(flame, after);
    expect(controls.guns(board)).toEqual([flame, across]);
    left(across);
    expect([controls.guns(board), controls.every]).toEqual([[across], false]);
    // The next one takes the wall under it (parts.test.ts).
    left(across);
    expect([controls.inspected, controls.under(board), controls.guns(board)]).toEqual([across, true, []]);
  });
});

describe('an armed otter that was chosen before the turret', () => {
  it('has nothing to do with it any more: the right button is for the turret alone', () => {
    const { session, controls, board, left, right, flame, far, at, orders, refused } = setup();
    const o = board.b.otters.find((x) => !x.down)!;
    controls.choose(session, o.id);
    left(flame);
    expect([controls.selected, controls.sent(board), controls.guns(board)]).toEqual([-1, -1, [flame]]);
    expect(right(far)).toBe('sent');
    expect([orders(), o.order]).toEqual([{ [flame]: far.id }, -1]);
    const floor = [...board.d.deck.keys()].find((x) => otterFloor(board, x, 'ordered') && board.d.objectOn[x] === -1 && !board.map.base[String(x)])!;
    expect(right(floor)).toBe('order');
    expect([orders(), o.order]).toEqual([{}, -1]);
    expect(right(at(-6, 4))).toBe('back');
    expect(refused).toEqual([]);
  });

  it('still chosen, a right click on a monster means what it meant', () => {
    const { session, controls, board, right, far, orders, refused } = setup();
    controls.choose(session, board.b.otters.find((x) => !x.down)!.id);
    expect(right(far)).toBe('sent');
    expect([orders(), refused]).toEqual([{}, ['notFloor']]);
  });
});

describe('what is drawn and said', () => {
  it('the field is exactly what can be fired at, tile by tile, however inner walls cut it up', () => {
    const { session } = setup();
    const { map, d, b } = session.board();
    const wall = map.base[Object.keys(map.base).find((key) => !map.base[key]!.door && !map.base[key]!.wrecked)!]!;
    for (const [tile, on] of d.deck.entries()) {
      const [x, y] = [(tile % d.width) - b.deck.x, Math.floor(tile / d.width) - b.deck.y];
      if (on === 1 && !map.base[String(tile)] && d.objectOn[tile] === -1 && (x % 3 === 2 || y % 4 === 3) && (x + y) % 5 !== 0) map.base[String(tile)] = structuredClone(wall);
    }
    map.rev++;
    const board = session.board();
    const beside = (tile: number): number[] => [1, -1, d.width, -d.width].map((by) => tile + by);
    const guns = [...Object.entries(map.mount).map(([key, m]): [string, number] => [m.def, Number(key)]), ...b.objects.filter((o) => objectDef(board.cfg, o).firingStep).map((o): [string, number] => [o.def, o.tile])];
    expect(new Set(guns.map(([def]) => def))).toEqual(new Set(['turret', 'mortar', 'flame', 'firingStep']));
    const [monster] = b.monsters as [Monster];
    let lone = 0;
    for (const [def, gun] of guns) {
      const field = fieldTiles(board, def, [gun]);
      const weapon = board.cfg.weapons[def] ?? board.cfg.weapons[board.cfg.otter.weapon]!;
      const [x, y] = [gun % d.width, Math.floor(gun / d.width)];
      // Whoever fires is asked itself, about a monster on every tile around.
      const from = weapon.fire === 'arc' ? allEyes(board) : eyes(d, b, board.cfg, gun);
      const reach = Math.ceil(weapon.range) + 1;
      b.monsters = [monster];
      const hit = new Set<number>();
      for (let ty = y - reach; ty <= y + reach; ty++) for (let tx = x - reach; tx <= x + reach; tx++) {
        Object.assign(monster, { x: tx, y: ty });
        if (d.ground[ty * d.width + tx] === 1 && nearestTarget(board, x, y, weapon, from)) hit.add(ty * d.width + tx);
      }
      expect([def, gun, [...field].sort((p, q) => p - q)]).toEqual([def, gun, [...hit].sort((p, q) => p - q)]);
      lone += [...field].filter((tile) => !beside(tile).some((t) => field.has(t))).length;
    }
    expect(lone).toBeGreaterThan(0);
  });

  it('the cone lies toward the monster under the mouse, else toward the one it is sent to, and nowhere without either', () => {
    const { controls, board, left, right, over, flame, near, far, at } = setup();
    left(flame);
    const cone = (): readonly number[] => signsOf(board, controls).aim!.tiles;
    expect(cone()).toEqual([]);
    over(near);
    expect(cone()).toContain(near.y * board.d.width + near.x);
    expect(signsOf(board, controls).aim!.rings).toEqual([{ monster: near.id, sent: false }]);
    right(far);
    over(at(-6, 4));
    expect(cone()).toContain(far.y * board.d.width + far.x);
    expect(signsOf(board, controls).aim!.rings).toEqual([{ monster: far.id, sent: true }]);
  });

  it('beside the mouse stands what the click does; the card says how, and how many are picked', () => {
    const { session, controls, board, left, right, over, flame, near, away, at } = setup();
    left(flame);
    over(near);
    expect(tileHtml(session, board, controls)).toContain(t('turret.send'));
    right(near);
    expect(tileHtml(session, board, controls)).toContain(t('turret.let'));
    over(away);
    expect(tileHtml(session, board, controls)).toContain(t('reason.outOfRange'));
    over(at(-6, 4));
    expect(tileHtml(session, board, controls)).not.toContain(t('turret.let'));
    expect(thingCard(session, board, flame)).toContain(t('turret.byHand'));
    expect(thingCard(session, board, flame, false, 2)).toContain('×2');
  });

  it('the mouse means the nearest monster, and none that is far from it', () => {
    const all = new Map([[3, { x: 5, y: 5 }], [4, { x: 5.6, y: 5 }]]);
    expect([monsterAt(all, 5.1, 5), monsterAt(all, 5.5, 5.2), monsterAt(all, 8, 5)]).toEqual([3, 4, -1]);
  });
});
