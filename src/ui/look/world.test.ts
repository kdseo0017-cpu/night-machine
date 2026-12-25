import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { homePower } from '../../sim/battle/devices';
import type { Otter } from '../../sim/battle/types';
import { Session } from '../session';
import { Show } from '../show';
import { START_CONFIGS } from '../../config';
import { CREW, goodsOf, kitOf, PEBBLE, stackOf } from './kit';
import { stack } from './models';
import type { KitModule, KitState } from './kit/types';
import { heightOf, seenAs, speaks, throwAt } from './pastimes';
import { World } from './world';
import '../testHouse';

/** Everything the world puts into one picture, with a copy of the state it was given. */
function draw(change: (s: Session) => void = () => {}): { module: KitModule; x: number; y: number; z: number; yaw: number; stage: number; state: KitState }[] {
  const session = new Session({ seed: 8, start: 'beginning' });
  change(session);
  const board = session.board();
  const show = new Show(() => {}, () => {});
  show.settle(session);
  show.update(session, 1 / 60);
  const world = new World(new THREE.Scene());
  const out: ReturnType<typeof draw> = [];
  const put = vi.spyOn(world.stamper, 'put').mockImplementation((module, o, x, y, z, yaw, state) => void out.push({ module, x, y, z, yaw, stage: o.stage, state: { ...state } }));
  const { x, y, w, h } = board.d.box;
  world.draw(session, board, show, { x0: x - 2, x1: x + w + 2, y0: y - 2, y1: y + h + 2 }, 0, { eyes: 1, combat: 0, home: 1, cooled: homePower(board).cooled, calm: false, dying: [], lamps: new Map() });
  put.mockRestore();
  world.dispose();
  return out;
}
const motionsOf = (change: (otters: Otter[], s: Session) => void): string[] =>
  draw((s) => change(s.board().b.otters, s)).filter((c) => c.module === CREW).map((c) => c.state.motion);

describe('what the picture shows of the otters\' day', () => {
  it('a crop stands in its rack as far as it has grown, and a rack that nothing is sown in shows its bare trays', () => {
    const racks = draw((s) => {
      const { b, cfg } = s.board();
      Object.values(b.crops).forEach((c, i) => Object.assign(c, { sown: i < 3, grown: (i * cfg.day.crops[c.def]!.hours) / 2 }));
    }).filter((c) => c.module === kitOf('mushroom'));
    expect(racks.map((c) => c.state.grow)).toEqual(racks.map((_, i) => (i < 3 ? i / 2 : -1)));
    expect(racks.length).toBeGreaterThan(3);
  });

  it('an otter eats its own meal, feeds another\'s, and carries it there in its paws', () => {
    const meal = (o: Otter, eater: Otter, left: number): void => {
      o.meal = { eater: eater.id, item: 'simpleMeal', from: -1, left, fresh: 1 };
    };
    expect(motionsOf(([p, q, r]) => {
      meal(p!, p!, 50);
      meal(q!, r!, 50);
      meal(r!, r!, 0);
    })).toEqual(['eat', 'reach', 'reach']);
    expect(draw((s) => meal(s.board().b.otters[0]!, s.board().b.otters[0]!, 0)).filter((c) => c.module === goodsOf('simpleMeal') && c.y > 0)).toHaveLength(1);
  });

  it('it plants what is not sown and harvests what is', () => {
    expect(motionsOf(([p, q], s) => {
      const { b } = s.board();
      const [one, two] = Object.keys(b.crops) as [string, string];
      b.crops[one]!.sown = true;
      p!.plot = Number(one);
      q!.plot = Number(two);
    }).slice(0, 2)).toEqual(['harvest', 'plant']);
  });

  it('a hurt one hangs over the shoulder of the one that carries it', () => {
    const [low, by] = draw((s) => {
      const [p, q] = s.board().b.otters;
      p!.down = true;
      q!.care = { kind: 'carry', patient: p!.id, holding: true, ordered: false, left: 0 };
    }).filter((c) => c.module === CREW);
    expect([low!.state.motion, by!.state.motion]).toEqual(['carried', 'haul']);
    expect(Math.hypot(low!.x - by!.x, low!.z - by!.z)).toBeLessThan(0.2);
    expect(low!.y).toBeGreaterThan(by!.y + 0.3);
  });

  it('goods on the floor are one pile, higher the more there are, and whoever stands there stands on top', () => {
    const { b, d, cfg } = new Session({ seed: 8, start: 'beginning' }).board();
    const { x, y } = b.otters[0]!;
    const tile = y * d.width + x;
    const at = (stone: number): { amount: number; feet: number } => {
      const all = draw((s) => {
        s.board().b.stock[String(tile)] = { stone };
      });
      const pile = all.find((c) => c.module === stackOf('stone'));
      return { amount: pile!.state.amount, feet: all.find((c) => c.module === CREW)!.y };
    };
    const full = cfg.goods.floorVolume / cfg.items.stone!.volume;
    const [some, much] = [at(Math.ceil(full / 5)), at(full)];
    expect(much.amount).toBe(1);
    expect(some.amount).toBeLessThan(0.3);
    expect(much.feet).toBeCloseTo(stack.topOf('stone', 1));
    expect(some.feet).toBeLessThan(much.feet);
  });

  it('a freezer shows whether it is cooled, and how far it has thawed', () => {
    const at = (cold: number, lever: boolean): KitState => draw((s) => {
      const { b } = s.board();
      b.leverDown = lever;
      for (const o of b.objects) o.cold = cold;
    }).find((c) => c.module === kitOf('freezerRack'))!.state;
    expect(at(1, false)).toMatchObject({ off: false, warm: 0 });
    // In a fight the guns take the power.
    expect(at(0.25, true)).toMatchObject({ off: true, warm: 0.75 });
  });
});

