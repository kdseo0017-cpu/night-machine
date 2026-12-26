/** The marks of plans on the ground. */
import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { Job } from '../../sim/battle/types';
import { Session } from '../session';
import { Show } from '../show';
import { NO_SIGNS } from '../signs';
import { GroundSigns } from './groundsigns';
import '../testHouse';

it('the plan on the generator loses its fill when the work on it begins, and keeps its border; no other plan does', () => {
  const session = new Session({ seed: 8, start: 'beginning' });
  const board = session.board();
  const show = new Show(() => {}, () => {});
  show.settle(session);
  const scene = new THREE.Scene();
  const signs = new GroundSigns(scene);
  const heart = board.b.objects.find((o) => board.cfg.objects[o.def]!.fuelStore)!;
  /** What the marks of these plans are told: 1 = without the fill. */
  const bare = (...plans: Partial<Job>[]): number[] => {
    const jobs = plans.map((j) => ({ layer: 'object', tile: heart.tile, def: heart.def, turned: false, got: {}, needed: 100, ...j }) as Job);
    signs.update(board, show, { ...NO_SIGNS, plans: jobs }, 0, 0);
    const { geometry } = scene.getObjectByName('signCells') as THREE.Mesh<THREE.InstancedBufferGeometry>;
    return Array.from({ length: geometry.instanceCount }, (_, i) => geometry.getAttribute('iD').getW(i));
  };
  expect(bare({ kind: 'upgrade', done: 0 })).toEqual([0]);
  expect(bare({ kind: 'upgrade', done: 1 })).toEqual([-1]);
  expect(bare({ kind: 'demolish', done: 1 }, { kind: 'upgrade', done: 1 })).toEqual([0, -1]);
  // The place of a mark is used again for the next one.
  expect(bare({ kind: 'upgrade', done: 1 }, { kind: 'repair', done: 1 })).toEqual([-1, 0]);
  signs.dispose();
});

it('the border of a field goes by with the ground, not from tile to tile', () => {
  const session = new Session({ seed: 8, start: 'beginning' });
  session.paused = false;
  const show = new Show(() => {}, () => {});
  show.settle(session);
  const { travel } = session.board().b;
  session.send({ type: 'travel.go', x: travel.x + 9, y: travel.y + 4 });
  const scene = new THREE.Scene();
  const signs = new GroundSigns(scene);
  let between = 0;
  for (let i = 0; i < 600; i++) {
    session.frame(1.0001 / 30);
    show.update(session, 1 / 30);
    const board = session.board();
    signs.update(board, show, { ...NO_SIGNS, fields: true }, 0, 0);
    const { geometry } = scene.getObjectByName('signCells') as THREE.Mesh<THREE.InstancedBufferGeometry>;
    expect(geometry.instanceCount).toBeGreaterThan(0);
    const at = geometry.getAttribute('iA');
    // Counted on the ground, every piece of it lies in the middle of a tile.
    const place = at.getX(0) + show.ground.x - 0.5;
    expect(place).toBeCloseTo(Math.round(place), 3);
    if (Math.abs(show.ground.x - Math.round(show.ground.x)) > 0.1) between++;
  }
  expect(between).toBeGreaterThan(20);
  signs.dispose();
});
