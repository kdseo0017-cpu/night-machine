/** What a monster measures at the walls: the way to every hole. */
import { describe, expect, it } from 'vitest';
import { bindRng } from '../../core/rng';
import { distancesToHoles } from './breach';
import type { BattleDerived } from './derive';
import { computeField, costAt, createField, NO_BREAKING, UNREACHABLE } from './field';

describe('the ways to all holes at once', () => {
  it('are as long as when every hole is searched from on its own', () => {
    const rng = bindRng({}, 5, 'boards');
    const [width, height] = [24, 18];
    let [reached, shut] = [0, 0];
    for (let board = 0; board < 1500; board++) {
      const inner = (): number => rng.int(1, height - 2) * width + rng.int(1, width - 2);
      const outWalk = new Uint8Array(width * height);
      const share = 0.45 + 0.5 * rng.next();
      for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) outWalk[y * width + x] = rng.next() < share ? 1 : 0;
      // Holes anywhere, often beside each other, none of them ground outside.
      const holes = new Set<number>();
      while (holes.size < rng.int(1, 12)) {
        const near = [...holes].at(-1);
        const hole = near !== undefined && rng.next() < 0.5 ? near + rng.pick([1, -1, width, -width]) : inner();
        const [x, y] = [hole % width, Math.floor(hole / width)];
        if (x > 0 && y > 0 && x < width - 1 && y < height - 1) holes.add(hole);
      }
      for (const hole of holes) outWalk[hole] = 0;
      const list = [...holes].sort((a, b) => a - b);
      const from = rng.next() < 0.1 ? rng.pick(list) : inner();
      const alone = list.map((hole) => {
        const field = createField(width, height);
        outWalk[hole] = 1;
        computeField(field, { walk: outWalk, breakable: null, breakCost: NO_BREAKING, goals: [hole], needs: [from] });
        outWalk[hole] = 0;
        return costAt(field, from);
      });
      const before = outWalk.slice();
      const d = { outWalk, width, scratch: createField(width, height) } as unknown as BattleDerived;
      expect(distancesToHoles({ d }, from, list), `board ${board}`).toEqual(alone);
      expect(outWalk).toEqual(before);
      reached += alone.filter((cost) => cost < UNREACHABLE).length;
      shut += alone.filter((cost) => cost >= UNREACHABLE).length;
    }
    // Both kinds came up, and often.
    expect(Math.min(reached, shut)).toBeGreaterThan(1000);
  });
});
