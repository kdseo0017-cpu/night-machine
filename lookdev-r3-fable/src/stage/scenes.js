// Scene scripts: example situations for the stage to play. Each returns the options of one simulation
// (which map, what time of day, where the lever is, who attacks from where, what the crew is doing).
// These are example values only: no rule lives here.
import { BIG, SMALL } from './maps.js';
import { startFor } from './sim.js';
import { tileAt } from '../core/tiles.js';

const W = Math.PI, N = -Math.PI / 2, S = Math.PI / 2, E = 0;

function racksOf(map) {
  const out = [];
  map.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === 'R' && row[x - 1] !== 'R') {
      let w = 1;
      while (row[x + w] === 'R') w++;
      out.push({ x, y, w });
    }
  });
  return out;
}
function turretsOf(map, firingEast, on) {
  const out = [];
  const cx = map.w / 2, cy = map.h / 2;
  map.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === 'T') {
        const east = x > cx;
        // corner turrets look outward along their diagonal; the firing ones face the attack
        const home = firingEast && east ? (y < cy ? -0.25 : 0.25) : Math.atan2(y < cy ? -1 : 1, east ? 1 : -1);
        out.push({ x, y, kind: 'basic', on, firing: on && firingEast && east, home, start: startFor(y < cy ? 11.97 : 11.94, y < cy ? 1.1 : 1.2, 0.2), period: y < cy ? 1.1 : 1.2 });
      } else if (row[x] === 'M') out.push({ x, y, kind: 'mortar', on, firing: false, home: E });
    }
  });
  return out;
}

/** A crowd on a wall: one striker on the tile facing the wall, then two rows that push from behind (3 then up to 5). */
function crowd(taken, sx, sy, face, depth, canStand) {
  const key = (x, y) => `${x},${y}`;
  const bx = -Math.round(Math.cos(face)), by = -Math.round(Math.sin(face)); // direction away from the wall
  const px = -by, py = bx; // along the wall
  const strikers = [{ x: sx + 0.5, y: sy + 0.5, face }];
  taken.add(key(sx, sy));
  const rows = [];
  depth.forEach((n, ri) => {
    const row = [], half = ri + 1;
    const order = [0, -1, 1, -2, 2].filter((o) => Math.abs(o) <= half);
    for (const o of order) {
      if (row.length >= n) break;
      const x = sx + bx * (ri + 1) + px * o, y = sy + by * (ri + 1) + py * o;
      if (taken.has(key(x, y)) || !canStand(x, y)) continue;
      taken.add(key(x, y));
      row.push({ x: x + 0.5, y: y + 0.5, face: Math.atan2(sy - y, sx - x) });
    }
    rows.push(row);
  });
  return { strikers, rows };
}

const outside = (map) => (x, y) => tileAt(map.rows, x, y) === ' ';

