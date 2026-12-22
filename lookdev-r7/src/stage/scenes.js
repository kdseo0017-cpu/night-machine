// Scene scripts: example situations for the stage to play. Each returns the options of one simulation
// (which map, what time of day, where the lever is, who attacks from where, what the crew is doing).
// These are example values only: no rule lives here.
import { BIG, START, START_TWO } from './maps.js';
import { startFor } from './sim.js';
import { tileAt } from '../core/tiles.js';
import { BLAST } from '../core/blast.js';

const W = Math.PI, N = -Math.PI / 2, S = Math.PI / 2, E = 0;
const MACHINE_SPEED = 1.5; // tiles per second (monsters walk 3)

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
/** Turrets as the map places them. Whether they are ON follows the lever; `firingEast` says which ones have targets. */
function turretsOf(map, firingEast) {
  const out = [];
  const cx = map.w / 2, cy = map.h / 2;
  map.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === 'T') {
        const east = x > cx;
        // corner turrets look outward along their diagonal; the firing ones face the attack
        const home = firingEast && east ? (y < cy ? -0.25 : 0.25) : Math.atan2(y < cy ? -1 : 1, east ? 1 : -1);
        out.push({ x, y, kind: 'basic', firing: firingEast && east, home, start: startFor(y < cy ? 11.97 : 11.94, y < cy ? 1.1 : 1.2, 0.2), period: y < cy ? 1.1 : 1.2 });
      } else if (row[x] === 'M') out.push({ x, y, kind: 'mortar', firing: false, home: E });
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
const sizeOf = (crowds) => crowds.reduce((a, c) => a + c.strikers.length + c.rows[0].length + c.rows[1].length, 0);
const EAST_LANES = [
  { from: 'east', weight: 2, x: 31, y: 5, rx: 6, ry: 7, face: W },
  { from: 'east', weight: 3, x: 31, y: 10.5, rx: 6, ry: 7, face: W },
  { from: 'east', weight: 2, x: 31, y: 16, rx: 6, ry: 7, face: W },
];

/** The raid from the east on the big map: four crowds on the east wall, one on the south-east corner, a stream behind. */
function eastCrowds(map) {
  const can = outside(map), taken = new Set();
  const crowds = [crowd(taken, 24, 9, W, [3, 3], can), crowd(taken, 24, 4, W, [3, 2], can), crowd(taken, 24, 13, W, [3, 2], can), crowd(taken, 24, 17, W, [2, 1], can)];
  // the corner wall (23,19) is hit from its two outer faces
  const corner = crowd(taken, 24, 19, W, [1, 0], can), south = crowd(taken, 23, 20, N, [2, 1], can);
  crowds.push({ strikers: [...corner.strikers, ...south.strikers], rows: [[...corner.rows[0], ...south.rows[0]], [...corner.rows[1], ...south.rows[1]]] });
  return crowds;
}

/** A fixed pseudo-random number in 0..1 for a tile, so layouts are the same on every run. */
const hash = (x, y, k) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };

