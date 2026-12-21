// The tile maps of look-dev round 3 (the same maps both entries draw). x grows right, y grows down;
// the top of the screen is the front of the machine. A map is plain data, ready to go into a draw list.
import { tileAt, isWall, isInside, isDoor } from '../core/tiles.js';
import { podAt } from '../core/layout.js';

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

// [test value] The start of a game: ONE module of 12 x 12 tiles. Rooms: a bedroom (top right) and the big hall.
const START_ROWS = [
  'T##########T',
  '#L...#.b.b.#',
  '#....#.b.b.#',
  '#s...#.....#',
  '#....###D###',
  '#...GGG....#',
  '#s..GGG...s#',
  '#...GGG....#',
  '#..........#',
  '#.RRRR..xx.#',
  '#.....s..x.#',
  'T##########T',
];
// [test value] The second module: 12 x 12 tiles of open steel deck (the player builds the walls later). It hangs on
// the first one's east side and touches it along exactly one tile edge: (11,11) of the first, (12,11) of the new one.
const START_SECOND = { x: 12, y: 11, w: 12, h: 12 };

/** Flood-fill room names over the inside tiles (doors separate rooms). */
function rooms(rows, seeds) {
  const out = rows.map((r) => [...r].map(() => null));
  for (const [name, sx, sy] of seeds) {
    const stack = [[sx, sy]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (!isInside(rows, x, y) || isDoor(rows, x, y) || out[y][x]) continue;
      out[y][x] = name;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }
  return out;
}

/**
 * Power lines: from the wall tiles where the generator's floor cables end, walk along wall tiles
 * (breadth first) to every turret and mortar. Returns tray segments [x0, y0, x1, y1] between tile centres.
 */
function trays(rows, entries) {
  const h = rows.length, w = rows[0].length;
  const key = (x, y) => y * w + x;
  const passable = (x, y) => isWall(rows, x, y) || isDoor(rows, x, y);
  const prev = new Map(), dist = new Map();
  let frontier = [];
  for (const [x, y] of entries) { prev.set(key(x, y), -1); dist.set(key(x, y), 0); frontier.push([x, y]); }
  while (frontier.length) {
    const next = [];
    for (const [x, y] of frontier) for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !passable(nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), key(x, y));
      dist.set(key(nx, ny), dist.get(key(x, y)) + 1);
      next.push([nx, ny]);
    }
    frontier = next;
  }
  const seg = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = tileAt(rows, x, y);
    if (c !== 'T' && c !== 'M') continue;
    let k = key(x, y);
    while (prev.has(k) && prev.get(k) !== -1) {
      const p = prev.get(k);
      const id = Math.min(k, p) * 10000 + Math.max(k, p);
      if (seg.has(id)) break;
      // [from x, from y, to x, to y, distance of "from" along the line]
      seg.set(id, [p % w, Math.floor(p / w), k % w, Math.floor(k / w), dist.get(p)]);
      k = p;
    }
  }
  return [...seg.values()];
}

/**
 * Where the track pods go: one at every convex corner of the outline of the modules (rectangles of tiles that
 * touch along an edge). Concave corners and straight edges get none. A lattice point is a convex corner when
 * exactly one of the four tiles around it belongs to a module.
 */
export function podsOf(modules) {
  const cells = new Set();
  for (const m of modules) for (let y = m.y; y < m.y + m.h; y++) for (let x = m.x; x < m.x + m.w; x++) cells.add(`${x},${y}`);
  const has = (x, y) => cells.has(`${x},${y}`);
  const out = [], seen = new Set();
  for (const m of modules) for (const [vx, vy] of [[m.x, m.y], [m.x + m.w, m.y], [m.x, m.y + m.h], [m.x + m.w, m.y + m.h]]) {
    if (seen.has(`${vx},${vy}`)) continue;
    seen.add(`${vx},${vy}`);
    const q = [has(vx - 1, vy - 1), has(vx, vy - 1), has(vx - 1, vy), has(vx, vy)];
    if (q.filter(Boolean).length !== 1) continue;
    out.push(podAt(vx, vy, q[0] || q[2] ? 1 : -1, q[0] || q[1] ? 1 : -1));
  }
  return out;
}

function make(key, sourceRows, roomSeeds, o) {
  const w = Math.max(...sourceRows.map((r) => r.length));
  const rows = sourceRows.map((r) => r.padEnd(w, ' '));
  return {
    key,
    rev: 0,
    w,
    h: rows.length,
    rows,
    rooms: rooms(rows, roomSeeds),
    // the modules the base is made of (rectangles of tiles); the first one is the core module with the engine
    modules: o.modules,
    pods: podsOf(o.modules),
    power: { floor: o.floorCables, tray: trays(rows, o.trayEntries) },
    steps: o.steps,
    breachTile: o.breachTile,
  };
}

export const BIG = make(
  'big',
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
    // [ops test value] the big base stands in for a grown base: its outline for the pods is the rectangle of rows
    // 1-19; the lever room's one-row bump (row 0) is not counted, so it rides on four pods
    modules: [{ x: 0, y: 1, w: 24, h: 19 }],
    // floor grooves: generator -> the wall above it, generator -> the mortar's wall
    floorCables: [
      [[13.5, 9.0], [13.5, 8.5], [14.0, 8.5]],
      [[12.5, 12.0], [12.5, 12.5], [11.5, 12.5], [11.5, 13.0]],
      [[15.0, 10.5], [17.0, 10.5]],
    ],
    trayEntries: [[14, 8], [11, 13], [17, 10]],
    steps: [[22, 3], [22, 7], [22, 11], [22, 16]],
    breachTile: [23, 9],
  },
);

const START_OPTS = {
  floorCables: [
    [[4.5, 5.0], [4.5, 4.5], [5.0, 4.5]],
    [[6.5, 8.0], [6.5, 8.5], [7.5, 8.5], [7.5, 11.0]],
  ],
  trayEntries: [[5, 4], [7, 11]],
  steps: [[1, 3], [10, 6], [6, 10]],
  breachTile: null,
};
const START_SEEDS = [['bedroom', 6, 1], ['hall', 1, 1]];

export const START = make('start', START_ROWS, START_SEEDS, { ...START_OPTS, modules: [{ x: 0, y: 0, w: 12, h: 12 }] });

/** The start map after the second module has been attached: its tiles are open deck that belongs to no room. */
export const START_TWO = (() => {
  const m = START_SECOND, rows = [];
  for (let y = 0; y < m.y + m.h; y++) {
    const own = (START_ROWS[y] || '').padEnd(m.x, ' ');
    rows.push(own + (y >= m.y ? '.'.repeat(m.w) : ''));
  }
  return make('start2', rows, START_SEEDS, { ...START_OPTS, modules: [{ x: 0, y: 0, w: 12, h: 12 }, m] });
})();

/** A copy of the map with one wall tile knocked down to rubble. */
export function withBreach(map, x, y) {
  const rows = map.rows.map((r, j) => (j === y ? r.slice(0, x) + '%' + r.slice(x + 1) : r));
  return { ...map, rows, rev: map.rev + 1 };
}
