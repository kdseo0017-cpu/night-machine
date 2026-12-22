// The firing range (round 6): five test weapons on wall tops, played by script. This is a look-dev stand-in:
// loading times, damage and aiming are effects values chosen to SHOW the weapons, not game rules.
// Like the rest of the stage it is deterministic: fixed steps, one seeded random stream, no clock.
//
//   mlrs    rocket artillery: loads one rocket a second, then ripples twelve out (carpet, or guided onto survivors)
//   thermo  thermobaric round: one shell; impact -> fuel cloud -> dome of fire -> pressure ring
//   rail    railgun: a shot every 1 or 2 s along a straight line; everything under the line dies at once
//   beam    white beam: charges, then its hot spot sweeps an arc over the ground and leaves a molten line
//   rotary  rotary cannon: spins up, fires a stream of rounds, its barrels heat up
import { standHeight, GROUND_Y } from '../core/layout.js';
import { MLRS, THERMO, RAIL, BEAM, ROTARY, ringRadius, beamArc, beamLevel } from '../core/range.js';

const EPS = 1e-9;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
function prune(arr, drop) {
  let n = 0;
  for (let i = 0; i < arr.length; i++) if (!drop(arr[i])) arr[n++] = arr[i];
  arr.length = n;
}

export function createArsenal({ s, cfg, R, hurt, turn, DT }) {
  const O = cfg.arsenal, D = O.damage, W = [];
  const rockets = [], rails = [], burns = [], casings = [];
  const alive = (m) => m.act !== 'dying';

  for (const def of O.weapons) {
    const w = { kind: def.kind, x: def.x, y: def.y, cx: def.x + 0.5, cy: def.y + 0.5, home: def.home, aim: def.home, firedAt: -9 };
    if (w.kind === 'mlrs') Object.assign(w, { phase: 'raise', at: O.first.mlrs - MLRS.raise, loaded: MLRS.tubes, feed: 0, elev: 0, fired: 0, salvoAt: -99, plan: null, ripple: O.ripple });
    if (w.kind === 'thermo') Object.assign(w, { next: O.first.thermo, load: 1, k: 0 });
    if (w.kind === 'rail') Object.assign(w, { period: O.rail, next: O.first.rail, want: def.home, picked: false, charge: 0 });
    if (w.kind === 'beam') Object.assign(w, { k: 0, charge: 0, level: 0, firing: false, sweep: O.sweep, chargeTime: O.charge, arc: beamArc(O.sweep), px: 0, py: 0 });
    if (w.kind === 'rotary') Object.assign(w, { rate: 0, spin: 0, heat: 0, target: null, rounds: 0, nextRound: 1e9, burstK: -1, firing: false });
    W.push(w);
  }

  // ------------------------------------------------------------------ rocket artillery
  /** Twelve points for a carpet in front of the launcher: three rows of four, laid in a zigzag from near to far. */
  function planCarpet(w) {
    const fx = Math.cos(w.home), fy = Math.sin(w.home), lx = -fy, ly = fx;
    // shift the carpet sideways toward where the crowd is thickest
    let sum = 0, n = 0;
    for (const m of s.monsters) {
      if (!alive(m)) continue;
      const f = (m.x - w.cx) * fx + (m.y - w.cy) * fy, l = (m.x - w.cx) * lx + (m.y - w.cy) * ly;
      if (f > 1.5 && f < 17 && Math.abs(l) < 10) { sum += l; n++; }
    }
    const shift = n ? Math.max(-3, Math.min(3, sum / n)) : 0;
    const rows = [4.5, 8.5, 12.5], cols = [-5.25, -1.75, 1.75, 5.25], plan = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
      const c = r % 2 ? 3 - i : i, f = rows[r] + (R() - 0.5) * 1.6, l = cols[c] + shift + (R() - 0.5) * 1.6;
      plan.push({ x: w.cx + fx * f + lx * l, y: w.cy + fy * f + ly * l });
    }
    return plan;
  }
  /** A tough monster that a rocket has hit but not killed, and that has fewer rockets on their way than it still needs. */
  function survivor(w, near) {
    let best = null, bestD = 1e9;
    for (const m of s.monsters) {
      if (!alive(m) || !m.tough || m.hp >= cfg.attack.mortal.toughHp) continue;
      if ((m.claim || 0) >= Math.ceil(m.hp / D.rocket)) continue;
      const d = Math.hypot(m.x - w.cx, m.y - w.cy);
      if (d < 3 || d > 22 || (m.x - w.cx) * Math.cos(w.home) + (m.y - w.cy) * Math.sin(w.home) < 1) continue;
      const dn = near ? Math.hypot(m.x - near.x, m.y - near.y) : d;
      if (dn < bestD) { bestD = dn; best = m; }
    }
    return best;
  }
  function launch(w, k, at) {
    let tx = w.plan[k].x, ty = w.plan[k].y, claim = null;
    if (O.aim === 'focus') { const f = survivor(w, null); if (f) { tx = f.x; ty = f.y; claim = f; f.claim = (f.claim || 0) + 1; } }
    const ca = Math.cos(w.aim), sa = Math.sin(w.aim);
    // the tubes are four wide and three high: each rocket leaves from its own mouth
    const lat = ((k % 4) - 1.5) * 0.17, up = (1 - Math.floor(k / 4)) * 0.12;
    const x0 = w.cx + ca * MLRS.muzzleOut - sa * lat, y0 = w.cy + sa * MLRS.muzzleOut + ca * lat, dist = Math.hypot(tx - x0, ty - y0);
    rockets.push({ id: s.nextId++, k, x0, y0, h0: MLRS.muzzleH + up, x1: tx, y1: ty, h1: GROUND_Y + 0.1, t0: at, flight: 0.85 + dist * 0.035, peak: 1.6 + dist * 0.11, bend: -1, x2: 0, y2: 0, done: false, claim, from: w });
    w.firedAt = at;
  }
  function land(r) {
    r.done = true;
    const x = r.bend >= 0 ? r.x2 : r.x1, y = r.bend >= 0 ? r.y2 : r.y1, at = r.t0 + r.flight;
    s.blasts.push({ id: r.id, kind: 'rocket', x, y, h: standHeight(s.map, x, y), t0: at, life: 16 });
    if (r.claim) r.claim.claim--;
    for (const m of s.monsters) {
      if (!alive(m)) continue;
      const d = Math.hypot(m.x - x, m.y - y);
      if (d <= MLRS.blast) hurt(m, D.rocket);
      else if (d <= MLRS.graze) hurt(m, D.rocket / 2);
    }
    if (O.aim !== 'focus') return;
    // guided: rockets still on their way swing over to whatever this blast left standing
    for (let guard = 0; guard < 4; guard++) {
      const m = survivor(r.from, { x, y });
      if (!m) break;
      let pick = null, pu = 2;
      for (const q of rockets) {
        if (q.done || q.bend >= 0 || q.claim || q.from !== r.from) continue;
        const u = (at - q.t0) / q.flight;
        if (u >= 0.05 && u <= 0.62 && u < pu) { pu = u; pick = q; }
      }
      if (!pick) break;
      pick.bend = pu; pick.x2 = m.x; pick.y2 = m.y; pick.claim = m;
      m.claim = (m.claim || 0) + 1;
    }
  }
  function stepMlrs(w, t) {
    if (w.phase === 'load') {
      const n = (t - w.at) / MLRS.loadEach;
      w.loaded = Math.min(MLRS.tubes, Math.floor(n + EPS));
      w.feed = w.loaded >= MLRS.tubes ? 0 : n - Math.floor(n + EPS);
      w.elev = 0;
      if (n + EPS >= MLRS.tubes) { w.phase = 'raise'; w.at += MLRS.tubes * MLRS.loadEach; }
    }
    if (w.phase === 'raise') {
      w.elev = smooth((t - w.at) / MLRS.raise) * MLRS.elev;
      if (t + EPS >= w.at + MLRS.raise) { w.phase = 'fire'; w.at += MLRS.raise; w.salvoAt = w.at; w.fired = 0; w.plan = planCarpet(w); }
    }
    if (w.phase === 'fire') {
      w.elev = MLRS.elev;
      while (w.fired < MLRS.tubes && w.at + w.fired * w.ripple <= t + EPS) { launch(w, w.fired, w.at + w.fired * w.ripple); w.fired++; w.loaded--; }
      if (t + EPS >= w.at + MLRS.tubes * w.ripple + MLRS.settle) { w.phase = 'lower'; w.at += MLRS.tubes * w.ripple + MLRS.settle; }
    }
    if (w.phase === 'lower') {
      w.elev = (1 - smooth((t - w.at) / MLRS.lower)) * MLRS.elev;
      if (t + EPS >= w.at + MLRS.lower) { w.phase = 'load'; w.at += MLRS.lower; w.loaded = 0; w.feed = 0; }
    }
  }

  // ------------------------------------------------------------------ thermobaric round
  function stepThermo(w, t) {
    w.load = clamp01(1 - (w.next - t) / THERMO.load);
    if (t + EPS < w.next) return;
    const tg = O.thermoTargets[w.k % O.thermoTargets.length], ca = Math.cos(w.aim), sa = Math.sin(w.aim);
    s.shells.push({ id: s.nextId++, kind: 'thermo', x0: w.cx + ca * 0.42, y0: w.cy + sa * 0.42, x1: tg[0], y1: tg[1], t0: w.next, flight: THERMO.flight, done: false });
    w.firedAt = w.next;
    w.next += THERMO.load;
    w.k++;
    w.load = 0;
  }
  function stepThermoBlasts(t) {
    for (const sh of s.shells) {
      if (sh.kind !== 'thermo' || sh.done || t + EPS < sh.t0 + sh.flight) continue;
      sh.done = true;
      s.blasts.push({ id: sh.id, kind: 'thermo', x: sh.x1, y: sh.y1, h: GROUND_Y, t0: sh.t0 + sh.flight, life: 50, core: O.core, burnt: false, ring: 0 });
    }
    for (const b of s.blasts) {
      if (b.kind !== 'thermo') continue;
      const a = t - b.t0 - THERMO.ignite;
      if (a < 0 || b.ring >= THERMO.ringTo - 0.02) continue;
      if (!b.burnt) {
        // the cloud catches: everything inside the dome burns to ash at once
        b.burnt = true;
        for (const m of s.monsters) if (alive(m) && Math.hypot(m.x - b.x, m.y - b.y) <= THERMO.domeR) hurt(m, D.dome, 'burn');
      }
      const r1 = ringRadius(a);
      for (const m of s.monsters) {
        if (!alive(m)) continue;
        const d = Math.hypot(m.x - b.x, m.y - b.y);
        if (d <= b.ring || d > r1 || d <= THERMO.domeR) continue;
        if (d <= THERMO.ringKill) hurt(m, D.ring); else m.hit = 1; // farther out the ring only shoves them
      }
      b.ring = r1;
    }
  }

  // ------------------------------------------------------------------ railgun
  const onLine = (m, x0, y0, ca, sa) => {
    const dx = m.x - x0, dy = m.y - y0, f = dx * ca + dy * sa;
    return f > 0.3 && f < RAIL.length && Math.abs(dy * ca - dx * sa) < RAIL.width;
  };
  /** The direction that puts the most monsters (tough ones count triple) under one straight line. */
  function bestLine(w) {
    let best = w.home, bestScore = 0;
    for (const c of s.monsters) {
      if (!alive(c)) continue;
      const a = Math.atan2(c.y - w.cy, c.x - w.cx), d = Math.hypot(c.x - w.cx, c.y - w.cy);
      if (d < 2.5 || d > 32 || Math.cos(a - w.home) < 0.34) continue;
      const ca = Math.cos(a), sa = Math.sin(a);
      let score = 0;
      for (const m of s.monsters) if (alive(m) && onLine(m, w.cx, w.cy, ca, sa)) score += m.tough ? 3 : 1;
      if (score > bestScore) { bestScore = score; best = a; }
    }
    return best;
  }
  function stepRail(w, t) {
    w.charge = clamp01(1 - (w.next - t) / w.period);
    if (!w.picked && w.next - t <= 0.4) { w.want = bestLine(w); w.picked = true; }
    w.aim = turn(w.aim, w.want, 3.4 * DT);
    if (t + EPS < w.next) return;
    const ca = Math.cos(w.aim), sa = Math.sin(w.aim), x0 = w.cx + ca * RAIL.muzzleOut, y0 = w.cy + sa * RAIL.muzzleOut;
    let hits = 0;
    for (const m of s.monsters) if (alive(m) && onLine(m, x0, y0, ca, sa)) { hurt(m, D.rail); hits++; }
    rails.push({ id: s.nextId++, x0, y0, h0: RAIL.muzzleH, x1: x0 + ca * RAIL.length, y1: y0 + sa * RAIL.length, h1: RAIL.endH, t0: w.next, hits });
    w.firedAt = w.next;
    w.next += w.period;
    w.picked = false;
    w.charge = 0;
  }

  // ------------------------------------------------------------------ white beam
  function stepBeam(w, t) {
    const cycle = w.chargeTime + w.sweep + BEAM.rest, T = O.first.beam + w.k * cycle;
    const from = w.home + (w.k % 2 ? 0.5 : -0.5) * w.arc, to = w.home + (w.k % 2 ? -0.5 : 0.5) * w.arc;
    w.firing = false;
    w.level = 0;
    if (t + EPS < T) {
      w.charge = clamp01(1 - (T - t) / w.chargeTime);
      w.aim = turn(w.aim, from, 1.6 * DT);
      return;
    }
    const u = (t - T) / w.sweep;
    if (u > 1) { w.k++; w.charge = 0; return; }
    if (!w.burn || w.burn.t0 !== T) { w.burn = { id: s.nextId++, cx: w.cx, cy: w.cy, r: BEAM.radius, a0: from, a1: to, t0: T, dur: w.sweep }; burns.push(w.burn); }
    w.aim = from + (to - from) * u;
    w.firing = true;
    w.level = beamLevel(u, w.sweep);
    w.charge = 1 - u;
    const ca = Math.cos(w.aim), sa = Math.sin(w.aim);
    w.px = w.cx + ca * BEAM.radius; w.py = w.cy + sa * BEAM.radius;
    if (w.level < 0.5) return;
    for (const m of s.monsters) {
      if (!alive(m)) continue;
      const dx = m.x - w.cx, dy = m.y - w.cy, f = dx * ca + dy * sa, side = Math.abs(dy * ca - dx * sa);
      // the hot spot itself, and the low last stretch of the beam on its way down to it
      if (Math.hypot(m.x - w.px, m.y - w.py) <= BEAM.spot || (side < 0.45 && f > BEAM.radius * (1 - BEAM.low) && f < BEAM.radius + 0.4)) hurt(m, D.beam, 'burn');
    }
  }

  // ------------------------------------------------------------------ rotary cannon
  function pick(w) {
    let best = null, bestD = 1e9;
    for (const m of s.monsters) {
      if (!alive(m)) continue;
      const d = Math.hypot(m.x - w.cx, m.y - w.cy);
      if (d < 1.7 || d > ROTARY.range || Math.cos(Math.atan2(m.y - w.cy, m.x - w.cx) - w.home) < 0.3) continue;
      const score = d + ((m.id * 7) % 5) * 0.8;
      if (score < bestD) { bestD = score; best = m; }
    }
    return best;
  }
  function stepRotary(w, t) {
    const cycle = ROTARY.burst + ROTARY.rest, since = t - O.first.rotary, k = Math.floor(since / cycle + EPS), u = since - k * cycle;
    w.firing = since >= 0 && u < ROTARY.burst;
    if (w.firing && k !== w.burstK) { w.burstK = k; w.nextRound = O.first.rotary + k * cycle + ROTARY.spinUp; }
    w.rate = w.firing ? Math.min(1, w.rate + DT / ROTARY.spinUp) : Math.max(0, w.rate - DT / 1.3);
    w.spin += w.rate * 30 * DT;
    if (!w.target || !alive(w.target) || !s.monsters.includes(w.target) || Math.hypot(w.target.x - w.cx, w.target.y - w.cy) > ROTARY.range + 1) w.target = pick(w);
    const want = w.target ? Math.atan2(w.target.y - w.cy, w.target.x - w.cx) : w.home;
    w.aim = turn(w.aim, want, 3.6 * DT);
    let shooting = false;
    while (w.firing && w.nextRound <= t + EPS) {
      const tg = w.target;
      if (tg && alive(tg) && Math.abs(turn(w.aim, want, 9) - w.aim) < 0.2) {
        const ca = Math.cos(w.aim), sa = Math.sin(w.aim);
        s.shots.push({ x0: w.cx + ca * ROTARY.muzzleOut, y0: w.cy + sa * ROTARY.muzzleOut, h0: ROTARY.muzzleH, x1: tg.x + (R() - 0.5) * 0.3, y1: tg.y + (R() - 0.5) * 0.3, h1: tg.h + 0.22, t0: w.nextRound, kind: 'rotary', tracer: w.rounds % ROTARY.tracerEvery === 0 });
        casings.push({ id: s.nextId++, x: w.cx - ca * 0.05, y: w.cy - sa * 0.05, aim: w.aim, t0: w.nextRound });
        hurt(tg, D.rotary);
        w.firedAt = w.nextRound;
        w.rounds++;
        shooting = true;
      }
      w.nextRound += 1 / ROTARY.rate;
    }
    w.heat = clamp01(w.heat + (shooting || (w.firing && w.rate >= 1 && t - w.firedAt < 0.12) ? DT / 4.5 : -DT / 6));
  }

  function step() {
    const t = s.time;
    for (const w of W) {
      if (w.kind === 'mlrs') stepMlrs(w, t);
      else if (w.kind === 'thermo') stepThermo(w, t);
      else if (w.kind === 'rail') stepRail(w, t);
      else if (w.kind === 'beam') stepBeam(w, t);
      else if (w.kind === 'rotary') stepRotary(w, t);
    }
    for (const r of rockets) if (!r.done && t + EPS >= r.t0 + r.flight) land(r);
    stepThermoBlasts(t);
    prune(rockets, (r) => t - r.t0 >= r.flight + MLRS.smoke);
    prune(rails, (r) => t - r.t0 >= 1.6);
    prune(burns, (b) => t - b.t0 - b.dur >= BEAM.cool + 1);
    prune(casings, (c) => t - c.t0 >= ROTARY.casing);
  }

  /** Write the weapons and what they have thrown into the draw list (pooled items, nothing new per frame). */
  function write(list, item, fit, t) {
    let n = 0;
    for (const w of W) {
      const d = item('weapons', n++);
      d.kind = w.kind; d.x = w.x; d.y = w.y; d.aim = w.aim; d.on = true; d.sinceShot = w.firedAt < 0 ? -1 : t - w.firedAt;
      d.elev = 0; d.loaded = 0; d.fired = 0; d.feed = 0; d.salvo = -1; d.salvoLen = 0; d.ripple = 0; d.load = 0; d.charge = 0; d.level = 0; d.spin = 0; d.rate = 0; d.heat = 0; d.firing = false;
      if (w.kind === 'mlrs') { d.elev = w.elev; d.loaded = w.loaded; d.fired = w.phase === 'fire' || w.phase === 'lower' ? w.fired : 0; d.feed = w.feed; d.salvo = t - w.salvoAt; d.salvoLen = MLRS.tubes * w.ripple; d.ripple = w.ripple; d.firing = w.phase === 'fire'; }
      else if (w.kind === 'thermo') d.load = w.load;
      else if (w.kind === 'rail') d.charge = w.charge;
      else if (w.kind === 'beam') { d.charge = w.charge; d.level = w.level; d.firing = w.firing; }
      else if (w.kind === 'rotary') { d.spin = w.spin; d.rate = w.rate; d.heat = w.heat; d.firing = w.firing; }
    }
    fit('weapons', n);
    n = 0;
    for (const r of rockets) {
      const d = item('rockets', n++);
      d.id = r.id; d.k = r.k; d.x0 = r.x0; d.y0 = r.y0; d.h0 = r.h0; d.x1 = r.x1; d.y1 = r.y1; d.h1 = r.h1; d.flight = r.flight; d.peak = r.peak; d.bend = r.bend; d.x2 = r.x2; d.y2 = r.y2; d.age = t - r.t0;
    }
    fit('rockets', n);
    n = 0;
    for (const r of rails) { const d = item('rails', n++); d.id = r.id; d.x0 = r.x0; d.y0 = r.y0; d.h0 = r.h0; d.x1 = r.x1; d.y1 = r.y1; d.h1 = r.h1; d.age = t - r.t0; d.hits = r.hits; }
    fit('rails', n);
    n = 0;
    for (const w of W) {
      if (w.kind !== 'beam' || !w.firing) continue;
      const d = item('rays', n++), ca = Math.cos(w.aim), sa = Math.sin(w.aim);
      d.x0 = w.cx + ca * BEAM.emitterOut; d.y0 = w.cy + sa * BEAM.emitterOut; d.h0 = BEAM.emitterH; d.x1 = w.px; d.y1 = w.py; d.h1 = GROUND_Y; d.level = w.level;
    }
    fit('rays', n);
    n = 0;
    for (const b of burns) { const d = item('burns', n++); d.id = b.id; d.cx = b.cx; d.cy = b.cy; d.r = b.r; d.a0 = b.a0; d.a1 = b.a1; d.dur = b.dur; d.age = t - b.t0; }
    fit('burns', n);
    n = 0;
    for (const c of casings) { const d = item('casings', n++); d.id = c.id; d.x = c.x; d.y = c.y; d.aim = c.aim; d.age = t - c.t0; }
    fit('casings', n);
  }

  return { step, write, weapons: W };
}
