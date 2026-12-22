import { describe, expect, it } from 'vitest';
import { DIAGONAL_STEP, STRAIGHT_STEP } from '../pathfinding/types';
import { NO_BREAKING, UNREACHABLE, computeField, costAt, covers, createField } from './field';

/** '#' closed, '+' breakable, '*' goal, anything else open. The frame is closed, as on the real map. */
function make(rows: string[]) {
  const width = rows[0]!.length;
  const walk = Uint8Array.from(rows.join(''), (c) => (c === '#' || c === '+' ? 0 : 1));
  const breakable = Uint8Array.from(rows.join(''), (c) => (c === '+' ? 1 : 0));
  const goals = [...rows.join('')].flatMap((c, i) => (c === '*' ? [i] : []));
  return { width, walk, breakable, goals, field: createField(width, rows.length) };
}

describe('flow field', () => {
  it('costs 10 straight and 14 diagonal, and never cuts a corner', () => {
    const m = make(['######', '#*   #', '# #  #', '#    #', '######']);
    computeField(m.field, { walk: m.walk, breakable: null, breakCost: NO_BREAKING, goals: m.goals, needs: null });
    const at = (x: number, y: number): number => costAt(m.field, y * m.width + x);
    expect(at(1, 1)).toBe(0);
    expect(at(1, 3)).toBe(2 * STRAIGHT_STEP);
    expect(at(2, 3)).toBe(3 * STRAIGHT_STEP); // the diagonal past the rock is closed
    expect(at(4, 2)).toBe(2 * STRAIGHT_STEP + DIAGONAL_STEP);
    expect(at(2, 2)).toBe(UNREACHABLE);
  });

  it('goes through a breakable tile straight on, at the price of breaking it', () => {
    const m = make(['#####', '#*  #', '#+++#', '#   #', '#####']);
    computeField(m.field, { walk: m.walk, breakable: m.breakable, breakCost: () => 500, goals: m.goals, needs: null });
    expect(costAt(m.field, 3 * m.width + 1)).toBe(500 + STRAIGHT_STEP);
    computeField(m.field, { walk: m.walk, breakable: null, breakCost: () => 500, goals: m.goals, needs: null });
    expect(costAt(m.field, 3 * m.width + 1)).toBe(UNREACHABLE);
  });

  it('an early stop changes which tiles are known, never their cost', () => {
    const rows = ['##########', '#*       #', '#  ##    #', '#   #    #', '#        #', '##########'];
    const full = make(rows);
    computeField(full.field, { walk: full.walk, breakable: null, breakCost: NO_BREAKING, goals: full.goals, needs: null });
    const part = make(rows);
    const need = 1 * part.width + 3;
    computeField(part.field, { walk: part.walk, breakable: null, breakCost: NO_BREAKING, goals: part.goals, needs: [need] });
    expect(covers(part.field, need)).toBe(true);
    expect(covers(part.field, 4 * part.width + 8)).toBe(false);
    let known = 0;
    for (let t = 0; t < full.walk.length; t++) {
      if (!covers(part.field, t)) continue;
      known++;
      expect(costAt(part.field, t)).toBe(costAt(full.field, t));
    }
    expect(known).toBeGreaterThan(5);
  });
});
