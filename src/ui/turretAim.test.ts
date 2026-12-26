/** Turrets and otters aimed by hand, as the mouse does it [director 2026-12-25 and 2026-12-26]: whom a click picks, whom it orders, and who else could be meant. */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { reachOf, sameKind, shootProblem } from '../sim/battle/byHand';
import { maySend } from '../sim/battle/commands';
import { eyes, objectDef } from '../sim/battle/derive';
import { allEyes } from '../sim/battle/eyes';
import { heldAt, nearestTarget } from '../sim/battle/guns';
import { otterFloor } from '../sim/battle/placement';
import { removeBuilding } from '../sim/map/edit';
import type { Monster, Otter } from '../sim/battle/types';
import { monsterAt } from './aim';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { Session } from './session';
import { fieldTiles, lookTiles, signsOf } from './signs';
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
  for (const key of Object.keys(map.mount)) if (map.mount[key]!.def === 'flame' && ![at(0, 0), at(8, 8)].includes(Number(key))) removeBuilding(map, board.config, null, Number(key), 'mount');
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
    controls.monster = controls.body = typeof what === 'number' ? -1 : what.id;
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
  const spotOf = (m: Monster): number => m.y * d.width + m.x;
  /** Some bare floor inside. */
  const floor = [...d.deck.keys()].find((x) => otterFloor(board, x, 'ordered') && d.objectOn[x] === -1 && !map.base[String(x)])!;
  return { session, controls, board, refused, step, at, flame, across, gun, near, far, away, left, right, over, orders, spotOf, floor };
}

