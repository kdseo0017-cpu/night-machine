import { describe, expect, it } from 'vitest';
import { seesTile } from './sight';

/** '#' blocks sight, '@' the shooter on the floor, 'T' one on top of a wall (its own tile never blocks it), anything else is open. */
function seen(rows: string[]): string[] {
  let sx = -1;
  let sy = -1;
  rows.forEach((r, y) => {
    const x = r.search(/[@T]/);
    if (x >= 0) [sx, sy] = [x, y];
  });
  const blocks = (x: number, y: number): boolean => '#T'.includes(rows[y]?.[x] ?? ' ');
  return rows.map((r, y) => [...r].map((c, x) => ('#@T'.includes(c) ? c : seesTile(blocks, sx, sy, x, y) ? 'o' : '.')).join(''));
}

describe('sight: five points of the shooter to the centre of the target (director 2026-12-22)', () => {
  it('sees everything on open ground, at any distance', () => {
    expect(seen(['@     ', '      ', '      '])).toEqual(['@ooooo', 'oooooo', 'oooooo']);
    expect(seesTile(() => false, 0, 0, 500, 333)).toBe(true);
  });

  it('a wall hides what is straight behind it', () => {
    expect(seen(['  #   ', '@ #   ', '  #   '])).toEqual(['oo#...', '@o#...', 'oo#...']);
  });

  it('one clear line from a corner of the tile is enough', () => {
    // The centre line to the far tile is blocked, the line from the upper corners is not.
    expect(seen(['      ', '@ #   '])[0]).toBe('oooooo');
  });

  it('walls that touch only at a corner leave no gap, from any of the five points', () => {
    expect(seen(['@#   ', '#    ', '     ', '     ', '     '])).toEqual(['@#...', '#....', '.....', '.....', '.....']);
    expect(seen(['@    ', '  #  ', ' #   ', '     ', '     '])[4]?.[4]).toBe('.');
    expect(seen(['     ', ' @#  ', ' #   ', '     '])[3]?.[3]).toBe('.');
  });

  it('a turret on a straight wall sees half the plane to each side', () => {
    const view = seen([
      '         ', //
      '         ',
      '####T####',
      '         ',
      '         ',
    ]);
    expect(view).toEqual(['ooooooooo', 'ooooooooo', '####T####', 'ooooooooo', 'ooooooooo']);
  });

  it('a turret on a corner sees outward and into the base (director 2026-12-25)', () => {
    const view = seen([
      '         ', //
      '  T##### ',
      '  #      ',
      '  #      ',
      '         ',
    ]);
    expect(view.map((r) => r.slice(0, 8))).toEqual(['oooooooo', 'ooT#####', 'oo#ooooo', 'oo#ooooo', 'oo.ooooo']);
  });

  it('whoever stands on the floor in the same corner sees nothing through it', () => {
    expect(seen(['         ', '  @##### ', '  #      ', '  #      ', '         '])).toEqual(['ooooooooo', 'oo@#####.', 'oo#......', 'oo#......', 'oo.......']);
  });

  it('a turret on top of a wall still sees nothing through two other walls that touch at a corner', () => {
    expect(seen(['T    ', '  #  ', ' #   ', '     ', '     '])[4]?.[4]).toBe('.');
  });

  it('is the same in all four directions', () => {
    const rows = ['      ', ' @  # ', '   ## ', '#     ', '  #   ', '      '];
    const turn = (r: string[]): string[] => r.map((_, y) => r.map((_row, x) => r[r.length - 1 - x]![y]).join(''));
    let a = rows;
    let want = seen(rows);
    for (let k = 0; k < 3; k++) {
      a = turn(a);
      want = turn(want);
      expect(seen(a)).toEqual(want);
    }
  });
});
