// Shared scene data for the look-development mockups.
// Not game code. One layout, nine scene states; all three approaches (A, B, C) read this file.
//
// World units are tiles. Tile (x, y) covers [x, x+1] x [y, y+1]; x grows east, y grows south.
// The machine drives north (toward -y). Sight/light blocking follows src/config/index.ts:
// walls and closed doors block, open doors and wrecks do not, turrets sit on walls.

// Legend
//   T wall with a turret on top    # wall          D closed door     O open door
//   X wrecked wall (rubble)        . floor         G generator       L lever panel
//   R combat rack (1x4, vertical)  b bed (1x2)     w workbench       c crate
//   s shelf / locker               p planter       ' ' (space) not part of the machine
export const MAPS = {
  // 9x9 deck block: 32 outer wall tiles, 4 corner turrets, 2 outer doors, 2 small rooms.
  block: [
    'T#######T',
    '#bb#.#ww#',
    '#bbD.D..#',
    '####.####',
    '#R..G...#',
    '#R..L...D',
    '#R......#',
    '#R...cc.#',
    'T###D###T',
  ],
  // Wide base (winner-only extra): 4 deck blocks joined, 5 rooms, generator in the middle.
  wide: [
    'T########T######T',
    '#bb#ww.s#..pp#bb#',
    '#bbD....D....Dbb#',
    '####....#....####',
    '#s..#..###..#..s#',
    '#...D..#G#..D...#',
    '#...#...L...#...#',
    '#####.......#####',
    '#R.....c.c......#',
    '#R..cc.....ww.p.#',
    '#R.............p#',
    '#R.....s.s......#',
    'T#######D#######T',
  ],
};

const BLOCKING = new Set(['T', '#', 'D']);

/** Parse an ASCII map into tiles, furniture, turrets and doors. */
export function parseLayout(name, overrides = {}) {
  const rows = MAPS[name];
  const h = rows.length;
  const w = rows[0].length;
  const tiles = [];
  const furniture = [];
  const turrets = [];
  const doors = [];
  const seen = new Set();
  const at = (x, y) => (y >= 0 && y < h && x >= 0 && x < w ? rows[y][x] : ' ');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let ch = rows[y][x];
      const key = `${x},${y}`;
      if (overrides[key]) ch = overrides[key];
      const t = { x, y, ch, kind: 'floor', blocks: false };
      if (ch === ' ') t.kind = 'outside';
      else if (ch === '#' || ch === 'T') { t.kind = 'wall'; t.blocks = true; }
      else if (ch === 'D' || ch === 'O') {
        t.kind = 'door'; t.open = ch === 'O'; t.blocks = ch === 'D';
        // A door's axis: the line of the wall it sits in.
        const horiz = BLOCKING.has(at(x - 1, y)) || BLOCKING.has(at(x + 1, y));
        doors.push({ x, y, open: t.open, axis: horiz ? 'h' : 'v' });
      } else if (ch === 'X') { t.kind = 'wreck'; t.blocks = false; }
      if (ch === 'T') turrets.push({ x, y, cx: x + 0.5, cy: y + 0.5 });
      tiles.push(t);
      if (seen.has(key)) continue;
      // Multi-tile furniture: merge runs.
      if (ch === 'R') {
        let n = 0; while (at(x, y + n) === 'R') { seen.add(`${x},${y + n}`); n++; }
        furniture.push({ kind: 'rack', x, y, w: 1, h: n });
      } else if (ch === 'b') {
        // Beds are 1x2, vertical: claim this tile and the one below.
        seen.add(key); seen.add(`${x},${y + 1}`);
        furniture.push({ kind: 'bed', x, y, w: 1, h: 2 });
      } else if (ch === 'w') {
        let n = 0; while (at(x + n, y) === 'w') { seen.add(`${x + n},${y}`); n++; }
        furniture.push({ kind: 'workbench', x, y, w: n, h: 1 });
      } else if (ch === 'G') furniture.push({ kind: 'generator', x, y, w: 1, h: 1 });
      else if (ch === 'L') furniture.push({ kind: 'lever', x, y, w: 1, h: 1 });
      else if (ch === 'c') furniture.push({ kind: 'crate', x, y, w: 1, h: 1 });
      else if (ch === 's') furniture.push({ kind: 'shelf', x, y, w: 1, h: 1 });
      else if (ch === 'p') furniture.push({ kind: 'planter', x, y, w: 1, h: 1 });
    }
  }
  const tileAt = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? tiles[y * w + x] : null);
  const isWallish = (x, y) => { const t = tileAt(x, y); return !!t && (t.kind === 'wall' || t.kind === 'door' || t.kind === 'wreck'); };
  return { name, w, h, tiles, furniture, turrets, doors, tileAt, isWallish };
}