describe('a flame turret is picked', () => {
  it('shows its field, and a right click on a monster sends it there until the same click or one on the machine takes it back', () => {
    const { session, controls, board, left, right, flame, near, far, floor, orders, refused } = setup();
    left(flame);
    expect([controls.inspected, signsOf(board, controls).fire]).toEqual([flame, { def: 'flame', tile: flame }]);
    expect(right(far)).toBe('sent');
    expect(orders()).toEqual({ [flame]: far.id });
    right(near);
    expect(orders()).toEqual({ [flame]: near.id });
    right(near);
    expect(orders()).toEqual({});
    right(far);
    // The floor takes it back, and the window stays; the next click is one step back as ever.
    expect(right(floor)).toBe('order');
    expect([orders(), controls.inspected]).toEqual([{}, flame]);
    expect(right(floor)).toBe('back');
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

  it('says why not, in the line of the screen; with the lever up it takes the order all the same', () => {
    const a = setup();
    a.left(a.gun);
    expect(a.right(a.away)).toBe('sent');
    expect([a.refused, a.orders()]).toEqual([['outOfRange'], {}]);
    const b = setup(false);
    b.left(b.flame);
    b.right(b.near);
    expect([b.refused, b.orders()]).toEqual([[], { [b.flame]: b.near.id }]);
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

describe('a flame turret and the ground outside', () => {
  it('a right click there holds that direction; the same place again, the floor or a monster ends it', () => {
    const { controls, board, left, right, flame, far, floor, at, orders, refused } = setup();
    const { b } = board;
    left(flame);
    expect(right(at(-6, -6))).toBe('order');
    expect([b.byPlace, orders(), controls.inspected, signsOf(board, controls).aim!.places]).toEqual([{ [flame]: at(-6, -6) }, {}, flame, [at(-6, -6)]]);
    // Further away than its heat goes it is a direction all the same.
    right(at(-30, 0));
    expect(b.byPlace).toEqual({ [flame]: at(-30, 0) });
    // Hammered on it is one order.
    for (let i = 0; i < 3; i++) right(at(-30, 0), 150);
    expect(b.byPlace).toEqual({ [flame]: at(-30, 0) });
    right(at(-30, 0));
    expect(b.byPlace).toBeUndefined();
    right(at(-6, -6));
    right(far);
    expect([b.byPlace, orders()]).toEqual([undefined, { [flame]: far.id }]);
    right(at(-6, -6));
    expect([b.byPlace, orders()]).toEqual([{ [flame]: at(-6, -6) }, {}]);
    right(floor);
    expect([b.byPlace, orders(), refused]).toEqual([undefined, {}, []]);
  });

  it('where its fire reaches nothing the click is refused, and it keeps the order it has', () => {
    const { controls, board, left, right, flame, away, at, refused } = setup();
    left(flame);
    right(at(-6, -6));
    expect([right(at(14, 12)), right(away)]).toEqual(['order', 'sent']);
    expect([board.b.byPlace, refused, controls.inspected]).toEqual([{ [flame]: at(-6, -6) }, ['noFire', 'noFire'], flame]);
  });

  it('at the press nothing is said yet, for a drag moves the view', () => {
    const { session, controls, board, left, over, flame, at } = setup();
    left(flame);
    over(at(-6, -6));
    expect([controls.send(session), board.b.byPlace]).toEqual([false, undefined]);
  });

  it('is an order with the lever up too, and means nothing for the other turrets', () => {
    const a = setup(false);
    a.left(a.flame);
    expect([a.right(a.at(-6, -6)), a.board.b.byPlace, a.refused]).toEqual(['order', { [a.flame]: a.at(-6, -6) }, []]);
    const b = setup();
    b.left(b.gun);
    expect([b.right(b.at(-6, -6)), b.board.b.byPlace, b.refused]).toEqual(['back', undefined, []]);
  });
});

describe('a double click', () => {
  it('picks all turrets of that kind, and one right click sends those that can', () => {
    const { controls, board, left, right, flame, across, near, away, at, floor, orders, refused } = setup();
    left(flame);
    left(flame, 150);
    expect([controls.inspected, controls.guns(board)]).toEqual([flame, [flame, across]]);
    expect(signsOf(board, controls).fire).toEqual({ def: 'flame', tile: flame, more: [across] });
    // The machine is between the other one and it: that one keeps what it has.
    right(near);
    expect([orders(), board.b.byPlace]).toEqual([{ [flame]: near.id }, undefined]);
    right(away);
    expect([orders(), board.b.byPlace]).toEqual([{ [flame]: near.id, [across]: away.id }, undefined]);
    expect(signsOf(board, controls).aim!.rings).toEqual([{ monster: near.id, sent: true }, { monster: away.id, sent: true }]);
    // Along the wall there is ground for both.
    right(at(-6, 4));
    expect([orders(), board.b.byPlace, signsOf(board, controls).aim!.places]).toEqual([{}, { [flame]: at(-6, 4), [across]: at(-6, 4) }, [at(-6, 4)]]);
    right(floor);
    expect([orders(), board.b.byPlace, refused]).toEqual([{}, undefined, []]);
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
    const { session, controls, board, left, right, flame, far, floor, at, orders, refused } = setup();
    const o = board.b.otters.find((x) => !x.down)!;
    controls.choose(session, o.id);
    left(flame);
    expect([controls.selected, controls.sent(board), controls.guns(board)]).toEqual([-1, -1, [flame]]);
    expect(right(far)).toBe('sent');
    expect([orders(), o.order]).toEqual([{ [flame]: far.id }, -1]);
    expect(right(floor)).toBe('order');
    expect([orders(), o.order]).toEqual([{}, -1]);
    expect(right(at(-6, 4))).toBe('order');
    expect([board.b.byPlace, o.order]).toEqual([{ [flame]: at(-6, 4) }, -1]);
    expect(refused).toEqual([]);
  });
});

describe('an armed otter alone', () => {
  /** One of the crew in its gear on a firing step, chosen by its card, and a monster that it can hit from there. */
  function armed(lever = true) {
    const all = setup(lever);
    const { session, controls, board, step } = all;
    const { b, d, cfg } = board;
    const steps = b.objects.filter((o) => cfg.objects[o.def]!.firingStep).map((o) => o.tile);
    const [o, second] = b.otters as [Otter, Otter];
    const stand = (who: Otter, tile: number): void => void Object.assign(who, { x: tile % d.width, y: Math.floor(tile / d.width), toX: tile % d.width, toY: Math.floor(tile / d.width), cost: 0, progress: 0, order: tile, post: -1, outfit: 'gear', swapping: 0, armed: !lever });
    // The first step from which it hits one.
    let can: Monster[] = [];
    let spot = -1;
    for (const tile of steps) {
      if (can.length > 0) break;
      stand(o, tile);
      spot = tile;
      can = [all.near, all.far].filter((m) => shootProblem(board, o.id, m.id) === null);
    }
    step();
    controls.choose(session, o.id);
    return { ...all, o, second, spot, steps, stand, can };
  }

  it('shoots at the monster under a right click from where it stands, and the same click later lets it go', () => {
    const { o, spot, right, near, far, can, refused, board } = armed();
    const target = [near, far].find((m) => can.includes(m))!;
    expect(right(target)).toBe('sent');
    expect([o.sentAt, o.order, board.b.byHand]).toEqual([target.id, spot, undefined]);
    // Clicks that hammer on it are one order.
    for (let i = 0; i < 3; i++) right(target, 150);
    expect(o.sentAt).toBe(target.id);
    right(target);
    expect([o.sentAt, refused]).toEqual([-1, []]);
  });

  it('takes the order while the game is paused', () => {
    const { session, o, right, can } = armed();
    session.paused = true;
    right(can[0]!);
    expect(o.sentAt).toBe(can[0]!.id);
  });

  it('works with the lever up for one that wears its gear', () => {
    const { o, right, can } = armed(false);
    right(can[0]!);
    expect(o.sentAt).toBe(can[0]!.id);
  });

  it('says why not, in the words of the turrets', () => {
    const { o, right, away, refused, board, controls, session, over } = armed();
    over(away);
    expect(tileHtml(session, board, controls)).toContain(t(`reason.${shootProblem(board, o.id, away.id)!}`));
    right(away);
    expect([refused, o.sentAt]).toEqual([[shootProblem(board, o.id, away.id)], -1]);
  });

  it('on a place where it can go only the body of a monster is a shot, elsewhere one beside the mouse too; the tip says which', () => {
    const { session, controls, board, step, o, steps, spot, can, at } = armed();
    const free = steps.find((tile) => tile !== spot && maySend(board, o.id, tile).ok)!;
    const tip = (): string => tileHtml(session, board, controls);
    const shot = t('otter.shootAt', { name: t(o.name) });
    const sending = t('otter.sendTo', { name: t(o.name) });
    // A monster close by the step, as in a crowd at the wall.
    Object.assign(controls, { hover: free, monster: can[0]!.id, body: -1 });
    expect([tip().includes(sending), signsOf(board, controls).aim!.rings, signsOf(board, controls).hover?.tile]).toEqual([true, [], free]);
    expect(controls.send(session)).toBe(true);
    step();
    expect([o.order, o.sentAt]).toEqual([free, -1]);
    // Back at its step the same mouse on the body of one is a shot, and nobody is sent to the tile.
    session.send({ type: 'otter.move', otter: o.id, tile: spot });
    step();
    controls.body = can[0]!.id;
    expect([tip().includes(shot), signsOf(board, controls).hover]).toEqual([true, null]);
    now += 1000;
    controls.send(session);
    step();
    expect([o.order, o.sentAt]).toEqual([spot, can[0]!.id]);
    expect(tip()).toContain(t('otter.letAim', { name: t(o.name) }));
    // Out there it can go nowhere: one beside the mouse is enough.
    Object.assign(controls, { hover: at(-6, 4), body: -1 });
    expect(tip()).toContain(t('otter.letAim', { name: t(o.name) }));
  });

  it('marks its target as a turret does, for as long as it is chosen', () => {
    const { controls, board, right, over, can, at, o } = armed();
    over(can[0]!);
    expect(signsOf(board, controls).aim!.rings).toEqual([{ monster: can[0]!.id, sent: false }]);
    right(can[0]!);
    over(at(-6, 4));
    expect(signsOf(board, controls).aim!.rings).toEqual([{ monster: can[0]!.id, sent: true }]);
    controls.leave();
    expect([signsOf(board, controls).aim, o.sentAt]).toEqual([null, can[0]!.id]);
  });

  it('is let go by a click on a turret: then the monster is the turret\'s, and the otter keeps the target it had', () => {
    const { o, can, right, left, flame, far, orders } = armed();
    right(can[0]!);
    left(flame);
    right(far);
    expect([orders(), o.sentAt]).toEqual([{ [flame]: far.id }, can[0]!.id]);
  });

  it('one that has no gun in its paws yet is only sent about', () => {
    const { o, right, can, refused } = armed();
    o.outfit = 'work';
    right(can[0]!);
    expect([o.sentAt, refused]).toEqual([-1, ['notFloor']]);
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
      const reach = Math.ceil(reachOf(weapon)) + 1;
      b.monsters = [monster];
      const hit = new Set<number>();
      const held = new Set<number>();
      for (let ty = y - reach; ty <= y + reach; ty++) for (let tx = x - reach; tx <= x + reach; tx++) {
        Object.assign(monster, { x: tx, y: ty });
        if (d.ground[ty * d.width + tx] === 1 && nearestTarget(board, x, y, weapon, from)) hit.add(ty * d.width + tx);
        // Pointed at the very tile, a flame heats whoever stands there.
        if (weapon.fire === 'flame' && d.ground[ty * d.width + tx] === 1 && heldAt({ ...board, b: { ...b, byPlace: { [gun]: ty * d.width + tx } } }, weapon, gun)) held.add(ty * d.width + tx);
      }
      if (weapon.fire === 'flame') {
        expect(new Set(lookTiles(board, def, [gun]))).toEqual(hit);
        expect([...hit].every((tile) => held.has(tile)) && held.size > hit.size).toBe(true);
        for (const tile of held) hit.add(tile);
      } else expect(lookTiles(board, def, [gun])).toBe(null);
      expect([def, gun, [...field].sort((p, q) => p - q)]).toEqual([def, gun, [...hit].sort((p, q) => p - q)]);
      lone += [...field].filter((tile) => !beside(tile).some((t) => field.has(t))).length;
    }
    expect(lone).toBeGreaterThan(0);
  });

  it('the cone lies toward the monster or the ground under the mouse, else toward the one it is sent to, and nowhere without any of them', () => {
    const { controls, board, left, right, over, flame, near, far, at, floor } = setup();
    left(flame);
    const cone = (): readonly number[] => signsOf(board, controls).aim!.tiles;
    expect(cone()).toEqual([]);
    over(at(-6, -6));
    expect([cone().includes(at(-6, -6)), cone().includes(at(-6, 4)), signsOf(board, controls).aim!.places]).toEqual([true, false, []]);
    over(near);
    expect(cone()).toContain(near.y * board.d.width + near.x);
    expect(signsOf(board, controls).aim!.rings).toEqual([{ monster: near.id, sent: false }]);
    right(far);
    over(floor);
    expect(cone()).toContain(far.y * board.d.width + far.x);
    expect(signsOf(board, controls).aim!.rings).toEqual([{ monster: far.id, sent: true }]);
  });

  it('beside the mouse stands what the click does; the card says how, and how many are picked', () => {
    const { session, controls, board, left, right, over, flame, gun, near, away, at, floor } = setup();
    left(flame);
    over(near);
    expect(tileHtml(session, board, controls)).toContain(t('turret.send'));
    right(near);
    expect(tileHtml(session, board, controls)).toContain(t('turret.let'));
    for (const where of [at(10, -6), at(-6, 4)]) {
      over(where);
      expect(tileHtml(session, board, controls)).toContain(t('turret.hold'));
    }
    for (const where of [away, at(14, 12)]) {
      over(where);
      expect(tileHtml(session, board, controls)).toContain(t('reason.noFire'));
    }
    right(at(-6, 4));
    expect(tileHtml(session, board, controls)).toContain(t('turret.let'));
    over(floor);
    expect(tileHtml(session, board, controls)).not.toContain(t('turret.let'));
    expect(thingCard(session, board, flame)).toContain(t('turret.byPlace'));
    expect(thingCard(session, board, gun)).toContain(t('turret.byHand'));
    left(gun);
    over(away);
    expect(tileHtml(session, board, controls)).toContain(t('reason.outOfRange'));
    over(at(-6, 4));
    expect(tileHtml(session, board, controls)).not.toContain(t('turret.hold'));
    expect(thingCard(session, board, flame, false, [flame, flame])).toContain('×2');
  });

  it('the mouse means the nearest monster, and none that is far from it', () => {
    const all = new Map([[3, { x: 5, y: 5 }], [4, { x: 5.6, y: 5 }]]);
    expect([monsterAt(all, 5.1, 5), monsterAt(all, 5.5, 5.2), monsterAt(all, 8, 5)]).toEqual([3, 4, -1]);
  });
});