describe('how otters pass their time', () => {
  /** Puts the first otters where they do something, at an hour of work or of leisure. */
  const at = (hour: number, acts: (tile: number, ids: number[]) => NonNullable<Otter['idle']>[]) => (s: Session): void => {
    const { b, d } = s.board();
    b.startTick = Math.round(hour * s.hourTicks) - s.world.clock.colonyTick;
    const spot = b.otters[0]!.y * d.width + b.otters[0]!.x;
    acts(spot, b.otters.map((o) => o.id)).forEach((idle, i) => {
      const o = b.otters[i]!;
      o.idle = idle;
      o.cost = 0;
      [o.x, o.y] = [idle.spot % d.width, Math.floor(idle.spot / d.width)];
    });
  };
  const alone = (act: string) => (spot: number): NonNullable<Otter['idle']>[] => [{ act, spot, face: spot + 1, mate: -1, until: 1e9 }];

  it('every pastime and every post is seen as something of its own', () => {
    const { idle } = START_CONFIGS.beginning.battle.day;
    for (const act of [...Object.keys(idle.pastimes), ...idle.posts.map((p) => p.id)]) {
      const { stands, walks } = seenAs(act);
      expect(stands !== 'idle' || walks !== undefined, act).toBe(true);
    }
  });

  it('whoever tosses a pebble has it in its paw or over it', () => {
    const drawn = draw(at(10, alone('toss')));
    expect(drawn.filter((c) => c.module === CREW)[0]!.state.motion).toBe('toss');
    expect(drawn.filter((c) => c.module === PEBBLE)).toHaveLength(1);
    expect(draw().filter((c) => c.module === PEBBLE)).toHaveLength(0);
  });

  it('two at a board throw in turns, and the third looks on', () => {
    const players = [3, 7];
    const seen = [0, 1, 2, 3, 4, 5].map((i) => throwAt(i * 2.6, 0, players));
    expect(seen.map((x) => x.by)).toEqual([3, 7, 3, 7, 3, 7]);
    const [a, b, c] = draw(at(20, (spot, ids) => [
      { act: 'play', spot: spot - 1, face: spot, mate: ids[1]!, until: 1e9 },
      { act: 'play', spot: spot + 1, face: spot, mate: ids[0]!, until: 1e9 },
      { act: 'watchGame', spot, face: spot, mate: -1, until: 1e9 },
    ])).filter((x) => x.module === CREW).map((x) => x.state.motion);
    expect([a, b].sort()).toEqual(['toss', 'watchSat']);
    expect(c).toBe('watchSat');
    // Whoever sits there alone plays by itself.
    expect(draw(at(20, (spot) => [{ act: 'play', spot: spot - 1, face: spot, mate: -1, until: 1e9 }])).filter((x) => x.module === CREW)[0]!.state.motion).toBe('toss');
  });

  it('a pebble leaves the paw, rises, and is caught before the throw is over', () => {
    const way = [0, 0.2, 0.4, 0.56, 0.7, 0.9, 1].map(heightOf);
    expect([way[0], way[1], way[5], way[6]]).toEqual([0, 0, 0, 0]);
    expect(way[3]).toBeCloseTo(1);
    expect(way[2]!).toBeLessThan(way[3]!);
  });

  it('of two who talk, one speaks at a time', () => {
    for (let now = 0; now < 20; now += 0.1) expect(Math.min(speaks(now, 0, 1), speaks(now, 1, 0))).toBe(0);
  });
});

describe('a door that was torn down', () => {
  it('is drawn as the wreck of a door, along its wall', () => {
    const fell = draw((s) => {
      for (const base of Object.values(s.world.state.map.base)) if (base?.def === 'door') base.wrecked = true;
    }).filter((p) => p.module === kitOf('door'));
    expect(fell.length).toBeGreaterThan(0);
    // The door of this house is in its bottom wall.
    for (const p of fell) expect([p.stage, p.yaw]).toEqual([5, 0]);
  });
});