/** Raid on the big map from the east: four crowds on the east wall, one on the south-east corner, a stream behind. */
function raidBig({ tier, breachOn, count }) {
  const map = BIG, can = outside(map), taken = new Set();
  let crowds, roamers, spare;
  if (count >= 120) {
    // a full siege for the structure test: every outer tile of the east and south walls taken, rows packed behind
    crowds = [];
    const wall = (list, face) => {
      const c = { strikers: [], rows: [[], []] };
      for (const [x, y] of list) { c.strikers.push({ x: x + 0.5, y: y + 0.5, face }); taken.add(`${x},${y}`); }
      const bx = -Math.round(Math.cos(face)), by = -Math.round(Math.sin(face));
      for (let r = 1; r <= 2; r++) for (const [x, y] of list) for (const o of [0, -1, 1]) {
        const tx = x + bx * r + (by ? o : 0), ty = y + by * r + (bx ? o : 0);
        if (taken.has(`${tx},${ty}`) || !can(tx, ty)) continue;
        taken.add(`${tx},${ty}`);
        c.rows[r - 1].push({ x: tx + 0.5, y: ty + 0.5, face });
      }
      crowds.push(c);
    };
    const east = [], south = [], north = [];
    for (let y = 2; y <= 19; y++) east.push([24, y]);
    for (let x = 1; x <= 23; x++) south.push([x, 20]);
    for (let x = 15; x <= 22; x++) north.push([x, 0]);
    wall(east, W); wall(south, N); wall(north, S);
    const attached = crowds.reduce((a, c) => a + c.strikers.length + c.rows[0].length + c.rows[1].length, 0);
    roamers = Math.max(0, count - attached);
    spare = [];
  } else {
    crowds = [crowd(taken, 24, 9, W, [3, 3], can), crowd(taken, 24, 4, W, [3, 3], can), crowd(taken, 24, 13, W, [3, 2], can), crowd(taken, 24, 17, W, [3, 2], can)];
    // corner wall (23,19): hit from its two outer faces
    const corner = crowd(taken, 24, 19, W, [2, 1], can), south = crowd(taken, 23, 20, N, [2, 2], can);
    crowds.push({ strikers: [...corner.strikers, ...south.strikers], rows: [[...corner.rows[0], ...south.rows[0]], [...corner.rows[1], ...south.rows[1]]] });
    const attached = crowds.reduce((a, c) => a + c.strikers.length + c.rows[0].length + c.rows[1].length, 0);
    roamers = count ? Math.max(0, count - attached) : 15;
    spare = [[24, 7], [24, 11], [24, 15], [24, 2]].map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, face: W }));
  }
  const steps = map.steps;
  const P = [1.25, 1.4, 1.3, 1.35], hit = [[11.975, 0.26], [11.955, 0.13], [11.56, 0.26], [11.99, 0]];
  return {
    key: tier, map, tier, lever: 'down', camera: { x: 17.2, y: 10 },
    attack: {
      crowds, roamers, spare, roamerHp: count >= 120 ? 9 : 7, spawnEvery: count >= 120 ? 0.12 : 0.45,
      lanes: [
        { from: 'east', weight: 2, x: 31, y: 5, rx: 6, ry: 7, face: W },
        { from: 'east', weight: 3, x: 31, y: 10.5, rx: 6, ry: 7, face: W },
        { from: 'east', weight: 2, x: 31, y: 16, rx: 6, ry: 7, face: W },
      ],
    },
    shooters: steps.map(([x, y], i) => ({ x, y, face: E, period: P[i], start: startFor(hit[i][0], P[i], hit[i][1]) })),
    turrets: turretsOf(map, true, true),
    mortar: { targets: [[27.7, 6.3], [27.4, 11.6]], first: 4.55, period: 6, flight: 1.3 },
    breach: { x: 23, y: 9, at: 9.2, on: breachOn, inside: [{ x: 22.5, y: 9.5 }, { x: 22.5, y: 8.5, face: N }] },
    racks: racksOf(map),
  };
}

const CHORES = [
  { x: 3.5, y: 17.08, face: N, act: 'eat' },
  { x: 2.6, y: 10.5, face: N, act: 'water', walk: { a: { x: 2.6, y: 10.5, face: N }, b: { x: 6.3, y: 10.5, face: S }, go: 2.6, stay: 3.4, offset: 4.6 } },
  { x: 18.6, y: 3.12, face: N, act: 'desk' },
  { x: 6.5, y: 15.12, face: N, act: 'cook' },
];

