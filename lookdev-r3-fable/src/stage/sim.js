// The stage: a small stand-in for the real game. It owns a plain "world state", advances it in fixed
// steps of 1/60 s with a seeded random generator, and hands the view a draw list.
// This is the ONLY place in the mock-up that knows rules (who stands where, when a blow lands, what a
// turret sees). The view below it only draws. Swap this file for the real game state and the picture
// stays the same.
//
// Everything is deterministic: same scene options + same number of steps = same state.
import { rng } from '../core/rng.js';
import { standHeight, WALL_H, GROUND_Y } from '../core/layout.js';
import { withBreach } from './maps.js';
import { placementPreview } from './sight.js';

export const DT = 1 / 60;
const FIRST_STRIKE = 0.3; // seconds between reaching a spot and the first blow (decision 2026-12-20)
const TAU = Math.PI * 2;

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

export function createSim(cfg, seed = 20261220) {
  const R = rng(seed);
  const s = {
    step: 0, time: 0, map: cfg.map, travel: 0, nextId: 1, spawnTimer: 0,
    monsters: [], otters: [], turrets: [], shots: [], shells: [], blasts: [], puffs: [],
    breachAt: cfg.breach && cfg.breach.on ? cfg.breach.at : null, breached: false, mortarK: 0,
  };
  const A = cfg.attack;
  const taken = new Set(); // one monster per tile
  const key = (x, y) => `${Math.floor(x)},${Math.floor(y)}`;

  // ------------------------------------------------------------------ monsters
  function monster(role, slot, x, y) {
    const m = {
      id: s.nextId++, role, slot, x, y, h: standHeight(s.map, x, y), face: Math.PI, act: 'walk',
      phase: R() * 10, since: 9, cool: 0, hp: role === 'roamer' ? A.roamerHp : 1e9, hit: 0,
      size: 0.84 + R() * 0.16, speed: 2.3 + R() * 0.9, wob: R() * TAU, period: 1.05 + R() * 0.45,
      arrived: false, path: null, hold: 0,
    };
    s.monsters.push(m);
    return m;
  }
  // where newcomers appear (just off the screen) and where they head for; a lane keeps the two on one side
  const edge = (lane) => {
    if (lane.from === 'south') return { x: cfg.camera.x + (R() - 0.5) * 44, y: cfg.camera.y + 16.5 + R() * 5 };
    if (lane.from === 'west') return { x: cfg.camera.x - 27.5 - R() * 4, y: cfg.camera.y + (R() - 0.5) * 30 };
    return { x: cfg.camera.x + 27.5 + R() * 5, y: cfg.camera.y + (R() - 0.5) * 34 };
  };
  const pickLane = () => {
    let u = R() * A.lanes.reduce((a, l) => a + l.weight, 0);
    for (const l of A.lanes) { u -= l.weight; if (u <= 0) return l; }
    return A.lanes[0];
  };
  const rally = (lane) => ({ x: lane.x + (R() - 0.5) * lane.rx, y: lane.y + (R() - 0.5) * lane.ry, face: lane.face });
  function roamer(initial) {
    const lane = pickLane(), e = edge(lane), slot = rally(lane);
    const m = monster('roamer', slot, e.x, e.y);
    m.lane = lane;
    if (initial) {
      // the attack is already under way when the scene starts: spread the first wave along its approach
      const f = 0.15 + R() * 0.8;
      m.x = slot.x + (e.x - slot.x) * f;
      m.y = slot.y + (e.y - slot.y) * f;
    }
    return m;
  }
  if (A) {
    for (const c of A.crowds) {
      c.members = [];
      c.strikers.forEach((sl) => {
        const d = A.drag ? 0 : 2 + R() * 10;
        c.members.push(monster('striker', sl, sl.x - Math.cos(sl.face) * d + (R() - 0.5) * d * 0.4, sl.y - Math.sin(sl.face) * d + (R() - 0.5) * d * 0.5));
        taken.add(key(sl.x, sl.y));
      });
      c.rows.forEach((row, ri) => row.forEach((sl) => {
        const d = A.drag ? 0 : 7 + ri * 5 + R() * 13;
        c.members.push(monster('pusher', sl, sl.x - Math.cos(sl.face) * d + (R() - 0.5) * d * 0.4, sl.y - Math.sin(sl.face) * d + (R() - 0.5) * d * 0.6));
        taken.add(key(sl.x, sl.y));
      }));
    }
    for (let i = 0; i < A.roamers; i++) roamer(true);
    if (A.drag) for (const m of s.monsters) if (m.role !== 'roamer') arrive(m);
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
    const drive = cfg.moving ? cfg.speed : 0;
    for (const m of s.monsters) {
      m.phase += DT;
      if (m.hit > 0) m.hit = Math.max(0, m.hit - DT * 7);
      if (m.act === 'dying') { m.since += DT; continue; }
      if (!m.arrived) {
        if (m.hold > 0) { m.hold -= DT; m.act = 'wait'; continue; }
        const dx = m.slot.x - m.x, dy = m.slot.y - m.y, d = Math.hypot(dx, dy);
        const v = m.speed * (m.role === 'invader' ? 0.55 : A.drag && m.role === 'roamer' ? 0.35 : 1) * DT;
        if (d <= v) arrive(m);
        else {
          const lat = Math.sin(m.phase * 1.9 + m.wob) * 0.5 * Math.min(1, d / 5) * DT;
          const ux = dx / d, uy = dy / d;
          m.x += ux * v - uy * lat;
          m.y += uy * v + ux * lat;
          // while the machine drives, everything outside also has to keep up with it
          m.face = turn(m.face, Math.atan2(uy * v / DT - drive, ux * v / DT), 7 * DT);
          m.act = 'walk';
        }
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
    // the dead leave; the approach keeps coming
    for (let i = s.monsters.length - 1; i >= 0; i--) {
      const m = s.monsters[i];
      if (m.act === 'dying' && m.since > 0.55) {
        s.puffs.push({ id: s.nextId++, kind: 'death', x: m.x, y: m.y, h: m.h, t0: s.time });
        s.monsters.splice(i, 1);
        if (m.role !== 'roamer' && m.homeSlot) {
          // a spot in a crowd fell empty: a newcomer walks in to fill it
          const e = edge(pickLane());
          const n = monster(m.role, m.homeSlot, e.x, e.y);
          n.homeSlot = m.homeSlot;
        }
      }
    }
    if (A) {
      s.spawnTimer -= DT;
      const alive = s.monsters.filter((m) => m.role === 'roamer' && m.act !== 'dying').length;
      if (alive < A.roamers && s.spawnTimer <= 0) { roamer(false); s.spawnTimer = A.spawnEvery; }
    }
  }
  const kill = (m) => { if (m.act !== 'dying') { m.act = 'dying'; m.since = 0; } };

  // ------------------------------------------------------------------ shooters
  const threats = () => s.monsters.filter((m) => m.act !== 'dying');
  function pickTarget(sh, range, salt) {
    // an intruder inside the walls comes first
    let best = null, bestScore = 1e9;
    for (const m of threats()) {
      const d = Math.hypot(m.x - sh.x, m.y - sh.y);
      if (m.role === 'invader' && d < 7 && Math.abs(m.x - sh.x) < 1.2) return m;
      if (d > range || !sh.arc(m)) continue;
      const score = (m.role === 'roamer' ? 0 : 6) + d + ((m.id * 7 + salt * 13) % 5) * 1.3;
      if (score < bestScore) { bestScore = score; best = m; }
    }
    return best;
  }
  function fire(sh, kind, muzzleLen, muzzleH) {
    const t = sh.target;
    const a = Math.atan2(t.y - sh.y, t.x - sh.x);
    s.shots.push({ x0: sh.x + Math.cos(a) * muzzleLen, y0: sh.y + Math.sin(a) * muzzleLen, h0: sh.h + muzzleH, x1: t.x, y1: t.y, h1: t.h + 0.22, t0: sh.sched.next, kind });
    sh.firedAt = sh.sched.next;
    t.hit = 1;
    if (t.role === 'roamer') { t.hp -= kind === 'turret' ? 1.4 : 1; if (t.hp <= 0) kill(t); }
  }

  if (cfg.shooters) cfg.shooters.forEach((o, i) => {
    const face = o.face;
    s.otters.push({
      id: i, x: o.x + 0.5, y: o.y + 0.5, h: standHeight(s.map, o.x + 0.5, o.y + 0.5), face, outfit: 'combat', act: 'aim', phase: i * 1.7,
      home: face, target: null, firedAt: -9, sched: schedule(o.start, o.period, [0, 0.13, 0.26]),
      arc: (m) => Math.cos(Math.atan2(m.y - (o.y + 0.5), m.x - (o.x + 0.5)) - face) > 0.45 && Math.abs(m.x - (o.x + 0.5)) > 1.6,
    });
  });
  if (cfg.chores) cfg.chores.forEach((o, i) => s.otters.push({ id: i, x: o.x, y: o.y, h: 0, face: o.face, outfit: 'work', act: o.act, phase: i * 2.3, chore: o, firedAt: -9 }));
  for (const [i, t] of (cfg.turrets || []).entries()) {
    s.turrets.push({
      ...t, id: i, cx: t.x + 0.5, cy: t.y + 0.5, aim: t.home, target: null, firedAt: -9, beam: null,
      sched: t.kind === 'basic' && t.firing ? schedule(t.start, t.period, [0, 0.1, 0.2, 0.3, 0.4]) : null,
    });
  }

  function stepShooters() {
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
      if (!o.target || o.target.act === 'dying' || !s.monsters.includes(o.target) || (o.target.role !== 'invader' && s.monsters.some((m) => m.role === 'invader' && Math.abs(m.x - o.x) < 1.2 && Math.hypot(m.x - o.x, m.y - o.y) < 7))) {
        o.target = pickTarget({ x: o.x, y: o.y, arc: o.arc }, 15, o.id);
      }
      const want = o.target ? Math.atan2(o.target.y - o.y, o.target.x - o.x) : o.home;
      o.face = turn(o.face, want, 6 * DT);
      while (o.sched.next <= s.time + 1e-9) {
        if (o.target && Math.abs(turn(o.face, want, 9) - o.face) < 0.4) fire(o, 'rifle', 0.62, 0.5);
        advance(o.sched);
      }
    }
    for (const t of s.turrets) {
      if (!t.on) continue;
      if (t.kind === 'mortar') {
        const M = cfg.mortar;
        if (!M) continue;
        const k = s.mortarK, at = M.first + k * M.period;
        const tg = M.targets[k % M.targets.length];
        t.aim = turn(t.aim, Math.atan2(tg[1] - t.cy, tg[0] - t.cx), 1.5 * DT);
        if (at <= s.time + 1e-9) {
          s.shells.push({ id: s.nextId++, x0: t.cx + Math.cos(t.aim) * 0.3, y0: t.cy + Math.sin(t.aim) * 0.3, x1: tg[0], y1: tg[1], t0: at, flight: M.flight, done: false });
          t.firedAt = at;
          s.mortarK++;
        }
        continue;
      }
      if (!t.firing) {
        // switched on, nothing to shoot at: sweep slowly
        t.aim = t.home + Math.sin(s.time * 0.45 + t.id * 2.1) * 0.55;
        t.beam = null;
        continue;
      }
      if (!t.target || t.target.act === 'dying' || !s.monsters.includes(t.target) || Math.hypot(t.target.x - t.cx, t.target.y - t.cy) > 13) {
        t.target = pickTarget({ x: t.cx, y: t.cy, arc: (m) => Math.cos(Math.atan2(m.y - t.cy, m.x - t.cx) - t.home) > 0.2 && Math.hypot(m.x - t.cx, m.y - t.cy) > 2.2 }, 11.5, t.id + 5);
      }
      if (t.target) {
        const want = Math.atan2(t.target.y - t.cy, t.target.x - t.cx);
        t.aim = turn(t.aim, want, 2.6 * DT);
        // the searchlight sits on the turret head: it points where the turret points
        // (its pool lands a fixed few tiles out, so a close target does not shrink it to a dot)
        const d = Math.max(4.4, Math.hypot(t.target.x - t.cx, t.target.y - t.cy));
        t.beam = { x: t.cx + Math.cos(t.aim) * d, y: t.cy + Math.sin(t.aim) * d, h: GROUND_Y };
        while (t.sched.next <= s.time + 1e-9) {
          if (Math.abs(turn(t.aim, want, 9) - t.aim) < 0.15) fire({ x: t.cx, y: t.cy, h: WALL_H, target: t.target, sched: t.sched, set firedAt(v) { t.firedAt = v; } }, 'turret', 0.56, 0.3);
          advance(t.sched);
        }
      } else {
        t.aim = turn(t.aim, t.home, 1.2 * DT);
        t.beam = { x: t.cx + Math.cos(t.aim) * 7, y: t.cy + Math.sin(t.aim) * 7, h: GROUND_Y };
        while (t.sched.next <= s.time + 1e-9) advance(t.sched);
      }
    }
    // shells land
    for (const sh of s.shells) {
      if (!sh.done && s.time + 1e-9 >= sh.t0 + sh.flight) {
        sh.done = true;
        const b = { id: sh.id, x: sh.x1, y: sh.y1, h: standHeight(s.map, sh.x1, sh.y1), t0: sh.t0 + sh.flight };
        s.blasts.push(b);
        // the blast hurts monsters only (decision 2026-12-20); the front rank is shielded by the wall's lee in this mock-up
        for (const m of threats()) {
          const d = Math.hypot(m.x - b.x, m.y - b.y);
          if (d < 1.9 && m.role !== 'striker' && m.role !== 'invader') { if (m.role === 'pusher') m.homeSlot = m.slot; kill(m); }
          else if (d < 3.2) m.hit = 1;
        }
      }
    }
    s.shots = s.shots.filter((x) => s.time - x.t0 < 0.25);
    s.shells = s.shells.filter((x) => s.time - x.t0 < x.flight + 0.8);
    s.blasts = s.blasts.filter((x) => s.time - x.t0 < 40);
    s.puffs = s.puffs.filter((x) => s.time - x.t0 < 5);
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
  }

  // ------------------------------------------------------------------ step and draw list
  function step() {
    s.step++;
    s.time = s.step * DT;
    if (cfg.moving) s.travel = s.time * cfg.speed;
    if (s.breachAt !== null && !s.breached && s.time + 1e-9 >= s.breachAt) breach();
    stepMonsters();
    stepShooters();
  }

  const preview = cfg.preview ? placementPreview(cfg.map, cfg.preview.x, cfg.preview.y, cfg.preview.range) : null;

  function drawList(tilt = 90) {
    const lever = cfg.lever, t = s.time;
    const turrets = s.turrets.map((u) => ({ x: u.x, y: u.y, kind: u.kind, on: u.on, aim: u.aim, firing: !!u.firing, sinceShot: u.firedAt < 0 ? -1 : t - u.firedAt, beam: u.beam }));
    if (preview) turrets.push({ x: preview.x, y: preview.y, kind: 'basic', on: false, aim: cfg.preview.aim ?? 0, firing: false, sinceShot: -1, beam: null, ghost: true, h: preview.ok ? undefined : 0.03 });
    return {
      time: t,
      map: s.map,
      // light is looks only: day / night / dark era, and what the lever switches
      light: { tier: cfg.tier, lever, rooms: lever === 'up' ? 'lit' : 'off', power: lever === 'down', headlights: !!cfg.headlights },
      machine: { moving: !!cfg.moving, speed: cfg.speed || 0, travel: s.travel },
      camera: { x: cfg.camera.x, y: cfg.camera.y, tilt },
      otters: s.otters.map((o) => ({ id: o.id, x: o.x, y: o.y, h: o.h, facing: o.face, outfit: o.outfit, act: o.act, phase: o.phase, sinceShot: o.firedAt < 0 ? -1 : t - o.firedAt })),
      monsters: s.monsters.map((m) => ({ id: m.id, x: m.x, y: m.y, h: m.h, facing: m.face, act: cfg.moving && m.act === 'wait' ? 'walk' : m.act, phase: m.phase, since: m.since, size: m.size, hit: m.hit })),
      turrets,
      racks: cfg.racks.map((r) => ({ ...r, kits: cfg.shooters ? 0 : r.w })),
      shots: s.shots.map((x) => ({ x0: x.x0, y0: x.y0, h0: x.h0, x1: x.x1, y1: x.y1, h1: x.h1, kind: x.kind, age: t - x.t0 })),
      shells: s.shells.map((x) => ({ id: x.id, x0: x.x0, y0: x.y0, x1: x.x1, y1: x.y1, flight: x.flight, age: t - x.t0 })),
      blasts: s.blasts.map((x) => ({ id: x.id, x: x.x, y: x.y, h: x.h, age: t - x.t0 })),
      puffs: s.puffs.filter((x) => t >= x.t0).map((x) => ({ id: x.id, kind: x.kind, x: x.x, y: x.y, h: x.h, age: t - x.t0 })),
      preview,
    };
  }

  return {
    state: s,
    step,
    drawList,
    get breached() { return s.breached || s.breachAt !== null; },
    setBreach(on) {
      if (!cfg.breach) return;
      if (on && !s.breached) s.breachAt = s.time + 0.25;
      if (!on && (s.breached || s.breachAt !== null)) unbreach();
    },
  };
}
