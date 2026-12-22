// The base of the page: two modules of 9 x 9 with every room and device, and the day of ten otters.
// Where things stand is a test arrangement [Claude, for testing], not a rule.
import { KIT } from '../kit/index.js';
import { STEP_H, WALL_H } from '../view/dims.js';
import { spot as gearSpot } from '../kit/combatrack.js';
import { LIE } from '../kit/beds.js';

export const ROWS = [
  '##################',
  '#........D.......#',
  '#........#.......#',
  '#........#.......#',
  '#........#########',
  '#............D...#',
  '#............#...#',
  '#............#...#',
  '##################',
];
const ROOMS = [
  '..................',
  '.hhhhhhhh.bbbbbbb.',
  '.hhhhhhhh.bbbbbbb.',
  '.hhhhhhhh.bbbbbbb.',
  '.hhhhhhhh.........',
  '.hhhhhhhhhhhh.sss.',
  '.hhhhhhhhhhhh.sss.',
  '.hhhhhhhhhhhh.sss.',
  '..................',
];
const FLOORS = [
  '',
  '.hhhhhhhh.bbbbbbb.',
  '.hhhhhhhh.bbbbbbb.',
  '.hhhhhhhh.bbbbbbb.',
  '.hhhhhhhh.........',
  '.hhhhhhhhhkkk.sss.',
  '.hhhhhhhhhkkk.sss.',
  '.hhhhhhhhhkkk.sss.',
  '',
];
const PI = Math.PI, N = -PI / 2, S = PI / 2, W = PI, E = 0;

/** Steps: everywhere along the outer wall where nothing else stands; a door, a machine or an inner wall leaves a gap. */
export const STEPS = [];
for (let x = 1; x <= 16; x++) for (let y = 1; y <= 7; y++) if ((x === 1 || y === 1 || x === 16) && ROWS[y][x] === '.' && !['1,7', '8,1', '10,1'].includes(`${x},${y}`)) STEPS.push([x, y]);
/** For the comparison of the two kinds of step: the whole ring, as the director finds it in play. */
export const RING = [];
for (let x = 1; x <= 16; x++) for (let y = 1; y <= 7; y++) if ((x === 1 || y === 1 || x === 16 || y === 7) && ROWS[y][x] === '.' && !['8,1', '10,1', '8,7'].includes(`${x},${y}`)) RING.push([x, y]);
export const isOuterWall = (x, y) => x <= 0 || y <= 0 || x >= 17 || y >= 8;

/** id, middle x, middle z, turn (quarters), more state */
export const DEVICES = [
  ['heart', 4.5, 4.5, 0], ['lever', 7.5, 6.5, 0], ['combatRack', 7.5, 4, 1],
  ['refinery', 2.5, 3, 0], ['workbench', 3, 7.5, 2], ['research', 5, 7.5, 2], ['drill', 7, 7.5, 1], ['smelter', 9.5, 7, 0], ['collector', 1.5, 7.5, 0],
  ['rack', 3.5, 2.5, 0], ['rack', 4.5, 2.5, 0], ['rack', 5.5, 2.5, 0], ['freezer', 12.5, 7.5, 0], ['stove', 11, 7.5, 2],
  ['mushroom', 2.5, 5.5, 0], ['mushroom', 2.5, 6.5, 0], ['mushroom', 6.5, 2.5, 0], ['potato', 10.5, 5.5, 0], ['fiberwood', 11.5, 5.5, 0],
  ...[0, 1, 2, 3, 4, 5].map((i) => ['bed', 10.5 + i, 3, 2]), ['hospital', 14.5, 7, 0], ['hospital', 15.5, 7, 0],
].map(([id, x, z, q]) => ({ id, x, z, yaw: (q * PI) / 2, q }));
export const TURRETS = [[4, 0], [13, 0], [0, 4], [17, 5], [3, 8], [14, 8]].map(([x, y]) => ({ x: x + 0.5, z: y + 0.5, y: WALL_H, tx: x, ty: y }));
export const MORTARS = [[9, 0], [9, 8]].map(([x, y]) => ({ x: x + 0.5, z: y + 0.5, y: WALL_H, tx: x, ty: y }));