export const SCENES = {
  day: { label: '낮 습격', make: (o) => raidBig({ tier: 'day', breachOn: false, count: o.count }) },
  night: { label: '밤 습격', make: (o) => raidBig({ tier: 'night', breachOn: o.breach, count: o.count }) },
  dark: {
    label: '암흑기 생활',
    make: () => ({
      key: 'dark', map: BIG, tier: 'dark', lever: 'up', camera: { x: 12, y: 10 }, moving: true, speed: 3, headlights: true,
      attack: null, shooters: null, chores: CHORES, turrets: turretsOf(BIG, false, false), mortar: null, breach: null, racks: racksOf(BIG),
    }),
  },
  small: {
    label: '9×9 시작 갑판',
    make: (o) => {
      const map = SMALL, can = outside(map), taken = new Set();
      const crowds = [crowd(taken, 9, 2, W, [3, 2], can), crowd(taken, 9, 6, W, [2, 2], can), crowd(taken, -1, 5, E, [2, 0], can)];
      const steps = [[7, 3, E], [7, 5, E], [1, 4, W]];
      const P = [1.25, 1.4, 1.3], hit = [[11.975, 0.26], [11.6, 0.13], [11.985, 0]];
      return {
        key: 'small', map, tier: 'night', lever: 'down', camera: { x: 7.5, y: 4.5 },
        attack: {
          crowds, roamers: o.count ? Math.max(0, o.count - 14) : 9, spare: [{ x: 9.5, y: 4.5, face: W }], roamerHp: 7, spawnEvery: 0.6,
          lanes: [{ from: 'east', weight: 3, x: 15, y: 4.5, rx: 5, ry: 8, face: W }, { from: 'west', weight: 1, x: -6, y: 5, rx: 4, ry: 6, face: E }],
        },
        shooters: steps.map(([x, y, face], i) => ({ x, y, face, period: P[i], start: startFor(hit[i][0], P[i], hit[i][1]) })),
        turrets: turretsOf(map, true, true), mortar: null, breach: null, racks: racksOf(map),
      };
    },
  },
  placeA: { label: '설치 ① 외벽', make: () => place(23, 11, W * 0 + 0) },
  placeB: { label: '설치 ② 바닥', make: () => place(18, 5, 0.4) },
  chase: {
    label: '밤 추격',
    make: (o) => {
      const map = BIG, can = outside(map), taken = new Set();
      const crowds = [
        crowd(taken, 24, 5, W, [2, 1], can), crowd(taken, 24, 10, W, [3, 2], can), crowd(taken, 24, 15, W, [2, 2], can),
        crowd(taken, 5, 20, N, [3, 2], can), crowd(taken, 11, 20, N, [3, 3], can), crowd(taken, 17, 20, N, [3, 2], can), crowd(taken, 22, 20, N, [2, 1], can),
      ];
      const P = [1.25, 1.4, 1.3, 1.35], hit = [[11.975, 0.26], [11.955, 0.13], [11.56, 0.26], [11.99, 0]];
      return {
        key: 'chase', map, tier: 'night', lever: 'up', camera: { x: 15.5, y: 12.5 }, moving: true, speed: 3.2, headlights: true,
        attack: {
          crowds, roamers: o.count ? Math.max(0, o.count - 40) : 16, spare: [[8, 20], [14, 20], [20, 20], [2, 20]].map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, face: N })),
          roamerHp: 8, spawnEvery: 0.5, drag: true,
          lanes: [{ from: 'south', weight: 3, x: 12, y: 24.5, rx: 22, ry: 3, face: N }, { from: 'south', weight: 2, x: 28.5, y: 16, rx: 4, ry: 10, face: W }],
        },
        shooters: map.steps.map(([x, y], i) => ({ x, y, face: E, period: P[i], start: startFor(hit[i][0], P[i], hit[i][1]) })),
        turrets: turretsOf(map, false, false), mortar: null, breach: null, racks: racksOf(map),
      };
    },
  },
};

/** Overcast day, peace, lever up: the crew at their chores while a basic turret is being placed at (x, y). */
function place(x, y, aim) {
  return {
    key: `place${x},${y}`, map: BIG, tier: 'day', lever: 'up', camera: { x: 15, y: 10 },
    attack: null, shooters: null, chores: CHORES, turrets: turretsOf(BIG, false, false), mortar: null, breach: null,
    racks: racksOf(BIG), preview: { x, y, range: 8.5, aim },
  };
}
