// Night Machine look-dev round 2 (2D canvas) — shared helpers, maps, map analysis, light geometry.
// Plain browser script (no build step). Everything hangs off window.NM.
(function () {
  'use strict';
  const NM = (window.NM = window.NM || {});
  const T = (NM.T = 36); // pixels per tile at the 1920x1080 reference size

  // ---------- deterministic randomness ----------
  NM.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  function hash2(x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  NM.hash2 = hash2;
  const sm = (t) => t * t * (3 - 2 * t);
  NM.vnoise = function (x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    const u = sm(xf), v = sm(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  NM.fbm = function (x, y, s, oct) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * NM.vnoise(x * f, y * f, s + i * 17);
      norm += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return sum / norm;
  };

  // ---------- small math / colour helpers ----------
  NM.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  NM.lerp = (a, b, t) => a + (b - a) * t;
  NM.hex = function (h) {
    h = h.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  };
  NM.css = function (c, a) {
    const r = NM.clamp(c[0] | 0, 0, 255), g = NM.clamp(c[1] | 0, 0, 255), b = NM.clamp(c[2] | 0, 0, 255);
    return a === undefined ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
  };
  NM.mix = (c1, c2, t) => [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t];
  NM.mul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
  // hex colour scaled by f, as css
  NM.sh = (h, f, a) => NM.css(NM.mul(NM.hex(h), f === undefined ? 1 : f), a);

  NM.canvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };
  NM.rr = function (ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  NM.ell = function (ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, Math.PI * 2);
  };

  // ---------- maps (shared with the other two look-dev sessions; the text map is the source of truth) ----------
  NM.MAPS = {
    main: {
      rows: [
        '          #####         ',
        'T##########x..#########T',
        '#.b.b.b.b.#...#m.srr.#.#',
        '#.b.b.b.b.#.L.#m.....#s#',
        '#.........#...#......#.#',
        '#...tt....#..x#.....x#.#',
        '#.........#...#......#.#',
        '#########D##D##......#s#',
        '#.......#.....##D#####.#',
        '#.fffff.#...GGG......D.#',
        '#s......D...GGG..##D##.#',
        '#.fffff.#...GGG..#x.x#s#',
        '#.......#........#x..#.#',
        '###########M....########',
        '#xxx..k.ww.#....#......#',
        '#..........#....#.RRRR.#',
        '#..tt......D....D.....s#',
        '#.......xx.#....#x.....#',
        '#.......xx.#.s..#x...xx#',
        'T######################T',
      ],
      // tracks: two tiles wide, outside the map, full hull length
      tracks: { left: -2, right: 24, y0: 1, y1: 19 },
      rooms: {
        bedroom: [5, 4], lever: [12, 2], med: [17, 5], corridor: [22, 5], farm: [4, 10],
        hall: [10, 10], supply: [19, 12], kitchen: [5, 16], storage: [19, 17],
      },
      // wall lamps: [wallX, wallY, face] — face is the side of the wall tile the lamp hangs on
      lamps: [
        [0, 5, 'e'], [10, 3, 'w'], [5, 1, 's'],
        [14, 4, 'w'],
        [21, 4, 'w'], [14, 6, 'e'], [18, 8, 'n'],
        [21, 5, 'e'], [21, 11, 'e'], [23, 9, 'w'],
        [0, 10, 'e'], [8, 9, 'w'],
        [8, 12, 'e'], [12, 8, 'n'], [17, 9, 's'], [11, 15, 'e'], [16, 17, 'w'],
        [21, 12, 'w'],
        [0, 16, 'e'], [11, 14, 'w'], [5, 13, 's'],
        [16, 15, 'e'], [23, 17, 'w'], [20, 13, 's'],
      ],
      headlights: [[5, 1], [18, 1]],
      exhausts: [[4, 19], [19, 19]],
      // under-floor power conduits (tile-centre polylines): generator -> turrets and mortar
      // power conduits (tile-centre polylines): a spine through the lever room and the generator,
      // then along the top of the front and rear outer walls to the four corner turrets; a short branch to the mortar
      power: [
        [[12.5, 9], [12.5, 1.5], [23.08, 1.5]],
        [[12.5, 1.5], [0.92, 1.5]],
        [[12.5, 12], [12.5, 19.5], [23.08, 19.5]],
        [[12.5, 19.5], [0.92, 19.5]],
        [[12.5, 12.5], [11.5, 12.5], [11.5, 13.08]],
      ],
    },
    deck9: {
      rows: [
        'T#######T',
        '#L......#',
        '#.RRRR..#',
        '#......s#',
        '#s.GGG..#',
        '#..GGG.s#',
        '#..GGG..#',
        '#.......#',
        'T#######T',
      ],
      tracks: { left: -2, right: 9, y0: 0, y1: 8 },
      rooms: { deck: [4, 7] },
      lamps: [[0, 2, 'e'], [8, 7, 'w'], [4, 8, 'n']],
      headlights: [[2, 0], [6, 0]],
      exhausts: [[2, 8], [6, 8]],
      power: [
        [[4.5, 4], [4.5, 0.5], [8.08, 0.5]],
        [[4.5, 0.5], [0.92, 0.5]],
        [[4.5, 7], [4.5, 8.5], [8.08, 8.5]],
        [[4.5, 8.5], [0.92, 8.5]],
      ],
    },
  };

  const WALL = new Set(['#', 'T', 'M']);

  // Analyse a map: walls, doors, interior (enclosed) tiles, rooms.
  // opts.wrecks: ['x,y', ...] wall tiles shown as rubble (passable, see-through).
  NM.analyze = function (def, opts) {
    opts = opts || {};
    const rows = def.rows;
    const h = rows.length, w = rows[0].length;
    const wrecks = new Set(opts.wrecks || []);
    const ch = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? ' ' : rows[y][x]);
    const isWreck = (x, y) => wrecks.has(x + ',' + y);
    const isWall = (x, y) => WALL.has(ch(x, y)) && !isWreck(x, y);
    const isDoor = (x, y) => ch(x, y) === 'D';
    const intactBlock = (x, y) => WALL.has(ch(x, y)) || isDoor(x, y);
    const isBlock = (x, y) => isWall(x, y) || isDoor(x, y);
    // interior: flood outside from a padded border over non-blocking tiles of the intact map
    const W2 = w + 2, H2 = h + 2;
    const outside = new Uint8Array(W2 * H2);
    const stack = [0];
    outside[0] = 1;
    while (stack.length) {
      const i = stack.pop();
      const x = (i % W2) - 1, y = ((i / W2) | 0) - 1;
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of nb) {
        const nx = x + dx, ny = y + dy;
        if (nx < -1 || ny < -1 || nx > w || ny > h) continue;
        const j = (ny + 1) * W2 + (nx + 1);
        if (outside[j]) continue;
        if (intactBlock(nx, ny)) continue;
        outside[j] = 1;
        stack.push(j);
      }
    }
    const isOutside = (x, y) => (x < -1 || y < -1 || x > w || y > h ? true : !!outside[(y + 1) * W2 + (x + 1)] && !intactBlock(x, y));
    const isInterior = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !intactBlock(x, y) && !outside[(y + 1) * W2 + (x + 1)];
    const isHull = (x, y) => isInterior(x, y) || intactBlock(x, y);
    // rooms (4-neighbour flood over interior tiles)
    const room = new Int16Array(w * h).fill(-1);
    let nRooms = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!isInterior(x, y) || room[y * w + x] >= 0) continue;
        const id = nRooms++;
        const st = [[x, y]];
        room[y * w + x] = id;
        while (st.length) {
          const [cx, cy] = st.pop();
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy;
            if (!isInterior(nx, ny) || room[ny * w + nx] >= 0) continue;
            room[ny * w + nx] = id;
            st.push([nx, ny]);
          }
        }
      }
    const roomType = {};
    for (const [type, [sx, sy]] of Object.entries(def.rooms || {})) {
      const id = room[sy * w + sx];
      if (id >= 0) roomType[id] = type;
    }
    const roomOf = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : room[y * w + x]);
    const typeAt = (x, y) => roomType[roomOf(x, y)] || null;
    return { def, w, h, ch, isWall, isDoor, isBlock, intactBlock, isWreck, isInterior, isOutside, isHull, roomOf, typeAt, wrecks };
  };

  // Group the furniture letters into objects.
  NM.objects = function (an) {
    const { w, h, ch } = an;
    const used = new Set();
    const out = [];
    const take = (x, y) => used.add(x + ',' + y);
    const free = (x, y, c) => ch(x, y) === c && !used.has(x + ',' + y);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const c = ch(x, y);
        if (!free(x, y, c)) continue;
        if (c === 'G') {
          for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) take(x + i, y + j);
          out.push({ k: 'gen', x, y, w: 3, h: 3 });
        } else if (c === 'R') {
          let n = 0;
          while (free(x + n, y, 'R')) take(x + n++, y);
          out.push({ k: 'rack', x, y, w: n, h: 1 });
        } else if (c === 'b' || c === 'm') {
          take(x, y);
          if (free(x, y + 1, c)) take(x, y + 1);
          out.push({ k: c === 'b' ? 'bed' : 'medbed', x, y, w: 1, h: 2 });
        } else if (c === 't' || c === 'w' || c === 'r') {
          let n = 0;
          while (free(x + n, y, c)) take(x + n++, y);
          out.push({ k: c === 't' ? 'table' : c === 'w' ? 'bench' : 'research', x, y, w: n, h: 1 });
        } else if (c === 'f') {
          let n = 0;
          while (free(x + n, y, 'f')) take(x + n++, y);
          out.push({ k: 'planter', x, y, w: n, h: 1 });
        } else if (c === 'k') {
          take(x, y);
          out.push({ k: 'stove', x, y, w: 1, h: 1 });
        } else if (c === 'x') {
          take(x, y);
          out.push({ k: 'crate', x, y, w: 1, h: 1 });
        } else if (c === 's') {
          take(x, y);
          out.push({ k: 'step', x, y, w: 1, h: 1 });
        } else if (c === 'L') {
          take(x, y);
          out.push({ k: 'lever', x, y, w: 1, h: 1 });
        }
      }
    return out;
  };

  // ---------- light blockers: a thin "skeleton" along wall centre lines ----------
  // Light stops at the skeleton, so it reaches about 0.4 tile into a wall block from either side:
  // the wall top facing a lit room is lit, the side facing the dark stays dark.
  NM.buildSegments = function (an, ox, oy) {
    const hT = 0.1 * T;
    const rects = [];
    const { w, h, isBlock } = an;
    const cx = (x) => ox + (x + 0.5) * T, cy = (y) => oy + (y + 0.5) * T;
    for (let y = 0; y < h; y++) {
      let x = 0;
      while (x < w) {
        if (!isBlock(x, y)) { x++; continue; }
        let x1 = x;
        while (x1 + 1 < w && isBlock(x1 + 1, y)) x1++;
        if (x1 > x) rects.push([cx(x) - hT, cy(y) - hT, cx(x1) + hT, cy(y) + hT]);
        x = x1 + 1;
      }
    }
    for (let x = 0; x < w; x++) {
      let y = 0;
      while (y < h) {
        if (!isBlock(x, y)) { y++; continue; }
        let y1 = y;
        while (y1 + 1 < h && isBlock(x, y1 + 1)) y1++;
        if (y1 > y) rects.push([cx(x) - hT, cy(y) - hT, cx(x) + hT, cy(y1) + hT]);
        y = y1 + 1;
      }
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!isBlock(x, y)) continue;
        const n = isBlock(x - 1, y) || isBlock(x + 1, y) || isBlock(x, y - 1) || isBlock(x, y + 1);
        if (!n) rects.push([cx(x) - hT, cy(y) - hT, cx(x) + hT, cy(y) + hT]);
      }
    const segs = [];
    for (const [x0, y0, x1, y1] of rects) {
      segs.push([x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]);
    }
    return segs;
  };

  // Visibility polygon from (lx,ly) within a square of half-size r (classic 2D "sight and light").
  NM.visPoly = function (lx, ly, r, segs) {
    const bx0 = lx - r, by0 = ly - r, bx1 = lx + r, by1 = ly + r;
    const S = [];
    for (const s of segs) {
      if (Math.max(s[0], s[2]) < bx0 || Math.min(s[0], s[2]) > bx1 || Math.max(s[1], s[3]) < by0 || Math.min(s[1], s[3]) > by1) continue;
      S.push(s);
    }
    S.push([bx0, by0, bx1, by0], [bx1, by0, bx1, by1], [bx1, by1, bx0, by1], [bx0, by1, bx0, by0]);
    const angs = [];
    for (const s of S) {
      for (let k = 0; k < 4; k += 2) {
        const a = Math.atan2(s[k + 1] - ly, s[k] - lx);
        angs.push(a - 0.0004, a, a + 0.0004);
      }
    }
    const pts = [];
    for (const a of angs) {
      const dx = Math.cos(a), dy = Math.sin(a);
      let best = Infinity;
      for (const s of S) {
        const sx = s[2] - s[0], sy = s[3] - s[1];
        const den = dx * sy - dy * sx;
        if (Math.abs(den) < 1e-9) continue;
        const qx = s[0] - lx, qy = s[1] - ly;
        const t = (qx * sy - qy * sx) / den;
        const u = (qx * dy - qy * dx) / den;
        if (t > 0 && u >= 0 && u <= 1 && t < best) best = t;
      }
      if (best < Infinity) pts.push([a, lx + dx * best, ly + dy * best]);
    }
    pts.sort((p, q) => p[0] - q[0]);
    return pts;
  };

  // ---------- turret range: tiles in range that the turret actually sees (from anywhere in its own tile) ----------
  NM.rangeTiles = function (an, tx, ty, R) {
    const vis = new Set(), hid = new Set();
    const blocks = (x, y) => an.isBlock(x, y) && !(x === tx && y === ty);
    const lineClear = (x0, y0, x1, y1, gx, gy) => {
      // sample the segment densely; a hit on any blocking tile (other than own and target) blocks it
      const len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(2, Math.ceil(len * 6));
      for (let i = 1; i < n; i++) {
        const px = x0 + ((x1 - x0) * i) / n, py = y0 + ((y1 - y0) * i) / n;
        const cx = Math.floor(px), cy = Math.floor(py);
        if (cx === gx && cy === gy) continue;
        if (blocks(cx, cy)) return false;
      }
      return true;
    };
    const own = [];
    for (const a of [0.06, 0.5, 0.94]) for (const b of [0.06, 0.5, 0.94]) own.push([tx + a, ty + b]);
    const tgt = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]];
    for (let y = Math.floor(ty - R) - 1; y <= ty + R + 1; y++)
      for (let x = Math.floor(tx - R) - 1; x <= tx + R + 1; x++) {
        if (x === tx && y === ty) continue;
        if (Math.hypot(x - tx, y - ty) > R) continue;
        if (an.isBlock(x, y)) continue;
        let ok = false;
        for (const [sx, sy] of own) {
          for (const [ax, ay] of tgt) {
            if (lineClear(sx, sy, x + ax, y + ay, x, y)) { ok = true; break; }
          }
          if (ok) break;
        }
        (ok ? vis : hid).add(x + ',' + y);
      }
    return { vis, hid };
  };
})();
