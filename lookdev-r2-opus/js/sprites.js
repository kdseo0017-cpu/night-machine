// Night Machine look-dev round 2 — everything drawn in code: ground, tracks, floors, walls, furniture, actors.
// All functions draw "albedo" (surface colour before lighting) unless their name says emissive.
(function () {
  'use strict';
  const NM = window.NM;
  const T = NM.T;
  const { rr, ell, sh, css, hex, mix, mul, hash2 } = NM;
  const S = (NM.S = {});

  // ---------------------------------------------------------------- ground
  S.ground = function (ctx, W, H, seed, opts) {
    opts = opts || {};
    const hw = W >> 1, hh = H >> 1;
    const c = NM.canvas(hw, hh);
    const g = c.getContext('2d');
    const img = g.createImageData(hw, hh);
    const d = img.data;
    const lo = [60, 52, 46], hi = [118, 104, 92];
    // height field for relief shading (light from the top-left): lumpy rock at two scales
    const hgt = new Float32Array(hw * hh);
    for (let y = 0; y < hh; y++)
      for (let x = 0; x < hw; x++)
        hgt[y * hw + x] = NM.fbm(x / 20, y / 20, seed + 21, 3) * 0.9 + NM.fbm(x / 6.5, y / 6.5, seed + 22, 2) * 0.28;
    for (let y = 0; y < hh; y++) {
      for (let x = 0; x < hw; x++) {
        const n = NM.fbm(x / 70, y / 70, seed, 4);
        const t = NM.clamp(n * 1.3 - 0.3, 0, 1);
        const x0 = x > 0 ? x - 1 : x, y0 = y > 0 ? y - 1 : y, x1 = x < hw - 1 ? x + 1 : x, y1 = y < hh - 1 ? y + 1 : y;
        const slope = hgt[y0 * hw + x0] - hgt[y1 * hw + x1];
        const shade = NM.clamp(1 + slope * 3.4, 0.55, 1.45);
        const j = (hash2(x, y, seed + 3) - 0.5) * 10;
        const i = (y * hw + x) * 4;
        d[i] = (lo[0] + (hi[0] - lo[0]) * t) * shade + j;
        d[i + 1] = (lo[1] + (hi[1] - lo[1]) * t) * shade + j;
        d[i + 2] = (lo[2] + (hi[2] - lo[2]) * t) * shade + j * 0.9;
        d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(c, 0, 0, W, H);
    const R = NM.rng(seed + 11);
    // craters: pits, so the near (top-left) inner wall is in shadow and the far (bottom-right) inner wall catches light
    for (let k = 0; k < 30; k++) {
      const x = R() * W, y = R() * H, r = 7 + R() * 26;
      const gr = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.05, x, y, r);
      gr.addColorStop(0, 'rgba(16,12,10,0.62)');
      gr.addColorStop(0.65, 'rgba(22,17,14,0.42)');
      gr.addColorStop(1, 'rgba(22,17,14,0)');
      ctx.fillStyle = gr;
      ell(ctx, x, y, r, r * 0.86, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(165,150,135,0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.78, r * 0.66, 0, Math.PI * -0.05, Math.PI * 0.75);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,135,120,0.22)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.02, r * 0.9, 0, Math.PI * 0.95, Math.PI * 1.75);
      ctx.stroke();
    }
    // fine grain at full resolution (a small noise tile used as a repeating pattern)
    const gt = NM.canvas(192, 192), gtx = gt.getContext('2d'), gi = gtx.createImageData(192, 192);
    for (let i = 0; i < 192 * 192; i++) {
      const v = hash2(i % 192, (i / 192) | 0, seed + 5);
      const l = v > 0.5;
      gi.data[i * 4] = gi.data[i * 4 + 1] = gi.data[i * 4 + 2] = l ? 235 : 12;
      gi.data[i * 4 + 3] = Math.abs(v - 0.5) * 2 * (l ? 34 : 52);
    }
    gtx.putImageData(gi, 0, 0);
    ctx.fillStyle = ctx.createPattern(gt, 'repeat');
    ctx.fillRect(0, 0, W, H);
    // gravel, pebbles and a few larger rocks, lit from the top-left
    for (let k = 0; k < 9000; k++) {
      const x = R() * W, y = R() * H;
      const big = R() < 0.045;
      const r = big ? 2.4 + R() * 4.6 : 0.6 + R() * 1.5;
      ctx.fillStyle = big ? 'rgba(18,14,11,0.5)' : 'rgba(18,14,11,0.38)';
      ell(ctx, x + r * 0.4, y + r * 0.5, r, r * 0.8, 0);
      ctx.fill();
      const base = 0.7 + R() * 0.55;
      ctx.fillStyle = css(mul([96, 86, 76], base));
      ell(ctx, x, y, r, r * 0.8, R() * 3);
      ctx.fill();
      if (big || r > 1.4) {
        ctx.fillStyle = 'rgba(200,186,170,0.3)';
        ell(ctx, x - r * 0.3, y - r * 0.3, r * 0.5, r * 0.32, 0);
        ctx.fill();
      }
    }
    // cracks
    ctx.strokeStyle = 'rgba(28,22,18,0.28)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 26; k++) {
      let x = R() * W, y = R() * H, a = R() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const n = 4 + ((R() * 6) | 0);
      for (let i = 0; i < n; i++) {
        a += (R() - 0.5) * 1.2;
        x += Math.cos(a) * (6 + R() * 10);
        y += Math.sin(a) * (6 + R() * 10);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  // vertical motion smear (the machine is driving "up" the screen)
  S.smearVertical = function (ctx, x, y, w, h, len, steps) {
    const c = NM.canvas(w, h);
    const g = c.getContext('2d');
    g.drawImage(ctx.canvas, x, y, w, h, 0, 0, w, h);
    ctx.save();
    for (let i = 1; i <= steps; i++) {
      ctx.globalAlpha = 1 / (i + 1);
      ctx.drawImage(c, x, y + (len * i) / steps);
    }
    ctx.restore();
  };

  // ---------------------------------------------------------------- tracks
  S.tracks = function (ctx, sc, offset) {
    const tr = sc.def.tracks;
    for (const tx0 of [tr.left, tr.right]) {
      const x = sc.ox + tx0 * T, y = sc.oy + tr.y0 * T;
      const w = 2 * T, h = (tr.y1 - tr.y0 + 1) * T;
      S.trackUnit(ctx, x, y, w, h, offset || 0, tx0 < 0);
    }
  };
  S.trackUnit = function (ctx, x, y, w, h, offset, isLeft) {
    ctx.save();
    // ground shadow (layered fills: canvas blur filters are far too slow to use every frame)
    for (let k = 4; k >= 0; k--) {
      ctx.fillStyle = 'rgba(10,8,6,0.13)';
      rr(ctx, x - 2 - k * 1.5, y - 4 - k * 1.5, w + 10 + k * 3, h + 14 + k * 3, 14 + k);
      ctx.fill();
    }
    // frame
    const pad = 3;
    rr(ctx, x + 1, y - 6, w - 2, h + 12, 16);
    ctx.fillStyle = '#232324';
    ctx.fill();
    // belt
    ctx.save();
    rr(ctx, x + pad + 1, y - 4, w - 2 * pad - 2, h + 8, 14);
    ctx.clip();
    ctx.fillStyle = '#141415';
    ctx.fillRect(x, y - 8, w, h + 16);
    const pitch = 9;
    const o = ((offset % pitch) + pitch) % pitch;
    for (let py = y - 8 - pitch + o; py < y + h + 8; py += pitch) {
      const gr = ctx.createLinearGradient(0, py, 0, py + pitch - 2);
      gr.addColorStop(0, '#5a5a5c');
      gr.addColorStop(0.45, '#434345');
      gr.addColorStop(1, '#2a2a2b');
      ctx.fillStyle = gr;
      ctx.fillRect(x + pad + 2, py, w - 2 * pad - 4, pitch - 2);
      // centre lug and grousers
      ctx.fillStyle = '#6c6c6f';
      ctx.fillRect(x + w / 2 - 6, py + 1, 12, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x + pad + 2, py + pitch - 3, w - 2 * pad - 4, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x + pad + 2, py, w - 2 * pad - 4, 1);
    }
    // edge darkening for roundness
    const eg = ctx.createLinearGradient(x, 0, x + w, 0);
    eg.addColorStop(0, 'rgba(0,0,0,0.55)');
    eg.addColorStop(0.18, 'rgba(0,0,0,0)');
    eg.addColorStop(0.82, 'rgba(0,0,0,0)');
    eg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = eg;
    ctx.fillRect(x, y - 8, w, h + 16);
    const vg = ctx.createLinearGradient(0, y - 6, 0, y + h + 6);
    vg.addColorStop(0, 'rgba(0,0,0,0.6)');
    vg.addColorStop(0.04, 'rgba(0,0,0,0)');
    vg.addColorStop(0.96, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = vg;
    ctx.fillRect(x, y - 8, w, h + 16);
    ctx.restore();
    // inner side skirt (towards the hull)
    const sx = isLeft ? x + w - 6 : x;
    ctx.fillStyle = '#3a3a3c';
    ctx.fillRect(sx, y + 4, 6, h - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(sx, y + 4, 6, 1);
    for (let py = y + 16; py < y + h - 8; py += 3 * T) {
      ctx.fillStyle = '#2b2b2d';
      ctx.fillRect(isLeft ? x + w - 2 : x - 2, py, 6, 14);
    }
    ctx.restore();
  };

  // ---------------------------------------------------------------- hull deck plinth
  S.hullPlinth = function (ctx, sc) {
    const an = sc.an;
    const m = NM.canvas(sc.W, sc.H);
    const mg = m.getContext('2d');
    mg.fillStyle = '#000';
    for (let y = 0; y < an.h; y++)
      for (let x = 0; x < an.w; x++) if (an.isHull(x, y)) mg.fillRect(sc.ox + x * T, sc.oy + y * T, T, T);
    ctx.save();
    // soft contact shadow of the whole hull on the ground
    ctx.globalAlpha = 0.6;
    ctx.filter = 'blur(10px)';
    ctx.drawImage(m, 4, 7);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#2f2e2c';
    for (let y = 0; y < an.h; y++)
      for (let x = 0; x < an.w; x++) if (an.isHull(x, y)) ctx.fillRect(sc.ox + x * T - 3, sc.oy + y * T - 3, T + 6, T + 6);
    ctx.restore();
  };

  // ---------------------------------------------------------------- floors
  const FLOOR = {
    bedroom: 'wood', lever: 'diamond', med: 'tileBlue', corridor: 'grate', farm: 'farm',
    hall: 'steel', supply: 'steel', kitchen: 'checker', storage: 'steelDark', deck: 'steel',
  };
  S.floors = function (ctx, sc) {
    const an = sc.an;
    for (let y = 0; y < an.h; y++)
      for (let x = 0; x < an.w; x++) {
        if (!an.isInterior(x, y)) continue;
        const type = FLOOR[an.typeAt(x, y)] || 'steel';
        S.floorTile(ctx, type, x, y, sc.ox + x * T, sc.oy + y * T);
      }
  };
  S.floorTile = function (ctx, type, tx, ty, px, py) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, T, T);
    ctx.clip();
    const v = (a, b) => hash2(tx * 7 + a, ty * 13 + b, 91);
    if (type === 'wood') {
      const ph = 9;
      for (let r = 0; r < 4; r++) {
        const yy = py + r * ph;
        const row = ty * 4 + r;
        const seg = 54; // plank length
        const off = (hash2(row, 0, 5) * seg) | 0;
        // planks that cross this tile
        const wx0 = tx * T;
        let start = Math.floor((wx0 - off) / seg) * seg + off;
        for (let s = start; s < wx0 + T; s += seg) {
          const k = hash2(row, Math.floor(s / seg), 6);
          const base = mix(hex('#7d5434'), hex('#94673f'), k);
          ctx.fillStyle = css(base);
          ctx.fillRect(px + (s - wx0), yy, seg, ph);
          ctx.fillStyle = 'rgba(60,35,18,0.25)';
          for (let gline = 0; gline < 2; gline++) ctx.fillRect(px + (s - wx0) + 3, yy + 2 + gline * 4 + k * 2, seg - 6, 0.6);
          ctx.fillStyle = 'rgba(40,22,10,0.9)';
          ctx.fillRect(px + (s - wx0), yy, 1, ph);
        }
        ctx.fillStyle = 'rgba(40,22,10,0.85)';
        ctx.fillRect(px, yy + ph - 1, T, 1);
        ctx.fillStyle = 'rgba(255,220,170,0.08)';
        ctx.fillRect(px, yy, T, 1);
      }
    } else if (type === 'tileBlue') {
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) {
          const k = v(i, j);
          ctx.fillStyle = css(mix(hex('#a6c5d6'), hex('#b9d6e4'), k));
          ctx.fillRect(px + i * 18, py + j * 18, 18, 18);
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.fillRect(px + i * 18 + 1, py + j * 18 + 1, 16, 1);
        }
      ctx.fillStyle = '#6f8fa2';
      ctx.fillRect(px, py, T, 1);
      ctx.fillRect(px, py + 18, T, 1);
      ctx.fillRect(px, py, 1, T);
      ctx.fillRect(px + 18, py, 1, T);
    } else if (type === 'checker') {
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) {
          const dark = (tx * 2 + i + ty * 2 + j) % 2 === 0;
          const k = v(i + 3, j);
          ctx.fillStyle = css(mul(hex(dark ? '#6a4a36' : '#86624a'), 0.94 + k * 0.1));
          ctx.fillRect(px + i * 18, py + j * 18, 18, 18);
        }
      ctx.fillStyle = 'rgba(30,18,10,0.6)';
      ctx.fillRect(px, py, T, 1);
      ctx.fillRect(px, py + 18, T, 1);
      ctx.fillRect(px, py, 1, T);
      ctx.fillRect(px + 18, py, 1, T);
    } else if (type === 'grate') {
      ctx.fillStyle = '#4d5053';
      ctx.fillRect(px, py, T, T);
      for (let yy = 3; yy < T; yy += 5) {
        ctx.fillStyle = '#1f2123';
        ctx.fillRect(px + 4, py + yy, T - 8, 2);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(px + 4, py + yy + 2, T - 8, 1);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(px, py, T, 1);
      ctx.fillRect(px, py, 1, T);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(px + 1, py + 1, T - 1, 1);
    } else if (type === 'farm') {
      const k = v(1, 1);
      ctx.fillStyle = css(mix(hex('#3e4836'), hex('#46513c'), k));
      ctx.fillRect(px, py, T, T);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(px, py, T, 1);
      ctx.fillRect(px, py, 1, T);
      ctx.fillStyle = 'rgba(160,190,130,0.08)';
      ctx.fillRect(px + 1, py + 1, T - 1, 1);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = 'rgba(25,30,20,0.35)';
        ctx.fillRect(px + v(i, 7) * T, py + v(7, i) * T, 2, 1.5);
      }
    } else {
      // steel family
      const base = type === 'steelDark' ? hex('#55534f') : type === 'diamond' ? hex('#4f4e4c') : hex('#5f5c57');
      const k = v(2, 2);
      ctx.fillStyle = css(mul(base, 0.94 + k * 0.12));
      ctx.fillRect(px, py, T, T);
      if (type === 'diamond') {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        for (let yy = 2; yy < T; yy += 6)
          for (let xx = (yy / 6) % 2 ? 2 : 5; xx < T; xx += 6) {
            ctx.save();
            ctx.translate(px + xx, py + yy);
            ctx.rotate(Math.PI / 4);
            ctx.fillRect(-2, -0.6, 4, 1.2);
            ctx.restore();
          }
      } else {
        // faint brushed noise
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = `rgba(0,0,0,${0.05 + v(i, 4) * 0.06})`;
          ctx.fillRect(px + 2, py + v(4, i) * T, T - 4, 1);
        }
      }
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(px, py, T, 1);
      ctx.fillRect(px, py, 1, T);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(px + 1, py + 1, T - 2, 1);
      ctx.fillRect(px + 1, py + 1, 1, T - 2);
      // rivets
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      for (const [rx, ry] of [[4, 4], [T - 4, 4], [4, T - 4], [T - 4, T - 4]]) {
        ctx.beginPath();
        ctx.arc(px + rx + 0.5, py + ry + 0.5, 1.2, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      for (const [rx, ry] of [[4, 4], [T - 4, 4], [4, T - 4], [T - 4, T - 4]]) {
        ctx.beginPath();
        ctx.arc(px + rx - 0.3, py + ry - 0.3, 0.8, 0, 7);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  // hazard stripe band
  S.hazard = function (ctx, x, y, w, h, alpha, step) {
    step = step || 6;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = `rgba(214,164,38,${alpha})`;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = `rgba(24,22,20,${alpha})`;
    for (let k = -h; k < w + h; k += step * 2) {
      ctx.beginPath();
      ctx.moveTo(x + k, y + h);
      ctx.lineTo(x + k + step, y + h);
      ctx.lineTo(x + k + step + h, y);
      ctx.lineTo(x + k + h, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  // floor decals: hazard lines, vent grate, generator apron
  S.floorDecals = function (ctx, sc) {
    if (sc.mapId === 'main') {
      const X = (x) => sc.ox + x * T, Y = (y) => sc.oy + y * T;
      // generator apron hazard frame
      ctx.save();
      ctx.globalAlpha = 0.75;
      S.hazard(ctx, X(11.75), Y(8.75), T * 3.5, 5, 0.9);
      S.hazard(ctx, X(11.75), Y(12.1), T * 3.5, 5, 0.9);
      ctx.restore();
      // vent grate in the south hall
      const gx = X(13.3), gy = Y(15);
      ctx.fillStyle = '#2c2a28';
      ctx.fillRect(gx + 3, gy + 3, 2 * T - 6, T * 1.3);
      ctx.fillStyle = '#4a4744';
      for (let k = 0; k < 9; k++) ctx.fillRect(gx + 6, gy + 6 + k * 5, 2 * T - 12, 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeRect(gx + 3.5, gy + 3.5, 2 * T - 7, T * 1.3 - 1);
      // hall guide lines
      ctx.fillStyle = 'rgba(205,160,50,0.55)';
      ctx.fillRect(X(12.95), Y(13), 3, T * 6);
      ctx.fillRect(X(15.8) - 3, Y(13), 3, T * 6);
      // hazard by the rack
      ctx.save();
      ctx.globalAlpha = 0.7;
      S.hazard(ctx, X(17.9), Y(16.05), T * 4.2, 4, 0.9, 5);
      S.hazard(ctx, X(17.9), Y(14.75), T * 4.2, 4, 0.9, 5);
      ctx.restore();
      // corridor stripes near the door to the hall
      ctx.save();
      ctx.globalAlpha = 0.6;
      S.hazard(ctx, X(22.1), Y(9.05), T * 0.8, 4, 0.9, 4);
      S.hazard(ctx, X(22.1), Y(9.95) - 4, T * 0.8, 4, 0.9, 4);
      ctx.restore();
      // a rug in the bedroom
      ctx.save();
      const rx = X(3.6), ry = Y(4.6);
      ctx.fillStyle = 'rgba(120,40,34,0.85)';
      rr(ctx, rx, ry, T * 2.8, T * 1.8, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(210,170,100,0.55)';
      ctx.lineWidth = 1.5;
      rr(ctx, rx + 3, ry + 3, T * 2.8 - 6, T * 1.8 - 6, 3);
      ctx.stroke();
      ctx.restore();
    } else {
      const X = (x) => sc.ox + x * T, Y = (y) => sc.oy + y * T;
      ctx.save();
      ctx.globalAlpha = 0.75;
      S.hazard(ctx, X(2.75), Y(3.75), T * 3.5, 5, 0.9);
      S.hazard(ctx, X(2.75), Y(7.1), T * 3.5, 5, 0.9);
      ctx.restore();
    }
  };

  // power conduit channels: in the floor, and as a cable tray on top of wall blocks (always visible, dark when unpowered)
  // pass 'floor' draws the pieces over floor tiles (before furniture), pass 'wall' the pieces on walls (after walls)
  S.conduits = function (ctx, sc, pass) {
    const an = sc.an;
    ctx.save();
    ctx.lineCap = 'butt';
    for (const line of sc.def.power) {
      for (let i = 1; i < line.length; i++) {
        const [x0, y0] = line[i - 1], [x1, y1] = line[i];
        const len = Math.hypot(x1 - x0, y1 - y0);
        const n = Math.max(1, Math.round(len * 4));
        for (let k = 0; k < n; k++) {
          const ax = x0 + ((x1 - x0) * k) / n, ay = y0 + ((y1 - y0) * k) / n;
          const bx = x0 + ((x1 - x0) * (k + 1)) / n, by = y0 + ((y1 - y0) * (k + 1)) / n;
          const mx = Math.floor((ax + bx) / 2), my = Math.floor((ay + by) / 2);
          const onWall = an.isWall(mx, my) || an.isDoor(mx, my);
          if ((pass === 'wall') !== onWall) continue;
          const pa = [sc.ox + ax * T, sc.oy + ay * T], pb = [sc.ox + bx * T, sc.oy + by * T];
          ctx.beginPath();
          ctx.moveTo(pa[0], pa[1]);
          ctx.lineTo(pb[0], pb[1]);
          ctx.strokeStyle = pass === 'wall' ? 'rgba(25,22,20,0.9)' : 'rgba(20,18,16,0.85)';
          ctx.lineWidth = pass === 'wall' ? 7 : 6;
          ctx.stroke();
          ctx.strokeStyle = '#6a4a30';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(30,20,12,0.9)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  };
  // emissive: powered conduits glow orange with pulses running from the generator
  S.conduitsEmissive = function (ctx, sc, t, strength) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const line of sc.def.power) {
      const pts = line.map(([x, y]) => [sc.ox + x * T, sc.oy + y * T]);
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = `rgba(255,120,30,${0.75 * strength})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,200,120,${0.5 * strength})`;
      ctx.lineWidth = 0.9;
      ctx.stroke();
      // pulses
      let total = 0;
      const segL = [];
      for (let i = 1; i < pts.length; i++) {
        const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        segL.push(l);
        total += l;
      }
      const spacing = 70;
      for (let d = ((t * 90) % spacing); d < total; d += spacing) {
        let acc = 0;
        for (let i = 0; i < segL.length; i++) {
          if (d <= acc + segL[i]) {
            const f = (d - acc) / segL[i];
            const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f;
            const y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
            const gr = ctx.createRadialGradient(x, y, 0, x, y, 5);
            gr.addColorStop(0, `rgba(255,230,170,${0.9 * strength})`);
            gr.addColorStop(1, 'rgba(255,140,40,0)');
            ctx.fillStyle = gr;
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, 7);
            ctx.fill();
            break;
          }
          acc += segL[i];
        }
      }
    }
    ctx.restore();
  };

  // ---------------------------------------------------------------- walls
  S.wallMask = function (sc, includeDoors) {
    const c = NM.canvas(sc.W, sc.H);
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    const an = sc.an;
    for (let y = 0; y < an.h; y++)
      for (let x = 0; x < an.w; x++) if (an.isWall(x, y) || (includeDoors && an.isDoor(x, y))) g.fillRect(sc.ox + x * T, sc.oy + y * T, T, T);
    return c;
  };
  // drop shadows + ambient occlusion of the walls onto floors (drawn before the walls)
  S.wallShadows = function (ctx, sc, strength) {
    const m = S.wallMask(sc, true);
    ctx.save();
    ctx.globalAlpha = 0.5 * strength;
    ctx.filter = 'blur(9px)';
    ctx.drawImage(m, 0, 0);
    ctx.globalAlpha = 0.55 * strength;
    ctx.filter = 'blur(4px)';
    ctx.drawImage(m, 3, 5);
    ctx.restore();
  };
  S.walls = function (ctx, sc) {
    const an = sc.an;
    const X = (x) => sc.ox + x * T, Y = (y) => sc.oy + y * T;
    const W = (x, y) => an.isWall(x, y) || an.isDoor(x, y);
    // dark mortar gaps under the whole wall mass, then one chunky rounded block per tile
    for (let y = 0; y < an.h; y++)
      for (let x = 0; x < an.w; x++) {
        if (!an.isWall(x, y)) continue;
        ctx.fillStyle = '#121110';
        ctx.fillRect(X(x) - (W(x - 1, y) ? 0 : 1), Y(y) - (W(x, y - 1) ? 0 : 1), T + (W(x - 1, y) ? 0 : 1) + (W(x + 1, y) ? 0 : 1), T + (W(x, y - 1) ? 0 : 1) + (W(x, y + 1) ? 0 : 1));
      }
    for (let y = 0; y < an.h; y++)
      for (let x = 0; x < an.w; x++) {
        if (!an.isWall(x, y)) continue;
        const px = X(x), py = Y(y);
        const k = hash2(x, y, 33), k2 = hash2(x, y, 34);
        const base = mix(hex('#4f4e4c'), hex('#686562'), k);
        const n = W(x, y - 1), s = W(x, y + 1), e = W(x + 1, y), w = W(x - 1, y);
        const ix0 = px + (w ? 1.6 : 2), iy0 = py + (n ? 1.6 : 2), ix1 = px + T - (e ? 1.6 : 2), iy1 = py + T - (s ? 1.6 : 2);
        ctx.save();
        rr(ctx, ix0, iy0, ix1 - ix0, iy1 - iy0, 4.5);
        const gr = ctx.createLinearGradient(px, py, px + T * 0.7, py + T);
        gr.addColorStop(0, css(mul(base, 1.16)));
        gr.addColorStop(0.55, css(base));
        gr.addColorStop(1, css(mul(base, 0.78)));
        ctx.fillStyle = gr;
        ctx.fill();
        ctx.clip();
        // stone texture
        for (let i = 0; i < 16; i++) {
          const a = hash2(x * 5 + i, y * 3, 41), b = hash2(x * 2, y * 7 + i, 42), c = hash2(x + i, y - i, 43);
          ctx.fillStyle = c < 0.5 ? `rgba(0,0,0,${0.06 + c * 0.12})` : `rgba(255,255,255,${0.03 + (c - 0.5) * 0.12})`;
          ell(ctx, px + 3 + a * (T - 6), py + 3 + b * (T - 6), 1 + c * 2.2, 0.8 + c * 1.6, a * 3);
          ctx.fill();
        }
        // a hairline crack on some blocks
        if (k2 > 0.7) {
          ctx.strokeStyle = 'rgba(30,28,26,0.45)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(px + 6 + k * 10, py + 4);
          ctx.lineTo(px + 10 + k * 12, py + 14);
          ctx.lineTo(px + 8 + k * 14, py + 22);
          ctx.stroke();
        }
        // bevel: light top/left rim, dark bottom/right rim
        ctx.strokeStyle = 'rgba(255,250,240,0.2)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ix0 + 2, iy1 - 3);
        ctx.lineTo(ix0 + 1, iy0 + 1);
        ctx.lineTo(ix1 - 3, iy0 + 1);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.moveTo(ix1 - 1, iy0 + 3);
        ctx.lineTo(ix1 - 1, iy1 - 1);
        ctx.lineTo(ix0 + 3, iy1 - 1);
        ctx.stroke();
        ctx.restore();
        // the outer face of exposed sides reads as a dark edge (the block's height)
        ctx.fillStyle = 'rgba(15,14,13,0.55)';
        if (!s) ctx.fillRect(px + 2, py + T - 1.5, T - 4, 1.5);
        if (!e) ctx.fillRect(px + T - 1.5, py + 2, 1.5, T - 4);
        if (k > 0.62) {
          ctx.fillStyle = 'rgba(30,28,26,0.55)';
          ctx.beginPath();
          ctx.arc(px + 7, py + 7, 1.3, 0, 7);
          ctx.arc(px + T - 7, py + T - 7, 1.3, 0, 7);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.beginPath();
          ctx.arc(px + 6.6, py + 6.6, 0.6, 0, 7);
          ctx.arc(px + T - 7.4, py + T - 7.4, 0.6, 0, 7);
          ctx.fill();
        }
      }
    // hazard tops on a few wall blocks beside doors (decor)
    for (let y = 0; y < an.h; y++)
      for (let x = 0; x < an.w; x++) {
        if (!an.isDoor(x, y)) continue;
        const horiz = an.isWall(x - 1, y) || an.isWall(x + 1, y);
        ctx.save();
        ctx.globalAlpha = 0.55;
        if (horiz) {
          if (an.isWall(x - 1, y)) S.hazard(ctx, X(x - 1) + T - 8, Y(y) + 8, 6, T - 16, 0.9, 3);
          if (an.isWall(x + 1, y)) S.hazard(ctx, X(x + 1) + 2, Y(y) + 8, 6, T - 16, 0.9, 3);
        } else {
          if (an.isWall(x, y - 1)) S.hazard(ctx, X(x) + 8, Y(y - 1) + T - 8, T - 16, 6, 0.9, 3);
          if (an.isWall(x, y + 1)) S.hazard(ctx, X(x) + 8, Y(y + 1) + 2, T - 16, 6, 0.9, 3);
        }
        ctx.restore();
      }
  };

  // cracks on a struck wall block (0..1)
  S.wallDamage = function (ctx, px, py, amount, seed, side) {
    const R = NM.rng(seed);
    ctx.save();
    ctx.beginPath();
    ctx.rect(px + 1, py + 1, T - 2, T - 2);
    ctx.clip();
    // chipped edge on the struck side
    ctx.fillStyle = 'rgba(30,26,24,0.55)';
    for (let i = 0; i < 4 + amount * 6; i++) {
      const u = R() * T;
      const d = 1 + R() * 4 * amount;
      if (side === 'e') ctx.fillRect(px + T - d, py + u, d, 2 + R() * 3);
      else if (side === 's') ctx.fillRect(px + u, py + T - d, 2 + R() * 3, d);
    }
    ctx.strokeStyle = 'rgba(25,22,20,0.8)';
    ctx.lineWidth = 1.1;
    const n = 2 + Math.round(amount * 4);
    for (let k = 0; k < n; k++) {
      let x = side === 'e' ? px + T - 1 : px + 6 + R() * (T - 12);
      let y = side === 'e' ? py + 6 + R() * (T - 12) : py + T - 1;
      let a = side === 'e' ? Math.PI + (R() - 0.5) * 1.4 : -Math.PI / 2 + (R() - 0.5) * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const steps = 3 + ((R() * 3) | 0);
      for (let i = 0; i < steps; i++) {
        a += (R() - 0.5) * 1.1;
        const l = (3 + R() * 6) * (0.6 + amount);
        x += Math.cos(a) * l;
        y += Math.sin(a) * l;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  // rubble left by a wrecked wall (passable)
  S.rubble = function (ctx, px, py, seed) {
    const R = NM.rng(seed);
    ctx.save();
    ctx.fillStyle = '#2b2927';
    ctx.fillRect(px, py, T, T);
    for (let i = 0; i < 26; i++) {
      const x = px + R() * T, y = py + R() * T, r = 1.5 + R() * 5;
      ctx.fillStyle = 'rgba(10,8,6,0.5)';
      ell(ctx, x + 1.2, y + 1.6, r, r * 0.8, 0);
      ctx.fill();
      const c = mix(hex('#6f6b65'), hex('#9a958e'), R());
      ctx.fillStyle = css(c);
      ctx.beginPath();
      const m = 5 + ((R() * 3) | 0);
      for (let j = 0; j < m; j++) {
        const a = (j / m) * Math.PI * 2 + R() * 0.5;
        const rr2 = r * (0.6 + R() * 0.5);
        j ? ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2) : ctx.moveTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(x - r * 0.4, y - r * 0.4, r * 0.5, r * 0.3);
    }
    // a bent rebar
    ctx.strokeStyle = '#3c2c22';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 10);
    ctx.quadraticCurveTo(px + 18, py + 4, px + 26, py + 14);
    ctx.stroke();
    ctx.restore();
  };
  S.debris = function (ctx, cx, cy, spread, n, seed, big) {
    const R = NM.rng(seed);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = R() * spread;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      const r = (1 + R() * 3) * (big || 1);
      ctx.fillStyle = 'rgba(10,8,6,0.45)';
      ell(ctx, x + 1, y + 1.3, r, r * 0.8, 0);
      ctx.fill();
      ctx.fillStyle = css(mix(hex('#6f6b65'), hex('#9a958e'), R()));
      ell(ctx, x, y, r, r * 0.75, R() * 3);
      ctx.fill();
    }
  };

  // ---------------------------------------------------------------- doors
  S.doors = function (ctx, sc) {
    const an = sc.an;
    for (let y = 0; y < an.h; y++)
      for (let x = 0; x < an.w; x++) {
        if (!an.isDoor(x, y)) continue;
        const px = sc.ox + x * T, py = sc.oy + y * T;
        const horiz = an.isWall(x - 1, y) || an.isWall(x + 1, y); // door in an east-west wall
        ctx.save();
        ctx.translate(px + T / 2, py + T / 2);
        if (!horiz) ctx.rotate(Math.PI / 2);
        // frame
        ctx.fillStyle = '#3b3d40';
        ctx.fillRect(-T / 2, -9, T, 18);
        // two sliding leaves
        for (const sgn of [-1, 1]) {
          const gr = ctx.createLinearGradient(0, -7, 0, 7);
          gr.addColorStop(0, '#8a8f95');
          gr.addColorStop(0.5, '#6d7278');
          gr.addColorStop(1, '#565a5f');
          ctx.fillStyle = gr;
          ctx.fillRect(sgn < 0 ? -T / 2 + 2 : 0.5, -7, T / 2 - 2.5, 14);
          ctx.fillStyle = 'rgba(214,164,38,0.85)';
          ctx.fillRect(sgn < 0 ? -2.5 : 0.5, -7, 2, 14);
        }
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(-0.5, -7, 1, 14);
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fillRect(-T / 2 + 2, -7, T - 4, 1);
        ctx.restore();
      }
  };

  // ---------------------------------------------------------------- lamps on walls
  S.lampPos = function (sc, lamp) {
    const [x, y, f] = lamp;
    const d = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[f];
    return [sc.ox + (x + 0.5 + d[0] * 0.42) * T, sc.oy + (y + 0.5 + d[1] * 0.42) * T, d];
  };
  S.lampFixtures = function (ctx, sc) {
    for (const lamp of sc.def.lamps) {
      const [x, y, d] = S.lampPos(sc, lamp);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(d[1], d[0]));
      ctx.fillStyle = '#4a3a26';
      rr(ctx, -4, -5, 6, 10, 2);
      ctx.fill();
      ctx.fillStyle = '#7d6440';
      rr(ctx, -3, -4, 4, 8, 1.5);
      ctx.fill();
      ctx.fillStyle = '#d9c9a0';
      ctx.beginPath();
      ctx.arc(1.5, 0, 2.4, 0, 7);
      ctx.fill();
      ctx.restore();
    }
  };
  S.lampsEmissive = function (ctx, sc, on) {
    if (!on) return;
    for (const lamp of sc.def.lamps) {
      const [x, y, d] = S.lampPos(sc, lamp);
      const bx = x + d[0] * 1.5, by = y + d[1] * 1.5;
      const gr = ctx.createRadialGradient(bx, by, 0, bx, by, 9);
      gr.addColorStop(0, 'rgba(255,236,190,1)');
      gr.addColorStop(0.3, 'rgba(255,190,110,0.8)');
      gr.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(bx, by, 9, 0, 7);
      ctx.fill();
    }
  };

  // ---------------------------------------------------------------- furniture
  // small helper: soft drop shadow for a rounded box (layered fills: canvas blur filters are slow without a GPU)
  function boxShadow(ctx, x, y, w, h, r, a) {
    a = a || 0.45;
    ctx.save();
    for (let k = 3; k >= 0; k--) {
      ctx.fillStyle = `rgba(0,0,0,${(a / 3.2).toFixed(3)})`;
      rr(ctx, x + 2 - k, y + 3 - k, w + 2 * k, h + 2 * k, r + k);
      ctx.fill();
    }
    ctx.restore();
  }
  S.softCircle = function (ctx, cx, cy, r, a) {
    ctx.save();
    for (let k = 3; k >= 0; k--) {
      ctx.fillStyle = `rgba(0,0,0,${(a / 3.2).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r + k, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  };
  S.boxShadow = boxShadow;

  S.bed = function (ctx, px, py, seed) {
    const x = px + 5, y = py + 3, w = T - 10, h = 2 * T - 6;
    boxShadow(ctx, x, y, w, h, 4);
    ctx.fillStyle = '#5c3b22';
    rr(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = '#e6dcc6';
    rr(ctx, x + 2, y + 2, w - 4, h - 4, 3);
    ctx.fill();
    // pillow
    ctx.fillStyle = '#f3ecdc';
    rr(ctx, x + 4, y + 4, w - 8, 10, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(x + 6, y + 12, w - 12, 1.5);
    // plaid blanket
    const pal = [['#7a2f2a', '#2f4a3a'], ['#2f4a6a', '#7a6a3a'], ['#6a3a2a', '#3a5a4a'], ['#4a5a2f', '#7a3a2f']][seed % 4];
    const bx = x + 2, by = y + 18, bw = w - 4, bh = h - 20;
    ctx.save();
    rr(ctx, bx, by, bw, bh, 3);
    ctx.clip();
    ctx.fillStyle = pal[0];
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = pal[1];
    for (let k = 0; k < bw; k += 8) ctx.fillRect(bx + k, by, 3, bh);
    ctx.globalAlpha = 0.5;
    for (let k = 0; k < bh; k += 8) ctx.fillRect(bx, by + k, bw, 3);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,240,210,0.25)';
    for (let k = 4; k < bw; k += 8) ctx.fillRect(bx + k, by, 0.7, bh);
    // fold
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(bx, by, bw, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(bx, by + 3, bw, 1);
    ctx.restore();
  };

  S.medbed = function (ctx, px, py) {
    const x = px + 5, y = py + 3, w = T - 10, h = 2 * T - 6;
    boxShadow(ctx, x, y, w, h, 4);
    ctx.fillStyle = '#cfd6da';
    rr(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = '#eef4f6';
    rr(ctx, x + 3, y + 4, w - 6, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#6aa6c8';
    rr(ctx, x + 2, y + 20, w - 4, h - 23, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x + 2, y + 20, w - 4, 3);
    // IV stand
    ctx.fillStyle = '#9aa3a8';
    ctx.beginPath();
    ctx.arc(px + T - 3, py + 5, 2.5, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,220,240,0.8)';
    rr(ctx, px + T - 6, py + 1, 5, 4, 1);
    ctx.fill();
  };

  S.table = function (ctx, px, py, w, opts) {
    opts = opts || {};
    const x = px + 3, y = py + 6, ww = w * T - 6, h = T - 12;
    // stools
    for (let i = 0; i < w; i++) {
      for (const sy of [-1, 1]) {
        if (opts.skipStool && opts.skipStool(i, sy)) continue;
        const cx = px + i * T + T / 2, cy = py + T / 2 + sy * (T * 0.5);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ell(ctx, cx + 1.5, cy + 2, 6, 5, 0);
        ctx.fill();
        ctx.fillStyle = '#5a3a20';
        ell(ctx, cx, cy, 6, 5, 0);
        ctx.fill();
        ctx.fillStyle = '#7a5230';
        ell(ctx, cx - 0.5, cy - 0.8, 4.4, 3.4, 0);
        ctx.fill();
      }
    }
    boxShadow(ctx, x, y, ww, h, 3);
    const gr = ctx.createLinearGradient(x, y, x, y + h);
    gr.addColorStop(0, '#9a6a3e');
    gr.addColorStop(1, '#7a5030');
    ctx.fillStyle = gr;
    rr(ctx, x, y, ww, h, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(50,28,12,0.4)';
    for (let k = 1; k < 4; k++) ctx.fillRect(x + 2, y + (h * k) / 4, ww - 4, 0.8);
    // plates
    const R = NM.rng(opts.seed || 3);
    for (let i = 0; i < w; i++) {
      for (const sy of [-1, 1]) {
        const cx = px + i * T + T / 2 + (R() - 0.5) * 6, cy = py + T / 2 + sy * 4;
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ell(ctx, cx + 0.8, cy + 1, 4.4, 3.6, 0);
        ctx.fill();
        ctx.fillStyle = '#e8e2d2';
        ell(ctx, cx, cy, 4.4, 3.6, 0);
        ctx.fill();
        if (opts.food) {
          ctx.fillStyle = R() < 0.5 ? '#b0602c' : '#7a9a3a';
          ell(ctx, cx, cy, 2.4, 1.9, 0);
          ctx.fill();
        }
      }
      if (R() < 0.7) {
        ctx.fillStyle = '#c0c4c6';
        ctx.beginPath();
        ctx.arc(px + i * T + T / 2 + 9, py + T / 2, 2, 0, 7);
        ctx.fill();
      }
    }
  };

  S.planter = function (ctx, px, py, w, seed) {
    const x = px + 2, y = py + 4, ww = w * T - 4, h = T - 8;
    boxShadow(ctx, x, y, ww, h, 3, 0.5);
    ctx.fillStyle = '#5b4a36';
    rr(ctx, x, y, ww, h, 3);
    ctx.fill();
    ctx.fillStyle = '#2e2218';
    rr(ctx, x + 3, y + 3, ww - 6, h - 6, 2);
    ctx.fill();
    // soil specks
    const R = NM.rng(seed);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(90,70,50,0.6)';
      ctx.fillRect(x + 3 + R() * (ww - 6), y + 3 + R() * (h - 6), 1.2, 1.2);
    }
    // leafy plants, one per tile
    for (let i = 0; i < w; i++) {
      const cx = px + i * T + T / 2, cy = py + T / 2;
      for (let l = 0; l < 7; l++) {
        const a = (l / 7) * Math.PI * 2 + R() * 0.6;
        const d = 4 + R() * 3;
        const lx = cx + Math.cos(a) * d, ly = cy + Math.sin(a) * d;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ell(ctx, lx + 1, ly + 1.5, 5, 3.4, a);
        ctx.fill();
        const gcol = mix(hex('#3f7a2e'), hex('#6db04a'), R());
        ctx.fillStyle = css(gcol);
        ell(ctx, lx, ly, 5.2, 3.4, a);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,50,15,0.6)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(lx - Math.cos(a) * 4, ly - Math.sin(a) * 4);
        ctx.lineTo(lx + Math.cos(a) * 4, ly + Math.sin(a) * 4);
        ctx.stroke();
      }
      ctx.fillStyle = '#86c45a';
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, 7);
      ctx.fill();
    }
  };
  // grow light bars above the planters (emissive in peacetime)
  S.growBars = function (ctx, sc, emissive) {
    if (sc.mapId !== 'main') return;
    for (const ry of [9, 11]) {
      const x = sc.ox + 2 * T + 2, y = sc.oy + (ry + 0.5) * T - 1.5, w = 5 * T - 4;
      if (emissive) {
        ctx.fillStyle = 'rgba(200,240,190,0.6)';
        ctx.fillRect(x + 4, y + 0.5, w - 8, 2);
      } else {
        ctx.fillStyle = 'rgba(30,32,30,0.85)';
        ctx.fillRect(x, y - 1, w, 5);
        ctx.fillStyle = '#9aa29a';
        ctx.fillRect(x + 4, y, w - 8, 3);
      }
    }
  };

  S.stove = function (ctx, px, py) {
    const x = px + 3, y = py + 3, w = T - 6, h = T - 6;
    boxShadow(ctx, x, y, w, h, 3);
    ctx.fillStyle = '#2b2b2c';
    rr(ctx, x, y, w, h, 3);
    ctx.fill();
    ctx.fillStyle = '#3d3d3f';
    rr(ctx, x + 2, y + 2, w - 4, h - 4, 2);
    ctx.fill();
    for (const [bx, by] of [[x + 9, y + 9], [x + w - 9, y + h - 9]]) {
      ctx.strokeStyle = '#1a1a1a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, 7);
      ctx.stroke();
      ctx.strokeStyle = '#555';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, 7);
      ctx.stroke();
    }
    // pot
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.arc(x + 10, y + 10.5, 7, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#8b8f92';
    ctx.beginPath();
    ctx.arc(x + 9, y + 9, 6.5, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#a87a3a';
    ctx.beginPath();
    ctx.arc(x + 9, y + 9, 4.8, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#5a5e60';
    ctx.fillRect(x + 14, y + 8, 6, 2);
  };
  S.stoveEmissive = function (ctx, px, py, on) {
    if (!on) return;
    const x = px + 3, y = py + 3, w = T - 6, h = T - 6;
    const bx = x + w - 9, by = y + h - 9;
    const gr = ctx.createRadialGradient(bx, by, 0, bx, by, 7);
    gr.addColorStop(0, 'rgba(255,170,60,0.95)');
    gr.addColorStop(0.6, 'rgba(255,90,20,0.6)');
    gr.addColorStop(1, 'rgba(255,60,10,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,40,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x + 9, y + 9, 7.5, 0.3, 2.6);
    ctx.stroke();
  };

  S.bench = function (ctx, px, py, w) {
    const x = px + 2, y = py + 5, ww = w * T - 4, h = T - 12;
    boxShadow(ctx, x, y, ww, h, 2);
    ctx.fillStyle = '#6a5038';
    rr(ctx, x, y, ww, h, 2);
    ctx.fill();
    ctx.fillStyle = '#7d6044';
    ctx.fillRect(x + 2, y + 2, ww - 4, h - 4);
    ctx.fillStyle = 'rgba(40,25,12,0.4)';
    for (let k = 6; k < ww; k += 12) ctx.fillRect(x + k, y + 2, 0.8, h - 4);
    // vise
    ctx.fillStyle = '#4a5560';
    ctx.fillRect(x + 4, y + 3, 10, 8);
    ctx.fillStyle = '#2a3036';
    ctx.fillRect(x + 6, y + 5, 6, 2);
    // tools / parts
    ctx.strokeStyle = '#a0a6aa';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 24, y + 6);
    ctx.lineTo(x + 36, y + 14);
    ctx.stroke();
    ctx.fillStyle = '#b8402c';
    ctx.fillRect(x + 34, y + 12, 6, 3);
    ctx.fillStyle = '#c0a050';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(x + 46 + i * 3.5, y + 9 + (i % 2) * 3, 1.3, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#5a6a72';
    rr(ctx, x + ww - 16, y + 4, 11, 8, 1.5);
    ctx.fill();
  };

  S.research = function (ctx, px, py, w) {
    const x = px + 2, y = py + 3, ww = w * T - 4, h = T - 14;
    boxShadow(ctx, x, y, ww, h, 2);
    ctx.fillStyle = '#4c555c';
    rr(ctx, x, y, ww, h, 2);
    ctx.fill();
    ctx.fillStyle = '#5e6a72';
    ctx.fillRect(x + 2, y + 2, ww - 4, h - 4);
    // monitors
    for (let i = 0; i < w; i++) {
      const mx = px + i * T + 6, my = y + 2;
      ctx.fillStyle = '#22272b';
      rr(ctx, mx, my, T - 12, 10, 1.5);
      ctx.fill();
      ctx.fillStyle = '#2f4d5e';
      ctx.fillRect(mx + 2, my + 2, T - 16, 6);
    }
    // keyboard
    ctx.fillStyle = '#2c3236';
    rr(ctx, x + ww / 2 - 12, y + h - 8, 24, 5, 1);
    ctx.fill();
  };
  S.researchEmissive = function (ctx, px, py, w, on) {
    if (!on) return;
    const y = py + 3;
    for (let i = 0; i < w; i++) {
      const mx = px + i * T + 6, my = y + 2;
      ctx.fillStyle = 'rgba(120,210,255,0.85)';
      ctx.fillRect(mx + 2, my + 2, T - 16, 6);
      ctx.fillStyle = 'rgba(210,245,255,0.9)';
      ctx.fillRect(mx + 4, my + 3.5, (T - 20) * 0.6, 0.8);
      ctx.fillRect(mx + 4, my + 5.5, (T - 20) * 0.4, 0.8);
    }
  };

  S.crate = function (ctx, px, py, tx, ty) {
    const k = hash2(tx, ty, 71);
    const kind = k < 0.4 ? 'wood' : k < 0.7 ? 'metal' : 'shelf';
    if (kind === 'wood') {
      const x = px + 5, y = py + 5, w = T - 10;
      boxShadow(ctx, x, y, w, w, 2);
      ctx.fillStyle = '#8a6438';
      ctx.fillRect(x, y, w, w);
      ctx.strokeStyle = '#5a3e20';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, w - 2, w - 2);
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 2);
      ctx.lineTo(x + w - 2, y + w - 2);
      ctx.moveTo(x + w - 2, y + 2);
      ctx.lineTo(x + 2, y + w - 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,230,180,0.15)';
      ctx.fillRect(x, y, w, 2);
    } else if (kind === 'metal') {
      const x = px + 4, y = py + 7, w = T - 8, h = T - 14;
      boxShadow(ctx, x, y, w, h, 2);
      ctx.fillStyle = k < 0.55 ? '#4a5a3a' : '#5a3a32';
      rr(ctx, x, y, w, h, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 1, y + 1, w - 2, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x + w / 2 - 4, y + h / 2 - 1.5, 8, 3);
      ctx.fillStyle = '#d8c070';
      ctx.fillRect(x + 3, y + 4, 5, 3);
    } else {
      const x = px + 3, y = py + 3, w = T - 6, h = T - 6;
      boxShadow(ctx, x, y, w, h, 2);
      ctx.fillStyle = '#4b4239';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#665a4c';
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      const R = NM.rng(tx * 31 + ty);
      for (let i = 0; i < 6; i++) {
        const cx = x + 6 + (i % 3) * 9, cy = y + 8 + ((i / 3) | 0) * 12;
        ctx.fillStyle = ['#a8743a', '#5f7a8a', '#8a3a2a', '#c0b080', '#4a6a3a'][(R() * 5) | 0];
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(cx - 1, cy - 1, 1, 0, 7);
        ctx.fill();
      }
    }
  };

  // firing step: 1x1 raised metal step just inside an outer wall
  S.step = function (ctx, px, py, wallSide) {
    const x = px + 3, y = py + 3, w = T - 6;
    boxShadow(ctx, x - 1, y - 1, w, w, 2, 0.55);
    const gr = ctx.createLinearGradient(x, y, x + w, y + w);
    gr.addColorStop(0, '#7c8086');
    gr.addColorStop(1, '#5a5e63');
    ctx.fillStyle = gr;
    rr(ctx, x, y, w, w, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,20,22,0.7)';
    for (let k = 6; k < w - 3; k += 4) ctx.fillRect(x + 4, y + k, w - 8, 1.6);
    // hazard band on the edge facing into the room (away from the wall it serves)
    const band = 4;
    ctx.save();
    ctx.globalAlpha = 0.95;
    if (wallSide === 'e') S.hazard(ctx, x, y, band, w, 1, 3);
    else if (wallSide === 'w') S.hazard(ctx, x + w - band, y, band, w, 1, 3);
    else if (wallSide === 'n') S.hazard(ctx, x, y + w - band, w, band, 1, 3);
    else S.hazard(ctx, x, y, w, band, 1, 3);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    rr(ctx, x + 0.5, y + 0.5, w - 1, w - 1, 2);
    ctx.stroke();
  };

  // the lever: up (peace, arm to the top of the screen) or down (combat, arm to the bottom)
  S.lever = function (ctx, px, py, down) {
    const cx = px + T / 2, cy = py + T / 2;
    // hazard ring plate
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, 7);
    ctx.arc(cx, cy, 11, 0, 7, true);
    ctx.clip();
    S.hazard(ctx, cx - 17, cy - 17, 34, 34, 1, 4);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(cx + 1, cy + 2, 11, 0, 7);
    ctx.fill();
    const gr = ctx.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 11);
    gr.addColorStop(0, '#8a8e92');
    gr.addColorStop(1, '#45484c');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(cx, cy, 10.5, 0, 7);
    ctx.fill();
    // slot
    ctx.fillStyle = '#1c1d1f';
    rr(ctx, cx - 2, cy - 9, 4, 18, 2);
    ctx.fill();
    // arm
    const ey = down ? cy + 13 : cy - 13;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + 1.5, cy + 2);
    ctx.lineTo(cx + 1.5, ey + 2);
    ctx.stroke();
    ctx.strokeStyle = '#b8bcc0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, ey);
    ctx.stroke();
    ctx.fillStyle = '#3a3c3f';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.arc(cx + 1, ey + 1.5, 5, 0, 7);
    ctx.fill();
    const kg = ctx.createRadialGradient(cx - 1.5, ey - 1.5, 0.5, cx, ey, 5);
    kg.addColorStop(0, '#ff8070');
    kg.addColorStop(1, '#a8160e');
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.arc(cx, ey, 4.6, 0, 7);
    ctx.fill();
  };

  // combat rack: 1xN bays; stocked = gear inside (helmet + vest + rifle), empty = hooks only
  S.rack = function (ctx, px, py, n, stocked) {
    const x = px + 1, y = py + 4, w = n * T - 2, h = T - 8;
    boxShadow(ctx, x, y, w, h, 2, 0.5);
    ctx.fillStyle = '#2f3430';
    rr(ctx, x, y, w, h, 2);
    ctx.fill();
    for (let i = 0; i < n; i++) {
      const bx = px + i * T + 3, by = y + 2, bw = T - 6, bh = h - 4;
      ctx.fillStyle = '#3c443a';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(bx, by, bw, 1);
      // hooks rail
      ctx.fillStyle = '#6a706a';
      ctx.fillRect(bx + 2, by + 3, bw - 4, 1.4);
      if (stocked) {
        // vest
        ctx.fillStyle = '#4a5530';
        rr(ctx, bx + 3, by + 6, 15, 13, 3);
        ctx.fill();
        ctx.fillStyle = '#3a4426';
        ctx.fillRect(bx + 5, by + 9, 11, 3);
        // helmet
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(bx + 24, by + 13, 6.5, 0, 7);
        ctx.fill();
        const hg = ctx.createRadialGradient(bx + 21.5, by + 9.5, 1, bx + 23, by + 12, 6.5);
        hg.addColorStop(0, '#76844a');
        hg.addColorStop(1, '#3d4826');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(bx + 23, by + 12, 6.2, 0, 7);
        ctx.fill();
        // rifle on the rail
        ctx.fillStyle = '#1e2022';
        ctx.fillRect(bx + 2, by + 3.5, bw - 4, 2);
      } else {
        // empty bay: hooks, a spare strap
        ctx.fillStyle = '#7a807a';
        for (let k = 0; k < 3; k++) ctx.fillRect(bx + 5 + k * 8, by + 4, 1.5, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(bx + 2, by + 10, bw - 4, bh - 12);
      }
      // bay divider
      ctx.fillStyle = '#20241f';
      ctx.fillRect(px + i * T + 1, y, 2, h);
    }
  };


  // ---------------------------------------------------------------- small props (free decoration on floor tiles)
  const PROPS = {
    main: [
      ['nightstand', 3, 2], ['nightstand', 7, 2], ['chest', 9, 6], ['plant', 1, 6], ['shelfWall', 9, 2],
      ['console', 13, 2], ['spool', 11, 5],
      ['cart', 16, 4], ['plant', 20, 7], ['cabinetMed', 20, 2],
      ['barrel', 9, 8], ['barrel', 10, 8], ['toolcart', 16, 11],
      ['tank', 7, 8], ['sacks', 1, 12], ['sacks', 7, 12],
      ['counter', 4, 14], ['counter', 5, 14], ['barrel', 10, 18], ['barrel', 10, 17],
      ['crateStack', 18, 18], ['barrel', 22, 14], ['toolbox', 19, 17],
      ['barrel', 20, 12],
    ],
    deck9: [['barrel', 7, 7], ['barrel', 6, 7], ['toolbox', 1, 7], ['console', 2, 1]],
  };
  S.props = function (ctx, sc) {
    for (const [k, x, y] of PROPS[sc.mapId] || []) S.prop(ctx, k, sc.ox + x * T, sc.oy + y * T, x * 7 + y);
  };
  S.prop = function (ctx, k, px, py, seed) {
    const cx = px + T / 2, cy = py + T / 2;
    if (k === 'nightstand') {
      boxShadow(ctx, px + 8, py + 6, 20, 16, 2);
      ctx.fillStyle = '#6a4428';
      rr(ctx, px + 8, py + 6, 20, 16, 2);
      ctx.fill();
      ctx.fillStyle = '#80583a';
      ctx.fillRect(px + 10, py + 8, 16, 12);
      ctx.fillStyle = '#d8c090';
      ctx.beginPath();
      ctx.arc(cx, py + 13, 3.5, 0, 7);
      ctx.fill();
    } else if (k === 'chest') {
      boxShadow(ctx, px + 4, py + 8, 28, 20, 3);
      ctx.fillStyle = '#5a3a20';
      rr(ctx, px + 4, py + 8, 28, 20, 3);
      ctx.fill();
      ctx.fillStyle = '#7a5232';
      ctx.fillRect(px + 6, py + 10, 24, 16);
      ctx.fillStyle = '#b09048';
      ctx.fillRect(px + 4, py + 16, 28, 2);
      ctx.fillRect(cx - 2, py + 14, 4, 5);
    } else if (k === 'plant') {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ell(ctx, cx + 2, cy + 3, 10, 9, 0);
      ctx.fill();
      ctx.fillStyle = '#7a4a2e';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, 7);
      ctx.fill();
      const R = NM.rng(seed);
      for (let i = 0; i < 9; i++) {
        const a = R() * 7, d = 2 + R() * 6;
        ctx.fillStyle = css(mix(hex('#3a6a2a'), hex('#6aa04a'), R()));
        ell(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 5, 2.6, a);
        ctx.fill();
      }
    } else if (k === 'shelfWall') {
      boxShadow(ctx, px + 4, py + 3, 28, 12, 2);
      ctx.fillStyle = '#4a3420';
      ctx.fillRect(px + 4, py + 3, 28, 12);
      const R = NM.rng(seed);
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = ['#8a3a2a', '#3a5a7a', '#a08040', '#4a6a3a', '#6a4a7a'][(R() * 5) | 0];
        ctx.fillRect(px + 6 + i * 3.6, py + 5, 3, 8);
      }
    } else if (k === 'console') {
      boxShadow(ctx, px + 4, py + 4, 28, 18, 2);
      ctx.fillStyle = '#3a4046';
      rr(ctx, px + 4, py + 4, 28, 18, 2);
      ctx.fill();
      ctx.fillStyle = '#20262b';
      ctx.fillRect(px + 7, py + 6, 22, 7);
      const R = NM.rng(seed);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = ['#b83a2a', '#d8a030', '#4a8a4a', '#8a8f94'][(R() * 4) | 0];
        ctx.fillRect(px + 7 + i * 3.8, py + 16, 2.4, 2.4);
      }
    } else if (k === 'spool') {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ell(ctx, cx + 2, cy + 3, 11, 11, 0);
      ctx.fill();
      ctx.fillStyle = '#6a4a2a';
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, 7);
      ctx.fill();
      ctx.strokeStyle = '#2a2a2a';
      ctx.lineWidth = 1.2;
      for (let r = 3; r < 9; r += 1.6) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, 7);
        ctx.stroke();
      }
    } else if (k === 'cart') {
      boxShadow(ctx, px + 7, py + 7, 22, 22, 2);
      ctx.fillStyle = '#c8d0d4';
      rr(ctx, px + 7, py + 7, 22, 22, 2);
      ctx.fill();
      ctx.fillStyle = '#9aa4aa';
      ctx.fillRect(px + 9, py + 9, 18, 18);
      ctx.fillStyle = '#c83a32';
      ctx.fillRect(cx - 1.5, cy - 5, 3, 10);
      ctx.fillRect(cx - 5, cy - 1.5, 10, 3);
    } else if (k === 'cabinetMed') {
      boxShadow(ctx, px + 3, py + 3, 30, 14, 2);
      ctx.fillStyle = '#d6dde0';
      ctx.fillRect(px + 3, py + 3, 30, 14);
      ctx.fillStyle = '#aab4ba';
      ctx.fillRect(px + 17.5, py + 3, 1, 14);
      ctx.fillStyle = '#5aa0c8';
      ctx.fillRect(px + 6, py + 6, 8, 2);
    } else if (k === 'barrel') {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ell(ctx, cx + 2, cy + 3, 11, 11, 0);
      ctx.fill();
      const R = NM.rng(seed);
      const col = ['#4a5a3a', '#6a3a2a', '#3a4a5a', '#7a6a3a'][(R() * 4) | 0];
      const g = ctx.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 10.5);
      g.addColorStop(0, css(mul(hex(col), 1.5)));
      g.addColorStop(1, css(mul(hex(col), 0.8)));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.5, 0, 7);
      ctx.stroke();
      ctx.fillStyle = 'rgba(20,20,20,0.6)';
      ctx.beginPath();
      ctx.arc(cx + 3, cy - 3, 1.6, 0, 7);
      ctx.fill();
    } else if (k === 'toolcart') {
      boxShadow(ctx, px + 6, py + 6, 24, 24, 2);
      ctx.fillStyle = '#a83a2a';
      rr(ctx, px + 6, py + 6, 24, 24, 2);
      ctx.fill();
      ctx.fillStyle = '#7a2a1e';
      for (let i = 0; i < 3; i++) ctx.fillRect(px + 8, py + 9 + i * 7, 20, 1.5);
      ctx.fillStyle = '#c0c4c8';
      ctx.fillRect(px + 9, py + 7, 10, 2);
    } else if (k === 'tank') {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ell(ctx, cx + 2, cy + 3, 14, 14, 0);
      ctx.fill();
      const g = ctx.createRadialGradient(cx - 4, cy - 4, 1, cx, cy, 13.5);
      g.addColorStop(0, '#8fb0c0');
      g.addColorStop(1, '#3f5868');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, 7);
      ctx.stroke();
      ctx.fillStyle = '#2a3a44';
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, 7);
      ctx.fill();
    } else if (k === 'sacks') {
      const R = NM.rng(seed);
      for (let i = 0; i < 3; i++) {
        const sx = px + 9 + (i % 2) * 14, sy = py + 10 + (i > 1 ? 12 : 0) + (i % 2) * 3;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ell(ctx, sx + 1.5, sy + 2, 8, 6, 0);
        ctx.fill();
        ctx.fillStyle = css(mix(hex('#a08a60'), hex('#c0a878'), R()));
        ell(ctx, sx, sy, 8, 6, R());
        ctx.fill();
        ctx.fillStyle = 'rgba(80,60,30,0.5)';
        ctx.fillRect(sx - 2, sy - 1, 4, 1.2);
      }
    } else if (k === 'counter') {
      boxShadow(ctx, px + 1, py + 3, 34, 16, 1);
      ctx.fillStyle = '#5a4a3a';
      ctx.fillRect(px + 1, py + 3, 34, 16);
      ctx.fillStyle = '#9aa0a2';
      ctx.fillRect(px + 2, py + 4, 32, 14);
      ctx.fillStyle = '#6a7074';
      if (seed % 2) {
        rr(ctx, px + 8, py + 6, 18, 10, 3);
        ctx.fill();
        ctx.fillStyle = '#4a5054';
        ctx.beginPath();
        ctx.arc(px + 17, py + 11, 1.5, 0, 7);
        ctx.fill();
      } else {
        ctx.fillStyle = '#b07a40';
        ctx.fillRect(px + 6, py + 7, 12, 8);
        ctx.fillStyle = '#e0d8c8';
        ctx.beginPath();
        ctx.arc(px + 26, py + 11, 4, 0, 7);
        ctx.fill();
      }
    } else if (k === 'crateStack') {
      S.crate(ctx, px, py, 1, 1);
    } else if (k === 'toolbox') {
      boxShadow(ctx, px + 8, py + 12, 20, 12, 2);
      ctx.fillStyle = '#c8502a';
      rr(ctx, px + 8, py + 12, 20, 12, 2);
      ctx.fill();
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(px + 14, py + 10, 8, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(px + 8, py + 12, 20, 1.5);
    }
  };

  // ---------------------------------------------------------------- generator (3x3)
  S.generator = function (ctx, px, py) {
    const cx = px + 1.5 * T, cy = py + 1.5 * T;
    // pipes out to the floor
    ctx.save();
    ctx.lineCap = 'round';
    const pipes = [
      [[cx - 40, cy - 22], [cx - 58, cy - 22], [cx - 58, cy - 48]],
      [[cx + 40, cy + 20], [cx + 62, cy + 20], [cx + 62, cy + 50]],
      [[cx - 38, cy + 26], [cx - 56, cy + 26], [cx - 56, cy + 56]],
      [[cx + 38, cy - 26], [cx + 58, cy - 26]],
    ];
    for (const p of pipes) {
      ctx.beginPath();
      p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 8;
      ctx.translate(2, 3);
      ctx.stroke();
      ctx.translate(-2, -3);
      ctx.strokeStyle = '#6a3c1e';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = '#b87444';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,180,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // flanges
      for (const [x, y] of p) {
        ctx.fillStyle = '#4a2a14';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, 7);
        ctx.fill();
      }
    }
    ctx.restore();
    // base plate
    S.softCircle(ctx, cx + 4, cy + 6, 50, 0.65);
    // outer ring with fins
    const og = ctx.createRadialGradient(cx - 16, cy - 18, 8, cx, cy, 52);
    og.addColorStop(0, '#c98a56');
    og.addColorStop(0.6, '#9a5a30');
    og.addColorStop(1, '#5a2e14');
    ctx.fillStyle = og;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 0.5) / 16) * Math.PI * 2;
      ctx.arc(cx, cy, 50, a0, a1);
      ctx.arc(cx, cy, 45, a1, a1 + Math.PI / 16);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7a4222';
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, 7);
    ctx.fill();
    const rg = ctx.createRadialGradient(cx - 12, cy - 14, 4, cx, cy, 44);
    rg.addColorStop(0, '#d08e5a');
    rg.addColorStop(1, '#6a3618');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, 7);
    ctx.fill();
    // bolts ring
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const bx = cx + Math.cos(a) * 37, by = cy + Math.sin(a) * 37;
      ctx.fillStyle = '#3a1e0c';
      ctx.beginPath();
      ctx.arc(bx + 0.6, by + 0.8, 2.4, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#e0a070';
      ctx.beginPath();
      ctx.arc(bx, by, 1.9, 0, 7);
      ctx.fill();
    }
    // inner iron housing
    ctx.fillStyle = '#2a2420';
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#8a5530';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 29, 0, 7);
    ctx.stroke();
    // core window (dark here; the glow is emissive)
    ctx.fillStyle = '#3a1a0a';
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, 7);
    ctx.fill();
    // bars
    ctx.fillStyle = '#1c1410';
    for (let k = -3; k <= 3; k++) ctx.fillRect(cx + k * 6.2 - 1.3, cy - 22, 2.6, 44);
  };
  S.generatorEmissive = function (ctx, px, py, power, t) {
    const cx = px + 1.5 * T, cy = py + 1.5 * T;
    const flick = 0.92 + 0.08 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 21.5, 0, 7);
    ctx.clip();
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 22);
    g.addColorStop(0, `rgba(255,250,210,${power * flick})`);
    g.addColorStop(0.45, `rgba(255,190,70,${power * flick})`);
    g.addColorStop(1, `rgba(255,90,20,${0.9 * power * flick})`);
    ctx.fillStyle = g;
    // glowing slots between bars
    for (let k = -3; k < 3; k++) ctx.fillRect(cx + k * 6.2 + 1.3, cy - 22, 3.6, 44);
    ctx.restore();
    // hot rim
    ctx.strokeStyle = `rgba(255,140,50,${0.55 * power})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 23, 0, 7);
    ctx.stroke();
  };

  // ---------------------------------------------------------------- turrets (one tile, standing on a wall tile)
  S.turret = function (ctx, cx, cy, ang, opts) {
    opts = opts || {};
    ctx.save();
    // shadow on the wall top and beyond
    S.softCircle(ctx, cx + 3, cy + 4, 14, 0.6);
    // base ring
    const bg = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, 16);
    bg.addColorStop(0, '#7a7e82');
    bg.addColorStop(1, '#34373a');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, 15.5, 0, 7);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 15.5, 0, 7);
    ctx.arc(cx, cy, 13, 0, 7, true);
    ctx.clip();
    S.hazard(ctx, cx - 16, cy - 16, 32, 32, 0.85, 3);
    ctx.restore();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      ctx.fillStyle = '#25272a';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, 1.2, 0, 7);
      ctx.fill();
    }
    // head
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    rr(ctx, -7, -7.5, 15, 17, 4);
    ctx.fill();
    // twin barrels (tips stay inside the tile)
    for (const by of [-4.4, 4.4]) {
      ctx.fillStyle = '#1b1d20';
      ctx.fillRect(4, by - 2.4, 14, 4.8);
      ctx.fillStyle = '#5a5f65';
      ctx.fillRect(4, by - 1.6, 14, 1.4);
      ctx.fillStyle = '#0f1012';
      ctx.fillRect(15.6, by - 2.8, 2.8, 5.6);
    }
    const hg = ctx.createLinearGradient(-9, -9, 9, 9);
    hg.addColorStop(0, '#a2a7ac');
    hg.addColorStop(1, '#4b4f54');
    ctx.fillStyle = hg;
    rr(ctx, -9.5, -9.5, 18, 19, 4.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,16,18,0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-7, -8.2, 13, 1.5);
    ctx.fillStyle = '#2a2d30';
    ctx.fillRect(-7, -2.2, 11, 4.4);
    // searchlight housing (side) and status lamp
    ctx.fillStyle = '#3a3d40';
    ctx.beginPath();
    ctx.arc(2, -10.4, 3.2, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#a8a490';
    ctx.beginPath();
    ctx.arc(3, -10.4, 2, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#202224';
    ctx.beginPath();
    ctx.arc(-5, 5, 1.6, 0, 7);
    ctx.fill();
    ctx.restore();
  };
  S.turretEmissive = function (ctx, cx, cy, ang, opts) {
    if (!opts.on) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    // searchlight lens
    const lg = ctx.createRadialGradient(3, -10.4, 0, 3, -10.4, 5);
    lg.addColorStop(0, 'rgba(255,250,225,1)');
    lg.addColorStop(1, 'rgba(255,220,160,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(3, -10.4, 5, 0, 7);
    ctx.fill();
    // status lamp: amber when firing, green when idle
    ctx.fillStyle = opts.firing ? 'rgba(255,170,60,1)' : 'rgba(120,255,140,1)';
    ctx.beginPath();
    ctx.arc(-5, 5, 1.5, 0, 7);
    ctx.fill();
    ctx.restore();
    // powered base ring
    ctx.strokeStyle = 'rgba(255,130,40,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 13.6, 0, 7);
    ctx.stroke();
  };

  // mortar: same footprint, stubby wide tube pointing high
  S.mortar = function (ctx, cx, cy, ang, opts) {
    opts = opts || {};
    ctx.save();
    boxShadow(ctx, cx - 15, cy - 14, 31, 31, 4, 0.6);
    // square base plate with hazard border (tells it apart from the round basic turret)
    ctx.fillStyle = '#3a3c3e';
    rr(ctx, cx - 16, cy - 16, 32, 32, 4);
    ctx.fill();
    ctx.save();
    rr(ctx, cx - 16, cy - 16, 32, 32, 4);
    ctx.clip();
    S.hazard(ctx, cx - 16, cy - 16, 32, 32, 0.85, 3);
    ctx.restore();
    ctx.fillStyle = '#45484b';
    rr(ctx, cx - 13, cy - 13, 26, 26, 3);
    ctx.fill();
    // braces
    ctx.strokeStyle = '#26282a';
    ctx.lineWidth = 2.5;
    for (const a of [0.8, 2.35, 3.9, 5.5]) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6);
      ctx.lineTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
      ctx.stroke();
    }
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    // tube body (seen from above, tilted toward its target)
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ell(ctx, 3, 2, 10, 8.5, 0);
    ctx.fill();
    const tg = ctx.createLinearGradient(-6, -8, 6, 8);
    tg.addColorStop(0, '#7f8489');
    tg.addColorStop(1, '#3e4246');
    ctx.fillStyle = tg;
    rr(ctx, -6, -7.5, 15, 15, 6);
    ctx.fill();
    // muzzle ring + bore
    ctx.fillStyle = '#5a5e62';
    ell(ctx, 8, 0, 6.5, 8, 0);
    ctx.fill();
    ctx.fillStyle = '#111214';
    ell(ctx, 8.5, 0, 4.2, 5.8, 0);
    ctx.fill();
    ctx.fillStyle = '#202224';
    ctx.beginPath();
    ctx.arc(-5, 6, 1.5, 0, 7);
    ctx.fill();
    ctx.restore();
  };

  // ---------------------------------------------------------------- otters
  // gear: 'work' (slate-blue overalls, bare head, no gun) or 'combat' (olive armour, helmet, rifle)
  const FUR = '#7b5333', FUR_D = '#5a3b22', MUZ = '#d2ad84';
  S.otter = function (ctx, x, y, ang, o) {
    o = o || {};
    const combat = o.gear === 'combat';
    ctx.save();
    // contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ell(ctx, x + 1.5, y + 2.5, 12, 10, 0);
    ctx.fill();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(1.24, 1.24);
    const sw = o.tailSwing || 0;
    // tail
    ctx.fillStyle = FUR_D;
    ctx.beginPath();
    ctx.moveTo(-6, -3.8);
    ctx.quadraticCurveTo(-13, -3 + sw, -18, sw * 1.6);
    ctx.quadraticCurveTo(-13, 3 + sw, -6, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,180,0.12)';
    ell(ctx, -11, -1 + sw, 4, 1, 0);
    ctx.fill();
    // feet
    ctx.fillStyle = '#3a2614';
    ell(ctx, -3.5, -6.6, 2.8, 2.1, 0);
    ctx.fill();
    ell(ctx, -3.5, 6.6, 2.8, 2.1, 0);
    ctx.fill();
    // body
    if (combat) {
      ctx.fillStyle = '#3f4628';
      ell(ctx, -1, 0, 9, 8, 0);
      ctx.fill();
      // armour vest: khaki plates with dark webbing
      const vg = ctx.createLinearGradient(-8, -6, 4, 6);
      vg.addColorStop(0, '#a3a066');
      vg.addColorStop(1, '#6c6a40');
      ctx.fillStyle = vg;
      rr(ctx, -7.5, -6.2, 11, 12.4, 3.5);
      ctx.fill();
      ctx.fillStyle = '#2e321c';
      ctx.fillRect(-6, -6.2, 1.6, 12.4);
      ctx.fillRect(-2.2, -6.2, 1.6, 12.4);
      ctx.fillStyle = '#6e5a38';
      rr(ctx, -6.8, -2, 4, 4, 1);
      ctx.fill();
      // shoulder pads
      ctx.fillStyle = '#4e5832';
      ell(ctx, 1.5, -7, 3.4, 2.4, 0);
      ctx.fill();
      ell(ctx, 1.5, 7, 3.4, 2.4, 0);
      ctx.fill();
    } else {
      const bg = ctx.createLinearGradient(-8, -7, 4, 7);
      bg.addColorStop(0, '#6585a8');
      bg.addColorStop(1, '#3f5878');
      ctx.fillStyle = bg;
      ell(ctx, -1, 0, 8.8, 7.8, 0);
      ctx.fill();
      // overall straps + pocket
      ctx.fillStyle = '#9db4cc';
      ctx.fillRect(-6, -5.6, 8, 1.6);
      ctx.fillRect(-6, 4, 8, 1.6);
      ctx.fillStyle = '#34485f';
      rr(ctx, -6.4, -2.4, 4.6, 4.8, 1);
      ctx.fill();
    }
    // arms (pose dependent)
    const armR = o.armR || [6, 6.8], armL = o.armL || [6, -6.8];
    ctx.fillStyle = combat ? '#3f4628' : FUR;
    ell(ctx, armR[0], armR[1], 3.2, 2.5, 0);
    ctx.fill();
    ell(ctx, armL[0], armL[1], 3.2, 2.5, 0);
    ctx.fill();
    ctx.fillStyle = FUR_D;
    ell(ctx, armR[0] + 2.2, armR[1], 1.9, 1.8, 0);
    ctx.fill();
    ell(ctx, armL[0] + 2.2, armL[1], 1.9, 1.8, 0);
    ctx.fill();
    // held item
    if (o.item === 'rifle') {
      // a long dark rifle held forward: it reaches over the wall the otter shoots across
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(1.5, 3.8, 25, 3.4);
      ctx.fillStyle = '#25282c';
      ctx.fillRect(0, 2, 26, 3.4);
      ctx.fillStyle = '#7d848c';
      ctx.fillRect(4, 2.3, 20, 1);
      ctx.fillStyle = '#5a4630';
      rr(ctx, -3.5, 1.2, 8, 4.8, 1.4);
      ctx.fill();
      ctx.fillStyle = '#16171a';
      ctx.fillRect(10, 5.2, 2.8, 3.2);
      ctx.fillRect(23.5, 1.6, 3, 4.2);
    } else if (o.item === 'can') {
      ctx.fillStyle = '#6a8a64';
      rr(ctx, 7, 3.5, 7.5, 6.5, 1.5);
      ctx.fill();
      ctx.strokeStyle = '#6a8a64';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(13.5, 5.5);
      ctx.lineTo(19, 2.6);
      ctx.stroke();
      ctx.fillStyle = '#a8c8a0';
      ctx.fillRect(8, 4.2, 5.5, 1);
    } else if (o.item === 'spoon') {
      ctx.strokeStyle = '#b08048';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(6.5, 7);
      ctx.lineTo(15, 3.2);
      ctx.stroke();
    }
    // head
    const hx = 6;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ell(ctx, hx - 0.6, 0.8, 6.8, 6.6, 0);
    ctx.fill();
    if (!combat) {
      ctx.fillStyle = FUR_D;
      ell(ctx, hx - 2.4, -5.5, 2.1, 1.9, 0);
      ctx.fill();
      ell(ctx, hx - 2.4, 5.5, 2.1, 1.9, 0);
      ctx.fill();
      ctx.fillStyle = '#c08a6a';
      ell(ctx, hx - 2.2, -5.3, 0.9, 0.8, 0);
      ctx.fill();
      ell(ctx, hx - 2.2, 5.3, 0.9, 0.8, 0);
      ctx.fill();
    }
    const hg = ctx.createRadialGradient(hx - 2, -2, 1, hx, 0, 6.8);
    hg.addColorStop(0, '#9c6c44');
    hg.addColorStop(1, FUR);
    ctx.fillStyle = hg;
    ell(ctx, hx, 0, 6.3, 6, 0);
    ctx.fill();
    ctx.fillStyle = MUZ;
    ell(ctx, hx + 4.7, 0, 3, 3.5, 0);
    ctx.fill();
    ctx.fillStyle = '#1a1310';
    ell(ctx, hx + 7.1, 0, 1.4, 1.7, 0);
    ctx.fill();
    ctx.fillStyle = '#120d0a';
    ctx.beginPath();
    ctx.arc(hx + 2.7, -3, 1.1, 0, 7);
    ctx.arc(hx + 2.7, 3, 1.1, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,230,210,0.5)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(hx + 5.6, -1.8);
    ctx.lineTo(hx + 7.8, -4.6);
    ctx.moveTo(hx + 5.6, 1.8);
    ctx.lineTo(hx + 7.8, 4.6);
    ctx.stroke();
    if (combat) {
      // helmet: a dome over the back of the head, with a dark rim — the face and muzzle still show in front
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ell(ctx, hx - 2.6, 0.9, 5.2, 6.2, 0);
      ctx.fill();
      const hm = ctx.createRadialGradient(hx - 4.6, -2.4, 0.6, hx - 3, 0, 6);
      hm.addColorStop(0, '#c6d08a');
      hm.addColorStop(0.5, '#7c8a4c');
      hm.addColorStop(1, '#3a4422');
      ctx.fillStyle = hm;
      ell(ctx, hx - 3, 0, 4.9, 6.0, 0);
      ctx.fill();
      ctx.strokeStyle = '#1e2410';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(hx - 3, 0, 4.9, 6.0, 0, -1.3, 1.3);
      ctx.stroke();
      ctx.fillStyle = '#2a3018';
      ctx.fillRect(hx - 7.6, -0.6, 2.6, 1.2);
    }
    ctx.restore();
  };

  // ---------------------------------------------------------------- monsters (one tile, solid body)
  S.monster = function (ctx, x, y, ang, o) {
    o = o || {};
    const R = NM.rng(o.seed || 1);
    const sc = o.scale || 1;
    const pose = o.pose || 'walk';
    ctx.save();
    if (pose === 'dead') {
      // ichor pool
      ctx.fillStyle = 'rgba(28,14,30,0.75)';
      ell(ctx, x + 1, y + 1, 13 * sc, 9 * sc, R() * 3);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ell(ctx, x + 1.5, y + 2.5, 13 * sc, 10.5 * sc, ang);
      ctx.fill();
    }
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(sc, sc);
    const lean = pose === 'strike' ? 3 : pose === 'push' ? 2 : 0;
    const body = o.body || '#201e22';
    const legC = '#141215';
    // legs: three pairs, two segments each
    ctx.strokeStyle = legC;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const phase = o.phase || 0;
    for (let i = 0; i < 3; i++) {
      const ax = 4 - i * 5 + lean * 0.5;
      for (const sd of [-1, 1]) {
        let sw = Math.sin(phase + i * 2.1 + (sd > 0 ? Math.PI : 0)) * 2.5;
        if (pose === 'dead') sw = 0;
        let kx = ax + (i === 0 ? 3 : i === 2 ? -2 : 0.5) + sw * 0.5;
        let ky = sd * 9.5;
        let fx = ax + (i === 0 ? 7 : i === 2 ? -6 : 1) + sw;
        let fy = sd * 14.5;
        if (pose === 'strike' && i === 0) {
          kx = ax + 8;
          ky = sd * 6.5;
          fx = ax + 14;
          fy = sd * 4.5;
        }
        if (pose === 'dead') {
          kx = ax + 1;
          ky = sd * 6;
          fx = ax - 2;
          fy = sd * 4;
        }
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(ax, sd * 3.5);
        ctx.lineTo(kx, ky);
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(kx, ky);
        ctx.lineTo(fx, fy);
        ctx.stroke();
      }
    }
    // abdomen, thorax, head
    const bc = hex(body);
    const ab = ctx.createRadialGradient(-5, -3, 1, -3, 0, 10);
    ab.addColorStop(0, css(mul(bc, 1.7)));
    ab.addColorStop(1, css(mul(bc, 0.8)));
    ctx.fillStyle = ab;
    ell(ctx, -4 + lean * 0.3, 0, 9.2, 7.6, 0);
    ctx.fill();
    const th = ctx.createRadialGradient(3, -2, 0.5, 4, 0, 7);
    th.addColorStop(0, css(mul(bc, 1.8)));
    th.addColorStop(1, css(mul(bc, 0.85)));
    ctx.fillStyle = th;
    ell(ctx, 4 + lean * 0.6, 0, 6, 5.6, 0);
    ctx.fill();
    // dorsal spines
    ctx.fillStyle = css(mul(bc, 2.0));
    for (let i = 0; i < 4; i++) {
      const sx = -9 + i * 3.6 + lean * 0.4;
      ctx.beginPath();
      ctx.moveTo(sx - 1.4, -0.8);
      ctx.lineTo(sx + 1.6, 0);
      ctx.lineTo(sx - 1.4, 0.8);
      ctx.closePath();
      ctx.fill();
    }
    // head + mandibles
    const hx = 10 + lean;
    ctx.fillStyle = css(mul(bc, 1.1));
    ell(ctx, hx, 0, 4.2, 4.4, 0);
    ctx.fill();
    ctx.strokeStyle = css(mul(bc, 0.7));
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hx + 3, -2.4);
    ctx.quadraticCurveTo(hx + 6.5, -3, hx + 6.8, -0.6);
    ctx.moveTo(hx + 3, 2.4);
    ctx.quadraticCurveTo(hx + 6.5, 3, hx + 6.8, 0.6);
    ctx.stroke();
    // eye sockets (the lit eyes are emissive)
    ctx.fillStyle = '#0a080c';
    ctx.beginPath();
    ctx.arc(hx + 2.2, -1.6, 1.1, 0, 7);
    ctx.arc(hx + 2.2, 1.6, 1.1, 0, 7);
    ctx.fill();
    ctx.restore();
  };
  // emissive parts of a monster: eyes, and a faint glossy rim (catches the parent planet's glow at night)
  S.monsterEmissive = function (ctx, x, y, ang, o, rim) {
    o = o || {};
    if (o.pose === 'dead') return;
    const sc = o.scale || 1;
    const lean = o.pose === 'strike' ? 3 : o.pose === 'push' ? 2 : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(sc, sc);
    const hx = 10 + lean;
    if (rim > 0) {
      // cool sky rim on the side facing the faint planet glow (world top-left), so dark bodies still read
      const la = -Math.PI * 0.75 - ang;
      for (const [w, a] of [[2.6, 0.1], [1.2, 0.17]]) {
        ctx.strokeStyle = `rgba(150,172,215,${a * rim})`;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.ellipse(-4 + lean * 0.3, 0, 7.6, 6.2, 0, la - 0.9, la + 0.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(4 + lean * 0.6, 0, 5.2, 4.8, 0, la - 0.8, la + 0.8);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(255,220,140,${0.18 * rim})`;
      ctx.beginPath();
      ctx.arc(hx + 2.4, -1.6, 2.4, 0, 7);
      ctx.arc(hx + 2.4, 1.6, 2.4, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,236,170,0.95)';
    ctx.beginPath();
    ctx.arc(hx + 2.4, -1.6, 0.85, 0, 7);
    ctx.arc(hx + 2.4, 1.6, 0.85, 0, 7);
    ctx.fill();
    ctx.restore();
  };
})();