const WALKABLE = new Set(['rack', 'mushroom', 'bed', 'hospital', 'freezer']), blocked = new Map();
for (const d of DEVICES) {
  let [w, h] = KIT[d.id].size || [1, 1];
  if (d.q % 2) [w, h] = [h, w];
  for (let y = Math.round(d.z - h / 2); y < d.z + h / 2 - 0.1; y++) for (let x = Math.round(d.x - w / 2); x < d.x + w / 2 - 0.1; x++) blocked.set(`${x},${y}`, WALKABLE.has(d.id) ? (d.id === 'mushroom' ? 1.6 : 9) : 0);
}
export const cost = (x, y) => (ROWS[y]?.[x] === '#' || !ROWS[y] ? 0 : blocked.get(`${x},${y}`) ?? 1);
const stepAt = new Set(STEPS.map(([x, y]) => `${x},${y}`));
const on = (x, z) => (stepAt.has(`${Math.floor(x)},${Math.floor(z)}`) ? STEP_H : 0);
/** Height of the floor under an otter: steps are climbed over a hand's breadth, not in one frame. */
export const height = (x, z) => (on(x, z) * 2 + on(x - 0.15, z) + on(x + 0.15, z) + on(x, z - 0.15) + on(x, z + 0.15)) / 6;

const gear = (i) => { const [x, z, f] = gearSpot(i); return [7.5 + z, 4 - x, f - PI / 2]; }; // the rack stands turned by a quarter
const bedSpot = (i) => [10.5 + i, 3 - LIE.z, N, { y: LIE.y, from: [10.5 + i, 1.62] }];
export const SPOTS = {
  drill: [8.32, 7.5, W], heap: [8.5, 5.75, S], rack1: [3.5, 1.68, S], rack2: [4.5, 1.68, S], rack3: [5.5, 1.68, S], fuelW: [2.62, 4.5, E], fuelE: [6.36, 4.6, W],
  bench: [3.45, 6.68, S], research: [5, 6.68, S], stove: [10.7, 6.65, S], freezer: [12.5, 6.62, S], smelt: [9.5, 5.62, S], refine: [2.5, 4.32, N], lever: [7.5, 5.72, S],
  mush1: [2.5, 4.72, S], mush2: [3.34, 5.72, W], mush3: [6.5, 3.34, N], potato: [10.5, 6.38, N], fiber: [11.5, 6.38, N], fix: [1.45, 3.4, W],
  eat0: [10.35, 6.3, 0.6], eat1: [11.35, 6.35, 2.4], eat2: [12.45, 6.35, 3.6], eat3: [12.5, 5.45, 2.2], eat4: [9.4, 5.45, 0.5], eat5: [8.45, 4.9, 1.2], eat6: [8.4, 3.7, 1.9], eat7: [6.4, 6.4, -2.2], eat8: [8.5, 2.6, 1.6],
  hearth0: [6.4, 3.6, W], hearth1: [6.42, 4.9, W + 0.1], hearth2: [2.95, 6.32, N + 0.4], hearth3: [3.95, 6.32, N], hearth4: [6.1, 6.32, N - 0.5], hearth5: [2.6, 4.4, E],
  watch1: [1.5, 2.6, W], watch2: [6.5, 1.5, N], watch3: [15.5, 1.5, N], visit: [14.5, 5.62, S],
  hosp0: [14.5, 7 + LIE.z, S, { y: LIE.y, from: [14.5, 5.7] }], hosp1: [15.5, 7 + LIE.z, S, { y: LIE.y, from: [15.4, 5.7] }],
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`bed${i}`, bedSpot(i)])), ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [`gear${i}`, gear(i)])),
  // firing posts on the steps, for the attack
  post0: [1.5, 2.5, W], post1: [1.5, 5.5, W], post2: [3.0, 1.5, N], post3: [6.0, 1.5, N], post4: [12.0, 1.5, N], post5: [14.8, 1.5, N], post6: [16.5, 2.6, E], post7: [16.5, 6.0, E],
};