function raidBig({ tier, breachOn, count }) {
  const map = BIG, can = outside(map);
  let crowds, roamers, spare;
  if (count >= 120) {
    // a full siege for the structure test: every outer tile of the east, south and part of the north wall taken,
    // rows packed behind, the rest streaming in. The total is exactly `count`.
    const taken = new Set();
    crowds = [];
    const wall = (list, face) => {
      const c = { strikers: [], rows: [[], []] };
      const bx = -Math.round(Math.cos(face)), by = -Math.round(Math.sin(face));
      for (const [x, y] of list) {
        const along = (hash(x, y, 4) - 0.5) * 0.3;
        c.strikers.push({ x: x + 0.5 + (by ? along : 0), y: y + 0.5 + (bx ? along : 0), face });
        taken.add(`${x},${y}`);
      }
      for (let r = 1; r <= 2; r++) for (const [x, y] of list) for (const o of [0, -1, 1]) {
        const tx = x + bx * r + (by ? o : 0), ty = y + by * r + (bx ? o : 0);
        if (taken.has(`${tx},${ty}`) || !can(tx, ty)) continue;
        taken.add(`${tx},${ty}`);
        // a packed crowd is not a parade: each one stands a little off its tile centre and off the common facing
        c.rows[r - 1].push({ x: tx + 0.5 + (hash(tx, ty, 1) - 0.5) * 0.56, y: ty + 0.5 + (hash(tx, ty, 2) - 0.5) * 0.56, face: face + (hash(tx, ty, 3) - 0.5) * 0.7 });
      }
      crowds.push(c);
    };
    const east = [], south = [], north = [];
    for (let y = 2; y <= 19; y++) east.push([24, y]);
    for (let x = 1; x <= 23; x++) south.push([x, 20]);
    for (let x = 15; x <= 22; x++) north.push([x, 0]);
    wall(east, W); wall(south, N); wall(north, S);
    // keep some of the 200 for the stream: thin the back rows until 40 are left to roam
    const keep = Math.max(0, count - 40);
    for (let i = crowds.length - 1; sizeOf(crowds) > keep; i = (i + crowds.length - 1) % crowds.length) {
      const c = crowds[i];
      if (c.rows[1].length) c.rows[1].pop(); else if (c.rows[0].length) c.rows[0].pop(); else c.strikers.pop();
    }
    roamers = count - sizeOf(crowds);
    spare = [];
  } else {
    crowds = eastCrowds(map);
    roamers = 13;
    spare = [[24, 7], [24, 11], [24, 15], [24, 2]].map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, face: W }));
  }
  const P = [1.25, 1.4, 1.3, 1.35], hit = [[11.975, 0.26], [11.955, 0.13], [11.56, 0.26], [11.99, 0]];
  return {
    key: tier, map, tier, lever: 'down', camera: { x: 17.2, y: 10 },
    attack: { crowds, roamers, spare, roamerHp: count >= 120 ? 9 : 7, lanes: EAST_LANES },
    shooters: map.steps.map(([x, y], i) => ({ x, y, face: E, period: P[i], start: startFor(hit[i][0], P[i], hit[i][1]) })),
    // in the full siege the south-west turret has a wall of its own to defend
    turrets: turretsOf(map, true).map((t) => (count >= 120 && t.kind === 'basic' && t.x < map.w / 2 && t.y > map.h / 2 ? { ...t, firing: true, home: Math.atan2(1, 0.45) } : t)),
    // one shell every 4 s, 1 s in the air, range 16 / minimum 3 from the mortar at (11,13). The third shell leaves
    // at 10.85 s and lands on the big east crowd at 11.85 s, so the frame at 12 s shows the blast 0.15 s old.
    mortar: { targets: [[26.5, 13.5], [26.4, 17.3], [26.6, 9.5]], first: 2.85, period: 4, flight: 1 },
    breach: { x: 23, y: 9, at: 9.2, on: breachOn, inside: [{ x: 22.5, y: 9.5 }, { x: 22.5, y: 8.5, face: N }] },
    racks: racksOf(map),
  };
}

// ---------------------------------------------------------------------------------------------- the firing range
// [test values, round 6] Where the test weapons stand: one outer wall tile each. The rocket launcher and the beam
// look east, the thermobaric tube west, the railgun and the rotary cannon north (the front of the machine).
export const RANGE_WEAPONS = {
  mlrs: { kind: 'mlrs', x: 23, y: 9, home: E },
  beam: { kind: 'beam', x: 23, y: 15, home: 0.1 },
  thermo: { kind: 'thermo', x: 0, y: 10, home: W },
  rail: { kind: 'rail', x: 18, y: 1, home: N },
  rotary: { kind: 'rotary', x: 5, y: 1, home: N },
};
export const WEAPON_KINDS = ['mlrs', 'thermo', 'rail', 'beam', 'rotary', 'basic', 'mortar', 'all'];
// The picture is wider than the game camera of round 5 (27 px per tile instead of 36), so that the field the
// weapons fire into is in view on every side; the base sits a little low because the front needs the room.
const RANGE_CAMERA = { x: 12, y: 8.5, zoom: 0.75 };

