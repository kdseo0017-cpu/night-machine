// Night Machine look-dev round 2 — scene set-ups (who stands where, which lights are on).
// Positions are in tile units; a value of x+0.5 is the centre of tile x.
(function () {
  'use strict';
  const NM = window.NM;
  const T = NM.T;
  const W = 1920, H = 1080;

  function base(mapId, ox, oy, opts) {
    const def = NM.MAPS[mapId];
    const an = NM.analyze(def, { wrecks: opts.wrecks || [] });
    const sc = {
      mapId, def, an, ox, oy, W, H,
      objs: NM.objects(an),
      otters: [], monsters: [], corpses: [], turrets: [], shots: [],
      wallHits: [], wrecks: opts.wrecks || [], dust: [], debris: [],
      ...opts,
    };
    sc.segs = NM.buildSegments(an, ox, oy);
    sc.px = (tx) => ox + tx * T;
    sc.py = (ty) => oy + ty * T;
    return sc;
  }

  // A crowd at a wall: striker on the facing tile, pushers in a fan of 3 then 5 tiles behind it.
  function crowd(sc, sx, sy, dir, fill, seed) {
    const R = NM.rng(seed);
    const bx = -dir[0], by = -dir[1]; // "behind"
    const px = -by, py = bx; // perpendicular
    const order = [[0, 0]];
    order.push([1, 0], [1, -1], [1, 1], [2, 0], [2, -1], [2, 1], [2, -2], [2, 2]);
    const out = [];
    const strikeAng = Math.atan2(dir[1], dir[0]);
    for (let i = 0; i < Math.min(fill, order.length); i++) {
      const [row, k] = order[i];
      const tx = sx + bx * row + px * k, ty = sy + by * row + py * k;
      // pushers lean toward the striker; small seeded jitter inside the tile
      const jx = (R() - 0.5) * 0.18 + dir[0] * (row ? 0.12 : 0.06);
      const jy = (R() - 0.5) * 0.18 + dir[1] * (row ? 0.12 : 0.06);
      const cx = tx + 0.5 + jx, cy = ty + 0.5 + jy;
      const ang = row === 0 ? strikeAng + (R() - 0.5) * 0.15 : Math.atan2(sy + 0.5 - cy, sx + 0.5 - cx) + (R() - 0.5) * 0.35;
      out.push({ x: cx, y: cy, ang, pose: row === 0 ? 'strike' : 'push', seed: (seed * 31 + i * 7) | 0, phase: R() * 6, scale: 0.94 + R() * 0.08, crowd: [sx, sy, dir] });
    }
    return out;
  }

  function aimAt(a, b) {
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  function nearestMonster(sc, o, filter) {
    let best = null, bd = Infinity;
    for (const m of sc.monsters) {
      if (filter && !filter(m)) continue;
      const d = Math.hypot(m.x - o.x, m.y - o.y);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  // ---------------------------------------------------------------- the big raid (scenes 1 and 2)
  function raid(lighting, breach) {
    const sc = base('main', 372, 180, {
      id: lighting + '-raid', lighting, lever: 'down', roomsLit: false, moving: false, breach,
      wrecks: breach ? ['23,9'] : [],
    });
    const C = [
      crowd(sc, 24, 4, [-1, 0], 8, 11),
      crowd(sc, 24, 9, [-1, 0], 9, 12),
      crowd(sc, 24, 14, [-1, 0], 7, 13),
      crowd(sc, 24, 18, [-1, 0], 5, 14),
      crowd(sc, 23, 20, [0, -1], 6, 15),
    ];
    for (const c of C) sc.monsters.push(...c);
    const approach = [
      [28.6, 2.2], [30.8, 4.6], [33.5, 3.0], [29.4, 7.0], [31.9, 8.4], [35.6, 6.6], [28.8, 11.6],
      [31.2, 12.8], [34.4, 11.0], [29.6, 16.2], [32.3, 17.6], [36.2, 15.4], [28.4, 20.6], [31.0, 21.8],
    ];
    const R = NM.rng(77);
    approach.forEach(([x, y], i) => {
      if (breach && i >= 12) return; // keep the total near 50 when two more monsters get inside
      // head for the nearest crowd
      let best = C[0][0], bd = Infinity;
      for (const c of C) {
        const d = Math.hypot(c[0].x - x, c[0].y - y);
        if (d < bd) { bd = d; best = c[0]; }
      }
      const ang = Math.atan2(best.y - y, best.x + 1.6 - x) + (R() - 0.5) * 0.5;
      sc.monsters.push({ x, y, ang, pose: 'walk', seed: 500 + i * 13, phase: R() * 6, scale: 0.92 + R() * 0.1 });
    });
    sc.corpses = [[27.2, 6.2], [28.0, 13.4], [27.0, 19.9], [30.2, 10.2], [27.6, 1.2], [33.0, 14.3]].map(([x, y], i) => ({ x, y, ang: i * 1.7, pose: 'dead', seed: 900 + i, scale: 0.95 }));

    if (breach) {
      // the striker at (24,9) is through the rubble; one monster is already in the corridor
      const c2 = C[1];
      c2[0].x = 23.5; c2[0].y = 9.45; c2[0].ang = Math.PI * 1.08; c2[0].pose = 'walk';
      sc.monsters.push({ x: 22.5, y: 8.4, ang: -Math.PI / 2, pose: 'strike', seed: 4242, phase: 1, scale: 0.97, inside: true });
      c2[0].inside = true;
      sc.dust.push({ x: 23.4, y: 9.5, r: 1.3, seed: 5 }, { x: 24.3, y: 9.4, r: 1.0, seed: 6 }, { x: 22.6, y: 9.7, r: 0.8, seed: 7 });
      sc.debris.push(
        { x: 22.5, y: 9.55, spread: 0.55, n: 18, seed: 81 },
        { x: 24.6, y: 9.5, spread: 0.9, n: 22, seed: 82 },
        { x: 25.8, y: 9.6, spread: 1.5, n: 26, seed: 83, big: 1.6 },
      );
      // the wall blocks either side of the hole are cracked too
      sc.wallHits.push({ x: 23, y: 8, side: 'e', amount: 0.75 }, { x: 23, y: 10, side: 'e', amount: 0.75 });
    }

    // otters in combat gear on the east firing steps
    const steps = [[22, 3], [22, 7], [22, 11], [22, 16]];
    steps.forEach(([sx, sy], i) => {
      const o = { x: sx + 0.5, y: sy + 0.5, gear: 'combat', item: 'rifle', ang: 0, firing: true, phase: i * 0.37, seed: i }; // all four fire (the brief); flashes are out of step
      sc.otters.push(o);
    });
    for (const o of sc.otters) {
      let tgt;
      if (breach && (o.y === 7.5 || o.y === 11.5)) tgt = nearestMonster(sc, o, (m) => m.inside);
      else tgt = nearestMonster(sc, o, (m) => m.x > 23.2 && Math.abs(m.y - o.y) < 3.2 && !m.inside);
      if (!tgt) tgt = nearestMonster(sc, o, (m) => m.x > 23.2);
      o.target = tgt;
      o.ang = aimAt(o, tgt);
    }

    // turrets: basic on the four corners (west pair idle: nothing in range), mortar on the inner wall
    const tNE = { x: 23.5, y: 1.5, kind: 'basic', on: true, firing: true, phase: 0.1 };
    tNE.target = sc.monsters.find((m) => Math.abs(m.x - 28.6) < 0.01);
    const tSE = { x: 23.5, y: 19.5, kind: 'basic', on: true, firing: true, phase: 0.55 };
    tSE.target = sc.monsters.find((m) => Math.abs(m.x - 28.4) < 0.01) || nearestMonster(sc, tSE, (m) => m.x > 24);
    const tNW = { x: 0.5, y: 1.5, kind: 'basic', on: true, firing: false, ang: -Math.PI * 0.75 };
    const tSW = { x: 0.5, y: 19.5, kind: 'basic', on: true, firing: false, ang: Math.PI * 0.75 };
    const mortar = { x: 11.5, y: 13.5, kind: 'mortar', on: true, firing: false, impact: { x: 25.7, y: 14.5 } };
    for (const t of [tNE, tSE]) t.ang = aimAt(t, t.target);
    mortar.ang = aimAt(mortar, mortar.impact);
    sc.turrets.push(tNE, tSE, tNW, tSW, mortar);
    sc.mortarShot = { from: { x: 11.5, y: 13.5 }, to: mortar.impact, apex: 4.6 };

    sc.wallHits = sc.wallHits.concat([
      { x: 23, y: 4, side: 'e', amount: 0.5 },
      { x: 23, y: 9, side: 'e', amount: 0.85 },
      { x: 23, y: 14, side: 'e', amount: 0.6 },
      { x: 23, y: 18, side: 'e', amount: 0.4 },
      { x: 23, y: 19, side: 's', amount: 0.5 },
    ].filter((w) => !(breach && w.x === 23 && w.y === 9)));
    return sc;
  }

  // ---------------------------------------------------------------- domestic scenes (dark era, and day peace for the previews)
  function chores(sc) {
    sc.otters.push(
      { x: 4.5, y: 6.2, ang: -Math.PI / 2, gear: 'work', item: 'spoon', task: 'eat', armR: [6.5, 5], armL: [5.5, -6] },
      { x: 4.5, y: 10.45, ang: -Math.PI / 2 - 0.15, gear: 'work', item: 'can', task: 'water', armR: [6.5, 5.5] },
      { x: 18.55, y: 3.25, ang: -Math.PI / 2, gear: 'work', item: null, task: 'research', armR: [7.5, 4], armL: [7.5, -4] },
      { x: 6.5, y: 15.25, ang: -Math.PI / 2 + 0.1, gear: 'work', item: 'spoon', task: 'cook', armR: [7, 5] },
    );
  }
  function turretsOff(sc, mapId) {
    const corners = mapId === 'main' ? [[23.5, 1.5, -0.6], [23.5, 19.5, 0.6], [0.5, 1.5, -2.5], [0.5, 19.5, 2.5]] : [[8.5, 0.5, -0.6], [8.5, 8.5, 0.6], [0.5, 0.5, -2.5], [0.5, 8.5, 2.5]];
    for (const [x, y, a] of corners) sc.turrets.push({ x, y, kind: 'basic', on: false, firing: false, ang: a });
    if (mapId === 'main') sc.turrets.push({ x: 11.5, y: 13.5, kind: 'mortar', on: false, ang: 0 });
  }

  function darkEra() {
    const sc = base('main', 528, 180, { id: 'dark-era', lighting: 'dark', lever: 'up', roomsLit: true, moving: true });
    chores(sc);
    turretsOff(sc, 'main');
    return sc;
  }

  function placement(which) {
    const sc = base('main', 528, 180, { id: 'place-' + which, lighting: 'day', lever: 'up', roomsLit: true, moving: false });
    chores(sc);
    turretsOff(sc, 'main');
    sc.preview = which === 'wall' ? { x: 23, y: 5, ok: true, range: 7 } : { x: 17, y: 5, ok: false, range: 7 };
    return sc;
  }

  // ---------------------------------------------------------------- bonus: the 9x9 starting deck in a night raid
  function deck9() {
    const sc = base('deck9', 760, 378, { id: 'deck9-night', lighting: 'night', lever: 'down', roomsLit: false, moving: false });
    sc.monsters.push(...crowd(sc, 9, 3, [-1, 0], 6, 21), ...crowd(sc, 9, 6, [-1, 0], 7, 22));
    const approach = [[13.4, 1.4], [15.6, 3.2], [13.2, 5.0], [16.4, 6.4], [14.0, 8.2], [18.2, 4.4], [12.6, 9.6], [17.4, 8.9]];
    const R = NM.rng(5);
    approach.forEach(([x, y], i) => sc.monsters.push({ x, y, ang: Math.PI + (R() - 0.5) * 0.6, pose: 'walk', seed: 300 + i, phase: R() * 6, scale: 0.93 + R() * 0.08 }));
    sc.corpses = [[12.2, 2.6], [11.8, 7.4], [14.8, 5.6]].map(([x, y], i) => ({ x, y, ang: i * 2.1, pose: 'dead', seed: 700 + i, scale: 0.95 }));
    const stepOt = [[7, 3, true], [7, 5, true], [1, 4, false]];
    stepOt.forEach(([sx, sy, east], i) => sc.otters.push({ x: sx + 0.5, y: sy + 0.5, gear: 'combat', item: 'rifle', ang: east ? 0 : Math.PI, firing: east, phase: i * 0.4, seed: i }));
    for (const o of sc.otters) {
      if (o.ang !== 0) continue;
      o.target = nearestMonster(sc, o, (m) => m.x > 8.5);
      o.ang = aimAt(o, o.target);
    }
    const tNE = { x: 8.5, y: 0.5, kind: 'basic', on: true, firing: true, phase: 0.2 };
    tNE.target = nearestMonster(sc, tNE, (m) => m.x > 11 && m.y < 3);
    const tSE = { x: 8.5, y: 8.5, kind: 'basic', on: true, firing: true, phase: 0.6 };
    tSE.target = nearestMonster(sc, tSE, (m) => m.x > 11 && m.y > 6);
    for (const t of [tNE, tSE]) t.ang = aimAt(t, t.target);
    sc.turrets.push(tNE, tSE, { x: 0.5, y: 0.5, kind: 'basic', on: true, firing: false, ang: -Math.PI * 0.75 }, { x: 0.5, y: 8.5, kind: 'basic', on: true, firing: false, ang: Math.PI * 0.75 });
    sc.wallHits = [{ x: 8, y: 3, side: 'e', amount: 0.55 }, { x: 8, y: 6, side: 'e', amount: 0.7 }];
    return sc;
  }

  NM.SCENES = [
    { id: 'day-raid', label: '1 낮 습격', build: () => raid('day', false) },
    { id: 'night-raid', label: '2 밤 습격', build: (o) => raid('night', !!(o && o.breach)), hasBreach: true },
    { id: 'dark-era', label: '3 암흑기 내정', build: darkEra },
    { id: 'deck9-night', label: '덤1 9×9 밤 습격', build: deck9 },
    { id: 'place-wall', label: '덤2-① 포탑 배치: 벽 위', build: () => placement('wall') },
    { id: 'place-floor', label: '덤2-② 포탑 배치: 방 바닥', build: () => placement('floor') },
  ];
})();