// Ceiling lamps per room (world coordinates). Rooms go dark when the lever is down.
export const LAMPS = {
  block: [
    { x: 2.0, y: 2.0, room: 'bunks' },
    { x: 7.0, y: 2.0, room: 'workshop' },
    { x: 4.5, y: 2.4, room: 'hall' },
    { x: 2.6, y: 6.4, room: 'hall' },
    { x: 6.6, y: 5.6, room: 'hall' },
  ],
  wide: [
    { x: 2.0, y: 2.0, room: 'bunks' }, { x: 6.0, y: 2.2, room: 'workshop' }, { x: 11.0, y: 2.2, room: 'farm' },
    { x: 15.0, y: 2.0, room: 'bunks2' }, { x: 2.5, y: 5.5, room: 'store' }, { x: 14.5, y: 5.5, room: 'store2' },
    { x: 4.5, y: 9.5, room: 'hall' }, { x: 12.5, y: 9.5, room: 'hall' }, { x: 8.5, y: 7.5, room: 'hall' },
  ],
};

// Red indicator lamps beside outer doors (always on at night; not room lighting).
export const DOOR_LAMPS = {
  block: [{ x: 4.5, y: 8.5, side: 'w' }, { x: 8.5, y: 5.5, side: 'n' }],
  wide: [{ x: 8.5, y: 12.5, side: 'w' }],
};

const OTTER = (x, y, facing, outfit, act, extra = {}) => ({ x, y, facing, outfit, act, ...extra });
const MON = (x, y, angle, state, extra = {}) => ({ x, y, angle, state, ...extra });

// Default searchlight directions for the block's corner turrets (radians, screen space: 0 = east, +pi/2 = south).
const OUT = { '0,0': -2.36, '8,0': -0.78, '0,8': 2.36, '8,8': 0.78 };

/**
 * Scene states. Every field is a look parameter only.
 *   time: 'day' | 'night' | 'dark'      moving: machine is driving north
 *   roomLights: room ceiling lamps on   genBoost: generator at full defense output
 *   turretsOn / searchlights: turret power and the (undecided) searchlight look
 *   aim: per turret searchlight angle   flashes: turrets firing this frame (index into turrets)
 *   alarm: red alarm strobe             breach: wrecked outer wall tile key
 *   darkFront: 0..1 progress of the dark era sweeping in (swallow scenes)
 */