/** The siege of the firing range: every side of the base is under attack, and every monster can die. */
function siege(map, count) {
  const can = outside(map), taken = new Set(), crowds = [];
  const wall = (list, face, side) => {
    const c = { strikers: [], rows: [[], []] };
    const bx = -Math.round(Math.cos(face)), by = -Math.round(Math.sin(face));
    for (const [x, y] of list) {
      const along = (hash(x, y, 4) - 0.5) * 0.3;
      c.strikers.push({ x: x + 0.5 + (by ? along : 0), y: y + 0.5 + (bx ? along : 0), face, side });
      taken.add(`${x},${y}`);
    }
    for (let r = 1; r <= 2; r++) for (const [x, y] of list) for (const o of [0, -1, 1]) {
      const tx = x + bx * r + (by ? o : 0), ty = y + by * r + (bx ? o : 0);
      if (taken.has(`${tx},${ty}`) || !can(tx, ty)) continue;
      taken.add(`${tx},${ty}`);
      c.rows[r - 1].push({ x: tx + 0.5 + (hash(tx, ty, 1) - 0.5) * 0.56, y: ty + 0.5 + (hash(tx, ty, 2) - 0.5) * 0.56, face: face + (hash(tx, ty, 3) - 0.5) * 0.7, side });
    }
    crowds.push(c);
  };
  const east = [], west = [], south = [], north = [];
  for (let y = 2; y <= 18; y++) { east.push([24, y]); west.push([-1, y]); }
  for (let x = 1; x <= 22; x++) south.push([x, 20]);
  for (let x = 1; x <= 22; x++) north.push([x, x >= 10 && x <= 14 ? -1 : 0]); // the lever room's bump stands one row forward
  wall(east, W, 'east'); wall(west, E, 'west'); wall(south, N, 'south'); wall(north, S, 'north');
  // a quarter of them stream in and mill about; the back rows are thinned until the total is exactly `count`
  const roam = Math.round(count * 0.26), keep = Math.max(0, count - roam);
  for (let i = crowds.length - 1; sizeOf(crowds) > keep; i = (i + crowds.length - 1) % crowds.length) {
    const c = crowds[i];
    if (c.rows[1].length) c.rows[1].pop(); else if (c.rows[0].length) c.rows[0].pop(); else c.strikers.pop();
  }
  return {
    crowds, roamers: count - sizeOf(crowds), spare: [], roamerHp: 10,
    // [test values] damage is for show: a normal monster dies of one rocket, a tough one (one in six) needs three
    mortal: { hp: 10, toughHp: 30, toughShare: 1 / 6, mortar: 20 },
    lanes: [
      { from: 'east', weight: 3, x: 31, y: 10, rx: 7, ry: 15, face: W },
      { from: 'west', weight: 3, x: -8, y: 10, rx: 7, ry: 15, face: E },
      { from: 'north', weight: 2, x: 12, y: -6, rx: 22, ry: 5, face: S },
      { from: 'south', weight: 2, x: 12, y: 25, rx: 22, ry: 4, face: N },
    ],
  };
}

function range(o) {
  const map = BIG, w = WEAPON_KINDS.includes(o.weapon) ? o.weapon : 'mlrs', all = w === 'all';
  const guns = all || w === 'basic', count = o.count || 200;
  const P = [1.25, 1.4, 1.3, 1.35];
  const corners = turretsOf(map, false).filter((t) => t.kind === 'basic');
  return {
    key: `range-${o.sky === 'day' ? 'day' : 'night'}`, map, tier: o.sky === 'day' ? 'day' : 'night', lever: 'down', anchored: true, camera: RANGE_CAMERA,
    attack: siege(map, count),
    // the crew stands to on the firing steps; they and the corner turrets shoot only when the reference weapons are asked for
    shooters: map.steps.map(([x, y], i) => ({ x, y, face: E, period: P[i], start: guns ? 0.4 + i * 0.31 : 1e9 })),
    turrets: [
      ...corners.map((t, i) => ({ ...t, firing: guns, start: 0.5 + i * 0.27, period: 1.1 + i * 0.05 })),
      { x: 11, y: 13, kind: 'mortar', firing: false, home: E, off: !(all || w === 'mortar') },
    ],
    // the mortar: one shell every 4 s, 1 s in the air, at spots around the base within its range of 3 to 16 tiles
    mortar: all || w === 'mortar' ? { targets: [[27.5, 13.5], [12.5, 23.5], [-4.5, 11.5], [26.5, 6.5], [14.5, -4.5]], first: 1.5, period: 4, flight: 1 } : null,
    arsenal: {
      weapons: Object.values(RANGE_WEAPONS).filter((d) => all || d.kind === w),
      ripple: o.ripple === 0.1 ? 0.1 : 0.2, aim: o.aim === 'focus' ? 'focus' : 'spread', core: o.core === 'white' ? 'white' : 'orange',
      rail: o.rail === 2 ? 2 : 1, sweep: Math.min(12, Math.max(1, o.sweep || 3)), charge: Math.min(20, Math.max(1.5, o.charge || 9)),
      // when each weapon first fires: they start loaded and charged, so a live scene shows them at once
      first: { mlrs: 1.7, thermo: 2.0, rail: 1.0, beam: 2.0, rotary: 1.0 },
      thermoTargets: [[-9.5, 10.5], [-10.5, 7.0], [-9.0, 13.5]],
      damage: { rocket: 12, dome: 999, ring: 12, rail: 999, beam: 999, rotary: 4 },
    },
    breach: null, racks: racksOf(map),
  };
}

