import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { homePower } from '../../sim/battle/devices';
import type { Otter } from '../../sim/battle/types';
import { Session } from '../session';
import { Show } from '../show';
import { CREW, goodsOf, kitOf, stackOf } from './kit';
import { stack } from './models';
import type { KitModule, KitState } from './kit/types';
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
  it('a crop stands in its rack as far as it has grown, and one that is only marked does not', () => {
    const racks = draw((s) => {
      const { b, cfg } = s.board();
      Object.values(b.crops).forEach((c, i) => Object.assign(c, { sown: i < 3, grown: (i * cfg.day.crops[c.def]!.hours) / 2 }));
    }).filter((c) => c.module === kitOf('mushroom'));
    expect(racks.map((c) => c.state.grow)).toEqual([0, 0.5, 1]);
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
      q!.care = { kind: 'carry', patient: p!.id, holding: true, ordered: false };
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