export const SCENES = {
  day: {
    title: '1 Overcast day, peacetime',
    time: 'day', moving: true, roomLights: true, genBoost: false, turretsOn: false, searchlights: false,
    otters: [
      OTTER(6.6, 2.2, 'n', 'work', 'work'),
      OTTER(2.5, 5.0, 'e', 'work', 'carry'),
      OTTER(4.5, 3.4, 's', 'work', 'walk'),
    ],
    monsters: [],
  },
  leverBefore: {
    title: '2a Lever - before',
    time: 'night', moving: false, roomLights: true, genBoost: false, turretsOn: false, searchlights: false, alarm: true,
    otters: [
      OTTER(4.5, 5.55, 'n', 'work', 'lever'),
      OTTER(4.5, 2.3, 's', 'work', 'run'),
      OTTER(6.4, 6.4, 'w', 'work', 'run'),
    ],
    monsters: [MON(13.4, 1.2, 3.3, 'approach', { dim: true }), MON(14.6, 3.0, 3.0, 'approach', { dim: true })],
  },
  leverAfter: {
    title: '2b Lever - after',
    time: 'night', moving: false, roomLights: false, genBoost: true, turretsOn: true, searchlights: true, alarm: true, lever: true,
    aim: { '0,0': -2.2, '8,0': -0.5, '0,8': 2.5, '8,8': 0.5 },
    otters: [
      OTTER(2.5, 4.6, 'e', 'combat', 'idle'),
      OTTER(2.5, 6.5, 'e', 'combat', 'idle'),
      OTTER(4.5, 5.55, 'n', 'combat', 'lever'),
    ],
    monsters: [MON(13.4, 1.2, 3.3, 'approach'), MON(14.6, 3.0, 3.0, 'approach')],
  },
  raid: {
    title: '3 Night raid (anchored, lever down)',
    time: 'night', moving: false, roomLights: false, genBoost: true, turretsOn: true, searchlights: true, lever: true,
    // The main assault comes from the east: power and fire lean that way, the west side is left black.
    autoAim: true,
    searchOff: ['0,0', '0,8'],
    aimJitter: { '8,0': 0.12, '8,8': -0.1 },
    flashes: ['8,0', '8,8'],
    otters: [
      OTTER(7.1, 4.2, 'e', 'combat', 'aim'),
      OTTER(7.0, 6.6, 'e', 'combat', 'aim'),
      OTTER(4.6, 5.4, 'e', 'combat', 'run'),
    ],
    monsters: [
      MON(12.6, -0.4, 2.8, 'approach'), MON(14.4, 1.6, 3.0, 'approach'), MON(12.9, 7.9, 3.4, 'approach'),
      MON(14.8, 10.2, 3.6, 'approach'), MON(16.2, 4.4, 3.14, 'approach'), MON(9.15, 6.5, 3.14, 'cling'), MON(11.2, 3.5, 3.0, 'dead'),
    ],
  },
  raidWide: {
    title: 'Extra: wide base night raid',
    time: 'night', moving: false, roomLights: false, genBoost: true, turretsOn: true, searchlights: true, lever: true,
    autoAim: true,
    flashes: ['16,0', '0,12', '9,0'],
    otters: [
      OTTER(3.4, 8.6, 'e', 'combat', 'walk'),
      OTTER(6.6, 6.5, 'n', 'combat', 'aim'),
      OTTER(10.4, 6.4, 'e', 'combat', 'aim'),
      OTTER(13.5, 10.4, 'e', 'combat', 'aim'),
      OTTER(8.5, 10.6, 's', 'combat', 'run'),
      OTTER(2.6, 5.5, 'w', 'combat', 'aim'),
    ],
    monsters: [
      MON(5.2, -1.6, 1.4, 'approach'), MON(12.4, -2.3, 1.9, 'approach'), MON(19.6, 3.8, 3.0, 'approach'),
      MON(19.2, 9.6, 3.3, 'approach'), MON(11.2, 14.9, -1.7, 'approach'), MON(-2.6, 6.8, 0.1, 'approach'),
      MON(-3.1, 11.6, -0.4, 'approach'), MON(18.1, 6.6, 3.0, 'dead'),
    ],
  },
  breach: {
    title: '4 Wall breach during a chase (peacetime, moving)',
    time: 'night', moving: true, roomLights: true, genBoost: false, turretsOn: false, searchlights: false,
    breach: '8,2',
    otters: [
      OTTER(6.1, 1.9, 'w', 'work', 'flee'),
      OTTER(4.5, 3.3, 'e', 'work', 'run'),
      OTTER(2.0, 6.0, 'n', 'work', 'walk'),
    ],
    monsters: [
      MON(10.05, 3.25, -2.75, 'enter'),
      MON(9.15, 6.6, 3.14, 'cling'),
      MON(3.0, 9.25, -1.57, 'cling'), MON(-0.2, 3.5, 0, 'cling'),
    ],
  },
  dark: {
    title: '5 Dark era (moving)',
    time: 'dark', moving: true, roomLights: true, genBoost: false, turretsOn: false, searchlights: false,
    otters: [
      OTTER(1.6, 1.6, 's', 'work', 'sleep'),
      OTTER(6.8, 2.1, 'n', 'work', 'work'),
      OTTER(3.4, 4.6, 'e', 'work', 'idle'),
    ],
    monsters: [],
  },
  darkBeam: {
    title: '5v Dark era - searchlights eaten by the dark (test)',
    time: 'dark', moving: true, roomLights: true, genBoost: false, turretsOn: false, searchlights: true, beamEaten: true,
    otters: [
      OTTER(1.6, 1.6, 's', 'work', 'sleep'),
      OTTER(6.8, 2.1, 'n', 'work', 'work'),
      OTTER(3.4, 4.6, 'e', 'work', 'idle'),
    ],
    monsters: [],
  },
  swallowBefore: {
    title: '5a Swallowed - before (dark era begins)',
    // The dark has arrived: outside is already black. The monsters still clinging to the hull are solid bodies,
    // lit by the hull; black ink climbs over them from the outside (swallowed within 3 s).
    time: 'dark', moving: true, roomLights: true, genBoost: false, turretsOn: false, searchlights: false,
    otters: [
      OTTER(4.5, 3.3, 's', 'work', 'idle'),
      OTTER(2.6, 5.6, 'e', 'work', 'idle'),
      OTTER(6.4, 5.6, 'w', 'work', 'idle'),
    ],
    monsters: [
      MON(9.15, 3.3, 3.14, 'cling', { swallow: 0.35 }), MON(-0.15, 6.2, 0, 'cling', { swallow: 0.6 }),
      MON(2.6, -0.15, 1.57, 'cling', { swallow: 0.2 }), MON(6.4, 9.15, -1.57, 'cling', { swallow: 0.5 }),
    ],
  },
  swallowAfter: {
    title: '5b Swallowed - after (3 s later)',
    time: 'dark', moving: true, roomLights: true, genBoost: false, turretsOn: false, searchlights: false,
    scratches: ['8,3', '0,6'],
    otters: [
      OTTER(4.5, 3.3, 's', 'work', 'idle'),
      OTTER(2.6, 5.6, 'e', 'work', 'idle'),
      OTTER(6.4, 5.6, 'w', 'work', 'idle'),
    ],
    monsters: [],
  },
};

