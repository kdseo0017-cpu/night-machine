import { describe, expect, it } from 'vitest';
import { DIAGONAL_STEP, STRAIGHT_STEP } from '../pathfinding/types';
import { NO_BREAKING, UNREACHABLE, computeField, copyField, costAt, covers, createField } from './field';
import { readBattle } from './battle';
import { bench, type Bench } from './testHelpers';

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

  it('worked out up to a cost it knows every tile up to there, and a copy is the same field on its own', () => {
    const rows = ['##########', '#*       #', '#  ##    #', '#   #    #', '#        #', '##########'];
    const full = make(rows);
    const input = { walk: full.walk, breakable: null, breakCost: NO_BREAKING, goals: full.goals };
    computeField(full.field, { ...input, needs: null });
    const part = make(rows);
    const upTo = 4 * STRAIGHT_STEP;
    // Used before for something else, as on the real map.
    computeField(part.field, { ...input, goals: [4 * part.width + 8], needs: null });
    const source = createField(part.width, rows.length);
    computeField(source, { ...input, needs: null, upTo });
    copyField(part.field, source);
    const costs = (f: typeof source): number[] => [...full.walk.keys()].map((t) => costAt(f, t));
    const all = costs(full.field);
    expect(all.some((c) => c > upTo && c < UNREACHABLE)).toBe(true);
    for (const f of [source, part.field]) {
      for (const [t, c] of all.entries()) {
        if (c <= upTo) expect(covers(f, t)).toBe(true);
        if (covers(f, t)) expect(costAt(f, t)).toBe(c);
      }
    }
    // The next search in the copy starts clean and leaves the source alone.
    const was = costs(source);
    computeField(part.field, { ...input, needs: null });
    expect(costs(part.field)).toEqual(all);
    expect(costs(source)).toEqual(was);
  });
});

describe('the ways at the alarm of a raid', () => {
  /** After the alarm: does every tile the monsters' field knows cost what a search of its own finds? */
  const agrees = (t: Bench): number => {
    t.step({ type: 'debug.raid', count: 20 });
    const { d } = readBattle(t.sim, t.world)!;
    const alone = createField(d.width, d.outWalk.length / d.width);
    const goals = d.outerPlaces.filter((p) => d.breakable[p.wall] === 1).map((p) => p.tile);
    computeField(alone, { walk: d.outWalk, breakable: null, breakCost: NO_BREAKING, goals, needs: null });
    for (const m of t.b.monsters) expect(covers(d.outField, m.y * d.width + m.x)).toBe(true);
    let known = 0;
    for (let i = 0; i < d.outWalk.length; i++) {
      if (!covers(d.outField, i) || costAt(d.outField, i) === UNREACHABLE) continue;
      known++;
      if (costAt(d.outField, i) !== costAt(alone, i)) throw new Error(`tile ${i}`);
    }
    return known;
  };

  it('are the same with every wall whole and with one that is broken', () => {
    expect(agrees(bench())).toBeGreaterThan(100);
    const t = bench();
    t.step({ type: 'debug.wreck', tile: t.at(4, 0) });
    expect(agrees(t)).toBeGreaterThan(100);
  });
});
