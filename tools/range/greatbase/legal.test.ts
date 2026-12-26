/** Every shape of the great base is one a player could build, by the game's own rules (docs/DECISIONS.md, 2026-12-26, addenda 49 and 53). */
import { describe, expect, it } from 'vitest';
import { legal } from './legal';
import { walks } from './walks';
import { BASES, type Base } from './plans';

const ship = BASES.find((b) => b.id === 'ship') as Base;
const why = (over: Partial<Base>): string => legal({ ...ship, ...over }).problems.join('; ');
/** The same with one module elsewhere. */
const moved = (n: number, x: number, y: number): Partial<Base> => ({ modules: ship.modules.map((m, i) => (i === n ? { ...m, at: [x, y] as const } : m)) });

describe('the great base', () => {
  it.each(BASES.map((b) => [b.id, b] as const))('%s can be built', (_, base) => {
    const { yes, problems } = legal(base);
    expect(problems).toEqual([]);
    expect(yes).toBe(true);
    expect(base.modules).toHaveLength(base.id.startsWith('battleship') ? 13 : 9);
  });

  it('lets nobody step over furniture on the way from door to door in the battleship, and leaves nothing out', () => {
    expect(walks(BASES[0]!).stuck).toEqual([]);
    expect(legal(BASES[0]!).left).toEqual([]);
  });

  it('keeps large straight guns of the battleship in the second row', () => {
    const [ship3] = BASES as [Base];
    const [x, y] = ship3.doors[0]!;
    const problems = (at: readonly [number, number]): string => legal({ ...ship3, autocannon: [...ship3.autocannon.slice(1), { x: at[0], y: at[1], angle: 0 }] }).problems.join('; ');
    expect(problems([x - 2, y + 1])).toContain('on the outer wall itself');
    expect(problems([x - 2, y + 4])).toContain('no outer wall touches its block');
  });

  it('says what cannot be built', () => {
    const last = ship.modules.length - 1, [x, y] = ship.modules[last]!.at;
    expect(why(moved(last, x + 1, y))).toContain('noJoint');
    expect(why(moved(last, x - 1, y))).toContain('overlap');
    // A straight gun in the middle of a room fires at its own walls.
    expect(why({ autocannon: [{ x: 14, y: -4, angle: 0 }] })).toContain('it sees');
    expect(why({ mortars: [[12, 2]] })).toContain('noMountBase');
    expect(why({ beam: { ...ship.beam, prisms: [[44.5, 7.5]] } })).toContain('tiles from the gun');
  });
});
