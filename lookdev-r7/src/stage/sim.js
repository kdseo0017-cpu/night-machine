// The stage: a small stand-in for the real game. It owns a plain "world state", advances it in fixed
// steps of 1/60 s with seeded random generators, and hands the view a draw list.
// This is the ONLY place in the mock-up that knows rules (who stands where, when a blow lands, what the
// lever switches, when the gaze passes). The view below it only draws. Swap this file for the real game
// state and the picture stays the same.
//
// Everything is deterministic: same scene options + same number of steps = same state.
// The draw list is one object that is reused: no new objects are made per frame.
import { rng } from '../core/rng.js';
import { standHeight, WALL_H, GROUND_Y } from '../core/layout.js';
import { withBreach } from './maps.js';
import { placementPreview } from './sight.js';
import { createArsenal } from './arsenal.js';
import { createEvents } from './events.js';

export const DT = 1 / 60;
const FIRST_STRIKE = 0.3; // seconds between reaching a spot and the first blow (decision 2026-12-20)
const ROOM_SWITCH = 2.0; // the rooms change from the farthest one toward the generator over about 2 s
const CABLE_RUN = 1.5; // [mock-up value] the glow runs from the generator to the farthest turret in this time
const GAIT_HZ = 3, GAIT_FREEZE = 0.36; // [mock-up values] monsters move in a freeze and a dart, three times a second
const SHATTER = 0.09; // [mock-up value] a killed monster recoils for this long, then breaks into fragments and ash
const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const BRAKE = 0.8; // seconds from full speed to a stop (and back)

const turn = (from, to, max) => {
  let d = ((to - from + Math.PI) % TAU + TAU) % TAU - Math.PI;
  if (d > max) d = max;
  if (d < -max) d = -max;
  return from + d;
};

/** Burst fire: shots at start + k * period + offsets[j]. */
function schedule(start, period, offsets) {
  return { start, period, offsets, k: 0, j: 0, next: start + offsets[0] };
}
function advance(sc) {
  sc.j++;
  if (sc.j >= sc.offsets.length) { sc.j = 0; sc.k++; }
  sc.next = sc.start + sc.k * sc.period + sc.offsets[sc.j];
}
/** A start time such that shot number j of some burst lands exactly at `at` (so a chosen frame shows a flash). */
export const startFor = (at, period, offset) => {
  const s = at - offset;
  return s - Math.floor(s / period) * period;
};
/** Remove the items for which drop(item) is true, in place. */
function prune(arr, drop) {
  let n = 0;
  for (let i = 0; i < arr.length; i++) if (!drop(arr[i])) arr[n++] = arr[i];
  arr.length = n;
}

