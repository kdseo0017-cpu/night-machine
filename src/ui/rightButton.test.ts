/** The left button chooses, the right one gives orders: every line of the rule for the pointer. What the hand itself does is played in tools/hand-check.mjs. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import { digAt, inDigReach } from '../sim/battle/outside';
import { fronts, otterFloor } from '../sim/battle/placement';
import { Controls } from './controls';
import { setLang, t, type Lang } from './i18n';
import { Session } from './session';
import { signsOf } from './signs';
import { otterHtml } from './otterCard';
import { tileHtml } from './tileNote';
import './testHouse';

beforeAll(() => setLang('en'));

const setup = (armed: boolean) => {
  const session = new Session({ seed: 8, start: 'beginning' });
  const refused: string[] = [];
  const remarks: string[] = [];
  const controls = new Controls((reason) => refused.push(reason), () => {}, (reason) => remarks.push(reason));
  const board = session.board();
  const { width } = board.d;
  board.b.otters.forEach((x) => (x.marks.construction = 'never'));
  const o = board.b.otters[0]!;
  const step = (): void => {
    const lost = session.frame(1 / 30).filter((e) => e.type === 'command.rejected');
    expect(lost).toEqual([]);
    controls.follow(session.board());
  };
  if (armed) session.send({ type: 'otter.arm', otter: o.id, on: true });
  step();
  controls.choose(session, o.id);
  const middle = (tile: number): [number, number] => [(tile % width) + 0.5, Math.floor(tile / width) + 0.5];
  const left = (tile: number): void => {
    controls.hover = tile;
    controls.use(session, ...middle(tile));
    step();
  };
  /** As the page does it: an order at the press, and at the release whatever else the click means. */
  const right = (tile: number): 'sent' | 'order' | 'off' | 'back' => {
    controls.hover = tile;
    const what = controls.send(session) ? 'sent' : controls.putAway() ? 'back' : controls.order(session) ? 'order' : controls.callOff(session) ? 'off' : 'back';
    step();
    return what;
  };
  const near = (tile: number): boolean => board.b.otters.some((x) => Math.hypot(x.x - (tile % width), x.y - Math.floor(tile / width)) < 2);
  const floors = [...board.d.deck.keys()].filter((x) => otterFloor(board, x, 'ordered') && board.d.objectOn[x] === -1 && !board.map.base[String(x)] && !board.b.crops[String(x)] && !fronts(board).has(x) && !near(x));
  const thing = (is: (def: ReturnType<typeof objectDef>) => boolean): number => board.b.objects.find((x) => is(objectDef(board.cfg, x)) && !near(x.tile))!.tile;
  const gun = Number(Object.keys(board.map.mount)[0]);
  const wall = Number(Object.keys(board.map.base).find((x) => !board.map.mount[x] && !board.map.base[x]!.wrecked && !board.map.base[x]!.door));
  const outside = [...board.d.deck.keys()].find((x) => board.d.deck[x] !== 1 && board.d.land[x] === 0)!;
  return { session, controls, board, o, refused, remarks, left, right, step, floors, thing, gun, wall, outside };
};

/** A firing step on the deck; one is put there when the start has none. */
function stepIn(board: Board, floors: readonly number[], thing: (is: (def: ReturnType<typeof objectDef>) => boolean) => number): number {
  const { b, cfg } = board;
  const there = b.objects.find((x) => objectDef(cfg, x).firingStep)?.tile;
  if (there !== undefined) return there;
  const at = floors[0]!;
  b.objects.push({ ...structuredClone(b.objects.find((x) => x.tile === thing((d) => d.rackVolume > 0))!), id: 99999, def: 'firingStep', tile: at, holds: {} });
  b.objectsRev++;
  return at;
}

