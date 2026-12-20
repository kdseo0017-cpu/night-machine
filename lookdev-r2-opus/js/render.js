// Night Machine look-dev round 2 — the 2D lighting pipeline.
//   1. albedo: the colour of every surface (cached per scene) + actors
//   2. light map (half resolution): ambient + every light, each clipped by what it can see past walls
//   3. multiply albedo by the light map
//   4. emissive (things that glow) + bloom, then haze, smoke and dust
(function () {
  'use strict';
  const NM = window.NM;
  const T = NM.T;
  const S = NM.S;
  const { css } = NM;

  const AMB = {
    day: { out: [0.74, 0.72, 0.7], inDark: [0.36, 0.35, 0.35], inLit: [0.5, 0.48, 0.46], rim: 0.15 },
    night: { out: [0.16, 0.22, 0.34], inDark: [0.06, 0.075, 0.11], inLit: [0.09, 0.1, 0.13], rim: 1 },
    dark: { out: [0, 0, 0], inDark: [0.02, 0.02, 0.02], inLit: [0.07, 0.06, 0.05], rim: 0.25, hull: [0.36, 0.33, 0.29] },
  };
  const frac = (v) => v - Math.floor(v);

  // ---------------------------------------------------------------- static albedo
  function stepSide(an, x, y) {
    const outerWall = (wx, wy, bx, by) => an.isWall(wx, wy) && an.isOutside(bx, by);
    if (outerWall(x + 1, y, x + 2, y)) return 'e';
    if (outerWall(x - 1, y, x - 2, y)) return 'w';
    if (outerWall(x, y - 1, x, y - 2)) return 'n';
    return 's';
  }

  function drawObjects(g, sc) {
    const X = sc.px, Y = sc.py;
    const an = sc.an;
    for (const o of sc.objs) {
      const px = X(o.x), py = Y(o.y);
      switch (o.k) {
        case 'gen': S.generator(g, px, py); break;
        case 'rack': S.rack(g, px, py, o.w, sc.lever === 'up'); break;
        case 'bed': S.bed(g, px, py, o.x + o.y); break;
        case 'medbed': S.medbed(g, px, py); break;
        case 'table': S.table(g, px, py, o.w, { food: sc.lever === 'up', seed: o.x * 7 + o.y, skipStool: (i, sy) => sc.lever === 'up' && o.y === 5 && i === 0 && sy === 1 }); break;
        case 'bench': S.bench(g, px, py, o.w); break;
        case 'research': S.research(g, px, py, o.w); break;
        case 'planter': S.planter(g, px, py, o.w, o.x * 13 + o.y); break;
        case 'stove': S.stove(g, px, py); break;
        case 'crate': S.crate(g, px, py, o.x, o.y); break;
        case 'step': S.step(g, px, py, stepSide(an, o.x, o.y)); break;
        case 'lever': S.lever(g, px, py, sc.lever === 'down'); break;
      }
    }
    S.props(g, sc);
  }

  const GROUND = {}; // the ground is the same for every scene of a map, so it is drawn once
  function buildStatic(sc) {
    const c = NM.canvas(sc.W, sc.H);
    const g = c.getContext('2d');
    const X = sc.px, Y = sc.py;
    sc._occ = NM.canvas(sc.W, sc.H);
    drawObjects(sc._occ.getContext('2d'), sc);
    S.doors(sc._occ.getContext('2d'), sc);
    const gseed = sc.mapId === 'main' ? 4 : 9, gkey = sc.W + 'x' + sc.H + ':' + gseed;
    if (!GROUND[gkey]) {
      GROUND[gkey] = NM.canvas(sc.W, sc.H);
      S.ground(GROUND[gkey].getContext('2d'), sc.W, sc.H, gseed);
    }
    g.drawImage(GROUND[gkey], 0, 0);
    if (sc.moving) S.smearVertical(g, 0, 0, sc.W, sc.H, 40, 10);
    // scorch marks on the ground where shells have landed
    if (sc.mortarShot) {
      for (const [sx, sy, r] of [[26.4, 15.6, 1.0], [27.5, 11.2, 0.8]]) {
        const gx = X(sx), gy = Y(sy);
        const gr = g.createRadialGradient(gx, gy, 2, gx, gy, r * T);
        gr.addColorStop(0, 'rgba(15,12,10,0.65)');
        gr.addColorStop(1, 'rgba(15,12,10,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(gx, gy, r * T, 0, 7);
        g.fill();
      }
    }
    if (!sc.moving) S.tracks(g, sc, 0);
    S.hullPlinth(g, sc);
    S.floors(g, sc);
    S.floorDecals(g, sc);
    S.conduits(g, sc, 'floor');
    drawObjects(g, sc);
    for (const d of sc.corpses) S.monster(g, X(d.x), Y(d.y), d.ang, d);
    S.wallShadows(g, sc, sc.lighting === 'day' ? 1 : 0.8);
    S.walls(g, sc);
    for (const w of sc.wallHits) S.wallDamage(g, X(w.x), Y(w.y), w.amount, w.x * 17 + w.y, w.side);
    for (const k of sc.wrecks) {
      const [x, y] = k.split(',').map(Number);
      S.rubble(g, X(x), Y(y), x * 3 + y);
    }
    for (const d of sc.debris) S.debris(g, X(d.x), Y(d.y), d.spread * T, d.n, d.seed, d.big);
    S.doors(g, sc);
    S.conduits(g, sc, 'wall');
    S.lampFixtures(g, sc);
    S.growBars(g, sc, false);
    for (const t of sc.turrets) {
      if (t.kind === 'mortar') S.mortar(g, X(t.x), Y(t.y), t.ang, t);
      else S.turret(g, X(t.x), Y(t.y), t.ang, t);
    }
    if (sc.mapId === 'main' && sc.moving) drawExhaustVents(g, sc);
    return c;
  }
  function drawExhaustVents(g, sc) {
    for (const [x, y] of sc.def.exhausts) {
      const px = sc.px(x + 0.5), py = sc.py(y + 0.5);
      g.fillStyle = '#1e1e1f';
      NM.rr(g, px - 9, py - 6, 18, 12, 3);
      g.fill();
      g.fillStyle = '#0b0b0b';
      for (let k = -1; k <= 1; k++) g.fillRect(px - 7, py + k * 3.5 - 1, 14, 2);
    }
  }

  // ---------------------------------------------------------------- dynamic albedo (actors)
  function drawActors(ctx, sc, t) {
    const X = sc.px, Y = sc.py;
    for (const m of sc.monsters) {
      let x = X(m.x), y = Y(m.y);
      if (m.pose === 'push' && m.crowd) {
        const d = m.crowd[2];
        const k = Math.sin(t * 7 + m.seed) * 1.3;
        x += d[0] * k;
        y += d[1] * k;
      }
      S.monster(ctx, x, y, m.ang, { ...m, phase: m.phase + (m.pose === 'walk' ? t * 9 : t * 2) });
    }
    for (const o of sc.otters) {
      const rec = o.firing && flashOn(o, t) ? -1.2 : 0;
      S.otter(ctx, X(o.x) + Math.cos(o.ang) * rec, Y(o.y) + Math.sin(o.ang) * rec, o.ang, { ...o, tailSwing: Math.sin(t * 2 + (o.seed || 0)) * 1.2 });
    }
  }
  function flashOn(s, t) {
    return frac(t * (4.2 + (s.seed || 0) * 0.37) + (s.phase || 0) * 0.1) < 0.42;
  }

  // ---------------------------------------------------------------- lights
  function muzzleOf(sc, s) {
    const d = s.kind ? 0.48 : 0.88; // turret barrels end inside the tile; otter rifles poke over the wall
    return { x: sc.px(s.x) + Math.cos(s.ang) * d * T, y: sc.py(s.y) + Math.sin(s.ang) * d * T };
  }
  function mortarState(sc, t) {
    const p = frac(t / 3.2 + 0.6175);
    if (p < 0.55) return { flying: true, s: p / 0.55, e: 0 };
    return { flying: false, s: 1, e: (p - 0.55) / 0.45 };
  }
  function boomK(e) {
    return e < 0.15 ? e / 0.15 : Math.max(0, 1 - (e - 0.15) / 0.55);
  }
  function arcPoint(sc, shot, s) {
    const x = NM.lerp(shot.from.x, shot.to.x, s), y = NM.lerp(shot.from.y, shot.to.y, s);
    const hgt = shot.apex * 4 * s * (1 - s);
    return [sc.px(x), sc.py(y) - hgt * T];
  }

  function lightList(sc, t) {
    const L = [];
    const night = sc.lighting === 'night', dark = sc.lighting === 'dark';
    const gen = sc.objs.find((o) => o.k === 'gen');
    if (gen) {
      const fl = 0.95 + 0.05 * Math.sin(t * 7.3);
      const i = sc.lever === 'down' ? (night ? 1.25 : 1.0) : dark ? 0.85 : 0.6;
      L.push({ x: sc.px(gen.x + 1.5), y: sc.py(gen.y + 1.5), r: (sc.mapId === 'main' ? 6.4 : 5.2) * T, c: [1.0, 0.5, 0.16], i: i * fl, fall: 1.6 });
    }
    if (sc.roomsLit) {
      for (const lamp of sc.def.lamps) {
        const [x, y, d] = S.lampPos(sc, lamp);
        L.push({ x: x + d[0] * 3, y: y + d[1] * 3, r: 4.3 * T, c: [1.0, 0.76, 0.48], i: dark ? 0.95 : 0.7, fall: 1.7 });
      }
      if (sc.mapId === 'main') {
        // grow lights over the planters, cool white
        L.push({ x: sc.px(4.5), y: sc.py(9.5), r: 3.2 * T, c: [0.75, 0.95, 0.8], i: 0.6, fall: 1.5 });
        L.push({ x: sc.px(4.5), y: sc.py(11.5), r: 3.2 * T, c: [0.75, 0.95, 0.8], i: 0.6, fall: 1.5 });
      }
      // a small lamp on each table (decor) so the people eating there read
      for (const o of sc.objs) if (o.k === 'table') L.push({ x: sc.px(o.x + o.w / 2), y: sc.py(o.y + 0.5), r: 2.6 * T, c: [1.0, 0.72, 0.42], i: 0.6, fall: 1.6 });
    }
    // shooting: muzzle flashes light the outside and spill a little on the shooter
    for (const s of [...sc.otters, ...sc.turrets]) {
      if (!s.firing || !flashOn(s, t)) continue;
      const m = muzzleOf(sc, s);
      const big = s.kind ? 1.25 : 1;
      L.push({ x: m.x, y: m.y, r: (night ? 3.2 : 2.4) * T * big, c: [1.0, 0.78, 0.45], i: night ? 1.0 : 0.75, fall: 2.2 });
      if (!s.kind) L.push({ x: sc.px(s.x), y: sc.py(s.y), r: 1.7 * T, c: [1.0, 0.75, 0.45], i: night ? 0.95 : 0.8, fall: 1.6 });
    }
    // turret searchlights: small, faint cones that follow the target (look only)
    for (const s of sc.turrets) {
      if (!s.on || s.kind !== 'basic') continue;
      const ox = sc.px(s.x) + Math.cos(s.ang) * 0.3 * T, oy = sc.py(s.y) + Math.sin(s.ang) * 0.3 * T;
      L.push({ x: ox, y: oy, r: (night ? 6.5 : 5) * T, c: [0.95, 0.92, 0.8], i: night ? 0.45 : 0.18, fall: 1.2, cone: { dir: s.ang, half: 0.17 } });
    }
    // mortar shell burst
    if (sc.mortarShot) {
      const ms = mortarState(sc, t);
      if (!ms.flying) {
        const k = boomK(ms.e);
        if (k > 0.01) L.push({ x: sc.px(sc.mortarShot.to.x), y: sc.py(sc.mortarShot.to.y), r: 5 * T, c: [1.0, 0.58, 0.22], i: 1.1 * k, fall: 1.8 });
      } else {
        const [x, y] = arcPoint(sc, sc.mortarShot, ms.s);
        L.push({ x, y, r: 1.2 * T, c: [1, 0.6, 0.3], i: 0.5, fall: 2, unblocked: true });
      }
    }
    if (dark) {
      // forward lights, eaten by the dark a few tiles out
      for (const [hx, hy] of sc.def.headlights) {
        L.push({ x: sc.px(hx + 0.5), y: sc.py(hy) - 0.1 * T, r: 4.2 * T, c: [1.0, 0.9, 0.72], i: 1.0, fall: 1.0, eaten: true, cone: { dir: -Math.PI / 2, half: 0.42 } });
      }
      // hull marker lamps: small warm pools on the tracks
      for (const [mx, my] of markerSpots(sc)) L.push({ x: sc.px(mx), y: sc.py(my), r: 1.3 * T, c: [1.0, 0.7, 0.4], i: 0.45, fall: 1.4, eaten: true });
      // exhaust vents glow a little and light their own smoke
      if (sc.moving) for (const [ex, ey] of sc.def.exhausts) L.push({ x: sc.px(ex + 0.5), y: sc.py(ey + 1.1), r: 2.2 * T, c: [1.0, 0.72, 0.45], i: 0.6, fall: 1.4, eaten: true, unblocked: true });
    }
    return L;
  }
  function markerSpots(sc) {
    if (sc.mapId !== 'main') return [];
    return [[-0.15, 4.5], [-0.15, 10.5], [-0.15, 16.5], [24.15, 4.5], [24.15, 10.5], [24.15, 16.5], [4.5, 20.15], [19.5, 20.15]];
  }

  function falloffStops(g, c, i, fall, eaten) {
    const stops = eaten ? [0, 0.25, 0.5, 0.7, 0.85, 1] : [0, 0.12, 0.3, 0.5, 0.75, 1];
    for (const d of stops) {
      let f = eaten ? Math.pow(1 - d, fall) * (d > 0.7 ? Math.pow((1 - d) / 0.3, 1.5) : 1) : Math.pow(1 - d, fall + 0.4);
      f = NM.clamp(f * i, 0, 1);
      g.addColorStop(d, css([c[0] * 255, c[1] * 255, c[2] * 255], f));
    }
  }

  function drawLight(lctx, sc, Lt) {
    let poly = null;
    if (!Lt.unblocked) {
      const key = `${Lt.x | 0},${Lt.y | 0},${Lt.r | 0}`;
      sc._vis = sc._vis || new Map();
      poly = sc._vis.get(key);
      if (!poly) {
        poly = NM.visPoly(Lt.x, Lt.y, Lt.r, sc.segs);
        sc._vis.set(key, poly);
      }
    }
    lctx.save();
    if (poly) {
      lctx.beginPath();
      poly.forEach((p, k) => (k ? lctx.lineTo(p[1], p[2]) : lctx.moveTo(p[1], p[2])));
      lctx.closePath();
      lctx.clip();
    }
    const passes = Lt.cone ? [[0.7, 0.4], [1.0, 0.35], [1.35, 0.25]] : [[0, 1]];
    for (const [hw, a] of passes) {
      lctx.save();
      if (Lt.cone) {
        lctx.beginPath();
        lctx.moveTo(Lt.x, Lt.y);
        lctx.arc(Lt.x, Lt.y, Lt.r, Lt.cone.dir - Lt.cone.half * hw, Lt.cone.dir + Lt.cone.half * hw);
        lctx.closePath();
        lctx.clip();
      }
      const g = lctx.createRadialGradient(Lt.x, Lt.y, 0, Lt.x, Lt.y, Lt.r);
      falloffStops(g, Lt.c, Lt.i * a, Lt.fall, Lt.eaten);
      lctx.fillStyle = g;
      lctx.fillRect(Lt.x - Lt.r, Lt.y - Lt.r, Lt.r * 2, Lt.r * 2);
      lctx.restore();
    }
    lctx.restore();
  }

  function buildLightmap(sc, t, out) {
    const lw = sc.W >> 1, lh = sc.H >> 1;
    const c = out || NM.canvas(lw, lh);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.filter = 'none';
    const amb = AMB[sc.lighting];
    g.fillStyle = css(NM.mul(amb.out, 255));
    g.fillRect(0, 0, lw, lh);
    g.setTransform(0.5, 0, 0, 0.5, 0, 0);
    // interior ambient (the inside is a step darker than the open sky; lit rooms use the lamps on top)
    if (!sc._inMask) {
      const m = NM.canvas(sc.W, sc.H);
      const mg = m.getContext('2d');
      mg.fillStyle = '#fff';
      const an = sc.an;
      for (let y = 0; y < an.h; y++)
        for (let x = 0; x < an.w; x++) if (an.isInterior(x, y) || an.isWreck(x, y)) mg.fillRect(sc.px(x), sc.py(y), T, T);
      sc._inMask = m;
    }
    const inC = sc.roomsLit ? amb.inLit : amb.inDark;
    if (!sc._inAmb) {
      const tmp = (sc._inAmb = NM.canvas(sc.W >> 1, sc.H >> 1));
      const tg = tmp.getContext('2d');
      tg.drawImage(sc._inMask, 0, 0, tmp.width, tmp.height);
      tg.globalCompositeOperation = 'source-in';
      tg.fillStyle = css(NM.mul(inC, 255));
      tg.fillRect(0, 0, tmp.width, tmp.height);
      const b = NM.canvas(tmp.width, tmp.height);
      const bg = b.getContext('2d');
      bg.filter = 'blur(1.5px)';
      bg.drawImage(tmp, 0, 0);
      sc._inAmb = b;
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(sc._inAmb, 0, 0);
    // dark era: the machine's own work lights keep the hull (walls, tracks) dimly visible; the ground stays black
    if (amb.hull) {
      if (!sc._hullAmb) {
        const hw = sc.W >> 1, hh = sc.H >> 1;
        const m = NM.canvas(hw, hh), mg = m.getContext('2d');
        mg.drawImage(S.wallMask(sc, true), 0, 0, hw, hh);
        const tr = sc.def.tracks;
        mg.fillStyle = '#000';
        for (const tx of [tr.left, tr.right]) mg.fillRect(sc.px(tx) / 2, sc.py(tr.y0) / 2, T, (tr.y1 - tr.y0 + 1) * T / 2);
        mg.globalCompositeOperation = 'source-in';
        mg.fillStyle = css(NM.mul(amb.hull, 255));
        mg.fillRect(0, 0, hw, hh);
        const b = NM.canvas(hw, hh), bg = b.getContext('2d');
        bg.filter = 'blur(2px)';
        bg.drawImage(m, 0, 0);
        sc._hullAmb = b;
      }
      g.globalCompositeOperation = 'lighter';
      g.drawImage(sc._hullAmb, 0, 0);
    }
    g.restore();
    g.globalCompositeOperation = 'lighter';
    for (const Lt of lightList(sc, t)) drawLight(g, sc, Lt);
    lightExtras(g, sc, t);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    return c;
  }

  // small unblocked glows painted straight into the light map
  function lightExtras(g, sc, t) {
    g.save();
    g.filter = 'blur(5px)';
    if (sc.lever === 'down') {
      g.strokeStyle = 'rgba(255,110,30,0.55)';
      g.lineWidth = 10;
      g.lineCap = 'round';
      for (const line of sc.def.power) {
        g.beginPath();
        line.forEach(([x, y], i) => (i ? g.lineTo(sc.px(x), sc.py(y)) : g.moveTo(sc.px(x), sc.py(y))));
        g.stroke();
      }
    }
    if (sc.roomsLit) {
      for (const o of sc.objs) {
        if (o.k === 'research') {
          g.fillStyle = 'rgba(110,200,255,0.65)';
          g.fillRect(sc.px(o.x), sc.py(o.y) + 2, o.w * T, 26);
        }
        if (o.k === 'stove') {
          g.fillStyle = 'rgba(255,120,40,0.6)';
          g.beginPath();
          g.arc(sc.px(o.x + 0.6), sc.py(o.y + 0.6), 22, 0, 7);
          g.fill();
        }
      }
    }
    g.restore();
  }

  // ---------------------------------------------------------------- emissive layer
  function flashSprite(ctx, x, y, ang, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
    g.addColorStop(0, 'rgba(255,255,235,1)');
    g.addColorStop(0.35, 'rgba(255,210,120,0.9)');
    g.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,190,0.95)';
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.28);
    ctx.lineTo(size * 1.7, 0);
    ctx.lineTo(0, size * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,200,110,0.8)';
    for (const a of [-0.9, 0.9]) {
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.12);
      ctx.lineTo(size * 0.8, 0);
      ctx.lineTo(0, size * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  function tracer(ctx, x0, y0, x1, y1, alpha, width) {
    // a soft orange glow under a hot core, brightest at the head
    ctx.lineCap = 'round';
    for (const [w, cols] of [
      [width * 3.2, ['rgba(255,140,50,0)', `rgba(255,140,50,${0.1 * alpha})`, `rgba(255,150,60,${0.32 * alpha})`]],
      [width, ['rgba(255,190,90,0)', `rgba(255,200,110,${0.4 * alpha})`, `rgba(255,240,200,${alpha})`]],
    ]) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, cols[0]);
      g.addColorStop(0.55, cols[1]);
      g.addColorStop(1, cols[2]);
      ctx.strokeStyle = g;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }

  function buildEmissive(sc, t, out) {
    const c = out || NM.canvas(sc.W, sc.H);
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'lighter';
    const X = sc.px, Y = sc.py;
    const night = sc.lighting === 'night';
    const gen = sc.objs.find((o) => o.k === 'gen');
    if (sc.lever === 'down') {
      S.conduitsEmissive(g, sc, t, night ? 1 : 0.8);
      // the conduits run under the floor: furniture, steps and crew hide them
      g.globalCompositeOperation = 'destination-out';
      if (sc._occ) g.drawImage(sc._occ, 0, 0);
      for (const o of sc.otters) S.otter(g, X(o.x), Y(o.y), o.ang, o);
      g.globalCompositeOperation = 'lighter';
    }
    if (gen) S.generatorEmissive(g, X(gen.x), Y(gen.y), sc.lever === 'down' ? 1 : 0.85, t);
    S.lampsEmissive(g, sc, sc.roomsLit);
    if (sc.roomsLit) {
      S.growBars(g, sc, true);
      for (const o of sc.objs) {
        if (o.k === 'research') S.researchEmissive(g, X(o.x), Y(o.y), o.w, true);
        if (o.k === 'stove') S.stoveEmissive(g, X(o.x), Y(o.y), true);
        if (o.k === 'table') {
          const cx = X(o.x + o.w / 2), cy = Y(o.y + 0.5);
          const lg = g.createRadialGradient(cx, cy, 0, cx, cy, 7);
          lg.addColorStop(0, 'rgba(255,230,170,0.95)');
          lg.addColorStop(0.35, 'rgba(255,170,80,0.45)');
          lg.addColorStop(1, 'rgba(255,140,60,0)');
          g.fillStyle = lg;
          g.fillRect(cx - 7, cy - 7, 14, 14);
        }
      }
    }
    for (const tu of sc.turrets) if (tu.kind === 'basic') S.turretEmissive(g, X(tu.x), Y(tu.y), tu.ang, tu);
    const amb = AMB[sc.lighting];
    for (const m of sc.monsters) S.monsterEmissive(g, X(m.x), Y(m.y), m.ang, m, amb.rim);
    // shots
    for (const s of [...sc.otters, ...sc.turrets]) {
      if (!s.firing || !s.target) continue;
      const on = flashOn(s, t);
      const m = muzzleOf(sc, s);
      const tx = X(s.target.x), ty = Y(s.target.y);
      const ph = frac(t * (4.2 + (s.seed || 0) * 0.37) + (s.phase || 0) * 0.1);
      if (on) {
        const size = s.kind ? 7 : 5.5;
        if (s.kind) {
          const px = -Math.sin(s.ang) * 3.6, py = Math.cos(s.ang) * 3.6;
          flashSprite(g, m.x + px, m.y + py, s.ang, size);
          flashSprite(g, m.x - px, m.y - py, s.ang, size * 0.8);
        } else flashSprite(g, m.x, m.y, s.ang, size);
      }
      // tracer travelling from muzzle to target
      const u = NM.clamp(ph / 0.42, 0, 1);
      const head = 0.35 + 0.65 * u;
      const tail = Math.max(0, head - 0.45);
      const hx = NM.lerp(m.x, tx, head), hy = NM.lerp(m.y, ty, head);
      const tx0 = NM.lerp(m.x, tx, tail), ty0 = NM.lerp(m.y, ty, tail);
      tracer(g, tx0, ty0, hx, hy, 0.95, s.kind ? 2.2 : 1.8);
      if (head > 0.97) {
        g.fillStyle = 'rgba(255,230,170,0.9)';
        for (let k = 0; k < 4; k++) {
          const a = s.ang + Math.PI + (k - 1.5) * 0.5;
          g.fillRect(tx + Math.cos(a) * 3, ty + Math.sin(a) * 3, 1.4, 1.4);
        }
      }
    }
    // mortar: glowing arc trace and burst
    if (sc.mortarShot) {
      const ms = mortarState(sc, t);
      const shot = sc.mortarShot;
      const upto = ms.flying ? ms.s : 1;
      const fade = ms.flying ? 1 : Math.max(0, 1 - ms.e * 1.1);
      g.lineCap = 'round';
      for (let k = 0; k < 40; k++) {
        const s0 = (k / 40) * upto, s1 = ((k + 1) / 40) * upto;
        const [x0, y0] = arcPoint(sc, shot, s0), [x1, y1] = arcPoint(sc, shot, s1);
        const a = (0.05 + 0.35 * Math.pow(s1 / Math.max(upto, 0.001), 3)) * fade;
        g.strokeStyle = `rgba(255,150,60,${a})`;
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      }
      if (ms.flying) {
        const [x, y] = arcPoint(sc, shot, ms.s);
        const gr = g.createRadialGradient(x, y, 0, x, y, 6);
        gr.addColorStop(0, 'rgba(255,240,200,1)');
        gr.addColorStop(1, 'rgba(255,140,40,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, 6, 0, 7);
        g.fill();
      } else {
        const k = boomK(ms.e);
        drawBurst(g, X(shot.to.x), Y(shot.to.y), k, ms.e);
      }
    }
    if (sc.lighting === 'dark') {
      for (const [hx, hy] of sc.def.headlights) {
        const x = X(hx + 0.5), y = Y(hy) + 2;
        const gr = g.createRadialGradient(x, y, 0, x, y, 8);
        gr.addColorStop(0, 'rgba(255,250,230,1)');
        gr.addColorStop(1, 'rgba(255,220,160,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, 8, 0, 7);
        g.fill();
      }
      for (const [mx, my] of markerSpots(sc)) {
        g.fillStyle = 'rgba(255,170,80,0.95)';
        g.beginPath();
        g.arc(X(mx), Y(my), 1.8, 0, 7);
        g.fill();
      }
    }
    return c;
  }
  function drawBurst(g, x, y, k, e) {
    if (k <= 0.01) return;
    const R = NM.rng(99);
    const r = T * (0.9 + 0.6 * Math.min(1, e / 0.15));
    for (let i = 0; i < 5; i++) {
      const a = R() * Math.PI * 2, d = R() * r * 0.5;
      const bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d, br = r * (0.45 + R() * 0.4);
      const gr = g.createRadialGradient(bx, by, 0, bx, by, br);
      gr.addColorStop(0, `rgba(255,215,130,${0.42 * k})`);
      gr.addColorStop(0.3, `rgba(250,130,40,${0.48 * k})`);
      gr.addColorStop(0.7, `rgba(190,50,15,${0.28 * k})`);
      gr.addColorStop(1, 'rgba(160,30,10,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(bx, by, br, 0, 7);
      g.fill();
    }
    // shock ring
    const rr2 = T * (1.2 + 1.6 * Math.min(1, e / 0.3));
    g.strokeStyle = `rgba(255,190,120,${0.1 * k})`;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, rr2, 0, 7);
    g.stroke();
    // sparks
    g.strokeStyle = `rgba(255,220,150,${0.8 * k})`;
    g.lineWidth = 1.1;
    for (let i = 0; i < 18; i++) {
      const a = R() * Math.PI * 2, d0 = r * (0.5 + R() * 0.4), d1 = d0 + 6 + R() * 18;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * d0, y + Math.sin(a) * d0);
      g.lineTo(x + Math.cos(a) * d1, y + Math.sin(a) * d1);
      g.stroke();
    }
  }

  // ---------------------------------------------------------------- haze (additive) and smoke (lit, alpha)
  function drawHaze(ctx, sc, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const night = sc.lighting === 'night';
    for (const s of sc.turrets) {
      if (!s.on || s.kind !== 'basic') continue;
      const ox = sc.px(s.x) + Math.cos(s.ang) * 0.3 * T, oy = sc.py(s.y) + Math.sin(s.ang) * 0.3 * T;
      const r = (night ? 6.5 : 5) * T;
      const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, r);
      const a = night ? 0.07 : 0.025;
      g.addColorStop(0, `rgba(255,245,215,${a})`);
      g.addColorStop(1, 'rgba(255,245,215,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.arc(ox, oy, r, s.ang - 0.15, s.ang + 0.15);
      ctx.closePath();
      ctx.fill();
    }
    if (sc.lighting === 'dark') {
      for (const [hx, hy] of sc.def.headlights) {
        const ox = sc.px(hx + 0.5), oy = sc.py(hy);
        const r = 4 * T;
        const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, r);
        g.addColorStop(0, 'rgba(255,240,210,0.12)');
        g.addColorStop(0.6, 'rgba(255,240,210,0.04)');
        g.addColorStop(1, 'rgba(255,240,210,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.arc(ox, oy, r, -Math.PI / 2 - 0.4, -Math.PI / 2 + 0.4);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function sampler(lm) {
    const g = lm.getContext('2d');
    const data = g.getImageData(0, 0, lm.width, lm.height).data; // once per frame
    return (x, y) => {
      const ix = NM.clamp((x / 2) | 0, 0, lm.width - 1), iy = NM.clamp((y / 2) | 0, 0, lm.height - 1);
      const i = (iy * lm.width + ix) * 4;
      return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    };
  }
  function puff(ctx, x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(col, a));
    g.addColorStop(0.6, css(col, a * 0.55));
    g.addColorStop(1, css(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }
  function litColor(base, light, extra) {
    return [base[0] * Math.min(1.2, light[0] + (extra ? extra[0] : 0)), base[1] * Math.min(1.2, light[1] + (extra ? extra[1] : 0)), base[2] * Math.min(1.2, light[2] + (extra ? extra[2] : 0))];
  }

  function drawSmoke(ctx, sc, t, lightAt) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    const X = sc.px, Y = sc.py;
    // generator steam
    const gen = sc.objs.find((o) => o.k === 'gen');
    if (gen) {
      const gx = X(gen.x + 1.5), gy = Y(gen.y + 0.5);
      for (let i = 0; i < 9; i++) {
        const age = frac(t * 0.25 + i / 9);
        const x = gx + 6 + age * 28 + Math.sin(age * 5 + i) * 4, y = gy - age * 46;
        const r = 5 + age * 16;
        const L = lightAt(x, y);
        puff(ctx, x, y, r, litColor([215, 210, 205], L, [0.15, 0.12, 0.1]), 0.32 * (1 - age));
      }
    }
    // mortar trail smoke and burst smoke
    if (sc.mortarShot) {
      const ms = mortarState(sc, t);
      const upto = ms.flying ? ms.s : 1;
      const age0 = ms.flying ? 0 : ms.e;
      for (let k = 1; k <= 26; k++) {
        const s = (k / 26) * upto;
        const [x, y] = arcPoint(sc, sc.mortarShot, s);
        const age = (upto - s) + age0;
        const r = 3.5 + age * 10;
        const L0 = lightAt(x, y), A = AMB[sc.lighting].out;
        const L = [Math.max(L0[0], A[0]), Math.max(L0[1], A[1]), Math.max(L0[2], A[2])];
        puff(ctx, x, y, r, litColor([200, 196, 190], L, [0.18, 0.18, 0.2]), Math.max(0, 0.5 - age * 0.3));
      }
      if (!ms.flying) {
        const R = NM.rng(7);
        const bx = X(sc.mortarShot.to.x), by = Y(sc.mortarShot.to.y);
        for (let i = 0; i < 14; i++) {
          const a = R() * Math.PI * 2, d = (0.6 + R() * 0.9) * T * (0.7 + ms.e);
          const x = bx + Math.cos(a) * d, y = by + Math.sin(a) * d;
          const L = lightAt(x, y);
          puff(ctx, x, y, (8 + R() * 10) * (0.8 + ms.e), litColor([70, 64, 60], L, [0.25, 0.2, 0.15]), 0.4 * Math.min(1, ms.e * 6) * (1 - ms.e * 0.6));
        }
      }
    }
    // breach dust
    for (const d of sc.dust) {
      const R = NM.rng(d.seed);
      for (let i = 0; i < 10; i++) {
        const a = R() * Math.PI * 2, dist = (0.35 + R() * 0.65) * d.r * T * 0.8; // keep the hole itself readable
        const x = X(d.x) + Math.cos(a) * dist + Math.sin(t + i) * 2, y = Y(d.y) + Math.sin(a) * dist;
        const L = lightAt(x, y);
        puff(ctx, x, y, 8 + R() * 12, litColor([150, 138, 124], L, [0.12, 0.13, 0.16]), 0.24);
      }
    }
    // exhaust trailing behind the moving machine
    if (sc.moving && sc.mapId === 'main') {
      for (const [ex, ey] of sc.def.exhausts) {
        const x0 = X(ex + 0.5), y0 = Y(ey + 0.5);
        for (let i = 0; i < 16; i++) {
          const age = frac(t * 0.6 + i / 16);
          const x = x0 + Math.sin(i * 1.7 + age * 3) * (3 + age * 14), y = y0 + 6 + age * 4.2 * T;
          const r = 6 + age * 26;
          // exhaust is hot and lit from the vent: it stays visible near the hull, then the dark eats it
          const L0 = lightAt(x, y), k = 0.85 * Math.pow(1 - age, 1.4);
          const L = [Math.max(L0[0], k), Math.max(L0[1], k * 0.96), Math.max(L0[2], k * 0.92)];
          puff(ctx, x, y, r, litColor([200, 196, 192], L), 0.62 * (1 - age));
        }
      }
    }
    ctx.restore();
  }

  function vignette(ctx, sc) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const g = ctx.createRadialGradient(sc.W / 2, sc.H / 2, sc.H * 0.35, sc.W / 2, sc.H / 2, sc.W * 0.62);
    g.addColorStop(0, 'rgb(255,255,255)');
    g.addColorStop(1, sc.lighting === 'day' ? 'rgb(190,186,182)' : 'rgb(150,150,160)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, sc.W, sc.H);
    ctx.restore();
  }

  // ---------------------------------------------------------------- placement preview (bonus 2)
  function drawPreview(ctx, sc) {
    const p = sc.preview;
    if (!p) return;
    const { vis, hid } = NM.rangeTiles(sc.an, p.x, p.y, p.range);
    const X = sc.px, Y = sc.py;
    const key = (x, y) => x + ',' + y;
    // painted area mask
    const m = NM.canvas(sc.W, sc.H);
    const mg = m.getContext('2d');
    mg.fillStyle = '#fff';
    for (const k of vis) {
      const [x, y] = k.split(',').map(Number);
      mg.fillRect(X(x), Y(y), T, T);
    }
    // white edge that fades toward the inside: mask minus its own blur
    const edge = NM.canvas(sc.W, sc.H);
    const eg = edge.getContext('2d');
    eg.drawImage(m, 0, 0);
    eg.globalCompositeOperation = 'destination-out';
    eg.filter = 'blur(14px)';
    eg.drawImage(m, 0, 0);
    eg.drawImage(m, 0, 0);
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.drawImage(m, 0, 0);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(edge, 0, 0);
    ctx.restore();
    // hatching on tiles in range that the turret cannot see
    ctx.save();
    ctx.beginPath();
    for (const k of hid) {
      const [x, y] = k.split(',').map(Number);
      ctx.rect(X(x), Y(y), T, T);
    }
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, 0, sc.W, sc.H);
    ctx.strokeStyle = 'rgba(255,255,255,0.33)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let d = -sc.H; d < sc.W; d += 8) {
      ctx.moveTo(d, sc.H);
      ctx.lineTo(d + sc.H, 0);
    }
    ctx.stroke();
    ctx.restore();
    // crisp outline along tile edges of the painted area
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const k of vis) {
      const [x, y] = k.split(',').map(Number);
      const x0 = X(x), y0 = Y(y);
      if (!vis.has(key(x, y - 1))) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + T, y0); }
      if (!vis.has(key(x, y + 1))) { ctx.moveTo(x0, y0 + T); ctx.lineTo(x0 + T, y0 + T); }
      if (!vis.has(key(x - 1, y))) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + T); }
      if (!vis.has(key(x + 1, y))) { ctx.moveTo(x0 + T, y0); ctx.lineTo(x0 + T, y0 + T); }
    }
    ctx.stroke();
    ctx.restore();
    // the tile the turret will take: green = can build, red = cannot
    const tx = X(p.x), ty = Y(p.y);
    ctx.save();
    ctx.fillStyle = p.ok ? 'rgba(60,220,110,0.5)' : 'rgba(235,60,50,0.55)';
    ctx.fillRect(tx, ty, T, T);
    ctx.strokeStyle = p.ok ? 'rgba(140,255,170,1)' : 'rgba(255,140,130,1)';
    ctx.lineWidth = 2;
    ctx.strokeRect(tx + 1, ty + 1, T - 2, T - 2);
    ctx.globalAlpha = 0.8;
    S.turret(ctx, tx + T / 2, ty + T / 2, p.ok ? 0 : -Math.PI / 4, { on: false });
    ctx.restore();
  }

  // ---------------------------------------------------------------- main entry
  NM.render = function (canvas, sc, t) {
    const ctx = canvas.getContext('2d');
    if (!sc._static) sc._static = buildStatic(sc);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    ctx.drawImage(sc._static, 0, 0);
    if (sc.moving) {
      // tracks rolling: belt scrolls and is smeared by motion
      S.tracks(ctx, sc, t * 60);
      const tr = sc.def.tracks;
      for (const tx0 of [tr.left, tr.right]) S.smearVertical(ctx, sc.px(tx0), sc.py(tr.y0) - 8, 2 * T, (tr.y1 - tr.y0 + 1) * T + 16, 4, 2);
    }
    drawActors(ctx, sc, t);
    // light
    sc._lm = buildLightmap(sc, t, sc._lm);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sc._lm, 0, 0, sc.W, sc.H);
    ctx.restore();
    // glow
    sc._em = buildEmissive(sc, t, sc._em);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(sc._em, 0, 0);
    sc._b1 = sc._b1 || NM.canvas(sc.W / 4, sc.H / 4);
    sc._b2 = sc._b2 || NM.canvas(sc.W / 8, sc.H / 8);
    for (const [b, blur, a] of [[sc._b1, 3, 0.9], [sc._b2, 4, 0.8]]) {
      const bg = b.getContext('2d');
      bg.globalCompositeOperation = 'source-over';
      bg.clearRect(0, 0, b.width, b.height);
      bg.filter = `blur(${blur}px)`;
      bg.drawImage(sc._em, 0, 0, b.width, b.height);
      bg.filter = 'none';
      ctx.globalAlpha = a;
      ctx.drawImage(b, 0, 0, sc.W, sc.H);
    }
    ctx.restore();
    drawHaze(ctx, sc, t);
    drawSmoke(ctx, sc, t, sampler(sc._lm));
    if (sc.lighting !== 'dark') vignette(ctx, sc);
    drawPreview(ctx, sc);
  };
})();
