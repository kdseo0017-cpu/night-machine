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