export const SCENE_ORDER = ['day', 'leverBefore', 'leverAfter', 'raid', 'breach', 'dark', 'darkBeam', 'swallowBefore', 'swallowAfter'];

export function defaultAim(layout, key) {
  if (layout.name === 'block') return OUT[key] ?? 0;
  const [x, y] = key.split(',').map(Number);
  const cx = layout.w / 2, cy = layout.h / 2;
  return Math.atan2(y + 0.5 - cy, x + 0.5 - cx);
}

/** Resolve a scene into a ready-to-draw description for a layout. */
export function resolveScene(sceneName, layoutName = 'block', patch = {}) {
  const s = { ...SCENES[sceneName], ...patch };
  const overrides = {};
  if (s.breach) overrides[s.breach] = 'X';
  const layout = parseLayout(layoutName, overrides);
  const turrets = layout.turrets.map((t) => {
    const key = `${t.x},${t.y}`;
    let aim = (s.aim && s.aim[key] !== undefined) ? s.aim[key] : defaultAim(layout, key);
    if (s.autoAim) {
      // Point at the nearest live monster this turret can see out toward (within ~100 deg of its default).
      const base = defaultAim(layout, key);
      const best = (s.monsters || []).filter((m) => m.state !== 'dead')
        .map((m) => ({ m, d: Math.hypot(m.x - t.cx, m.y - t.cy), a: Math.atan2(m.y - t.cy, m.x - t.cx) }))
        .filter((q) => Math.abs(Math.atan2(Math.sin(q.a - base), Math.cos(q.a - base))) < 1.75)
        .sort((p, q) => p.d - q.d)[0];
      if (best) aim = best.a + (s.aimJitter?.[key] ?? 0);
    }
    return { ...t, key, aim, beam: !(s.searchOff && s.searchOff.includes(key)), firing: !!(s.flashes && s.flashes.includes(key)) };
  });
  const lamps = LAMPS[layoutName].map((l, i) => ({ ...l, on: s.lampOn ? !!s.lampOn[i] : s.roomLights }));
  return { ...s, name: sceneName, layout, turrets, lamps, doorLamps: DOOR_LAMPS[layoutName], otters: s.otters, monsters: s.monsters };
}

// Small deterministic RNG so every screenshot is identical.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Rocks on the ground around the machine (world tiles). Ground scrolls south when moving.
export function rocks(seed = 7, count = 26) {
  const r = rng(seed);
  const out = [];
  while (out.length < count) {
    const x = -16 + r() * 41, y = -9 + r() * 27;
    if (x > -2.2 && x < 11.2 && y > -1.6 && y < 10.6) continue;
    out.push({ x, y, size: 0.25 + r() * 0.75, seed: Math.floor(r() * 1e6) });
  }
  return out;
}

/**
 * Dark-era front (swallow scenes): distance in tiles from the hull centre to the edge of the dark along screen
 * angle `an` (0 = east, +pi/2 = south). A rounded square that closes in on the hull, with small reaching tendrils
 * and a tongue that reaches over each monster being swallowed (deeper for a larger `swallow`).
 * Shared by all three approaches so the shape matches; `jitter` is a renderer's own small edge noise in tiles.
 */
export function frontRadius(sc, an, jitter = 0) {
  const L = sc.layout, cx = L.w / 2, cy = L.h / 2;
  const c = Math.abs(Math.cos(an)), s = Math.abs(Math.sin(an));
  const sq = (half, p) => half / Math.pow(Math.pow(c, p) + Math.pow(s, p), 1 / p);
  const hull = sq(L.w / 2 + 0.25, 8);
  let r = sq(L.w / 2 + 0.6 + (1 - sc.darkFront) * 2.2, 5);
  r -= Math.pow(Math.max(0, Math.sin(an * 7 + 1.3) * Math.sin(an * 3.1)), 3) * 1.4
    + Math.pow(Math.max(0, Math.sin(an * 23)), 8) * 0.7 + Math.pow(Math.max(0, Math.sin(an * 41 + 2)), 16) * 0.55 + jitter;
  r = Math.max(r, hull);
  for (const m of sc.monsters || []) {
    if (!m.swallow) continue;
    const am = Math.atan2(m.y - cy, m.x - cx), dm = Math.hypot(m.x - cx, m.y - cy);
    const da = Math.atan2(Math.sin(an - am), Math.cos(an - am));
    const w = Math.exp(-Math.pow(da / 0.17, 2));
    const target = dm + (0.4 - m.swallow) * 1.1;
    if (target < r) r -= (r - target) * w;
  }
  return r;
}