/** Round 7: the firing range at night with nothing but its corner turrets, its crew and its mortar, and one scripted blast every ten seconds. */
function blast(o) {
  const cfg = range({ ...o, weapon: 'thermo', sky: 'night' });
  const P = [1.25, 1.4, 1.3, 1.35];
  return {
    ...cfg, key: 'blast', event: 'blast',
    shooters: BIG.steps.map(([x, y], i) => ({ x, y, face: E, period: P[i], start: 0.4 + i * 0.31 })),
    turrets: cfg.turrets.map((t) => (t.kind === 'mortar' ? { ...t, off: false } : { ...t, firing: true })),
    // the mortar speaks on the side away from the blast, in the gaps of the script (one shell every 5 s)
    mortar: { targets: [[27.5, 13.5], [26.5, 6.5]], first: 2.4, period: 5, flight: 1 },
    arsenal: { ...cfg.arsenal, thermoTargets: [[BLAST.x, BLAST.y]], first: { ...cfg.arsenal.first, thermo: BLAST.land - 1.5 } },
  };
}

const CHORES = [
  { x: 3.5, y: 17.08, face: N, act: 'eat' },
  { x: 2.6, y: 10.5, face: N, act: 'water', walk: { a: { x: 2.6, y: 10.5, face: N }, b: { x: 6.3, y: 10.5, face: S }, go: 2.6, stay: 3.4, offset: 4.6 } },
  { x: 18.6, y: 3.12, face: N, act: 'desk' },
  { x: 6.5, y: 15.12, face: N, act: 'cook' },
];

// The start map: both modules fit in the picture at the big base's tile size, attached or not.
const START_CAMERA = { x: 12, y: 11.5 };
const START_CHORES = [
  { x: 8.5, y: 3.2, face: N, act: 'eat' },
  { x: 7.5, y: 8.5, face: E, act: 'desk', walk: { a: { x: 7.5, y: 8.75, face: E }, b: { x: 3.3, y: 8.6, face: N }, go: 2.8, stay: 3.2, offset: 1.4 } },
  { x: 8.5, y: 10.45, face: E, act: 'cook' },
];

