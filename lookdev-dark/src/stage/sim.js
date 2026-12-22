// The stage: a small stand-in for the real game. It owns a plain "world state", advances it in fixed steps of 1/60 s with
// seeded random generators, and hands the view a draw list. The view below it only draws: swap this file for the real
// game state and the picture stays the same.
// Same scene + same number of steps = same state. The draw list is one object that is reused.
import { rng } from '../core/rng.js';
import { standHeight, GROUND_Y } from '../core/layout.js';
import { createDark, DARK } from './dark.js';

export const DT = 1 / 60;
const TAU = Math.PI * 2;
const BRAKE = 0.8, ROLL = 1.6; // seconds from full speed to a stop; how long it still rolls when the engine dies
const ANCHOR = 5; // seconds to anchor or to depart (docs/DECISIONS.md)
const GAIT_HZ = 3, GAIT_FREEZE = 0.36; // monsters move in a freeze and a dart, three times a second
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const turn = (from, to, max) => { let d = ((to - from + Math.PI) % TAU + TAU) % TAU - Math.PI; if (d > max) d = max; if (d < -max) d = -max; return from + d; };
const prune = (arr, drop) => { let n = 0; for (let i = 0; i < arr.length; i++) if (!drop(arr[i])) arr[n++] = arr[i]; arr.length = n; };