describe('an armed otter is chosen', () => {
  it('the right button sends it, the next one takes over, and it stays chosen', () => {
    const { controls, o, right, floors, refused } = setup(true);
    for (const tile of [floors[0]!, floors[3]!, floors[1]!]) {
      expect(right(tile)).toBe('sent');
      expect([o.order, controls.selected, controls.ring.tile]).toEqual([tile, o.id, tile]);
    }
    expect(refused).toEqual([]);
  });

  it('takes five orders in a row while the game is paused', () => {
    const { session, o, right, floors } = setup(true);
    session.paused = true;
    for (const tile of floors.slice(0, 5)) {
      right(tile);
      expect(o.order).toBe(tile);
    }
  });

  it('goes to a firing step; the reach is shown while the mouse is over it', () => {
    const { session, controls, o, right, thing, floors } = setup(true);
    const board = session.board();
    const at = stepIn(board, floors, thing);
    controls.hover = at;
    expect(signsOf(session.board(), controls).fire).toEqual({ def: 'firingStep', tile: at });
    expect(right(at)).toBe('sent');
    expect(o.order).toBe(at);
  });

  it('on a wall and off the machine it says that nobody can stand there, and it stays chosen', () => {
    const { controls, o, right, wall, outside, refused } = setup(true);
    for (const tile of [wall, outside]) expect(right(tile)).toBe('sent');
    expect([refused, o.order, controls.selected, controls.ring.tile]).toEqual([['notFloor', 'notFloor'], -1, o.id, -1]);
  });

  it('on a turret it is told to load it, or it is said why not; it stays chosen', () => {
    const { session, controls, board, o, right, gun, floors, refused } = setup(true);
    expect([right(gun), refused, o.errand]).toEqual(['sent', ['turretFull'], null]);
    const { item, holds } = board.cfg.weapons[board.map.mount[String(gun)]!.def]!.ammo!;
    const made = (n: number): void => void (board.b.made[item] = (board.b.made[item] ?? 0) + n);
    const note = (): string => {
      session.sim.dropDerived(session.world);
      controls.hover = gun;
      return tileHtml(session, session.board(), controls);
    };
    // One round is gone, and none lies about; then some do.
    board.b.magazines[String(gun)] = { holds: { [item]: holds - 1 }, begun: 0 };
    made(-1);
    expect(note()).toContain(t('reason.noAmmo'));
    board.b.stock[String(floors[0])] = { [item]: 50 };
    made(50);
    expect(note()).toContain(t('otter.loadIt', { name: t(o.name) }));
    expect([right(gun), refused.length, o.errand, controls.selected]).toEqual(['sent', 1, { at: 'mount', id: gun }, o.id]);
    expect(note()).toContain(t('otter.loadsIt', { name: t(o.name) }));
  });

  it('goes to the very tile where another otter stands', () => {
    const { controls, board, o, right } = setup(true);
    const other = board.b.otters[1]!;
    const tile = Math.round(other.y) * board.d.width + Math.round(other.x);
    right(tile);
    expect([o.order, controls.selected]).toEqual([tile, o.id]);
  });

  it('a plan under the right click stays, and it moves there', () => {
    const { session, board, o, right, step, floors } = setup(true);
    session.send({ type: 'build.place', def: 'materialRack', tile: floors[0]!, turned: false });
    step();
    expect(right(floors[0]!)).toBe('sent');
    expect([o.order, board.b.jobs.length]).toEqual([floors[0], 1]);
  });

  it('a left click on a thing chooses that thing as if nobody had been chosen, and lets go of the otter', () => {
    const { session, controls, board, o, left, right, thing, gun, wall, floors, step } = setup(true);
    const rock = [...board.d.land.keys()].find((x) => board.d.land[x] !== 0 && board.d.deck[x] !== 1)!;
    const chosen = (): unknown[] => [controls.selected, controls.sent(board), controls.inspected, controls.floor, signsOf(session.board(), controls)];
    for (const tile of [gun, wall, rock, thing((d) => d.device !== undefined && !d.onHull), thing((d) => d.rackVolume > 0)]) {
      controls.reset();
      left(tile);
      const plain = chosen();
      controls.reset();
      controls.choose(session, o.id);
      // Slowly: two quick clicks pick all turrets of a kind.
      const later = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5000);
      left(tile);
      later.mockRestore();
      expect(chosen()).toEqual(plain);
      expect([controls.selected, controls.inspected, o.order]).toEqual([-1, tile, -1]);
      // Its words beside the mouse are gone too, and the right button sends nobody.
      controls.hover = floors[2]!;
      expect(tileHtml(session, board, controls)).not.toContain('Send');
      expect(right(floors[2]!)).toBe('back');
      step();
      expect(o.order).toBe(-1);
      controls.closePanel();
      expect(controls.selected).toBe(-1);
    }
  });

  it('a firing step that is chosen shows no field of fire', () => {
    const { session, controls, o, left, thing, floors } = setup(true);
    const board = session.board();
    const at = stepIn(board, floors, thing);
    left(at);
    expect([controls.selected, controls.inspected, signsOf(session.board(), controls).fire]).toEqual([-1, at, null]);
    controls.choose(session, o.id);
    expect(signsOf(session.board(), controls).fire).toEqual({ def: 'firingStep', tile: at });
  });

  it('the left button on bare floor means nothing, on another otter it chooses that one, off the machine it lets go', () => {
    const { controls, board, o, left, floors, outside, refused } = setup(true);
    left(floors[0]!);
    expect([controls.selected, controls.inspected, o.order, refused]).toEqual([o.id, -1, -1, []]);
    const other = board.b.otters[1]!;
    left(Math.round(other.y) * board.d.width + Math.round(other.x));
    expect([controls.selected, controls.inspected]).toEqual([other.id, -1]);
    controls.reset();
    controls.selected = o.id;
    left(outside);
    expect([controls.selected, controls.sent(board), controls.inspected]).toEqual([-1, -1, -1]);
  });

  it('a click on itself keeps it chosen where nothing lies under it', () => {
    const { controls, board, o, left, floors } = setup(true);
    Object.assign(o, { x: floors[0]! % board.d.width, y: Math.floor(floors[0]! / board.d.width) });
    for (let i = 0; i < 3; i++) {
      left(floors[0]!);
      expect([controls.sent(board), controls.inspected]).toEqual([o.id, -1]);
    }
  });

  it('a tool in hand: the right click puts it away and gives no order', () => {
    const { controls, o, right, floors } = setup(true);
    controls.take({ kind: 'build', def: 'wall', turned: false });
    controls.selected = o.id;
    expect(right(floors[0]!)).toBe('back');
    expect([controls.tool.kind, o.order]).toEqual(['hand', -1]);
    expect(right(floors[0]!)).toBe('sent');
    expect(o.order).toBe(floors[0]);
  });
});

