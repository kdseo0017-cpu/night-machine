// Wall blocks: cracked grey chunks of old concrete, some with a bolted steel patch, a vent or a hazard band.
// One atlas of 4 x 4 block tops. The block's shape (bevels, chipped corners) is real geometry;
// this adds the grain: pits, cracks, stains and worn edges, as colour plus a height map.
import { rng, fbm, hash2, clamp } from '../../core/rng.js';
import { Sheet, pixels, grey, rm, crack, bump, stain, hazard, sheetTextures } from './paint.js';

export const WALL_ATLAS_N = 4;
const C = 256;
/** What each cell holds; the base builder picks cells by these tags. */
export const WALL_CELLS = {
  plain: [0, 1, 2, 3, 4, 5],
  cracked: [6, 7, 8],
  patch: [9, 10],
  vent: [11],
  bolts: [12],
  hazard: [13, 14],
  side: [15],
};

function blockBase(s, x0, y0, seed, tone) {
  const { ga, gh } = s;
  const base = [110 * tone, 111 * tone, 113 * tone];
  ga.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  ga.fillRect(x0, y0, C, C);
  // mottled concrete: large blotches, medium noise, sand-sized specks
  pixels(ga, x0, y0, C, C, (x, y, d, i) => {
    const n = fbm(x / 70, y / 70, seed, 3);
    const m = fbm(x / 14, y / 14, seed + 1, 3);
    const sp = hash2(x, y, seed + 2);
    let k = 1 + (n - 0.5) * 0.34 + (m - 0.5) * 0.2 + (sp - 0.5) * 0.1;
    if (sp > 0.985) k *= 1.22; // pale aggregate
    if (sp < 0.02) k *= 0.72; // dark pores
    d[i] = clamp(d[i] * k, 0, 255);
    d[i + 1] = clamp(d[i + 1] * k, 0, 255);
    d[i + 2] = clamp(d[i + 2] * k * (0.98 + (n - 0.5) * 0.06), 0, 255);
  });
  // height: slightly uneven slab with a soft roll-off to the rim, pores and grit
  pixels(gh, x0, y0, C, C, (x, y, d, i) => {
    const e = Math.min(x, y, C - 1 - x, C - 1 - y) / 26; // 0 at the rim .. 1 inside
    const roll = e >= 1 ? 1 : 1 - (1 - e) * (1 - e);
    const n = fbm(x / 40, y / 40, seed + 5, 3);
    const m = fbm(x / 7, y / 7, seed + 6, 2);
    const sp = hash2(x, y, seed + 2);
    let v = 0.3 + 0.36 * roll + (n - 0.5) * 0.14 + (m - 0.5) * 0.07 + (hash2(x, y, seed + 8) - 0.5) * 0.035;
    if (sp < 0.02) v -= 0.08;
    d[i] = d[i + 1] = d[i + 2] = clamp(v, 0, 1) * 255;
    d[i + 3] = 255;
  });
  s.rough(x0, y0, C, C, 0.93, 0);
}

function wear(s, x0, y0, r, amount) {
  // Chipped rim: bites out of the edge. Pale fresh concrete in the albedo, a notch in the height.
  s.cell(x0, y0, C, C, (g, kind) => {
    const n = Math.round(5 + amount * 9);
    for (let i = 0; i < n; i++) {
      const side = r.int(4), u = 14 + r() * (C - 28);
      const depth = 5 + r() * 12 * (0.5 + amount), len = 8 + r() * 26;
      const [x, y, w, h] = side === 0 ? [u, 0, len, depth] : side === 1 ? [C - depth, u, depth, len] : side === 2 ? [u, C - depth, len, depth] : [0, u, depth, len];
      g.beginPath();
      g.ellipse(x + w / 2, y + h / 2, w * 0.62, h * 0.62, 0, 0, 7);
      if (kind === 'a') g.fillStyle = 'rgba(168,164,156,0.42)';
      else if (kind === 'h') g.fillStyle = 'rgba(0,0,0,0.5)';
      else g.fillStyle = rm(1, 0, 0.6);
      g.fill();
    }
    // corner knocks
    for (let i = 0; i < 4; i++) {
      if (r() > 0.4 + amount * 0.4) continue;
      const cx = i % 2 ? C : 0, cy = i < 2 ? 0 : C, rad = 14 + r() * 22;
      g.beginPath();
      g.arc(cx, cy, rad, 0, 7);
      if (kind === 'a') g.fillStyle = 'rgba(160,156,148,0.4)';
      else if (kind === 'h') g.fillStyle = 'rgba(0,0,0,0.6)';
      else g.fillStyle = rm(1, 0, 0.6);
      g.fill();
    }
    // grime: dark dirt blown into the low rim, streaks of old leaks
    if (kind === 'a') {
      for (let i = 0; i < 4; i++) {
        const vert = i % 2 === 0;
        const gr2 = vert ? g.createLinearGradient(0, i === 0 ? 0 : C, 0, i === 0 ? 36 : C - 36) : g.createLinearGradient(i === 1 ? C : 0, 0, i === 1 ? C - 36 : 36, 0);
        gr2.addColorStop(0, 'rgba(26,25,25,0.62)');
        gr2.addColorStop(1, 'rgba(26,25,25,0)');
        g.fillStyle = gr2;
        g.fillRect(0, 0, C, C);
      }
    }
    const blots = 3 + r.int(3);
    for (let i = 0; i < blots; i++) {
      const dark = r() < 0.65;
      const rust = r() < 0.22;
      stain(g, kind, 30 + r() * (C - 60), 30 + r() * (C - 60), 34 + r() * 60, 26 + r() * 46, rust ? 'rgba(112,70,40,ALPHA)' : dark ? 'rgba(46,45,44,ALPHA)' : 'rgba(160,160,158,ALPHA)', rust ? 0.34 : dark ? 0.4 : 0.2, 1);
    }
  });
}