export function createSim(cfg, seed = 20261222) {
  const R = rng(seed), RG = rng(seed ^ 0x9e3779b9); // one stream for the monsters, one for the gaze
  const map = cfg.map, DIR = { x: 0, y: -1 }, mid = { x: map.w / 2, z: map.h / 2 };
  const s = {
    step: 0, time: 0, travel: 0, offX: 0, offY: 0, speed: cfg.depart ? 0 : cfg.speed, stood: 0, lost: -1, caught: -1,
    monsters: [], under: [], otters: [], gaze: { phase: 0, interval: cfg.gaze ? cfg.gaze.first : 1e9, state: 'run', events: [], last: false },
  };
  const dark = createDark(mid);

  // ---- rooms: the farthest from the generator goes dark first
  const rooms = [];
  {
    let gx = 0, gy = 0, gn = 0;
    map.rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === 'G') { gx += x + 0.5; gy += y + 0.5; gn++; } });
    const acc = new Map();
    map.rooms.forEach((row, y) => row.forEach((name, x) => { if (!name) return; const a = acc.get(name) || { name, sx: 0, sy: 0, n: 0 }; a.sx += x + 0.5; a.sy += y + 0.5; a.n++; acc.set(name, a); }));
    for (const a of acc.values()) rooms.push({ name: a.name, dist: Math.hypot(a.sx / a.n - gx / gn, a.sy / a.n - gy / gn), level: 1 });
    rooms.sort((a, b) => b.dist - a.dist);
    s.heart = { x: gx / gn, y: gy / gn };
    // [Claude, for testing] the first room goes out 2 s after the machine stands, the hall round the heart at 13 s
    rooms.forEach((r, i) => { r.out = 2 + (11 * i) / (rooms.length - 1); r.back = 0.15 + (0.24 * (rooms.length - 1 - i)); });
  }
  s.gen = 1;

  // ---- the crew
  cfg.crew.forEach((o, i) => s.otters.push({ id: i, x: o.x, y: o.y, face: o.face, act: o.act, phase: i * 2.3, o, way: null, leave: 1e9 }));
  const roomAt = (x, y) => (map.rooms[Math.floor(y)] || [])[Math.floor(x)];
  if (cfg.fuel) for (const o of s.otters) { const r = rooms.find((q) => q.name === roomAt(o.o.home[0][0], o.o.home[0][1])) || rooms[0]; o.leave = r.out - 0.5 + o.id * 0.35; }
  function stepCrew() {
    for (const o of s.otters) {
      o.phase += DT;
      const c = o.o;
      if (cfg.fuel && (s.stood >= o.leave || o.way) && s.caught < 0) {
        // the light behind them goes out: they walk to the heart and stay there [Claude, for testing]
        if (!o.way) o.way = c.home.slice();
        if (o.way.length) {
          const [x, y] = o.way[0], d = Math.hypot(x - o.x, y - o.y), v = 2.3 * DT;
          if (d <= v) { o.x = x; o.y = y; o.way.shift(); } else { o.x += ((x - o.x) / d) * v; o.y += ((y - o.y) / d) * v; o.face = turn(o.face, Math.atan2(y - o.y, x - o.x), 9 * DT); }
          o.act = 'walk';
        } else { o.act = 'stand'; o.face = turn(o.face, Math.atan2(s.heart.y - o.y, s.heart.x - o.x), 4 * DT); }
        continue;
      }
      if (o.way || !c.walk) continue;
      const T = c.walk.go + c.walk.stay, u = (s.time + c.walk.offset) % (2 * T), leg = u < T ? 0 : 1, v = u - leg * T, a = leg ? c.walk.b : c.walk.a, b = leg ? c.walk.a : c.walk.b;
      if (v < c.walk.go) { const f = v / c.walk.go; o.x = a.x + (b.x - a.x) * f; o.y = a.y + (b.y - a.y) * f; o.face = Math.atan2(b.y - a.y, b.x - a.x); o.act = 'walk'; }
      else { o.x = b.x; o.y = b.y; o.face = turn(o.face, b.face, 5 * DT); o.act = c.act; }
    }
  }

  // ---- monsters that are still there when the dark comes. Rule: from the moment it begins they are swallowed and gone
  // within 3 s and do no harm. They come for the machine, and stop when the edge is near.
  const F = dark.D.front;
  if (cfg.monsters) for (let i = 0; i < cfg.monsters; i++) {
    const along = -36 + 13 * R(), across = (R() - 0.5) * 34 + 1;
    s.monsters.push({ id: i + 1, x: mid.x + F.x * along - F.z * across, y: mid.z + F.z * along + F.x * across, face: DARK.dir, act: 'walk', phase: R() * 10, size: 0.84 + R() * 0.22, speed: 2.1 + R() * 0.8, pause: false, froze: false, react: 5.5 + 3 * R() });
  }
  function stepMonsters() {
    for (const m of s.monsters) {
      m.phase += DT;
      const ahead = (m.x - mid.x) * F.x + (m.y - mid.z) * F.z - F.pos; // tiles the edge still has to go
      if (ahead < -0.25) { m.gone = true; s.under.push({ x: m.x, y: m.y, t0: s.time, size: m.size, id: m.id }); continue; }
      if (ahead < m.react) { m.froze = true; m.act = 'wait'; m.pause = false; m.face = turn(m.face, DARK.dir + Math.PI, 7 * DT); }
      else {
        const dx = mid.x - m.x, dy = mid.z - m.y, d = Math.hypot(dx, dy), dart = (m.phase * GAIT_HZ) % 1 >= GAIT_FREEZE;
        // none of them gets to the wall any more: the dark is faster
        const near = Math.hypot(Math.max(0, Math.abs(dx) - map.w / 2), Math.max(0, Math.abs(dy) - map.h / 2)) < 4.6;
        if (dart && !near) { const v = (m.speed * DT) / (1 - GAIT_FREEZE); m.x += (dx / d) * v; m.y += (dy / d) * v; if (m.pause) m.face = Math.atan2(dy, dx); }
        m.pause = !dart; m.act = 'walk';
      }
      if (m.froze) { m.x -= DIR.x * s.speed * DT; m.y -= DIR.y * s.speed * DT; } // it stands on the ground, the machine drives on
    }
    prune(s.monsters, (m) => m.gone);
    for (const u of s.under) { u.x -= DIR.x * s.speed * DT; u.y -= DIR.y * s.speed * DT; }
    prune(s.under, (u) => s.time - u.t0 > 1.5);
  }

  // ---- the shallow gaze: a sheen that passes follows the machine: rarely and far off at full speed, more often while it
  // slows, and closing in round the hull while it stands (docs/ART_DIRECTION.md 3.4; the numbers are for testing)
  const hull = { hx: map.w / 2 + 2.6, hy: map.h / 2 + 0.8 };
  const used = () => clamp01(s.stood / cfg.grace);
  const pause = (state) => (state === 'run' ? 20 + RG() * 20 : state === 'slow' ? 6 + RG() * 4 : (3.0 - 2.0 * used()) * (0.85 + RG() * 0.3));
  function pass(a, out, back, len, sweep, dur, width, strength) {
    const reach = Math.min(hull.hx / Math.max(1e-3, Math.abs(Math.cos(a))), hull.hy / Math.max(1e-3, Math.abs(Math.sin(a)))), radius = back + reach + out;
    s.gaze.events.push({ x: mid.x - Math.cos(a) * back, y: mid.z - Math.sin(a) * back, radius, angle: a, span: len / (2 * radius), sweep, t0: s.time, dur, width, ghost: 0.5 + RG() * 0.4, strength });
  }
  function stepGaze() {
    const G = s.gaze, full = cfg.speed;
    prune(G.events, (e) => s.time - e.t0 >= e.dur);
    if (s.lost >= 0) {
      // it has what it came for: nothing passes any more, until one last slow look over the place [Claude, for testing]
      if (!G.last && s.lost > DARK.lid + DARK.still + DARK.sink * 0.55) { G.last = true; pass(-0.6, -19, 22, 46, 13, 3.6, 0.16, 1.1); }
      return;
    }
    const state = s.speed >= full * 0.98 ? 'run' : s.speed > 0.02 ? 'slow' : 'stop';
    if (state !== G.state) { G.state = state; G.interval = Math.min(G.interval, pause(state)); }
    G.phase += DT / G.interval;
    if (G.phase < 1) return;
    G.phase -= 1;
    const k = state === 'stop' ? used() : 0, a = state === 'run' && s.time < 12 ? -0.35 : RG() * TAU;
    if (state === 'stop') pass(a, 7.5 - 6.0 * k + RG() * 1.2, 1 + RG() * 5, 13 + RG() * 8, -(1.6 + RG() * 1.4), 3.0 + RG(), 0.1 + 0.05 * RG(), 1.2 + 0.9 * k);
    else pass(a, 7 + RG() * 3, 14 + RG() * 16, 24 + RG() * 10, (RG() < 0.5 ? -1 : 1) * (3.5 + RG() * 2), 6.0 + RG() * 1.6, 0.12 + RG() * 0.05, 1);
    G.interval = pause(state);
  }

  // ---- one step
  const g = { front: 0, side: 0, speed: 0, stood: 0, may: cfg.grace, lost: -1, caught: -1, host: !!cfg.host };
  const departed = cfg.depart ? cfg.depart.from * ANCHOR : 0; // seconds until the anchors are folded
  function step() {
    s.step++;
    s.time = s.step * DT;
    const t = s.time, dead = !!cfg.fuel && t >= cfg.fuel.out && s.caught < 0;
    const drive = t >= departed && !dead && !(cfg.anchor && t >= cfg.anchor.at - BRAKE);
    const rate = cfg.speed / (dead ? ROLL : s.caught >= 0 ? 1.3 : BRAKE), want = drive ? cfg.speed : 0;
    s.speed += Math.max(-DT * rate, Math.min(DT * rate, want - s.speed));
    s.travel += s.speed * DT; s.offX += DIR.x * s.speed * DT; s.offY += DIR.y * s.speed * DT;
    if (dead && s.speed < 0.01) s.stood += DT;
    if (cfg.fuel && cfg.fuel.back && s.caught < 0 && s.stood >= cfg.fuel.back) s.caught = 0; else if (s.caught >= 0) s.caught += DT;
    if (s.lost >= 0) s.lost += DT; else if (s.stood >= cfg.grace) { s.lost = 0; s.stood = cfg.grace; }
    // lights: without fuel they go one after the other from the outside in, the heart last; back they come from the heart out
    for (const r of rooms) {
      const on = s.caught >= 0 ? s.caught >= r.back : !(cfg.fuel && s.stood >= r.out);
      r.level = clamp01(r.level + (on ? DT / 0.7 : -DT / 1.1));
    }
    const heart = !cfg.fuel || s.caught >= 0 ? 1 : s.stood < 0.01 ? (dead ? 0.8 : 1) : s.lost < 0 ? 0.8 - 0.32 * used() : 0.48 * (1 - smooth((s.lost - DARK.lid * 0.72) / (DARK.lid * 0.4)));
    s.gen += (heart - s.gen) * Math.min(1, DT * (s.caught >= 0 ? 5 : 2.5));
    stepCrew();
    const edge = cfg.dusk || cfg.dawn;
    g.front = edge ? edge.at - t : 0; g.side = cfg.dusk ? 1 : cfg.dawn ? -1 : 0;
    g.speed = s.speed / cfg.speed; g.stood = s.stood; g.lost = s.lost; g.caught = s.caught;
    dark.step(DT, g);
    if (cfg.monsters) stepMonsters();
    if (cfg.gaze) stepGaze();
  }
  const anchorNow = () => (cfg.depart ? clamp01(cfg.depart.from - s.time / ANCHOR) : cfg.anchor ? clamp01((s.time - cfg.anchor.at) / ANCHOR) : 0);

  // ---- the draw list: ONE object, rewritten in place; items come from pools that only ever grow
  const pools = { otters: [], monsters: [], turrets: [], gaze: [], lumps: [] };
  const item = (name, i) => pools[name][i] || (pools[name][i] = {});
  const fit = (name, arr, n) => { const pool = pools[name]; arr.length = n; for (let i = 0; i < n; i++) arr[i] = pool[i]; };
  const list = {
    time: 0, map, fade: 1, safe: false,
    // light is looks only. tier: which sky lies over the land where the dark is not; gen: the heart; lamps: the headlights;
    // eaten: how far the dark shortens their beams
    light: { tier: cfg.sky, late: 0, rooms: { default: { warm: 1 } }, home: 0.92, gen: 1, headlights: 0, eaten: cfg.sky === 'dark' ? 1 : 0 },
    machine: { speed: 0, travel: 0, dir: DIR, offset: { x: 0, y: 0 }, anchor: 0, pods: map.pods, modules: map.modules, engine: 1 },
    ground: { life: 1 },
    camera: { x: cfg.camera.x, y: cfg.camera.y, tilt: 80, zoom: cfg.camera.zoom },
    otters: [], monsters: [], turrets: [], gaze: [], racks: cfg.racks.map((r) => ({ ...r, kits: r.w })),
    dark: dark.D,
  };
  for (const r of rooms) list.light.rooms[r.name] = { warm: 1 };
  cfg.turrets.forEach((t, i) => Object.assign(item('turrets', i), { x: t.x, y: t.y, kind: t.kind, on: false, aim: t.home, sinceShot: -1 }));
  fit('turrets', list.turrets, cfg.turrets.length);

  function drawList(tilt = 80) {
    const t = s.time, L = list.light, M = list.machine, now = t - (cfg.skip || 0);
    list.time = t; list.camera.tilt = tilt;
    // a scene that starts over does so in the dark between two breaths, never with a cut
    list.fade = cfg.loop ? smooth(now / 0.7) * smooth((cfg.loop - now) / 0.8) : 1;
    for (const r of rooms) L.rooms[r.name].warm = smooth(r.level);
    L.gen = s.gen;
    L.late = cfg.dusk ? clamp01(t / cfg.dusk.at) : cfg.dawn ? clamp01(t / cfg.loop) : 0;
    const lamps = cfg.fuel ? (s.caught >= 0 ? smooth(s.caught / 0.5) : t < cfg.fuel.out ? 1 : Math.max(0, 1 - (t - cfg.fuel.out) / 2.4) ** 1.5 * 0.9 + 0) : cfg.depart ? smooth((t - departed + 1.2) / 0.8) : cfg.dawn ? 1 - smooth((t - cfg.dawn.at - 1) / 1.5) : 1;
    L.headlights = lamps;
    // the front crosses the headlamps when it stands at the machine's nose
    const nose = -mid.z * F.z; L.eaten = cfg.dusk ? smooth((F.pos - nose + 3) / 7) : cfg.dawn ? 1 - smooth((F.pos - nose + 3) / 7) : 1;
    M.speed = s.speed; M.travel = s.travel; M.offset.x = s.offX; M.offset.y = s.offY; M.anchor = anchorNow();
    M.engine = cfg.fuel && t >= cfg.fuel.out && s.caught < 0 ? 0 : 1;
    let n = 0;
    for (const o of s.otters) Object.assign(item('otters', n++), { id: o.id, x: o.x, y: o.y, h: 0, facing: o.face, act: o.act, phase: o.phase });
    fit('otters', list.otters, n);
    n = 0;
    for (const m of s.monsters) Object.assign(item('monsters', n++), { id: m.id, x: m.x, y: m.y, h: standHeight(map, m.x, m.y), facing: m.face, act: m.act, phase: m.phase, since: 9, size: m.size, hit: 0, pause: m.pause, still: m.froze });
    fit('monsters', list.monsters, n);
    n = 0;
    for (const u of s.under) {
      // caught: the shape stands under the sheet, jerks, and is pressed flat
      const a = t - u.t0, k = 1 - smooth((a - 0.55) / 0.75), j = Math.floor(a * 9), q = (v) => (((Math.sin(u.id * 91.7 + j * 47.3 + v) * 43758.5) % 1) + 1) % 1 - 0.5;
      Object.assign(item('lumps', n++), { x: u.x + q(1) * 0.34 * k, y: u.y + q(2) * 0.34 * k, r: 0.62 * u.size * (1 + 0.25 * (1 - k)), h: (0.95 + q(3) * 0.5) * u.size * k });
    }
    fit('lumps', dark.D.lumps, n);
    n = 0;
    for (const e of s.gaze.events) {
      const u = (t - e.t0) / e.dur;
      Object.assign(item('gaze', n++), { x: e.x, y: e.y, radius: e.radius + e.sweep * (u - 0.5), angle: e.angle, span: e.span, width: e.width, ghost: e.ghost, strength: e.strength * smooth(u / 0.28) * smooth((1 - u) / 0.34) });
    }
    fit('gaze', list.gaze, n);
    return list;
  }
  // scenes that join in later play their beginning unseen
  for (let i = 0, n = Math.round((cfg.skip || 0) / DT); i < n; i++) step();
  return { state: s, step, drawList, zoom: (z) => { list.camera.zoom = z; }, get now() { return s.time - (cfg.skip || 0); }, loop: cfg.loop };
}
export { GROUND_Y };
