// The shared tile maps of look-dev round 2. x grows right, y grows down; the top of the screen is the machine's front.

const BIG_ROWS = [
  '          #####         ',
  'T##########x..#########T',
  '#.b.b.b.b.#...#m.srr.#.#',
  '#.b.b.b.b.#.L.#m.....#s#',
  '#.........#...#......#.#',
  '#...tt....#..x#.....x#.#',
  '#.........#...#......#.#',
  '#########D##D##......#s#',
  '#.......#.....##D#####.#',
  '#.fffff.#...GGG......D.#',
  '#s......D...GGG..##D##.#',
  '#.fffff.#...GGG..#x.x#s#',
  '#.......#........#x..#.#',
  '###########M....########',
  '#xxx..k.ww.#....#......#',
  '#..........#....#.RRRR.#',
  '#..tt......D....D.....s#',
  '#.......xx.#....#x.....#',
  '#.......xx.#.s..#x...xx#',
  'T######################T',
];

const SMALL_ROWS = [
  'T#######T',
  '#L......#',
  '#.RRRR..#',
  '#......s#',
  '#s.GGG..#',
  '#..GGG.s#',
  '#..GGG..#',
  '#.......#',
  'T#######T',
];

const WALLISH = new Set(['#', 'T', 'M']);

function parse(rows, roomSeeds, opts) {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const grid = rows.map((r) => r.padEnd(w, ' ').split(''));
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? ' ' : grid[y][x]);
  const isWall = (x, y) => WALLISH.has(at(x, y));
  const isDoor = (x, y) => at(x, y) === 'D';
  const isInside = (x, y) => at(x, y) !== ' ' && !isWall(x, y);
  // Rooms: flood fill over inside tiles that are neither wall nor door.
  const room = grid.map((r) => r.map(() => null));
  for (const [name, sx, sy] of roomSeeds) {
    const stack = [[sx, sy]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (!isInside(x, y) || isDoor(x, y) || room[y][x]) continue;
      room[y][x] = name;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }
  const cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) !== ' ') cells.push({ x, y, c: at(x, y), room: room[y][x] });
  const find = (c) => cells.filter((k) => k.c === c);
  return { w, h, at, isWall, isDoor, isInside, roomAt: (x, y) => (room[y] && room[y][x]) || null, cells, find, ...opts };
}

export const BIG = parse(
  BIG_ROWS,
  [
    ['bedroom', 1, 2],
    ['lever', 12, 2],
    ['med', 16, 3],
    ['corridor', 22, 5],
    ['field', 1, 9],
    ['hall', 10, 9],
    ['supply', 19, 11],
    ['kitchen', 1, 15],
    ['storage', 17, 14],
  ],
  {
    name: 'big',
    tracks: [
      { x0: -2, x1: 0, y0: 1, y1: 20 },
      { x0: 24, x1: 26, y0: 1, y1: 20 },
    ],
    raidSteps: [
      [22, 3],
      [22, 7],
      [22, 11],
      [22, 16],
    ],
    breach: [23, 9],
    power: [{ stub: [[14.5, 9.35], [14.5, 8.5]], wall: [14, 8] }],
  },
);

export const SMALL = parse(SMALL_ROWS, [['deck', 1, 1]], {
  name: 'small',
  tracks: [
    { x0: -2, x1: 0, y0: 0, y1: 9 },
    { x0: 9, x1: 11, y0: 0, y1: 9 },
  ],
  raidSteps: [
    [7, 3],
    [7, 5],
    [1, 4],
  ],
  breach: null,
  power: [{ stub: [[3.0, 5.5], [0.5, 5.5]], wall: [0, 5] }],
});