function cracks(s, x0, y0, r, n) {
  for (let i = 0; i < n; i++) {
    const side = r.int(4);
    const u = 30 + r() * (C - 60);
    const [x, y, a] = side === 0 ? [u, 2, 1.57] : side === 1 ? [C - 2, u, 3.14] : side === 2 ? [u, C - 2, -1.57] : [2, u, 0];
    const len = 70 + r() * 150, wid = 3.2 + r() * 2.6, st = r.int(1e9);
    s.cell(x0, y0, C, C, (g, kind) => {
      const rr = rng(st);
      const pts = crack(g, kind, rr, x, y, a + (rr() - 0.5) * 0.7, len, wid);
      // a branch
      if (rr() < 0.7) {
        const p = pts[Math.floor(pts.length * (0.3 + rr() * 0.4))];
        crack(g, kind, rr, p[0], p[1], a + (rr() < 0.5 ? 0.9 : -0.9), len * 0.4, wid * 0.7);
      }
    });
  }
}

function steelPlate(s, x0, y0, r, px, py, pw, ph) {
  s.cell(x0, y0, C, C, (g, kind) => {
    if (kind === 'a') {
      g.fillStyle = 'rgba(22,20,18,0.55)';
      g.fillRect(px - 3, py - 3, pw + 6, ph + 6);
      g.fillStyle = 'rgb(84,86,88)';
      g.fillRect(px, py, pw, ph);
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(${r() < 0.5 ? '150,152,154' : '40,40,42'},${0.15 + r() * 0.25})`;
        g.lineWidth = 0.8;
        g.beginPath();
        const sx = px + r() * pw, sy = py + r() * ph, a = r() * 6.28, l = 6 + r() * 30;
        g.moveTo(sx, sy);
        g.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l);
        g.stroke();
      }
      // rust creeping in from the edge
      for (let i = 0; i < 7; i++) stain(g, 'a', px + (r() < 0.5 ? 0 : pw) + (r() - 0.5) * 10, py + r() * ph, 10 + r() * 16, 8 + r() * 14, 'rgba(110,62,30,ALPHA)', 0.5);
    } else if (kind === 'h') {
      g.fillStyle = grey(0.82);
      g.fillRect(px, py, pw, ph);
      g.strokeStyle = grey(0.66);
      g.lineWidth = 3;
      g.strokeRect(px + 1.5, py + 1.5, pw - 3, ph - 3);
    } else {
      g.fillStyle = rm(0.5, 0.55);
      g.fillRect(px, py, pw, ph);
    }
    const m = 13;
    for (const [bx, by] of [[px + m, py + m], [px + pw - m, py + m], [px + m, py + ph - m], [px + pw - m, py + ph - m]]) {
      bump(g, kind, bx, by, 6.5, { color: 'rgb(66,68,70)', height: 1, roughness: 0.45, metalness: 0.6, ring: 'rgba(30,26,22,0.6)' });
    }
  });
}

export function wallTextures() {
  const s = new Sheet(C * WALL_ATLAS_N);
  for (let i = 0; i < WALL_ATLAS_N * WALL_ATLAS_N; i++) {
    const x0 = (i % WALL_ATLAS_N) * C, y0 = Math.floor(i / WALL_ATLAS_N) * C;
    const r = rng(900 + i * 31);
    const tone = 0.86 + r() * 0.26;
    blockBase(s, x0, y0, 300 + i * 13, tone);
    const is = (tag) => WALL_CELLS[tag].includes(i);
    if (is('side')) {
      // side faces: poured concrete with horizontal form lines and streaks running down
      s.cell(x0, y0, C, C, (g, kind) => {
        for (let y = 40; y < C; y += 64) {
          g.fillStyle = kind === 'a' ? 'rgba(40,37,34,0.45)' : kind === 'h' ? 'rgba(0,0,0,0.5)' : rm(1, 0, 0.5);
          g.fillRect(0, y, C, 3);
        }
        if (kind === 'a') for (let k = 0; k < 9; k++) {
          const x = r() * C, w = 4 + r() * 14;
          const gr2 = g.createLinearGradient(0, 0, 0, C);
          gr2.addColorStop(0, 'rgba(40,36,32,0.4)');
          gr2.addColorStop(1, 'rgba(40,36,32,0)');
          g.fillStyle = gr2;
          g.fillRect(x, 0, w, C * (0.4 + r() * 0.6));
        }
      });
      continue;
    }
    cracks(s, x0, y0, r, is('cracked') ? 3 + r.int(2) : r() < 0.45 ? 1 : 0);
    if (is('patch')) steelPlate(s, x0, y0, r, 56 + r.int(16), 60 + r.int(16), 132 + r.int(20), 120 + r.int(24));
    if (is('vent')) {
      s.cell(x0, y0, C, C, (g, kind) => {
        const px = 62, py = 70, pw = 132, ph = 116;
        if (kind === 'a') {
          g.fillStyle = 'rgb(58,60,62)';
          g.fillRect(px, py, pw, ph);
          g.fillStyle = 'rgb(14,14,15)';
          for (let y = py + 12; y < py + ph - 8; y += 16) g.fillRect(px + 12, y, pw - 24, 8);
        } else if (kind === 'h') {
          g.fillStyle = grey(0.8);
          g.fillRect(px, py, pw, ph);
          g.fillStyle = grey(0.1);
          for (let y = py + 12; y < py + ph - 8; y += 16) g.fillRect(px + 12, y, pw - 24, 8);
        } else {
          g.fillStyle = rm(0.5, 0.5);
          g.fillRect(px, py, pw, ph);
        }
      });
    }
    if (is('bolts')) {
      s.cell(x0, y0, C, C, (g, kind) => {
        for (const [bx, by] of [[70, 70], [186, 70], [70, 186], [186, 186]]) bump(g, kind, bx, by, 11, { color: 'rgb(70,66,60)', height: 1, roughness: 0.55, metalness: 0.5, ring: 'rgba(96,56,28,0.55)' });
        if (kind === 'a') {
          g.strokeStyle = 'rgba(30,27,24,0.5)';
          g.lineWidth = 3;
          g.strokeRect(52, 52, 152, 152);
        } else if (kind === 'h') {
          g.strokeStyle = 'rgba(0,0,0,0.45)';
          g.lineWidth = 4;
          g.strokeRect(52, 52, 152, 152);
        }
      });
    }
    if (is('hazard')) {
      s.cell(x0, y0, C, C, (g, kind) => {
        const px = 36, py = 150, pw = 184, ph = 62;
        if (kind === 'a') {
          g.fillStyle = 'rgba(20,18,16,0.6)';
          g.fillRect(px - 3, py - 3, pw + 6, ph + 6);
        } else if (kind === 'h') {
          g.fillStyle = grey(0.78);
          g.fillRect(px, py, pw, ph);
        }
        hazard(g, kind, px, py, pw, ph, 15, 0.95);
        // paint worn away in scuffs
        if (kind === 'a') for (let k = 0; k < 16; k++) {
          g.fillStyle = `rgba(70,70,70,${0.3 + r() * 0.4})`;
          g.fillRect(px + r() * pw, py + r() * ph, 3 + r() * 16, 1.5 + r() * 3);
        }
      });
    }
    wear(s, x0, y0, r, is('cracked') ? 0.9 : r() * 0.7);
  }
  return sheetTextures(s, { strength: 2.6, cell: C });
}