export function createSim(cfg, seed = 20261220) {
  const R = rng(seed), RG = rng(seed ^ 0x9e3779b9); // one stream for the raid, one for the gaze
  const RW = rng(seed ^ 0x51ed270b); // one for the weapons of the firing range
  const s = {
    step: 0, time: 0, map: cfg.map, travel: 0, offX: 0, offY: 0, speed: cfg.moving ? cfg.speed : 0, nextId: 1,
    monsters: [], otters: [], turrets: [], shots: [], shells: [], blasts: [], puffs: [],
    breachAt: cfg.breach && cfg.breach.on ? cfg.breach.at : null, breached: false, mortarK: 0,
    gaze: { phase: 0, interval: cfg.gaze ? cfg.gaze.first : 1e9, state: 'run', events: [] },
  };
  const A = cfg.attack;
  // The travel direction: a unit vector in map coordinates (x right, y down). 0 degrees = the top of the screen,
  // clockwise. The MVP only ever drives "up"; the value is here so that nothing has to change when it turns.
  const DIR = { x: Math.sin(cfg.dir || 0), y: -Math.cos(cfg.dir || 0) };
  const taken = new Set(); // one monster per tile
  const key = (x, y) => `${Math.floor(x)},${Math.floor(y)}`;

  // ------------------------------------------------------------------ the lever and what it switches
  const leverAt = cfg.lever === 'down' ? -1e6 : cfg.leverAt ?? 1e9;
  const down = () => s.time >= leverAt;
  // rooms: name, distance from the generator (the farthest room changes first)
  const rooms = [];
  {
    let gx = 0, gy = 0, gn = 0;
    cfg.map.rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === 'G') { gx += x + 0.5; gy += y + 0.5; gn++; } });
    const acc = new Map();
    cfg.map.rooms.forEach((row, y) => row.forEach((name, x) => {
      if (!name) return;
      const a = acc.get(name) || { name, sx: 0, sy: 0, n: 0 };
      a.sx += x + 0.5; a.sy += y + 0.5; a.n++;
      acc.set(name, a);
    }));
    let far = 1e-6;
    for (const a of acc.values()) { a.dist = gn ? Math.hypot(a.sx / a.n - gx / gn, a.sy / a.n - gy / gn) : 0; far = Math.max(far, a.dist); }
    for (const a of acc.values()) rooms.push({ name: a.name, delay: ROOM_SWITCH * (1 - a.dist / far) });
  }

  // ------------------------------------------------------------------ monsters
  function monster(role, slot, x, y) {
    const m = {
      id: s.nextId++, role, slot, x, y, h: standHeight(s.map, x, y), face: Math.PI, act: 'walk',
      phase: R() * 10, since: 9, cool: 0, hp: role === 'roamer' ? A.roamerHp : 1e9, hit: 0,
      size: 0.84 + R() * 0.16, speed: 2.3 + R() * 0.9, wob: R() * TAU, period: 1.05 + R() * 0.45,
      arrived: false, path: null, hold: 0, lane: null, homeSlot: null, pause: false, tough: false, end: 'death',
    };
    if (A.mortal) {
      // [firing-range test values] every monster can die; one in a few is a tough one that outlives a single rocket
      m.tough = R() < A.mortal.toughShare;
      m.hp = m.tough ? A.mortal.toughHp : A.mortal.hp;
      if (m.tough) m.size = 1.12 + R() * 0.08;
      if (role !== 'roamer') m.homeSlot = slot;
    }
    s.monsters.push(m);
    return m;
  }
  // where newcomers appear (just off the screen) and where they head for; a lane keeps the two on one side
  const ZOOM = cfg.camera.zoom || 1, HX = 26.7 / ZOOM + 0.8, HY = 15 / ZOOM + 1.5; // half the picture, in tiles, and a little more
  const edge = (lane) => {
    if (lane.from === 'south') return { x: cfg.camera.x + (R() - 0.5) * 44 / ZOOM, y: cfg.camera.y + HY + R() * 5 };
    if (lane.from === 'north') return { x: cfg.camera.x + (R() - 0.5) * 44 / ZOOM, y: cfg.camera.y - HY - R() * 5 };
    if (lane.from === 'west') return { x: cfg.camera.x - HX - R() * 4, y: cfg.camera.y + (R() - 0.5) * 30 / ZOOM };
    return { x: cfg.camera.x + HX + R() * 5, y: cfg.camera.y + (R() - 0.5) * 34 / ZOOM };
  };
  // a newcomer for a spot on a wall comes in from that wall's side when the scene has lanes on every side
  const laneFor = (slot) => (slot && slot.side && A.lanes.find((l) => l.from === slot.side)) || pickLane();
  function pickLane() {
    let u = R() * A.lanes.reduce((a, l) => a + l.weight, 0);
    for (const l of A.lanes) { u -= l.weight; if (u <= 0) return l; }
    return A.lanes[0];
  }
  const rally = (lane) => ({ x: lane.x + (R() - 0.5) * lane.rx, y: lane.y + (R() - 0.5) * lane.ry, face: lane.face });
  function roamer(initial) {
    const lane = pickLane(), e = edge(lane), slot = rally(lane);
    const m = monster('roamer', slot, e.x, e.y);
    m.lane = lane;
    if (initial) {
      // the attack is already under way when the scene starts: spread the first wave along its approach
      const f = A.late ? 1 : 0.15 + R() * 0.8;
      m.x = slot.x + (e.x - slot.x) * f;
      m.y = slot.y + (e.y - slot.y) * f;
    }
    return m;
  }
  const vacant = []; // spots in a crowd that fell empty: newcomers fill them first
  let total = 0; // the number of monsters is pinned: dying ones count, and every one that leaves is replaced at once
  if (A) {
    for (const c of A.crowds) {
      c.members = [];
      c.strikers.forEach((sl) => {
        const d = A.drag ? 0 : (A.late ? 22 : 2) + R() * 10;
        c.members.push(monster('striker', sl, sl.x - Math.cos(sl.face) * d + (R() - 0.5) * d * 0.4, sl.y - Math.sin(sl.face) * d + (R() - 0.5) * d * 0.5));
        taken.add(key(sl.x, sl.y));
      });
      c.rows.forEach((row, ri) => row.forEach((sl) => {
        const d = A.drag ? 0 : (A.late ? 24 : 7) + ri * 5 + R() * 13;
        c.members.push(monster('pusher', sl, sl.x - Math.cos(sl.face) * d + (R() - 0.5) * d * 0.4, sl.y - Math.sin(sl.face) * d + (R() - 0.5) * d * 0.6));
        taken.add(key(sl.x, sl.y));
      }));
    }
    for (let i = 0; i < A.roamers; i++) roamer(true);
    if (A.drag) for (const m of s.monsters) if (m.role !== 'roamer') arrive(m);
    // the raid has not begun yet: everyone waits off the screen until the alarm
    if (A.holdUntil) for (const m of s.monsters) m.hold = A.holdUntil + R() * 0.8;
    total = s.monsters.length;
  }

  function arrive(m) {
    m.arrived = true;
    m.x = m.slot.x;
    m.y = m.slot.y;
    if (m.path && m.path.length) {
      const next = m.path.shift();
      m.hold = next.hold || 0;
      m.slot = next;
      m.arrived = false;
      return;
    }
    m.face = m.slot.face ?? m.face;
    if (m.role === 'striker') { m.act = 'wait'; m.cool = m.cool > 0 ? m.cool : FIRST_STRIKE; }
    else if (m.role === 'pusher') m.act = 'push';
    else if (m.role === 'roamer') {
      // no queueing: a newcomer takes a free spot on the wall if there is one, otherwise it mills about
      const free = A.spare.find((sl) => !taken.has(key(sl.x, sl.y)));
      if (free) {
        taken.add(key(free.x, free.y));
        m.role = 'striker';
        m.hp = 1e9;
        m.slot = free;
        m.arrived = false;
      } else {
        m.slot = rally(m.lane);
        m.arrived = false;
      }
    } else m.act = 'wait';
  }

  function stepMonsters() {
    const drive = s.speed;
    for (const m of s.monsters) {
      m.phase += DT;
      if (m.hit > 0) m.hit = Math.max(0, m.hit - DT * 7);
      if (m.act === 'dying') { m.since += DT; continue; }
      if (!m.arrived) {
        if (m.hold > 0) { m.hold -= DT; m.act = 'wait'; continue; }
        const dx = m.slot.x - m.x, dy = m.slot.y - m.y, d = Math.hypot(dx, dy);
        // Stop-motion gait (round 5): a short freeze, then a dart, three times a second. The mean speed is the
        // same as before; the body turns to its new heading in one snap at the start of each dart.
        const dart = (m.phase * GAIT_HZ) % 1 >= GAIT_FREEZE;
        const v = dart ? (m.speed * (m.role === 'invader' ? 0.55 : A.drag && m.role === 'roamer' ? 0.35 : 1) * DT) / (1 - GAIT_FREEZE) : 0;
        m.act = 'walk';
        if (dart && d <= v) arrive(m);
        else if (dart) {
          const lat = Math.sin(m.phase * 1.9 + m.wob) * 0.5 * Math.min(1, d / 5) * DT;
          const ux = dx / d, uy = dy / d;
          m.x += ux * v - uy * lat;
          m.y += uy * v + ux * lat;
          // while the machine drives, everything outside also has to keep up with it
          if (m.pause) m.face = Math.atan2(uy * m.speed + DIR.y * drive, ux * m.speed + DIR.x * drive);
        }
        m.pause = !dart;
      } else if (m.role === 'striker') {
        m.cool -= DT;
        if (m.act === 'strike') { m.since += DT; if (m.since > 0.5) m.act = 'wait'; }
        if (m.cool <= 0) {
          m.act = 'strike';
          m.since = 0;
          m.cool = m.period;
          s.puffs.push({ id: s.nextId++, kind: 'strike', x: m.x + Math.cos(m.face) * 0.5, y: m.y + Math.sin(m.face) * 0.5, h: m.h + 0.35, t0: s.time + 0.2 });
        }
      }
      m.h += (standHeight(s.map, m.x, m.y) - m.h) * Math.min(1, DT * 10);
    }
    // the dead leave, and each one is replaced at once (off the screen), so the count never moves
    for (let i = s.monsters.length - 1; i >= 0; i--) {
      const m = s.monsters[i];
      if (m.act === 'dying' && m.since > SHATTER) {
        s.puffs.push({ id: s.nextId++, kind: m.end, x: m.x, y: m.y, h: m.h, t0: s.time });
        s.monsters.splice(i, 1);
        if (m.role !== 'roamer' && m.homeSlot) vacant.push({ role: m.role, slot: m.homeSlot });
      }
    }
    while (A && s.monsters.length < total) {
      const v = vacant.shift();
      if (v) { const e = edge(laneFor(v.slot)), n = monster(v.role, v.slot, e.x, e.y); n.homeSlot = v.slot; }
      else roamer(false);
    }
  }
  const kill = (m, end = 'death') => { if (m.act !== 'dying') { m.act = 'dying'; m.since = 0; m.end = end; } };
  /** Damage is a simple effects value, not a rule. `end` says how the body goes: 'death' (fragments and ash) or 'burn' (ash only). */
  const hurt = (m, dmg, end = 'death') => {
    if (m.act === 'dying') return false;
    m.hit = 1;
    m.hp -= dmg;
    if (m.hp <= 0) { kill(m, end); return true; }
    return false;
  };

  // ------------------------------------------------------------------ shooters
  function pickTarget(sx, sy, arc, range, salt) {
    // an intruder inside the walls comes first
    let best = null, bestScore = 1e9;
    for (const m of s.monsters) {
      if (m.act === 'dying') continue;
      const d = Math.hypot(m.x - sx, m.y - sy);
      if (m.role === 'invader' && d < 7 && Math.abs(m.x - sx) < 1.2) return m;
      if (d > range || !arc(m)) continue;
      const score = (m.role === 'roamer' ? 0 : 6) + d + ((m.id * 7 + salt * 13) % 5) * 1.3;
      if (score < bestScore) { bestScore = score; best = m; }
    }
    return best;
  }
  function fire(x, y, h, t, at, kind, muzzleLen, muzzleH) {
    const a = Math.atan2(t.y - y, t.x - x);
    s.shots.push({ x0: x + Math.cos(a) * muzzleLen, y0: y + Math.sin(a) * muzzleLen, h0: h + muzzleH, x1: t.x, y1: t.y, h1: t.h + 0.22, t0: at, kind });
    t.hit = 1;
    // otter guns hit half as well on chasers while the machine runs (decision 2026-12-20)
    if (t.role === 'roamer' || A.mortal) { t.hp -= kind === 'turret' ? 1.4 : s.speed > 0.1 ? 0.5 : 1; if (t.hp <= 0) kill(t); }
  }

  if (cfg.shooters) cfg.shooters.forEach((o, i) => {
    const face = o.face, ox = o.x + 0.5, oy = o.y + 0.5;
    s.otters.push({
      id: i, x: ox, y: oy, h: standHeight(s.map, ox, oy), face, outfit: 'combat', act: 'aim', phase: i * 1.7,
      home: face, target: null, firedAt: -9, sched: schedule(o.start, o.period, [0, 0.13, 0.26]), chore: null,
      arc: (m) => Math.cos(Math.atan2(m.y - oy, m.x - ox) - face) > 0.45 && Math.abs(m.x - ox) > 1.6,
    });
  });
  if (cfg.chores) cfg.chores.forEach((o, i) => s.otters.push({ id: i, x: o.x, y: o.y, h: 0, face: o.face, outfit: 'work', act: o.act, phase: i * 2.3, chore: o, firedAt: -9 }));
  for (const [i, t] of (cfg.turrets || []).entries()) {
    const cx = t.x + 0.5, cy = t.y + 0.5;
    s.turrets.push({
      ...t, id: i, cx, cy, aim: t.home, target: null, firedAt: -9, beam: { x: 0, y: 0, h: GROUND_Y }, hasBeam: false, lamp: 0, on: false,
      sched: t.kind === 'basic' && t.firing ? schedule(t.start, t.period, [0, 0.1, 0.2, 0.3, 0.4]) : null,
      arc: (m) => Math.cos(Math.atan2(m.y - cy, m.x - cx) - t.home) > 0.2 && Math.hypot(m.x - cx, m.y - cy) > 2.2,
    });
  }
  const intruderNear = (o) => { for (const m of s.monsters) if (m.role === 'invader' && Math.abs(m.x - o.x) < 1.2 && Math.hypot(m.x - o.x, m.y - o.y) < 7) return true; return false; };

  function stepShooters() {
    const combat = down();
    for (const o of s.otters) {
      o.phase += DT;
      if (o.outfit !== 'combat') {
        const c = o.chore;
        if (c.walk) {
          // back and forth between two spots, stopping to work at each end
          const T = c.walk.go + c.walk.stay, u = (s.time + c.walk.offset) % (2 * T), leg = u < T ? 0 : 1, v = u - leg * T;
          const a = leg ? c.walk.b : c.walk.a, b = leg ? c.walk.a : c.walk.b;
          if (v < c.walk.go) {
            const f = v / c.walk.go;
            o.x = a.x + (b.x - a.x) * f; o.y = a.y + (b.y - a.y) * f;
            o.face = Math.atan2(b.y - a.y, b.x - a.x);
            o.act = 'walk';
          } else { o.x = b.x; o.y = b.y; o.face = turn(o.face, b.face, 5 * DT); o.act = c.act; }
        }
        continue;
      }
      if (!o.target || o.target.act === 'dying' || !s.monsters.includes(o.target) || (o.target.role !== 'invader' && intruderNear(o))) o.target = pickTarget(o.x, o.y, o.arc, 15, o.id);
      const want = o.target ? Math.atan2(o.target.y - o.y, o.target.x - o.x) : o.home;
      o.face = turn(o.face, want, 6 * DT);
      while (o.sched.next <= s.time + 1e-9) {
        if (o.target && Math.abs(turn(o.face, want, 9) - o.face) < 0.4) { fire(o.x, o.y, o.h, o.target, o.sched.next, 'rifle', 0.62, 0.5); o.firedAt = o.sched.next; }
        advance(o.sched);
      }
    }
    for (const t of s.turrets) {
      t.on = combat && !t.off;
      t.hasBeam = false;
      if (!t.on) { t.lamp = 0; continue; }
      if (t.kind === 'mortar') {
        const M = cfg.mortar;
        if (!M) continue;
        const k = s.mortarK, at = M.first + k * M.period;
        const tg = M.targets[k % M.targets.length];
        t.aim = turn(t.aim, Math.atan2(tg[1] - t.cy, tg[0] - t.cx), 1.5 * DT);
        if (at <= s.time + 1e-9) {
          s.shells.push({ id: s.nextId++, kind: 'mortar', x0: t.cx + Math.cos(t.aim) * 0.35, y0: t.cy + Math.sin(t.aim) * 0.35, x1: tg[0], y1: tg[1], t0: at, flight: M.flight, done: false });
          t.firedAt = at;
          s.mortarK++;
        }
        continue;
      }
      // [ops test value, round 5] The searchlight stays off while no monster is in range; it comes on and follows
      // when a target appears. Every switched-on turret watches its arc; only the scripted ones also shoot.
      if (!t.target || t.target.act === 'dying' || !s.monsters.includes(t.target) || Math.hypot(t.target.x - t.cx, t.target.y - t.cy) > 13) t.target = pickTarget(t.cx, t.cy, t.arc, 11.5, t.id + 5);
      if (t.target) {
        const want = Math.atan2(t.target.y - t.cy, t.target.x - t.cx);
        t.aim = turn(t.aim, want, 2.6 * DT);
        // the searchlight sits on the turret head: it points where the turret points
        // (its pool lands a fixed few tiles out, so a close target does not shrink it to a dot)
        const d = Math.max(4.6, Math.hypot(t.target.x - t.cx, t.target.y - t.cy));
        t.beam.x = t.cx + Math.cos(t.aim) * d; t.beam.y = t.cy + Math.sin(t.aim) * d;
        while (t.sched && t.sched.next <= s.time + 1e-9) {
          if (Math.abs(turn(t.aim, want, 9) - t.aim) < 0.15) { fire(t.cx, t.cy, WALL_H, t.target, t.sched.next, 'turret', 0.56, 0.3); t.firedAt = t.sched.next; }
          advance(t.sched);
        }
      } else {
        t.aim = turn(t.aim, t.home, 1.2 * DT);
        while (t.sched && t.sched.next <= s.time + 1e-9) advance(t.sched);
      }
      // the lamp comes up quickly and dies away a little slower, still pointing where it last looked
      t.lamp = t.target ? Math.min(1, t.lamp + DT / 0.2) : Math.max(0, t.lamp - DT / 0.6);
      t.hasBeam = t.lamp > 0.01;
    }
    // shells land
    for (const sh of s.shells) {
      if (sh.kind === 'mortar' && !sh.done && s.time + 1e-9 >= sh.t0 + sh.flight) {
        sh.done = true;
        const b = { id: sh.id, kind: 'shell', x: sh.x1, y: sh.y1, h: standHeight(s.map, sh.x1, sh.y1), t0: sh.t0 + sh.flight };
        s.blasts.push(b);
        // the blast covers 3 x 3 tiles and hurts monsters only (decision 2026-12-20);
        // the front rank is shielded by the wall's lee in this mock-up
        for (const m of s.monsters) {
          if (m.act === 'dying') continue;
          const hitX = Math.abs(Math.floor(m.x) - Math.floor(b.x)) <= 1, hitY = Math.abs(Math.floor(m.y) - Math.floor(b.y)) <= 1;
          if (hitX && hitY && A.mortal) hurt(m, A.mortal.mortar);
          else if (hitX && hitY && m.role !== 'striker' && m.role !== 'invader') { if (m.role === 'pusher') m.homeSlot = m.slot; kill(m); }
          else if (Math.hypot(m.x - b.x, m.y - b.y) < 3.4) m.hit = 1;
        }
      }
    }
    const now = s.time;
    prune(s.shots, (x) => now - x.t0 >= 0.25);
    prune(s.shells, (x) => now - x.t0 >= x.flight + 0.8);
    prune(s.blasts, (x) => now - x.t0 >= (x.life || 40));
    prune(s.puffs, (x) => now - x.t0 >= (x.kind === 'breach' ? 60 : 5));
  }

  // ------------------------------------------------------------------ breach
  function breach() {
    const B = cfg.breach;
    s.breached = true;
    s.map = withBreach(s.map, B.x, B.y);
    s.puffs.push({ id: s.nextId++, kind: 'breach', x: B.x + 0.5, y: B.y + 0.5, h: 0.2, t0: s.time });
    const crowd = A.crowds.find((c) => c.strikers.some((sl) => Math.floor(sl.x) === B.x + 1 && Math.floor(sl.y) === B.y));
    if (!crowd) return;
    // The nearest go in; the rest keep striking (decision 2026-12-20).
    const near = [...crowd.members].filter((m) => s.monsters.includes(m)).sort((a, b) => Math.hypot(a.slot.x - B.x, a.slot.y - B.y - 0.5) - Math.hypot(b.slot.x - B.x, b.slot.y - B.y - 0.5));
    const inside = B.inside;
    near.slice(0, 2).forEach((m, i) => {
      m.role = 'invader';
      m.hp = 1e9;
      m.arrived = false;
      m.act = 'walk';
      m.hold = i === 0 ? 0.25 : 1.2;
      const front = { x: B.x + 1.5, y: B.y + 0.5 }, rubble = { x: B.x + 0.5, y: B.y + 0.5, hold: 0.2 };
      m.slot = i === 0 ? rubble : front;
      m.path = i === 0 ? [{ ...inside[0] }, { ...inside[1] }] : [rubble, { ...inside[0], face: Math.PI, hold: 0.9 }];
    });
    for (const m of near.slice(2)) {
      // step up beside the hole and hit the wall there, keeping whatever wait was left (step-up rule)
      const side = m.slot.y < B.y + 0.5 ? -1 : 1;
      const sl = { x: B.x + 1.5, y: B.y + 0.5 + side, face: Math.PI };
      if (m.role === 'pusher' && Math.abs(m.slot.x - (B.x + 2.5)) < 0.1 && Math.abs(m.slot.y - (B.y + 0.5)) > 0.5 && !taken.has(key(sl.x, sl.y))) {
        taken.add(key(sl.x, sl.y));
        m.role = 'striker';
        m.slot = sl;
        m.arrived = false;
        m.cool = FIRST_STRIKE;
      }
    }
  }
  function unbreach() {
    s.breached = false;
    s.breachAt = null;
    s.map = { ...cfg.map, rev: s.map.rev + 1 };
    for (const m of s.monsters) if (m.role === 'invader') kill(m);
    prune(s.puffs, (x) => x.kind === 'breach');
  }

  // ------------------------------------------------------------------ the dark era: the shallow gaze
  // [ops test values] How often a band of sheen passes follows the machine: rarely and far off at full speed,
  // more often while it slows, and closing in around the hull while it stands still in its grace time.
  const hull = { x: cfg.map.w / 2, y: cfg.map.h / 2, hx: cfg.map.w / 2 + 2.6, hy: cfg.map.h / 2 + 0.8 };
  const graceLeft = () => (cfg.stall && s.time >= cfg.stall.at ? Math.max(0, cfg.stall.grace - (s.time - cfg.stall.at)) : -1);
  function gazeInterval(state) {
    if (state === 'run') return 20 + RG() * 20;
    if (state === 'slow') return 6 + RG() * 4;
    const k = 1 - graceLeft() / cfg.stall.grace; // 0 = just stopped, 1 = grace over
    return (3.0 - 2.1 * k) * (0.85 + RG() * 0.3);
  }
  function stepGaze() {
    const G = s.gaze, full = cfg.speed || 1;
    const state = s.speed >= full * 0.98 ? 'run' : s.speed > 0.02 ? 'slow' : 'stop';
    if (state !== G.state) { G.state = state; G.interval = Math.min(G.interval, gazeInterval(state)); }
    G.phase += DT / G.interval;
    if (G.phase >= 1) {
      G.phase -= 1;
      const k = state === 'stop' ? 1 - graceLeft() / cfg.stall.grace : 0;
      // where: a direction from the hull, how far out the band lies, how far behind the hull its circle's centre is
      const a = state === 'run' && G.events.length === 0 && s.time < 15 ? 0.12 : RG() * TAU;
      const reach = Math.min(hull.hx / Math.max(1e-3, Math.abs(Math.cos(a))), hull.hy / Math.max(1e-3, Math.abs(Math.sin(a))));
      const out = state === 'stop' ? 6.5 - 5.3 * k + RG() * 1.5 : state === 'slow' ? 5 + RG() * 3 : 6 + RG() * 3;
      const back = state === 'stop' ? 1 + RG() * 5 : 14 + RG() * 16;
      const radius = back + reach + out, len = state === 'stop' ? 13 + RG() * 8 : 20 + RG() * 8;
      G.events.push({
        x: hull.x - Math.cos(a) * back, y: hull.y - Math.sin(a) * back, radius, angle: a, span: len / (2 * radius),
        sweep: (state === 'stop' ? -1.2 : RG() < 0.5 ? -1.6 : 1.6) * (0.7 + RG() * 0.6), t0: s.time, dur: state === 'stop' ? 3.0 + RG() : 4.4 + RG() * 1.2,
        width: 0.085 + RG() * 0.04, ghost: 0.3 + RG() * 0.25, strength: state === 'stop' ? 1.1 + 0.5 * k : 1,
      });
      G.interval = gazeInterval(state);
    }
    prune(G.events, (e) => s.time - e.t0 >= e.dur);
  }

  // ------------------------------------------------------------------ step and draw list
  function step() {
    s.step++;
    s.time = s.step * DT;
    // the machine: running while the lever is up, stopping when it goes down or when the script stalls it
    // anchoring (5 s by the rules): the script brakes early enough to stand still at anchor.at
    const drive = cfg.moving && !down() && !(cfg.stall && s.time >= cfg.stall.at) && !(cfg.anchor && s.time >= cfg.anchor.at - BRAKE);
    const want = drive ? cfg.speed : 0;
    s.speed += Math.max(-DT * (cfg.speed || 1) / BRAKE, Math.min(DT * (cfg.speed || 1) / BRAKE, want - s.speed));
    s.travel += s.speed * DT;
    s.offX += DIR.x * s.speed * DT;
    s.offY += DIR.y * s.speed * DT;
    // a module that has been assembled becomes part of the map (its tiles, its place in the outline, its pods)
    if (AT && s.map !== AT.map && s.time + 1e-9 >= AT.at + AT.time) s.map = AT.map;
    if (s.breachAt !== null && !s.breached && s.time + 1e-9 >= s.breachAt) breach();
    if (A) stepMonsters();
    stepShooters();
    if (arsenal) arsenal.step();
    if (cfg.gaze) stepGaze();
  }

  // ------------------------------------------------------------------ anchoring and attaching a module
  // anchor: 0 = free to drive, 1 = anchored. A scene is anchored from the start, or anchors at a scripted time.
  const anchorNow = () => (cfg.anchored ? 1 : cfg.anchor ? clamp01((s.time - cfg.anchor.at) / cfg.anchor.time) : 0);
  // While a module is assembled the outline changes: pods that are no longer under a convex corner tuck in under
  // the hull early, the pods of the new corners roll out at the end. k: 0 = tucked in, 1 = in place.
  const AT = cfg.attach || null;
  const same = (a, b) => a.x === b.x && a.y === b.y;
  const attachPods = AT ? [
    ...cfg.map.pods.map((p) => ({ ...p, k: 1, stays: AT.map.pods.some((q) => same(p, q)) })),
    ...AT.map.pods.filter((q) => !cfg.map.pods.some((p) => same(p, q))).map((p) => ({ ...p, k: 0, fresh: true, trail: 0 })),
  ] : null;
  const baseModules = cfg.map.modules.map((m) => ({ x: m.x, y: m.y, w: m.w, h: m.h, built: 1 }));
  const newModule = AT ? { ...AT.map.modules[AT.map.modules.length - 1], built: 0, contact: AT.contact } : null;
  const allModules = AT ? [...baseModules, newModule] : baseModules;
  // pods that came with a new module have not driven yet: their ruts start where they were attached
  // A pod the new module swallowed stays in the list, tucked in for good (k 0, gone): the rut it left is still there.
  const settledPods = AT ? [
    ...AT.map.pods.map((p) => (cfg.map.pods.some((q) => same(p, q)) ? p : { ...p, trail: 0 })),
    ...cfg.map.pods.filter((p) => !AT.map.pods.some((q) => same(p, q))).map((p) => ({ ...p, k: 0, gone: true })),
  ] : null;

  const preview = cfg.preview ? placementPreview(cfg.map, cfg.preview.x, cfg.preview.y, cfg.preview.range) : null;

  // ------------------------------------------------------------------ the firing range and the background events
  const arsenal = cfg.arsenal ? createArsenal({ s, cfg, R: RW, hurt, turn, DT }) : null;
  const events = createEvents(cfg);

  // The draw list: ONE object, rewritten in place every frame. Items come from pools that only ever grow.
  const pools = { otters: [], monsters: [], turrets: [], shots: [], shells: [], blasts: [], puffs: [], gaze: [], weapons: [], rockets: [], rails: [], rays: [], burns: [], casings: [] };
  const item = (name, i) => pools[name][i] || (pools[name][i] = {});
  const fit = (name, n) => { const arr = list[name], pool = pools[name]; arr.length = n; for (let i = 0; i < n; i++) arr[i] = pool[i]; };
  const list = {
    time: 0, map: s.map,
    // light is looks only: which tier, where the lever is, how each room is lit, how much power the home gets
    light: { tier: cfg.tier, lever: 'up', leverPos: 0, leverLamp: { up: 0, down: 0 }, rooms: { default: { warm: 1, emergency: 0 } }, home: 1, power: 0, cable: 0, headlights: 0 },
    // dir: travel direction (unit vector, map coordinates). offset: how far the machine has moved over the world;
    // everything that belongs to the world (ground, rocks, ruts, settled dust) is drawn shifted by -offset.
    // pods: the track pods under the convex corners of the outline (from the map's modules); travel: how far the
    // belts have rolled. anchor: 0 = free to drive, 1 = anchored (jacks down); it takes 5 s to get from one to the other.
    // modules: the rectangles the base is made of; `built` runs 0..1 while a new module is being assembled.
    machine: {
      moving: false, speed: 0, travel: 0, dir: { x: DIR.x, y: DIR.y }, offset: { x: 0, y: 0 }, grace: -1, graceTotal: cfg.stall ? cfg.stall.grace : 0,
      anchor: cfg.anchored ? 1 : 0, pods: s.map.pods, modules: baseModules,
    },
    // site: a rectangle of tiles the ground keeps free of big rocks besides the base itself (a building site)
    ground: { theme: cfg.ground || 'waste', life: cfg.life ?? 1, site: cfg.site || null },
    camera: { x: cfg.camera.x, y: cfg.camera.y, tilt: 90, zoom: cfg.camera.zoom || 1 },
    otters: [], monsters: [], turrets: [], shots: [], shells: [], blasts: [], puffs: [], gaze: [],
    // the firing range (round 6): the test weapons and what they throw; all empty in the other scenes
    weapons: [], rockets: [], rails: [], rays: [], burns: [], casings: [],
    // a background event: looks only (see events.js); null when none is running
    event: null,
    // looks-only switches the page sets on the list before it hands it to the view
    safe: false,
    racks: cfg.racks.map((r) => ({ ...r, kits: cfg.shooters ? 0 : r.w })),
    preview, ghost: preview ? { x: preview.x, y: preview.y, aim: cfg.preview.aim ?? 0, ok: preview.ok } : null,
    hover: null, hoverLever: { kind: 'lever' },
  };
  for (const r of rooms) list.light.rooms[r.name] = { warm: 1, emergency: 0 };

  function drawList(tilt = 80) {
    const t = s.time, L = list.light, isDown = down(), since = t - leverAt;
    list.time = t;
    list.map = s.map;
    list.camera.tilt = tilt;
    L.lever = isDown ? 'down' : 'up';
    L.leverPos = isDown ? clamp01(since / 0.22) : 0;
    // the lever is locked until the raid alarm; then its lamp lights (it blinks until it is pulled)
    const alarm = cfg.alarmAt != null && t >= cfg.alarmAt;
    L.leverLamp.up = isDown ? 0.03 : alarm ? 0.25 : 1;
    L.leverLamp.down = isDown ? 1 : alarm ? 0.55 + 0.45 * Math.sin((t - cfg.alarmAt) * 9) : 0.03;
    L.home = cfg.home ?? 1;
    L.power = isDown ? clamp01(since / 0.3) : 0;
    L.cable = isDown ? clamp01(since / CABLE_RUN) : 0;
    L.headlights = cfg.headlights ? (isDown ? 1 - clamp01(since / 0.3) : 1) : 0;
    for (const r of rooms) {
      // home light dies like a bulb, then the emergency light comes up (it needs no power)
      const p = since - r.delay, st = L.rooms[r.name];
      st.warm = !isDown ? 1 : 1 - clamp01(p / 0.18);
      st.emergency = !isDown ? 0 : clamp01((p - 0.1) / 0.3);
    }
    list.machine.moving = s.speed > 0.01;
    list.machine.speed = s.speed;
    list.machine.travel = s.travel;
    list.machine.offset.x = s.offX;
    list.machine.offset.y = s.offY;
    list.machine.grace = graceLeft();
    list.machine.anchor = anchorNow();
    if (!AT) list.machine.pods = s.map.pods;
    else {
      // built: 0 = not started, 1 = done. From the first plate to the last pod it takes AT.time seconds.
      const b = clamp01((t - AT.at) / AT.time);
      newModule.built = b;
      list.machine.modules = b > 0 ? allModules : baseModules;
      if (b <= 0) list.machine.pods = cfg.map.pods;
      else if (b >= 1) list.machine.pods = settledPods;
      else {
        for (const p of attachPods) p.k = p.fresh ? smooth((b - 0.76) / 0.22) : p.stays ? 1 : 1 - smooth((b - 0.02) / 0.2);
        list.machine.pods = attachPods;
      }
    }
    list.hover = cfg.hover && t >= cfg.hover.from && t < cfg.hover.to ? list.hoverLever : null;

    let n = 0;
    for (const o of s.otters) {
      const d = item('otters', n++);
      d.id = o.id; d.x = o.x; d.y = o.y; d.h = o.h; d.facing = o.face; d.outfit = o.outfit; d.act = o.act; d.phase = o.phase; d.sinceShot = o.firedAt < 0 ? -1 : t - o.firedAt;
    }
    fit('otters', n);
    n = 0;
    for (const m of s.monsters) {
      const d = item('monsters', n++);
      d.id = m.id; d.x = m.x; d.y = m.y; d.h = m.h; d.facing = m.face; d.act = s.speed > 0.1 && m.act === 'wait' ? 'walk' : m.act; d.phase = m.phase; d.since = m.since; d.size = m.size; d.hit = m.hit; d.pause = m.pause && d.act === 'walk' && !m.arrived; d.tough = m.tough; d.mark = (m.claim || 0) > 0;
    }
    fit('monsters', n);
    n = 0;
    for (const u of s.turrets) {
      const d = item('turrets', n++);
      d.x = u.x; d.y = u.y; d.kind = u.kind; d.on = u.on; d.aim = u.aim; d.firing = !!u.firing && u.on; d.sinceShot = u.firedAt < 0 ? -1 : t - u.firedAt; d.beam = u.hasBeam ? u.beam : null; d.lamp = u.lamp; d.ghost = false;
    }
    fit('turrets', n);
    n = 0;
    for (const x of s.shots) { const d = item('shots', n++); d.x0 = x.x0; d.y0 = x.y0; d.h0 = x.h0; d.x1 = x.x1; d.y1 = x.y1; d.h1 = x.h1; d.kind = x.kind; d.age = t - x.t0; d.tracer = x.tracer !== false; }
    fit('shots', n);
    n = 0;
    for (const x of s.shells) { const d = item('shells', n++); d.id = x.id; d.kind = x.kind; d.x0 = x.x0; d.y0 = x.y0; d.x1 = x.x1; d.y1 = x.y1; d.flight = x.flight; d.age = t - x.t0; }
    fit('shells', n);
    n = 0;
    for (const x of s.blasts) { const d = item('blasts', n++); d.id = x.id; d.kind = x.kind; d.x = x.x; d.y = x.y; d.h = x.h; d.age = t - x.t0; d.core = x.core || null; }
    fit('blasts', n);
    n = 0;
    for (const x of s.puffs) { if (t < x.t0) continue; const d = item('puffs', n++); d.id = x.id; d.kind = x.kind; d.x = x.x; d.y = x.y; d.h = x.h; d.age = t - x.t0; }
    fit('puffs', n);
    n = 0;
    for (const e of s.gaze.events) {
      // a band fades in, slides a little, fades out; for long stretches there is none at all
      const u = (t - e.t0) / e.dur, d = item('gaze', n++);
      d.x = e.x; d.y = e.y; d.radius = e.radius + e.sweep * (u - 0.5); d.angle = e.angle; d.span = e.span; d.width = e.width; d.ghost = e.ghost;
      d.strength = e.strength * Math.min(1, u / 0.16) * Math.min(1, (1 - u) / 0.3);
    }
    fit('gaze', n);
    if (arsenal) arsenal.write(list, item, fit, t);
    list.event = events.at(t);
    return list;
  }

  return {
    state: s,
    step,
    drawList,
    arsenal,
    get breached() { return s.breached || s.breachAt !== null; },
    /** Looks only: soften the flicker and the flash of a background event. */
    setSafe(on) { events.setSafe(on); },
    setBreach(on) {
      if (!cfg.breach) return;
      if (on && !s.breached) s.breachAt = s.time + 0.25;
      if (!on && (s.breached || s.breachAt !== null)) unbreach();
    },
  };
}