export const SCENES = {
  day: { label: '낮 습격', make: (o) => raidBig({ tier: 'day', breachOn: false, count: o.count }) },
  night: { label: '밤 습격', make: (o) => raidBig({ tier: 'night', breachOn: o.breach, count: o.count }) },
  dark: {
    label: '암흑기 생활',
    make: (o) => ({
      key: 'dark', map: BIG, tier: 'dark', lever: 'up', camera: { x: 12, y: 10 }, moving: true, speed: MACHINE_SPEED, headlights: true,
      home: o.home ?? 1,
      // &stall=1: the machine stops at 4 s and has 15 s of grace before the dark swallows it
      stall: o.stall ? { at: 4, grace: 15 } : null,
      gaze: { first: 10.3 },
      attack: null, shooters: null, chores: CHORES, turrets: turretsOf(BIG, false), mortar: null, breach: null, racks: racksOf(BIG),
    }),
  },
  lever: {
    label: '레버 전환',
    make: () => {
      // peacetime night; the alarm sounds at 9 s (the lever unlocks and lights), the lever goes down at 11 s
      const map = BIG;
      return {
        key: 'lever', map, tier: 'night', lever: 'up', leverAt: 11, alarmAt: 9, hover: { from: 9.8, to: 11 }, camera: { x: 17.2, y: 10 },
        moving: true, speed: MACHINE_SPEED, headlights: true,
        attack: { crowds: eastCrowds(map), roamers: 13, spare: [], roamerHp: 7, lanes: EAST_LANES, late: true, holdUntil: 9 },
        shooters: null,
        chores: [CHORES[0], CHORES[1], CHORES[3], { x: 12.5, y: 4.3, face: N, act: 'pull' }],
        turrets: turretsOf(map, true), mortar: null, breach: null, racks: racksOf(map),
      };
    },
  },
  peace: {
    label: '밤 평시',
    // the same place and hour as the night raid, but nothing is coming: lever up, anchored, the crew at their chores
    make: () => ({
      key: 'peace', map: BIG, tier: 'night', lever: 'up', camera: { x: 17.2, y: 10 }, moving: false, anchored: true, headlights: false,
      attack: null, shooters: null, chores: CHORES, turrets: turretsOf(BIG, false), mortar: null, breach: null, racks: racksOf(BIG),
    }),
  },
  start: {
    label: '1모듈 시작',
    // The start of a game: one module, anchored on a thin-sun day, three otters in work clothes.
    // &attach=1: a second module is assembled on the east side from 8 s to 11 s (modules attach only while anchored).
    make: (o) => ({
      key: 'start', map: START, tier: 'day', lever: 'up', camera: START_CAMERA, moving: false, anchored: true, headlights: false,
      attach: o.attach ? { at: 8, time: 3, map: START_TWO, contact: { x: 12, y: 11 } } : null,
      site: START_TWO.modules[1], // the ground keeps big rocks off the building site, attached or not
      attack: null, shooters: null, chores: START_CHORES, turrets: turretsOf(START, false), mortar: null, breach: null, racks: racksOf(START),
    }),
  },
  anchor: {
    label: '정박',
    // The start map drives, brakes to a stop at 9 s and anchors: 5 s later (14 s) the jacks are down and locked.
    make: () => ({
      key: 'anchor', map: START, tier: 'day', lever: 'up', camera: { x: 6, y: 7 }, moving: true, speed: MACHINE_SPEED, headlights: false,
      anchor: { at: 9, time: 5 },
      attack: null, shooters: null, chores: START_CHORES, turrets: turretsOf(START, false), mortar: null, breach: null, racks: racksOf(START),
    }),
  },
  range: { label: '사격장', make: (o) => range(o) },
  blast: { label: '폭발 10초', make: (o) => blast(o) },
  placeA: { label: '설치 ① 외벽', make: () => place(23, 11, 0) },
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
        key: 'chase', map, tier: 'night', lever: 'up', camera: { x: 15.5, y: 12.5 }, moving: true, speed: MACHINE_SPEED, headlights: true,
        home: o.home ?? 0.6, // the engine takes its power first: the rooms are dim while it runs flat out
        attack: {
          crowds, roamers: 16, spare: [[8, 20], [14, 20], [20, 20], [2, 20]].map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, face: N })),
          roamerHp: 8, drag: true,
          lanes: [{ from: 'south', weight: 3, x: 12, y: 24.5, rx: 22, ry: 3, face: N }, { from: 'south', weight: 2, x: 28.5, y: 16, rx: 4, ry: 10, face: W }],
        },
        shooters: map.steps.map(([x, y], i) => ({ x, y, face: E, period: P[i], start: startFor(hit[i][0], P[i], hit[i][1]) })),
        turrets: turretsOf(map, false), mortar: null, breach: null, racks: racksOf(map),
      };
    },
  },
};

/** Thin-sun day, peace, lever up (so the machine is running): the crew at their chores while a basic turret is being placed at (x, y). */
function place(x, y, aim) {
  return {
    key: `place${x},${y}`, map: BIG, tier: 'day', lever: 'up', camera: { x: 15, y: 10 }, moving: true, speed: MACHINE_SPEED, headlights: false,
    attack: null, shooters: null, chores: CHORES, turrets: turretsOf(BIG, false), mortar: null, breach: null,
    racks: racksOf(BIG), preview: { x, y, range: 8.5, aim },
  };
}