/** One loop of the living base, in seconds: dawn 0-3, day, evening from 28, night 40-54. */
export const DAY = 60;
const T = { mood: 'tired' }, H = { mood: 'hungry' }, C = { outfit: 'combat' };
export const TIMETABLE = [
  /* 0 the farmer   */ [[57.2, 'mush1', 'harvest'], [2.6, 'freezer', 'reach', { c: 'mushrooms' }], [6, 'mush2', 'plant'], [11, 'potato', 'harvest'], [14.6, 'freezer', 'reach', { c: 'potato' }], [16.6, 'fiber', 'harvest'], [20.5, 'rack3', 'reach', { c: 'fiberwood' }], [24.2, 'mush3', 'plant'], [29.8, 'eat0', 'eat', H], [36, 'hearth0', 'relax'], [43, 'bed0', 'sleep', T]],
  /* 1 the driller  */ [[57.4, 'drill', 'dig'], [29.6, 'eat1', 'eat', H], [36.4, 'hearth1', 'relax'], [43.5, 'bed1', 'sleep', T]],
  /* 2 the hauler   */ [[57.8, 'heap', 'reach'], [1.4, 'rack1', 'reach', { c: 'shale' }], [5, 'heap', 'reach'], [7.8, 'rack2', 'reach', { c: 'ore' }], [11, 'rack1', 'reach'], [12.4, 'fuelW', 'reach', { c: 'shale' }], [14.8, 'rack1', 'reach'], [16.4, 'fuelW', 'reach', { c: 'shale' }], [18.6, 'heap', 'reach'], [21.4, 'rack1', 'reach', { c: 'shale' }], [25, 'heap', 'reach'], [27, 'rack1', 'reach', { c: 'shale' }], [30, 'eat2', 'eat', H], [36.6, 'hearth2', 'relax'], [44, 'bed2', 'sleep', T]],
  /* 3 the builder  */ [[58, 'bench', 'build'], [13.6, 'rack3', 'reach', { c: 'component' }], [16.4, 'fix', 'build'], [23.6, 'rack2', 'reach'], [25, 'bench', 'build', { c: 'steel' }], [30.4, 'eat3', 'eat', H], [36.8, 'hearth3', 'relax'], [44.4, 'bed3', 'sleep', T]],
  /* 4 the cook     */ [[56.8, 'freezer', 'reach'], [59.6, 'stove', 'cook'], [12.4, 'freezer', 'reach', { c: 'simpleMeal' }], [14, 'stove', 'cook'], [28, 'freezer', 'reach', { c: 'fineMeal' }], [29.4, 'eat4', 'eat'], [35.4, 'stove', 'cook'], [40.4, 'hearth4', 'relax'], [45.4, 'bed4', 'sleep', T]],
  /* 5 the operator */ [[58.2, 'rack2', 'reach'], [1.2, 'smelt', 'reach', { c: 'ore' }], [4.2, 'refine', 'study'], [14.4, 'rack3', 'reach', { c: 'chemfuel' }], [17.4, 'smelt', 'reach'], [19.4, 'rack2', 'reach', { c: 'steel' }], [23, 'refine', 'study'], [30.2, 'eat5', 'eat', H], [37, 'hearth5', 'relax'], [44.8, 'bed5', 'sleep', T]],
  /* 6 the scholar, up at night */ [[1.4, 'bed0', 'sleep', T], [28.6, 'eat6', 'eat', H], [33.6, 'rack3', 'reach'], [35.2, 'research', 'study', { c: 'component' }], [56.6, 'eat8', 'tired', T]],
  /* 7 the night driller */ [[1.8, 'bed1', 'sleep', T], [28.8, 'eat7', 'eat', H], [33.4, 'drill', 'dig'], [47, 'heap', 'reach'], [48.6, 'rack2', 'reach', { c: 'ore' }], [52, 'visit', 'reach', { c: 'simpleMeal' }], [57.4, 'watch3', 'idle', T]],
  /* 8 the night watch */ [[2.4, 'bed2', 'sleep', T], [28.4, 'eat8', 'eat', H], [33, 'gear4', 'gear'], [38.4, 'watch2', 'ready', C], [45, 'watch1', 'ready', C], [51, 'watch2', 'ready', C], [56, 'gear4', 'gear', { ...C, back: true }]],
  /* 9 in the sick room */ [[0, 'hosp0', 'sleep']],
];
/** What lies where at the start of the loop, and what is brought or taken: [second, place, kind, bundles]. */
export const STOCK = {
  heap: { floor: true, x: 8.5, z: 6.5, start: { shale: 2, ore: 1 } }, rack1: { x: 3.5, z: 2.5, start: { shale: 6 } }, rack2: { x: 4.5, z: 2.5, start: { ore: 3, steel: 2, stone: 2 } }, rack3: { x: 5.5, z: 2.5, start: { component: 2, fiberwood: 2, chemfuel: 2, polymer: 1 } },
  freezer: { freezer: true, x: 12.5, z: 7.5, start: { mushrooms: 2, potato: 1, simpleMeal: 2, preservedMeal: 1 } },
};
export const MOVES = [
  [1.4, 'heap', 'shale', -1], [3.8, 'rack1', 'shale', 1], [4, 'heap', 'shale', 1], [7.8, 'heap', 'ore', -1], [10.2, 'rack2', 'ore', 1], [12.4, 'rack1', 'shale', -1], [14, 'heap', 'shale', 1], [16.4, 'rack1', 'shale', -1], [21.4, 'heap', 'shale', -1], [23, 'heap', 'shale', 1], [23.8, 'rack1', 'shale', 1], [27, 'heap', 'shale', -1], [29.3, 'rack1', 'shale', 1], [44, 'heap', 'shale', 1], [44, 'rack1', 'shale', -1],
  [1.2, 'rack2', 'ore', -1], [21.6, 'rack2', 'steel', 1], [25, 'rack2', 'steel', -1], [38, 'heap', 'ore', 1], [42, 'heap', 'ore', 1], [48.6, 'heap', 'ore', -1], [51, 'rack2', 'ore', 1], [54, 'rack2', 'ore', -1],
  [15.6, 'rack3', 'component', 1], [35.2, 'rack3', 'component', -1], [22.8, 'rack3', 'fiberwood', 1], [4.2, 'rack3', 'fiberwood', -1], [16, 'rack3', 'chemfuel', 1], [50, 'rack3', 'chemfuel', -1],
  [5.6, 'freezer', 'mushrooms', 1], [15.4, 'freezer', 'potato', 1], [13, 'freezer', 'simpleMeal', 1], [28.6, 'freezer', 'fineMeal', 1], [30, 'freezer', 'fineMeal', -1], [31, 'freezer', 'simpleMeal', -1], [36, 'freezer', 'potato', -1], [59.6, 'freezer', 'mushrooms', -1],
];
/** When each growing tile is emptied: it grows back over the rest of the loop. */
export const CROPS = { '2.5,5.5': 2.4, '2.5,6.5': 5.5, '6.5,2.5': 23.5, '10.5,5.5': 14.4, '11.5,5.5': 20.3 };

