/** Work that never got anywhere, found by the second review of build 2. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type Column } from '../../config';
import { bench, CORNERS, free, give, have, objectOf, type Bench } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;

/** A machine at (6, 6) that gets its goods from the racks above it; the tile between the two will be walled up. */
function room(def: 'stove' | 'smelter', stone: number, plan = true): { t: Bench; worker: Otter } {
  const food = def === 'stove';
  const objects = [
    ...CORNERS.objects.filter((o) => ['heart', 'gearRack', 'bed', 'materialRack'].includes(o.def) && !(o.x === 7 && o.y === 2)),
    { def: food ? 'freezerRack' : 'materialRack', x: 7, y: 2, turned: false },
    { def, x: 6, y: 6, turned: false },
  ];
  const t = bench(1, { era: { ...B.era, on: false }, start: { ...CORNERS, hour: 8, goods: {}, objects } });
  const column: Column = food ? 'cooking' : 'crafting';
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = 'never';
  const [worker, builder] = t.b.otters as [Otter, Otter];
  worker.marks[column] = 'normal';
  builder.marks.construction = 'normal';
  for (const o of t.b.otters) {
    free(t, o);
    o.hunger = 100;
  }
  give(t, { tile: t.at(7, 2) }, food ? 'mushroom' : 'ore', 24);
  if (stone > 0) give(t, { tile: t.at(6, 1) }, 'stone', stone);
  if (plan) t.step({ type: 'build.place', def: 'wall', tile: t.at(6, 5), turned: false });
  return { t, worker };
}

/** What it makes in four hours, and how often the worker took its place. */
function work({ t, worker }: ReturnType<typeof room>, def: string): { made: number; begun: number } {
  const machine = objectOf(t, def);
  let begun = 0;
  let was = false;
  for (let i = 0; i < 4 * HOUR; i++) {
    t.step();
    const at = worker.device === machine.id;
    if (at && !was) begun++;
    was = at;
  }
  return { made: ['fineMeal', 'simpleMeal', 'steel'].reduce((sum, item) => sum + have(t, item), 0), begun };
}

describe('a plan beside a machine', () => {
  for (const def of ['stove', 'smelter'] as const) {
    for (const stone of [0, 20]) {
      it(`keeps nobody from working at the ${def}, ${stone > 0 ? 'with' : 'without'} stone for it`, () => {
        const undisturbed = work(room(def, 0, false), def);
        const here = room(def, stone);
        const { t } = here;
        const { made, begun } = work(here, def);
        // The detour around the wall costs a little.
        expect(made).toBeGreaterThanOrEqual(undisturbed.made - 1);
        expect(made).toBeGreaterThan(2);
        expect(begun).toBeLessThanOrEqual(undisturbed.begun + 2);
        expect(t.b.jobs.length).toBe(stone > 0 ? 0 : 1);
      });
    }
  }
});