describe('an otter at work is chosen', () => {
  it('a right click where there is nothing to do says why beside the mouse, and it stays chosen', () => {
    const { controls, o, right, floors, wall, outside, refused, remarks } = setup(false);
    for (const tile of [floors[0]!, wall, outside]) expect(right(tile)).toBe('order');
    // Being armed would not help it onto a wall or off the machine.
    expect(remarks).toEqual(['notArmed', 'notFloor', 'notFloor']);
    expect([refused, o.order, controls.selected]).toEqual([[], -1, o.id]);
  });

  it('a right click on a plan is "this first", and a drag from it does not wipe it', () => {
    const { session, controls, board, o, right, step, floors } = setup(false);
    for (const item of ['steel', 'stone']) session.send({ type: 'debug.goods', item, amount: 75 });
    session.send({ type: 'build.place', def: 'materialRack', tile: floors[0]!, turned: false });
    step();
    controls.hover = floors[0]!;
    expect(controls.wipes(board, true)).toBe(null);
    expect(right(floors[0]!)).toBe('order');
    expect([o.errand, board.b.jobs.length]).toEqual([{ at: 'job', id: board.b.jobs[0]!.id }, 1]);
  });

  it('a right click on ground or a rock that is marked for digging sends it there', () => {
    const { session, controls, board, o, right, step, refused, remarks } = setup(false);
    const all = [...board.d.land.keys()].filter((x) => digAt(board, x) && inDigReach(board, x));
    for (const tile of [all.find((x) => board.d.land[x] === 0)!, all.find((x) => board.d.land[x] !== 0)!]) {
      expect(right(tile)).toBe('order');
      expect([o.errand?.id === tile, remarks.length]).toEqual([false, 1]);
      remarks.length = 0;
      session.send({ type: 'dig.mark', tiles: [tile], on: true });
      step();
      expect(right(tile)).toBe('order');
      expect([o.errand, controls.selected, refused, remarks]).toEqual([{ at: 'dig', id: tile }, o.id, [], []]);
    }
  });
});

describe('an otter at work is chosen', () => {
  it('a left click on a thing or on another otter chooses that one alone', () => {
    const { controls, board, o, left, gun, thing } = setup(false);
    for (const tile of [gun, thing((d) => d.rackVolume > 0)]) {
      controls.reset();
      controls.selected = o.id;
      left(tile);
      expect([controls.selected, controls.inspected]).toEqual([-1, tile]);
    }
    controls.reset();
    controls.selected = o.id;
    const other = board.b.otters[1]!;
    left(Math.round(other.y) * board.d.width + Math.round(other.x));
    expect([controls.selected, controls.inspected]).toEqual([other.id, -1]);
  });
});

describe('nothing is chosen', () => {
  it('the right button calls off a plan, wipes with a drag, and else is one step back', () => {
    const { session, controls, board, right, step, floors } = setup(true);
    controls.reset();
    session.send({ type: 'build.place', def: 'materialRack', tile: floors[0]!, turned: false });
    step();
    controls.hover = floors[0]!;
    expect(controls.wipes(board, true)).not.toBe(null);
    expect(right(floors[0]!)).toBe('off');
    expect(board.b.jobs).toEqual([]);
    expect(right(floors[0]!)).toBe('back');
  });

  it('a rock is still chosen by a left click', () => {
    const { controls, board, left } = setup(false);
    controls.reset();
    const rock = [...board.d.land.keys()].find((x) => board.d.land[x] !== 0 && board.d.deck[x] !== 1)!;
    left(rock);
    expect(controls.inspected).toBe(rock);
  });
});

describe('the words', () => {
  it('say the right button in both languages, with a picture of it beside who will go', () => {
    const { session, controls, board, o, floors } = setup(true);
    controls.hover = floors[0]!;
    const says: [Lang, RegExp][] = [['en', /right click/i], ['ko', /오른쪽 클릭/]];
    for (const [lang, words] of says) {
      setLang(lang);
      for (const key of ['otter.clickTile', 'otter.armAbout', 'ask.arm']) expect(t(key)).toMatch(words);
      expect(otterHtml(session, board, o)).toMatch(words);
      expect(tileHtml(session, board, controls)).toMatch(/^<svg class="mouse"/);
    }
    setLang('en');
  });
});