export const PLAN = {
  rows: ROWS, rooms: ROOMS, floors: FLOORS,
  names: { h: { floor: 'hall' }, b: { floor: 'bedroom' }, s: { floor: 'sick' }, k: { floor: 'kitchen' } },
  corners: [[0, 0, -1, -1], [18, 0, 1, -1], [0, 9, -1, 1], [18, 9, 1, 1]], core: { x: 0, w: 9 }, heart: { x: 4.5, z: 4.5 },
  floorLines: [[[6, 3.5], [6.5, 3.5], [6.5, 1]], [[4.5, 6], [4.5, 8]]],
  trays: wallLines([[6, 0], [4, 8]], [...TURRETS, ...MORTARS].map((t) => [t.tx, t.ty])),
};
/** Power lines along the tops of the walls, from where the floor cables end to every gun: [ax, ay, bx, by, distance]. */
function wallLines(from, to) {
  const key = (x, y) => y * 18 + x, prev = new Map(), dist = new Map(), seg = new Map();
  let front = from.map(([x, y]) => { prev.set(key(x, y), -1); dist.set(key(x, y), 0); return [x, y]; });
  while (front.length) {
    const next = [];
    for (const [x, y] of front) for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const c = ROWS[y + dy]?.[x + dx], k = key(x + dx, y + dy);
      if ((c !== '#' && c !== 'D') || prev.has(k)) continue;
      prev.set(k, key(x, y)); dist.set(k, dist.get(key(x, y)) + 1); next.push([x + dx, y + dy]);
    }
    front = next;
  }
  for (const [x, y] of to) for (let k = key(x, y); prev.get(k) >= 0; k = prev.get(k)) { const p = prev.get(k), id = `${p},${k}`; if (seg.has(id)) break; seg.set(id, [p % 18, Math.floor(p / 18), k % 18, Math.floor(k / 18), dist.get(p)]); }
  return [...seg.values()];
}
